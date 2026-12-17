-- Editör Bakış — Slice 5: platform RBAC and safe admin visibility.
-- This layer is deliberately separate from workspace_role. Existing workspace
-- admins keep their current authority; platform roles add only cross-workspace
-- security visibility and are never writable by eb_app.

create table if not exists public.platform_role (
  code text primary key,
  label text not null,
  description text not null,
  created_at timestamptz not null default now(),
  check (code ~ '^[a-z][a-z0-9_]{1,63}$')
);

create table if not exists public.platform_permission (
  code text primary key,
  label text not null,
  description text not null,
  created_at timestamptz not null default now(),
  check (code ~ '^[a-z][a-z0-9_.]{1,95}$')
);

create table if not exists public.platform_role_permission (
  role_code text not null references public.platform_role(code) on delete cascade,
  permission_code text not null references public.platform_permission(code) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_code, permission_code)
);

create table if not exists public.platform_user_role (
  user_id uuid not null references public.app_user(id) on delete cascade,
  role_code text not null references public.platform_role(code) on delete cascade,
  granted_by uuid references public.app_user(id),
  created_at timestamptz not null default now(),
  primary key (user_id, role_code)
);

insert into public.platform_role (code, label, description)
values
  ('super_admin', 'Üst yönetici', 'Tüm çalışma alanlarında güvenlik ve denetim görünürlüğü.'),
  ('security_admin', 'Güvenlik yöneticisi', 'Kullanıcı, rol ve yetki görünürlüğü; çalışma alanı sınırı içinde.'),
  ('audit_reader', 'Denetim okuyucu', 'Denetim olaylarını salt okunur izleme yetkisi.')
on conflict (code) do update
  set label = excluded.label,
      description = excluded.description;

insert into public.platform_permission (code, label, description)
values
  ('admin.security.read', 'Güvenlik görünürlüğü', 'Kullanıcı, rol, yetki ve denetim özetini okur.'),
  ('admin.users.read', 'Kullanıcıları görme', 'Kullanıcı ve çalışma alanı üyeliklerinin güvenli özetini okur.'),
  ('admin.roles.read', 'Rolleri görme', 'Platform ve çalışma alanı rollerini okur.'),
  ('admin.permissions.read', 'Yetkileri görme', 'Rol-yetki eşleşmelerini okur.'),
  ('admin.audit.read', 'Denetimi görme', 'Denetim olaylarının hassas olmayan özetini okur.')
on conflict (code) do update
  set label = excluded.label,
      description = excluded.description;

insert into public.platform_role_permission (role_code, permission_code)
select 'super_admin', code
  from public.platform_permission
on conflict do nothing;

insert into public.platform_role_permission (role_code, permission_code)
values
  ('security_admin', 'admin.security.read'),
  ('security_admin', 'admin.users.read'),
  ('security_admin', 'admin.roles.read'),
  ('security_admin', 'admin.permissions.read'),
  ('audit_reader', 'admin.security.read'),
  ('audit_reader', 'admin.audit.read')
on conflict do nothing;

create index if not exists platform_user_role_role_idx
  on public.platform_user_role (role_code, user_id);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'platform_role', 'platform_permission', 'platform_role_permission', 'platform_user_role'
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

create or replace function eb_security.is_platform_super_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select p_user_id is not null
    and exists (
      select 1
        from public.platform_user_role pur
        join public.app_user au on au.id = pur.user_id
       where pur.user_id = p_user_id
         and pur.role_code = 'super_admin'
         and au.status = 'active'
    )
$function$;

alter function eb_security.is_platform_super_admin(uuid) owner to eb_owner;
revoke all on function eb_security.is_platform_super_admin(uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.is_platform_super_admin(uuid) to eb_app;

create or replace function eb_security.has_platform_permission(
  p_user_id uuid,
  p_permission_code text
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select p_user_id is not null
    and p_permission_code is not null
    and exists (
      select 1
        from public.platform_user_role pur
        join public.platform_role_permission prp on prp.role_code = pur.role_code
        join public.app_user au on au.id = pur.user_id
       where pur.user_id = p_user_id
         and prp.permission_code = p_permission_code
         and au.status = 'active'
    )
$function$;

alter function eb_security.has_platform_permission(uuid, text) owner to eb_owner;
revoke all on function eb_security.has_platform_permission(uuid, text) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.has_platform_permission(uuid, text) to eb_app;

-- This projection intentionally omits before_data/after_data. The API can
-- expose the audit timeline without turning arbitrary payloads into an admin
-- read channel for private notes, student data, or credentials.
create or replace view eb_security.admin_audit_summary as
select
  ae.id,
  ae.workspace_id,
  w.name as workspace_name,
  ae.actor_id,
  au.display_name as actor_display_name,
  ae.action,
  ae.resource_type,
  ae.resource_id,
  ae.data_class::text as data_class,
  ae.allowed,
  ae.reason,
  ae.changed_fields,
  ae.correlation_id,
  ae.expected_version,
  ae.current_version,
  ae.occurred_at
from public.audit_event ae
join public.workspace w on w.id = ae.workspace_id
left join public.app_user au on au.id = ae.actor_id;

alter view eb_security.admin_audit_summary owner to eb_owner;
revoke all on eb_security.admin_audit_summary from public, eb_app, eb_audit_writer, eb_retention;

comment on table public.platform_user_role is
  'Trusted-only platform role assignments. Workspace admin remains a separate workspace_role capability.';
comment on view eb_security.admin_audit_summary is
  'Safe admin audit projection; sensitive audit payloads are intentionally excluded.';
