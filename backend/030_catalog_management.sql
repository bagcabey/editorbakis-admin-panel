-- Editör Bakış — Hizmet kataloğu yönetimi
-- Catalog rows are shared taxonomy records.  The application may read active
-- rows as a workspace member, while only a CEO/lead-editor membership in the
-- current request workspace may mutate them.  Existing work/workshop rows keep
-- their catalog_snapshot and are therefore not rewritten by this migration.

alter table public.service_catalog_item
  add column if not exists version integer not null default 1,
  add column if not exists catalog_status text not null default 'active',
  add column if not exists updated_by uuid references public.app_user(id),
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists archived_by uuid references public.app_user(id),
  add column if not exists archived_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.service_catalog_item'::regclass
       and conname = 'service_catalog_item_version_check'
  ) then
    alter table public.service_catalog_item
      add constraint service_catalog_item_version_check check (version > 0);
  end if;
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.service_catalog_item'::regclass
       and conname = 'service_catalog_item_catalog_status_check'
  ) then
    alter table public.service_catalog_item
      add constraint service_catalog_item_catalog_status_check
      check (catalog_status in ('active', 'inactive', 'archived'));
  end if;
end
$$;

-- The prior catalog migration only had the active boolean.  Make the new
-- lifecycle column deterministic for already-seeded rows.
update public.service_catalog_item
   set catalog_status = case when active then 'active' else 'inactive' end
 where catalog_status = 'active' and not active;

create index if not exists service_catalog_item_status_idx
  on public.service_catalog_item (catalog_status, domain, sort_order, canonical_name);

alter table public.service_catalog_item enable row level security;
alter table public.service_catalog_item force row level security;

revoke insert, update on public.service_catalog_item from eb_app;
grant insert (
  code, canonical_name, domain, item_kind, data_class,
  workflow_template_version, publicly_selectable, sort_order, description,
  active, catalog_status, updated_by, updated_at, archived_by, archived_at
) on public.service_catalog_item to eb_app;
grant update (
  canonical_name, domain, item_kind, data_class, workflow_template_version,
  publicly_selectable, sort_order, description, active, catalog_status,
  version, updated_by, updated_at, archived_by, archived_at
) on public.service_catalog_item to eb_app;
grant select (id, code, canonical_name, domain, item_kind, active,
  workflow_template_version, data_class, publicly_selectable, sort_order,
  description, created_at, version, catalog_status, updated_by, updated_at,
  archived_by, archived_at) on public.service_catalog_item to eb_app;
revoke delete on public.service_catalog_item from eb_app;

drop policy if exists service_catalog_item_app_member on public.service_catalog_item;
create policy service_catalog_item_app_member on public.service_catalog_item
  for select to eb_app
  using (
    eb_security.is_workspace_member(
      eb_security.request_workspace_id(),
      eb_security.request_user_id()
    )
    and (active or eb_security.has_workspace_role(
      eb_security.request_workspace_id(),
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'lead_editor'::workspace_role]
    ))
  );

drop policy if exists service_catalog_item_manager_insert on public.service_catalog_item;
create policy service_catalog_item_manager_insert on public.service_catalog_item
  for insert to eb_app
  with check (eb_security.has_workspace_role(
    eb_security.request_workspace_id(),
    eb_security.request_user_id(),
    array['admin'::workspace_role, 'lead_editor'::workspace_role]
  ));

drop policy if exists service_catalog_item_manager_update on public.service_catalog_item;
create policy service_catalog_item_manager_update on public.service_catalog_item
  for update to eb_app
  using (eb_security.has_workspace_role(
    eb_security.request_workspace_id(),
    eb_security.request_user_id(),
    array['admin'::workspace_role, 'lead_editor'::workspace_role]
  ))
  with check (eb_security.has_workspace_role(
    eb_security.request_workspace_id(),
    eb_security.request_user_id(),
    array['admin'::workspace_role, 'lead_editor'::workspace_role]
  ));
