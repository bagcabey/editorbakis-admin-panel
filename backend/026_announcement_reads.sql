-- Editör Bakış — announcement acknowledgement and reader visibility.
-- A read receipt is a workspace-scoped acknowledgement, never a message attachment.

create table public.collaboration_announcement_read (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  announcement_id uuid not null,
  user_id uuid not null references public.app_user(id) on delete cascade,
  read_at timestamptz not null default now(),
  unique (workspace_id, announcement_id, user_id),
  foreign key (announcement_id, workspace_id)
    references public.collaboration_announcement(id, workspace_id) on delete cascade
);

create index collaboration_announcement_read_workspace_announcement_idx
  on public.collaboration_announcement_read (workspace_id, announcement_id, read_at desc);

alter table public.collaboration_announcement_read owner to eb_owner;
alter table public.collaboration_announcement_read enable row level security;
alter table public.collaboration_announcement_read force row level security;
revoke all on public.collaboration_announcement_read from public, eb_app, eb_audit_writer, eb_retention;
grant select, insert, update on public.collaboration_announcement_read to eb_app;

create policy collaboration_announcement_read_member_select
  on public.collaboration_announcement_read
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      user_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );

create policy collaboration_announcement_read_member_insert
  on public.collaboration_announcement_read
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, user_id)
  );

create policy collaboration_announcement_read_member_update
  on public.collaboration_announcement_read
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
  );

