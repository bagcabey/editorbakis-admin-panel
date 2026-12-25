-- Editör Bakış — ekip dizini ve atölye özeti.
-- app_user satırlarını RLS yüzünden yalnız kişinin kendisi ve yönetici görür;
-- bu tabloya bağlanan sorgular baş editör ve editörlerde satır düşürüyordu.
-- Dizin yalnız kimlik ve görünen adı, yalnız aynı çalışma alanının üyesine verir.
-- Ayrılmış üyeler de listelenir: geçmiş kayıtlarda adları boş kalmamalıdır.

create or replace view eb_security.member_directory as
select au.id, au.display_name
  from public.workspace_membership wm
  join public.app_user au on au.id = wm.user_id
 where wm.workspace_id = eb_security.request_workspace_id()
   and eb_security.is_workspace_member(wm.workspace_id, eb_security.request_user_id());

-- Atölyenin yetkisi olmayan üyelere açık özeti. Katılımcı bilgisi ve konum
-- içermez. Tek kişilik atölyenin adı katılımcıyı ele verebileceği için gizlenir.
create or replace view eb_security.workshop_directory as
select
  c.id::text as id,
  case when c.capacity = 1 then 'Birebir atölye' else c.title end as "safeLabel",
  case when c.capacity = 1 then null else c.age_band end as "programClass",
  c.capacity,
  to_char(c.starts_on, 'YYYY-MM-DD') as "startsOn",
  to_char(c.ends_on, 'YYYY-MM-DD') as "endsOn",
  c.timezone,
  c.status,
  au.display_name as "ownerName",
  coalesce((
    select jsonb_agg(jsonb_build_object('code', sci.code, 'name', coalesce(cs.catalog_snapshot->>'name', sci.canonical_name))
                     order by sci.sort_order, sci.canonical_name)
      from public.cohort_service cs
      join public.service_catalog_item sci on sci.id = cs.catalog_item_id
     where cs.cohort_id = c.id and cs.status = 'active'
  ), '[]'::jsonb) as services,
  (select count(*)::integer from public.workshop_session ws
    where ws.cohort_id = c.id and ws.status <> 'cancelled') as "sessionCount"
from public.cohort c
join public.app_user au on au.id = c.owner_id
where c.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(c.workspace_id, eb_security.request_user_id());

alter view eb_security.member_directory owner to eb_owner;
alter view eb_security.workshop_directory owner to eb_owner;
revoke all on eb_security.member_directory, eb_security.workshop_directory from public, eb_audit_writer, eb_retention;
grant select on eb_security.member_directory, eb_security.workshop_directory to eb_app;
