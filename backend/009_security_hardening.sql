-- Editör Bakış P0 security hardening.
-- This migration tightens existing policies and adds fail-closed primitives.
-- Runtime application traffic must use eb_app.  Trusted bootstrap/projection
-- work is intentionally kept on a separately configured connection; this
-- migration never grants eb_owner to the application role.

-- Cross-workspace ownership/assignment must never be inferred from a user id
-- alone.  Every owner/assignee branch is anchored through the project graph
-- and the request workspace.
drop policy if exists project_service_app_owner on public.project_service;
create policy project_service_app_owner
on public.project_service
for all to eb_app
using (
  exists (
    select 1
    from public.project p
    where p.id = project_service.project_id
      and p.workspace_id = eb_security.request_workspace_id()
      and (
        project_service.owner_id = eb_security.request_user_id()
        or p.primary_editor_id = eb_security.request_user_id()
      )
  )
)
with check (
  project_service.owner_id = eb_security.request_user_id()
  and exists (
    select 1
    from public.project p
    where p.id = project_service.project_id
      and p.workspace_id = eb_security.request_workspace_id()
      and p.primary_editor_id = eb_security.request_user_id()
  )
);

drop policy if exists project_operation_app_assignee on public.project_operation;
create policy project_operation_app_assignee
on public.project_operation
for all to eb_app
using (
  exists (
    select 1
    from public.project_service ps
    join public.project p on p.id = ps.project_id
    where ps.id = project_operation.project_service_id
      and p.workspace_id = eb_security.request_workspace_id()
      and (
        project_operation.assignee_id = eb_security.request_user_id()
        or p.primary_editor_id = eb_security.request_user_id()
      )
  )
)
with check (
  project_operation.assignee_id = eb_security.request_user_id()
  and exists (
    select 1
    from public.project_service ps
    join public.project p on p.id = ps.project_id
    where ps.id = project_operation.project_service_id
      and p.workspace_id = eb_security.request_workspace_id()
      and p.primary_editor_id = eb_security.request_user_id()
  )
);

drop policy if exists editor_task_app_assignee on public.editor_task;
create policy editor_task_app_assignee
on public.editor_task
for all to eb_app
using (
  exists (
    select 1
    from public.project_operation po
    join public.project_service ps on ps.id = po.project_service_id
    join public.project p on p.id = ps.project_id
    where po.id = editor_task.project_operation_id
      and p.workspace_id = eb_security.request_workspace_id()
      and (
        editor_task.assignee_id = eb_security.request_user_id()
        or p.primary_editor_id = eb_security.request_user_id()
      )
  )
)
with check (
  editor_task.assignee_id = eb_security.request_user_id()
  and exists (
    select 1
    from public.project_operation po
    join public.project_service ps on ps.id = po.project_service_id
    join public.project p on p.id = ps.project_id
    where po.id = editor_task.project_operation_id
      and p.workspace_id = eb_security.request_workspace_id()
      and p.primary_editor_id = eb_security.request_user_id()
  )
);

-- The app role must not read the guardian reference from the base table.  The
-- owner-only view is the future purpose-bound read surface; callers that still
-- select guardian_ref directly fail closed instead of leaking it.
revoke select on public.student_record from eb_app;
grant select (id, cohort_id, opaque_ref, display_name_ciphertext, status, created_at)
  on public.student_record to eb_app;

create or replace view eb_security.student_owner_detail as
select
  sr.id,
  sr.cohort_id,
  sr.opaque_ref,
  sr.display_name_ciphertext,
  sr.guardian_ref,
  sr.status,
  sr.created_at
from public.student_record sr
join public.cohort c on c.id = sr.cohort_id
where c.workspace_id = eb_security.request_workspace_id()
  and c.owner_id = eb_security.request_user_id();

alter view eb_security.student_owner_detail owner to eb_owner;
revoke all on eb_security.student_owner_detail from public;
grant select on eb_security.student_owner_detail to eb_app;
comment on view eb_security.student_owner_detail is
  'Purpose-bound owner read surface for student guardian data; never use for team projections.';

