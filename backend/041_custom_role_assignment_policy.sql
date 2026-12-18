-- Editör Bakış — 041: retain archived assignments during unrelated membership updates.
-- A new assignment or reassignment must target an active tenant role. Clearing
-- an assignment is always allowed. An already archived role may be retained so
-- an admin can still update status/fixed role and then explicitly clear it.

create or replace function eb_security.custom_role_assignment_update_allowed(
  p_workspace_id uuid,
  p_user_id uuid,
  p_custom_role_id uuid
)
returns boolean
language sql
security definer
set search_path = public, eb_security
as $$
  select p_custom_role_id is null
      or exists (
        select 1
          from public.workspace_custom_role r
         where r.id = p_custom_role_id
           and r.workspace_id = p_workspace_id
           and r.active
      )
      or exists (
        select 1
          from public.workspace_membership wm
         where wm.workspace_id = p_workspace_id
           and wm.user_id = p_user_id
           and wm.custom_role_id = p_custom_role_id
      )
$$;

alter function eb_security.custom_role_assignment_update_allowed(uuid, uuid, uuid) owner to eb_owner;
revoke all on function eb_security.custom_role_assignment_update_allowed(uuid, uuid, uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.custom_role_assignment_update_allowed(uuid, uuid, uuid) to eb_app;

drop policy if exists workspace_membership_app_manager on public.workspace_membership;
drop policy if exists workspace_membership_app_manager_insert on public.workspace_membership;
drop policy if exists workspace_membership_app_manager_delete on public.workspace_membership;

create policy workspace_membership_app_manager on public.workspace_membership
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
    and eb_security.custom_role_assignment_update_allowed(workspace_id, user_id, custom_role_id)
  );

create policy workspace_membership_app_manager_insert on public.workspace_membership
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
    and (
      custom_role_id is null
      or exists (
        select 1
          from public.workspace_custom_role r
         where r.id = custom_role_id
           and r.workspace_id = workspace_membership.workspace_id
           and r.active
      )
    )
  );

create policy workspace_membership_app_manager_delete on public.workspace_membership
  for delete to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

comment on function eb_security.custom_role_assignment_update_allowed(uuid, uuid, uuid) is
  'Allows active/new or null assignments; allows retaining an existing archived assignment until explicitly cleared or replaced.';
