-- Editör Bakış — ikinci dikey dilim: teslim onayı ve editör raporları.
-- Bu migration mevcut editorial zincirine kolon eklemez; iki yeni, tenant-bound
-- yüzey kurar. `admin` workspace rolü bu üründeki CEO/super-admin karşılığıdır.

create table delivery_approval (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  delivery_event_id uuid not null references delivery_event(id),
  requested_by uuid not null references app_user(id),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  request_note text,
  decision_note text,
  reviewed_by uuid references app_user(id),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  idempotency_key text unique,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (delivery_event_id),
  check (request_note is null or char_length(request_note) between 1 and 2000),
  check (decision_note is null or char_length(decision_note) between 1 and 2000),
  check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status in ('approved', 'rejected') and reviewed_by is not null and reviewed_at is not null)
  )
);

create index delivery_approval_workspace_status_idx
  on delivery_approval (workspace_id, status, requested_at desc);

create table editor_report (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  editor_id uuid not null references app_user(id),
  period_start date not null,
  period_end date not null,
  summary text not null default '',
  metrics jsonb not null check (jsonb_typeof(metrics) = 'object'),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, editor_id, period_start, period_end),
  check (period_end >= period_start),
  check (char_length(summary) <= 4000)
);

create index editor_report_workspace_period_idx
  on editor_report (workspace_id, period_end desc, editor_id);

alter table delivery_approval owner to eb_owner;
alter table editor_report owner to eb_owner;
alter table delivery_approval enable row level security;
alter table delivery_approval force row level security;
alter table editor_report enable row level security;
alter table editor_report force row level security;

revoke all on delivery_approval from public, eb_app, eb_audit_writer, eb_retention;
revoke all on editor_report from public, eb_app, eb_audit_writer, eb_retention;
grant select, insert, update on delivery_approval to eb_app;
grant select, insert, update on editor_report to eb_app;

create policy delivery_approval_trusted_owner on delivery_approval
  for all to eb_owner using (true) with check (true);

create policy delivery_approval_app_read on delivery_approval
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      requested_by = eb_security.request_user_id()
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );

create policy delivery_approval_app_request on delivery_approval
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and requested_by = eb_security.request_user_id()
    and exists (
      select 1
        from delivery_event de
        join project_service ps on ps.id = de.project_service_id
        join project p on p.id = ps.project_id
        join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
       where de.id = delivery_approval.delivery_event_id
         and w.workspace_id = delivery_approval.workspace_id
         and (
           eb_security.has_workspace_role(
             delivery_approval.workspace_id,
             eb_security.request_user_id(),
             array['admin'::workspace_role]
           )
           or ps.owner_id = eb_security.request_user_id()
           or p.primary_editor_id = eb_security.request_user_id()
           or exists (
             select 1 from project_operation po
              where po.project_service_id = ps.id
                and (po.assignee_id = eb_security.request_user_id() or po.reviewer_id = eb_security.request_user_id())
           )
         )
    )
  );

create policy delivery_approval_app_decide on delivery_approval
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
      or (requested_by = eb_security.request_user_id() and status = 'rejected')
    )
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and (
      eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
      or (
        requested_by = eb_security.request_user_id()
        and status = 'pending'
        and reviewed_by is null
        and reviewed_at is null
      )
    )
  );

create policy editor_report_trusted_owner on editor_report
  for all to eb_owner using (true) with check (true);

create policy editor_report_app_read on editor_report
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      editor_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );

create policy editor_report_app_insert on editor_report
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and editor_id = eb_security.request_user_id()
  );

create policy editor_report_app_update on editor_report
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and editor_id = eb_security.request_user_id()
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and editor_id = eb_security.request_user_id()
  );

comment on table delivery_approval is
  'Independent super-admin decision record for a delivery; it never mutates delivery_event status.';
comment on table editor_report is
  'Workspace-bound editor-owned report snapshot; report mutations are self-only and metrics are server-computed.';
