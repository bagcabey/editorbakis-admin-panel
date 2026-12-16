-- Editör Bakış P0-3 — trusted runtime roles, RLS, and append-only audit boundary.
-- This migration is deliberately fail-closed: the application role has no direct
-- table access. Mutations go through controlled SECURITY DEFINER functions.

-- PostgreSQL 16+/Neon lets a CREATEROLE owner opt into SET ROLE and INHERIT
-- membership for roles it creates. Without this transaction-local setting,
-- Neon correctly rejects the later ownership transfer even though role
-- creation itself succeeds.
set local createrole_self_grant = 'set, inherit';

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'eb_owner') then
    create role eb_owner nologin noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'eb_migrator') then
    create role eb_migrator nologin noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'eb_app') then
    create role eb_app nologin noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'eb_audit_writer') then
    create role eb_audit_writer nologin noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'eb_retention') then
    create role eb_retention nologin noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
end
$$;

-- Neon does not allow a non-superuser database owner to ALTER ROLE attributes.
-- The CREATE ROLE statements above already apply the least-privilege attributes
-- on first creation.  Existing self-hosted roles are hardened only when the
-- migration connection is itself a superuser.
do $$
begin
  if exists (
    select 1 from pg_roles
    where rolname = current_user and rolsuper
  ) then
    alter role eb_owner noinherit nosuperuser nocreatedb nocreaterole nobypassrls nologin;
    alter role eb_migrator noinherit nosuperuser nocreatedb nocreaterole nobypassrls nologin;
    alter role eb_app noinherit nosuperuser nocreatedb nocreaterole nobypassrls nologin;
    alter role eb_audit_writer noinherit nosuperuser nocreatedb nocreaterole nobypassrls nologin;
    alter role eb_retention noinherit nosuperuser nocreatedb nocreaterole nobypassrls nologin;
  end if;
end
$$;

-- Ownership transfers require SET ROLE to the target owner.  A Neon role that
-- creates these helpers has ADMIN over them, so make that membership explicit;
-- this also keeps ALTER TABLE ... OWNER TO deterministic on self-hosted Postgres.
do $$
declare
  actor text := current_user;
  role_name text;
begin
  -- The same non-superuser connection may serve the Next.js runtime.  It must
  -- be able to enter the least-privilege app role, while trusted migrations
  -- still retain explicit ownership roles.
  foreach role_name in array array['eb_owner', 'eb_migrator', 'eb_app'] loop
    if not exists (
      select 1
      from pg_auth_members m
      join pg_roles member_role on member_role.oid = m.member
      join pg_roles granted_role on granted_role.oid = m.roleid
      where member_role.rolname = actor
        and granted_role.rolname = role_name
    ) then
      execute format('grant %I to %I', role_name, actor);
    end if;
  end loop;
end
$$;

-- The public schema must not be writable by the PUBLIC pseudo-role.
revoke create on schema public from public;
grant create on schema public to eb_owner, eb_migrator;

create schema if not exists eb_security authorization eb_owner;
create schema if not exists eb_audit authorization eb_owner;
revoke all on schema eb_security from public;
revoke all on schema eb_audit from public;
grant usage on schema eb_audit to eb_app;

-- RLS is enabled and forced for every user-data table. The only direct table
-- policy is for the trusted owner role; eb_app has no table privilege at all.
do $$
declare
  table_name text;
  table_names constant text[] := array[
    'workspace', 'app_user', 'workspace_membership', 'work', 'service_catalog_item',
    'project', 'project_service', 'file_version', 'project_operation', 'editor_task',
    'review', 'quality_check', 'operation_dependency', 'revision_round',
    'deliverable_definition', 'delivery_event', 'calendar_entry', 'notification',
    'access_grant', 'program_template', 'cohort', 'student_record', 'workshop_session',
    'weekly_plan', 'homework_assignment', 'homework_submission', 'feedback_entry',
    'attendance', 'consent_record', 'retention_record', 'audit_event'
  ];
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

-- schema_migration is controlled by the migration role once it exists.
do $$
begin
  if to_regclass('public.schema_migration') is not null then
    alter table public.schema_migration owner to eb_migrator;
  end if;
end
$$;

create or replace function eb_security.set_request_context(
  p_user_id uuid,
  p_workspace_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if p_user_id is null or p_workspace_id is null then
    raise exception 'REQUEST_CONTEXT_REQUIRED';
  end if;
  perform set_config('app.user_id', p_user_id::text, true);
  perform set_config('app.workspace_id', p_workspace_id::text, true);
end
$$;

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
as $$
declare
  event_id uuid;
  context_user uuid;
  context_workspace uuid;
begin
  -- eb_app may append only for the transaction-local identity established by
  -- set_request_context.  Trusted owner maintenance remains explicit and is
  -- not allowed to masquerade as an application request.
  if current_setting('role', true) = 'eb_app' then
    if current_setting('app.user_id', true) is null
       or current_setting('app.workspace_id', true) is null
       or current_setting('app.user_id', true) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or current_setting('app.workspace_id', true) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'AUDIT_CONTEXT_MISMATCH';
    end if;
    context_user := current_setting('app.user_id', true)::uuid;
    context_workspace := current_setting('app.workspace_id', true)::uuid;
    if p_actor_id is distinct from context_user or p_workspace_id is distinct from context_workspace then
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
  )
  returning id into event_id;
  return event_id;
end
$$;

alter function eb_security.set_request_context(uuid, uuid) owner to eb_owner;
alter function eb_audit.append_event(uuid, uuid, text, text, uuid, boolean, text, text[], text, integer, integer, jsonb, jsonb) owner to eb_owner;
revoke all on function eb_security.set_request_context(uuid, uuid) from public, eb_app, eb_audit_writer, eb_retention;
revoke all on function eb_audit.append_event(uuid, uuid, text, text, uuid, boolean, text, text[], text, integer, integer, jsonb, jsonb) from public, eb_audit_writer, eb_retention;
grant execute on function eb_audit.append_event(uuid, uuid, text, text, uuid, boolean, text, text[], text, integer, integer, jsonb, jsonb) to eb_app;

create or replace function public.deny_audit_mutation()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  raise exception 'AUDIT_EVENT_APPEND_ONLY';
end
$$;

alter function public.deny_audit_mutation() owner to eb_owner;
drop trigger if exists audit_event_append_only on public.audit_event;
create trigger audit_event_append_only
before update or delete on public.audit_event
for each row execute function public.deny_audit_mutation();

drop trigger if exists audit_event_no_truncate on public.audit_event;
create trigger audit_event_no_truncate
before truncate on public.audit_event
for each statement execute function public.deny_audit_mutation();

comment on table public.audit_event is
  'Append-only by trigger, FORCE RLS, and runtime role. Corrections are new audit events; retention requires a controlled procedure and its own audit event.';
