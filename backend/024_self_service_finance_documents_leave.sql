-- Editör Bakış — Cycle 17 self-service vertical slice.
-- Earnings and private documents are visible only to their owner or a
-- workspace admin. Leave requests are owner-submittable and admin-reviewable.
-- Document uploads remain metadata-first and quarantined until a trusted
-- scanner and private storage adapter attest that they are downloadable.

create table if not exists public.earnings_record (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id),
  owner_id uuid not null references public.app_user(id),
  period_start date not null,
  period_end date not null,
  gross_amount numeric(12, 2) not null check (gross_amount >= 0),
  tax_amount numeric(12, 2) not null default 0 check (tax_amount >= 0),
  net_amount numeric(12, 2) not null check (net_amount >= 0),
  currency text not null default 'TRY' check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'cancelled')),
  note text,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  check (tax_amount <= gross_amount),
  check (net_amount = gross_amount - tax_amount)
);

create table if not exists public.private_document (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id),
  owner_id uuid not null references public.app_user(id),
  document_kind text not null check (document_kind in ('personal', 'finance', 'general')),
  original_name text not null,
  storage_key text not null unique,
  upload_idempotency_key text not null,
  declared_mime_type text not null,
  detected_mime_type text,
  magic_bytes_valid boolean not null default false,
  byte_size bigint not null check (byte_size > 0 and byte_size <= 52428800),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  scan_status text not null default 'pending' check (scan_status in ('pending', 'clean', 'rejected')),
  storage_state text not null default 'quarantined' check (storage_state in ('quarantined', 'available', 'rejected')),
  storage_available boolean not null default false,
  scan_reason text,
  scanned_at timestamptz,
  scan_attestation_id text,
  scan_worker text,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (scan_status = 'pending' and storage_state = 'quarantined' and storage_available = false)
    or (scan_status = 'rejected' and storage_state = 'rejected' and storage_available = false)
    or (scan_status = 'clean' and storage_state = 'available' and storage_available = true and magic_bytes_valid = true and detected_mime_type = declared_mime_type)
  )
);

create table if not exists public.editor_leave_request (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id),
  owner_id uuid not null references public.app_user(id),
  starts_on date not null,
  ends_on date not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reviewed_by uuid references public.app_user(id),
  reviewed_at timestamptz,
  reviewer_note text,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  check ((status in ('pending', 'cancelled') and reviewed_by is null and reviewed_at is null) or (status in ('approved', 'rejected') and reviewed_by is not null and reviewed_at is not null))
);

create index if not exists earnings_record_owner_period_idx
  on public.earnings_record (workspace_id, owner_id, period_end desc, created_at desc);
create index if not exists private_document_owner_created_idx
  on public.private_document (workspace_id, owner_id, created_at desc);
create index if not exists private_document_scan_state_idx
  on public.private_document (workspace_id, scan_status, storage_state);
create unique index if not exists private_document_upload_idempotency_idx
  on public.private_document (workspace_id, owner_id, upload_idempotency_key);
create index if not exists editor_leave_request_owner_dates_idx
  on public.editor_leave_request (workspace_id, owner_id, starts_on, ends_on);
create index if not exists editor_leave_request_status_idx
  on public.editor_leave_request (workspace_id, status, starts_on);

do $$
declare
  table_name text;
begin
  foreach table_name in array array['earnings_record', 'private_document', 'editor_leave_request'] loop
    execute format('alter table public.%I owner to eb_owner', table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('revoke all on public.%I from public, eb_app, eb_audit_writer, eb_retention', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_trusted_owner', table_name);
    execute format('create policy %I on public.%I to eb_owner using (true) with check (true)', table_name || '_trusted_owner', table_name);
  end loop;
end
$$;

create policy earnings_record_app_private_read on public.earnings_record
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (owner_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role]))
  );

create policy earnings_record_app_admin_write on public.earnings_record
  for all to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

create policy private_document_app_private_read on public.private_document
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (owner_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role]))
  );

create policy private_document_app_owner_upload on public.private_document
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
  );

create policy private_document_app_admin_update on public.private_document
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

create policy editor_leave_request_app_private_read on public.editor_leave_request
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (owner_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role]))
  );

create policy editor_leave_request_app_owner_insert on public.editor_leave_request
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
  );

create policy editor_leave_request_app_owner_cancel on public.editor_leave_request
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
    and status = 'pending'
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and owner_id = eb_security.request_user_id()
    and status = 'cancelled'
    and reviewed_by is null
    and reviewed_at is null
  );

create policy editor_leave_request_app_admin_review on public.editor_leave_request
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  );

grant select on public.earnings_record, public.private_document, public.editor_leave_request to eb_app;
grant insert, update on public.earnings_record to eb_app;
grant insert on public.private_document to eb_app;
grant insert, update on public.editor_leave_request to eb_app;

comment on table public.earnings_record is
  'Financial entitlement records; owner and workspace admin only.';
comment on table public.private_document is
  'Personal/financial documents; validated metadata is quarantined until trusted scan and private storage attestation.';
comment on table public.editor_leave_request is
  'Owner-submitted leave requests with workspace-admin review.';
