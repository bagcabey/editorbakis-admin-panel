-- Editör Bakış — audit/context security hardening.
-- This migration is additive and intentionally contains no transaction wrapper;
-- the approved migration runner owns the transaction boundary.

create or replace function eb_security.work_audit_summary(
  p_work_id uuid,
  p_limit integer default 50
)
returns table (
  id uuid,
  action text,
  resource_type text,
  resource_id uuid,
  allowed boolean,
  reason text,
  changed_fields text[],
  occurred_at timestamptz,
  actor_display_name text,
  projection text
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  actor_id uuid := eb_security.request_user_id();
  workspace_id uuid := eb_security.request_workspace_id();
  project_id uuid;
  detailed boolean := false;
  result_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if actor_id is null or workspace_id is null then
    return;
  end if;

  select p.id, (
    p.primary_editor_id = actor_id
    or eb_security.has_workspace_role(workspace_id, actor_id, array['admin'::workspace_role])
  )
    into project_id, detailed
    from public.work w
    join public.project p on p.work_id = w.id and p.workspace_id = w.workspace_id
   where w.id = p_work_id
     and w.workspace_id = workspace_id
     and eb_security.is_workspace_member(workspace_id, actor_id);

  if project_id is null then
    return;
  end if;

  return query
  with scoped_events as (
    select ae.id,
           ae.workspace_id,
           ae.actor_id,
           ae.action,
           ae.resource_type,
           ae.resource_id,
           ae.allowed,
           ae.reason,
           ae.changed_fields,
           ae.data_class,
           ae.occurred_at
      from public.audit_event ae
     where ae.workspace_id = workspace_id
       and ae.data_class not in ('private_note'::data_class, 'finance'::data_class)
       and (
         (ae.resource_type = 'work' and ae.resource_id = p_work_id)
         or (ae.resource_type = 'project' and ae.resource_id = project_id)
         or exists (
           select 1 from public.project_service ps
            where ps.project_id = project_id
              and ae.resource_type = 'project_service'
              and ae.resource_id = ps.id
         )
         or exists (
           select 1 from public.project_service ps
           join public.project_operation po on po.project_service_id = ps.id
            where ps.project_id = project_id
              and ae.resource_type = 'project_operation'
              and ae.resource_id = po.id
         )
         or exists (
           select 1 from public.project_operation po
           join public.project_service ps on ps.id = po.project_service_id
           join public.editor_task et on et.project_operation_id = po.id
            where ps.project_id = project_id
              and ae.resource_type = 'editor_task'
              and ae.resource_id = et.id
         )
         or exists (
           select 1 from public.project_operation po
           join public.project_service ps on ps.id = po.project_service_id
           join public.review r on r.project_operation_id = po.id
            where ps.project_id = project_id
              and ae.resource_type = 'review'
              and ae.resource_id = r.id
         )
         or exists (
           select 1 from public.project_operation po
           join public.project_service ps on ps.id = po.project_service_id
           join public.quality_check qc on qc.project_operation_id = po.id
            where ps.project_id = project_id
              and ae.resource_type = 'quality_check'
              and ae.resource_id = qc.id
         )
         or exists (
           select 1 from public.project_service ps
           join public.revision_round rr on rr.project_service_id = ps.id
            where ps.project_id = project_id
              and ae.resource_type = 'revision_round'
              and ae.resource_id = rr.id
         )
         or exists (
           select 1 from public.project_service ps
           join public.delivery_event de on de.project_service_id = ps.id
            where ps.project_id = project_id
              and ae.resource_type = 'delivery_event'
              and ae.resource_id = de.id
         )
         or exists (
           select 1 from public.project_service ps
           join public.delivery_event de on de.project_service_id = ps.id
           join public.delivery_approval da on da.delivery_event_id = de.id
            where ps.project_id = project_id
              and ae.resource_type = 'delivery_approval'
              and ae.resource_id = da.id
         )
         or (ae.resource_type = 'file_version' and exists (
           select 1 from public.file_version fv
            where fv.work_id = p_work_id and fv.id = ae.resource_id
         ))
       )
  )
  select se.id,
         se.action,
         se.resource_type,
         case when detailed then se.resource_id else null end,
         case when detailed then se.allowed else true end,
         case when detailed then se.reason else null end,
         case when detailed then se.changed_fields else '{}'::text[] end,
         se.occurred_at,
         case when detailed then au.display_name else null end,
         case when detailed then 'owner_detail' else 'team_summary' end
    from scoped_events se
    left join public.app_user au on au.id = se.actor_id
   where detailed or (se.allowed and se.data_class = 'internal'::data_class)
   order by se.occurred_at desc, se.id desc
   limit result_limit;
end
$function$;

alter function eb_security.work_audit_summary(uuid, integer) owner to eb_owner;
revoke all on function eb_security.work_audit_summary(uuid, integer) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.work_audit_summary(uuid, integer) to eb_app;

create or replace function eb_security.workshop_audit_summary(
  p_cohort_id uuid,
  p_limit integer default 50
)
returns table (
  id uuid,
  action text,
  resource_type text,
  resource_id uuid,
  allowed boolean,
  reason text,
  changed_fields text[],
  occurred_at timestamptz,
  actor_display_name text,
  projection text
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  actor_id uuid := eb_security.request_user_id();
  workspace_id uuid := eb_security.request_workspace_id();
  detailed boolean := false;
  result_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if actor_id is null or workspace_id is null then
    return;
  end if;

  select (
    c.owner_id = actor_id
    or eb_security.has_workspace_role(workspace_id, actor_id, array['admin'::workspace_role])
  )
    into detailed
    from public.cohort c
   where c.id = p_cohort_id
     and c.workspace_id = workspace_id
     and eb_security.is_workspace_member(workspace_id, actor_id);

  if not found then
    return;
  end if;

  return query
  with scoped_events as (
    select ae.id,
           ae.workspace_id,
           ae.actor_id,
           ae.action,
           ae.resource_type,
           ae.resource_id,
           ae.allowed,
           ae.reason,
           ae.changed_fields,
           ae.data_class,
           ae.occurred_at
      from public.audit_event ae
     where ae.workspace_id = workspace_id
       and ae.data_class not in ('private_note'::data_class, 'finance'::data_class)
       and (
         (ae.resource_type = 'cohort' and ae.resource_id = p_cohort_id)
         or exists (
           select 1 from public.workshop_session ws
            where ws.cohort_id = p_cohort_id
              and ae.resource_type = 'workshop_session'
              and ae.resource_id = ws.id
         )
         or exists (
           select 1 from public.student_record sr
            where sr.cohort_id = p_cohort_id
              and ae.resource_type = 'student_record'
              and ae.resource_id = sr.id
         )
         or exists (
           select 1 from public.workshop_session ws
           join public.attendance a on a.session_id = ws.id
            where ws.cohort_id = p_cohort_id
              and ae.resource_type = 'attendance'
              and ae.resource_id = a.id
         )
         or exists (
           select 1 from public.weekly_plan wp
            where wp.cohort_id = p_cohort_id
              and ae.resource_type = 'weekly_plan'
              and ae.resource_id = wp.id
         )
         or exists (
           select 1 from public.weekly_plan wp
           join public.homework_assignment ha on ha.weekly_plan_id = wp.id
            where wp.cohort_id = p_cohort_id
              and ae.resource_type = 'homework_assignment'
              and ae.resource_id = ha.id
         )
         or exists (
           select 1 from public.weekly_plan wp
           join public.homework_assignment ha on ha.weekly_plan_id = wp.id
           join public.homework_submission hs on hs.homework_assignment_id = ha.id
            where wp.cohort_id = p_cohort_id
              and ae.resource_type = 'homework_submission'
              and ae.resource_id = hs.id
         )
         or exists (
           select 1 from public.weekly_plan wp
           join public.homework_assignment ha on ha.weekly_plan_id = wp.id
           join public.homework_submission hs on hs.homework_assignment_id = ha.id
           join public.feedback_entry fe on fe.homework_submission_id = hs.id
            where wp.cohort_id = p_cohort_id
              and ae.resource_type = 'feedback_entry'
              and ae.resource_id = fe.id
         )
         or exists (
           select 1 from public.student_record sr
           join public.consent_record cr on cr.student_id = sr.id
            where sr.cohort_id = p_cohort_id
              and ae.resource_type = 'consent_record'
              and ae.resource_id = cr.id
         )
       )
  )
  select se.id,
         se.action,
         se.resource_type,
         case when detailed then se.resource_id else null end,
         case when detailed then se.allowed else true end,
         case when detailed then se.reason else null end,
         case when detailed then se.changed_fields else '{}'::text[] end,
         se.occurred_at,
         case when detailed then au.display_name else null end,
         case when detailed then 'owner_detail' else 'team_summary' end
    from scoped_events se
    left join public.app_user au on au.id = se.actor_id
   where detailed or (se.allowed and se.data_class = 'internal'::data_class)
   order by se.occurred_at desc, se.id desc
   limit result_limit;
end
$function$;

alter function eb_security.workshop_audit_summary(uuid, integer) owner to eb_owner;
revoke all on function eb_security.workshop_audit_summary(uuid, integer) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.workshop_audit_summary(uuid, integer) to eb_app;

comment on function eb_security.work_audit_summary(uuid, integer) is
  'Safe work timeline. Never exposes audit before_data, after_data or private classes.';
comment on function eb_security.workshop_audit_summary(uuid, integer) is
  'Safe workshop timeline. Student values and audit payloads never cross the application boundary.';

-- A request context is valid only for an active global user with an active
-- membership in the requested workspace.  Checking membership_status here is
-- mandatory because this is the trusted boundary used before RLS policies run.
create or replace function eb_security.set_request_context(
  p_user_id uuid,
  p_workspace_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if p_user_id is null or p_workspace_id is null then
    raise exception 'REQUEST_CONTEXT_REQUIRED';
  end if;

  if not exists (
    select 1
      from public.app_user au
      join public.workspace_membership wm on wm.user_id = au.id
     where au.id = p_user_id
       and au.status = 'active'
       and wm.workspace_id = p_workspace_id
       and wm.membership_status = 'active'
  ) then
    raise exception 'REQUEST_CONTEXT_MEMBERSHIP_REQUIRED';
  end if;

  perform set_config('app.user_id', p_user_id::text, true);
  perform set_config('app.workspace_id', p_workspace_id::text, true);
end
$function$;

alter function eb_security.set_request_context(uuid, uuid) owner to eb_owner;
revoke all on function eb_security.set_request_context(uuid, uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.set_request_context(uuid, uuid) to eb_app;

-- Application requests can submit JSON to append_event because existing route
-- contracts use the same function for audit metadata.  The JSON is caller
-- controlled, however, and must never become a raw sensitive-data channel.
-- Keep the structured audit metadata (action, reason, changed_fields and
-- versions) but redact caller-supplied before/after payloads at the trusted
-- database boundary.  Trusted maintenance code running as eb_owner retains
-- the explicit ability to write payloads when it is deliberately required.
create or replace function eb_audit.append_event(
  p_workspace_id uuid,
  p_actor_id uuid,
  p_action text,
  p_resource_type text,
  p_resource_id uuid,
  p_allowed boolean,
  p_reason text,
  p_changed_fields text[],
  p_correlation_id text,
  p_expected_version integer default null,
  p_current_version integer default null,
  p_before_data jsonb default null,
  p_after_data jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  event_id uuid;
  context_user uuid;
  context_workspace uuid;
  stored_before jsonb := p_before_data;
  stored_after jsonb := p_after_data;
begin
  -- eb_app may append only for the transaction-local identity established by
  -- set_request_context.  Trusted owner maintenance remains explicit and is
  -- not allowed to masquerade as an application request.
  if current_setting('role', true) = 'eb_app' then
    if current_setting('app.user_id', true) is null
       or current_setting('app.workspace_id', true) is null
       or current_setting('app.user_id', true) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or current_setting('app.workspace_id', true) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'AUDIT_CONTEXT_MISMATCH';
    end if;

    context_user := current_setting('app.user_id', true)::uuid;
    context_workspace := current_setting('app.workspace_id', true)::uuid;
    if p_actor_id is distinct from context_user or p_workspace_id is distinct from context_workspace then
      raise exception 'AUDIT_CONTEXT_MISMATCH';
    end if;

    -- Never persist raw JSON supplied by the application role.  This covers
    -- future routes as well as existing callers and prevents passwords,
    -- tokens, ciphertext, student values, financial values or manuscript
    -- content from entering an append-only audit record accidentally.
    stored_before := null;
    stored_after := null;
  end if;

  insert into public.audit_event (
    workspace_id, actor_id, action, resource_type, resource_id, allowed,
    reason, changed_fields, correlation_id, expected_version, current_version,
    before_data, after_data
  ) values (
    p_workspace_id, p_actor_id, p_action, p_resource_type, p_resource_id, p_allowed,
    p_reason, coalesce(p_changed_fields, '{}'), p_correlation_id,
    p_expected_version, p_current_version, stored_before, stored_after
  )
  returning id into event_id;
  return event_id;
end
$function$;

alter function eb_audit.append_event(uuid, uuid, text, text, uuid, boolean, text, text[], text, integer, integer, jsonb, jsonb) owner to eb_owner;
revoke all on function eb_audit.append_event(uuid, uuid, text, text, uuid, boolean, text, text[], text, integer, integer, jsonb, jsonb) from public, eb_audit_writer, eb_retention;
grant execute on function eb_audit.append_event(uuid, uuid, text, text, uuid, boolean, text, text[], text, integer, integer, jsonb, jsonb) to eb_app;

comment on function eb_security.set_request_context(uuid, uuid) is
  'Sets a request context only for an active app user with an active workspace membership.';
comment on function eb_audit.append_event(uuid, uuid, text, text, uuid, boolean, text, text[], text, integer, integer, jsonb, jsonb) is
  'Application callers may append structured audit metadata but never raw before/after JSON payloads.';
