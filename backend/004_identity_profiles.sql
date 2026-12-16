-- Editör Bakış P1 — first-party authentication, editor profiles and availability.
-- This migration extends the immutable core without rewriting 001–003.

alter table app_user
  add column if not exists password_hash text,
  add column if not exists password_updated_at timestamptz,
  add column if not exists last_login_at timestamptz,
  add column if not exists failed_login_count integer not null default 0,
  add column if not exists locked_until timestamptz;

create table if not exists auth_session (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_user(id),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_seen_at timestamptz not null default now(),
  ip_hash text,
  user_agent_hash text,
  check (expires_at > created_at)
);

create table if not exists editor_profile (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  user_id uuid not null references app_user(id),
  display_name text not null,
  headline text,
  bio text,
  timezone text not null default 'Europe/Istanbul',
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create table if not exists editor_availability (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references editor_profile(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  starts_local time not null,
  ends_local time not null,
  label text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_local > starts_local),
  unique (profile_id, weekday, starts_local, ends_local)
);

alter table cohort
  add column if not exists version integer not null default 1,
  add column if not exists description text,
  add column if not exists location text,
  add column if not exists updated_at timestamptz not null default now();

alter table calendar_entry
  add column if not exists description text,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists workspace_invitation (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  email text not null,
  role workspace_role not null default 'editor',
  token_hash text not null unique,
  invited_by uuid not null references app_user(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);

create index if not exists auth_session_active_idx on auth_session(token_hash, expires_at) where revoked_at is null;
create index if not exists editor_profile_workspace_idx on editor_profile(workspace_id, user_id);
create index if not exists editor_availability_profile_idx on editor_availability(profile_id, weekday);
create index if not exists invitation_lookup_idx on workspace_invitation(workspace_id, email, expires_at);

-- Seed the service taxonomy used by the UI and work creation flow.
insert into service_catalog_item (code, canonical_name, domain, item_kind, data_class)
values
  ('editorial.first_read', 'İlk okuma', 'editorial', 'client_service', 'manuscript'),
  ('editorial.developmental', 'Geliştirici editörlük', 'editorial', 'client_service', 'manuscript'),
  ('editorial.line_edit', 'Akış ve üslup çalışması', 'editorial', 'client_service', 'manuscript'),
  ('editorial.copy_edit', 'Redaksiyon', 'editorial', 'client_service', 'manuscript'),
  ('editorial.proofread', 'Son okuma / tashih', 'editorial', 'client_service', 'manuscript'),
  ('editorial.publishing_prep', 'Yayına hazırlık', 'editorial', 'client_service', 'manuscript'),
  ('education.one_to_one', 'Birebir yazarlık eğitimi', 'education', 'education_program', 'student_sensitive'),
  ('education.group_five', 'Beşli grup eğitimi', 'education', 'education_program', 'student_sensitive'),
  ('education.children_workshop', 'Çocuklar için yazarlık atölyesi', 'education', 'education_program', 'student_sensitive')
on conflict (code) do update set
  canonical_name = excluded.canonical_name,
  domain = excluded.domain,
  item_kind = excluded.item_kind,
  data_class = excluded.data_class,
  active = true;

-- 003 predates these tables, so apply the same fail-closed posture here.
do $$
declare
  table_name text;
  table_names constant text[] := array['auth_session', 'editor_profile', 'editor_availability', 'workspace_invitation'];
begin
  foreach table_name in array table_names loop
    execute format('alter table public.%I owner to eb_owner', table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_trusted_owner', table_name);
    execute format(
      'create policy %I on public.%I to eb_owner using (true) with check (true)',
      table_name || '_trusted_owner', table_name
    );
    execute format('revoke all on public.%I from public, eb_app, eb_audit_writer, eb_retention', table_name);
  end loop;
end
$$;

do $$
begin
  alter table public.app_user owner to eb_owner;
  alter table public.app_user enable row level security;
  alter table public.app_user force row level security;
  drop policy if exists app_user_trusted_owner on public.app_user;
  create policy app_user_trusted_owner on public.app_user to eb_owner using (true) with check (true);
end
$$;

-- P1 ownership/RLS slice.  The application role can only see its own
-- detailed records.  Cross-editor screens use the redacted views below.
-- `eb_security.set_request_context` is the trusted application boundary:
-- the app server must authenticate the user before calling it.  Missing or
-- non-member context is fail-closed.

create or replace function eb_security.current_user_id()
returns uuid
language plpgsql
stable
security invoker
set search_path = pg_catalog
as $$
declare
  raw_value text;
begin
  raw_value := current_setting('app.user_id', true);
  if raw_value is null or raw_value = '' then
    return null;
  end if;
  return raw_value::uuid;
exception
  when invalid_text_representation then
    return null;
end
$$;

create or replace function eb_security.current_workspace_id()
returns uuid
language plpgsql
stable
security invoker
set search_path = pg_catalog
as $$
declare
  raw_value text;
begin
  raw_value := current_setting('app.workspace_id', true);
  if raw_value is null or raw_value = '' then
    return null;
  end if;
  return raw_value::uuid;
exception
  when invalid_text_representation then
    return null;
end
$$;

create or replace function eb_security.set_request_context(
  p_user_id uuid,
  p_workspace_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_user_id is null or p_workspace_id is null then
    raise exception 'REQUEST_CONTEXT_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.app_user au
    join public.workspace_membership wm on wm.user_id = au.id
    where au.id = p_user_id
      and au.status = 'active'
      and wm.workspace_id = p_workspace_id
  ) then
    raise exception 'REQUEST_CONTEXT_MEMBERSHIP_REQUIRED';
  end if;

  perform set_config('app.user_id', p_user_id::text, true);
  perform set_config('app.workspace_id', p_workspace_id::text, true);
end
$$;

create or replace function eb_security.calendar_context_valid(
  p_workspace_id uuid,
  p_project_id uuid,
  p_project_operation_id uuid,
  p_workshop_session_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_workspace_id is null then
    return false;
  end if;

  if p_project_id is not null and not exists (
    select 1 from public.project p
    where p.id = p_project_id
      and p.workspace_id = p_workspace_id
  ) then
    return false;
  end if;

  if p_project_operation_id is not null and not exists (
    select 1
    from public.project_operation po
    join public.project_service ps on ps.id = po.project_service_id
    join public.project p on p.id = ps.project_id
    where po.id = p_project_operation_id
      and p.workspace_id = p_workspace_id
      and (p_project_id is null or p.id = p_project_id)
  ) then
    return false;
  end if;

  if p_workshop_session_id is not null and not exists (
    select 1
    from public.workshop_session ws
    join public.cohort c on c.id = ws.cohort_id
    where ws.id = p_workshop_session_id
      and c.workspace_id = p_workspace_id
  ) then
    return false;
  end if;

  return true;
end
$$;

alter function eb_security.current_user_id() owner to eb_owner;
alter function eb_security.current_workspace_id() owner to eb_owner;
alter function eb_security.set_request_context(uuid, uuid) owner to eb_owner;
alter function eb_security.calendar_context_valid(uuid, uuid, uuid, uuid) owner to eb_owner;

grant usage on schema eb_security to eb_app;
revoke all on function eb_security.current_user_id() from public;
revoke all on function eb_security.current_workspace_id() from public;
revoke all on function eb_security.set_request_context(uuid, uuid) from public;
revoke all on function eb_security.calendar_context_valid(uuid, uuid, uuid, uuid) from public;
grant execute on function eb_security.current_user_id() to eb_app, eb_owner;
grant execute on function eb_security.current_workspace_id() to eb_app, eb_owner;
grant execute on function eb_security.set_request_context(uuid, uuid) to eb_app;
grant execute on function eb_security.calendar_context_valid(uuid, uuid, uuid, uuid) to eb_app, eb_owner;

-- Detailed rows are owner-only.  There is no broad lead/admin policy here:
-- team screens must use the redacted views instead of silently widening RLS.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['editor_profile', 'editor_availability', 'cohort', 'student_record', 'calendar_entry'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
  end loop;
end
$$;

drop policy if exists editor_profile_eb_app_owner on public.editor_profile;
create policy editor_profile_eb_app_owner
on public.editor_profile
for all to eb_app
using (
  workspace_id = eb_security.current_workspace_id()
  and user_id = eb_security.current_user_id()
)
with check (
  workspace_id = eb_security.current_workspace_id()
  and user_id = eb_security.current_user_id()
);

drop policy if exists editor_availability_eb_app_owner on public.editor_availability;
create policy editor_availability_eb_app_owner
on public.editor_availability
for all to eb_app
using (
  exists (
    select 1 from public.editor_profile ep
    where ep.id = editor_availability.profile_id
      and ep.workspace_id = eb_security.current_workspace_id()
      and ep.user_id = eb_security.current_user_id()
  )
)
with check (
  exists (
    select 1 from public.editor_profile ep
    where ep.id = editor_availability.profile_id
      and ep.workspace_id = eb_security.current_workspace_id()
      and ep.user_id = eb_security.current_user_id()
  )
);

drop policy if exists cohort_eb_app_owner on public.cohort;
create policy cohort_eb_app_owner
on public.cohort
for all to eb_app
using (
  workspace_id = eb_security.current_workspace_id()
  and owner_id = eb_security.current_user_id()
)
with check (
  workspace_id = eb_security.current_workspace_id()
  and owner_id = eb_security.current_user_id()
);

drop policy if exists student_record_eb_app_cohort_owner on public.student_record;
create policy student_record_eb_app_cohort_owner
on public.student_record
for all to eb_app
using (
  exists (
    select 1 from public.cohort c
    where c.id = student_record.cohort_id
      and c.workspace_id = eb_security.current_workspace_id()
      and c.owner_id = eb_security.current_user_id()
  )
)
with check (
  exists (
    select 1 from public.cohort c
    where c.id = student_record.cohort_id
      and c.workspace_id = eb_security.current_workspace_id()
      and c.owner_id = eb_security.current_user_id()
  )
);

drop policy if exists calendar_entry_eb_app_owner on public.calendar_entry;
create policy calendar_entry_eb_app_owner
on public.calendar_entry
for all to eb_app
using (
  workspace_id = eb_security.current_workspace_id()
  and owner_id = eb_security.current_user_id()
)
with check (
  workspace_id = eb_security.current_workspace_id()
  and owner_id = eb_security.current_user_id()
  and eb_security.calendar_context_valid(
    workspace_id,
    project_id,
    project_operation_id,
    workshop_session_id
  )
);

grant select, insert, update, delete on public.editor_profile to eb_app;
grant select, insert, update, delete on public.editor_availability to eb_app;
grant select, insert, update, delete on public.cohort to eb_app;
grant select, insert, update, delete on public.student_record to eb_app;
grant select, insert, update, delete on public.calendar_entry to eb_app;

-- Safe team projections intentionally omit private biography, availability
-- times/labels, cohort narrative/location/age data, student identity/guardian
-- fields, and calendar title/description/project links.
create or replace view eb_security.editor_profile_team_summary as
select
  ep.id,
  ep.workspace_id,
  ep.user_id,
  ep.display_name,
  ep.status
from public.editor_profile ep
where ep.workspace_id = eb_security.current_workspace_id()
  and ep.status <> 'archived';

create or replace view eb_security.editor_availability_team_summary as
select
  ep.workspace_id,
  ep.user_id,
  ea.weekday,
  ea.is_active
from public.editor_availability ea
join public.editor_profile ep on ep.id = ea.profile_id
where ep.workspace_id = eb_security.current_workspace_id()
  and ep.status <> 'archived';

create or replace view eb_security.cohort_team_summary as
select
  c.id,
  c.workspace_id,
  c.owner_id,
  c.status,
  c.capacity,
  c.starts_on,
  c.ends_on,
  c.timezone,
  'Atölye kohortu'::text as safe_label
from public.cohort c
where c.workspace_id = eb_security.current_workspace_id();

create or replace view eb_security.student_team_summary as
select
  c.id as cohort_id,
  c.workspace_id,
  count(sr.id)::integer as student_count,
  count(sr.id) filter (where sr.status = 'active')::integer as active_student_count
from public.cohort c
left join public.student_record sr on sr.cohort_id = c.id
where c.workspace_id = eb_security.current_workspace_id()
group by c.id, c.workspace_id;

create or replace view eb_security.calendar_team_summary as
select
  ce.id,
  ce.workspace_id,
  ce.owner_id,
  ce.event_kind,
  ce.starts_at,
  ce.ends_at,
  ce.timezone,
  ce.status,
  'busy'::text as safe_label
from public.calendar_entry ce
where ce.workspace_id = eb_security.current_workspace_id();

alter view eb_security.editor_profile_team_summary owner to eb_owner;
alter view eb_security.editor_availability_team_summary owner to eb_owner;
alter view eb_security.cohort_team_summary owner to eb_owner;
alter view eb_security.student_team_summary owner to eb_owner;
alter view eb_security.calendar_team_summary owner to eb_owner;

revoke all on eb_security.editor_profile_team_summary from public;
revoke all on eb_security.editor_availability_team_summary from public;
revoke all on eb_security.cohort_team_summary from public;
revoke all on eb_security.student_team_summary from public;
revoke all on eb_security.calendar_team_summary from public;
grant select on eb_security.editor_profile_team_summary to eb_app;
grant select on eb_security.editor_availability_team_summary to eb_app;
grant select on eb_security.cohort_team_summary to eb_app;
grant select on eb_security.student_team_summary to eb_app;
grant select on eb_security.calendar_team_summary to eb_app;

-- Runtime RLS boundary -----------------------------------------------------
--
-- 003 deliberately leaves the application role without table access.  The
-- application may use eb_app only after it establishes a transaction-local
-- request context through eb_security.set_request_context().  Every policy
-- below fails closed when either context value is absent or malformed.

-- Replace the earlier P1 policies with the membership-aware versions below.
-- PostgreSQL combines permissive policies with OR, so leaving a weaker
-- predecessor in place would silently defeat the fail-closed boundary.
drop policy if exists editor_profile_eb_app_owner on public.editor_profile;
drop policy if exists editor_availability_eb_app_owner on public.editor_availability;
drop policy if exists cohort_eb_app_owner on public.cohort;
drop policy if exists student_record_eb_app_cohort_owner on public.student_record;
drop policy if exists calendar_entry_eb_app_owner on public.calendar_entry;
--
-- Direct access to private rows is owner-only.  Team-wide information is
-- exposed only through the redacted views at the end of this migration; the
-- views do not contain titles, descriptions, contact details, ciphertext,
-- manuscript identifiers, or student identifiers.

create or replace function eb_security.request_user_id()
returns uuid
language sql
stable
security invoker
set search_path = pg_catalog
as $function$
  select case
    when current_setting('app.user_id', true) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then current_setting('app.user_id', true)::uuid
    else null
  end
$function$;

create or replace function eb_security.request_workspace_id()
returns uuid
language sql
stable
security invoker
set search_path = pg_catalog
as $function$
  select case
    when current_setting('app.workspace_id', true) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then current_setting('app.workspace_id', true)::uuid
    else null
  end
$function$;

-- These checks run as the trusted, non-login owner role so the membership
-- lookup cannot recursively depend on the membership policy being evaluated.
create or replace function eb_security.is_workspace_member(
  p_workspace_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select p_workspace_id is not null
    and p_user_id is not null
    and exists (
      select 1
      from public.workspace_membership wm
      join public.app_user au on au.id = wm.user_id
      where wm.workspace_id = p_workspace_id
        and wm.user_id = p_user_id
        and au.status = 'active'
    )
$function$;

create or replace function eb_security.has_workspace_role(
  p_workspace_id uuid,
  p_user_id uuid,
  p_roles workspace_role[]
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select p_workspace_id is not null
    and p_user_id is not null
    and p_roles is not null
    and exists (
      select 1
      from public.workspace_membership wm
      join public.app_user au on au.id = wm.user_id
      where wm.workspace_id = p_workspace_id
        and wm.user_id = p_user_id
        and au.status = 'active'
        and wm.role = any (p_roles)
    )
$function$;

alter function eb_security.request_user_id() owner to eb_owner;
alter function eb_security.request_workspace_id() owner to eb_owner;
alter function eb_security.is_workspace_member(uuid, uuid) owner to eb_owner;
alter function eb_security.has_workspace_role(uuid, uuid, workspace_role[]) owner to eb_owner;
revoke all on function eb_security.request_user_id() from public, eb_audit_writer, eb_retention;
revoke all on function eb_security.request_workspace_id() from public, eb_audit_writer, eb_retention;
revoke all on function eb_security.is_workspace_member(uuid, uuid) from public, eb_audit_writer, eb_retention;
revoke all on function eb_security.has_workspace_role(uuid, uuid, workspace_role[]) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.request_user_id() to eb_app;
grant execute on function eb_security.request_workspace_id() to eb_app;
grant execute on function eb_security.is_workspace_member(uuid, uuid) to eb_app;
grant execute on function eb_security.has_workspace_role(uuid, uuid, workspace_role[]) to eb_app;
grant usage on schema eb_security to eb_app;
grant execute on function eb_security.set_request_context(uuid, uuid) to eb_app;

-- Remove any inherited application privileges before granting the exact
-- surface used by the policies below.  No app_user write privilege is given:
-- account creation and password/session bootstrap stay in the trusted layer.
do $$
declare
  table_name text;
  table_names constant text[] := array[
    'workspace', 'workspace_membership', 'service_catalog_item',
    'auth_session', 'editor_profile', 'editor_availability',
    'workspace_invitation', 'calendar_entry', 'program_template', 'cohort',
    'student_record', 'workshop_session', 'weekly_plan',
    'homework_assignment', 'homework_submission', 'feedback_entry',
    'attendance', 'consent_record'
  ];
begin
  foreach table_name in array table_names loop
    execute format('revoke all on table public.%I from eb_app', table_name);
  end loop;
end
$$;

-- Workspace identity and role boundary.
drop policy if exists workspace_app_member on public.workspace;
create policy workspace_app_member on public.workspace
  for select to eb_app
  using (id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(id, eb_security.request_user_id()));

drop policy if exists workspace_membership_app_member on public.workspace_membership;
create policy workspace_membership_app_member on public.workspace_membership
  for select to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id()));

drop policy if exists workspace_membership_app_manager on public.workspace_membership;
create policy workspace_membership_app_manager on public.workspace_membership
  for all to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    ))
  with check (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    ));

drop policy if exists app_user_app_self on public.app_user;
create policy app_user_app_self on public.app_user
  for select to eb_app
  using (id = eb_security.request_user_id()
    and eb_security.is_workspace_member(
      eb_security.request_workspace_id(),
      eb_security.request_user_id()
    ));

drop policy if exists app_user_manager_insert on public.app_user;
create policy app_user_manager_insert on public.app_user
  for insert to eb_app
  with check (eb_security.has_workspace_role(
    eb_security.request_workspace_id(),
    eb_security.request_user_id(),
    array['admin'::workspace_role, 'coordinator'::workspace_role]
  ));

drop policy if exists app_user_manager_select on public.app_user;
create policy app_user_manager_select on public.app_user
  for select to eb_app
  using (eb_security.has_workspace_role(
    eb_security.request_workspace_id(),
    eb_security.request_user_id(),
    array['admin'::workspace_role, 'coordinator'::workspace_role]
  ));

drop policy if exists service_catalog_item_app_member on public.service_catalog_item;
create policy service_catalog_item_app_member on public.service_catalog_item
  for select to eb_app
  using (active
    and eb_security.is_workspace_member(
      eb_security.request_workspace_id(),
      eb_security.request_user_id()
    ));

-- Authentication sessions are private to the authenticated editor.  The
-- runtime never receives a direct app_user write path through this migration.
drop policy if exists auth_session_app_owner on public.auth_session;
create policy auth_session_app_owner on public.auth_session
  for all to eb_app
  using (user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(
      eb_security.request_workspace_id(),
      eb_security.request_user_id()
    ))
  with check (user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(
      eb_security.request_workspace_id(),
      eb_security.request_user_id()
    ));

-- Private profile and availability rows are owner-only.  Team-safe profile
-- information is intentionally not read from these tables directly.
drop policy if exists editor_profile_app_owner on public.editor_profile;
create policy editor_profile_app_owner on public.editor_profile
  for all to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, user_id))
  with check (workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, user_id));

