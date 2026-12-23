-- Editör Bakış — break the collaboration thread/member RLS cycle.
--
-- The original policies looked through each other: a thread checked its
-- members while a member row checked its thread.  PostgreSQL rejects that
-- shape with "infinite recursion detected in policy".  These small trusted
-- lookups keep the same ownership/member/admin rules without evaluating the
-- other table through eb_app's policy graph.

create or replace function eb_security.is_collaboration_thread_member(
  p_workspace_id uuid,
  p_thread_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, eb_security
as $function$
  select p_workspace_id is not null
    and p_thread_id is not null
    and p_user_id is not null
    and exists (
      select 1
        from public.collaboration_thread_member m
       where m.workspace_id = p_workspace_id
         and m.thread_id = p_thread_id
         and m.user_id = p_user_id
    )
$function$;

create or replace function eb_security.is_collaboration_thread_owner(
  p_workspace_id uuid,
  p_thread_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, eb_security
as $function$
  select p_workspace_id is not null
    and p_thread_id is not null
    and p_user_id is not null
    and exists (
      select 1
        from public.collaboration_thread t
       where t.workspace_id = p_workspace_id
         and t.id = p_thread_id
         and t.created_by = p_user_id
    )
$function$;

alter function eb_security.is_collaboration_thread_member(uuid, uuid, uuid) owner to eb_owner;
alter function eb_security.is_collaboration_thread_owner(uuid, uuid, uuid) owner to eb_owner;
revoke all on function eb_security.is_collaboration_thread_member(uuid, uuid, uuid) from public, eb_audit_writer, eb_retention;
revoke all on function eb_security.is_collaboration_thread_owner(uuid, uuid, uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.is_collaboration_thread_member(uuid, uuid, uuid) to eb_app;
grant execute on function eb_security.is_collaboration_thread_owner(uuid, uuid, uuid) to eb_app;

drop policy if exists collaboration_thread_member_read on public.collaboration_thread;
create policy collaboration_thread_member_read on public.collaboration_thread
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      created_by = eb_security.request_user_id()
      or eb_security.is_collaboration_thread_member(
        workspace_id,
        id,
        eb_security.request_user_id()
      )
    )
  );

drop policy if exists collaboration_thread_member_read on public.collaboration_thread_member;
create policy collaboration_thread_member_read on public.collaboration_thread_member
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      user_id = eb_security.request_user_id()
      or eb_security.is_collaboration_thread_owner(
        workspace_id,
        thread_id,
        eb_security.request_user_id()
      )
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );

drop policy if exists collaboration_thread_member_insert on public.collaboration_thread_member;
create policy collaboration_thread_member_insert on public.collaboration_thread_member
  for insert to eb_app
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, user_id)
    and (
      eb_security.is_collaboration_thread_owner(
        workspace_id,
        thread_id,
        eb_security.request_user_id()
      )
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );
