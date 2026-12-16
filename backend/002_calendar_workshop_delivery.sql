-- Editör Bakış P0-4/P0-5/P0-6 gated migration
-- Bu migration policy, retention ve dosya işletimi hazır olmadan production'da açılmaz.

create table operation_dependency (
  predecessor_operation_id uuid not null references project_operation(id),
  successor_operation_id uuid not null references project_operation(id),
  dependency_type text not null check (dependency_type in ('finish_to_start', 'finish_to_finish')),
  created_at timestamptz not null default now(),
  primary key (predecessor_operation_id, successor_operation_id),
  check (predecessor_operation_id <> successor_operation_id)
);

create table revision_round (
  id uuid primary key default gen_random_uuid(),
  project_service_id uuid not null references project_service(id),
  delivery_event_id uuid,
  round_number integer not null check (round_number > 0),
  status text not null check (status in ('open', 'requested', 'in_progress', 'resolved', 'closed')),
  requested_by uuid not null references app_user(id),
  scope_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique (project_service_id, round_number)
);

create table deliverable_definition (
  id uuid primary key default gen_random_uuid(),
  project_service_id uuid not null references project_service(id),
  code text not null,
  label text not null,
  required boolean not null default true,
  created_at timestamptz not null default now(),
  unique (project_service_id, code)
);

create table delivery_event (
  id uuid primary key default gen_random_uuid(),
  project_service_id uuid not null references project_service(id),
  deliverable_definition_id uuid not null references deliverable_definition(id),
  file_version_id uuid references file_version(id),
  revision_round_id uuid references revision_round(id),
  recipient_ref text not null,
  channel text not null check (channel in ('internal', 'email', 'portal', 'other')),
  status text not null check (status in ('prepared', 'sent', 'acknowledged', 'accepted', 'changes_requested', 'superseded')),
  sent_by uuid references app_user(id),
  sent_at timestamptz,
  acknowledged_at timestamptz,
  created_at timestamptz not null default now()
);

alter table revision_round
  add constraint revision_round_delivery_fk
  foreign key (delivery_event_id) references delivery_event(id) deferrable initially deferred;

create table calendar_entry (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  owner_id uuid not null references app_user(id),
  project_id uuid references project(id),
  project_operation_id uuid references project_operation(id),
  workshop_session_id uuid,
  event_kind text not null check (event_kind in ('work', 'workshop', 'meeting', 'delivery', 'blocked')),
  visibility text not null check (visibility in ('private', 'team_summary', 'workspace')),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null,
  recurrence_rule text,
  recurrence_series_id uuid,
  status text not null default 'planned' check (status in ('planned', 'confirmed', 'completed', 'cancelled')),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table notification (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  recipient_id uuid not null references app_user(id),
  kind text not null,
  resource_type text,
  resource_id uuid,
  redacted_payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'read', 'failed')),
  idempotency_key text not null unique,
  attempts integer not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table access_grant (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  subject_user_id uuid not null references app_user(id),
  resource_type text not null,
  resource_id uuid not null,
  data_class data_class not null,
  actions text[] not null,
  reason text not null,
  granted_by uuid not null references app_user(id),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);

create table program_template (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  title text not null,
  kind text not null check (kind in ('child', 'adult', 'one_to_one')),
  version integer not null default 1 check (version > 0),
  timezone text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table cohort (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  program_template_id uuid not null references program_template(id),
  owner_id uuid not null references app_user(id),
  title text not null,
  age_band text,
  capacity integer not null check (capacity > 0),
  starts_on date not null,
  ends_on date,
  timezone text not null,
  data_class data_class not null default 'student_sensitive',
  status text not null default 'planned' check (status in ('planned', 'active', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);

create table student_record (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references cohort(id),
  opaque_ref text not null unique,
  display_name_ciphertext bytea not null,
  guardian_ref text,
  status text not null default 'active' check (status in ('active', 'paused', 'withdrawn', 'completed')),
  created_at timestamptz not null default now()
);

create table workshop_session (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references cohort(id),
  calendar_entry_id uuid references calendar_entry(id),
  week_number integer not null check (week_number > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null,
  status text not null default 'planned' check (status in ('planned', 'ready', 'in_progress', 'completed', 'cancelled')),
  recording_consent_state text not null default 'not_recorded' check (recording_consent_state in ('not_recorded', 'recorded_not_shareable', 'recorded_shareable', 'expired_deleted')),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

alter table calendar_entry
  add constraint calendar_workshop_session_fk
  foreign key (workshop_session_id) references workshop_session(id) deferrable initially deferred;

create table weekly_plan (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references cohort(id),
  week_number integer not null check (week_number > 0),
  objective text not null,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'closed')),
  closed_by uuid references app_user(id),
  closed_at timestamptz,
  unique (cohort_id, week_number)
);

create table homework_assignment (
  id uuid primary key default gen_random_uuid(),
  weekly_plan_id uuid not null references weekly_plan(id),
  student_id uuid not null references student_record(id),
  title text not null,
  instructions_ciphertext bytea,
  status text not null default 'assigned' check (status in ('assigned', 'submitted', 'reviewed', 'excused')),
  created_by uuid not null references app_user(id),
  created_at timestamptz not null default now(),
  unique (weekly_plan_id, student_id, title)
);

create table homework_submission (
  id uuid primary key default gen_random_uuid(),
  homework_assignment_id uuid not null references homework_assignment(id),
  submitted_at timestamptz not null default now(),
  file_version_id uuid references file_version(id),
  text_ciphertext bytea,
  status text not null default 'submitted' check (status in ('submitted', 'in_review', 'feedback_ready', 'returned'))
);

create table feedback_entry (
  id uuid primary key default gen_random_uuid(),
  homework_submission_id uuid not null references homework_submission(id),
  author_id uuid not null references app_user(id),
  visibility text not null check (visibility in ('student_visible', 'editor_private')),
  body_ciphertext bytea not null,
  created_at timestamptz not null default now()
);

create table attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references workshop_session(id),
  student_id uuid not null references student_record(id),
  status text not null check (status in ('present', 'absent', 'late', 'excused', 'pending')),
  corrected_reason text,
  recorded_by uuid not null references app_user(id),
  created_at timestamptz not null default now(),
  unique (session_id, student_id)
);

create table consent_record (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references student_record(id),
  purpose text not null check (purpose in ('education', 'guardian_contact', 'observation_report', 'recording_share', 'image_audio')),
  state text not null check (state in ('valid', 'missing', 'withdrawn', 'expired')),
  retain_until timestamptz,
  policy_version text not null,
  recorded_at timestamptz not null default now(),
  unique (student_id, purpose)
);

create table retention_record (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  resource_type text not null,
  resource_id uuid not null,
  data_class data_class not null,
  purpose text not null,
  policy_version text not null,
  delete_after timestamptz not null,
  legal_hold boolean not null default false,
  status text not null default 'scheduled' check (status in ('scheduled', 'blocked_by_hold', 'pending_deletion', 'deleted')),
  deleted_at timestamptz,
  deleted_by uuid references app_user(id),
  created_at timestamptz not null default now()
);

create index calendar_owner_time_idx on calendar_entry(owner_id, starts_at);
create index workshop_cohort_week_idx on workshop_session(cohort_id, week_number);
create index attendance_session_idx on attendance(session_id);
create index homework_student_status_idx on homework_assignment(student_id, status);
create index feedback_submission_visibility_idx on feedback_entry(homework_submission_id, visibility);
create index retention_due_idx on retention_record(delete_after, status);
create index grant_subject_resource_idx on access_grant(subject_user_id, resource_type, resource_id);
