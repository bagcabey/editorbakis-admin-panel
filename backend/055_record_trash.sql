-- Editör Bakış — yönetici silme ve geri alma.
-- Yönetici her kaydı silebilir. Silinen kayıt, ona bağlı kayıtlarla birlikte
-- record_trash içine olduğu gibi yazılır ve tek adımda geri alınabilir.
-- Bağlar elle yazılmış bir listeden değil, veritabanındaki yabancı anahtarlardan
-- okunur; sonradan eklenen tablolar kendiliğinden kapsama girer.

create table if not exists public.record_trash (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  kind text not null,
  record_id uuid not null,
  title text not null,
  -- delete: satırlar silindi. hide: geçmişte kullanıldığı için kapatılıp listeden kaldırıldı.
  mode text not null check (mode in ('delete', 'hide')),
  counts jsonb not null default '{}'::jsonb,
  deleted_rows jsonb,
  patched_rows jsonb,
  deleted_by uuid references public.app_user(id),
  deleted_at timestamptz not null default now(),
  restored_by uuid references public.app_user(id),
  restored_at timestamptz,
  purged_by uuid references public.app_user(id),
  purged_at timestamptz,
  check (restored_at is null or purged_at is null)
);
create index if not exists record_trash_recent_idx on public.record_trash (workspace_id, deleted_at desc);
create unique index if not exists record_trash_hidden_once_idx
  on public.record_trash (workspace_id, kind, record_id) where mode = 'hide' and restored_at is null;

alter table public.record_trash owner to eb_owner;
alter table public.record_trash enable row level security;
alter table public.record_trash force row level security;
revoke all on public.record_trash from public, eb_app, eb_audit_writer, eb_retention;
drop policy if exists record_trash_trusted_owner on public.record_trash;
create policy record_trash_trusted_owner on public.record_trash to eb_owner using (true) with check (true);

-- Bu iki tabloda sahip politikası yoktu; bağlı satırları görülemiyordu.
drop policy if exists calendar_series_update_operation_trusted_owner on public.calendar_series_update_operation;
create policy calendar_series_update_operation_trusted_owner on public.calendar_series_update_operation
  to eb_owner using (true) with check (true);
drop policy if exists collaboration_announcement_read_trusted_owner on public.collaboration_announcement_read;
create policy collaboration_announcement_read_trusted_owner on public.collaboration_announcement_read
  to eb_owner using (true) with check (true);