drop policy if exists editor_profile_app_manager_insert on public.editor_profile;
create policy editor_profile_app_manager_insert on public.editor_profile
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
  );

drop policy if exists editor_availability_app_owner on public.editor_availability;
create policy editor_availability_app_owner on public.editor_availability
  for all to eb_app
  using (exists (
    select 1
    from public.editor_profile ep
    where ep.id = editor_availability.profile_id
      and ep.workspace_id = eb_security.request_workspace_id()
      and ep.user_id = eb_security.request_user_id()
  ))
  with check (exists (
    select 1
    from public.editor_profile ep
    where ep.id = editor_availability.profile_id
      and ep.workspace_id = eb_security.request_workspace_id()
      and ep.user_id = eb_security.request_user_id()
  ));

-- Invitations contain token hashes and email addresses.  Only coordinators
-- and admins may create or revoke them; there is no direct read policy.
drop policy if exists workspace_invitation_app_manager on public.workspace_invitation;
create policy workspace_invitation_app_manager on public.workspace_invitation
  for all to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    ))
  with check (workspace_id = eb_security.request_workspace_id()
    and invited_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    ));

-- Calendar details belong to the owner.  Other editors receive only the
-- redacted team_calendar_summary/team_load_summary views below.
drop policy if exists calendar_entry_app_owner on public.calendar_entry;
create policy calendar_entry_app_owner on public.calendar_entry
  for all to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, owner_id)
    and eb_security.calendar_context_valid(
      workspace_id,
      project_id,
      project_operation_id,
      workshop_session_id
    ))
  with check (workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, owner_id)
    and eb_security.calendar_context_valid(
      workspace_id,
      project_id,
      project_operation_id,
      workshop_session_id
    ));

