-- C9-RLS-01: a calendar row may reference only a resource the current editor
-- owns, primary-edits/assignees, or has an explicit active calendar_link grant
-- for.  This is deliberately a follow-up migration: 004 is immutable once it
-- has reached a production database.

create or replace function eb_security.calendar_grant_valid(
  p_workspace_id uuid,
  p_resource_type text,
  p_resource_id uuid,
  p_data_class public.data_class
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select p_resource_id is not null
    and p_resource_type in ('project', 'project_operation', 'workshop_session', 'cohort')
    and exists (
      select 1
      from public.access_grant ag
      where ag.workspace_id = p_workspace_id
        and ag.subject_user_id = eb_security.request_user_id()
        and ag.resource_type = p_resource_type
        and ag.resource_id = p_resource_id
        and ag.data_class = p_data_class
        and 'calendar_link' = any (ag.actions)
        and ag.revoked_at is null
        and ag.expires_at > now()
    )
$function$;

create or replace function eb_security.calendar_context_valid(
  p_workspace_id uuid,
  p_project_id uuid,
  p_project_operation_id uuid,
  p_workshop_session_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  current_user_id uuid := eb_security.request_user_id();
  project_owner_id uuid;
  project_primary_editor_id uuid;
  project_data_class public.data_class;
  operation_project_id uuid;
  operation_assignee_id uuid;
  operation_data_class public.data_class;
  cohort_owner_id uuid;
  cohort_data_class public.data_class;
begin
  if p_workspace_id is null or current_user_id is null then
    return false;
  end if;

  if not eb_security.is_workspace_member(p_workspace_id, current_user_id) then
    return false;
  end if;

  -- A single calendar entry cannot mix editorial and workshop metadata.  The
  -- workshop routes create their own workshop event and the generic calendar
  -- route may link an existing session only when event_kind is workshop.
  if p_workshop_session_id is not null
     and (p_project_id is not null or p_project_operation_id is not null) then
    return false;
  end if;

  if p_project_id is not null then
    select p.created_by, p.primary_editor_id, w.data_class
      into project_owner_id, project_primary_editor_id, project_data_class
      from public.project p
      join public.work w on w.id = p.work_id
     where p.id = p_project_id
       and p.workspace_id = p_workspace_id;
    if not found then
      return false;
    end if;

    if current_user_id is distinct from project_owner_id
       and current_user_id is distinct from project_primary_editor_id
       and not eb_security.calendar_grant_valid(p_workspace_id, 'project', p_project_id, project_data_class) then
      return false;
    end if;
  end if;

  if p_project_operation_id is not null then
    select p.id, po.assignee_id, w.data_class
      into operation_project_id, operation_assignee_id, operation_data_class
      from public.project_operation po
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
      join public.work w on w.id = p.work_id
     where po.id = p_project_operation_id
       and p.workspace_id = p_workspace_id;
    if not found then
      return false;
    end if;

    if p_project_id is not null and operation_project_id is distinct from p_project_id then
      return false;
    end if;

    if current_user_id is distinct from operation_assignee_id
       and not exists (
         select 1
           from public.project p
          where p.id = operation_project_id
            and (p.created_by = current_user_id or p.primary_editor_id = current_user_id)
       )
       and not eb_security.calendar_grant_valid(p_workspace_id, 'project_operation', p_project_operation_id, operation_data_class)
       and not eb_security.calendar_grant_valid(p_workspace_id, 'project', operation_project_id, operation_data_class) then
      return false;
    end if;
  end if;

  if p_workshop_session_id is not null then
    select c.owner_id, c.data_class
      into cohort_owner_id, cohort_data_class
      from public.workshop_session ws
      join public.cohort c on c.id = ws.cohort_id
     where ws.id = p_workshop_session_id
       and c.workspace_id = p_workspace_id;
    if not found then
      return false;
    end if;

    if current_user_id is distinct from cohort_owner_id
       and not eb_security.calendar_grant_valid(p_workspace_id, 'workshop_session', p_workshop_session_id, cohort_data_class)
       and not eb_security.calendar_grant_valid(p_workspace_id, 'cohort', (select ws.cohort_id from public.workshop_session ws where ws.id = p_workshop_session_id), cohort_data_class) then
      return false;
    end if;
  end if;

  return true;
end
$function$;

alter function eb_security.calendar_grant_valid(uuid, text, uuid, public.data_class) owner to eb_owner;
alter function eb_security.calendar_context_valid(uuid, uuid, uuid, uuid) owner to eb_owner;

revoke all on function eb_security.calendar_grant_valid(uuid, text, uuid, public.data_class) from public;
revoke all on function eb_security.calendar_context_valid(uuid, uuid, uuid, uuid) from public;
grant execute on function eb_security.calendar_grant_valid(uuid, text, uuid, public.data_class) to eb_app, eb_owner;
grant execute on function eb_security.calendar_context_valid(uuid, uuid, uuid, uuid) to eb_app, eb_owner;
