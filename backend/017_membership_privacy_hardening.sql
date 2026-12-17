-- Editör Bakış — Cycle 13 P1 hardening.
-- Canonicalizes workspace membership state and prevents broad student-sensitive grants.
-- The approved migration runner owns the transaction boundary.

-- 013 introduced membership_status and 016 introduced the similarly named
-- member_status column. Keep the legacy column readable for rollback safety,
-- but make the security boundary and all projections use membership_status.
update public.workspace_membership
   set membership_status = case
     when member_status in ('suspended', 'deactivated') then member_status
     else membership_status
   end
 where member_status is not null and member_status <> membership_status;

create or replace view eb_security.workspace_team_summary as
select
  wm.workspace_id,
  au.id as "editorId",
  au.display_name as "displayName",
  wm.role::text as role,
  wm.membership_status as status,
  coalesce(ep.status::text, 'not_configured') as "profileStatus",
  count(distinct p.id) filter (where p.status not in ('completed', 'archived', 'cancelled'))::integer as "workCount",
  count(distinct c.id) filter (where c.status in ('planned', 'active'))::integer as "workshopCount"
from public.workspace_membership wm
join public.app_user au on au.id = wm.user_id
left join public.editor_profile ep on ep.workspace_id = wm.workspace_id and ep.user_id = au.id
left join public.project p on p.workspace_id = wm.workspace_id and p.primary_editor_id = au.id
left join public.cohort c on c.workspace_id = wm.workspace_id and c.owner_id = au.id
where wm.workspace_id = eb_security.request_workspace_id()
  and wm.membership_status <> 'deactivated'
  and au.status = 'active'
  and eb_security.is_workspace_member(wm.workspace_id, eb_security.request_user_id())
group by wm.workspace_id, au.id, au.display_name, wm.role, wm.membership_status, ep.status;

grant update (role, membership_status) on public.workspace_membership to eb_app;

-- The application-level workshop grant decision must also be reflected in
-- PostgreSQL RLS. Without these read policies a valid grant is reduced to an
-- empty/404 response before the safe projection can run.
drop policy if exists cohort_app_grant_read on public.cohort;
create policy cohort_app_grant_read on public.cohort
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.workshop_access_valid(workspace_id, id, 'read_workshop')
  );

drop policy if exists attendance_app_grant_sensitive_read on public.attendance;
create policy attendance_app_grant_sensitive_read on public.attendance
  for select to eb_app
  using (exists (
    select 1
      from public.workshop_session ws
      join public.cohort c on c.id = ws.cohort_id
     where ws.id = attendance.session_id
       and c.workspace_id = eb_security.request_workspace_id()
       and eb_security.workshop_access_valid(c.workspace_id, c.id, 'read_student_sensitive')
  ));

drop policy if exists consent_record_app_grant_sensitive_read on public.consent_record;
create policy consent_record_app_grant_sensitive_read on public.consent_record
  for select to eb_app
  using (exists (
    select 1
      from public.student_record sr
      join public.cohort c on c.id = sr.cohort_id
     where sr.id = consent_record.student_id
       and c.workspace_id = eb_security.request_workspace_id()
       and eb_security.workshop_access_valid(c.workspace_id, c.id, 'read_student_sensitive')
  ));

-- CEO is the only role with workspace administration capability. The legacy
-- coordinator enum remains in old schemas for checksum compatibility, but it
-- has no current policy or invitation authority.
drop policy if exists app_user_manager_select on public.app_user;
create policy app_user_manager_select on public.app_user
  for select to eb_app
  using (
    eb_security.has_workspace_role(eb_security.request_workspace_id(), eb_security.request_user_id(), array['admin'::workspace_role])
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
    eb_security.has_workspace_role(eb_security.request_workspace_id(), eb_security.request_user_id(), array['admin'::workspace_role])
    and exists (
      select 1 from public.workspace_membership wm
       where wm.workspace_id = eb_security.request_workspace_id()
         and wm.user_id = app_user.id
         and wm.membership_status = 'active'
    )
  )
  with check (
    eb_security.has_workspace_role(eb_security.request_workspace_id(), eb_security.request_user_id(), array['admin'::workspace_role])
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
    eb_security.has_workspace_role(eb_security.request_workspace_id(), eb_security.request_user_id(), array['admin'::workspace_role])
    and exists (
      select 1 from public.workspace_membership wm
       where wm.workspace_id = eb_security.request_workspace_id()
         and wm.user_id = auth_session.user_id
         and wm.membership_status = 'active'
    )
  )
  with check (
    eb_security.has_workspace_role(eb_security.request_workspace_id(), eb_security.request_user_id(), array['admin'::workspace_role])
    and exists (
      select 1 from public.workspace_membership wm
       where wm.workspace_id = eb_security.request_workspace_id()
         and wm.user_id = auth_session.user_id
         and wm.membership_status = 'active'
    )
  );

-- Student-sensitive access must carry the sensitive class explicitly. An
-- internal grant may never be upgraded into student PII by its action name.
update public.access_grant
   set revoked_at = coalesce(revoked_at, now())
 where data_class <> 'student_sensitive'::data_class
   and revoked_at is null
   and actions && array['read_student_sensitive', 'export_student_sensitive']::text[];

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.access_grant'::regclass
       and conname = 'access_grant_student_action_class_check'
  ) then
    alter table public.access_grant
      add constraint access_grant_student_action_class_check
      check (
        not (
          'read_student_sensitive' = any(actions)
          or 'export_student_sensitive' = any(actions)
          or 'read_feedback' = any(actions)
        )
        or data_class = 'student_sensitive'::data_class
      );
  end if;
end
$$;
