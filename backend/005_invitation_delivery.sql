-- Editör Bakış P2 — additive invitation e-mail delivery tracking.
--
-- This migration deliberately does not change token hashing, invitation
-- acceptance, expiry, or RLS predicates.  The auth query can therefore keep
-- using token_hash + normalized email + accepted_at + expires_at while the
-- delivery worker/API gains an auditable state surface.

alter table public.workspace_invitation
  add column if not exists delivery_status text default 'pending',
  add column if not exists delivery_attempts integer default 0,
  add column if not exists last_delivery_attempt_at timestamptz,
  add column if not exists provider_message_id text,
  add column if not exists last_delivery_error text,
  add column if not exists sent_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists updated_at timestamptz default now();

-- Make the migration safe to re-run if a partially applied version created
-- the columns without their defaults/not-null guarantees.
update public.workspace_invitation
set delivery_status = 'pending'
where delivery_status is null;

update public.workspace_invitation
set delivery_attempts = 0
where delivery_attempts is null;

update public.workspace_invitation
set updated_at = coalesce(updated_at, created_at, now())
where updated_at is null;

alter table public.workspace_invitation
  alter column delivery_status set default 'pending',
  alter column delivery_status set not null,
  alter column delivery_attempts set default 0,
  alter column delivery_attempts set not null,
  alter column updated_at set default now(),
  alter column updated_at set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.workspace_invitation'::regclass
      and conname = 'workspace_invitation_delivery_status_check'
  ) then
    alter table public.workspace_invitation
      add constraint workspace_invitation_delivery_status_check
      check (delivery_status in ('pending', 'sent', 'delivered', 'failed'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.workspace_invitation'::regclass
      and conname = 'workspace_invitation_delivery_attempts_check'
  ) then
    alter table public.workspace_invitation
      add constraint workspace_invitation_delivery_attempts_check
      check (delivery_attempts >= 0);
  end if;
end
$$;

-- Queue/status lookups must not scan accepted invitations.  The predicate is
-- immutable and intentionally avoids now(), which PostgreSQL rejects in an
-- index predicate; expiry is still enforced by the application query.
create index if not exists invitation_delivery_status_idx
  on public.workspace_invitation (delivery_status, created_at)
  where accepted_at is null;

create unique index if not exists invitation_provider_message_id_uidx
  on public.workspace_invitation (provider_message_id)
  where provider_message_id is not null;

comment on column public.workspace_invitation.delivery_status is
  'Email delivery state: pending, sent, delivered, or failed. This is not invitation acceptance.';
comment on column public.workspace_invitation.delivery_attempts is
  'Number of provider delivery attempts made for this invitation.';
comment on column public.workspace_invitation.provider_message_id is
  'Opaque message identifier returned by the email provider; never a token.';
comment on column public.workspace_invitation.last_delivery_error is
  'Redacted, operator-safe provider failure code; must not contain credentials or message bodies.';
