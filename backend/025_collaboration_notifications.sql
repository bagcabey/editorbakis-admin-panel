-- Editör Bakış — collaboration / help center / announcements slice.
-- This migration is intentionally independent from the existing 021_* files.
-- All tables are workspace-scoped and contain no editorial asset relationship.

create table public.collaboration_thread (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  kind text not null check (kind in ('direct', 'group')),
  subject text,
  created_by uuid not null references public.app_user(id),
  status text not null default 'open' check (status in ('open', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id),
  check (subject is null or (char_length(btrim(subject)) between 1 and 240))
);

create table public.collaboration_thread_member (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  thread_id uuid not null,
  user_id uuid not null references public.app_user(id),
  member_role text not null default 'member' check (member_role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  unique (thread_id, user_id),
  foreign key (thread_id, workspace_id)
    references public.collaboration_thread(id, workspace_id) on delete cascade
);

create table public.collaboration_message (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  thread_id uuid not null,
  author_id uuid not null references public.app_user(id),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  foreign key (thread_id, workspace_id)
    references public.collaboration_thread(id, workspace_id) on delete cascade
);

create table public.help_article (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  category text not null check (category in ('general', 'workflow', 'account', 'privacy')),
  title text not null check (char_length(btrim(title)) between 1 and 240),
  body text not null check (char_length(btrim(body)) between 1 and 12000),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid not null references public.app_user(id),
  published_by uuid references public.app_user(id),
  published_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id)
);

create table public.help_request (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  requester_id uuid not null references public.app_user(id),
  category text not null check (category in ('general', 'workflow', 'account', 'privacy')),
  title text not null check (char_length(btrim(title)) between 1 and 240),
  body text not null check (char_length(btrim(body)) between 1 and 8000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  assigned_to uuid references public.app_user(id),
  answer text,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id),
  check (answer is null or char_length(answer) <= 12000)
);

create table public.collaboration_announcement (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 240),
  body text not null check (char_length(btrim(body)) between 1 and 12000),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid not null references public.app_user(id),
  published_at timestamptz,
  expires_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id),
  check (expires_at is null or published_at is null or expires_at > published_at)
);

create index collaboration_thread_workspace_updated_idx
  on public.collaboration_thread (workspace_id, updated_at desc);
create index collaboration_thread_member_workspace_user_idx
  on public.collaboration_thread_member (workspace_id, user_id, thread_id);
create index collaboration_message_thread_created_idx
  on public.collaboration_message (workspace_id, thread_id, created_at asc);
create index help_article_workspace_status_updated_idx
  on public.help_article (workspace_id, status, updated_at desc);
create index help_request_workspace_status_updated_idx
  on public.help_request (workspace_id, status, updated_at desc);
create index collaboration_announcement_workspace_status_published_idx
  on public.collaboration_announcement (workspace_id, status, published_at desc);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'collaboration_thread',
    'collaboration_thread_member',
    'collaboration_message',
    'help_article',
    'help_request',
    'collaboration_announcement'
  ] loop
    execute format('alter table public.%I owner to eb_owner', table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('revoke all on public.%I from public, eb_app, eb_audit_writer, eb_retention', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_trusted_owner', table_name);
    execute format(
      'create policy %I on public.%I to eb_owner using (true) with check (true)',
      table_name || '_trusted_owner', table_name
    );
  end loop;
end
$$;

grant select, insert, update on public.collaboration_thread to eb_app;
grant select, insert, update on public.collaboration_thread_member to eb_app;
grant select, insert on public.collaboration_message to eb_app;
grant select, insert, update on public.help_article to eb_app;
grant select, insert, update on public.help_request to eb_app;
grant select, insert, update on public.collaboration_announcement to eb_app;

create policy collaboration_thread_member_read on public.collaboration_thread
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      created_by = eb_security.request_user_id()
      or exists (
        select 1 from public.collaboration_thread_member m
         where m.workspace_id = collaboration_thread.workspace_id
           and m.thread_id = collaboration_thread.id
           and m.user_id = eb_security.request_user_id()
      )
    )
  );

create policy collaboration_thread_owner_insert on public.collaboration_thread
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, created_by)
  );

create policy collaboration_thread_owner_update on public.collaboration_thread
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
  );

create policy collaboration_thread_admin_update on public.collaboration_thread
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

create policy collaboration_thread_member_read on public.collaboration_thread_member
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      user_id = eb_security.request_user_id()
      or exists (
        select 1 from public.collaboration_thread t
         where t.id = collaboration_thread_member.thread_id
           and t.workspace_id = collaboration_thread_member.workspace_id
           and t.created_by = eb_security.request_user_id()
      )
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );

create policy collaboration_thread_member_insert on public.collaboration_thread_member
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, user_id)
    and (
      exists (
        select 1 from public.collaboration_thread t
         where t.id = collaboration_thread_member.thread_id
           and t.workspace_id = collaboration_thread_member.workspace_id
           and t.created_by = eb_security.request_user_id()
      )
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );

create policy collaboration_message_member_read on public.collaboration_message
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and exists (
      select 1 from public.collaboration_thread_member m
       where m.workspace_id = collaboration_message.workspace_id
         and m.thread_id = collaboration_message.thread_id
         and m.user_id = eb_security.request_user_id()
    )
  );

create policy collaboration_message_member_insert on public.collaboration_message
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and author_id = eb_security.request_user_id()
    and exists (
      select 1 from public.collaboration_thread_member m
       where m.workspace_id = collaboration_message.workspace_id
         and m.thread_id = collaboration_message.thread_id
         and m.user_id = eb_security.request_user_id()
    )
  );

create policy help_article_member_read on public.help_article
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id())
    and (
      status = 'published'
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );

create policy help_article_admin_insert on public.help_article
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

create policy help_article_admin_update on public.help_article
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

create policy help_request_member_read on public.help_request
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      requester_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );

create policy help_request_member_insert on public.help_request
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and requester_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, requester_id)
  );

create policy help_request_admin_update on public.help_request
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
    and (assigned_to is null or eb_security.is_workspace_member(workspace_id, assigned_to))
  );

create policy collaboration_announcement_member_read on public.collaboration_announcement
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id())
    and (
      (status = 'published' and (expires_at is null or expires_at > now()))
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );

create policy collaboration_announcement_admin_insert on public.collaboration_announcement
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and created_by = eb_security.request_user_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

create policy collaboration_announcement_admin_update on public.collaboration_announcement
  for update to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.has_workspace_role(
      workspace_id,
      eb_security.request_user_id(),
      array['admin'::workspace_role]
    )
  );

create or replace function eb_security.enqueue_notification(
  p_workspace_id uuid,
  p_recipient_id uuid,
  p_kind text,
  p_resource_type text,
  p_resource_id uuid,
  p_payload jsonb,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, eb_security
as $function$
declare
  v_id uuid;
  v_user_id uuid;
  v_workspace_id uuid;
  v_enabled boolean;
begin
  v_user_id := nullif(current_setting('app.user_id', true), '')::uuid;
  v_workspace_id := nullif(current_setting('app.workspace_id', true), '')::uuid;
  if v_user_id is null or v_workspace_id is distinct from p_workspace_id then
    raise exception 'NOTIFICATION_CONTEXT_MISMATCH';
  end if;
  if not eb_security.is_workspace_member(p_workspace_id, v_user_id)
     or not eb_security.is_workspace_member(p_workspace_id, p_recipient_id) then
    raise exception 'NOTIFICATION_RECIPIENT_NOT_MEMBER';
  end if;
  select coalesce(np.in_app_enabled, true)
    into v_enabled
    from public.notification_preference np
   where np.workspace_id = p_workspace_id
     and np.user_id = p_recipient_id;
  if coalesce(v_enabled, true) = false then
    return null;
  end if;
  insert into public.notification (
    workspace_id, recipient_id, kind, resource_type, resource_id,
    redacted_payload, status, idempotency_key
  ) values (
    p_workspace_id, p_recipient_id, p_kind, p_resource_type, p_resource_id,
    coalesce(p_payload, '{}'::jsonb), 'pending', p_idempotency_key
  ) on conflict (idempotency_key) do nothing
  returning id into v_id;
  if v_id is null then
    select n.id into v_id
      from public.notification n
     where n.idempotency_key = p_idempotency_key;
  end if;
  return v_id;
end
$function$;

alter function eb_security.enqueue_notification(uuid, uuid, text, text, uuid, jsonb, text) owner to eb_owner;
revoke all on function eb_security.enqueue_notification(uuid, uuid, text, text, uuid, jsonb, text) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.enqueue_notification(uuid, uuid, text, text, uuid, jsonb, text) to eb_app;

create or replace function eb_security.enqueue_thread_message_notifications(
  p_workspace_id uuid,
  p_thread_id uuid,
  p_message_id uuid,
  p_author_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, eb_security
as $function$
declare
  v_user_id uuid;
  v_recipient uuid;
begin
  v_user_id := nullif(current_setting('app.user_id', true), '')::uuid;
  if v_user_id is null
     or v_user_id is distinct from p_author_id
     or nullif(current_setting('app.workspace_id', true), '')::uuid is distinct from p_workspace_id
     or not exists (
       select 1 from public.collaboration_thread_member m
        where m.workspace_id = p_workspace_id
          and m.thread_id = p_thread_id
          and m.user_id = p_author_id
     ) then
    raise exception 'THREAD_NOTIFICATION_CONTEXT_MISMATCH';
  end if;
  for v_recipient in
    select m.user_id
      from public.collaboration_thread_member m
     where m.workspace_id = p_workspace_id
       and m.thread_id = p_thread_id
       and m.user_id <> p_author_id
  loop
    perform eb_security.enqueue_notification(
      p_workspace_id,
      v_recipient,
      'collaboration.message',
      'collaboration_message',
      p_message_id,
      jsonb_build_object('threadId', p_thread_id, 'messageId', p_message_id),
      'collaboration.message:' || p_message_id::text || ':' || v_recipient::text
    );
  end loop;
end
$function$;

alter function eb_security.enqueue_thread_message_notifications(uuid, uuid, uuid, uuid) owner to eb_owner;
revoke all on function eb_security.enqueue_thread_message_notifications(uuid, uuid, uuid, uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.enqueue_thread_message_notifications(uuid, uuid, uuid, uuid) to eb_app;
