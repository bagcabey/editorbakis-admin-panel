-- Editör Bakış — Cycle 14 editorial runtime access hardening.
-- The application role must be able to execute the editorial routes through
-- the same owner/actor graph that the API enforces. No role receives a
-- workspace-wide shortcut through these base tables.

grant select, insert, update on public.file_version to eb_app;
grant select, insert, update, delete on public.operation_dependency to eb_app;
grant select, insert, update, delete on public.revision_round to eb_app;
grant select, insert, update, delete on public.deliverable_definition to eb_app;
grant select, insert, update, delete on public.delivery_event to eb_app;
grant select, insert, update, delete on public.review to eb_app;
grant select, insert, update, delete on public.quality_check to eb_app;

drop policy if exists file_version_app_actor on public.file_version;
create policy file_version_app_actor on public.file_version
for select to eb_app
using (
  workspace_id = eb_security.request_workspace_id()
  and (
    uploaded_by = eb_security.request_user_id()
    or exists (
      select 1 from public.project p
       where p.work_id = file_version.work_id
         and p.workspace_id = file_version.workspace_id
         and p.primary_editor_id = eb_security.request_user_id()
    )
    or exists (
      select 1
        from public.project p
        join public.project_service ps on ps.project_id = p.id
        left join public.project_operation po on po.project_service_id = ps.id
       where p.work_id = file_version.work_id
         and p.workspace_id = file_version.workspace_id
         and ps.status <> 'cancelled'
         and (
           ps.owner_id = eb_security.request_user_id()
           or ps.reviewer_id = eb_security.request_user_id()
           or po.assignee_id = eb_security.request_user_id()
           or po.reviewer_id = eb_security.request_user_id()
         )
    )
  )
);

drop policy if exists file_version_app_upload on public.file_version;
create policy file_version_app_upload on public.file_version
for insert to eb_app
with check (
  workspace_id = eb_security.request_workspace_id()
  and uploaded_by = eb_security.request_user_id()
  and exists (
    select 1 from public.project p
     where p.work_id = file_version.work_id
       and p.workspace_id = file_version.workspace_id
       and p.primary_editor_id = eb_security.request_user_id()
  )
);

drop policy if exists file_version_app_scan_update on public.file_version;
create policy file_version_app_scan_update on public.file_version
for update to eb_app
using (
  workspace_id = eb_security.request_workspace_id()
  and (
    uploaded_by = eb_security.request_user_id()
    or eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['lead_editor'::workspace_role, 'admin'::workspace_role])
  )
)
with check (workspace_id = eb_security.request_workspace_id());

drop policy if exists operation_dependency_app_actor on public.operation_dependency;
create policy operation_dependency_app_actor on public.operation_dependency
for all to eb_app
using (exists (
  select 1
    from public.project_operation po
    join public.project_service ps on ps.id = po.project_service_id
    join public.project p on p.id = ps.project_id
   where po.id in (operation_dependency.predecessor_operation_id, operation_dependency.successor_operation_id)
     and p.workspace_id = eb_security.request_workspace_id()
     and (p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id() or po.assignee_id = eb_security.request_user_id())
))
with check (exists (
  select 1
    from public.project_operation po
    join public.project_service ps on ps.id = po.project_service_id
    join public.project p on p.id = ps.project_id
   where po.id in (operation_dependency.predecessor_operation_id, operation_dependency.successor_operation_id)
     and p.workspace_id = eb_security.request_workspace_id()
     and (p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id() or po.assignee_id = eb_security.request_user_id())
));

drop policy if exists revision_round_app_actor on public.revision_round;
create policy revision_round_app_actor on public.revision_round
for all to eb_app
using (exists (
  select 1 from public.project_service ps
  join public.project p on p.id = ps.project_id
  where ps.id = revision_round.project_service_id
    and p.workspace_id = eb_security.request_workspace_id()
    and (p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id() or ps.reviewer_id = eb_security.request_user_id())
))
with check (exists (
  select 1 from public.project_service ps
  join public.project p on p.id = ps.project_id
  where ps.id = revision_round.project_service_id
    and p.workspace_id = eb_security.request_workspace_id()
    and (p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id())
));

