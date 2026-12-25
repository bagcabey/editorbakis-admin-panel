-- Editör Bakış — yönetici ve baş editör atölyeleri salt okunur, tam görür.
-- Baş editör (Meliha) ve yönetici (Ömer) başkasının atölyesinde katılımcı,
-- yoklama, plan ve ödevleri okur; yazma yetkisi yalnız atölyenin sahibindedir.
-- 'write_workshop' dalı bilerek değişmedi.

create or replace function eb_security.workshop_access_valid(
  p_workspace_id uuid,
  p_cohort_id uuid,
  p_action text
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  actor_id uuid := eb_security.request_user_id();
  owner_id uuid;
begin
  if p_workspace_id is null or p_cohort_id is null or actor_id is null then
    return false;
  end if;

  select c.owner_id
    into owner_id
    from public.cohort c
   where c.id = p_cohort_id
     and c.workspace_id = p_workspace_id;

  if owner_id is null or not eb_security.is_workspace_member(p_workspace_id, actor_id) then
    return false;
  end if;
  if owner_id = actor_id then
    return true;
  end if;
  if p_action in ('read_workshop', 'read_student_sensitive', 'read_feedback')
     and eb_security.has_workspace_role(
       p_workspace_id, actor_id, array['admin', 'lead_editor']::public.workspace_role[]
     ) then
    return true;
  end if;

  return exists (
    select 1
      from public.access_grant ag
     where ag.workspace_id = p_workspace_id
       and ag.subject_user_id = actor_id
       and ag.revoked_at is null
       and ag.expires_at > now()
       and ag.data_class in ('internal'::public.data_class, 'student_sensitive'::public.data_class)
       and (
         (ag.resource_type = 'cohort' and ag.resource_id = p_cohort_id)
         or (ag.resource_type = 'workshop_session' and exists (
           select 1 from public.workshop_session ws
            where ws.id = ag.resource_id and ws.cohort_id = p_cohort_id
         ))
       )
       and case p_action
         when 'read_workshop' then ag.actions && array['read_workshop', 'read_student_sensitive', 'write_workshop']::text[]
         when 'write_workshop' then ag.actions && array['write_workshop']::text[]
         when 'read_feedback' then ag.actions && array['read_feedback', 'read_workshop', 'read_student_sensitive', 'write_workshop']::text[]
         else p_action = any(ag.actions)
       end
  );
end
$function$;

create or replace view eb_security.student_owner_detail as
select
  sr.id,
  sr.cohort_id,
  sr.opaque_ref,
  sr.display_name_ciphertext,
  sr.guardian_ref,
  sr.status,
  sr.created_at,
  sr.xmin::text as version
from public.student_record sr
join public.cohort c on c.id = sr.cohort_id
where c.workspace_id = eb_security.request_workspace_id()
  and (
    c.owner_id = eb_security.request_user_id()
    or eb_security.has_workspace_role(
      c.workspace_id, eb_security.request_user_id(),
      array['admin', 'lead_editor']::workspace_role[]
    )
  );

-- Öğrenci güncelleme ve çıkarma sürüm denetimini xmin ile yapar. 009 tablo
-- okumasını sütun bazına indirdiği için bu sistem sütunu ayrıca açılır.
grant select (xmin) on public.student_record to eb_app;

create or replace view eb_security.student_workshop_safe as
select
  sr.id,
  sr.cohort_id,
  case when c.owner_id = eb_security.request_user_id()
    or eb_security.has_workspace_role(
      c.workspace_id, eb_security.request_user_id(),
      array['admin', 'lead_editor']::workspace_role[]
    )
    then sr.opaque_ref else null end as opaque_ref,
  sr.status,
  sr.created_at,
  sr.xmin::text as version
from public.student_record sr
join public.cohort c on c.id = sr.cohort_id
where c.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(c.workspace_id, eb_security.request_user_id());
