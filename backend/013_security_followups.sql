-- Editör Bakış — Slice 1 security follow-ups.
-- This migration closes the remaining auth-boundary gaps without broadening
-- application privileges. It is intentionally additive and fail-closed.

-- Membership state belongs to the workspace relationship, not the global user
-- record. A suspension in workspace A must not suspend the same editor in B.
alter table public.workspace_membership
  add column if not exists membership_status text not null default 'active';

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'workspace_membership_status_check'
       and conrelid = 'public.workspace_membership'::regclass
  ) then
    alter table public.workspace_membership
      add constraint workspace_membership_status_check
      check (membership_status in ('active', 'suspended', 'deactivated'));
  end if;
end
$$;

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
         and wm.membership_status = 'active'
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
         and wm.membership_status = 'active'
         and au.status = 'active'
         and wm.role = any (p_roles)
    )
$function$;

alter function eb_security.is_workspace_member(uuid, uuid) owner to eb_owner;
alter function eb_security.has_workspace_role(uuid, uuid, workspace_role[]) owner to eb_owner;
revoke all on function eb_security.is_workspace_member(uuid, uuid) from public, eb_audit_writer, eb_retention;
revoke all on function eb_security.has_workspace_role(uuid, uuid, workspace_role[]) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.is_workspace_member(uuid, uuid) to eb_app;
grant execute on function eb_security.has_workspace_role(uuid, uuid, workspace_role[]) to eb_app;

