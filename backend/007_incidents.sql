-- Incident çekirdeği: tenant-scoped, owner/admin görünür ve typed evidence/timeline.

create table incident (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  summary text not null check (char_length(summary) between 1 and 20_000),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'investigating', 'contained', 'resolved', 'closed')),
  owner_id uuid not null references app_user(id),
  created_by uuid not null references app_user(id),
  containment_summary text check (containment_summary is null or char_length(containment_summary) <= 20_000),
  contained_at timestamptz,
  contained_by uuid references app_user(id),
  resolution_summary text check (resolution_summary is null or char_length(resolution_summary) <= 20_000),
  resolved_at timestamptz,
  resolved_by uuid references app_user(id),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table incident_resource_link (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  incident_id uuid not null references incident(id) on delete cascade,
  resource_type text not null check (resource_type in (
    'work', 'project', 'project_operation', 'calendar_entry',
    'cohort', 'workshop_session', 'workspace_invitation',
    'audit_event', 'access_grant'
  )),
  resource_id uuid not null,
  added_by uuid not null references app_user(id),
  created_at timestamptz not null default now(),
  unique (incident_id, resource_type, resource_id)
);

create table incident_timeline (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  incident_id uuid not null references incident(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  kind text not null check (kind in ('reported', 'triage', 'update', 'containment', 'resolution', 'note')),
  summary text not null check (char_length(summary) between 1 and 10_000),
  actor_id uuid not null references app_user(id),
  created_at timestamptz not null default now()
);

create table incident_evidence (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace(id),
  incident_id uuid not null references incident(id) on delete cascade,
  evidence_type text not null check (evidence_type in ('log', 'trace', 'audit', 'screenshot', 'external_reference')),
  label text not null check (char_length(label) between 1 and 200),
  reference text not null check (char_length(reference) between 1 and 2_000),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  added_by uuid not null references app_user(id),
  created_at timestamptz not null default now()
);

create index incident_workspace_status_idx on incident(workspace_id, status, updated_at desc);
create index incident_owner_idx on incident(owner_id, updated_at desc);
create index incident_resource_link_resource_idx on incident_resource_link(workspace_id, resource_type, resource_id);
create index incident_timeline_incident_idx on incident_timeline(incident_id, occurred_at desc);
create index incident_evidence_incident_idx on incident_evidence(incident_id, created_at desc);

create or replace function eb_security.incident_resource_context_valid(
  p_workspace_id uuid,
  p_resource_type text,
  p_resource_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  actor_id uuid := eb_security.request_user_id();
  is_admin boolean := eb_security.has_workspace_role(
    p_workspace_id,
    actor_id,
    array['admin'::workspace_role]
  );
begin
  if p_workspace_id is null or p_resource_id is null or actor_id is null then
    return false;
  end if;
  if not eb_security.is_workspace_member(p_workspace_id, actor_id) then
    return false;
  end if;

  if is_admin then
    return case p_resource_type
      when 'work' then exists (select 1 from public.work w where w.id = p_resource_id and w.workspace_id = p_workspace_id)
      when 'project' then exists (select 1 from public.project p where p.id = p_resource_id and p.workspace_id = p_workspace_id)
      when 'project_operation' then exists (
        select 1 from public.project_operation po
        join public.project_service ps on ps.id = po.project_service_id
        join public.project p on p.id = ps.project_id
        where po.id = p_resource_id and p.workspace_id = p_workspace_id
      )
      when 'calendar_entry' then exists (select 1 from public.calendar_entry ce where ce.id = p_resource_id and ce.workspace_id = p_workspace_id)
      when 'cohort' then exists (select 1 from public.cohort c where c.id = p_resource_id and c.workspace_id = p_workspace_id)
      when 'workshop_session' then exists (
        select 1 from public.workshop_session ws
        join public.cohort c on c.id = ws.cohort_id
        where ws.id = p_resource_id and c.workspace_id = p_workspace_id
      )
      when 'workspace_invitation' then exists (select 1 from public.workspace_invitation wi where wi.id = p_resource_id and wi.workspace_id = p_workspace_id)
      when 'audit_event' then exists (select 1 from public.audit_event ae where ae.id = p_resource_id and ae.workspace_id = p_workspace_id)
      when 'access_grant' then exists (select 1 from public.access_grant ag where ag.id = p_resource_id and ag.workspace_id = p_workspace_id)
      else false
    end;
  end if;

  return case p_resource_type
    when 'work' then exists (
      select 1 from public.work w
      where w.id = p_resource_id and w.workspace_id = p_workspace_id and w.created_by = actor_id
    )
    when 'project' then exists (
      select 1 from public.project p
      where p.id = p_resource_id and p.workspace_id = p_workspace_id
        and (p.created_by = actor_id or p.primary_editor_id = actor_id)
    )
    when 'project_operation' then exists (
      select 1
      from public.project_operation po
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
      where po.id = p_resource_id and p.workspace_id = p_workspace_id
        and (po.assignee_id = actor_id or p.created_by = actor_id or p.primary_editor_id = actor_id)
    )
    when 'calendar_entry' then exists (
      select 1 from public.calendar_entry ce
      where ce.id = p_resource_id and ce.workspace_id = p_workspace_id and ce.owner_id = actor_id
    )
    when 'cohort' then exists (
      select 1 from public.cohort c
      where c.id = p_resource_id and c.workspace_id = p_workspace_id and c.owner_id = actor_id
    )
    when 'workshop_session' then exists (
      select 1
      from public.workshop_session ws
      join public.cohort c on c.id = ws.cohort_id
      where ws.id = p_resource_id and c.workspace_id = p_workspace_id and c.owner_id = actor_id
    )
    when 'workspace_invitation' then exists (
      select 1 from public.workspace_invitation wi
      where wi.id = p_resource_id and wi.workspace_id = p_workspace_id and wi.invited_by = actor_id
    )
    when 'audit_event' then exists (
      select 1 from public.audit_event ae
      where ae.id = p_resource_id and ae.workspace_id = p_workspace_id and ae.actor_id = actor_id
    )
    when 'access_grant' then exists (
      select 1 from public.access_grant ag
      where ag.id = p_resource_id and ag.workspace_id = p_workspace_id
        and (ag.granted_by = actor_id or ag.subject_user_id = actor_id)
    )
    else false
  end;
end
$function$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['incident', 'incident_resource_link', 'incident_timeline', 'incident_evidence'] loop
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

alter function eb_security.incident_resource_context_valid(uuid, text, uuid) owner to eb_owner;
revoke all on function eb_security.incident_resource_context_valid(uuid, text, uuid) from public;
grant execute on function eb_security.incident_resource_context_valid(uuid, text, uuid) to eb_app, eb_owner;
grant usage on schema eb_security to eb_app;

drop policy if exists incident_app_owner_admin on public.incident;
create policy incident_app_owner_admin on public.incident
  for all to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and (
      owner_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, owner_id)
    and (
      owner_id = eb_security.request_user_id()
      or eb_security.has_workspace_role(
        workspace_id,
        eb_security.request_user_id(),
        array['admin'::workspace_role]
      )
    )
  );

drop policy if exists incident_resource_link_app_visible on public.incident_resource_link;
create policy incident_resource_link_app_visible on public.incident_resource_link
  for all to eb_app
  using (exists (
    select 1 from public.incident i
    where i.id = incident_resource_link.incident_id
      and i.workspace_id = eb_security.request_workspace_id()
      and (
        i.owner_id = eb_security.request_user_id()
        or eb_security.has_workspace_role(i.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
      )
  ))
  with check (
    incident_resource_link.workspace_id = eb_security.request_workspace_id()
    and incident_resource_link.added_by = eb_security.request_user_id()
    and exists (
      select 1 from public.incident i
      where i.id = incident_resource_link.incident_id
        and i.workspace_id = incident_resource_link.workspace_id
        and (
          i.owner_id = eb_security.request_user_id()
          or eb_security.has_workspace_role(i.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
        )
    )
    and eb_security.incident_resource_context_valid(
      incident_resource_link.workspace_id,
      incident_resource_link.resource_type,
      incident_resource_link.resource_id
    )
  );

drop policy if exists incident_timeline_app_visible on public.incident_timeline;
create policy incident_timeline_app_visible on public.incident_timeline
  for all to eb_app
  using (exists (
    select 1 from public.incident i
    where i.id = incident_timeline.incident_id
      and i.workspace_id = eb_security.request_workspace_id()
      and (
        i.owner_id = eb_security.request_user_id()
        or eb_security.has_workspace_role(i.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
      )
  ))
  with check (
    incident_timeline.workspace_id = eb_security.request_workspace_id()
    and incident_timeline.actor_id = eb_security.request_user_id()
    and exists (
      select 1 from public.incident i
      where i.id = incident_timeline.incident_id
        and i.workspace_id = incident_timeline.workspace_id
        and (
          i.owner_id = eb_security.request_user_id()
          or eb_security.has_workspace_role(i.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
        )
    )
  );

drop policy if exists incident_evidence_app_visible on public.incident_evidence;
create policy incident_evidence_app_visible on public.incident_evidence
  for all to eb_app
  using (exists (
    select 1 from public.incident i
    where i.id = incident_evidence.incident_id
      and i.workspace_id = eb_security.request_workspace_id()
      and (
        i.owner_id = eb_security.request_user_id()
        or eb_security.has_workspace_role(i.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
      )
  ))
  with check (
    incident_evidence.workspace_id = eb_security.request_workspace_id()
    and incident_evidence.added_by = eb_security.request_user_id()
    and exists (
      select 1 from public.incident i
      where i.id = incident_evidence.incident_id
        and i.workspace_id = incident_evidence.workspace_id
        and (
          i.owner_id = eb_security.request_user_id()
          or eb_security.has_workspace_role(i.workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
        )
    )
  );

grant select, insert, update, delete on public.incident to eb_app;
grant select, insert, update, delete on public.incident_resource_link to eb_app;
grant select, insert, update, delete on public.incident_timeline to eb_app;
grant select, insert, update, delete on public.incident_evidence to eb_app;