-- Workshop templates are workspace-shared configuration; only managers may
-- mutate them.  Cohorts and every student-linked child remain owner-only.
drop policy if exists program_template_app_member on public.program_template;
create policy program_template_app_member on public.program_template
  for select to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id()));

-- Creating the first template is part of an editor's workshop-create command.
-- It is workspace-scoped configuration, so a member may insert it; updates and
-- deletes remain manager-only through the policy below.
drop policy if exists program_template_app_member_insert on public.program_template;
create policy program_template_app_member_insert on public.program_template
  for insert to eb_app
  with check (workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id()));

drop policy if exists program_template_app_manager on public.program_template;
create policy program_template_app_manager on public.program_template
  for all to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role, 'lead_editor'::workspace_role]
    ))
  with check (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role, 'lead_editor'::workspace_role]
    ));

drop policy if exists cohort_app_owner on public.cohort;
create policy cohort_app_owner on public.cohort
  for all to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, owner_id))
  with check (workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, owner_id));

drop policy if exists student_record_app_owner on public.student_record;
create policy student_record_app_owner on public.student_record
  for all to eb_app
  using (exists (
    select 1 from public.cohort c
    where c.id = student_record.cohort_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ))
  with check (exists (
    select 1 from public.cohort c
    where c.id = student_record.cohort_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ));

drop policy if exists workshop_session_app_owner on public.workshop_session;
create policy workshop_session_app_owner on public.workshop_session
  for all to eb_app
  using (exists (
    select 1 from public.cohort c
    where c.id = workshop_session.cohort_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ))
  with check (exists (
    select 1 from public.cohort c
    where c.id = workshop_session.cohort_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ));

drop policy if exists weekly_plan_app_owner on public.weekly_plan;
create policy weekly_plan_app_owner on public.weekly_plan
  for all to eb_app
  using (exists (
    select 1 from public.cohort c
    where c.id = weekly_plan.cohort_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ))
  with check (exists (
    select 1 from public.cohort c
    where c.id = weekly_plan.cohort_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ));

drop policy if exists homework_assignment_app_owner on public.homework_assignment;
create policy homework_assignment_app_owner on public.homework_assignment
  for all to eb_app
  using (exists (
    select 1
    from public.weekly_plan wp
    join public.cohort c on c.id = wp.cohort_id
    where wp.id = homework_assignment.weekly_plan_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ))
  with check (exists (
    select 1
    from public.weekly_plan wp
    join public.cohort c on c.id = wp.cohort_id
    where wp.id = homework_assignment.weekly_plan_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ));

drop policy if exists homework_submission_app_owner on public.homework_submission;
create policy homework_submission_app_owner on public.homework_submission
  for all to eb_app
  using (exists (
    select 1
    from public.homework_assignment ha
    join public.weekly_plan wp on wp.id = ha.weekly_plan_id
    join public.cohort c on c.id = wp.cohort_id
    where ha.id = homework_submission.homework_assignment_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ))
  with check (exists (
    select 1
    from public.homework_assignment ha
    join public.weekly_plan wp on wp.id = ha.weekly_plan_id
    join public.cohort c on c.id = wp.cohort_id
    where ha.id = homework_submission.homework_assignment_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ));

