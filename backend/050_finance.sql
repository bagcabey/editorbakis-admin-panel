-- Editör Bakış — Muhasebe kaydı (gerçek ödeme yapmaz).
-- Bu migration yalnızca kayıt, bütünlük ve RLS sınırlarını kurar.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'finance_node_kind') then
    create type public.finance_node_kind as enum ('source', 'cash', 'pool', 'sink');
  end if;
  if not exists (select 1 from pg_type where typname = 'finance_movement_kind') then
    create type public.finance_movement_kind as enum ('income', 'transfer', 'expense', 'refund');
  end if;
end
$$;

create table if not exists public.finance_node (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  parent_id uuid references public.finance_node(id) on delete cascade,
  kind public.finance_node_kind not null,
  code text not null,
  name text not null,
  note text not null default '',
  share_bp smallint,
  monthly_plan_kurus bigint,
  sort_order integer not null default 0,
  active boolean not null default true,
  version integer not null default 1 check (version > 0),
  created_by uuid not null references public.app_user(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, code),
  check (code ~ '^[a-z][a-z0-9_.-]{1,127}$'),
  check (char_length(btrim(name)) between 1 and 240),
  check (char_length(note) <= 4000),
  check (share_bp is null or share_bp between 0 and 10000),
  check (monthly_plan_kurus is null or monthly_plan_kurus >= 0),
  check (sort_order >= 0)
);
alter table public.finance_node alter column created_by drop not null;

create unique index if not exists finance_node_one_root_per_kind_idx
  on public.finance_node (workspace_id, kind)
  where parent_id is null;
create index if not exists finance_node_parent_idx
  on public.finance_node (workspace_id, parent_id, sort_order, name);

create table if not exists public.finance_deal (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  work_id uuid references public.work(id),
  workshop_id uuid references public.cohort(id),
  client_name text not null,
  service_code text,
  description text not null default '',
  total_kurus bigint not null check (total_kurus > 0),
  agreed_on date not null,
  status text not null default 'active' check (status in ('active', 'closed', 'cancelled')),
  version integer not null default 1 check (version > 0),
  created_by uuid not null references public.app_user(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(btrim(client_name)) between 1 and 240),
  check (service_code is null or service_code ~ '^[a-z0-9]+(?:[._-][a-z0-9]+)*$'),
  check (char_length(description) <= 4000)
);
create index if not exists finance_deal_workspace_idx
  on public.finance_deal (workspace_id, agreed_on desc, created_at desc);
create index if not exists finance_deal_work_idx
  on public.finance_deal (workspace_id, work_id);

create table if not exists public.finance_installment (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  deal_id uuid not null references public.finance_deal(id) on delete cascade,
  due_on date not null,
  amount_kurus bigint not null check (amount_kurus > 0),
  sort_order integer not null default 0 check (sort_order >= 0),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (deal_id, sort_order),
  unique (workspace_id, id)
);
create index if not exists finance_installment_due_idx
  on public.finance_installment (workspace_id, due_on, deal_id);

create table if not exists public.finance_payable (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  editor_id uuid not null references public.app_user(id),
  work_id uuid references public.work(id),
  task_id uuid unique references public.editor_task(id),
  description text not null,
  amount_kurus bigint not null check (amount_kurus > 0),
  due_on date,
  status text not null default 'planned' check (status in ('planned', 'earned', 'paid', 'cancelled')),
  version integer not null default 1 check (version > 0),
  created_by uuid not null references public.app_user(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(btrim(description)) between 1 and 4000)
);
create index if not exists finance_payable_editor_idx
  on public.finance_payable (workspace_id, editor_id, due_on, created_at desc);
create index if not exists finance_payable_work_idx
  on public.finance_payable (workspace_id, work_id);

create table if not exists public.finance_movement (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  kind public.finance_movement_kind not null,
  from_node uuid not null references public.finance_node(id),
  to_node uuid not null references public.finance_node(id),
  amount_kurus bigint not null check (amount_kurus > 0),
  occurred_on date not null,
  work_id uuid references public.work(id),
  workshop_id uuid references public.cohort(id),
  editor_id uuid references public.app_user(id),
  deal_id uuid references public.finance_deal(id),
  installment_id uuid references public.finance_installment(id),
  payable_id uuid references public.finance_payable(id),
  note text not null default '',
  reverses_id uuid unique references public.finance_movement(id) on delete cascade,
  idempotency_key text not null,
  created_by uuid not null references public.app_user(id),
  created_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key),
  check (from_node <> to_node),
  check (char_length(idempotency_key) between 8 and 240),
  check (char_length(note) <= 4000)
);
create index if not exists finance_movement_workspace_date_idx
  on public.finance_movement (workspace_id, occurred_on desc, created_at desc, id desc);
