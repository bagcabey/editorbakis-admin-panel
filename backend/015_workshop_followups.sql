-- Workshop lifecycle follow-ups: durable attendance versions and consent revocation.
-- This migration is additive and must be applied after 011_workshop_lifecycle.sql.

alter table public.attendance
  add column if not exists version integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'attendance_version_positive'
       and conrelid = 'public.attendance'::regclass
  ) then
    alter table public.attendance
      add constraint attendance_version_positive check (version > 0);
  end if;
end
$$;

alter table public.consent_record
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by uuid references public.app_user(id);

create index if not exists attendance_session_student_version_idx
  on public.attendance(session_id, student_id, version);

create index if not exists consent_student_state_idx
  on public.consent_record(student_id, state, updated_at desc);

-- File references in homework_submission are checked by the route against the
-- workspace, clean scan and private storage state before every write. The
-- database FK remains the identity/integrity guard for the referenced version.
