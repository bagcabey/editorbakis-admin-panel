-- Editör Bakış — owner-only profile avatar storage.
-- The API accepts raster images only; SVG and all active content types are
-- intentionally excluded so an avatar can never become executable markup.

alter table public.editor_profile
  add column if not exists avatar_data bytea,
  add column if not exists avatar_content_type text,
  add column if not exists avatar_bytes integer,
  add column if not exists avatar_sha256 text,
  add column if not exists avatar_updated_at timestamptz;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'public.editor_profile'::regclass
       and conname = 'editor_profile_avatar_metadata_check'
  ) then
    alter table public.editor_profile
      add constraint editor_profile_avatar_metadata_check
      check (
        (avatar_data is null
          and avatar_content_type is null
          and avatar_bytes is null
          and avatar_sha256 is null
          and avatar_updated_at is null)
        or
        (avatar_data is not null
          and avatar_content_type in ('image/jpeg', 'image/png', 'image/webp')
          and avatar_bytes between 1 and 2097152
          and octet_length(avatar_data) = avatar_bytes
          and avatar_sha256 ~ '^[0-9a-f]{64}$'
          and avatar_updated_at is not null)
      );
  end if;
end
$$;

-- editor_profile already has the owner-only RLS policy and grants from
-- 004_identity_profiles.sql. No broader read policy is introduced here.