create index if not exists finance_movement_node_idx
  on public.finance_movement (workspace_id, from_node, to_node, occurred_on);
create index if not exists finance_movement_work_idx
  on public.finance_movement (workspace_id, work_id, occurred_on);
create index if not exists finance_movement_editor_idx
  on public.finance_movement (workspace_id, editor_id, kind, occurred_on);
create index if not exists finance_movement_deal_idx
  on public.finance_movement (workspace_id, deal_id, installment_id);
create index if not exists finance_movement_payable_idx
  on public.finance_movement (workspace_id, payable_id);

-- 049'daki görev ücreti alanı bu migration ile de eksik çalışma kopyalarında
-- güvenle bulunur. Ücret girilmezse null kalır; eski görevlerin anlamı değişmez.
alter table public.editor_task
  add column if not exists fee_kurus bigint;
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'editor_task_fee_kurus_check'
       and conrelid = 'public.editor_task'::regclass
  ) then
    alter table public.editor_task
      add constraint editor_task_fee_kurus_check check (fee_kurus is null or fee_kurus > 0);
  end if;
end
$$;

create or replace function public.finance_node_validate()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  parent_kind public.finance_node_kind;
begin
  if tg_op = 'DELETE' then
    return old;
  end if;

  if tg_op = 'UPDATE' and old.workspace_id is distinct from new.workspace_id then
    raise exception 'FINANCE_WORKSPACE_IMMUTABLE';
  end if;

  if new.parent_id is null then
    if new.code not in ('income', 'cash', 'pool', 'sink') then
      raise exception 'FINANCE_ROOT_FORBIDDEN';
    end if;
    if tg_op = 'UPDATE' and old.parent_id is null then
      if old.code is distinct from new.code
         or old.kind is distinct from new.kind
         or old.name is distinct from new.name
         or old.active is distinct from new.active then
        raise exception 'FINANCE_ROOT_IMMUTABLE';
      end if;
    end if;
  else
    select n.kind
      into parent_kind
      from public.finance_node n
     where n.id = new.parent_id
       and n.workspace_id = new.workspace_id;
    if parent_kind is null then
      raise exception 'FINANCE_PARENT_NOT_FOUND';
    end if;
    if parent_kind is distinct from new.kind then
      raise exception 'FINANCE_PARENT_KIND_INVALID';
    end if;
    if new.parent_id = new.id then
      raise exception 'FINANCE_NODE_CYCLE';
    end if;
    if exists (
      with recursive ancestors(id) as (
        select new.parent_id
        union all
        select n.parent_id
          from public.finance_node n
          join ancestors a on a.id = n.id
         where n.workspace_id = new.workspace_id
           and n.parent_id is not null
      )
      select 1 from ancestors where id = new.id
    ) then
      raise exception 'FINANCE_NODE_CYCLE';
    end if;
  end if;
  return new;
end
$function$;

alter function public.finance_node_validate() owner to eb_owner;
revoke all on function public.finance_node_validate() from public, eb_app, eb_audit_writer, eb_retention;
drop trigger if exists finance_node_validate on public.finance_node;
create trigger finance_node_validate
before insert or update or delete on public.finance_node
for each row execute function public.finance_node_validate();