-- Managers can only see or mutate app_user/session rows belonging to the
-- selected workspace. The previous policy checked the actor role only.
drop policy if exists app_user_manager_select on public.app_user;
create policy app_user_manager_select on public.app_user
  for select to eb_app
  using (
    eb_security.has_workspace_role(
      eb_security.request_workspace_id(),
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
    and exists (
      select 1 from public.workspace_membership wm
       where wm.workspace_id = eb_security.request_workspace_id()
         and wm.user_id = app_user.id
         and wm.membership_status = 'active'
    )
  );

drop policy if exists app_user_manager_update on public.app_user;
create policy app_user_manager_update on public.app_user
  for update to eb_app
  using (
    eb_security.has_workspace_role(
      eb_security.request_workspace_id(),
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
    and exists (
      select 1 from public.workspace_membership wm
       where wm.workspace_id = eb_security.request_workspace_id()
         and wm.user_id = app_user.id
         and wm.membership_status = 'active'
    )
  )
  with check (
    eb_security.has_workspace_role(
      eb_security.request_workspace_id(),
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
    and exists (
      select 1 from public.workspace_membership wm
       where wm.workspace_id = eb_security.request_workspace_id()
         and wm.user_id = app_user.id
         and wm.membership_status = 'active'
    )
  );

drop policy if exists auth_session_manager_revoke on public.auth_session;
create policy auth_session_manager_revoke on public.auth_session
  for update to eb_app
  using (
    eb_security.has_workspace_role(
      eb_security.request_workspace_id(),
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
    and exists (
      select 1 from public.workspace_membership wm
       where wm.workspace_id = eb_security.request_workspace_id()
         and wm.user_id = auth_session.user_id
         and wm.membership_status = 'active'
    )
  )
  with check (
    eb_security.has_workspace_role(
      eb_security.request_workspace_id(),
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
    and exists (
      select 1 from public.workspace_membership wm
       where wm.workspace_id = eb_security.request_workspace_id()
         and wm.user_id = auth_session.user_id
         and wm.membership_status = 'active'
    )
  );

-- Canonical action vocabulary. Legacy API inputs are normalized at the DB
-- boundary so older callers cannot accidentally create a grant that the
-- workshop policy does not understand.
create or replace function eb_security.normalize_access_grant_actions(
  p_resource_type text,
  p_data_class public.data_class,
  p_actions text[]
)
returns text[]
language plpgsql
immutable
security definer
set search_path = pg_catalog, public
as $function$
declare
  item text;
  normalized text;
  result text[] := '{}';
begin
  if p_actions is null or cardinality(p_actions) = 0 then
    raise exception 'GRANT_ACTIONS_REQUIRED';
  end if;

  foreach item in array p_actions loop
    normalized := case item
      when 'read' then case when p_resource_type in ('cohort', 'workshop_session') then 'read_workshop' else 'read_work' end
      when 'update' then case when p_resource_type in ('cohort', 'workshop_session') then 'write_workshop' else 'update_work' end
      when 'comment' then 'comment_work'
      when 'manage' then 'manage_work'
      when 'export' then case when p_data_class = 'student_sensitive'::public.data_class then 'export_student_sensitive' else 'export_work' end
      else item
    end;
    if normalized is null or btrim(normalized) = '' then
      raise exception 'GRANT_ACTION_INVALID';
    end if;
    if not normalized = any(result) then result := array_append(result, normalized); end if;
  end loop;
  return result;
end
$function$;

alter function eb_security.normalize_access_grant_actions(text, public.data_class, text[]) owner to eb_owner;
revoke all on function eb_security.normalize_access_grant_actions(text, public.data_class, text[]) from public, eb_app, eb_audit_writer, eb_retention;

create or replace function public.normalize_access_grant_actions_trigger()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  new.actions := eb_security.normalize_access_grant_actions(new.resource_type, new.data_class, new.actions);
  if 'export_student_sensitive' = any(new.actions) and new.purpose <> 'break_glass' then
    raise exception 'BREAK_GLASS_REQUIRED_FOR_STUDENT_EXPORT';
  end if;
  if new.purpose = 'break_glass'
     and (new.data_class <> 'student_sensitive'::public.data_class
       or not ('read_student_sensitive' = any(new.actions))) then
    raise exception 'BREAK_GLASS_SCOPE_INVALID';
  end if;
  return new;
end
$function$;

alter function public.normalize_access_grant_actions_trigger() owner to eb_owner;
revoke all on function public.normalize_access_grant_actions_trigger() from public, eb_app, eb_audit_writer, eb_retention;
drop trigger if exists access_grant_actions_canonical on public.access_grant;
create trigger access_grant_actions_canonical
before insert or update of resource_type, data_class, actions, purpose
on public.access_grant
for each row execute function public.normalize_access_grant_actions_trigger();

-- Normalize already persisted legacy values before enforcing the canonical set.
update public.access_grant
   set actions = eb_security.normalize_access_grant_actions(resource_type, data_class, actions)
 where actions is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'access_grant_actions_canonical_check'
       and conrelid = 'public.access_grant'::regclass
  ) then
    alter table public.access_grant
      add constraint access_grant_actions_canonical_check
      check (actions <@ array[
        'read_work', 'update_work', 'comment_work', 'manage_work', 'export_work',
        'read_workshop', 'write_workshop', 'read_feedback', 'write_feedback',
        'read_student_sensitive', 'export_student_sensitive',
        'calendar_link', 'reschedule', 'view_as'
      ]::text[]);
  end if;
end
$$;

-- A separate database predicate is the only authorization surface for
-- student-sensitive export. A normal view-as/read grant can never satisfy it.
create or replace function eb_security.break_glass_export_allowed(p_grant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select eb_security.break_glass_grant_valid(p_grant_id)
     and exists (
       select 1 from public.access_grant ag
        where ag.id = p_grant_id
          and 'export_student_sensitive' = any(ag.actions)
     )
$function$;

alter function eb_security.break_glass_export_allowed(uuid) owner to eb_owner;
revoke all on function eb_security.break_glass_export_allowed(uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.break_glass_export_allowed(uuid) to eb_app;

-- The runtime principal must not be able to SET ROLE eb_owner. The migration
-- principal remains separate and is the only supported owner of this role.
do $$
begin
  if current_user not in ('eb_owner', 'eb_migrator') then
    execute format('revoke eb_owner from %I', current_user);
  end if;
  -- Neon does not grant the trusted owner role ADMIN OPTION over itself.
  -- Only issue the membership cleanup when the migration principal actually
  -- has that authority; the role boundary is already enforced by the role
  -- attributes and the trusted runtime transaction guard.
  if exists (
    select 1
      from pg_auth_members m
      join pg_roles granted_role on granted_role.oid = m.roleid
      join pg_roles member_role on member_role.oid = m.member
     where granted_role.rolname = 'eb_owner'
       and member_role.rolname = current_user
       and m.admin_option
  ) then
    revoke eb_owner from eb_app;
  end if;
end
$$;

comment on table public.workspace_membership is
  'Workspace-scoped membership state; app_user.status is global identity state only.';
comment on function eb_security.break_glass_export_allowed(uuid) is
  'Fail-closed student-sensitive export predicate: purpose, MFA, recent second approval, expiry, non-revocation, and explicit export action are all required.';
