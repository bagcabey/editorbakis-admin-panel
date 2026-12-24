-- Editör Bakış — role lock, invitation slot, and lead-editor read-only boundary.
--
-- Bootstrap is trusted and remains the only path that can create the initial
-- administrator.  The application role can only manage editor/lead_editor
-- memberships, with one active administrator and one active lead editor per
-- workspace.  All shared write paths use the same database predicate so a
-- route omission cannot turn the lead editor into a second editor.

create or replace function eb_security.can_write_shared(
  p_workspace_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, eb_security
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
         and wm.role in ('editor'::workspace_role, 'admin'::workspace_role)
    )
$function$;

create or replace function eb_security.can_write_request_workspace(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, eb_security
as $function$
  select eb_security.can_write_shared(p_workspace_id, eb_security.request_user_id())
$function$;

alter function eb_security.can_write_shared(uuid, uuid) owner to eb_owner;
alter function eb_security.can_write_request_workspace(uuid) owner to eb_owner;
revoke all on function eb_security.can_write_shared(uuid, uuid) from public, eb_audit_writer, eb_retention;
revoke all on function eb_security.can_write_request_workspace(uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.can_write_shared(uuid, uuid) to eb_app;
grant execute on function eb_security.can_write_request_workspace(uuid) to eb_app;

create unique index if not exists workspace_membership_one_active_admin
  on public.workspace_membership (workspace_id)
  where membership_status = 'active' and role = 'admin'::workspace_role;

create unique index if not exists workspace_membership_one_active_lead_editor
  on public.workspace_membership (workspace_id)
  where membership_status = 'active' and role = 'lead_editor'::workspace_role;

-- The trigger covers the time-dependent meaning of a pending invitation.  A
-- partial index cannot contain now(), so the advisory lock serializes two
-- concurrent invitations and the query ignores expired/cancelled invitations.
create or replace function eb_security.guard_workspace_invitation_role_lock()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, eb_security
as $function$
begin
  if new.role not in ('editor'::workspace_role, 'lead_editor'::workspace_role)
     and new.cancelled_at is null then
    raise exception using
      errcode = '23514',
      constraint = 'workspace_invitation_role_lock',
      message = 'INVITATION_ROLE_INVALID';
  end if;

  if new.role not in ('editor'::workspace_role, 'lead_editor'::workspace_role) then
    return new;
  end if;

  if new.role = 'lead_editor'::workspace_role
     and new.accepted_at is null
     and new.cancelled_at is null
     and new.expires_at > now() then
    perform pg_advisory_xact_lock(hashtextextended('lead-editor-invitation:' || new.workspace_id::text, 0));
    if exists (
      select 1
        from public.workspace_membership wm
       where wm.workspace_id = new.workspace_id
         and wm.role = 'lead_editor'::workspace_role
         and wm.membership_status = 'active'
    ) then
      raise exception using
        errcode = '23505',
        constraint = 'workspace_invitation_one_pending_lead_editor',
        message = 'LEAD_EDITOR_SLOT_UNAVAILABLE';
    end if;
    if exists (
      select 1
        from public.workspace_invitation wi
       where wi.workspace_id = new.workspace_id
         and wi.role = 'lead_editor'::workspace_role
         and wi.accepted_at is null
         and wi.cancelled_at is null
         and wi.expires_at > now()
         and (tg_op = 'INSERT' or wi.id <> new.id)
    ) then
      raise exception using
        errcode = '23505',
        constraint = 'workspace_invitation_one_pending_lead_editor',
        message = 'LEAD_EDITOR_SLOT_UNAVAILABLE';
    end if;
  end if;
  return new;
end
$function$;

alter function eb_security.guard_workspace_invitation_role_lock() owner to eb_owner;
revoke all on function eb_security.guard_workspace_invitation_role_lock() from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.guard_workspace_invitation_role_lock() to eb_app;

drop trigger if exists workspace_invitation_role_lock on public.workspace_invitation;
create trigger workspace_invitation_role_lock
before insert or update of workspace_id, role, accepted_at, cancelled_at, expires_at
on public.workspace_invitation
for each row execute function eb_security.guard_workspace_invitation_role_lock();

create or replace function eb_security.guard_workspace_membership_role_lock()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, eb_security
as $function$
begin
  if new.role = 'lead_editor'::workspace_role
     and new.membership_status = 'active' then
    perform pg_advisory_xact_lock(hashtextextended('lead-editor-invitation:' || new.workspace_id::text, 0));
    if exists (
      select 1
        from public.workspace_membership wm
       where wm.workspace_id = new.workspace_id
         and wm.role = 'lead_editor'::workspace_role
         and wm.membership_status = 'active'
         and (tg_op = 'INSERT' or wm.id <> new.id)
    ) then
      raise exception using
        errcode = '23505',
        constraint = 'workspace_membership_one_active_lead_editor',
        message = 'LEAD_EDITOR_SLOT_UNAVAILABLE';
    end if;
    if exists (
      select 1
        from public.workspace_invitation wi
       where wi.workspace_id = new.workspace_id
         and wi.role = 'lead_editor'::workspace_role
         and wi.accepted_at is null
         and wi.cancelled_at is null
         and wi.expires_at > now()
    ) then
      raise exception using
        errcode = '23505',
        constraint = 'workspace_invitation_one_pending_lead_editor',
        message = 'LEAD_EDITOR_SLOT_UNAVAILABLE';
    end if;
  end if;
  return new;
end
$function$;

alter function eb_security.guard_workspace_membership_role_lock() owner to eb_owner;
revoke all on function eb_security.guard_workspace_membership_role_lock() from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.guard_workspace_membership_role_lock() to eb_app;

drop trigger if exists workspace_membership_role_lock on public.workspace_membership;
create trigger workspace_membership_role_lock
before insert or update of workspace_id, role, membership_status
on public.workspace_membership
for each row execute function eb_security.guard_workspace_membership_role_lock();

-- Never allow a legacy administrator/coordinator invitation to become a new
-- membership.  The registration guard below is defense in depth for a stale
-- token read in the same release transaction.
update public.workspace_invitation
   set cancelled_at = coalesce(cancelled_at, now()),
       updated_at = now()
 where role not in ('editor'::workspace_role, 'lead_editor'::workspace_role)
   and accepted_at is null
   and cancelled_at is null;

update public.workspace_invitation wi
   set cancelled_at = coalesce(wi.cancelled_at, now()),
       updated_at = now()
 where wi.role = 'lead_editor'::workspace_role
   and wi.accepted_at is null
   and wi.cancelled_at is null
   and exists (
     select 1
       from public.workspace_membership wm
      where wm.workspace_id = wi.workspace_id
        and wm.role = 'lead_editor'::workspace_role
        and wm.membership_status = 'active'
   );

-- Membership authority: an application caller may never create, change, or
-- remove the administrator, and coordinator is no longer an assignable role.
drop policy if exists workspace_membership_app_manager on public.workspace_membership;
drop policy if exists workspace_membership_app_manager_insert on public.workspace_membership;
drop policy if exists workspace_membership_app_manager_delete on public.workspace_membership;
drop policy if exists workspace_membership_app_admin_read on public.workspace_membership;

create policy workspace_membership_app_manager on public.workspace_membership
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and role <> 'admin'::workspace_role
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and role in ('editor'::workspace_role, 'lead_editor'::workspace_role)
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
    and eb_security.custom_role_assignment_update_allowed(workspace_id, user_id, custom_role_id)
  );

create policy workspace_membership_app_manager_insert on public.workspace_membership
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and role in ('editor'::workspace_role, 'lead_editor'::workspace_role)
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
    and (
      custom_role_id is null
      or exists (
        select 1 from public.workspace_custom_role r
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
    and role <> 'admin'::workspace_role
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

create policy workspace_membership_app_admin_read on public.workspace_membership
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

-- Invitation writes are admin-only and the trigger is the database race guard.
drop policy if exists workspace_invitation_app_manager on public.workspace_invitation;
drop policy if exists workspace_invitation_app_manager_select on public.workspace_invitation;
drop policy if exists workspace_invitation_app_manager_insert on public.workspace_invitation;
drop policy if exists workspace_invitation_app_manager_update on public.workspace_invitation;
drop policy if exists workspace_invitation_app_manager_delete on public.workspace_invitation;

create policy workspace_invitation_app_manager_select on public.workspace_invitation
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

create policy workspace_invitation_app_manager_insert on public.workspace_invitation
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and invited_by = eb_security.request_user_id()
    and role in ('editor'::workspace_role, 'lead_editor'::workspace_role)
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

create policy workspace_invitation_app_manager_update on public.workspace_invitation
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and role in ('editor'::workspace_role, 'lead_editor'::workspace_role)
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

create policy workspace_invitation_app_manager_delete on public.workspace_invitation
  for delete to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

-- The lead editor is a read-only fixed role.  Custom roles and additive
-- permissions are also read-only and cannot be used for writes, admin, or
-- accounting access.
update public.workspace_permission
   set enabled_for_custom_roles = code in (
     'work.read.summary', 'calendar.read.team_summary', 'workshop.read.summary',
     'team.read.summary', 'announcement.read', 'library.read', 'help.read'
   ),
       active = case when code in (
         'work.read.summary', 'calendar.read.team_summary', 'workshop.read.summary',
         'team.read.summary', 'announcement.read', 'library.read', 'help.read'
       ) then true else active end;

delete from public.workspace_custom_role_permission
 where permission_code not in (
   'work.read.summary', 'calendar.read.team_summary', 'workshop.read.summary',
   'team.read.summary', 'announcement.read', 'library.read', 'help.read'
 );

drop policy if exists workspace_custom_role_manager_read on public.workspace_custom_role;
drop policy if exists workspace_custom_role_member_read on public.workspace_custom_role;
drop policy if exists workspace_custom_role_permission_manager_read on public.workspace_custom_role_permission;
drop policy if exists workspace_custom_role_permission_assignee_read on public.workspace_custom_role_permission;

create policy workspace_custom_role_admin_read on public.workspace_custom_role
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

create policy workspace_custom_role_permission_admin_read on public.workspace_custom_role_permission
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

drop policy if exists collaboration_announcement_permission_insert on public.collaboration_announcement;
drop policy if exists collaboration_announcement_custom_permission_insert on public.collaboration_announcement;
drop policy if exists collaboration_announcement_admin_insert on public.collaboration_announcement;
create policy collaboration_announcement_admin_insert on public.collaboration_announcement
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

-- Public catalog and author management are administrator-only.  Safe reads
-- remain available through their existing member policies and projections.
drop policy if exists service_catalog_item_manager_insert on public.service_catalog_item;
drop policy if exists service_catalog_item_manager_update on public.service_catalog_item;
create policy service_catalog_item_manager_insert on public.service_catalog_item
  for insert to eb_app
  with check (eb_security.has_workspace_role(eb_security.request_workspace_id(), eb_security.request_user_id(), array['admin'::workspace_role]));
create policy service_catalog_item_manager_update on public.service_catalog_item
  for update to eb_app
  using (eb_security.has_workspace_role(eb_security.request_workspace_id(), eb_security.request_user_id(), array['admin'::workspace_role]))
  with check (eb_security.has_workspace_role(eb_security.request_workspace_id(), eb_security.request_user_id(), array['admin'::workspace_role]));

drop policy if exists author_app_manager_insert on public.author;
drop policy if exists author_app_manager_update on public.author;
create policy author_app_manager_insert on public.author
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );
create policy author_app_manager_update on public.author
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

create or replace view eb_security.workspace_author_summary as
with visible_authors as (
  select a.*,
    eb_security.has_workspace_role(a.workspace_id, eb_security.request_user_id(), array['lead_editor'::workspace_role, 'admin'::workspace_role]) as can_view_private,
    eb_security.has_workspace_role(a.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role]) as can_manage
  from public.author a
  where a.workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(a.workspace_id, eb_security.request_user_id())
)
select va.id::text as id, va.workspace_id::text as workspace_id, va.display_name, va.status, va.version,
  case when va.can_view_private then va.email else null end as email,
  case when va.can_view_private then va.phone else null end as phone,
  case when va.can_view_private then va.private_notes else null end as private_notes,
  count(distinct w.id)::integer as work_count,
  count(distinct p.id) filter (where p.status not in ('completed', 'archived', 'cancelled'))::integer as active_project_count,
  max(greatest(va.updated_at, coalesce(p.updated_at, w.updated_at))) as last_activity_at,
  va.can_manage
from visible_authors va
left join public.work w on w.author_id = va.id and w.workspace_id = va.workspace_id
left join public.project p on p.work_id = w.id and p.workspace_id = w.workspace_id
group by va.id, va.workspace_id, va.display_name, va.status, va.version, va.email, va.phone, va.private_notes, va.can_view_private, va.can_manage;

-- All active team members can read the task summary; only the assignee or an
-- administrator can mutate a task.  Detail projection remains owner-only.
create or replace view eb_security.workspace_task_summary as
select et.id::text as id, p.workspace_id::text as workspace_id, p.id::text as project_id,
  w.id::text as work_id, w.title as work_title, w.author_display_name,
  sci.canonical_name as service_name, po.operation_code, et.title,
  et.status::text as status, et.progress, et.progress_note, et.blocker, et.version,
  p.committed_due, et.updated_at
from public.editor_task et
join public.project_operation po on po.id = et.project_operation_id
join public.project_service ps on ps.id = po.project_service_id
join public.project p on p.id = ps.project_id
join public.work w on w.id = p.work_id and w.workspace_id = p.workspace_id
join public.service_catalog_item sci on sci.id = ps.catalog_item_id
where p.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(p.workspace_id, eb_security.request_user_id());

-- The workspace dashboard never hides the author display name.  Contact data
-- remains purpose-bound in workspace_author_summary above.
create or replace view eb_security.workspace_work_summary as
select w.id::text as id,
  case when p.primary_editor_id = eb_security.request_user_id() then w.title else 'Çalışma' end as title,
  w.author_display_name as "authorDisplayName",
  p.status::text as status, p.version, p.committed_due as "committedDue",
  case when p.primary_editor_id = eb_security.request_user_id() then p.primary_editor_id::text else null end as "primaryEditorId",
  au.display_name as "primaryEditorName",
  (p.primary_editor_id = eb_security.request_user_id()) as "canManage",
  count(distinct et.id)::integer as "taskCount",
  count(distinct et.id) filter (where et.status = 'completed')::integer as "completedTaskCount",
  coalesce(json_agg(json_build_object('id', ps.id::text, 'code', sci.code, 'name', sci.canonical_name, 'status', ps.status)
    order by sci.canonical_name) filter (where ps.id is not null and sci.id is not null), '[]'::json) as services
from public.work w
join public.project p on p.work_id = w.id and p.workspace_id = w.workspace_id
left join public.app_user au on au.id = p.primary_editor_id
left join public.project_service ps on ps.project_id = p.id and ps.status <> 'cancelled'
left join public.service_catalog_item sci on sci.id = ps.catalog_item_id and sci.domain = 'editorial' and sci.data_class in ('internal', 'manuscript')
left join public.project_operation po on po.project_service_id = ps.id
left join public.editor_task et on et.project_operation_id = po.id
where w.workspace_id = eb_security.request_workspace_id()
  and w.data_class in ('internal', 'manuscript')
  and eb_security.is_workspace_member(w.workspace_id, eb_security.request_user_id())
group by w.id, p.id, au.display_name;

-- Restrictive write fences are additive to the ownership predicates from
-- 001–046: editors still write only their owned/assigned rows, admins retain
-- the management path, and lead editors retain reads but cannot write shared
-- records.  Personal profile, expertise, leave, notification, and session
-- tables are intentionally not included.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'work', 'project', 'file_version', 'author', 'calendar_entry', 'cohort',
    'collaboration_thread', 'collaboration_thread_member', 'collaboration_message',
    'help_request', 'collaboration_announcement', 'incident', 'incident_resource_link',
    'incident_timeline', 'incident_evidence', 'delivery_approval', 'editor_report',
    'access_grant'
  ] loop
    execute format('drop policy if exists workspace_shared_write_fence on public.%I', table_name);
    execute format('drop policy if exists workspace_shared_write_fence_update on public.%I', table_name);
    execute format('drop policy if exists workspace_shared_write_fence_delete on public.%I', table_name);
    execute format('create policy workspace_shared_write_fence on public.%I as restrictive for insert to eb_app with check (eb_security.can_write_request_workspace(workspace_id))', table_name);
    execute format('create policy workspace_shared_write_fence_update on public.%I as restrictive for update to eb_app using (eb_security.can_write_request_workspace(workspace_id)) with check (eb_security.can_write_request_workspace(workspace_id))', table_name);
    execute format('create policy workspace_shared_write_fence_delete on public.%I as restrictive for delete to eb_app using (eb_security.can_write_request_workspace(workspace_id))', table_name);
  end loop;
