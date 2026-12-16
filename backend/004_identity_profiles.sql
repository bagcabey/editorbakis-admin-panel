-- Editör Bakış P1 — first-party authentication, editor profiles and availability.
-- This migration extends the immutable core without rewriting 001–003.

alter table app_user
  add column if not exists password_hash text,
  add column if not exists password_updated_at timestamptz,
  add column if not exists last_login_at timestamptz,
  add column if not exists failed_login_count integer not null default 0,
  add column if not exists locked_until timestamptz;

create table if not exists auth_session (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_user(id),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_seen_at timestamptz not null default now(),
  ip_hash text,
  user_agent_hash text,
  check (expires_at > created_at)
);

create table if not exists editor_profile (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  user_id uuid not null references app_user(id),
  display_name text not null,
  headline text,
  bio text,
  timezone text not null default 'Europe/Istanbul',
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create table if not exists editor_availability (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references editor_profile(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  starts_local time not null,
  ends_local time not null,
  label text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_local > starts_local),
  unique (profile_id, weekday, starts_local, ends_local)
);

alter table cohort
  add column if not exists version integer not null default 1,
  add column if not exists description text,
  add column if not exists location text,
  add column if not exists updated_at timestamptz not null default now();

alter table calendar_entry
  add column if not exists description text,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists workspace_invitation (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  email text not null,
  role workspace_role not null default 'editor',
  token_hash text not null unique,
  invited_by uuid not null references app_user(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);

create index if not exists auth_session_active_idx on auth_session(token_hash, expires_at) where revoked_at is null;
create index if not exists editor_profile_workspace_idx on editor_profile(workspace_id, user_id);
create index if not exists editor_availability_profile_idx on editor_availability(profile_id, weekday);
create index if not exists invitation_lookup_idx on workspace_invitation(workspace_id, email, expires_at);

-- Seed the service taxonomy used by the UI and work creation flow.
insert into service_catalog_item (code, canonical_name, domain, item_kind, data_class)
values
  ('editorial.first_read', 'İlk okuma', 'editorial', 'client_service', 'manuscript'),
  ('editorial.developmental', 'Geliştirici editörlük', 'editorial', 'client_service', 'manuscript'),
  ('editorial.line_edit', 'Akış ve üslup çalışması', 'editorial', 'client_service', 'manuscript'),
  ('editorial.copy_edit', 'Redaksiyon', 'editorial', 'client_service', 'manuscript'),
  ('editorial.proofread', 'Son okuma / tashih', 'editorial', 'client_service', 'manuscript'),
  ('editorial.publishing_prep', 'Yayına hazırlık', 'editorial', 'client_service', 'manuscript'),
  ('education.one_to_one', 'Birebir yazarlık eğitimi', 'education', 'education_program', 'student_sensitive'),
  ('education.group_five', 'Beşli grup eğitimi', 'education', 'education_program', 'student_sensitive'),
  ('education.children_workshop', 'Çocuklar için yazarlık atölyesi', 'education', 'education_program', 'student_sensitive')
on conflict (code) do update set
  canonical_name = excluded.canonical_name,
  domain = excluded.domain,
  item_kind = excluded.item_kind,
  data_class = excluded.data_class,
  active = true;

-- 003 predates these tables, so apply the same fail-closed posture here.
do $$
declare
  table_name text;
  table_names constant text[] := array['auth_session', 'editor_profile', 'editor_availability', 'workspace_invitation'];
begin
  foreach table_name in array table_names loop
    execute format('alter table public.%I owner to eb_owner', table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_trusted_owner', table_name);
    execute format(
      'create policy %I on public.%I to eb_owner using (true) with check (true)',
      table_name || '_trusted_owner', table_name
    );
    execute format('revoke all on public.%I from public, eb_app, eb_audit_writer, eb_retention', table_name);
  end loop;
end
$$;

do $$
begin
  alter table public.app_user owner to eb_owner;
  alter table public.app_user enable row level security;
  alter table public.app_user force row level security;
  drop policy if exists app_user_trusted_owner on public.app_user;
  create policy app_user_trusted_owner on public.app_user to eb_owner using (true) with check (true);
end
$$;
