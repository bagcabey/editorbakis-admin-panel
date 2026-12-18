-- Editör Bakış — materialized calendar series update operations
-- A series is represented by multiple calendar_entry rows sharing
-- recurrence_series_id.  This table makes PATCH retries safe without
-- weakening calendar_entry ownership or exposing a cross-tenant replay.

create table calendar_series_update_operation (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  actor_id uuid not null references app_user(id),
  anchor_event_id uuid not null references calendar_entry(id),
  idempotency_key text not null,
  request_hash text not null,
  scope text not null check (scope in ('only-this', 'following', 'all')),
  affected_count integer not null check (affected_count > 0),
  response_status smallint not null check (response_status between 200 and 299),
  response_body jsonb not null,
  created_at timestamptz not null default now(),
  check (char_length(idempotency_key) between 1 and 200),
  check (request_hash ~ '^[0-9a-f]{64}$'),
  unique (workspace_id, actor_id, idempotency_key)
);

create index calendar_series_update_operation_anchor_idx
  on calendar_series_update_operation(workspace_id, anchor_event_id, created_at desc);

alter table calendar_series_update_operation enable row level security;
alter table calendar_series_update_operation force row level security;

drop policy if exists calendar_series_update_operation_app_select on public.calendar_series_update_operation;
create policy calendar_series_update_operation_app_select
on public.calendar_series_update_operation
for select to eb_app
using (
  workspace_id = eb_security.current_workspace_id()
  and actor_id = eb_security.current_user_id()
);

drop policy if exists calendar_series_update_operation_app_insert on public.calendar_series_update_operation;
create policy calendar_series_update_operation_app_insert
on public.calendar_series_update_operation
for insert to eb_app
with check (
  workspace_id = eb_security.current_workspace_id()
  and actor_id = eb_security.current_user_id()
  and exists (
    select 1
      from public.calendar_entry ce
     where ce.id = anchor_event_id
       and ce.workspace_id = eb_security.current_workspace_id()
       and ce.owner_id = eb_security.current_user_id()
  )
);

revoke update, delete on public.calendar_series_update_operation from eb_app;
grant select, insert on public.calendar_series_update_operation to eb_app;
