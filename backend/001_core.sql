-- Editör Bakış P0-2 çekirdek şeması
-- Hedef: Work → Project → ProjectService → ProjectOperation → EditorTask
-- Bu dosya migration taslağıdır; üretimde migration runner ve rollback planı ile uygulanır.

create extension if not exists pgcrypto;

create type user_status as enum ('active', 'suspended', 'invited', 'deactivated');
create type workspace_role as enum ('editor', 'lead_editor', 'coordinator', 'admin');
create type data_class as enum ('internal', 'manuscript', 'student_sensitive', 'private_note', 'finance');
create type project_status as enum ('draft', 'awaiting_acceptance', 'planned', 'active', 'waiting_on_client', 'completed', 'archived', 'cancelled', 'blocked');
create type project_service_status as enum ('proposed', 'accepted', 'scheduled', 'ready', 'in_progress', 'internal_review', 'client_review', 'revision', 'approved', 'delivered', 'closed', 'blocked', 'waiting_for_input', 'cancelled');
create type operation_status as enum ('planned', 'ready', 'in_progress', 'internal_review', 'client_review', 'revision', 'approved', 'delivered', 'closed', 'blocked', 'waiting_for_input', 'cancelled');
create type task_status as enum ('backlog', 'planned', 'in_progress', 'ready_for_review', 'completed', 'blocked', 'waiting_for_input', 'cancelled');
create type review_status as enum ('requested', 'assigned', 'in_review', 'changes_requested', 'approved', 'waived');
create type quality_status as enum ('pending', 'passed', 'failed', 'not_applicable');

create table workspace (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table app_user (
  id uuid primary key default gen_random_uuid(),
  external_subject text not null unique,
  display_name text not null,
  email text not null unique,
  status user_status not null default 'invited',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table workspace_membership (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  user_id uuid not null references app_user(id),
  role workspace_role not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create table work (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  title text not null,
  author_display_name text not null,
  data_class data_class not null default 'manuscript',
  created_by uuid not null references app_user(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table project (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  work_id uuid not null references work(id),
  primary_editor_id uuid references app_user(id),
  status project_status not null default 'draft',
  committed_due timestamptz,
  version integer not null default 1 check (version > 0),
  created_by uuid not null references app_user(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, work_id)
);

create table service_catalog_item (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  canonical_name text not null,
  domain text not null check (domain in ('editorial', 'education')),
  item_kind text not null check (item_kind in ('client_service', 'education_program')),
  active boolean not null default true,
  workflow_template_version integer not null default 1,
  data_class data_class not null default 'manuscript',
  created_at timestamptz not null default now()
);

create table project_service (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references project(id),
  catalog_item_id uuid not null references service_catalog_item(id),
  -- Accepted scope snapshot. Later catalog edits must not mutate this JSON.
  catalog_snapshot jsonb not null,
  owner_id uuid references app_user(id),
  reviewer_id uuid references app_user(id),
  status project_service_status not null default 'proposed',
  committed_due timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, catalog_item_id),
  check (reviewer_id is null or reviewer_id <> owner_id)
);

create table file_version (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  work_id uuid not null references work(id),
  uploaded_by uuid not null references app_user(id),
  storage_key text not null unique,
  original_name text not null,
  mime_type text not null,
  byte_size bigint not null check (byte_size > 0),
  content_hash text not null,
  scan_status text not null check (scan_status in ('pending', 'clean', 'rejected')),
  data_class data_class not null default 'manuscript',
  created_at timestamptz not null default now()
);

create table project_operation (
  id uuid primary key default gen_random_uuid(),
  project_service_id uuid not null references project_service(id),
  operation_code text not null,
  status operation_status not null default 'planned',
  assignee_id uuid references app_user(id),
  reviewer_id uuid references app_user(id),
  input_file_version_id uuid,
  output_file_version_id uuid,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reviewer_id is null or reviewer_id <> assignee_id)
);

create table editor_task (
  id uuid primary key default gen_random_uuid(),
  project_operation_id uuid not null references project_operation(id),
  title text not null,
  assignee_id uuid references app_user(id),
  status task_status not null default 'backlog',
  progress smallint not null default 0 check (progress between 0 and 100),
  progress_note text,
  blocker text,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table review (
  id uuid primary key default gen_random_uuid(),
  project_operation_id uuid not null references project_operation(id),
  requested_by uuid not null references app_user(id),
  reviewer_id uuid not null references app_user(id),
  status review_status not null default 'requested',
  decision_note text,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requested_by <> reviewer_id)
);

create table quality_check (
  id uuid primary key default gen_random_uuid(),
  project_operation_id uuid not null references project_operation(id),
  code text not null,
  label text not null,
  status quality_status not null default 'pending',
  checked_by uuid references app_user(id),
  checked_at timestamptz,
  unique (project_operation_id, code)
);

create table audit_event (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  actor_id uuid references app_user(id),
  action text not null,
  resource_type text not null,
  resource_id uuid,
  data_class data_class not null default 'internal',
  allowed boolean not null,
  reason text,
  changed_fields text[] not null default '{}',
  correlation_id text not null,
  expected_version integer,
  current_version integer,
  before_data jsonb,
  after_data jsonb,
  occurred_at timestamptz not null default now()
);

create index project_workspace_status_idx on project(workspace_id, status);
create index project_service_project_status_idx on project_service(project_id, status);
create index editor_task_assignee_status_idx on editor_task(assignee_id, status);
create index audit_workspace_time_idx on audit_event(workspace_id, occurred_at desc);

-- audit_event is append-only by policy. UPDATE/DELETE must be denied to the app role
-- and performed only by a controlled retention job with its own audit event.