drop policy if exists deliverable_definition_app_actor on public.deliverable_definition;
create policy deliverable_definition_app_actor on public.deliverable_definition
for all to eb_app
using (exists (
  select 1 from public.project_service ps
  join public.project p on p.id = ps.project_id
  where ps.id = deliverable_definition.project_service_id
    and p.workspace_id = eb_security.request_workspace_id()
    and (p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id() or ps.reviewer_id = eb_security.request_user_id())
))
with check (exists (
  select 1 from public.project_service ps
  join public.project p on p.id = ps.project_id
  where ps.id = deliverable_definition.project_service_id
    and p.workspace_id = eb_security.request_workspace_id()
    and (p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id())
));

drop policy if exists delivery_event_app_actor on public.delivery_event;
create policy delivery_event_app_actor on public.delivery_event
for all to eb_app
using (exists (
  select 1 from public.project_service ps
  join public.project p on p.id = ps.project_id
  where ps.id = delivery_event.project_service_id
    and p.workspace_id = eb_security.request_workspace_id()
    and (p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id() or ps.reviewer_id = eb_security.request_user_id())
))
with check (exists (
  select 1 from public.project_service ps
  join public.project p on p.id = ps.project_id
  where ps.id = delivery_event.project_service_id
    and p.workspace_id = eb_security.request_workspace_id()
    and (p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id())
));

drop policy if exists review_app_actor on public.review;
create policy review_app_actor on public.review
for all to eb_app
using (exists (
  select 1 from public.project_operation po
  join public.project_service ps on ps.id = po.project_service_id
  join public.project p on p.id = ps.project_id
  where po.id = review.project_operation_id
    and p.workspace_id = eb_security.request_workspace_id()
    and eb_security.request_user_id() in (review.requested_by, review.reviewer_id, po.assignee_id, po.reviewer_id, ps.owner_id, ps.reviewer_id, p.primary_editor_id)
))
with check (exists (
  select 1 from public.project_operation po
  join public.project_service ps on ps.id = po.project_service_id
  join public.project p on p.id = ps.project_id
  where po.id = review.project_operation_id
    and p.workspace_id = eb_security.request_workspace_id()
    and (review.requested_by = eb_security.request_user_id() or review.reviewer_id = eb_security.request_user_id() or p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id())
));

drop policy if exists quality_check_app_actor on public.quality_check;
create policy quality_check_app_actor on public.quality_check
for all to eb_app
using (exists (
  select 1 from public.project_operation po
  join public.project_service ps on ps.id = po.project_service_id
  join public.project p on p.id = ps.project_id
  where po.id = quality_check.project_operation_id
    and p.workspace_id = eb_security.request_workspace_id()
    and (p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id() or ps.reviewer_id = eb_security.request_user_id() or po.assignee_id = eb_security.request_user_id() or po.reviewer_id = eb_security.request_user_id() or quality_check.checked_by = eb_security.request_user_id())
))
with check (exists (
  select 1 from public.project_operation po
  join public.project_service ps on ps.id = po.project_service_id
  join public.project p on p.id = ps.project_id
  where po.id = quality_check.project_operation_id
    and p.workspace_id = eb_security.request_workspace_id()
    and (p.primary_editor_id = eb_security.request_user_id() or ps.owner_id = eb_security.request_user_id() or po.assignee_id = eb_security.request_user_id())
));

-- The DB predicate must reject timestamps from the future just as the runtime
-- validator does. A future-dated control is never a valid second factor.
create or replace function eb_security.break_glass_grant_valid(p_grant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select exists (
    select 1 from public.access_grant ag
     where ag.id = p_grant_id
       and ag.workspace_id = eb_security.request_workspace_id()
       and ag.purpose = 'break_glass'
       and ag.data_class = 'student_sensitive'::data_class
       and char_length(btrim(ag.reason)) >= 20
       and ag.mfa_verified_at is not null
       and ag.mfa_verified_at <= now()
       and ag.mfa_verified_at >= now() - interval '10 minutes'
       and ag.second_approved_by is not null
       and ag.second_approved_by <> ag.granted_by
       and ag.second_approved_at is not null
       and ag.second_approved_at <= now()
       and ag.second_approved_at >= ag.created_at
       and ag.expires_at > now()
       and ag.revoked_at is null
  )
$function$;

alter function eb_security.break_glass_grant_valid(uuid) owner to eb_owner;
revoke all on function eb_security.break_glass_grant_valid(uuid) from public;
grant execute on function eb_security.break_glass_grant_valid(uuid) to eb_app;
