-- Editör Bakış — ödev teslimi okuma politikası.
-- 011'deki politika teslim tablosunu kendi içinden sorguladığı için her okuma
-- "infinite recursion detected in policy" (42P17) ile düşüyordu. Ayrıca iç
-- sorgudaki id kendisiyle karşılaştırılıyordu; satıra bağlı değildi.
-- Kapsam değişmez: yalnız o atölyeyi okuma izni olan kişi görür.

drop policy if exists homework_submission_app_grant_read on public.homework_submission;
create policy homework_submission_app_grant_read on public.homework_submission
  for select to eb_app
  using (exists (
    select 1
      from public.homework_assignment ha
      join public.weekly_plan wp on wp.id = ha.weekly_plan_id
      join public.cohort c on c.id = wp.cohort_id
     where ha.id = homework_submission.homework_assignment_id
       and eb_security.workshop_access_valid(c.workspace_id, c.id, 'read_workshop')
  ));
