-- Editör Bakış — 044: allow an announcement creator to receive INSERT RETURNING.
-- This is limited to the active custom permission and the creator's own row.

create policy collaboration_announcement_custom_permission_creator_read on public.collaboration_announcement
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
    and eb_security.has_custom_safe_workspace_permission(
      workspace_id,
      eb_security.request_user_id(),
      'announcement.create'
    )
  );