create or replace function public.finance_seed_workspace_nodes(p_workspace_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  creator uuid;
  income_id uuid;
  cash_id uuid;
  pool_id uuid;
  sink_id uuid;
begin
  select wm.user_id into creator
    from public.workspace_membership wm
   where wm.workspace_id = p_workspace_id
     and wm.role = 'admin'::public.workspace_role
   order by wm.created_at, wm.id
   limit 1;
  if creator is null then
    select au.id into creator from public.app_user au order by au.created_at, au.id limit 1;
  end if;
  insert into public.finance_node (workspace_id, kind, code, name, note, sort_order, created_by)
  values (p_workspace_id, 'source', 'income', 'Gelirler', '', 10, creator)
  on conflict (workspace_id, code) do nothing
  returning id into income_id;
  if income_id is null then select id into income_id from public.finance_node where workspace_id = p_workspace_id and code = 'income'; end if;

  insert into public.finance_node (workspace_id, kind, code, name, note, sort_order, created_by)
  values (p_workspace_id, 'cash', 'cash', 'Kasa', '', 20, creator)
  on conflict (workspace_id, code) do nothing
  returning id into cash_id;
  if cash_id is null then select id into cash_id from public.finance_node where workspace_id = p_workspace_id and code = 'cash'; end if;

  insert into public.finance_node (workspace_id, kind, code, name, note, sort_order, created_by)
  values (p_workspace_id, 'pool', 'pool', 'Havuzlar', '', 30, creator)
  on conflict (workspace_id, code) do nothing
  returning id into pool_id;
  if pool_id is null then select id into pool_id from public.finance_node where workspace_id = p_workspace_id and code = 'pool'; end if;

  insert into public.finance_node (workspace_id, kind, code, name, note, sort_order, created_by)
  values (p_workspace_id, 'sink', 'sink', 'Giderler', '', 40, creator)
  on conflict (workspace_id, code) do nothing
  returning id into sink_id;
  if sink_id is null then select id into sink_id from public.finance_node where workspace_id = p_workspace_id and code = 'sink'; end if;

  insert into public.finance_node (workspace_id, parent_id, kind, code, name, sort_order, created_by)
  select p_workspace_id, income_id, 'source'::public.finance_node_kind, x.code, x.name, x.sort_order, creator
    from (values
      ('editorial.first_read', 'İlk okuma ve değerlendirme', 10),
      ('editorial.developmental', 'Geliştirici editörlük', 20),
      ('editorial.copy_edit', 'Redaksiyon', 30),
      ('editorial.proofread', 'Son okuma', 40),
      ('editorial.publishing_prep', 'Yayına hazırlık', 50),
      ('editorial.fiction', 'Roman ve öykü', 60),
      ('editorial.academic', 'Akademik kitap ve tez', 70),
      ('editorial.thought', 'İlahiyat felsefe düşünce', 80),
      ('editorial.children', 'Çocuk ve gençlik', 90),
      ('editorial.life_story', 'Anı biyografi nehir söyleşi', 100),
      ('education.author_consulting', 'Yazar danışmanlığı', 110),
      ('education.creative_writing', 'Yaratıcı yazarlık', 120),
      ('education.one_to_one', 'Birebir özel ders', 130),
      ('education.children_workshop', 'Çocuk atölyeleri', 140),
      ('other_income', 'Diğer gelir', 150)
    ) as x(code, name, sort_order)
  on conflict (workspace_id, code) do nothing;

  insert into public.finance_node (workspace_id, parent_id, kind, code, name, sort_order, created_by)
  select p_workspace_id, cash_id, 'cash'::public.finance_node_kind, x.code, x.name, x.sort_order, creator
    from (values ('cash.bank', 'Banka', 10), ('cash.cash', 'Nakit', 20)) as x(code, name, sort_order)
  on conflict (workspace_id, code) do nothing;

  insert into public.finance_node (workspace_id, parent_id, kind, code, name, sort_order, created_by)
  select p_workspace_id, pool_id, 'pool'::public.finance_node_kind, x.code, x.name, x.sort_order, creator
    from (values
      ('pool.editor_payments', 'Editör ödemeleri', 10),
      ('pool.tax_legal', 'Vergi ve yasal', 20),
      ('pool.advertising', 'Reklam', 30),
      ('pool.reserve', 'Yedek akçe', 40),
      ('pool.operating_profit', 'İşletme kârı', 50)
    ) as x(code, name, sort_order)
  on conflict (workspace_id, code) do nothing;

  insert into public.finance_node (workspace_id, parent_id, kind, code, name, sort_order, created_by)
  select p_workspace_id, sink_id, 'sink'::public.finance_node_kind, x.code, x.name, x.sort_order, creator
    from (values
      ('expense.editor_payments', 'Editör ödemeleri', 10),
      ('expense.workshop', 'Atölye giderleri', 20),
      ('expense.advertising.google_ads', 'Reklam: Google Ads', 30),
      ('expense.advertising.instagram', 'Reklam: Instagram', 40),
      ('expense.software_domain', 'Yazılım ve alan adı', 50),
      ('expense.tax_fee', 'Vergi ve harç', 60),
      ('expense.other', 'Diğer gider', 70)
    ) as x(code, name, sort_order)
  on conflict (workspace_id, code) do nothing;
end
$function$;

alter function public.finance_seed_workspace_nodes(uuid) owner to eb_owner;
revoke all on function public.finance_seed_workspace_nodes(uuid) from public, eb_app, eb_audit_writer, eb_retention;

create or replace function public.finance_seed_workspace_trigger()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  perform public.finance_seed_workspace_nodes(new.id);
  return new;
end
$function$;
alter function public.finance_seed_workspace_trigger() owner to eb_owner;
revoke all on function public.finance_seed_workspace_trigger() from public, eb_app, eb_audit_writer, eb_retention;
drop trigger if exists workspace_seed_finance on public.workspace;
create trigger workspace_seed_finance
after insert on public.workspace
for each row execute function public.finance_seed_workspace_trigger();

create or replace function public.finance_deal_installments_total()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  deal_total bigint;
  installment_total bigint;
  checked_deal_id uuid;
begin
  if tg_table_name = 'finance_deal' then
    checked_deal_id := coalesce(new.id, old.id);
  else
    checked_deal_id := coalesce(new.deal_id, old.deal_id);
  end if;
  select d.total_kurus into deal_total
    from public.finance_deal d
   where d.id = checked_deal_id
   for update;
  if deal_total is null then return null; end if;
  select coalesce(sum(i.amount_kurus), 0)::bigint into installment_total
    from public.finance_installment i
   where i.deal_id = checked_deal_id;
  if installment_total <> deal_total then
    raise exception 'FINANCE_INSTALLMENTS_TOTAL_MISMATCH';
  end if;
  return null;
end
$function$;
alter function public.finance_deal_installments_total() owner to eb_owner;
revoke all on function public.finance_deal_installments_total() from public, eb_app, eb_audit_writer, eb_retention;
drop trigger if exists finance_deal_installments_total on public.finance_deal;
create constraint trigger finance_deal_installments_total
after insert or update on public.finance_deal
deferrable initially deferred
for each row execute function public.finance_deal_installments_total();
drop trigger if exists finance_installment_total on public.finance_installment;
create constraint trigger finance_installment_total
after insert or update or delete on public.finance_installment
deferrable initially deferred
for each row execute function public.finance_deal_installments_total();

create or replace function public.finance_movement_validate()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  from_kind public.finance_node_kind;
  to_kind public.finance_node_kind;
  installment_amount bigint;
  installment_deal uuid;
  payable_amount bigint;
  payable_editor uuid;
  payable_status text;
  paid_amount bigint;
  signed_amount bigint;
  linked_workspace uuid;
  original public.finance_movement%rowtype;
begin
  if new.amount_kurus <= 0 then raise exception 'FINANCE_AMOUNT_INVALID'; end if;
  if new.from_node = new.to_node then raise exception 'FINANCE_SAME_NODE'; end if;

  select n.kind into from_kind
    from public.finance_node n
   where n.id = new.from_node
     and n.workspace_id = new.workspace_id
     and (new.reverses_id is not null or (
       n.active and not exists (select 1 from public.finance_node child where child.parent_id = n.id)
     ));
  select n.kind into to_kind
    from public.finance_node n
   where n.id = new.to_node
     and n.workspace_id = new.workspace_id
     and (new.reverses_id is not null or (
       n.active and not exists (select 1 from public.finance_node child where child.parent_id = n.id)
     ));
  if from_kind is null or to_kind is null then raise exception 'FINANCE_LEAF_REQUIRED'; end if;

  if new.reverses_id is null and (
     (new.kind = 'income' and (from_kind <> 'source' or to_kind <> 'cash'))
     or (new.kind = 'transfer' and not (
       (from_kind = 'cash' and to_kind in ('cash', 'pool'))
       or (from_kind = 'pool' and to_kind in ('cash', 'pool'))
     ))
     or (new.kind = 'expense' and (from_kind not in ('cash', 'pool') or to_kind <> 'sink'))
     or (new.kind = 'refund' and (from_kind not in ('cash', 'pool') or to_kind <> 'source'))
  ) then
    raise exception 'FINANCE_MOVEMENT_DIRECTION_INVALID';
  end if;

  if new.work_id is not null then
    select w.workspace_id into linked_workspace from public.work w where w.id = new.work_id;
    if linked_workspace is distinct from new.workspace_id then raise exception 'FINANCE_WORK_NOT_IN_WORKSPACE'; end if;
  end if;
  if new.workshop_id is not null then
    select c.workspace_id into linked_workspace from public.cohort c where c.id = new.workshop_id;
    if linked_workspace is distinct from new.workspace_id then raise exception 'FINANCE_WORKSHOP_NOT_IN_WORKSPACE'; end if;
  end if;
  if new.editor_id is not null and not exists (
    select 1 from public.workspace_membership wm
     where wm.workspace_id = new.workspace_id
       and wm.user_id = new.editor_id
  ) then
    raise exception 'FINANCE_EDITOR_NOT_IN_WORKSPACE';
  end if;
  if new.deal_id is not null and not exists (
    select 1 from public.finance_deal d where d.id = new.deal_id and d.workspace_id = new.workspace_id
  ) then raise exception 'FINANCE_DEAL_NOT_IN_WORKSPACE'; end if;

  if new.installment_id is not null then
    if new.kind <> 'income' then raise exception 'FINANCE_INSTALLMENT_KIND_INVALID'; end if;
    select i.amount_kurus, i.deal_id
      into installment_amount, installment_deal
      from public.finance_installment i
     where i.id = new.installment_id and i.workspace_id = new.workspace_id
     for update;
    if installment_amount is null then raise exception 'FINANCE_INSTALLMENT_NOT_FOUND'; end if;
    if new.deal_id is null then new.deal_id := installment_deal;
    elsif new.deal_id <> installment_deal then raise exception 'FINANCE_INSTALLMENT_DEAL_INVALID'; end if;
  end if;

  if new.payable_id is not null then
    if new.kind <> 'expense' then raise exception 'FINANCE_PAYABLE_KIND_INVALID'; end if;
    select p.amount_kurus, p.editor_id, p.status
      into payable_amount, payable_editor, payable_status
      from public.finance_payable p
     where p.id = new.payable_id and p.workspace_id = new.workspace_id
     for update;
    if payable_amount is null then raise exception 'FINANCE_PAYABLE_NOT_FOUND'; end if;
    if payable_status = 'cancelled' and new.reverses_id is null then raise exception 'FINANCE_PAYABLE_CANCELLED'; end if;
    if new.editor_id is null then new.editor_id := payable_editor;
    elsif new.editor_id <> payable_editor then raise exception 'FINANCE_PAYABLE_EDITOR_INVALID'; end if;
  end if;

  if new.reverses_id is not null then
    select m.* into original
      from public.finance_movement m
     where m.id = new.reverses_id and m.workspace_id = new.workspace_id
     for update;
    if original.id is null then raise exception 'FINANCE_REVERSE_TARGET_NOT_FOUND'; end if;
    if original.reverses_id is not null then raise exception 'FINANCE_REVERSE_OF_REVERSE'; end if;
    if original.kind <> new.kind or original.amount_kurus <> new.amount_kurus
       or original.from_node <> new.to_node or original.to_node <> new.from_node then
      raise exception 'FINANCE_REVERSE_MISMATCH';
    end if;
    if original.work_id is distinct from new.work_id
       or original.workshop_id is distinct from new.workshop_id
       or original.editor_id is distinct from new.editor_id
       or original.deal_id is distinct from new.deal_id
       or original.installment_id is distinct from new.installment_id
       or original.payable_id is distinct from new.payable_id then
      raise exception 'FINANCE_REVERSE_LINK_MISMATCH';
    end if;
  end if;

  signed_amount := case when new.reverses_id is null then new.amount_kurus else -new.amount_kurus end;
  if new.installment_id is not null then
    select coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::bigint
      into paid_amount
      from public.finance_movement m
     where m.workspace_id = new.workspace_id and m.installment_id = new.installment_id;
    if paid_amount + signed_amount > installment_amount then raise exception 'AMOUNT_EXCEEDS_DUE'; end if;
    if paid_amount + signed_amount < 0 then raise exception 'FINANCE_PAID_NEGATIVE'; end if;
  end if;
  if new.payable_id is not null then
    select coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::bigint
      into paid_amount
      from public.finance_movement m
     where m.workspace_id = new.workspace_id and m.payable_id = new.payable_id;
    if paid_amount + signed_amount > payable_amount then raise exception 'AMOUNT_EXCEEDS_DUE'; end if;
    if paid_amount + signed_amount < 0 then raise exception 'FINANCE_PAID_NEGATIVE'; end if;
  end if;
  return new;
end
$function$;
alter function public.finance_movement_validate() owner to eb_owner;
revoke all on function public.finance_movement_validate() from public, eb_app, eb_audit_writer, eb_retention;
drop trigger if exists finance_movement_validate on public.finance_movement;
create trigger finance_movement_validate
before insert on public.finance_movement
for each row execute function public.finance_movement_validate();

create or replace function public.finance_movement_no_mutation()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  raise exception 'FINANCE_MOVEMENT_APPEND_ONLY';
end
$function$;
alter function public.finance_movement_no_mutation() owner to eb_owner;
revoke all on function public.finance_movement_no_mutation() from public, eb_app, eb_audit_writer, eb_retention;
drop trigger if exists finance_movement_append_only on public.finance_movement;
create trigger finance_movement_append_only
before update or delete on public.finance_movement
for each row execute function public.finance_movement_no_mutation();
drop trigger if exists finance_movement_no_truncate on public.finance_movement;
create trigger finance_movement_no_truncate
before truncate on public.finance_movement
for each statement execute function public.finance_movement_no_mutation();

-- Anlaşma ve hak ediş bağları aynı çalışma alanında olmalı; ödemesi başlamış
-- hak edişin editörü değişemez, tutarı ödenenin altına inemez, iptal edilemez.
create or replace function public.finance_deal_validate()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if new.work_id is not null and not exists (
    select 1 from public.work w where w.id = new.work_id and w.workspace_id = new.workspace_id
  ) then raise exception 'FINANCE_WORK_NOT_IN_WORKSPACE'; end if;
  if new.workshop_id is not null and not exists (
    select 1 from public.cohort c where c.id = new.workshop_id and c.workspace_id = new.workspace_id
  ) then raise exception 'FINANCE_WORKSHOP_NOT_IN_WORKSPACE'; end if;
  return new;
end
$function$;
alter function public.finance_deal_validate() owner to eb_owner;
revoke all on function public.finance_deal_validate() from public, eb_app, eb_audit_writer, eb_retention;
drop trigger if exists finance_deal_validate on public.finance_deal;
create trigger finance_deal_validate
before insert or update of work_id, workshop_id, workspace_id on public.finance_deal
for each row execute function public.finance_deal_validate();

create or replace function public.finance_payable_validate()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  paid bigint;
begin
  if new.work_id is not null and not exists (
    select 1 from public.work w where w.id = new.work_id and w.workspace_id = new.workspace_id
  ) then raise exception 'FINANCE_WORK_NOT_IN_WORKSPACE'; end if;
  if not exists (
    select 1 from public.workspace_membership wm
     where wm.workspace_id = new.workspace_id and wm.user_id = new.editor_id
  ) then raise exception 'FINANCE_EDITOR_NOT_IN_WORKSPACE'; end if;
  if tg_op = 'UPDATE' then
    select coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::bigint
      into paid
      from public.finance_movement m
     where m.payable_id = new.id;
    if paid > 0 and (
      new.editor_id <> old.editor_id
      or new.amount_kurus < paid
      or (new.status = 'cancelled' and old.status <> 'cancelled')
    ) then
      raise exception 'FINANCE_PAYABLE_HAS_PAYMENT';
    end if;
    if new.status = 'paid' and paid < new.amount_kurus then new.status := 'earned';
    elsif new.status <> 'cancelled' and paid >= new.amount_kurus then new.status := 'paid';
    end if;
  end if;
  return new;
end
$function$;
alter function public.finance_payable_validate() owner to eb_owner;
revoke all on function public.finance_payable_validate() from public, eb_app, eb_audit_writer, eb_retention;
drop trigger if exists finance_payable_validate on public.finance_payable;
create trigger finance_payable_validate
before insert or update on public.finance_payable
for each row execute function public.finance_payable_validate();

-- Görev ücreti tek kaynaktır: hak ediş ücretle doğar, ücret, editör, tarih ve
-- durum değişikliklerini izler. Yöneticinin elle iptal ettiği kayıt, ücret
-- değişmedikçe ya da iptal edilen görev geri açılmadıkça canlanmaz.
create or replace function public.finance_sync_task_payable()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  task_workspace uuid;
  task_work uuid;
  task_label text;
  current_payable public.finance_payable%rowtype;
  paid bigint;
  wanted boolean;
  next_status text;
begin
  select p.workspace_id, p.work_id, coalesce(nullif(btrim(new.title), ''), w.title)
    into task_workspace, task_work, task_label
    from public.project_operation po
    join public.project_service ps on ps.id = po.project_service_id
    join public.project p on p.id = ps.project_id
    left join public.work w on w.id = p.work_id
   where po.id = new.project_operation_id;
  if task_workspace is null then return new; end if;

  wanted := new.fee_kurus is not null and new.assignee_id is not null and new.status <> 'cancelled';
  next_status := case when new.status = 'completed' then 'earned' else 'planned' end;

  select * into current_payable from public.finance_payable where task_id = new.id for update;
  if current_payable.id is null then
    if wanted then
      insert into public.finance_payable
        (workspace_id, editor_id, work_id, task_id, description, amount_kurus, due_on, status, created_by)
      values
        (task_workspace, new.assignee_id, task_work, new.id, left(task_label, 4000), new.fee_kurus, new.due_on,
         next_status, coalesce(eb_security.request_user_id(), new.assignee_id));
    end if;
    return new;
  end if;

  if current_payable.status = 'cancelled' and tg_op = 'UPDATE'
     and old.fee_kurus is not distinct from new.fee_kurus and old.status <> 'cancelled' then
    return new;
  end if;

  select coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::bigint
    into paid
    from public.finance_movement m
   where m.payable_id = current_payable.id;

  if not wanted then
    -- Ödeme yapıldıysa kayıt silinmez; borç ödenen tutarda kapanır.
    update public.finance_payable
       set amount_kurus = case when paid > 0 then paid else amount_kurus end,
           status = case when paid > 0 then 'paid' else 'cancelled' end,
           version = version + 1,
           updated_at = now()
     where id = current_payable.id;
    return new;
  end if;

  update public.finance_payable
     set editor_id = new.assignee_id,
         amount_kurus = case
           when tg_op = 'UPDATE' and old.fee_kurus is not distinct from new.fee_kurus and old.status <> 'cancelled'
             then amount_kurus
           else new.fee_kurus
         end,
         due_on = case when tg_op = 'UPDATE' and old.due_on is not distinct from new.due_on then due_on else new.due_on end,
         version = version + 1,
         updated_at = now()
   where id = current_payable.id;
  update public.finance_payable
     set status = case when paid >= amount_kurus then 'paid' else next_status end
   where id = current_payable.id;
  return new;
end
$function$;
alter function public.finance_sync_task_payable() owner to eb_owner;
revoke all on function public.finance_sync_task_payable() from public, eb_app, eb_audit_writer, eb_retention;
drop trigger if exists finance_sync_task_payable on public.editor_task;
create trigger finance_sync_task_payable
after insert or update of assignee_id, status, fee_kurus, due_on on public.editor_task
for each row execute function public.finance_sync_task_payable();

create or replace function public.finance_mark_payable_paid()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  paid bigint;
  payable_amount bigint;
begin
  if new.payable_id is null then return new; end if;
  select p.amount_kurus into payable_amount from public.finance_payable p where p.id = new.payable_id;
  select coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::bigint
    into paid
    from public.finance_movement m
   where m.payable_id = new.payable_id;
  update public.finance_payable
     set status = case
       when status = 'cancelled' then status
       when paid >= payable_amount then 'paid'
       when status = 'paid' then coalesce((
         select case t.status when 'completed' then 'earned' when 'cancelled' then 'cancelled' else 'planned' end
           from public.editor_task t where t.id = finance_payable.task_id
       ), 'earned')
       else status
     end,
     version = version + 1,
     updated_at = now()
   where id = new.payable_id;
  return new;
end
$function$;
alter function public.finance_mark_payable_paid() owner to eb_owner;
revoke all on function public.finance_mark_payable_paid() from public, eb_app, eb_audit_writer, eb_retention;
drop trigger if exists finance_mark_payable_paid on public.finance_movement;
create trigger finance_mark_payable_paid
after insert on public.finance_movement
for each row execute function public.finance_mark_payable_paid();

-- Finans tablolarında app rolü yalnız açıkça verilen RLS yollarını kullanır.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'finance_node', 'finance_deal', 'finance_installment', 'finance_payable', 'finance_movement'
  ] loop
    execute format('alter table public.%I owner to eb_owner', table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('revoke all on public.%I from public, eb_app, eb_audit_writer, eb_retention', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_trusted_owner', table_name);
    execute format('create policy %I on public.%I to eb_owner using (true) with check (true)', table_name || '_trusted_owner', table_name);
  end loop;
end
$$;

create policy finance_node_manager_read on public.finance_node
for select to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role, 'lead_editor'::workspace_role])
);
create policy finance_node_admin_insert on public.finance_node
for insert to eb_app with check (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  and created_by = eb_security.request_user_id()
);
create policy finance_node_admin_update on public.finance_node
for update to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
) with check (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
);

