-- Editör Bakış editorial storage boundary.
-- This file intentionally has no BEGIN/COMMIT. The migration runner owns the
-- transaction and must be able to record the checksum atomically.

alter table file_version
  add column if not exists declared_mime_type text,
  add column if not exists detected_mime_type text,
  add column if not exists magic_bytes_valid boolean not null default false,
  add column if not exists quarantine_reason text,
  add column if not exists scan_attestation_id text,
  add column if not exists scan_worker text,
  add column if not exists storage_generation text;

-- Existing records were created before request-byte validation existed. They
-- must be rescanned; silently treating their client-declared MIME/hash as
-- evidence would violate the clean-file gate.
update file_version
   set declared_mime_type = coalesce(declared_mime_type, mime_type),
       detected_mime_type = null,
       magic_bytes_valid = false,
       scan_status = case when scan_status = 'rejected' then 'rejected' else 'pending' end,
       storage_state = case when scan_status = 'rejected' then 'rejected' else 'quarantined' end,
       storage_available = false,
       scan_reason = case when scan_status = 'rejected' then coalesce(scan_reason, 'LEGACY_FILE_REJECTED') else 'LEGACY_RESCAN_REQUIRED' end,
       scanned_at = null,
       scan_attestation_id = null,
       scan_worker = null,
       storage_generation = null
 where declared_mime_type is null
    or detected_mime_type is not null
    or magic_bytes_valid is distinct from false
    or scan_status = 'clean';

alter table file_version
  alter column declared_mime_type set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'file_version_scan_state_check'
  ) then
    alter table file_version
      add constraint file_version_scan_state_check
      check (
        (scan_status = 'pending' and storage_state = 'quarantined' and storage_available = false)
        or (scan_status = 'rejected' and storage_state = 'rejected' and storage_available = false)
        or (scan_status = 'clean'
            and storage_state = 'available'
            and storage_available = true
            and magic_bytes_valid = true
            and detected_mime_type = mime_type)
      );
  end if;
end $$;

create unique index if not exists file_version_scan_attestation_idx
  on file_version (scan_attestation_id)
  where scan_attestation_id is not null;

alter table revision_round
  add column if not exists idempotency_key text;

update revision_round
   set idempotency_key = 'legacy:' || id::text
 where idempotency_key is null;

alter table revision_round
  alter column idempotency_key set not null;

create unique index if not exists revision_round_idempotency_idx
  on revision_round (project_service_id, idempotency_key);

create index if not exists file_version_scan_status_idx
  on file_version (workspace_id, scan_status, storage_state);

