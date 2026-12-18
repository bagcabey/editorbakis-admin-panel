-- Editör Bakış — suspended members remain manageable by the CEO.
-- Deactivated memberships stay hidden; the app role receives no global
-- app_user read access.

drop policy if exists app_user_manager_select on public.app_user;
create policy app_user_manager_select on public.app_user
  for select to eb_app
  using (
    eb_security.has_workspace_role(
      eb_security.request_workspace_id(),
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
    and exists (
      select 1
        from public.workspace_membership wm
       where wm.workspace_id = eb_security.request_workspace_id()
         and wm.user_id = app_user.id
         and wm.membership_status <> 'deactivated'
    )
  );