create policy finance_deal_manager_read on public.finance_deal
for select to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role, 'lead_editor'::workspace_role])
);
create policy finance_deal_admin_insert on public.finance_deal
for insert to eb_app with check (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  and created_by = eb_security.request_user_id()
);
create policy finance_deal_admin_update on public.finance_deal
for update to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
) with check (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
);

create policy finance_installment_manager_read on public.finance_installment
for select to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role, 'lead_editor'::workspace_role])
);
create policy finance_installment_admin_insert on public.finance_installment
for insert to eb_app with check (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
);
create policy finance_installment_admin_update on public.finance_installment
for update to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
) with check (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
);
create policy finance_installment_admin_delete on public.finance_installment
for delete to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
);

create policy finance_payable_manager_read on public.finance_payable
for select to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and (
    eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role, 'lead_editor'::workspace_role])
    or editor_id = eb_security.request_user_id()
  )
);
create policy finance_payable_admin_insert on public.finance_payable
for insert to eb_app with check (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  and created_by = eb_security.request_user_id()
);
create policy finance_payable_admin_update on public.finance_payable
for update to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
) with check (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
);

create policy finance_movement_manager_read on public.finance_movement
for select to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role, 'lead_editor'::workspace_role])
);
create policy finance_movement_editor_expense_read on public.finance_movement
for select to eb_app using (
  workspace_id = eb_security.request_workspace_id()
  and kind = 'expense'
  and editor_id = eb_security.request_user_id()
);
create policy finance_movement_admin_insert on public.finance_movement
for insert to eb_app with check (
  workspace_id = eb_security.request_workspace_id()
  and eb_security.has_workspace_role(workspace_id, eb_security.request_user_id(), array['admin'::workspace_role])
  and created_by = eb_security.request_user_id()
);