-- Incident history is append-only.  Corrections are new entries; deleting an
-- incident is also blocked because its cascading child delete would otherwise
-- erase the forensic timeline/evidence.
create or replace function public.deny_incident_append_only()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  raise exception 'INCIDENT_HISTORY_APPEND_ONLY';
end
$$;

alter function public.deny_incident_append_only() owner to eb_owner;
revoke all on function public.deny_incident_append_only() from public, eb_app, eb_audit_writer, eb_retention;

drop policy if exists incident_timeline_app_visible on public.incident_timeline;
create policy incident_timeline_app_read on public.incident_timeline
for select to eb_app
using (exists (
  select 1 from public.incident i
  where i.id = incident_timeline.incident_id
    and i.workspace_id = eb_security.request_workspace_id()
    and (
      i.owner_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(i.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
    )
));

create policy incident_timeline_app_insert on public.incident_timeline
for insert to eb_app
with check (
  incident_timeline.workspace_id = eb_security.request_workspace_id()
  and incident_timeline.actor_id = eb_security.request_user_id()
  and exists (
    select 1 from public.incident i
    where i.id = incident_timeline.incident_id
      and i.workspace_id = incident_timeline.workspace_id
      and (
        i.owner_id = eb_security.request_user_id()
        or eb_security.has_workspace_role(i.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
      )
  )
);

drop policy if exists incident_evidence_app_visible on public.incident_evidence;
create policy incident_evidence_app_read on public.incident_evidence
for select to eb_app
using (exists (
  select 1 from public.incident i
  where i.id = incident_evidence.incident_id
    and i.workspace_id = eb_security.request_workspace_id()
    and (
      i.owner_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(i.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
    )
));

create policy incident_evidence_app_insert on public.incident_evidence
for insert to eb_app
with check (
  incident_evidence.workspace_id = eb_security.request_workspace_id()
  and incident_evidence.added_by = eb_security.request_user_id()
  and exists (
    select 1 from public.incident i
    where i.id = incident_evidence.incident_id
      and i.workspace_id = incident_evidence.workspace_id
      and (
        i.owner_id = eb_security.request_user_id()
        or eb_security.has_workspace_role(i.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
      )
  )
);

do $$
declare
  table_name text;
begin
  foreach table_name in array array['incident_timeline', 'incident_evidence'] loop
    execute format('drop trigger if exists %I on public.%I', table_name || '_append_only', table_name);
    execute format(
      'create trigger %I before update or delete on public.%I for each row execute function public.deny_incident_append_only()',
      table_name || '_append_only', table_name
    );
    execute format('drop trigger if exists %I on public.%I', table_name || '_no_truncate', table_name);
    execute format(
      'create trigger %I before truncate on public.%I for each statement execute function public.deny_incident_append_only()',
      table_name || '_no_truncate', table_name
    );
  end loop;
end
$$;

revoke update, delete, truncate on public.incident_timeline, public.incident_evidence from eb_app;
grant select, insert on public.incident_timeline, public.incident_evidence to eb_app;
comment on table public.incident_timeline is 'Append-only incident history; corrections are new entries.';
comment on table public.incident_evidence is 'Append-only incident evidence; replacement evidence is a new entry.';

-- Break-glass metadata is explicit and cannot be silently inferred from a
-- normal view-as grant.  The validity function returns true only after all
-- controls are satisfied; pending grants remain non-authorizing.
alter table public.access_grant
  add column if not exists purpose text not null default 'view_as';
alter table public.access_grant
  add column if not exists mfa_verified_at timestamptz;
alter table public.access_grant
  add column if not exists second_approved_by uuid references public.app_user(id);
alter table public.access_grant
  add column if not exists second_approved_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'access_grant_purpose_check'
      and conrelid = 'public.access_grant'::regclass
  ) then
    alter table public.access_grant
      add constraint access_grant_purpose_check
      check (purpose in ('view_as', 'break_glass'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'access_grant_break_glass_reason_check'
      and conrelid = 'public.access_grant'::regclass
  ) then
    alter table public.access_grant
      add constraint access_grant_break_glass_reason_check
      check (purpose <> 'break_glass' or char_length(btrim(reason)) >= 20);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'access_grant_second_approval_check'
      and conrelid = 'public.access_grant'::regclass
  ) then
    alter table public.access_grant
      add constraint access_grant_second_approval_check
      check (second_approved_by is null or second_approved_by <> granted_by);
  end if;
end
$$;

create or replace function eb_security.break_glass_grant_valid(p_grant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select exists (
    select 1
    from public.access_grant ag
    where ag.id = p_grant_id
      and ag.workspace_id = eb_security.request_workspace_id()
      and ag.purpose = 'break_glass'
      and ag.data_class = 'student_sensitive'::data_class
      and char_length(btrim(ag.reason)) >= 20
      and ag.mfa_verified_at is not null
      and ag.mfa_verified_at >= now() - interval '10 minutes'
      and ag.second_approved_by is not null
      and ag.second_approved_by <> ag.granted_by
      and ag.second_approved_at is not null
      and ag.second_approved_at >= ag.created_at
      and ag.expires_at > now()
      and ag.revoked_at is null
  )
$function$;

alter function eb_security.break_glass_grant_valid(uuid) owner to eb_owner;
revoke all on function eb_security.break_glass_grant_valid(uuid) from public;
grant execute on function eb_security.break_glass_grant_valid(uuid) to eb_app;

-- Server-side rate-limit state is private; callers can only use the atomic
-- function.  Keys are pre-hashed by the runtime helper and never store raw
-- emails, IPs, or user agents.
create table if not exists security_rate_limit_bucket (
  bucket_key text primary key check (bucket_key ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  hit_count integer not null check (hit_count > 0),
  updated_at timestamptz not null default now()
);

alter table public.security_rate_limit_bucket owner to eb_owner;
alter table public.security_rate_limit_bucket enable row level security;
alter table public.security_rate_limit_bucket force row level security;
drop policy if exists security_rate_limit_bucket_trusted_owner on public.security_rate_limit_bucket;
create policy security_rate_limit_bucket_trusted_owner
on public.security_rate_limit_bucket
for all to eb_owner
using (true)
with check (true);
revoke all on public.security_rate_limit_bucket from public, eb_app, eb_audit_writer, eb_retention;

create or replace function eb_security.consume_rate_limit(
  p_bucket_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  current_bucket public.security_rate_limit_bucket%rowtype;
begin
  if p_bucket_key is null or p_bucket_key !~ '^[0-9a-f]{64}$'
     or p_limit is null or p_limit < 1 or p_limit > 10000
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'RATE_LIMIT_ARGUMENTS_INVALID';
  end if;

  select * into current_bucket
    from public.security_rate_limit_bucket
   where bucket_key = p_bucket_key
   for update;

  if not found or current_bucket.window_started_at + make_interval(secs => p_window_seconds) <= now() then
    insert into public.security_rate_limit_bucket (bucket_key, window_started_at, hit_count, updated_at)
    values (p_bucket_key, now(), 1, now())
    on conflict (bucket_key) do update
      set window_started_at = excluded.window_started_at,
          hit_count = excluded.hit_count,
          updated_at = excluded.updated_at;
    return true;
  end if;

  if current_bucket.hit_count >= p_limit then
    return false;
  end if;

  update public.security_rate_limit_bucket
     set hit_count = hit_count + 1,
         updated_at = now()
   where bucket_key = p_bucket_key;
  return true;
end
$function$;

alter function eb_security.consume_rate_limit(text, integer, integer) owner to eb_owner;
revoke all on function eb_security.consume_rate_limit(text, integer, integer) from public;
grant execute on function eb_security.consume_rate_limit(text, integer, integer) to eb_app;

comment on function eb_security.break_glass_grant_valid(uuid) is
  'Fail-closed: student-sensitive access requires purpose, reason, recent MFA, second approval, expiry, and non-revocation.';
comment on function eb_security.consume_rate_limit(text, integer, integer) is
  'Atomic hashed-key rate limit; raw identity/network values must never be passed.';
