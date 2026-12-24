-- Editör Bakış — 048: editör uzmanlık profili ve hizmet ilgileri.
-- Katalog satırları ortak taksonomidir; uzmanlık ve ilgi kayıtları ise
-- çalışma alanına bağlıdır. Ekip herkesin özetini okuyabilir, yalnızca kayıt
-- sahibi kendi uzmanlık satırını ve bağlı ilgi satırlarını değiştirebilir.

insert into public.service_catalog_item
  (code, canonical_name, domain, item_kind, data_class, workflow_template_version,
   publicly_selectable, sort_order, description, active, catalog_status)
values
  ('editorial.fiction', 'Roman ve Öykü Editörlüğü', 'editorial', 'client_service', 'manuscript', 1,
   true, 60, 'Roman ve öykü metinlerinde kurgu, olay örgüsü, sahne ritmi ve anlatı sesi çalışması.', true, 'active'),
  ('editorial.academic', 'Akademik Kitap ve Tez Redaksiyonu', 'editorial', 'client_service', 'manuscript', 1,
   true, 70, 'Akademik kitap ve tezlerde yapı, kaynak, atıf, terminoloji ve anlatım tutarlılığı redaksiyonu.', true, 'active'),
  ('editorial.thought', 'İlahiyat, Felsefe ve Düşünce Kitapları Editörlüğü', 'editorial', 'client_service', 'manuscript', 1,
   true, 80, 'İlahiyat, felsefe ve düşünce kitaplarında kavramsal tutarlılık, terminoloji ve argüman akışı çalışması.', true, 'active'),
  ('editorial.children', 'Çocuk ve Gençlik Kitabı Editörlüğü', 'editorial', 'client_service', 'manuscript', 1,
   true, 90, 'Çocuk ve gençlik kitaplarında yaş grubu, ritim, anlaşılabilirlik ve okur deneyimi çalışması.', true, 'active'),
  ('editorial.life_story', 'Anı, Biyografi ve Nehir Söyleşi Editörlüğü', 'editorial', 'client_service', 'manuscript', 1,
   true, 100, 'Anı, biyografi ve nehir söyleşilerinde tanıklık, zaman çizgisi, ses ve anlatı bütünlüğü çalışması.', true, 'active')
on conflict (code) do nothing;

-- The five public services correspond to the already seeded specialization
-- taxonomy. Keep the relation idempotent and never rewrite existing links.
insert into public.service_catalog_item_specialization (catalog_item_id, specialization_code)
select sci.id, mapping.specialization_code
  from public.service_catalog_item sci
  join (values
    ('editorial.fiction', 'fiction'),
    ('editorial.academic', 'academic'),
    ('editorial.thought', 'theology_philosophy'),
    ('editorial.children', 'children'),
    ('editorial.life_story', 'memoir_biography')
  ) as mapping(service_code, specialization_code)
    on mapping.service_code = sci.code
on conflict do nothing;

create table if not exists public.editor_expertise (
  workspace_id uuid not null references public.workspace(id) on delete cascade,
  user_id uuid not null references public.app_user(id) on delete cascade,
  intro text not null default '',
  working_on text not null default '',
  open_to text not null default '',
  capacity_note text not null default '',
  accepting_work boolean not null default false,
  version integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, user_id),
  check (version >= 0),
  check (char_length(intro) <= 1200),
  check (char_length(working_on) <= 1200),
  check (char_length(open_to) <= 1200),
  check (char_length(capacity_note) <= 1200)
);

create table if not exists public.editor_service_interest (
  workspace_id uuid not null,
  user_id uuid not null,
  service_code text not null references public.service_catalog_item(code),
  level text not null check (level in ('wants', 'open', 'no')),
  primary key (workspace_id, user_id, service_code),
  foreign key (workspace_id, user_id)
    references public.editor_expertise(workspace_id, user_id) on delete cascade
);

create table if not exists public.editor_genre_interest (
  workspace_id uuid not null,
  user_id uuid not null,
  genre_code text not null,
  level text not null check (level in ('wants', 'open', 'no')),
  primary key (workspace_id, user_id, genre_code),
  foreign key (workspace_id, user_id)
    references public.editor_expertise(workspace_id, user_id) on delete cascade,
  check (genre_code in (
    'roman', 'oyku', 'siir', 'ani', 'biyografi', 'nehir_soylesi',
    'deneme', 'akademik', 'ilahiyat', 'felsefe', 'cocuk', 'genclik', 'diger'
  ))
);

