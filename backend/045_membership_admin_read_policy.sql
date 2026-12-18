-- Editör Bakış — 045: administrators must retain a complete membership read
-- surface while another administrator changes a member to deactivated.
-- The ordinary member policy is intentionally safe for editors, but a
-- SELECT ... FOR UPDATE performed by the admin mutation route needs an
-- explicit admin read policy so a concurrent status change becomes the
-- expected version conflict instead of a misleading 404.

drop policy if exists workspace_membership_app_admin_read on public.workspace_membership;
create policy workspace_membership_app_admin_read
  on public.workspace_membership
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );
