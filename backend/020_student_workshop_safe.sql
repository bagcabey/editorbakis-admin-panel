-- Editör Bakış — Cycle 16 workshop student safe read surface.
-- Workshop routes may need to join student rows to build owner detail or a
-- redacted progress projection.  They must never read the protected base
-- table directly: this view keeps the workspace boundary in the database and
-- suppresses the opaque reference for non-owners.

create or replace view eb_security.student_workshop_safe as
select
  sr.id,
  sr.cohort_id,
  case when c.owner_id = eb_security.request_user_id() then sr.opaque_ref else null end as opaque_ref,
  sr.status,
  sr.created_at,
  sr.xmin::text as version
from public.student_record sr
join public.cohort c on c.id = sr.cohort_id
where c.workspace_id = eb_security.request_workspace_id()
  and eb_security.is_workspace_member(c.workspace_id, eb_security.request_user_id());

alter view eb_security.student_workshop_safe owner to eb_owner;
revoke all on eb_security.student_workshop_safe from public;
grant select on eb_security.student_workshop_safe to eb_app;

comment on view eb_security.student_workshop_safe is
  'Workspace-bound student join surface; opaque references are owner-only and private fields are never exposed.';
