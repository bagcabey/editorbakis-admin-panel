-- Workshop service catalog binding.
-- A cohort owns its education-service scope; service names are snapshotted so
-- later catalog edits do not rewrite historical workshop context.

create table public.cohort_service (
  cohort_id uuid not null references public.cohort(id) on delete cascade,
  catalog_item_id uuid not null references public.service_catalog_item(id),
  catalog_snapshot jsonb not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  primary key (cohort_id, catalog_item_id)
);

create index cohort_service_catalog_item_idx on public.cohort_service (catalog_item_id);

alter table public.cohort_service owner to eb_owner;
alter table public.cohort_service enable row level security;
alter table public.cohort_service force row level security;

create policy cohort_service_trusted_owner on public.cohort_service
  for all to eb_owner using (true) with check (true);

create policy cohort_service_workspace_member on public.cohort_service
  for select to eb_app
  using (exists (
    select 1
      from public.cohort c
     where c.id = cohort_service.cohort_id
       and c.workspace_id = eb_security.request_workspace_id()
       and eb_security.is_workspace_member(c.workspace_id, eb_security.request_user_id())
  ));

create policy cohort_service_owner_write on public.cohort_service
  for all to eb_app
  using (exists (
    select 1
      from public.cohort c
     where c.id = cohort_service.cohort_id
       and c.workspace_id = eb_security.request_workspace_id()
       and c.owner_id = eb_security.request_user_id()
  ))
  with check (exists (
    select 1
      from public.cohort c
     where c.id = cohort_service.cohort_id
       and c.workspace_id = eb_security.request_workspace_id()
       and c.owner_id = eb_security.request_user_id()
  ));

revoke all on public.cohort_service from public, eb_app, eb_audit_writer, eb_retention;
grant select, insert, update, delete on public.cohort_service to eb_app;