create or replace function eb_security.record_require_admin()
returns void
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
begin
  if eb_security.request_user_id() is null or eb_security.request_workspace_id() is null
     or not eb_security.has_workspace_role(
       eb_security.request_workspace_id(), eb_security.request_user_id(), array['admin']::public.workspace_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end
$function$;

-- Panelde görünen kaydı veritabanındaki kök satıra çevirir ve çalışma alanını doğrular.
create or replace function eb_security.record_root(
  p_kind text, p_id uuid, out root_table text, out root_id uuid, out title text)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  ws uuid := eb_security.request_workspace_id();
begin
  case p_kind
    when 'service' then
      select 'service_catalog_item', s.id, s.canonical_name into root_table, root_id, title
        from public.service_catalog_item s where s.id = p_id;
    when 'author' then
      select 'author', a.id, a.display_name into root_table, root_id, title
        from public.author a where a.id = p_id and a.workspace_id = ws;
    when 'announcement' then
      select 'collaboration_announcement', a.id, a.title into root_table, root_id, title
        from public.collaboration_announcement a where a.id = p_id and a.workspace_id = ws;
    when 'article' then
      select 'help_article', a.id, a.title into root_table, root_id, title
        from public.help_article a where a.id = p_id and a.workspace_id = ws;
    when 'help' then
      select 'help_request', h.id, h.title into root_table, root_id, title
        from public.help_request h where h.id = p_id and h.workspace_id = ws;
    when 'leave' then
      select 'editor_leave_request', l.id,
             u.display_name || ' izni, ' || to_char(l.starts_on, 'DD.MM.YYYY') into root_table, root_id, title
        from public.editor_leave_request l join public.app_user u on u.id = l.owner_id
       where l.id = p_id and l.workspace_id = ws;
    when 'invitation' then
      select 'workspace_invitation', i.id, i.email::text into root_table, root_id, title
        from public.workspace_invitation i where i.id = p_id and i.workspace_id = ws;
    when 'member' then
      select 'workspace_membership', m.id, u.display_name into root_table, root_id, title
        from public.workspace_membership m join public.app_user u on u.id = m.user_id
       where m.user_id = p_id and m.workspace_id = ws;
    when 'node' then
      select 'finance_node', n.id, n.name into root_table, root_id, title
        from public.finance_node n where n.id = p_id and n.workspace_id = ws;
    when 'deal' then
      select 'finance_deal', d.id, d.client_name into root_table, root_id, title
        from public.finance_deal d where d.id = p_id and d.workspace_id = ws;
    when 'movement' then
      -- Ters kayıt tek başına silinmez: asıl hareketle birlikte bir bütündür.
      select 'finance_movement', o.id,
             coalesce(nullif(btrim(o.note), ''), 'Para hareketi') || ', ' || to_char(o.occurred_on, 'DD.MM.YYYY')
        into root_table, root_id, title
        from public.finance_movement m join public.finance_movement o on o.id = coalesce(m.reverses_id, m.id)
       where m.id = p_id and m.workspace_id = ws;
    when 'payable' then
      select 'finance_payable', p.id, p.description into root_table, root_id, title
        from public.finance_payable p where p.id = p_id and p.workspace_id = ws;
    when 'workshop' then
      select 'cohort', c.id, c.title into root_table, root_id, title
        from public.cohort c where c.id = p_id and c.workspace_id = ws;
    when 'session' then
      select 'workshop_session', s.id, c.title || ', oturum ' || to_char(s.starts_at at time zone s.timezone, 'DD.MM.YYYY')
        into root_table, root_id, title
        from public.workshop_session s join public.cohort c on c.id = s.cohort_id
       where s.id = p_id and c.workspace_id = ws;
    when 'plan' then
      select 'weekly_plan', w.id, c.title || ', ' || w.week_number || '. hafta' into root_table, root_id, title
        from public.weekly_plan w join public.cohort c on c.id = w.cohort_id
       where w.id = p_id and c.workspace_id = ws;
    when 'homework' then
      select 'homework_assignment', h.id, h.title into root_table, root_id, title
        from public.homework_assignment h
        join public.weekly_plan w on w.id = h.weekly_plan_id
        join public.cohort c on c.id = w.cohort_id
       where h.id = p_id and c.workspace_id = ws;
    when 'student' then
      -- Katılımcı adı şifreli tutulur; çöp kutusuna açık yazılmaz.
      select 'student_record', s.id, c.title || ' katılımcısı' into root_table, root_id, title
        from public.student_record s join public.cohort c on c.id = s.cohort_id
       where s.id = p_id and c.workspace_id = ws;
    when 'calendar' then
      select 'calendar_entry', e.id, e.title into root_table, root_id, title
        from public.calendar_entry e where e.id = p_id and e.workspace_id = ws;
    when 'work' then
      select 'work', w.id, w.title into root_table, root_id, title
        from public.work w where w.id = p_id and w.workspace_id = ws;
    when 'file' then
      select 'file_version', f.id, f.original_name into root_table, root_id, title
        from public.file_version f where f.id = p_id and f.workspace_id = ws;
    when 'message' then
      select 'work_message', m.id, w.title || ' notu' into root_table, root_id, title
        from public.work_message m join public.work w on w.id = m.work_id
       where m.id = p_id and w.workspace_id = ws;
    when 'task' then
      -- Görev verilirken her görev için bir işlem satırı açılır; tek görevi buysa birlikte silinir.
      select case when siblings.n = 1 then 'project_operation' else 'editor_task' end,
             case when siblings.n = 1 then o.id else t.id end,
             coalesce(nullif(btrim(t.title), ''), 'Görev') || coalesce(', ' || w.title, '')
        into root_table, root_id, title
        from public.editor_task t
        join public.project_operation o on o.id = t.project_operation_id
        join public.project_service ps on ps.id = o.project_service_id
        join public.project p on p.id = ps.project_id
        left join public.work w on w.id = p.work_id
        cross join lateral (select count(*) as n from public.editor_task x where x.project_operation_id = o.id) siblings
       where t.id = p_id and p.workspace_id = ws;
    else
      raise exception 'RECORD_KIND_INVALID';
  end case;
  if root_id is null then raise exception 'RECORD_NOT_FOUND'; end if;
end
$function$;

-- Kökten başlayıp birlikte silinecek satırları ve yalnız bağı çözülecek satırları çıkarır.
create or replace function eb_security.record_plan(
  p_table text, p_id uuid, out deleted jsonb, out patched jsonb)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  tables text[] := array[]::text[];
  bodies jsonb[] := array[]::jsonb[];
  seen jsonb := '{}'::jsonb;
  patches jsonb := '{}'::jsonb;
  position integer := 1;
  fk record;
  child jsonb;
  child_key text;
  drop_child boolean;
  root jsonb;
  poly text;
begin
  execute format('select to_jsonb(x) from public.%I x where x.id = $1', p_table) into root using p_id;
  if root is null then raise exception 'RECORD_NOT_FOUND'; end if;
  tables := array[p_table];
  bodies := array[root];
  seen := jsonb_build_object(p_table || eb_security.record_key(p_table, root)::text, true);

  while position <= cardinality(tables) loop
    for fk in
      select k.conrelid::regclass::text as child_table,
             k.confdeltype = 'c' as cascades,
             string_agg(format('x.%I = ($1->>%L)::%s', ca.attname, pa.attname, format_type(ca.atttypid, ca.atttypmod)), ' and ') as match,
             array_agg(ca.attname::text) filter (where not ca.attnotnull) as nullable_columns
        from pg_constraint k
        cross join lateral unnest(k.conkey, k.confkey) as pair(child_attnum, parent_attnum)
        join pg_attribute ca on ca.attrelid = k.conrelid and ca.attnum = pair.child_attnum
        join pg_attribute pa on pa.attrelid = k.confrelid and pa.attnum = pair.parent_attnum
       where k.contype = 'f' and k.confrelid = format('public.%I', tables[position])::regclass
       group by k.oid, k.conrelid, k.confdeltype
       order by 1, k.oid
    loop
      for child in execute format('select to_jsonb(x) from %s x where %s', fk.child_table, fk.match) using bodies[position] loop
        child_key := fk.child_table || eb_security.record_key(fk.child_table, child)::text;
        drop_child := case
          when fk.cascades or fk.nullable_columns is null then true
          when fk.child_table in ('calendar_entry', 'workshop_session', 'finance_deal') then true
          -- Ödenmiş hak ediş para geçmişidir, kaydı kalır.
          when fk.child_table = 'finance_payable' then child->>'status' <> 'paid'
          else false
        end;
        if drop_child then
          if not seen ? child_key then
            seen := seen || jsonb_build_object(child_key, true);
            tables := tables || fk.child_table;
            bodies := array_append(bodies, child);
          end if;
        else
          patches := patches || jsonb_build_object(child_key, jsonb_build_object(
            't', fk.child_table,
            'k', eb_security.record_key(fk.child_table, child),
            'old', coalesce(patches->child_key->'old', '{}'::jsonb)
                   || (select jsonb_object_agg(c, child->c) from unnest(fk.nullable_columns) c),
            'new', coalesce(patches->child_key->'new', '{}'::jsonb)
                   || (select jsonb_object_agg(c, 'null'::jsonb) from unnest(fk.nullable_columns) c)));
        end if;
      end loop;
    end loop;

    -- Yabancı anahtarı olmayan bağlar: bildirimler ve erişim izinleri.
    if bodies[position] ? 'id' then
      foreach poly in array array['notification', 'access_grant'] loop
        for child in execute format('select to_jsonb(x) from public.%I x where x.resource_id::text = $1', poly)
          using bodies[position]->>'id' loop
          child_key := poly || eb_security.record_key(poly, child)::text;
          if not seen ? child_key then
            seen := seen || jsonb_build_object(child_key, true);
            tables := tables || poly;
            bodies := array_append(bodies, child);
          end if;
        end loop;
      end loop;
    end if;
    position := position + 1;
  end loop;

  select coalesce(jsonb_object_agg(g.t, g.rows), '{}'::jsonb) into deleted
    from (select u.t, jsonb_agg(u.b order by u.n) as rows
            from unnest(tables, bodies) with ordinality as u(t, b, n) group by u.t) g;
  select coalesce(jsonb_agg(p.value), '[]'::jsonb) into patched
    from jsonb_each(patches) p where not seen ? p.key;
end
$function$;

create or replace function eb_security.record_key(p_table text, p_row jsonb)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select jsonb_object_agg(a.attname, p_row->a.attname)
    from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey::smallint[])
   where i.indrelid = format('public.%I', p_table)::regclass and i.indisprimary
