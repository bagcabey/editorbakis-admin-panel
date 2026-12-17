-- Editör Bakış — Authors + My Tasks vertical slice.
-- Authors are workspace-owned relationship records. Tasks remain the canonical
-- editor_task domain; this migration only adds a safe list projection.

create table if not exists public.author (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id),
  display_name text not null,
  email text,
  phone text,
  private_notes text,
  status text not null default 'active' check (status in ('active', 'archived')),
  version integer not null default 1 check (version > 0),
  created_by uuid not null references public.app_user(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(btrim(display_name)) between 2 and 160),
  check (email is null or char_length(btrim(email)) between 3 and 320),
  check (phone is null or char_length(btrim(phone)) between 3 and 40),
  check (private_notes is null or char_length(private_notes) <= 8000)
);

create unique index if not exists author_workspace_display_name_idx
  on public.author (workspace_id, lower(display_name));

alter table public.work
  add column if not exists author_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'author_id_workspace_unique'
       and conrelid = 'public.author'::regclass
  ) then
    alter table public.author
      add constraint author_id_workspace_unique unique (id, workspace_id);
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'work_author_workspace_fk'
       and conrelid = 'public.work'::regclass
  ) then
    alter table public.work
      add constraint work_author_workspace_fk
      foreign key (author_id, workspace_id)
      references public.author (id, workspace_id);
  end if;
end
$$;

-- Preserve existing work records while avoiding a second identity source. The
-- historical display name is normalized into a workspace-local author record.
insert into public.author (workspace_id, display_name, created_by)
select distinct on (w.workspace_id, lower(btrim(w.author_display_name)))
       w.workspace_id,
       btrim(w.author_display_name),
       w.created_by
  from public.work w
 where char_length(btrim(w.author_display_name)) between 2 and 160
 order by w.workspace_id, lower(btrim(w.author_display_name)), w.created_at, w.id
on conflict (workspace_id, lower(display_name)) do nothing;

update public.work w
   set author_id = a.id
  from public.author a
 where w.author_id is null
   and a.workspace_id = w.workspace_id
   and lower(a.display_name) = lower(btrim(w.author_display_name));

create or replace function eb_security.sync_work_author()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  linked_author_id uuid;
begin
  if char_length(btrim(new.author_display_name)) between 2 and 160
     and (
       tg_op = 'INSERT'
       or new.author_id is null
       or old.author_display_name is distinct from new.author_display_name
     ) then
    insert into public.author (workspace_id, display_name, created_by)
    values (new.workspace_id, btrim(new.author_display_name), new.created_by)
    on conflict (workspace_id, lower(display_name)) do update
      set status = 'active', updated_at = now()
    returning id into linked_author_id;
    new.author_id := linked_author_id;
  end if;
  return new;
end
$function$;

alter function eb_security.sync_work_author() owner to eb_owner;
revoke all on function eb_security.sync_work_author() from public, eb_audit_writer, eb_retention;

drop trigger if exists work_sync_author on public.work;
create trigger work_sync_author
before insert or update of workspace_id, author_display_name, author_id
on public.work
for each row execute function eb_security.sync_work_author();

alter table public.author enable row level security;
alter table public.author force row level security;

drop policy if exists author_trusted_owner on public.author;
create policy author_trusted_owner on public.author
to eb_owner
using (true)
with check (true);

grant select, insert, update on public.author to eb_app;

drop policy if exists author_app_member_read on public.author;
create policy author_app_member_read on public.author
for select to eb_app
using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id())
);

drop policy if exists author_app_manager_insert on public.author;
create policy author_app_manager_insert on public.author
for insert to eb_app
with check (
  workspace_id = eb_security.request_workspace_id()
  and created_by = eb_security.request_user_id()
  and eb_security.has_workspace_role(
    workspace_id,
    eb_security.request_user_id(),
    array['lead_editor'::workspace_role, 'admin'::workspace_role]
  )
);

drop policy if exists author_app_manager_update on public.author;
create policy author_app_manager_update on public.author
for update to eb_app
using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(
    workspace_id,
    eb_security.request_user_id(),
    array['lead_editor'::workspace_role, 'admin'::workspace_role]
  )
)
with check (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(
    workspace_id,
    eb_security.request_user_id(),
    array['lead_editor'::workspace_role, 'admin'::workspace_role]
  )
);

-- Safe author list: contact fields are visible only to a manager or to an
-- editor who is the primary editor of at least one related work.
create or replace view eb_security.workspace_author_summary as
with visible_authors as (
  select
    a.*,
    (
      eb_security.has_workspace_role(
        a.workspace_id,
        eb_security.request_user_id(),
        array['lead_editor'::workspace_role, 'admin'::workspace_role]
      )
      or exists (
        select 1
          from public.work w
          join public.project p on p.work_id = w.id and p.workspace_id = w.workspace_id
         where w.author_id = a.id
           and w.workspace_id = a.workspace_id
           and p.primary_editor_id = eb_security.request_user_id()
      )
    ) as can_view_private,
    eb_security.has_workspace_role(
      a.workspace_id,
      eb_security.request_user_id(),
      array['lead_editor'::workspace_role, 'admin'::workspace_role]
    ) as can_manage
  from public.author a
  where a.workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(a.workspace_id, eb_security.request_user_id())
)
select
  va.id::text as id,
  va.workspace_id::text as workspace_id,
  va.display_name,
  va.status,
  va.version,
  case when va.can_view_private then va.email else null end as email,
  case when va.can_view_private then va.phone else null end as phone,
  case when va.can_view_private then va.private_notes else null end as private_notes,
  count(distinct w.id)::integer as work_count,
  count(distinct p.id) filter (where p.status not in ('completed', 'archived', 'cancelled'))::integer as active_project_count,
  max(greatest(va.updated_at, coalesce(p.updated_at, w.updated_at))) as last_activity_at,
  va.can_manage
from visible_authors va
left join public.work w on w.author_id = va.id and w.workspace_id = va.workspace_id
left join public.project p on p.work_id = w.id and p.workspace_id = w.workspace_id
group by va.id, va.workspace_id, va.display_name, va.status, va.version,
         va.email, va.phone, va.private_notes, va.can_view_private, va.can_manage;

create or replace view eb_security.workspace_author_work_summary as
select
  w.id::text as id,
  w.author_id::text as author_id,
  w.title,
  p.status::text as status,
  p.committed_due,
  coalesce(au.display_name, 'Atanmamış') as primary_editor_name,
  count(distinct et.id)::integer as task_count,
  count(distinct et.id) filter (where et.status = 'completed')::integer as completed_task_count
from public.work w
join public.project p on p.work_id = w.id and p.workspace_id = w.workspace_id
left join public.app_user au on au.id = p.primary_editor_id
left join public.project_service ps on ps.project_id = p.id and ps.status <> 'cancelled'
left join public.project_operation po on po.project_service_id = ps.id
left join public.editor_task et on et.project_operation_id = po.id
where w.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(w.workspace_id, eb_security.request_user_id())
  and w.author_id is not null
group by w.id, w.author_id, w.title, p.status, p.committed_due, au.display_name;

-- My Tasks is a deliberately disjoint read surface. It is anchored to the
-- selected workspace and the authenticated assignee; no team-wide queue leaks.
create or replace view eb_security.workspace_task_summary as
select
  et.id::text as id,
  p.workspace_id::text as workspace_id,
  p.id::text as project_id,
  w.id::text as work_id,
  w.title as work_title,
  w.author_display_name,
  sci.canonical_name as service_name,
  po.operation_code,
  et.title,
  et.status::text as status,
  et.progress,
  et.progress_note,
  et.blocker,
  et.version,
  p.committed_due,
  et.updated_at
from public.editor_task et
join public.project_operation po on po.id = et.project_operation_id
join public.project_service ps on ps.id = po.project_service_id
join public.project p on p.id = ps.project_id
join public.work w on w.id = p.work_id and w.workspace_id = p.workspace_id
join public.service_catalog_item sci on sci.id = ps.catalog_item_id
where p.workspace_id = eb_security.request_workspace_id()
  and et.assignee_id = eb_security.request_user_id()
  and eb_security.is_workspace_member(p.workspace_id, eb_security.request_user_id());

do $$
declare
  view_name text;
begin
  foreach view_name in array array[
    'workspace_author_summary',
    'workspace_author_work_summary',
    'workspace_task_summary'
  ] loop
    execute format('alter view eb_security.%I owner to eb_owner', view_name);
    execute format('revoke all on eb_security.%I from public', view_name);
    execute format('grant select on eb_security.%I to eb_app', view_name);
  end loop;
end
$$;

