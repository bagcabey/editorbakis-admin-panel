-- Editorial files are metadata-first. A record is quarantined until an
-- explicitly trusted scanner marks it clean and a storage adapter confirms
-- that a private blob is actually available. No route may infer either state.
alter table file_version
  add column if not exists storage_state text not null default 'quarantined',
  add column if not exists storage_available boolean not null default false,
  add column if not exists scan_reason text,
  add column if not exists scanned_at timestamptz,
  add column if not exists upload_idempotency_key text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'file_version_storage_state_check'
  ) then
    alter table file_version
      add constraint file_version_storage_state_check
      check (storage_state in ('quarantined', 'available', 'rejected'));
  end if;
end $$;

create unique index if not exists file_version_upload_idempotency_idx
  on file_version (workspace_id, upload_idempotency_key)
  where upload_idempotency_key is not null;

alter table quality_check
  add column if not exists version integer not null default 1,
  add column if not exists decision_note text,
  add column if not exists updated_at timestamptz not null default now();

alter table revision_round
  add column if not exists version integer not null default 1,
  add column if not exists resolution_note text,
  add column if not exists updated_at timestamptz not null default now();

alter table delivery_event
  add column if not exists version integer not null default 1,
  add column if not exists idempotency_key text,
  add column if not exists updated_at timestamptz not null default now();

-- Existing delivery rows receive deterministic keys before the new invariant
-- becomes NOT NULL. The key is scoped to a service below, so legacy rows do
-- not collide with a retry for another service.
update delivery_event
   set idempotency_key = 'legacy:' || id::text
 where idempotency_key is null;

alter table delivery_event
  alter column idempotency_key set not null;

create unique index if not exists delivery_event_idempotency_idx
  on delivery_event (project_service_id, idempotency_key);

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'project_operation_input_file_fk'
  ) then
    alter table project_operation
      add constraint project_operation_input_file_fk
      foreign key (input_file_version_id) references file_version(id);
  end if;
  if not exists (
    select 1 from pg_constraint
     where conname = 'project_operation_output_file_fk'
  ) then
    alter table project_operation
      add constraint project_operation_output_file_fk
      foreign key (output_file_version_id) references file_version(id);
  end if;
end $$;

create index if not exists file_version_work_created_idx
  on file_version (work_id, created_at desc);
create index if not exists quality_check_operation_idx
  on quality_check (project_operation_id, status);
create index if not exists revision_round_service_idx
  on revision_round (project_service_id, round_number desc);

