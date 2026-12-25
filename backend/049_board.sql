-- Editör Bakış — 049: iş panosu, görev atama, eser aşamaları ve eser mesajları.
-- This migration is additive.  Existing work/project chains remain valid; the
-- board gets a team-safe read surface and narrowly scoped mutation policies.

alter table public.editor_task
  add column if not exists due_on date,
  add column if not exists note text not null default '',
  add column if not exists return_note text not null default '',
  add column if not exists fee_kurus bigint;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.editor_task'::regclass
       and conname = 'editor_task_note_length_check'
  ) then
    alter table public.editor_task
      add constraint editor_task_note_length_check
      check (char_length(note) <= 4000 and char_length(return_note) <= 4000);
  end if;
end
$$;

create table if not exists public.work_stage (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.work(id) on delete cascade,
  code text not null check (code in (
    'on_degerlendirme', 'gelisim', 'yazar_revizyonu', 'redaksiyon',
    'yazar_onayi', 'dizgi', 'son_okuma', 'baski_oncesi'
  )),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'done', 'skipped')),
  completed_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (work_id, code),
  check ((status = 'done' and completed_on is not null) or (status <> 'done'))
);

create table if not exists public.work_brief (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.work(id) on delete cascade,
  genre_code text check (genre_code is null or genre_code in (
    'roman', 'oyku', 'siir', 'ani', 'biyografi', 'nehir_soylesi',
    'deneme', 'akademik', 'ilahiyat', 'felsefe', 'cocuk', 'genclik', 'diger'
  )),
  word_count integer check (word_count is null or word_count >= 0),
  brief text not null default '' check (char_length(brief) <= 20000),
  file_url text check (
    file_url is null
    or (char_length(file_url) <= 2000 and file_url ~ '^https://[^[:space:]]+$')
  ),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (work_id)
);

