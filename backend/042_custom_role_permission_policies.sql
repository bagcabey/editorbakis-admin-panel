-- Editör Bakış — 042: align RLS with the additive custom permission resolver.
-- Route-level checks are necessary but not sufficient: the database must
-- permit the same safe, tenant-scoped permission inside the insert policy.

drop policy if exists collaboration_announcement_admin_insert on public.collaboration_announcement;

create policy collaboration_announcement_permission_insert on public.collaboration_announcement
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
    and (
      eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
      or exists (
        select 1
          from public.workspace_membership wm
          join public.workspace_custom_role cr
            on cr.id = wm.custom_role_id
           and cr.workspace_id = wm.workspace_id
          join public.workspace_custom_role_permission rp
            on rp.role_id = cr.id
           and rp.workspace_id = cr.workspace_id
          join public.workspace_permission p
            on p.code = rp.permission_code
         where wm.workspace_id = public.collaboration_announcement.workspace_id
           and wm.user_id = eb_security.request_user_id()
           and wm.membership_status = 'active'
           and cr.active
           and p.active
           and p.enabled_for_custom_roles
           and p.code = 'announcement.create'
      )
    )
  );