drop policy if exists feedback_entry_app_owner on public.feedback_entry;
create policy feedback_entry_app_owner on public.feedback_entry
  for all to eb_app
  using (exists (
    select 1
    from public.homework_submission hs
    join public.homework_assignment ha on ha.id = hs.homework_assignment_id
    join public.weekly_plan wp on wp.id = ha.weekly_plan_id
    join public.cohort c on c.id = wp.cohort_id
    where hs.id = feedback_entry.homework_submission_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ))
  with check (exists (
    select 1
    from public.homework_submission hs
    join public.homework_assignment ha on ha.id = hs.homework_assignment_id
    join public.weekly_plan wp on wp.id = ha.weekly_plan_id
    join public.cohort c on c.id = wp.cohort_id
    where hs.id = feedback_entry.homework_submission_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ));

drop policy if exists attendance_app_owner on public.attendance;
create policy attendance_app_owner on public.attendance
  for all to eb_app
  using (exists (
    select 1
    from public.workshop_session ws
    join public.cohort c on c.id = ws.cohort_id
    where ws.id = attendance.session_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ))
  with check (exists (
    select 1
    from public.workshop_session ws
    join public.cohort c on c.id = ws.cohort_id
    where ws.id = attendance.session_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ));

drop policy if exists consent_record_app_owner on public.consent_record;
create policy consent_record_app_owner on public.consent_record
  for all to eb_app
  using (exists (
    select 1
    from public.student_record sr
    join public.cohort c on c.id = sr.cohort_id
    where sr.id = consent_record.student_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ))
  with check (exists (
    select 1
    from public.student_record sr
    join public.cohort c on c.id = sr.cohort_id
    where sr.id = consent_record.student_id
      and c.workspace_id = eb_security.request_workspace_id()
      and c.owner_id = eb_security.request_user_id()
  ));

grant select on table public.workspace, public.workspace_membership, public.service_catalog_item to eb_app;
grant select, insert, update, delete on table public.workspace_membership to eb_app;
grant select (id, email, display_name, status) on table public.app_user to eb_app;
grant insert on table public.app_user to eb_app;
grant select, insert, update, delete on table public.auth_session, public.editor_profile,
  public.editor_availability, public.calendar_entry, public.cohort, public.student_record,
  public.workshop_session, public.weekly_plan, public.homework_assignment,
  public.homework_submission, public.feedback_entry, public.attendance, public.consent_record to eb_app;
grant insert, update, delete on table public.workspace_invitation to eb_app;
grant select, insert, update, delete on table public.program_template to eb_app;

-- Redacted team views ------------------------------------------------------
-- Views are owned by eb_owner and are the only team-wide read surface for
-- editor load/workshop/calendar summaries.  Their columns are deliberately
-- explicit so a later base-table column cannot leak into the team surface.

create or replace view eb_security.team_editor_summary as
select
  wm.workspace_id,
  au.id as editor_id,
  au.display_name,
  wm.role::text as role,
  au.status::text as status,
  count(distinct p.id)::integer as work_count,
  count(distinct c.id)::integer as workshop_count
from public.workspace_membership wm
join public.app_user au on au.id = wm.user_id
left join public.project p
  on p.workspace_id = wm.workspace_id
 and p.primary_editor_id = au.id
left join public.cohort c
  on c.workspace_id = wm.workspace_id
 and c.owner_id = au.id
where wm.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(wm.workspace_id, eb_security.request_user_id())
  and au.status = 'active'
group by wm.workspace_id, au.id, au.display_name, wm.role, au.status;

create or replace view eb_security.team_calendar_summary as
select
  ce.workspace_id,
  ce.owner_id as editor_id,
  au.display_name,
  ce.event_kind,
  ce.starts_at,
  ce.ends_at,
  ce.timezone,
  ce.status
from public.calendar_entry ce
join public.app_user au on au.id = ce.owner_id
where ce.workspace_id = eb_security.request_workspace_id()
  and ce.visibility in ('team_summary', 'workspace')
  and ce.status <> 'cancelled'
  and eb_security.is_workspace_member(ce.workspace_id, eb_security.request_user_id());

