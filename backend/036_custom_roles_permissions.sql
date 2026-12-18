-- Editör Bakış — 036: tenant-scoped custom roles and fail-closed permissions.
-- Custom roles are an additive administrative configuration surface. They do
-- not replace the fixed admin/lead_editor/editor membership roles.

create table if not exists public.workspace_permission (
  code text primary key,
  label text not null,
  description text not null,
  enabled_for_custom_roles boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (code ~ '^[a-z][a-z0-9_.]{1,95}$')
);

insert into public.workspace_permission
  (code, label, description, enabled_for_custom_roles, active)
values
  ('work.read.summary', 'İş özetlerini görme', 'Ekip işlerinin hassas olmayan özetini okur.', true, true),
  ('work.create', 'İş oluşturma', 'Yeni bir iş kaydı başlatır.', true, true),
  ('work.update.own', 'Kendi işini güncelleme', 'Sahibi olduğu işin operasyon durumunu günceller.', true, true),
  ('calendar.read.team_summary', 'Takvim özetini görme', 'Ekip takviminin hassas olmayan özetini okur.', true, true),
  ('calendar.manage.own', 'Kendi takvimini yönetme', 'Kendi takvim kayıtlarını oluşturur ve günceller.', true, true),
  ('workshop.read.summary', 'Atölye özetlerini görme', 'Atölye programının hassas olmayan özetini okur.', true, true),
  ('workshop.manage.own', 'Kendi atölyesini yönetme', 'Sahibi olduğu atölye planını yönetir.', true, true),
  ('team.read.summary', 'Ekip özetini görme', 'Ekip üyelerinin güvenli özetini okur.', true, true),
  ('message.create', 'Ekip mesajı oluşturma', 'Ekip içi mesaj oluşturur.', true, true),
  ('announcement.read', 'Duyuruları görme', 'Çalışma alanı duyurularını okur.', true, true),
  ('library.read', 'Kurum kütüphanesini görme', 'Kurumsal kütüphane özetini okur.', true, true),
  ('help.read', 'Yardım merkezini görme', 'Yardım merkezi içeriklerini okur.', true, true),
  ('finance.read', 'Finans kayıtlarını görme', 'Finans kayıtları; özel ve yönetici kapsamındadır.', false, false),
  ('student.read_sensitive', 'Öğrenci özel verisini görme', 'Öğrenci özel verisi; sahiplik veya yetkili yönetici kapsamındadır.', false, false),
  ('document.read_private', 'Özel belgeleri görme', 'Kişisel ve personel belgeleri; sahibine ve yetkili yöneticiye sınırlıdır.', false, false)
on conflict (code) do update
  set label = excluded.label,
      description = excluded.description,
      enabled_for_custom_roles = excluded.enabled_for_custom_roles,
      active = excluded.active;

create table if not exists public.workspace_custom_role (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  code text not null,
  label text not null,
  description text,
  active boolean not null default true,
  version integer not null default 1 check (version > 0),
  created_by uuid not null references public.app_user(id),
  updated_by uuid not null references public.app_user(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_by uuid references public.app_user(id),
  archived_at timestamptz,
  unique (workspace_id, code),
  unique (id, workspace_id),
  check (code ~ '^[a-z][a-z0-9_]{1,63}$'),
  check (char_length(btrim(label)) between 2 and 120),
  check (description is null or char_length(description) <= 2000),
  check (code not in ('admin', 'lead_editor', 'editor', 'coordinator')),
  check ((active and archived_at is null) or (not active and archived_at is not null))
);

create table if not exists public.workspace_custom_role_permission (
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  role_id uuid not null,
  permission_code text not null references public.workspace_permission(code),
  assigned_by uuid not null references public.app_user(id),
  created_at timestamptz not null default now(),
  primary key (role_id, permission_code),
  foreign key (role_id, workspace_id)
    references public.workspace_custom_role(id, workspace_id)
    on delete cascade
);

create index if not exists workspace_custom_role_workspace_idx
  on public.workspace_custom_role (workspace_id, active, label);
create index if not exists workspace_custom_role_permission_workspace_idx
  on public.workspace_custom_role_permission (workspace_id, role_id);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'workspace_permission', 'workspace_custom_role', 'workspace_custom_role_permission'
  ] loop
    execute format('alter table public.%I owner to eb_owner', table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('revoke all on public.%I from public, eb_app, eb_audit_writer, eb_retention', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_trusted_owner', table_name);
    execute format(
      'create policy %I on public.%I to eb_owner using (true) with check (true)',
      table_name || '_trusted_owner', table_name
    );
  end loop;
end
$$;

grant select (code, label, description, enabled_for_custom_roles, active)
  on public.workspace_permission to eb_app;
grant select on public.workspace_custom_role to eb_app;
grant insert (workspace_id, code, label, description, active, version, created_by, updated_by, archived_by, archived_at)
  on public.workspace_custom_role to eb_app;
grant update (label, description, active, version, updated_by, updated_at, archived_by, archived_at)
  on public.workspace_custom_role to eb_app;
grant select, insert, delete on public.workspace_custom_role_permission to eb_app;

create policy workspace_permission_safe_read on public.workspace_permission
  for select to eb_app
  using (active and enabled_for_custom_roles);

create policy workspace_custom_role_manager_read on public.workspace_custom_role
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'lead_editor'::workspace_role]
    )
  );

create policy workspace_custom_role_admin_insert on public.workspace_custom_role
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
    and updated_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

create policy workspace_custom_role_admin_update on public.workspace_custom_role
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
    and updated_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

create policy workspace_custom_role_permission_manager_read on public.workspace_custom_role_permission
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'lead_editor'::workspace_role]
    )
  );

create policy workspace_custom_role_permission_admin_insert on public.workspace_custom_role_permission
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and assigned_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
    and exists (
      select 1 from public.workspace_custom_role r
       where r.id = workspace_custom_role_permission.role_id
         and r.workspace_id = workspace_custom_role_permission.workspace_id
         and r.active
    )
    and exists (
      select 1 from public.workspace_permission p
       where p.code = workspace_custom_role_permission.permission_code
         and p.active and p.enabled_for_custom_roles
    )
  );

create policy workspace_custom_role_permission_admin_delete on public.workspace_custom_role_permission
  for delete to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

comment on table public.workspace_custom_role is
  'Tenant-scoped additive role definitions. Fixed workspace_role values remain authoritative.';
comment on table public.workspace_custom_role_permission is
  'Admin-managed safe permission assignments. Sensitive finance/student/private-document permissions are fail-closed.';
comment on table public.workspace_permission is
  'Global permission allowlist. Only enabled_for_custom_roles rows can be assigned to tenant custom roles.';