$function$;

-- Hizmet geçmişte kullanıldıysa ya da kayıt bir ekip üyesiyse satır silinmez:
-- eski işlerdeki adı kaybolmasın diye kapatılır ve listelerden kaldırılır.
create or replace function eb_security.record_mode(p_kind text, p_deleted jsonb, p_patched jsonb)
returns text
language sql
immutable
set search_path = pg_catalog, public
as $function$
  select case
    when p_kind = 'member' then 'hide'
    when p_kind = 'service' and (jsonb_array_length(p_patched) > 0 or exists (
      select 1 from jsonb_object_keys(p_deleted) t
       where t not in ('service_catalog_item', 'service_catalog_item_alias', 'service_catalog_item_specialization',
                       'notification', 'access_grant'))) then 'hide'
    else 'delete'
  end
$function$;

create or replace function eb_security.record_counts(p_deleted jsonb)
returns jsonb
language sql
immutable
set search_path = pg_catalog, public
as $function$
  select coalesce(jsonb_object_agg(d.key, jsonb_array_length(d.value)), '{}'::jsonb) from jsonb_each(p_deleted) d
$function$;

create or replace function eb_security.record_guard(p_kind text, p_table text, p_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
begin
  if p_kind = 'node' and exists (select 1 from public.finance_node n where n.id = p_id and n.parent_id is null) then
    raise exception 'FINANCE_ROOT_IMMUTABLE';
  end if;
  if p_kind = 'member' and exists (
    select 1 from public.workspace_membership m where m.id = p_id
       and (m.role = 'admin' or m.user_id = eb_security.request_user_id())) then
    raise exception 'ADMIN_ROLE_LOCKED';
  end if;
end
$function$;

create or replace function eb_security.record_preview(p_kind text, p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  root record;
  plan record;
  mode text;
begin
  perform eb_security.record_require_admin();
  select * into root from eb_security.record_root(p_kind, p_id);
  perform eb_security.record_guard(p_kind, root.root_table, root.root_id);
  select * into plan from eb_security.record_plan(root.root_table, root.root_id);
  mode := eb_security.record_mode(p_kind, plan.deleted, plan.patched);
  return jsonb_build_object(
    'title', root.title, 'mode', mode, 'rootTable', root.root_table,
    'counts', case when mode = 'hide' then '{}'::jsonb else eb_security.record_counts(plan.deleted) end,
    'kept', case when mode = 'hide' then '{}'::jsonb else (
      select coalesce(jsonb_object_agg(k.t, k.n), '{}'::jsonb)
        from (select p->>'t' as t, count(*) as n from jsonb_array_elements(plan.patched) p group by 1) k) end);
end
$function$;

create or replace function eb_security.record_payables_refresh(p_ids uuid[])
returns void
language sql
security definer
set search_path = pg_catalog, public
as $function$
  update public.finance_payable p
     set status = case
           when p.status = 'cancelled' then p.status
           when s.paid >= p.amount_kurus then 'paid'
           when p.status = 'paid' then coalesce((
             select case t.status when 'completed' then 'earned' when 'cancelled' then 'cancelled' else 'planned' end
               from public.editor_task t where t.id = p.task_id), 'earned')
           else p.status end,
         version = p.version + 1, updated_at = now()
    from (select i.id, coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0) as paid
            from unnest(p_ids) i(id) left join public.finance_movement m on m.payable_id = i.id group by i.id) s
   where p.id = s.id
$function$;

-- Bağı çözülen ya da kapatılan satırları yazar. Geri almada yalnız o günden beri
-- değişmemiş alanlar eski değerine döner; sonradan elle yapılan bağ ezilmez.
create or replace function eb_security.record_patch(p_patches jsonb, p_restore boolean)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  item jsonb;
  assignments text;
  matches text;
begin
  for item in select value from jsonb_array_elements(coalesce(p_patches, '[]'::jsonb)) loop
    select string_agg(
             case when p_restore then format('%1$I = case when x.%1$I is not distinct from n.%1$I then o.%1$I else x.%1$I end', c)
                  else format('%1$I = n.%1$I', c) end, ', ')
      into assignments from jsonb_object_keys(item->'new') c;
    select string_agg(format('to_jsonb(x.%I) = $1->''k''->%L', c, c), ' and ')
      into matches from jsonb_object_keys(item->'k') c;
    execute format(
      'update public.%1$I x set %2$s from jsonb_populate_record(null::public.%1$I, $1->''new'') n, '
      || 'jsonb_populate_record(null::public.%1$I, $1->''old'') o where %3$s', item->>'t', assignments, matches) using item;
  end loop;
end
$function$;

-- Koruma tetikleyicileri tek tek satır düzenlemeyi engeller. Silme ve geri alma
-- bütün bir kaydı taşıdığı için yalnız bu işlem süresince, yalnız ilgili
-- tablolarda durur; hata olursa işlemle birlikte geri döner. Yabancı anahtar
-- denetimleri açık kalır. Üyelik ve davette rol kilidi hiç durdurulmaz.
create or replace function eb_security.record_triggers(p_tables text[], p_enable boolean)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  item text;
begin
  for item in select distinct t from unnest(p_tables) t
               where t not in ('workspace_membership', 'workspace_invitation') order by 1 loop
    execute format('alter table public.%I %s trigger user', item, case when p_enable then 'enable' else 'disable' end);
  end loop;
end
$function$;

create or replace function eb_security.record_delete(p_kind text, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  root record;
  plan record;
  trash public.record_trash%rowtype;
  mode text;
  touched text[];
  payables uuid[];
  statement text;
begin
  perform eb_security.record_require_admin();
  perform pg_advisory_xact_lock(hashtextextended('record_trash', 0));
  select * into root from eb_security.record_root(p_kind, p_id);
  perform eb_security.record_guard(p_kind, root.root_table, root.root_id);
  select * into plan from eb_security.record_plan(root.root_table, root.root_id);
  mode := eb_security.record_mode(p_kind, plan.deleted, plan.patched);

  if mode = 'hide' then
    if exists (select 1 from public.record_trash t where t.workspace_id = eb_security.request_workspace_id()
                  and t.kind = p_kind and t.record_id = p_id and t.mode = 'hide' and t.restored_at is null) then
      raise exception 'RECORD_NOT_FOUND';
    end if;
    plan.patched := (select jsonb_build_array(jsonb_build_object(
        't', root.root_table, 'k', jsonb_build_object('id', root.root_id), 'new', v.new,
        'old', (select jsonb_object_agg(c, plan.deleted->root.root_table->0->c) from jsonb_object_keys(v.new) c)))
      from (select case p_kind
        when 'member' then '{"membership_status":"deactivated","member_status":"deactivated"}'::jsonb
        else '{"active":false,"publicly_selectable":false,"catalog_status":"archived"}'::jsonb end as new) v);
    plan.deleted := '{}'::jsonb;
    perform eb_security.record_patch(plan.patched, false);
    if p_kind = 'member' then
      update public.auth_session s set revoked_at = coalesce(s.revoked_at, now())
       where s.user_id = p_id and s.revoked_at is null
         and not exists (select 1 from public.workspace_membership m where m.user_id = p_id and m.membership_status = 'active');
    end if;
  else
    touched := array(select jsonb_object_keys(plan.deleted))
      || array(select p->>'t' from jsonb_array_elements(plan.patched) p);
    perform eb_security.record_triggers(touched, false);
    perform eb_security.record_patch(plan.patched, false);
    -- Karşılıklı bağlı satırlar aynı deyimde silinir; bağ denetimi deyim bitince yapılır.
    select 'with ' || string_agg(format(
             'd%s as (delete from public.%I x using jsonb_array_elements($1->%L) r where %s)',
             d.n, d.t, d.t,
             (select string_agg(format('to_jsonb(x.%I) = r->%L', c, c), ' and ')
                from jsonb_object_keys(eb_security.record_key(d.t, plan.deleted->d.t->0)) c)), ', ') || ' select 1'
      into statement
      from (select k as t, row_number() over () as n from jsonb_object_keys(plan.deleted) k) d;
    execute statement using plan.deleted;
    select array_agg(distinct (m->>'payable_id')::uuid) into payables
      from jsonb_array_elements(plan.deleted->'finance_movement') m where m->>'payable_id' is not null;
    if payables is not null then perform eb_security.record_payables_refresh(payables); end if;
    set constraints all immediate;
    perform eb_security.record_triggers(touched, true);
  end if;

  insert into public.record_trash (workspace_id, kind, record_id, title, mode, counts, deleted_rows, patched_rows, deleted_by)
  values (eb_security.request_workspace_id(), p_kind, p_id, left(root.title, 240), mode,
          eb_security.record_counts(plan.deleted), plan.deleted, plan.patched, eb_security.request_user_id())
  returning * into trash;
  return jsonb_build_object('trashId', trash.id, 'title', trash.title, 'mode', trash.mode, 'counts', trash.counts);
end
$function$;

create or replace function eb_security.record_restore(p_trash_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  trash public.record_trash%rowtype;
  touched text[];
  payables uuid[];
  statement text;
begin
  perform eb_security.record_require_admin();
  perform pg_advisory_xact_lock(hashtextextended('record_trash', 0));
  select * into trash from public.record_trash t
   where t.id = p_trash_id and t.workspace_id = eb_security.request_workspace_id() for update;
  if trash.id is null then raise exception 'RECORD_TRASH_NOT_FOUND'; end if;
  if trash.restored_at is not null or trash.purged_at is not null then raise exception 'RECORD_TRASH_CLOSED'; end if;

  begin
    if trash.mode = 'hide' then
      perform eb_security.record_patch(trash.patched_rows, true);
    else
      touched := array(select jsonb_object_keys(trash.deleted_rows))
        || array(select p->>'t' from jsonb_array_elements(trash.patched_rows) p);
      perform eb_security.record_triggers(touched, false);
      -- Yalnız görüntüde bulunan kolonlar yazılır; sonradan eklenenler varsayılanını alır.
      select 'with ' || string_agg(format(
               'i%s as (insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1->%L) r)',
               d.n, d.t, cols.names, cols.values, d.t, d.t), ', ') || ' select 1'
        into statement
        from (select k as t, row_number() over () as n from jsonb_object_keys(trash.deleted_rows) k) d
        cross join lateral (
          select string_agg(format('%I', a.attname), ', ' order by a.attnum) as names,
                 string_agg(format('r.%I', a.attname), ', ' order by a.attnum) as values
            from pg_attribute a
           where a.attrelid = format('public.%I', d.t)::regclass and a.attnum > 0 and not a.attisdropped
             and a.attgenerated = '' and trash.deleted_rows->d.t->0 ? a.attname::text) cols;
      execute statement using trash.deleted_rows;
      perform eb_security.record_patch(trash.patched_rows, true);
      select array_agg(distinct x.id) into payables from (
        select (m->>'payable_id')::uuid as id from jsonb_array_elements(trash.deleted_rows->'finance_movement') m
        union select (p->>'id')::uuid from jsonb_array_elements(trash.deleted_rows->'finance_payable') p) x
       where x.id is not null;
      if payables is not null then perform eb_security.record_payables_refresh(payables); end if;
      set constraints all immediate;
      perform eb_security.record_triggers(touched, true);
    end if;
  exception
    when foreign_key_violation then raise exception 'RECORD_RESTORE_PARENT_MISSING';
    when unique_violation or exclusion_violation then raise exception 'RECORD_RESTORE_CONFLICT';
  end;

  update public.record_trash set restored_at = now(), restored_by = eb_security.request_user_id(),
         deleted_rows = null, patched_rows = null where id = trash.id;
  return jsonb_build_object('kind', trash.kind, 'recordId', trash.record_id, 'title', trash.title);
end
$function$;

-- Kalıcı silme: saklanan içerik yok edilir, yalnız silindiği bilgisi kalır.
create or replace function eb_security.record_purge(p_trash_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  trash public.record_trash%rowtype;
begin
  perform eb_security.record_require_admin();
  update public.record_trash t
     set purged_at = now(), purged_by = eb_security.request_user_id(), deleted_rows = null, patched_rows = null
   where t.id = p_trash_id and t.workspace_id = eb_security.request_workspace_id()
     and t.restored_at is null and t.purged_at is null
  returning * into trash;
  if trash.id is null then raise exception 'RECORD_TRASH_NOT_FOUND'; end if;
  return jsonb_build_object('kind', trash.kind, 'recordId', trash.record_id, 'title', trash.title);
end
$function$;

create or replace view eb_security.record_trash_list as
select t.id::text as id, t.kind, t.record_id::text as "recordId", t.title, t.mode, t.counts,
       t.deleted_at as "deletedAt", u.display_name as "deletedBy"
  from public.record_trash t left join public.app_user u on u.id = t.deleted_by
 where t.workspace_id = eb_security.request_workspace_id()
   and t.restored_at is null and t.purged_at is null
   and eb_security.has_workspace_role(t.workspace_id, eb_security.request_user_id(), array['admin']::public.workspace_role[]);

-- Kapatılıp listeden kaldırılan üye ve hizmetler; listeler bunu dışarıda bırakır.
create or replace view eb_security.hidden_record as
select t.kind, t.record_id
  from public.record_trash t
 where t.workspace_id = eb_security.request_workspace_id() and t.mode = 'hide' and t.restored_at is null
   and eb_security.is_workspace_member(t.workspace_id, eb_security.request_user_id());

alter view eb_security.record_trash_list owner to eb_owner;
alter view eb_security.hidden_record owner to eb_owner;
revoke all on eb_security.record_trash_list, eb_security.hidden_record from public, eb_audit_writer, eb_retention;
grant select on eb_security.record_trash_list, eb_security.hidden_record to eb_app;

do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'eb_security' and p.proname in (
              'record_require_admin', 'record_root', 'record_plan', 'record_key', 'record_mode', 'record_counts', 'record_guard',
              'record_preview', 'record_payables_refresh', 'record_patch', 'record_triggers', 'record_delete',
              'record_restore', 'record_purge') loop
    execute format('alter function %s owner to eb_owner', f);
    execute format('revoke all on function %s from public, eb_app, eb_audit_writer, eb_retention', f);
  end loop;
end
$$;
grant execute on function eb_security.record_preview(text, uuid) to eb_app;
grant execute on function eb_security.record_delete(text, uuid) to eb_app;
grant execute on function eb_security.record_restore(uuid) to eb_app;
grant execute on function eb_security.record_purge(uuid) to eb_app;