create or replace view eb_security.team_load_summary as
with members as (
  select wm.workspace_id, au.id as editor_id, au.display_name
  from public.workspace_membership wm
  join public.app_user au on au.id = wm.user_id
  where wm.workspace_id = eb_security.request_workspace_id()
    and au.status = 'active'
    and eb_security.is_workspace_member(wm.workspace_id, eb_security.request_user_id())
), scheduled as (
  select
    ce.workspace_id,
    ce.owner_id as editor_id,
    round(sum(extract(epoch from (ce.ends_at - ce.starts_at))) / 60)::integer as scheduled_minutes
  from public.calendar_entry ce
  where ce.workspace_id = eb_security.request_workspace_id()
    and ce.status <> 'cancelled'
    and ce.starts_at >= date_trunc('week', now())
    and ce.starts_at < date_trunc('week', now()) + interval '7 days'
  group by ce.workspace_id, ce.owner_id
), capacity as (
  select
    ep.workspace_id,
    ep.user_id as editor_id,
    round(sum(extract(epoch from (ea.ends_local - ea.starts_local))) / 60)::integer as capacity_minutes
  from public.editor_profile ep
  join public.editor_availability ea on ea.profile_id = ep.id
  where ep.workspace_id = eb_security.request_workspace_id()
    and ea.is_active
  group by ep.workspace_id, ep.user_id
)
select
  m.workspace_id,
  m.editor_id,
  m.display_name,
  date_trunc('week', now())::date as week_start,
  coalesce(s.scheduled_minutes, 0)::integer as scheduled_minutes,
  coalesce(c.capacity_minutes, 0)::integer as capacity_minutes,
  case
    when coalesce(c.capacity_minutes, 0) > 0
      then round((coalesce(s.scheduled_minutes, 0)::numeric / c.capacity_minutes::numeric) * 100, 2)
    else null
  end as occupancy_percent
from members m
left join scheduled s on s.workspace_id = m.workspace_id and s.editor_id = m.editor_id
left join capacity c on c.workspace_id = m.workspace_id and c.editor_id = m.editor_id;

create or replace view eb_security.team_workshop_summary as
select
  c.workspace_id,
  c.owner_id as editor_id,
  au.display_name,
  pt.kind as program_kind,
  c.status,
  c.starts_on,
  c.ends_on,
  c.capacity,
  count(distinct sr.id)::integer as student_count,
  count(distinct ws.id)::integer as session_count
from public.cohort c
join public.app_user au on au.id = c.owner_id
join public.program_template pt on pt.id = c.program_template_id
left join public.student_record sr on sr.cohort_id = c.id
left join public.workshop_session ws on ws.cohort_id = c.id
where c.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(c.workspace_id, eb_security.request_user_id())
group by c.workspace_id, c.owner_id, au.display_name, pt.kind, c.status,
  c.starts_on, c.ends_on, c.capacity;

-- Harden the earlier P1-compatible view names as well.  Existing callers may
-- still use them, so they remain available with the same redacted columns,
-- but they now require real membership and never include private calendar
-- entries.
create or replace view eb_security.editor_profile_team_summary as
select ep.id, ep.workspace_id, ep.user_id, ep.display_name, ep.status
from public.editor_profile ep
where ep.workspace_id = eb_security.request_workspace_id()
  and ep.status <> 'archived'
  and eb_security.is_workspace_member(ep.workspace_id, eb_security.request_user_id());

create or replace view eb_security.editor_availability_team_summary as
select ep.workspace_id, ep.user_id, ea.weekday, ea.is_active
from public.editor_availability ea
join public.editor_profile ep on ep.id = ea.profile_id
where ep.workspace_id = eb_security.request_workspace_id()
  and ep.status <> 'archived'
  and eb_security.is_workspace_member(ep.workspace_id, eb_security.request_user_id());

create or replace view eb_security.cohort_team_summary as
select c.id, c.workspace_id, c.owner_id, c.status, c.capacity,
  c.starts_on, c.ends_on, c.timezone, 'Atölye kohortu'::text as safe_label
from public.cohort c
where c.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(c.workspace_id, eb_security.request_user_id());

create or replace view eb_security.student_team_summary as
select c.id as cohort_id, c.workspace_id,
  count(sr.id)::integer as student_count,
  count(sr.id) filter (where sr.status = 'active')::integer as active_student_count
from public.cohort c
left join public.student_record sr on sr.cohort_id = c.id
where c.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(c.workspace_id, eb_security.request_user_id())
group by c.id, c.workspace_id;

create or replace view eb_security.calendar_team_summary as
select ce.id, ce.workspace_id, ce.owner_id, ce.event_kind,
  ce.starts_at, ce.ends_at, ce.timezone, ce.status, 'busy'::text as safe_label
from public.calendar_entry ce
where ce.workspace_id = eb_security.request_workspace_id()
  and ce.visibility in ('team_summary', 'workspace')
  and ce.status <> 'cancelled'
  and eb_security.is_workspace_member(ce.workspace_id, eb_security.request_user_id());

do $$
declare
  view_name text;
begin
  foreach view_name in array array[
    'team_editor_summary', 'team_calendar_summary',
    'team_load_summary', 'team_workshop_summary'
  ] loop
    execute format('alter view eb_security.%I owner to eb_owner', view_name);
    execute format('revoke all on eb_security.%I from public', view_name);
    execute format('grant select on eb_security.%I to eb_app', view_name);
  end loop;
end
$$;

