-- Editör Bakış — 043: stable RLS bridge for safe custom permissions.
-- 042's inline policy remains immutable. This helper evaluates the same
-- tenant-scoped active-role permission under eb_owner, avoiding nested RLS
-- policy evaluation while preserving the API requirePermission guard.

create or replace function eb_security.has_custom_safe_workspace_permission(
  p_workspace_id uuid,
  p_user_id uuid,
  p_permission_code text
)
returns boolean
language sql
security definer
set search_path = public, eb_security
as $$
  select exists (
    select 1
      from public.workspace_membership wm
      join public.workspace_custom_role r
        on r.id = wm.custom_role_id
       and r.workspace_id = wm.workspace_id
      join public.workspace_custom_role_permission rp
        on rp.role_id = r.id
       and rp.workspace_id = r.workspace_id
      join public.workspace_permission p
        on p.code = rp.permission_code
     where wm.workspace_id = p_workspace_id
       and wm.user_id = p_user_id
       and wm.membership_status = 'active'
       and r.active
       and p.active
       and p.enabled_for_custom_roles
       and p.code = p_permission_code
  )
$$;

alter function eb_security.has_custom_safe_workspace_permission(uuid, uuid, text) owner to eb_owner;
revoke all on function eb_security.has_custom_safe_workspace_permission(uuid, uuid, text) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.has_custom_safe_workspace_permission(uuid, uuid, text) to eb_app;

create policy collaboration_announcement_custom_permission_insert on public.collaboration_announcement
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
    and eb_security.has_custom_safe_workspace_permission(
      workspace_id,
      eb_security.request_user_id(),
      'announcement.create'
    )
  );