create index if not exists editor_expertise_workspace_idx
  on public.editor_expertise (workspace_id, updated_at desc, user_id);
create index if not exists editor_service_interest_workspace_idx
  on public.editor_service_interest (workspace_id, service_code, user_id);
create index if not exists editor_genre_interest_workspace_idx
  on public.editor_genre_interest (workspace_id, genre_code, user_id);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'editor_expertise', 'editor_service_interest', 'editor_genre_interest'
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

grant select, insert, update, delete on public.editor_expertise to eb_app;
grant select, insert, update, delete on public.editor_service_interest to eb_app;
grant select, insert, update, delete on public.editor_genre_interest to eb_app;

drop policy if exists editor_expertise_app_member_read on public.editor_expertise;
create policy editor_expertise_app_member_read on public.editor_expertise
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id())
  );

drop policy if exists editor_expertise_app_owner_write on public.editor_expertise;
create policy editor_expertise_app_owner_write on public.editor_expertise
  for all to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, user_id)
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, user_id)
  );

drop policy if exists editor_service_interest_app_member_read on public.editor_service_interest;
create policy editor_service_interest_app_member_read on public.editor_service_interest
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id())
  );

drop policy if exists editor_service_interest_app_owner_write on public.editor_service_interest;
create policy editor_service_interest_app_owner_write on public.editor_service_interest
  for all to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, user_id)
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, user_id)
  );

drop policy if exists editor_genre_interest_app_member_read on public.editor_genre_interest;
create policy editor_genre_interest_app_member_read on public.editor_genre_interest
  for select to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and eb_security.is_workspace_member(workspace_id, eb_security.request_user_id())
  );

drop policy if exists editor_genre_interest_app_owner_write on public.editor_genre_interest;
create policy editor_genre_interest_app_owner_write on public.editor_genre_interest
  for all to eb_app
  using (
    workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, user_id)
  )
  with check (
    workspace_id = eb_security.request_workspace_id()
    and user_id = eb_security.request_user_id()
    and eb_security.is_workspace_member(workspace_id, user_id)
  );

-- A purpose-bound team projection keeps private profile columns and raw avatar
-- bytes out of the application role while supplying the expertise screen's
-- safe identity and workload fields.
create or replace view eb_security.editor_expertise_team_summary as
select
  wm.workspace_id,
  au.id as "editorId",
  au.display_name as "displayName",
  wm.role::text as role,
  ep.headline,
  case when ep.avatar_data is null then null
       else '/api/expertise?asset=avatar&editorId=' || au.id::text
  end as "avatarUrl",
  (
    select count(*)::integer
      from public.editor_task et
      join public.project_operation po on po.id = et.project_operation_id
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
     where p.workspace_id = wm.workspace_id
       and et.assignee_id = au.id
       and et.status not in ('completed', 'cancelled')
  ) as "openTaskCount"
from public.workspace_membership wm
join public.app_user au on au.id = wm.user_id
left join public.editor_profile ep
  on ep.workspace_id = wm.workspace_id and ep.user_id = au.id
where wm.workspace_id = eb_security.request_workspace_id()
  and wm.membership_status = 'active'
  and au.status = 'active'
  and eb_security.is_workspace_member(wm.workspace_id, eb_security.request_user_id());

alter view eb_security.editor_expertise_team_summary owner to eb_owner;
revoke all on eb_security.editor_expertise_team_summary from public;
grant select on eb_security.editor_expertise_team_summary to eb_app;

create or replace view eb_security.editor_expertise_avatar as
select ep.workspace_id, ep.user_id, ep.avatar_data, ep.avatar_content_type
  from public.editor_profile ep
  join public.workspace_membership wm
    on wm.workspace_id = ep.workspace_id and wm.user_id = ep.user_id
  join public.app_user au on au.id = ep.user_id
 where ep.avatar_data is not null
   and wm.membership_status = 'active'
   and au.status = 'active'
   and eb_security.is_workspace_member(ep.workspace_id, eb_security.request_user_id());

alter view eb_security.editor_expertise_avatar owner to eb_owner;
revoke all on eb_security.editor_expertise_avatar from public;
grant select on eb_security.editor_expertise_avatar to eb_app;

comment on table public.editor_expertise is
  'Workspace-scoped editor expertise summary; only the owner may mutate it.';
comment on table public.editor_service_interest is
  'Workspace-scoped editor interest levels for active catalog services.';
comment on table public.editor_genre_interest is
  'Workspace-scoped editor interest levels for the panel genre taxonomy.';
