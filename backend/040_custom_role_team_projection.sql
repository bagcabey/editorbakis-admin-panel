-- Editör Bakış — 040: expose assigned custom-role labels in the safe team summary.
-- This is a non-sensitive operational label. Permission details remain
-- manager-only and are never included in the team-wide summary.

create or replace view eb_security.workspace_team_summary as
select
  wm.workspace_id,
  au.id as "editorId",
  au.display_name as "displayName",
  wm.role::text as role,
  wm.membership_status as status,
  coalesce(ep.status::text, 'not_configured') as "profileStatus",
  count(distinct p.id) filter (where p.status not in ('completed', 'archived', 'cancelled'))::integer as "workCount",
  count(distinct c.id) filter (where c.status in ('planned', 'active'))::integer as "workshopCount",
  wm.version,
  wm.custom_role_id::text as "customRoleId",
  case when cr.active then cr.code else null end as "customRoleCode",
  case when cr.active then cr.label else null end as "customRoleLabel"
from public.workspace_membership wm
join public.app_user au on au.id = wm.user_id
left join public.workspace_custom_role cr
  on cr.id = wm.custom_role_id and cr.workspace_id = wm.workspace_id
left join public.editor_profile ep on ep.workspace_id = wm.workspace_id and ep.user_id = au.id
left join public.project p on p.workspace_id = wm.workspace_id and p.primary_editor_id = au.id
left join public.cohort c on c.workspace_id = wm.workspace_id and c.owner_id = au.id
where wm.workspace_id = eb_security.request_workspace_id()
  and au.status = 'active'
  and eb_security.is_workspace_member(wm.workspace_id, eb_security.request_user_id())
group by wm.workspace_id, au.id, au.display_name, wm.role, wm.custom_role_id,
  cr.active, cr.code, cr.label, wm.membership_status, wm.version, au.status, ep.status;

