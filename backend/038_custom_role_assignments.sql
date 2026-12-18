-- Editör Bakış — 038: tenant-scoped custom-role assignments.
-- Fixed workspace_role semantics remain authoritative. A custom role is an
-- additional, explicitly assigned safe-permission set and never grants
-- finance, student-sensitive, or private-document access.

alter table public.workspace_membership
  add column if not exists custom_role_id uuid;

alter table public.workspace_invitation
  add column if not exists custom_role_id uuid;

insert into public.workspace_permission
  (code, label, description, enabled_for_custom_roles, active)
values
  ('announcement.create', 'Duyuru oluşturma', 'Ekip çalışma alanında ortak duyuru taslağı ve yayını oluşturur.', true, true)
on conflict (code) do update
  set label = excluded.label,
      description = excluded.description,
      enabled_for_custom_roles = excluded.enabled_for_custom_roles,
      active = excluded.active;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.workspace_membership'::regclass
       and conname = 'workspace_membership_custom_role_fk'
  ) then
    alter table public.workspace_membership
      add constraint workspace_membership_custom_role_fk
      foreign key (custom_role_id, workspace_id)
      references public.workspace_custom_role(id, workspace_id)
      on delete restrict;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.workspace_invitation'::regclass
       and conname = 'workspace_invitation_custom_role_fk'
  ) then
    alter table public.workspace_invitation
      add constraint workspace_invitation_custom_role_fk
      foreign key (custom_role_id, workspace_id)
      references public.workspace_custom_role(id, workspace_id)
      on delete restrict;
  end if;
end
$$;

create index if not exists workspace_membership_custom_role_idx
  on public.workspace_membership (workspace_id, custom_role_id)
  where custom_role_id is not null;

create index if not exists workspace_invitation_custom_role_idx
  on public.workspace_invitation (workspace_id, custom_role_id)
  where custom_role_id is not null;

-- The API validates the role reference, while RLS prevents direct eb_app
-- writes from assigning an archived role or crossing workspace boundaries.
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
    and (
      custom_role_id is null
      or exists (
        select 1
          from public.workspace_custom_role r
         where r.id = custom_role_id
           and r.workspace_id = workspace_membership.workspace_id
           and r.active
      )
    )
  );

-- Invitation creation is the only eb_app operation allowed to set the custom
-- role. Delivery-state updates must remain possible even after a role is
-- archived, so INSERT has the active-role check and UPDATE does not have a
-- custom_role_id column grant.
drop policy if exists workspace_invitation_app_manager on public.workspace_invitation;
drop policy if exists workspace_invitation_app_manager_select on public.workspace_invitation;
drop policy if exists workspace_invitation_app_manager_insert on public.workspace_invitation;
drop policy if exists workspace_invitation_app_manager_update on public.workspace_invitation;
drop policy if exists workspace_invitation_app_manager_delete on public.workspace_invitation;

create policy workspace_invitation_app_manager_select on public.workspace_invitation
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

create policy workspace_invitation_app_manager_insert on public.workspace_invitation
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and invited_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
    and (
      custom_role_id is null
      or exists (
        select 1
          from public.workspace_custom_role r
         where r.id = custom_role_id
           and r.workspace_id = workspace_invitation.workspace_id
           and r.active
      )
    )
  );

create policy workspace_invitation_app_manager_update on public.workspace_invitation
  for update to eb_app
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

create policy workspace_invitation_app_manager_delete on public.workspace_invitation
  for delete to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

create policy workspace_custom_role_member_read on public.workspace_custom_role
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and active
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id())
  );

create policy workspace_custom_role_permission_assignee_read on public.workspace_custom_role_permission
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id())
    and exists (
      select 1 from public.workspace_custom_role r
       where r.id = workspace_custom_role_permission.role_id
         and r.workspace_id = workspace_custom_role_permission.workspace_id
         and r.active
    )
  );

grant update (custom_role_id) on public.workspace_membership to eb_app;
grant select (custom_role_id) on public.workspace_invitation to eb_app;

comment on column public.workspace_membership.custom_role_id is
  'Optional tenant-scoped additive custom role; active status is required for new assignment.';
comment on column public.workspace_invitation.custom_role_id is
  'Optional tenant-scoped custom role copied to membership on invitation acceptance.';