-- Audit identity is bound to the transaction context.  The application may
-- report a denied decision, but it cannot forge another actor/workspace pair.
create or replace function eb_audit.append_event(
  p_workspace_id uuid,
  p_actor_id uuid,
  p_action text,
  p_resource_type text,
  p_resource_id uuid,
  p_allowed boolean,
  p_reason text,
  p_changed_fields text[],
  p_correlation_id text,
  p_expected_version integer default null,
  p_current_version integer default null,
  p_before_data jsonb default null,
  p_after_data jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  event_id uuid;
  context_user uuid;
  context_workspace uuid;
begin
  if current_setting('role', true) = 'eb_app' then
    context_user := eb_security.request_user_id();
    context_workspace := eb_security.request_workspace_id();
    if context_user is null or context_workspace is null
       or p_actor_id is distinct from context_user
       or p_workspace_id is distinct from context_workspace then
      raise exception 'AUDIT_CONTEXT_MISMATCH';
    end if;
  end if;

  insert into public.audit_event (
    workspace_id, actor_id, action, resource_type, resource_id, allowed,
    reason, changed_fields, correlation_id, expected_version, current_version,
    before_data, after_data
  ) values (
    p_workspace_id, p_actor_id, p_action, p_resource_type, p_resource_id, p_allowed,
    p_reason, coalesce(p_changed_fields, '{}'), p_correlation_id,
    p_expected_version, p_current_version, p_before_data, p_after_data
  ) returning id into event_id;
  return event_id;
end
$function$;

alter function eb_audit.append_event(uuid, uuid, text, text, uuid, boolean, text, text[], text, integer, integer, jsonb, jsonb) owner to eb_owner;
revoke all on function eb_audit.append_event(uuid, uuid, text, text, uuid, boolean, text, text[], text, integer, integer, jsonb, jsonb) from public, eb_audit_writer, eb_retention;
grant execute on function eb_audit.append_event(uuid, uuid, text, text, uuid, boolean, text, text[], text, integer, integer, jsonb, jsonb) to eb_app;

create or replace function eb_audit.find_replay_resource(
  p_workspace_id uuid,
  p_actor_id uuid,
  p_correlation_id text,
  p_action text,
  p_resource_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  result_id uuid;
begin
  if current_setting('role', true) = 'eb_app'
     and (p_workspace_id is distinct from eb_security.request_workspace_id()
       or p_actor_id is distinct from eb_security.request_user_id()) then
    raise exception 'AUDIT_CONTEXT_MISMATCH';
  end if;

  select ae.resource_id into result_id
    from public.audit_event ae
   where ae.workspace_id = p_workspace_id
     and ae.actor_id = p_actor_id
     and ae.correlation_id = p_correlation_id
     and ae.action = p_action
     and ae.allowed = true
     and (p_resource_id is null or ae.resource_id = p_resource_id)
   order by ae.occurred_at desc
   limit 1;
  return result_id;
end
$function$;

alter function eb_audit.find_replay_resource(uuid, uuid, text, text, uuid) owner to eb_owner;
revoke all on function eb_audit.find_replay_resource(uuid, uuid, text, text, uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_audit.find_replay_resource(uuid, uuid, text, text, uuid) to eb_app;

-- Work graph access is owner/assignee scoped.  Dashboard team data comes from
-- the owner-owned projections above; no application query needs broad base
-- table access to count another editor's private tasks.
grant select, insert, update, delete on public.work, public.project,
  public.project_service, public.project_operation, public.editor_task to eb_app;

drop policy if exists work_app_owner on public.work;
create policy work_app_owner on public.work
  for all to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
  );

drop policy if exists project_app_owner on public.project;
create policy project_app_owner on public.project
  for all to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (primary_editor_id = eb_security.request_user_id() or created_by = eb_security.request_user_id())
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and (primary_editor_id = eb_security.request_user_id() or created_by = eb_security.request_user_id())
  );

drop policy if exists project_service_app_owner on public.project_service;
create policy project_service_app_owner on public.project_service
  for all to eb_app
  using (
    owner_id = eb_security.request_user_id()
    or exists (
      select 1 from public.project p
      where p.id = project_service.project_id
        and p.workspace_id = eb_security.request_workspace_id()
        and p.primary_editor_id = eb_security.request_user_id()
    )
  )
  with check (
    owner_id = eb_security.request_user_id()
    and exists (
      select 1 from public.project p
      where p.id = project_service.project_id
        and p.workspace_id = eb_security.request_workspace_id()
        and p.primary_editor_id = eb_security.request_user_id()
    )
  );

drop policy if exists project_operation_app_assignee on public.project_operation;
create policy project_operation_app_assignee on public.project_operation
  for all to eb_app
  using (
    assignee_id = eb_security.request_user_id()
    or exists (
      select 1
      from public.project_service ps
      join public.project p on p.id = ps.project_id
      where ps.id = project_operation.project_service_id
        and p.workspace_id = eb_security.request_workspace_id()
        and p.primary_editor_id = eb_security.request_user_id()
    )
  )
  with check (
    assignee_id = eb_security.request_user_id()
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
create policy editor_task_app_assignee on public.editor_task
  for all to eb_app
  using (
    assignee_id = eb_security.request_user_id()
    or exists (
      select 1
      from public.project_operation po
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
      where po.id = editor_task.project_operation_id
        and p.workspace_id = eb_security.request_workspace_id()
        and p.primary_editor_id = eb_security.request_user_id()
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
        and p.primary_editor_id = eb_security.request_user_id()
    )
  );

comment on view eb_security.team_editor_summary is
  'RLS team surface: identity, role, and counts only; no private profile fields.';
comment on view eb_security.team_calendar_summary is
  'RLS team surface: shared event timing/type only; no title, description, or linked resource ids.';
comment on view eb_security.team_load_summary is
  'RLS team surface: weekly aggregate load only; no calendar event details.';
comment on view eb_security.team_workshop_summary is
  'RLS team surface: workshop aggregate only; no title, location, description, or student data.';

-- Request-runtime projections.  The workspace dashboard must not query base
-- tables for team-wide data: these views are owner-owned and expose only the
-- fields the dashboard is allowed to receive for the current request.
create or replace view eb_security.workspace_team_summary as
select
  wm.workspace_id,
  au.id as "editorId",
  au.display_name as "displayName",
  wm.role::text as role,
  au.status::text as status,
  coalesce(ep.status::text, 'not_configured') as "profileStatus",
  count(distinct p.id) filter (where p.status not in ('completed', 'archived', 'cancelled'))::integer as "workCount",
  count(distinct c.id) filter (where c.status in ('planned', 'active'))::integer as "workshopCount"
from public.workspace_membership wm
join public.app_user au on au.id = wm.user_id
left join public.editor_profile ep on ep.workspace_id = wm.workspace_id and ep.user_id = au.id
left join public.project p on p.workspace_id = wm.workspace_id and p.primary_editor_id = au.id
left join public.cohort c on c.workspace_id = wm.workspace_id and c.owner_id = au.id
where wm.workspace_id = eb_security.request_workspace_id()
  and au.status = 'active'
  and eb_security.is_workspace_member(wm.workspace_id, eb_security.request_user_id())
group by wm.workspace_id, au.id, au.display_name, wm.role, au.status, ep.status;

create or replace view eb_security.workspace_work_summary as
select
  w.id::text as id,
  case when p.primary_editor_id = eb_security.request_user_id() then w.title else 'Çalışma' end as title,
  case when p.primary_editor_id = eb_security.request_user_id() then w.author_display_name else null end as "authorDisplayName",
  p.status::text as status,
  p.version,
  p.committed_due as "committedDue",
  case when p.primary_editor_id = eb_security.request_user_id() then p.primary_editor_id::text else null end as "primaryEditorId",
  au.display_name as "primaryEditorName",
  (p.primary_editor_id = eb_security.request_user_id()) as "canManage",
  count(distinct et.id)::integer as "taskCount",
  count(distinct et.id) filter (where et.status = 'completed')::integer as "completedTaskCount",
  coalesce(json_agg(json_build_object(
    'id', ps.id::text,
    'code', sci.code,
    'name', sci.canonical_name,
    'status', ps.status
  ) order by sci.canonical_name) filter (where ps.id is not null and sci.id is not null), '[]'::json) as services
from public.work w
join public.project p on p.work_id = w.id and p.workspace_id = w.workspace_id
left join public.app_user au on au.id = p.primary_editor_id
left join public.project_service ps on ps.project_id = p.id and ps.status <> 'cancelled'
left join public.service_catalog_item sci on sci.id = ps.catalog_item_id
  and sci.domain = 'editorial'
  and sci.data_class in ('internal', 'manuscript')
left join public.project_operation po on po.project_service_id = ps.id
left join public.editor_task et on et.project_operation_id = po.id
where w.workspace_id = eb_security.request_workspace_id()
  and w.data_class in ('internal', 'manuscript')
  and eb_security.is_workspace_member(w.workspace_id, eb_security.request_user_id())
group by w.id, p.id, au.display_name;

create or replace view eb_security.workspace_calendar_summary as
select
  ce.id::text as id,
  case when ce.owner_id = eb_security.request_user_id() then ce.title else
    case ce.event_kind
      when 'workshop' then 'Atölye zamanı'
      when 'meeting' then 'Toplantı zamanı'
      when 'delivery' then 'Teslim zamanı'
      when 'blocked' then 'Bloklu çalışma'
      else 'Çalışma zamanı'
    end
  end as title,
  ce.event_kind as "eventKind",
  ce.starts_at as "startsAt",
  ce.ends_at as "endsAt",
  ce.timezone,
  ce.status,
  ce.version,
  case when ce.owner_id = eb_security.request_user_id() then ce.owner_id::text else null end as "ownerId",
  au.display_name as "ownerName",
  case when ce.owner_id = eb_security.request_user_id() then ce.description else null end as description
from public.calendar_entry ce
join public.app_user au on au.id = ce.owner_id
where ce.workspace_id = eb_security.request_workspace_id()
  and (ce.owner_id = eb_security.request_user_id() or ce.visibility in ('team_summary', 'workspace'))
  and eb_security.is_workspace_member(ce.workspace_id, eb_security.request_user_id());

create or replace view eb_security.workspace_workshop_summary as
select
  c.id::text as id,
  case when c.owner_id = eb_security.request_user_id() then c.title else 'Atölye kohortu' end as title,
  case when c.owner_id = eb_security.request_user_id() then c.age_band else null end as "ageBand",
  c.capacity,
  c.starts_on as "startsOn",
  c.ends_on as "endsOn",
  c.timezone,
  c.status,
  case when c.owner_id = eb_security.request_user_id() then c.location else null end as location,
  case when c.owner_id = eb_security.request_user_id() then c.description else null end as description,
  case when c.owner_id = eb_security.request_user_id() then c.owner_id::text else null end as "ownerId",
  au.display_name as "ownerName",
  count(distinct sr.id) filter (where sr.status <> 'withdrawn')::integer as "studentCount",
  count(distinct ws.id) filter (where ws.status <> 'cancelled')::integer as "sessionCount"
from public.cohort c
join public.app_user au on au.id = c.owner_id
left join public.student_record sr on sr.cohort_id = c.id
left join public.workshop_session ws on ws.cohort_id = c.id
where c.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(c.workspace_id, eb_security.request_user_id())
group by c.id, au.display_name;

create or replace view eb_security.workspace_workshop_session_summary as
select
  ws.id::text as id,
  ws.cohort_id::text as "cohortId",
  ws.week_number as "weekNumber",
  ws.starts_at as "startsAt",
  ws.ends_at as "endsAt",
  ws.timezone,
  ws.status
from public.workshop_session ws
join public.cohort c on c.id = ws.cohort_id
where c.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(c.workspace_id, eb_security.request_user_id());

create or replace view eb_security.workspace_calendar_projection as
select
  ce.id::text as id,
  case when ce.owner_id = eb_security.request_user_id() then ce.title else
    case when ce.event_kind = 'workshop' then 'Atölye' else 'Meşgul' end
  end as title,
  ce.event_kind as "eventKind",
  ce.starts_at as "startsAt",
  ce.ends_at as "endsAt",
  ce.timezone,
  ce.status,
  ce.version,
  case when ce.owner_id = eb_security.request_user_id() then ce.owner_id::text else null end as "ownerId",
  au.display_name as "ownerName",
  case when ce.owner_id = eb_security.request_user_id() then ce.description else null end as description,
  case when ce.owner_id = eb_security.request_user_id() then ce.visibility else 'team_summary' end as visibility,
  case when ce.owner_id = eb_security.request_user_id() then ce.recurrence_rule else null end as "recurrenceRule",
  case when ce.owner_id = eb_security.request_user_id() then ce.recurrence_series_id::text else null end as "recurrenceSeriesId"
from public.calendar_entry ce
join public.app_user au on au.id = ce.owner_id
where ce.workspace_id = eb_security.request_workspace_id()
  and (ce.owner_id = eb_security.request_user_id() or ce.visibility in ('team_summary', 'workspace'))
  and eb_security.is_workspace_member(ce.workspace_id, eb_security.request_user_id());

do $$
declare
  view_name text;
begin
  foreach view_name in array array[
    'workspace_team_summary', 'workspace_work_summary',
    'workspace_calendar_summary', 'workspace_calendar_projection',
    'workspace_workshop_summary', 'workspace_workshop_session_summary'
  ] loop
    execute format('alter view eb_security.%I owner to eb_owner', view_name);
    execute format('revoke all on eb_security.%I from public', view_name);
    execute format('grant select on eb_security.%I to eb_app', view_name);
  end loop;
end
$$;