create table if not exists public.work_message (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.work(id) on delete cascade,
  author_id uuid not null references public.app_user(id),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists work_stage_work_status_idx
  on public.work_stage (work_id, status);
create index if not exists work_message_work_created_idx
  on public.work_message (work_id, created_at, id);
create index if not exists editor_task_work_due_idx
  on public.editor_task (project_operation_id, due_on);

-- Make the new rows complete for all pre-049 works.  The first stage is the
-- only active stage for legacy rows, exactly as it is for newly created works.
insert into public.work_stage (work_id, code, status)
select w.id, stages.code,
       case when stages.ordinal = 1 then 'active' else 'pending' end
  from public.work w
 cross join (
   values
     (1, 'on_degerlendirme'), (2, 'gelisim'), (3, 'yazar_revizyonu'),
     (4, 'redaksiyon'), (5, 'yazar_onayi'), (6, 'dizgi'),
     (7, 'son_okuma'), (8, 'baski_oncesi')
 ) as stages(ordinal, code)
on conflict (work_id, code) do nothing;

insert into public.work_brief (work_id)
select w.id
  from public.work w
on conflict (work_id) do nothing;

-- A trusted lookup is necessary because the board reads team rows while the
-- legacy work graph policies are owner-scoped.  It checks the real active
-- membership state, independent of any route or UI role hint.
create or replace function eb_security.board_active_member(
  p_workspace_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, eb_security
as $function$
  select p_workspace_id is not null
    and p_user_id is not null
    and exists (
      select 1
        from public.workspace_membership wm
        join public.app_user au on au.id = wm.user_id
       where wm.workspace_id = p_workspace_id
         and wm.user_id = p_user_id
         and wm.membership_status = 'active'
         and au.status = 'active'
    )
$function$;

create or replace function eb_security.board_private_work_access(
  p_workspace_id uuid,
  p_work_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, eb_security
as $function$
  select p_workspace_id is not null
    and p_work_id is not null
    and p_user_id is not null
    and (
      eb_security.has_workspace_role(
        p_workspace_id, p_user_id,
        array['admin'::workspace_role, 'lead_editor'::workspace_role]
      )
      or exists (
        select 1
          from public.editor_task et
          join public.project_operation po on po.id = et.project_operation_id
          join public.project_service ps on ps.id = po.project_service_id
          join public.project p on p.id = ps.project_id
         where p.workspace_id = p_workspace_id
           and p.work_id = p_work_id
           and et.assignee_id = p_user_id
           and et.status <> 'cancelled'
      )
    )
$function$;

create or replace function eb_security.board_message_write_access(
  p_workspace_id uuid,
  p_work_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, eb_security
as $function$
  select p_workspace_id is not null
    and p_work_id is not null
    and p_user_id is not null
    and (
      eb_security.has_workspace_role(
        p_workspace_id, p_user_id,
        array['admin'::workspace_role]
      )
      or exists (
        select 1
          from public.editor_task et
          join public.project_operation po on po.id = et.project_operation_id
          join public.project_service ps on ps.id = po.project_service_id
          join public.project p on p.id = ps.project_id
         where p.workspace_id = p_workspace_id
           and p.work_id = p_work_id
           and et.assignee_id = p_user_id
           and et.status <> 'cancelled'
      )
    )
$function$;

alter function eb_security.board_active_member(uuid, uuid) owner to eb_owner;
alter function eb_security.board_private_work_access(uuid, uuid, uuid) owner to eb_owner;
alter function eb_security.board_message_write_access(uuid, uuid, uuid) owner to eb_owner;
revoke all on function eb_security.board_active_member(uuid, uuid) from public, eb_audit_writer, eb_retention;
revoke all on function eb_security.board_private_work_access(uuid, uuid, uuid) from public, eb_audit_writer, eb_retention;
revoke all on function eb_security.board_message_write_access(uuid, uuid, uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.board_active_member(uuid, uuid) to eb_app;
grant execute on function eb_security.board_private_work_access(uuid, uuid, uuid) to eb_app;
grant execute on function eb_security.board_message_write_access(uuid, uuid, uuid) to eb_app;

create or replace function eb_security.board_notification_recipients(
  p_workspace_id uuid,
  p_work_id uuid,
  p_exclude_user_id uuid
)
returns table(user_id uuid)
language sql
stable
security definer
set search_path = pg_catalog, public, eb_security
as $function$
  select distinct wm.user_id
    from public.workspace_membership wm
    join public.app_user au on au.id = wm.user_id
   where wm.workspace_id = p_workspace_id
     and wm.membership_status = 'active'
     and au.status = 'active'
     and wm.user_id <> p_exclude_user_id
     and (
       wm.role in ('admin', 'lead_editor')
       or exists (
         select 1
           from public.editor_task et
           join public.project_operation po on po.id = et.project_operation_id
           join public.project_service ps on ps.id = po.project_service_id
           join public.project p on p.id = ps.project_id
          where p.workspace_id = p_workspace_id
            and p.work_id = p_work_id
            and et.assignee_id = wm.user_id
            and et.status <> 'cancelled'
       )
     )
$function$;

alter function eb_security.board_notification_recipients(uuid, uuid, uuid) owner to eb_owner;
revoke all on function eb_security.board_notification_recipients(uuid, uuid, uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.board_notification_recipients(uuid, uuid, uuid) to eb_app;

create or replace function eb_security.board_manager_recipients(
  p_workspace_id uuid,
  p_exclude_user_id uuid
)
returns table(user_id uuid)
language sql
stable
security definer
set search_path = pg_catalog, public, eb_security
as $function$
  select wm.user_id
    from public.workspace_membership wm
    join public.app_user au on au.id = wm.user_id
   where wm.workspace_id = p_workspace_id
     and wm.membership_status = 'active'
     and au.status = 'active'
     and wm.role in ('admin', 'lead_editor')
     and wm.user_id <> p_exclude_user_id
$function$;

alter function eb_security.board_manager_recipients(uuid, uuid) owner to eb_owner;
revoke all on function eb_security.board_manager_recipients(uuid, uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.board_manager_recipients(uuid, uuid) to eb_app;

-- Team-wide work graph read.  Existing owner policies are intentionally kept
-- so the legacy /api/works surface continues to function for its owner.
drop policy if exists work_board_member_read on public.work;
create policy work_board_member_read on public.work
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.board_active_member(workspace_id, eb_security.request_user_id())
  );

drop policy if exists project_board_member_read on public.project;
create policy project_board_member_read on public.project
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.board_active_member(workspace_id, eb_security.request_user_id())
  );

drop policy if exists project_board_admin_insert on public.project;
create policy project_board_admin_insert on public.project
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

drop policy if exists project_board_admin_update on public.project;
create policy project_board_admin_update on public.project
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

drop policy if exists work_board_admin_update on public.work;
create policy work_board_admin_update on public.work
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

drop policy if exists project_service_board_member_read on public.project_service;
create policy project_service_board_member_read on public.project_service
  for select to eb_app
  using (exists (
    select 1 from public.project p
     where p.id = project_service.project_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.board_active_member(p.workspace_id, eb_security.request_user_id())
  ));

drop policy if exists project_service_board_admin_write on public.project_service;
create policy project_service_board_admin_write on public.project_service
  for all to eb_app
  using (exists (
    select 1 from public.project p
     where p.id = project_service.project_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ))
  with check (exists (
    select 1 from public.project p
     where p.id = project_service.project_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ));

drop policy if exists project_operation_board_member_read on public.project_operation;
create policy project_operation_board_member_read on public.project_operation
  for select to eb_app
  using (exists (
    select 1
      from public.project_service ps
      join public.project p on p.id = ps.project_id
     where ps.id = project_operation.project_service_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.board_active_member(p.workspace_id, eb_security.request_user_id())
  ));

drop policy if exists project_operation_board_admin_write on public.project_operation;
create policy project_operation_board_admin_write on public.project_operation
  for all to eb_app
  using (exists (
    select 1
      from public.project_service ps
      join public.project p on p.id = ps.project_id
     where ps.id = project_operation.project_service_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ))
  with check (exists (
    select 1
      from public.project_service ps
      join public.project p on p.id = ps.project_id
     where ps.id = project_operation.project_service_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ));

-- The legacy project_operation assignee policy already permits the assigned
-- editor to advance the linked operation.  Looking back through editor_task
-- here would recurse through project_operation's own RLS rules.
drop policy if exists project_operation_board_assignee_update on public.project_operation;
create policy project_operation_board_assignee_update on public.project_operation
  for update to eb_app
  using (assignee_id = eb_security.request_user_id() and exists (
    select 1
      from public.project_service ps
      join public.project p on p.id = ps.project_id
     where ps.id = project_operation.project_service_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.board_active_member(p.workspace_id, eb_security.request_user_id())
  ))
  with check (status in ('in_progress', 'internal_review') and assignee_id = eb_security.request_user_id() and exists (
    select 1
      from public.project_service ps
      join public.project p on p.id = ps.project_id
     where ps.id = project_operation.project_service_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.board_active_member(p.workspace_id, eb_security.request_user_id())
  ));

-- The legacy project_service owner policy already permits the assigned editor
-- to advance the linked service.  A second policy that looked back through
-- project_operation -> editor_task would recurse through project_service's
-- own RLS rules, so no duplicate task-update policy is needed here.
drop policy if exists project_service_board_assignee_update on public.project_service;
create policy project_service_board_assignee_update on public.project_service
  for update to eb_app
  using (owner_id = eb_security.request_user_id() and exists (
    select 1 from public.project p
     where p.id = project_service.project_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.board_active_member(p.workspace_id, eb_security.request_user_id())
  ))
  with check (status in ('in_progress', 'internal_review') and owner_id = eb_security.request_user_id() and exists (
    select 1 from public.project p
     where p.id = project_service.project_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.board_active_member(p.workspace_id, eb_security.request_user_id())
  ));

drop policy if exists editor_task_board_member_read on public.editor_task;
create policy editor_task_board_member_read on public.editor_task
  for select to eb_app
  using (exists (
    select 1
      from public.project_operation po
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
     where po.id = editor_task.project_operation_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.board_active_member(p.workspace_id, eb_security.request_user_id())
  ));

drop policy if exists editor_task_board_admin_insert on public.editor_task;
create policy editor_task_board_admin_insert on public.editor_task
  for insert to eb_app
  with check (exists (
    select 1
      from public.project_operation po
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
     where po.id = editor_task.project_operation_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ));

drop policy if exists editor_task_board_admin_update on public.editor_task;
create policy editor_task_board_admin_update on public.editor_task
  for update to eb_app
  using (exists (
    select 1
      from public.project_operation po
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
     where po.id = editor_task.project_operation_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ))
  with check (exists (
    select 1
      from public.project_operation po
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
     where po.id = editor_task.project_operation_id
       and p.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ));

drop policy if exists editor_task_board_assignee_update on public.editor_task;
create policy editor_task_board_assignee_update on public.editor_task
  for update to eb_app
  using (
    assignee_id = eb_security.request_user_id()
    and exists (
      select 1
        from public.project_operation po
        join public.project_service ps on ps.id = po.project_service_id
        join public.project p on p.id = ps.project_id
       where po.id = editor_task.project_operation_id
         and p.workspace_id = eb_security.request_workspace_id()
         and eb_security.board_active_member(p.workspace_id, eb_security.request_user_id())
    )
  )
  with check (
    assignee_id = eb_security.request_user_id()
    and exists (
      select 1
        from public.project_operation po
        join public.project_service ps on ps.id = po.project_service_id
        join public.project p on p.id = ps.project_id
       where po.id = editor_task.project_operation_id
         and p.workspace_id = eb_security.request_workspace_id()
         and eb_security.board_active_member(p.workspace_id, eb_security.request_user_id())
    )
  );

-- Row policies cannot limit columns.  The assignee may advance the task but only
-- the administrator decides who does it, for how much, until when, and whether
-- the delivery is accepted.
create or replace function eb_security.guard_editor_task_update()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, eb_security
as $function$
begin
  if eb_security.request_user_id() is null
     or eb_security.has_workspace_role(
       eb_security.request_workspace_id(), eb_security.request_user_id(), array['admin'::workspace_role]
     ) then
    return new;
  end if;
  if new.assignee_id is distinct from old.assignee_id
     or new.fee_kurus is distinct from old.fee_kurus
     or new.due_on is distinct from old.due_on
     or new.note is distinct from old.note
     or new.return_note is distinct from old.return_note
     or new.title is distinct from old.title
     or new.project_operation_id is distinct from old.project_operation_id
     or (new.status is distinct from old.status and (
       new.status in ('completed', 'cancelled') or old.status in ('completed', 'cancelled')
     )) then
    raise exception 'TASK_ADMIN_FIELD_FORBIDDEN' using errcode = '42501';
  end if;
  return new;
end
$function$;

alter function eb_security.guard_editor_task_update() owner to eb_owner;
revoke all on function eb_security.guard_editor_task_update() from public, eb_audit_writer, eb_retention;

drop trigger if exists editor_task_admin_field_guard on public.editor_task;
create trigger editor_task_admin_field_guard
before update on public.editor_task
for each row execute function eb_security.guard_editor_task_update();

-- Briefs and messages are separate from team-safe work fields.  A row policy
-- on work alone cannot hide columns, so these tables have their own policy.
drop policy if exists work_brief_private_read on public.work_brief;
create policy work_brief_private_read on public.work_brief
  for select to eb_app
  using (exists (
    select 1 from public.work w
     where w.id = work_brief.work_id
       and w.workspace_id = eb_security.request_workspace_id()
       and eb_security.board_private_work_access(w.workspace_id, w.id, eb_security.request_user_id())
  ));

drop policy if exists work_brief_admin_write on public.work_brief;
create policy work_brief_admin_write on public.work_brief
  for all to eb_app
  using (exists (
    select 1 from public.work w
     where w.id = work_brief.work_id
       and w.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(w.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ))
  with check (exists (
    select 1 from public.work w
     where w.id = work_brief.work_id
       and w.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(w.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ));

drop policy if exists work_stage_member_read on public.work_stage;
create policy work_stage_member_read on public.work_stage
  for select to eb_app
  using (exists (
    select 1 from public.work w
     where w.id = work_stage.work_id
       and w.workspace_id = eb_security.request_workspace_id()
       and eb_security.board_active_member(w.workspace_id, eb_security.request_user_id())
  ));

drop policy if exists work_stage_admin_write on public.work_stage;
create policy work_stage_admin_write on public.work_stage
  for all to eb_app
  using (exists (
    select 1 from public.work w
     where w.id = work_stage.work_id
       and w.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(w.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ))
  with check (exists (
    select 1 from public.work w
     where w.id = work_stage.work_id
       and w.workspace_id = eb_security.request_workspace_id()
       and eb_security.has_workspace_role(w.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  ));

drop policy if exists work_message_private_read on public.work_message;
create policy work_message_private_read on public.work_message
  for select to eb_app
  using (eb_security.board_private_work_access(
    eb_security.request_workspace_id(), work_message.work_id, eb_security.request_user_id()
  ));

drop policy if exists work_message_private_insert on public.work_message;
create policy work_message_private_insert on public.work_message
  for insert to eb_app
  with check (
    author_id = eb_security.request_user_id()
    and eb_security.board_message_write_access(
      eb_security.request_workspace_id(), work_message.work_id, eb_security.request_user_id()
    )
  );

-- No application update/delete grant is given for messages.  The trigger also
-- protects append-only semantics if a future grant is accidentally widened.
create or replace function eb_security.prevent_work_message_mutation()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, eb_security
as $function$
begin
  raise exception 'WORK_MESSAGE_APPEND_ONLY';
end
$function$;

alter function eb_security.prevent_work_message_mutation() owner to eb_owner;
revoke all on function eb_security.prevent_work_message_mutation() from public, eb_audit_writer, eb_retention;

drop trigger if exists work_message_append_only on public.work_message;
create trigger work_message_append_only
before update or delete on public.work_message
for each row execute function eb_security.prevent_work_message_mutation();

do $$
declare
  table_name text;
begin
  foreach table_name in array array['work_stage', 'work_brief', 'work_message'] loop
    execute format('alter table public.%I owner to eb_owner', table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_trusted_owner', table_name);
    execute format('create policy %I on public.%I for all to eb_owner using (true) with check (true)', table_name || '_trusted_owner', table_name);
    execute format('revoke all on public.%I from public, eb_app, eb_audit_writer, eb_retention', table_name);
  end loop;
end
$$;

grant select, insert, update on public.work_stage to eb_app;
grant select, insert, update on public.work_brief to eb_app;
grant select, insert on public.work_message to eb_app;

-- A safe view contains only the team-visible work fields.  Restricted brief
-- text and file URLs never cross this projection.
create or replace view eb_security.board_work_summary as
select
  w.id::text as work_id,
  w.workspace_id::text as workspace_id,
  w.title,
  w.author_display_name as author,
  wb.genre_code,
  wb.word_count,
  case when p.status = 'archived' then 'archived' else 'active' end as work_status,
  p.version,
  w.created_at
from public.work w
join public.project p on p.work_id = w.id and p.workspace_id = w.workspace_id
left join public.work_brief wb on wb.work_id = w.id
where w.workspace_id = eb_security.request_workspace_id()
  and eb_security.board_active_member(w.workspace_id, eb_security.request_user_id());

alter view eb_security.board_work_summary owner to eb_owner;
revoke all on eb_security.board_work_summary from public;
grant select on eb_security.board_work_summary to eb_app;

create or replace view eb_security.board_editor_summary as
select
  wm.workspace_id::text as workspace_id,
  wm.user_id::text as id,
  au.display_name,
  wm.role::text as role,
  coalesce(ex.accepting_work, false) as accepting_work,
  (
    select count(*)::int
      from public.editor_task et
      join public.project_operation po on po.id = et.project_operation_id
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
     where p.workspace_id = wm.workspace_id
       and et.assignee_id = wm.user_id
       and et.status not in ('completed', 'cancelled')
  ) as open_task_count
from public.workspace_membership wm
join public.app_user au on au.id = wm.user_id
left join public.editor_expertise ex on ex.workspace_id = wm.workspace_id and ex.user_id = wm.user_id
where wm.workspace_id = eb_security.request_workspace_id()
  and wm.membership_status = 'active'
  and au.status = 'active'
  and wm.role in ('admin', 'lead_editor', 'editor');

alter view eb_security.board_editor_summary owner to eb_owner;
revoke all on eb_security.board_editor_summary from public;
grant select on eb_security.board_editor_summary to eb_app;

create or replace view eb_security.board_work_message as
select
  wm.id::text as id,
  wm.work_id::text as work_id,
  wm.author_id::text as author_id,
  au.display_name as author_name,
  wm.body,
  to_char(wm.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at
from public.work_message wm
join public.work w on w.id = wm.work_id
join public.app_user au on au.id = wm.author_id
where w.workspace_id = eb_security.request_workspace_id()
  and eb_security.board_private_work_access(w.workspace_id, w.id, eb_security.request_user_id());

alter view eb_security.board_work_message owner to eb_owner;
revoke all on eb_security.board_work_message from public;
grant select on eb_security.board_work_message to eb_app;

comment on table public.work_stage is 'Sekiz aşamalı eser akışı; her work için tam sekiz satır.';
comment on table public.work_brief is 'Yönetici/baş editör/görevli editörle sınırlı eser özeti ve dosya bağlantısı.';
comment on table public.work_message is 'Eser içi, yalnız eklenen mesaj akışı.';
