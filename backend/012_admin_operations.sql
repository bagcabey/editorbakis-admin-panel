-- Editör Bakış — Slice D: team, invitation, notification and session operations.
-- Additive migration. Credential-bearing token values are never exposed.

alter table public.workspace_invitation
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.app_user(id),
  add column if not exists resend_count integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.workspace_invitation'::regclass
      and conname = 'workspace_invitation_resend_count_check'
  ) then
    alter table public.workspace_invitation
      add constraint workspace_invitation_resend_count_check check (resend_count >= 0);
  end if;
end
$$;

alter table public.notification
  add column if not exists sent_at timestamptz,
  add column if not exists failed_at timestamptz,
  add column if not exists last_error text,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.notification'::regclass
      and conname = 'notification_last_error_length_check'
  ) then
    alter table public.notification
      add constraint notification_last_error_length_check
      check (last_error is null or char_length(last_error) <= 500);
  end if;
end
$$;

create table if not exists public.notification_preference (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  user_id uuid not null references public.app_user(id) on delete cascade,
  email_enabled boolean not null default true,
  in_app_enabled boolean not null default true,
  editorial_updates boolean not null default true,
  workshop_reminders boolean not null default true,
  team_updates boolean not null default true,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create table if not exists public.user_setting (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  user_id uuid not null references public.app_user(id) on delete cascade,
  timezone text not null default 'Europe/Istanbul',
  default_section text not null default 'home' check (default_section in ('home', 'works', 'calendar', 'workshops', 'team', 'profile')),
  compact_mode boolean not null default false,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create table if not exists public.workspace_setting (
  workspace_id uuid primary key references public.workspace(id) on delete cascade,
  timezone text not null default 'Europe/Istanbul',
  week_starts_on smallint not null default 1 check (week_starts_on between 1 and 7),
  default_work_view text not null default 'list' check (default_work_view in ('list', 'board')),
  retention_days integer not null default 365 check (retention_days between 30 and 3650),
  version integer not null default 1 check (version > 0),
  updated_by uuid not null references public.app_user(id),
  updated_at timestamptz not null default now()
);

create index if not exists workspace_invitation_queue_idx
  on public.workspace_invitation (workspace_id, created_at desc)
  where accepted_at is null and cancelled_at is null;
create index if not exists notification_recipient_queue_idx
  on public.notification (workspace_id, recipient_id, status, created_at desc);
create index if not exists auth_session_user_active_idx
  on public.auth_session (user_id, created_at desc)
  where revoked_at is null;

-- Runtime privileges are deliberately column/table scoped.  No invite token
-- hash or session token hash is returned by the API. The hashes are available
-- only to predicates used by the current-session operation.
revoke select on public.workspace_invitation from eb_app;
grant select (
  id, workspace_id, email, role, invited_by, expires_at, accepted_at, created_at,
  delivery_status, delivery_attempts, last_delivery_attempt_at, provider_message_id,
  last_delivery_error, sent_at, delivered_at, updated_at, cancelled_at, cancelled_by,
  resend_count
) on public.workspace_invitation to eb_app;
revoke update on public.workspace_invitation from eb_app;
grant update (
  token_hash, expires_at, accepted_at, delivery_status, delivery_attempts,
  last_delivery_attempt_at, provider_message_id, last_delivery_error, sent_at,
  delivered_at, updated_at, cancelled_at, cancelled_by, resend_count
) on public.workspace_invitation to eb_app;
grant select, update on public.notification to eb_app;
revoke select, insert, update, delete on public.auth_session from eb_app;
grant select (id, user_id, token_hash, created_at, expires_at, revoked_at, last_seen_at)
  on public.auth_session to eb_app;
grant update (revoked_at) on public.auth_session to eb_app;
grant select, insert, update on public.notification_preference to eb_app;
grant select, insert, update on public.user_setting to eb_app;
grant select, insert, update on public.workspace_setting to eb_app;
grant update (status, updated_at, failed_login_count, locked_until) on public.app_user to eb_app;
grant update (role) on public.workspace_membership to eb_app;
grant select, insert, update on public.access_grant to eb_app;

-- Invitation queue: managers may see safe metadata and invalidate/resend by
-- changing server-side state. token_hash remains excluded at the API layer and
-- cannot be selected by eb_app.
drop policy if exists workspace_invitation_app_manager on public.workspace_invitation;
create policy workspace_invitation_app_manager on public.workspace_invitation
  for all to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and invited_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
  );

-- A manager may change member status, but only the API's explicit role
-- boundary can choose the allowed values and protect the last administrator.
drop policy if exists app_user_manager_update on public.app_user;
create policy app_user_manager_update on public.app_user
  for update to eb_app
  using (eb_security.has_workspace_role(
    eb_security.request_workspace_id(),
    eb_security.request_user_id(),
    array['admin'::workspace_role, 'coordinator'::workspace_role]
  ))
  with check (eb_security.has_workspace_role(
    eb_security.request_workspace_id(),
    eb_security.request_user_id(),
    array['admin'::workspace_role, 'coordinator'::workspace_role]
  ));

-- Session reads remain owner-only. Managers receive only a narrow revoke path
-- so role/status changes can invalidate tokens without exposing session data.
drop policy if exists auth_session_manager_revoke on public.auth_session;
create policy auth_session_manager_revoke on public.auth_session
  for update to eb_app
  using (eb_security.has_workspace_role(
    eb_security.request_workspace_id(),
    eb_security.request_user_id(),
    array['admin'::workspace_role, 'coordinator'::workspace_role]
  ))
  with check (eb_security.has_workspace_role(
    eb_security.request_workspace_id(),
    eb_security.request_user_id(),
    array['admin'::workspace_role, 'coordinator'::workspace_role]
  ));

-- Notifications are redacted at creation time; recipients may read, mark read
-- and retry their own failed delivery. Managers may inspect operational state
-- in the same workspace without seeing student/author payloads.
drop policy if exists notification_recipient_select on public.notification;
create policy notification_recipient_select on public.notification
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      recipient_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role, 'coordinator'::workspace_role]
      )
    )
  );

