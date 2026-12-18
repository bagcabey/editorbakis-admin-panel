-- Editör Bakış — role authority hardening.
-- Workspace role changes are admin-only at both the API and RLS boundaries.
-- The version column makes stale role/status screens fail closed instead of
-- silently overwriting a newer administrator decision.

alter table public.workspace_membership
  add column if not exists version integer not null default 1;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'public.workspace_membership'::regclass
       and conname = 'workspace_membership_version_check'
  ) then
    alter table public.workspace_membership
      add constraint workspace_membership_version_check
      check (version > 0);
  end if;
end
$$;

create index if not exists workspace_membership_workspace_version_idx
  on public.workspace_membership (workspace_id, version);

-- Every workspace member may read the safe team projection, but only an active
-- CEO/admin may mutate membership role or status.  The older policy allowed
-- coordinator to write the table directly through eb_app, which bypassed the
-- route-level admin guard.
drop policy if exists workspace_membership_app_manager on public.workspace_membership;
create policy workspace_membership_app_manager on public.workspace_membership
  for all to eb_app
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
  );

grant update (role, membership_status, version) on public.workspace_membership to eb_app;

-- Keep the existing safe team projection shape and add only the concurrency
-- token.  No private user or work fields are introduced.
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
  wm.version
from public.workspace_membership wm
join public.app_user au on au.id = wm.user_id
left join public.editor_profile ep on ep.workspace_id = wm.workspace_id and ep.user_id = au.id
left join public.project p on p.workspace_id = wm.workspace_id and p.primary_editor_id = au.id
left join public.cohort c on c.workspace_id = wm.workspace_id and c.owner_id = au.id
where wm.workspace_id = eb_security.request_workspace_id()
  and wm.membership_status <> 'deactivated'
  and au.status = 'active'
  and eb_security.is_workspace_member(wm.workspace_id, eb_security.request_user_id())
group by wm.workspace_id, au.id, au.display_name, wm.role, wm.membership_status, wm.version, ep.status;

comment on column public.workspace_membership.version is
  'Optimistic concurrency token for administrator role/status changes.';
