-- Workshop lifecycle completion: homework, submissions, feedback, consent and
-- safe owner/grant projections.  This migration is intentionally additive so
-- it can be applied after 001_core through 008_profile_avatar and 007_incidents.

alter table public.homework_assignment
  add column if not exists due_at timestamptz,
  add column if not exists version integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();

alter table public.homework_submission
  add column if not exists attempt_number integer not null default 1,
  add column if not exists version integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();

alter table public.feedback_entry
  add column if not exists version integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();

alter table public.consent_record
  add column if not exists recorded_by uuid references public.app_user(id),
  add column if not exists version integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists homework_submission_attempt_idx
  on public.homework_submission(homework_assignment_id, attempt_number);

create index if not exists homework_due_at_idx
  on public.homework_assignment(due_at)
  where status not in ('reviewed', 'excused');

create index if not exists consent_student_purpose_idx
  on public.consent_record(student_id, purpose, state);

-- The application never reads access_grant directly.  This SECURITY DEFINER
-- function keeps the grant decision inside the database while route handlers
-- return only the projection appropriate to the caller.  Grants never expose
-- student display names or guardian references through the workshop API.
create or replace function eb_security.workshop_access_valid(
  p_workspace_id uuid,
  p_cohort_id uuid,
  p_action text
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  actor_id uuid := eb_security.request_user_id();
  owner_id uuid;
begin
  if p_workspace_id is null or p_cohort_id is null or actor_id is null then
    return false;
  end if;

  select c.owner_id
    into owner_id
    from public.cohort c
   where c.id = p_cohort_id
     and c.workspace_id = p_workspace_id;

  if owner_id is null or not eb_security.is_workspace_member(p_workspace_id, actor_id) then
    return false;
  end if;
  if owner_id = actor_id then
    return true;
  end if;

  return exists (
    select 1
      from public.access_grant ag
     where ag.workspace_id = p_workspace_id
       and ag.subject_user_id = actor_id
       and ag.revoked_at is null
       and ag.expires_at > now()
       and ag.data_class in ('internal'::public.data_class, 'student_sensitive'::public.data_class)
       and (
         (ag.resource_type = 'cohort' and ag.resource_id = p_cohort_id)
         or (ag.resource_type = 'workshop_session' and exists (
           select 1 from public.workshop_session ws
            where ws.id = ag.resource_id and ws.cohort_id = p_cohort_id
         ))
       )
       and case p_action
         when 'read_workshop' then ag.actions && array['read_workshop', 'read_student_sensitive', 'write_workshop']::text[]
         when 'write_workshop' then ag.actions && array['write_workshop']::text[]
         when 'read_feedback' then ag.actions && array['read_feedback', 'read_workshop', 'read_student_sensitive', 'write_workshop']::text[]
         else p_action = any(ag.actions)
       end
  );
end
$function$;

alter function eb_security.workshop_access_valid(uuid, uuid, text) owner to eb_owner;
revoke all on function eb_security.workshop_access_valid(uuid, uuid, text) from public;
grant execute on function eb_security.workshop_access_valid(uuid, uuid, text) to eb_app, eb_owner;

-- A session cannot move backwards or be reopened after cancellation/completion.
create or replace function eb_security.enforce_workshop_session_transition()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if new.status is distinct from old.status and not (
    (old.status = 'planned' and new.status in ('ready', 'cancelled'))
    or (old.status = 'ready' and new.status in ('in_progress', 'cancelled'))
    or (old.status = 'in_progress' and new.status in ('completed', 'cancelled'))
  ) then
    raise exception 'WORKSHOP_SESSION_STATUS_TRANSITION_INVALID' using errcode = 'check_violation';
  end if;
  return new;
end
$function$;

alter function eb_security.enforce_workshop_session_transition() owner to eb_owner;
drop trigger if exists workshop_session_status_transition on public.workshop_session;
create trigger workshop_session_status_transition
before update of status on public.workshop_session
for each row execute function eb_security.enforce_workshop_session_transition();

-- Submission and visible feedback update the assignment state atomically.  This
-- prevents a plan from being closed while a newly submitted item still looks
-- "assigned" and keeps the close prerequisite query deterministic.
create or replace function eb_security.sync_homework_assignment_state()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  update public.homework_assignment
     set status = case
       when new.status = 'feedback_ready' then 'reviewed'
       when new.status in ('submitted', 'in_review', 'returned') then 'submitted'
       else status
     end,
     updated_at = now(),
     version = version + 1
   where id = new.homework_assignment_id
     and status <> 'excused';
  return new;
end
$function$;

alter function eb_security.sync_homework_assignment_state() owner to eb_owner;
drop trigger if exists homework_submission_state_sync on public.homework_submission;
create trigger homework_submission_state_sync
after insert or update of status on public.homework_submission
for each row execute function eb_security.sync_homework_assignment_state();

create or replace function eb_security.sync_feedback_state()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if new.visibility = 'student_visible' then
    update public.homework_submission
       set status = 'feedback_ready', updated_at = now(), version = version + 1
     where id = new.homework_submission_id
       and status <> 'returned';
  end if;
  return new;
end
$function$;

alter function eb_security.sync_feedback_state() owner to eb_owner;
drop trigger if exists feedback_state_sync on public.feedback_entry;
create trigger feedback_state_sync
after insert on public.feedback_entry
for each row execute function eb_security.sync_feedback_state();

-- Keep existing owner-only writes, but permit the safe non-PII projection to
-- be read by an active, resource-scoped grant.  Student rows and consent stay
-- owner-only; grant readers never receive guardian/student identity fields.
drop policy if exists workshop_session_app_grant_read on public.workshop_session;
create policy workshop_session_app_grant_read on public.workshop_session
  for select to eb_app
  using (eb_security.workshop_access_valid(
    (select c.workspace_id from public.cohort c where c.id = workshop_session.cohort_id),
    workshop_session.cohort_id,
    'read_workshop'
  ));

drop policy if exists weekly_plan_app_grant_read on public.weekly_plan;
create policy weekly_plan_app_grant_read on public.weekly_plan
  for select to eb_app
  using (eb_security.workshop_access_valid(
    (select c.workspace_id from public.cohort c where c.id = weekly_plan.cohort_id),
    weekly_plan.cohort_id,
    'read_workshop'
  ));

drop policy if exists homework_assignment_app_grant_read on public.homework_assignment;
create policy homework_assignment_app_grant_read on public.homework_assignment
  for select to eb_app
  using (eb_security.workshop_access_valid(
    (select c.workspace_id from public.weekly_plan wp join public.cohort c on c.id = wp.cohort_id where wp.id = homework_assignment.weekly_plan_id),
    (select wp.cohort_id from public.weekly_plan wp where wp.id = homework_assignment.weekly_plan_id),
    'read_workshop'
  ));

drop policy if exists homework_submission_app_grant_read on public.homework_submission;
create policy homework_submission_app_grant_read on public.homework_submission
  for select to eb_app
  using (eb_security.workshop_access_valid(
    (select c.workspace_id from public.homework_assignment ha join public.weekly_plan wp on wp.id = ha.weekly_plan_id join public.cohort c on c.id = wp.cohort_id where ha.id = (select homework_assignment_id from public.homework_submission where id = homework_submission.id)),
    (select wp.cohort_id from public.homework_assignment ha join public.weekly_plan wp on wp.id = ha.weekly_plan_id where ha.id = (select homework_assignment_id from public.homework_submission where id = homework_submission.id)),
    'read_workshop'
  ));

drop policy if exists feedback_entry_app_grant_read on public.feedback_entry;
create policy feedback_entry_app_grant_read on public.feedback_entry
  for select to eb_app
  using (eb_security.workshop_access_valid(
    (select c.workspace_id from public.homework_submission hs join public.homework_assignment ha on ha.id = hs.homework_assignment_id join public.weekly_plan wp on wp.id = ha.weekly_plan_id join public.cohort c on c.id = wp.cohort_id where hs.id = feedback_entry.homework_submission_id),
    (select wp.cohort_id from public.homework_submission hs join public.homework_assignment ha on ha.id = hs.homework_assignment_id join public.weekly_plan wp on wp.id = ha.weekly_plan_id where hs.id = feedback_entry.homework_submission_id),
    'read_feedback'
  ) and visibility = 'student_visible');

do $$
declare
  table_name text;
begin
  foreach table_name in array array['homework_assignment', 'homework_submission', 'feedback_entry', 'consent_record'] loop
    execute format('alter table public.%I owner to eb_owner', table_name);
  end loop;
end
$$;