grant select on public.finance_node, public.finance_deal, public.finance_installment, public.finance_payable, public.finance_movement to eb_app;
grant insert, update on public.finance_node, public.finance_deal, public.finance_installment, public.finance_payable to eb_app;
grant delete on public.finance_installment to eb_app;
grant insert on public.finance_movement to eb_app;

-- Mevcut çalışma alanları göç sırasında; yeni çalışma alanları trigger ile tohumlanır.
select public.finance_seed_workspace_nodes(w.id) from public.workspace w;

comment on table public.finance_movement is
  'Append-only accounting record. It records movements only; it never performs a real payment.';
comment on table public.finance_payable is
  'Editor entitlement record; paid amount is derived from linked expense movements.';

-- Muhasebe özeti yönetici ve baş editör içindir. Editorial zincirin mevcut
-- dar RLS politikaları bu iki rol için bile görev ayrıntısını kısabilir; bu
-- projection yalnız gereken eser başlığı/id bilgisini trusted owner ile üretir.
create or replace function eb_security.finance_completed_work_without_deal(p_workspace_id uuid)
returns table (work_id uuid, title text)
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select distinct w.id, w.title
    from public.work w
    join public.project p on p.work_id = w.id and p.workspace_id = w.workspace_id
    join public.project_service ps on ps.project_id = p.id
    join public.project_operation po on po.project_service_id = ps.id
    join public.editor_task et on et.project_operation_id = po.id and et.status = 'completed'
   where w.workspace_id = p_workspace_id
     and not exists (
       select 1 from public.finance_deal d
        where d.workspace_id = w.workspace_id
          and d.work_id = w.id
          and d.status <> 'cancelled'
     )
   order by w.title;
$function$;
alter function eb_security.finance_completed_work_without_deal(uuid) owner to eb_owner;
revoke all on function eb_security.finance_completed_work_without_deal(uuid) from public, eb_audit_writer, eb_retention;
grant execute on function eb_security.finance_completed_work_without_deal(uuid) to eb_app;
