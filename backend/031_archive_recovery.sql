-- Arşiv/kurtarma bütünlüğü: arşiv yalnız action route'larıyla yapılır;
-- genel PATCH arşivli kaydı değiştiremez ve eb_app fiziksel parent silemez.

alter table public.project
  add column if not exists archived_from_status project_status;

alter table public.cohort
  add column if not exists archived_from_status text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'project_archived_from_status_check'
       and conrelid = 'public.project'::regclass
  ) then
    alter table public.project
      add constraint project_archived_from_status_check
      check (archived_from_status is null or archived_from_status <> 'archived'::project_status);
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'cohort_archived_from_status_check'
       and conrelid = 'public.cohort'::regclass
  ) then
    alter table public.cohort
      add constraint cohort_archived_from_status_check
      check (archived_from_status is null or archived_from_status <> 'archived');
  end if;
end
$$;

comment on column public.project.archived_from_status is
  'The last non-archived lifecycle state; restore uses it unless an explicit safe target is supplied.';
comment on column public.cohort.archived_from_status is
  'The last non-archived lifecycle state; restore uses it unless an explicit safe target is supplied.';

-- The application can soft-archive through a guarded UPDATE, but never
-- physically delete a parent work/project/cohort. Trusted cleanup and
-- retention jobs use eb_owner/eb_migrator separately.
revoke delete on public.work, public.project, public.cohort from eb_app;
grant select, insert, update on public.work, public.project, public.cohort to eb_app;

drop policy if exists work_app_owner on public.work;
drop policy if exists work_app_owner_read on public.work;
drop policy if exists work_app_owner_insert on public.work;
drop policy if exists work_app_owner_update on public.work;
create policy work_app_owner_read on public.work
  for select to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id());
create policy work_app_owner_insert on public.work
  for insert to eb_app
  with check (workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id());
create policy work_app_owner_update on public.work
  for update to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id())
  with check (workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id());

drop policy if exists project_app_owner on public.project;
drop policy if exists project_app_owner_read on public.project;
drop policy if exists project_app_owner_insert on public.project;
drop policy if exists project_app_owner_update on public.project;
create policy project_app_owner_read on public.project
  for select to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and (primary_editor_id = eb_security.request_user_id() or created_by = eb_security.request_user_id()));
create policy project_app_owner_insert on public.project
  for insert to eb_app
  with check (workspace_id = eb_security.request_workspace_id()
    and (primary_editor_id = eb_security.request_user_id() or created_by = eb_security.request_user_id()));
create policy project_app_owner_update on public.project
  for update to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and (primary_editor_id = eb_security.request_user_id() or created_by = eb_security.request_user_id()))
  with check (workspace_id = eb_security.request_workspace_id()
    and (primary_editor_id = eb_security.request_user_id() or created_by = eb_security.request_user_id()));

-- CEO is represented by the workspace admin role. This narrow recovery read/
-- update policy lets the action route lock and restore another editor's
-- parent record without widening ordinary editor mutations.
drop policy if exists project_app_admin_recovery_read on public.project;
drop policy if exists project_app_admin_recovery_update on public.project;
create policy project_app_admin_recovery_read on public.project
  for select to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    ));
create policy project_app_admin_recovery_update on public.project
  for update to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    ))
  with check (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    ));

drop policy if exists cohort_eb_app_owner on public.cohort;
drop policy if exists cohort_app_owner on public.cohort;
drop policy if exists cohort_app_owner_read on public.cohort;
drop policy if exists cohort_app_owner_insert on public.cohort;
drop policy if exists cohort_app_owner_update on public.cohort;
create policy cohort_app_owner_read on public.cohort
  for select to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, owner_id));
create policy cohort_app_owner_insert on public.cohort
  for insert to eb_app
  with check (workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, owner_id));
create policy cohort_app_owner_update on public.cohort
  for update to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, owner_id))
  with check (workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, owner_id));

drop policy if exists cohort_app_admin_recovery_read on public.cohort;
drop policy if exists cohort_app_admin_recovery_update on public.cohort;
create policy cohort_app_admin_recovery_read on public.cohort
  for select to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    ));
create policy cohort_app_admin_recovery_update on public.cohort
  for update to eb_app
  using (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    ))
  with check (workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    ));