end
$$;

-- Relationship tables without a workspace_id column need the same fence via
-- their parent project.  These policies supplement the actor/ownership rules
-- and remove the old lead_editor write shortcuts from 009/018/022/023/025.
create or replace function eb_security.can_write_project_service(p_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (select 1 from public.project_service ps join public.project p on p.id = ps.project_id
    where ps.id = p_id and eb_security.can_write_shared(p.workspace_id, eb_security.request_user_id()))
$function$;
create or replace function eb_security.can_write_project(p_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (select 1 from public.project p
    where p.id = p_id and eb_security.can_write_shared(p.workspace_id, eb_security.request_user_id()))
$function$;
create or replace function eb_security.can_write_project_operation(p_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (select 1 from public.project_operation po join public.project_service ps on ps.id = po.project_service_id join public.project p on p.id = ps.project_id
    where po.id = p_id and eb_security.can_write_shared(p.workspace_id, eb_security.request_user_id()))
$function$;
create or replace function eb_security.can_write_editor_task(p_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (
    select 1
      from public.editor_task et
      join public.project_operation po on po.id = et.project_operation_id
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
     where et.id = p_id
       and p.workspace_id = eb_security.request_workspace_id()
       and (
         (et.assignee_id = eb_security.request_user_id()
          and eb_security.is_workspace_member(p.workspace_id, eb_security.request_user_id()))
         or eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
       )
  )
$function$;
create or replace function eb_security.can_write_operation_dependency(p_predecessor uuid, p_successor uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (
    select 1
      from public.project_operation predecessor
      join public.project_service predecessor_service on predecessor_service.id = predecessor.project_service_id
      join public.project predecessor_project on predecessor_project.id = predecessor_service.project_id
      join public.project_operation successor on successor.id = p_successor
      join public.project_service successor_service on successor_service.id = successor.project_service_id
      join public.project successor_project on successor_project.id = successor_service.project_id
     where predecessor.id = p_predecessor
       and predecessor_project.workspace_id = successor_project.workspace_id
       and eb_security.can_write_shared(predecessor_project.workspace_id, eb_security.request_user_id())
  )
$function$;
create or replace function eb_security.can_write_cohort(p_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (select 1 from public.cohort c
    where c.id = p_id and eb_security.can_write_shared(c.workspace_id, eb_security.request_user_id()))
$function$;
create or replace function eb_security.can_write_weekly_plan(p_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (select 1 from public.weekly_plan wp
    where wp.id = p_id and eb_security.can_write_cohort(wp.cohort_id))
$function$;
create or replace function eb_security.can_write_homework_assignment(p_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (select 1 from public.homework_assignment ha
    where ha.id = p_id and eb_security.can_write_weekly_plan(ha.weekly_plan_id))
$function$;
create or replace function eb_security.can_write_homework_submission(p_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (select 1 from public.homework_submission hs
    where hs.id = p_id and eb_security.can_write_homework_assignment(hs.homework_assignment_id))
$function$;
create or replace function eb_security.can_write_student(p_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (select 1 from public.student_record sr
    where sr.id = p_id and eb_security.can_write_cohort(sr.cohort_id))
$function$;
create or replace function eb_security.can_write_session(p_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, eb_security as $function$
  select exists (select 1 from public.workshop_session ws
    where ws.id = p_id and eb_security.can_write_cohort(ws.cohort_id))
$function$;

alter function eb_security.can_write_project_service(uuid) owner to eb_owner;
alter function eb_security.can_write_project(uuid) owner to eb_owner;
alter function eb_security.can_write_project_operation(uuid) owner to eb_owner;
alter function eb_security.can_write_editor_task(uuid) owner to eb_owner;
alter function eb_security.can_write_operation_dependency(uuid, uuid) owner to eb_owner;
alter function eb_security.can_write_cohort(uuid) owner to eb_owner;
alter function eb_security.can_write_weekly_plan(uuid) owner to eb_owner;
alter function eb_security.can_write_homework_assignment(uuid) owner to eb_owner;
alter function eb_security.can_write_homework_submission(uuid) owner to eb_owner;
alter function eb_security.can_write_student(uuid) owner to eb_owner;
alter function eb_security.can_write_session(uuid) owner to eb_owner;
revoke all on function eb_security.can_write_project(uuid), eb_security.can_write_project_service(uuid), eb_security.can_write_project_operation(uuid), eb_security.can_write_editor_task(uuid), eb_security.can_write_operation_dependency(uuid, uuid), eb_security.can_write_cohort(uuid), eb_security.can_write_weekly_plan(uuid), eb_security.can_write_homework_assignment(uuid), eb_security.can_write_homework_submission(uuid), eb_security.can_write_student(uuid), eb_security.can_write_session(uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.can_write_project(uuid), eb_security.can_write_project_service(uuid), eb_security.can_write_project_operation(uuid), eb_security.can_write_editor_task(uuid), eb_security.can_write_operation_dependency(uuid, uuid), eb_security.can_write_cohort(uuid), eb_security.can_write_weekly_plan(uuid), eb_security.can_write_homework_assignment(uuid), eb_security.can_write_homework_submission(uuid), eb_security.can_write_student(uuid), eb_security.can_write_session(uuid) to eb_app;

drop policy if exists workspace_relationship_write_fence on public.project_service;
drop policy if exists workspace_relationship_write_fence_update on public.project_service;
drop policy if exists workspace_relationship_write_fence_delete on public.project_service;
create policy workspace_relationship_write_fence on public.project_service as restrictive for insert to eb_app
  with check (eb_security.can_write_project(project_service.project_id));
create policy workspace_relationship_write_fence_update on public.project_service as restrictive for update to eb_app
  using (eb_security.can_write_project(project_service.project_id))
  with check (eb_security.can_write_project(project_service.project_id));
create policy workspace_relationship_write_fence_delete on public.project_service as restrictive for delete to eb_app
  using (eb_security.can_write_project(project_service.project_id));

do $$
declare table_name text;
begin
  foreach table_name in array array['revision_round', 'deliverable_definition', 'delivery_event'] loop
    execute format('drop policy if exists workspace_relationship_write_fence on public.%I', table_name);
    execute format('drop policy if exists workspace_relationship_write_fence_update on public.%I', table_name);
    execute format('drop policy if exists workspace_relationship_write_fence_delete on public.%I', table_name);
    execute format('create policy workspace_relationship_write_fence on public.%I as restrictive for insert to eb_app with check (eb_security.can_write_project_service(%I.project_service_id))', table_name, table_name);
    execute format('create policy workspace_relationship_write_fence_update on public.%I as restrictive for update to eb_app using (eb_security.can_write_project_service(%I.project_service_id)) with check (eb_security.can_write_project_service(%I.project_service_id))', table_name, table_name, table_name);
    execute format('create policy workspace_relationship_write_fence_delete on public.%I as restrictive for delete to eb_app using (eb_security.can_write_project_service(%I.project_service_id))', table_name, table_name);
  end loop;
  foreach table_name in array array['project_operation', 'review', 'quality_check'] loop
    execute format('drop policy if exists workspace_relationship_write_fence on public.%I', table_name);
    execute format('drop policy if exists workspace_relationship_write_fence_update on public.%I', table_name);
    execute format('drop policy if exists workspace_relationship_write_fence_delete on public.%I', table_name);
    if table_name = 'project_operation' then
      execute format('create policy workspace_relationship_write_fence on public.%I as restrictive for insert to eb_app with check (eb_security.can_write_project_service(%I.project_service_id))', table_name, table_name);
      execute format('create policy workspace_relationship_write_fence_update on public.%I as restrictive for update to eb_app using (eb_security.can_write_project_service(%I.project_service_id)) with check (eb_security.can_write_project_service(%I.project_service_id))', table_name, table_name, table_name);
      execute format('create policy workspace_relationship_write_fence_delete on public.%I as restrictive for delete to eb_app using (eb_security.can_write_project_service(%I.project_service_id))', table_name, table_name);
    else
      execute format('create policy workspace_relationship_write_fence on public.%I as restrictive for insert to eb_app with check (eb_security.can_write_project_operation(%I.project_operation_id))', table_name, table_name);
      execute format('create policy workspace_relationship_write_fence_update on public.%I as restrictive for update to eb_app using (eb_security.can_write_project_operation(%I.project_operation_id)) with check (eb_security.can_write_project_operation(%I.project_operation_id))', table_name, table_name, table_name);
      execute format('create policy workspace_relationship_write_fence_delete on public.%I as restrictive for delete to eb_app using (eb_security.can_write_project_operation(%I.project_operation_id))', table_name, table_name);
    end if;
  end loop;
  execute 'drop policy if exists workspace_relationship_write_fence on public.editor_task';
  execute 'drop policy if exists workspace_relationship_write_fence_update on public.editor_task';
  execute 'drop policy if exists workspace_relationship_write_fence_delete on public.editor_task';
  -- Task writes are the explicit exception to the shared-record role gate:
  -- every active team member reads every task, but only the assignee or an
  -- administrator may insert/update/delete it.
  execute 'create policy workspace_relationship_write_fence_update on public.editor_task as restrictive for update to eb_app using (eb_security.can_write_editor_task(editor_task.id)) with check (eb_security.can_write_editor_task(editor_task.id))';
  execute 'create policy workspace_relationship_write_fence_delete on public.editor_task as restrictive for delete to eb_app using (eb_security.can_write_editor_task(editor_task.id))';
end
$$;

drop policy if exists workspace_relationship_write_fence on public.operation_dependency;
drop policy if exists workspace_relationship_write_fence_update on public.operation_dependency;
drop policy if exists workspace_relationship_write_fence_delete on public.operation_dependency;
create policy workspace_relationship_write_fence on public.operation_dependency as restrictive for insert to eb_app
  with check (eb_security.can_write_operation_dependency(operation_dependency.predecessor_operation_id, operation_dependency.successor_operation_id));
create policy workspace_relationship_write_fence_update on public.operation_dependency as restrictive for update to eb_app
  using (eb_security.can_write_operation_dependency(operation_dependency.predecessor_operation_id, operation_dependency.successor_operation_id))
  with check (eb_security.can_write_operation_dependency(operation_dependency.predecessor_operation_id, operation_dependency.successor_operation_id));
create policy workspace_relationship_write_fence_delete on public.operation_dependency as restrictive for delete to eb_app
  using (eb_security.can_write_operation_dependency(operation_dependency.predecessor_operation_id, operation_dependency.successor_operation_id));

do $$
declare table_name text; row_expression text;
begin
  foreach table_name in array array['student_record', 'workshop_session', 'weekly_plan', 'cohort_service'] loop
    row_expression := format('eb_security.can_write_cohort(%I.cohort_id)', table_name);
    execute format('drop policy if exists workshop_shared_write_fence on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_update on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_delete on public.%I', table_name);
    execute format('create policy workshop_shared_write_fence on public.%I as restrictive for insert to eb_app with check (%s)', table_name, row_expression);
    execute format('create policy workshop_shared_write_fence_update on public.%I as restrictive for update to eb_app using (%s) with check (%s)', table_name, row_expression, row_expression);
    execute format('create policy workshop_shared_write_fence_delete on public.%I as restrictive for delete to eb_app using (%s)', table_name, row_expression);
  end loop;
  row_expression := 'eb_security.can_write_homework_assignment(homework_assignment.id)';
  foreach table_name in array array['homework_assignment'] loop
    execute format('drop policy if exists workshop_shared_write_fence on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_update on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_delete on public.%I', table_name);
    execute format('create policy workshop_shared_write_fence on public.%I as restrictive for insert to eb_app with check (eb_security.can_write_weekly_plan(weekly_plan_id))', table_name);
    execute format('create policy workshop_shared_write_fence_update on public.%I as restrictive for update to eb_app using (%s) with check (%s)', table_name, row_expression, row_expression);
    execute format('create policy workshop_shared_write_fence_delete on public.%I as restrictive for delete to eb_app using (%s)', table_name, row_expression);
  end loop;
  row_expression := 'eb_security.can_write_homework_submission(homework_submission.id)';
  foreach table_name in array array['homework_submission'] loop
    execute format('drop policy if exists workshop_shared_write_fence on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_update on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_delete on public.%I', table_name);
    execute format('create policy workshop_shared_write_fence on public.%I as restrictive for insert to eb_app with check (eb_security.can_write_homework_assignment(homework_assignment_id))', table_name);
    execute format('create policy workshop_shared_write_fence_update on public.%I as restrictive for update to eb_app using (%s) with check (%s)', table_name, row_expression, row_expression);
    execute format('create policy workshop_shared_write_fence_delete on public.%I as restrictive for delete to eb_app using (%s)', table_name, row_expression);
  end loop;
  foreach table_name in array array['feedback_entry'] loop
    execute format('drop policy if exists workshop_shared_write_fence on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_update on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_delete on public.%I', table_name);
    execute format('create policy workshop_shared_write_fence on public.%I as restrictive for insert to eb_app with check (eb_security.can_write_homework_submission(homework_submission_id))', table_name);
    execute format('create policy workshop_shared_write_fence_update on public.%I as restrictive for update to eb_app using (eb_security.can_write_homework_submission(homework_submission_id)) with check (eb_security.can_write_homework_submission(homework_submission_id))', table_name);
    execute format('create policy workshop_shared_write_fence_delete on public.%I as restrictive for delete to eb_app using (eb_security.can_write_homework_submission(homework_submission_id))', table_name);
  end loop;
  foreach table_name in array array['attendance'] loop
    execute format('drop policy if exists workshop_shared_write_fence on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_update on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_delete on public.%I', table_name);
    execute format('create policy workshop_shared_write_fence on public.%I as restrictive for insert to eb_app with check (eb_security.can_write_session(session_id))', table_name);
    execute format('create policy workshop_shared_write_fence_update on public.%I as restrictive for update to eb_app using (eb_security.can_write_session(session_id)) with check (eb_security.can_write_session(session_id))', table_name);
    execute format('create policy workshop_shared_write_fence_delete on public.%I as restrictive for delete to eb_app using (eb_security.can_write_session(session_id))', table_name);
  end loop;
  foreach table_name in array array['consent_record'] loop
    execute format('drop policy if exists workshop_shared_write_fence on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_update on public.%I', table_name);
    execute format('drop policy if exists workshop_shared_write_fence_delete on public.%I', table_name);
    execute format('create policy workshop_shared_write_fence on public.%I as restrictive for insert to eb_app with check (eb_security.can_write_student(student_id))', table_name);
    execute format('create policy workshop_shared_write_fence_update on public.%I as restrictive for update to eb_app using (eb_security.can_write_student(student_id)) with check (eb_security.can_write_student(student_id))', table_name);
    execute format('create policy workshop_shared_write_fence_delete on public.%I as restrictive for delete to eb_app using (eb_security.can_write_student(student_id))', table_name);
  end loop;
end
$$;

-- Replace the task policy itself, not only the fence: every active team member
-- can read the safe queue; write remains assignee/admin only.
drop policy if exists editor_task_app_assignee on public.editor_task;
create policy editor_task_app_team_read on public.editor_task
  for select to eb_app
  using (exists (
    select 1 from public.project_operation po
    join public.project_service ps on ps.id = po.project_service_id
    join public.project p on p.id = ps.project_id
    where po.id = editor_task.project_operation_id
      and p.workspace_id = eb_security.request_workspace_id()
      and eb_security.is_workspace_member(p.workspace_id, eb_security.request_user_id())
  ));
create policy editor_task_app_assignee_admin_write on public.editor_task
  for insert to eb_app
  with check (
    exists (select 1 from public.project_operation po join public.project_service ps on ps.id = po.project_service_id join public.project p on p.id = ps.project_id
      where po.id = editor_task.project_operation_id and p.workspace_id = eb_security.request_workspace_id()
        and (editor_task.assignee_id = eb_security.request_user_id() or eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])))
  );
create policy editor_task_app_assignee_admin_update on public.editor_task
  for update to eb_app
  using (
    exists (select 1 from public.project_operation po join public.project_service ps on ps.id = po.project_service_id join public.project p on p.id = ps.project_id
      where po.id = editor_task.project_operation_id and p.workspace_id = eb_security.request_workspace_id()
        and (editor_task.assignee_id = eb_security.request_user_id() or eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])))
  )
  with check (
    exists (select 1 from public.project_operation po join public.project_service ps on ps.id = po.project_service_id join public.project p on p.id = ps.project_id
      where po.id = editor_task.project_operation_id and p.workspace_id = eb_security.request_workspace_id()
        and (editor_task.assignee_id = eb_security.request_user_id() or eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])))
  );
create policy editor_task_app_assignee_admin_delete on public.editor_task
  for delete to eb_app
  using (
    exists (select 1 from public.project_operation po join public.project_service ps on ps.id = po.project_service_id join public.project p on p.id = ps.project_id
      where po.id = editor_task.project_operation_id and p.workspace_id = eb_security.request_workspace_id()
        and (editor_task.assignee_id = eb_security.request_user_id() or eb_security.has_workspace_role(p.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])))
  );

-- The old file scan policy explicitly granted lead_editor updates.  Recreate
-- it with administrator-only scan control; upload/owner predicates remain.
drop policy if exists file_version_app_scan_update on public.file_version;
create policy file_version_app_scan_update on public.file_version
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (uploaded_by = eb_security.request_user_id()
      or eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role]))
  ) with check (workspace_id = eb_security.request_workspace_id());

comment on function eb_security.can_write_shared(uuid, uuid) is
  'Shared-record write gate: active editor or administrator only; lead editor is read-only.';
comment on index workspace_membership_one_active_admin is
  'At most one active administrator per workspace; bootstrap remains trusted-only.';
comment on index workspace_membership_one_active_lead_editor is
  'At most one active lead editor per workspace.';
