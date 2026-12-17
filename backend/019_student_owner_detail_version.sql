-- Editör Bakış — Cycle 15 owner student read surface.
-- Keep the purpose-bound view as the only application read path for sensitive
-- student fields, while exposing the optimistic-concurrency version needed by
-- the owner edit flow.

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
  and c.owner_id = eb_security.request_user_id();

alter view eb_security.student_owner_detail owner to eb_owner;
revoke all on eb_security.student_owner_detail from public;
grant select on eb_security.student_owner_detail to eb_app;

