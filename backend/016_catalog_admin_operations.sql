-- Editör Bakış — Cycle 12 Slice 4
-- Canonical service taxonomy and workspace-scoped member state.
-- This migration is additive and intentionally contains no transaction wrapper;
-- the approved migration runner owns the transaction boundary.

alter table public.workspace_membership
  add column if not exists member_status text not null default 'active';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.workspace_membership'::regclass
       and conname = 'workspace_membership_member_status_check'
  ) then
    alter table public.workspace_membership
      add constraint workspace_membership_member_status_check
      check (member_status in ('active', 'suspended', 'deactivated'));
  end if;
end
$$;

alter table public.service_catalog_item
  add column if not exists publicly_selectable boolean not null default true,
  add column if not exists sort_order integer not null default 100,
  add column if not exists description text;

create table if not exists public.service_catalog_domain (
  code text primary key,
  name text not null,
  description text not null default '',
  sort_order integer not null default 100 check (sort_order >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_role_catalog (
  code text primary key,
  label text not null,
  description text not null default '',
  sort_order integer not null default 100 check (sort_order >= 0),
  active boolean not null default true
);

insert into public.workspace_role_catalog (code, label, description, sort_order)
values
  ('ceo', 'CEO', 'Çalışma alanının baş yöneticisi; rol, erişim ve denetim yetkisi.', 10),
  ('lead_editor', 'Baş editör', 'Editoryal akışı ve editörler arası koordinasyonu yürütür.', 20),
  ('editor', 'Editör', 'Kendi iş, takvim ve atölye alanını yönetir.', 30)
on conflict (code) do update set
  label = excluded.label,
  description = excluded.description,
  sort_order = excluded.sort_order,
  active = true;

create table if not exists public.service_catalog_alias (
  id uuid primary key default gen_random_uuid(),
  catalog_item_id uuid not null references public.service_catalog_item(id) on delete cascade,
  alias text not null,
  normalized_alias text not null,
  alias_kind text not null default 'legacy' check (alias_kind in ('legacy', 'synonym', 'search')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (catalog_item_id, normalized_alias)
);

create table if not exists public.service_specialization (
  code text primary key,
  name text not null,
  description text not null default '',
  sort_order integer not null default 100 check (sort_order >= 0),
  active boolean not null default true
);

create table if not exists public.service_catalog_item_specialization (
  catalog_item_id uuid not null references public.service_catalog_item(id) on delete cascade,
  specialization_code text not null references public.service_specialization(code),
  primary key (catalog_item_id, specialization_code)
);

insert into public.service_catalog_domain (code, name, description, sort_order)
values
  ('editorial', 'Editoryal üretim', 'Eser, metin ve yayına hazırlık çalışmaları.', 10),
  ('education', 'Eğitim ve yazar gelişimi', 'Birebir, grup ve çocuklara yönelik eğitim programları.', 20)
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  active = true,
  updated_at = now();

insert into public.service_catalog_item
  (code, canonical_name, domain, item_kind, data_class, publicly_selectable, sort_order, description, active)
values
  ('editorial.first_read', 'İlk okuma ve eser değerlendirme', 'editorial', 'client_service', 'manuscript', true, 10, 'Kurgu, yapı, dil, tür ve hedef okur değerlendirmesi; yazılı rapor.', true),
  ('editorial.developmental', 'Geliştirici editörlük', 'editorial', 'client_service', 'manuscript', true, 20, 'Yapı, karakter, tempo, bölüm sırası ve yeniden yazım öncelikleri.', true),
  ('editorial.copy_edit', 'Redaksiyon / copyediting', 'editorial', 'client_service', 'manuscript', true, 30, 'Anlatım, tutarlılık, akış, imla, noktalama ve dil bilgisi düzeltmeleri.', true),
  ('editorial.line_edit', 'Akış ve üslup çalışması', 'editorial', 'client_service', 'manuscript', false, 35, 'Redaksiyon kapsamına alınabilen cümle, ses, ton ve akış çalışması.', true),
  ('editorial.proofread', 'Son okuma / tashih', 'editorial', 'client_service', 'manuscript', true, 40, 'Dizgi veya baskı provasının son kontrolü.', true),
  ('editorial.publishing_prep', 'Yayına hazırlık', 'editorial', 'client_service', 'manuscript', true, 50, 'Tanıtım metni, sinopsis, biyografi ve yayınevine sunum dosyası.', true),
  ('education.author_consulting', 'Yazar danışmanlığı', 'education', 'education_program', 'student_sensitive', true, 10, 'Fikir, proje, yazma planı ve düzenli yazar gelişimi desteği.', true),
  ('education.one_to_one', 'Birebir özel yazarlık eğitimi', 'education', 'education_program', 'student_sensitive', true, 20, 'Editör ve öğrenciye özel planlanan birebir eğitim.', true),
  ('education.group_five', 'Beşli grup yazarlık eğitimi', 'education', 'education_program', 'student_sensitive', true, 30, 'En fazla beş kişilik grup programı.', true),
  ('education.children_workshop', 'Çocuklar için yazarlık atölyesi', 'education', 'education_program', 'student_sensitive', true, 40, 'Yaş grubu, veli iletişimi, izin ve gözlem raporu gerektiren atölye.', true)
on conflict (code) do update set
  canonical_name = excluded.canonical_name,
  domain = excluded.domain,
  item_kind = excluded.item_kind,
  data_class = excluded.data_class,
  publicly_selectable = excluded.publicly_selectable,
  sort_order = excluded.sort_order,
  description = excluded.description,
  active = true;

insert into public.service_catalog_alias (catalog_item_id, alias, normalized_alias, alias_kind)
select sci.id, alias.alias, alias.normalized_alias, alias.alias_kind
  from public.service_catalog_item sci
  cross join (values
    ('imla', 'imla', 'synonym'),
    ('dil bilgisi', 'dil bilgisi', 'synonym'),
    ('imla ve dil bilgisi', 'imla ve dil bilgisi', 'legacy'),
    ('copyediting', 'copyediting', 'synonym')
  ) as alias(alias, normalized_alias, alias_kind)
 where sci.code = 'editorial.copy_edit'
on conflict (catalog_item_id, normalized_alias) do update set active = true;

insert into public.service_catalog_alias (catalog_item_id, alias, normalized_alias, alias_kind)
select sci.id, alias.alias, alias.normalized_alias, alias.alias_kind
  from public.service_catalog_item sci
  cross join (values
    ('gelişim editörlüğü', 'gelişim editörlüğü', 'synonym'),
    ('geliştirici editörlük', 'geliştirici editörlük', 'legacy')
  ) as alias(alias, normalized_alias, alias_kind)
 where sci.code = 'editorial.developmental'
on conflict (catalog_item_id, normalized_alias) do update set active = true;

insert into public.service_catalog_alias (catalog_item_id, alias, normalized_alias, alias_kind)
select sci.id, alias.alias, alias.normalized_alias, alias.alias_kind
  from public.service_catalog_item sci
  cross join (values
    ('tashih', 'tashih', 'synonym'),
    ('proofreading', 'proofreading', 'synonym')
  ) as alias(alias, normalized_alias, alias_kind)
 where sci.code = 'editorial.proofread'
on conflict (catalog_item_id, normalized_alias) do update set active = true;

insert into public.service_specialization (code, name, description, sort_order)
values
  ('fiction', 'Roman / öykü', 'Kurgu, olay örgüsü, sahne ritmi ve karakter çalışmaları.', 10),
  ('academic', 'Akademik / tez / makale', 'Atıf, kaynak, yapı ve akademik anlatım kontrolleri.', 20),
  ('theology_philosophy', 'İlahiyat / felsefe', 'Kavramsal tutarlılık ve alan terminolojisi.', 30),
  ('children', 'Çocuk kitabı', 'Yaş grubu, ritim, anlaşılabilirlik ve çocuk okur deneyimi.', 40),
  ('memoir_biography', 'Anı / biyografi', 'Tanıklık, zaman çizgisi, ses ve anlatı bütünlüğü.', 50)
on conflict (code) do update set name = excluded.name, description = excluded.description, sort_order = excluded.sort_order, active = true;

insert into public.service_catalog_item_specialization (catalog_item_id, specialization_code)
select sci.id, ss.code
  from public.service_catalog_item sci
  join public.service_specialization ss on (
    sci.domain = 'editorial'
    or (sci.code = 'education.children_workshop' and ss.code = 'children')
  )
 where sci.active = true
   and ss.active = true
on conflict do nothing;

-- Public catalog is read-only to the application role. The active-member
-- predicate is retained so the catalog cannot become an unauthenticated
-- workspace-discovery endpoint.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'service_catalog_domain', 'service_catalog_alias',
    'service_specialization', 'service_catalog_item_specialization',
    'workspace_role_catalog'
  ] loop
    execute format('alter table public.%I owner to eb_owner', table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('grant select on table public.%I to eb_app', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_app_member', table_name);
    execute format(
      'create policy %I on public.%I for select to eb_app using (eb_security.is_workspace_member(eb_security.request_workspace_id(), eb_security.request_user_id()))',
      table_name || '_app_member', table_name
    );
    execute format('drop policy if exists %I on public.%I', table_name || '_trusted_owner', table_name);
    execute format('create policy %I on public.%I to eb_owner using (true) with check (true)', table_name || '_trusted_owner', table_name);
  end loop;
end
$$;

grant select (publicly_selectable, sort_order, description) on public.service_catalog_item to eb_app;
grant update (role, member_status) on public.workspace_membership to eb_app;

-- The team projection must report workspace membership state, not the global
-- account state. A user can be active in one workspace and suspended in another.
create or replace view eb_security.workspace_team_summary as
select
  wm.workspace_id,
  au.id as "editorId",
  au.display_name as "displayName",
  wm.role::text as role,
  wm.member_status as status,
  coalesce(ep.status::text, 'not_configured') as "profileStatus",
  count(distinct p.id) filter (where p.status not in ('completed', 'archived', 'cancelled'))::integer as "workCount",
  count(distinct c.id) filter (where c.status in ('planned', 'active'))::integer as "workshopCount"
from public.workspace_membership wm
join public.app_user au on au.id = wm.user_id
left join public.editor_profile ep on ep.workspace_id = wm.workspace_id and ep.user_id = au.id
left join public.project p on p.workspace_id = wm.workspace_id and p.primary_editor_id = au.id
left join public.cohort c on c.workspace_id = wm.workspace_id and c.owner_id = au.id
where wm.workspace_id = eb_security.request_workspace_id()
  and wm.member_status <> 'deactivated'
  and au.status = 'active'
  and eb_security.is_workspace_member(wm.workspace_id, eb_security.request_user_id())
group by wm.workspace_id, au.id, au.display_name, wm.role, wm.member_status, ep.status;