drop policy if exists notification_recipient_update on public.notification;
create policy notification_recipient_update on public.notification
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      recipient_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role, 'coordinator'::workspace_role]
      )
    )
  )
  with check (workspace_id = eb_security.request_workspace_id());

-- Grants are manager-controlled. A subject may read only a safe projection if
-- the API explicitly chooses to return it; raw grant reasons are not student
-- data but still remain out of the general team summary.
drop policy if exists access_grant_manager_control on public.access_grant;
create policy access_grant_manager_control on public.access_grant
  for all to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and granted_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
  );

drop policy if exists notification_preference_owner on public.notification_preference;
create policy notification_preference_owner on public.notification_preference
  for all to eb_app
  using (workspace_id = eb_security.request_workspace_id() and user_id = eb_security.request_user_id())
  with check (workspace_id = eb_security.request_workspace_id() and user_id = eb_security.request_user_id());

drop policy if exists user_setting_owner on public.user_setting;
create policy user_setting_owner on public.user_setting
  for all to eb_app
  using (workspace_id = eb_security.request_workspace_id() and user_id = eb_security.request_user_id())
  with check (workspace_id = eb_security.request_workspace_id() and user_id = eb_security.request_user_id());

drop policy if exists workspace_setting_member on public.workspace_setting;
create policy workspace_setting_member on public.workspace_setting
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id())
  );

drop policy if exists workspace_setting_manager on public.workspace_setting;
create policy workspace_setting_manager on public.workspace_setting
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and updated_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
  );

drop policy if exists workspace_setting_manager_update on public.workspace_setting;
create policy workspace_setting_manager_update on public.workspace_setting
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and updated_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role, 'coordinator'::workspace_role]
    )
  );

-- Newly created operational tables inherit the same fail-closed posture as
-- the core data tables.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['notification_preference', 'user_setting', 'workspace_setting'] loop
    execute format('alter table public.%I owner to eb_owner', table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_trusted_owner', table_name);
    execute format('create policy %I on public.%I to eb_owner using (true) with check (true)', table_name || '_trusted_owner', table_name);
  end loop;
end
$$;

