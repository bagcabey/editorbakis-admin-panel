import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../db.js';
import { assertAllowedFields, assertWorkshopNotArchived, requestId, requireUuid, requireVersion } from '../../../_shared.js';
import { loadWorkshopAccess, readsWorkshopDetail, requireWorkshopWrite } from '../../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string; planId: string }> };

async function loadPlan(planId: string, cohortId: string, workspaceId: string) {
  const result = await query(`select wp.id::text, wp.cohort_id::text as "cohortId", wp.week_number as "weekNumber", wp.objective, wp.status, wp.xmin::text as version, wp.closed_at as "closedAt", c.owner_id::text as "ownerId" from weekly_plan wp join cohort c on c.id = wp.cohort_id where wp.id = $1::uuid and wp.cohort_id = $2::uuid and c.workspace_id = $3::uuid`, [planId, cohortId, workspaceId]);
  return result.rows[0] ?? null;
}

type WorkshopDbClient = {
  query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: T[] }>;
};

async function assertWeeklyPlanCanClose(client: WorkshopDbClient, cohortId: string, planId: string, weekNumber: number): Promise<void> {
  const result = await client.query<{ missing_attendance: boolean; missing_homework: boolean; missing_feedback: boolean }>(`
    with active_students as (
      select id
        from eb_security.student_workshop_safe
       where cohort_id = $1::uuid
         and status <> 'withdrawn'
    ), active_sessions as (
      select id
        from workshop_session
       where cohort_id = $1::uuid
         and week_number = $3::integer
         and status <> 'cancelled'
    ), missing_attendance as (
      select exists (
        select 1
          from active_sessions ws
          cross join active_students sr
         where not exists (
           select 1
             from attendance a
            where a.session_id = ws.id
              and a.student_id = sr.id
         )
            or exists (
           select 1
             from attendance a
            where a.session_id = ws.id
              and a.student_id = sr.id
              and a.status = 'pending'
         )
      ) as missing
    ), missing_homework as (
      select exists (
        select 1
          from homework_assignment ha
         where ha.weekly_plan_id = $2::uuid
           and ha.status = 'assigned'
      ) as missing
    ), missing_feedback as (
      select exists (
        select 1
          from homework_assignment ha
         where ha.weekly_plan_id = $2::uuid
           and ha.status in ('submitted', 'reviewed')
           and not exists (
             select 1
               from homework_submission hs
               join feedback_entry fe on fe.homework_submission_id = hs.id
              where hs.homework_assignment_id = ha.id
                and fe.visibility = 'student_visible'
           )
      ) as missing
    )
    select
      (select missing from missing_attendance) as missing_attendance,
      (select missing from missing_homework) as missing_homework,
      (select missing from missing_feedback) as missing_feedback
  `, [cohortId, planId, weekNumber]);
  const row = result.rows[0];
  if (row?.missing_attendance || row?.missing_homework || row?.missing_feedback) {
    throw new ApiError('WEEK_CLOSE_PREREQUISITE_MISSING', 409);
  }
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const planId = requireUuid(params.planId, 'PLAN_ID_INVALID');
    const plan = await loadPlan(planId, cohortId, workspaceId);
    if (!plan) throw new ApiError('PLAN_NOT_FOUND', 404);
    const access = await loadWorkshopAccess(query, cohortId, workspaceId, auth.userId);
    if (!access || !readsWorkshopDetail(access)) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
    return Response.json({ plan });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const planId = requireUuid(params.planId, 'PLAN_ID_INVALID');
    await requireWorkshopWrite(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['objective', 'status', 'version']);
    const version = requireVersion(body.version);
    if (body.status !== undefined && !['planned', 'in_progress', 'closed'].includes(String(body.status))) throw new ApiError('WEEKLY_PLAN_STATUS_INVALID', 400);
    const result = await withTransaction(async (client) => {
      const current = await client.query<{ owner_id: string; week_number: number; status: string }>('select c.owner_id::text, wp.week_number, c.status::text as status from weekly_plan wp join cohort c on c.id = wp.cohort_id where wp.id = $1::uuid and wp.cohort_id = $2::uuid and c.workspace_id = $3::uuid', [planId, cohortId, workspaceId]);
      if (!current.rows[0]) throw new ApiError('PLAN_NOT_FOUND', 404);
      if (current.rows[0].owner_id !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      assertWorkshopNotArchived(current.rows[0].status);
      const currentStatus = await client.query<{ status: string }>('select status from weekly_plan where id = $1::uuid and cohort_id = $2::uuid', [planId, cohortId]);
      if (currentStatus.rows[0]?.status === 'closed' && body.status !== undefined && body.status !== 'closed') throw new ApiError('WEEKLY_PLAN_CLOSED', 409);
      if (body.status === 'closed') await assertWeeklyPlanCanClose(client, cohortId, planId, current.rows[0].week_number);
      const updated = await client.query(`update weekly_plan set objective = coalesce($1, objective), status = coalesce($2, status), closed_by = case when $2 = 'closed' then $3::uuid else closed_by end, closed_at = case when $2 = 'closed' then now() else closed_at end where id = $4::uuid and cohort_id = $5::uuid and xmin::text = $6 returning id::text, cohort_id::text as "cohortId", week_number as "weekNumber", objective, status, xmin::text as version, closed_at as "closedAt"`, [typeof body.objective === 'string' && body.objective.trim() ? body.objective.trim() : null, typeof body.status === 'string' ? body.status : null, auth.userId, planId, cohortId, version]);
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'weekly_plan.updated', 'weekly_plan', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, planId, ['objective', 'status'], requestId(request)]);
      return updated.rows[0];
    });
    return Response.json({ plan: result });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const planId = requireUuid(params.planId, 'PLAN_ID_INVALID');
    await requireWorkshopWrite(query, cohortId, workspaceId, auth.userId);
    const version = requireVersion(new URL(request.url).searchParams.get('version') ?? request.headers.get('if-match')?.replace(/^W\/?"|"$/g, ''));
    const updated = await withTransaction(async (client) => {
      const current = await client.query<{ owner_id: string; week_number: number; status: string }>('select c.owner_id::text, wp.week_number, c.status::text as status from weekly_plan wp join cohort c on c.id = wp.cohort_id where wp.id = $1::uuid and wp.cohort_id = $2::uuid and c.workspace_id = $3::uuid', [planId, cohortId, workspaceId]);
      if (!current.rows[0]) throw new ApiError('PLAN_NOT_FOUND', 404);
      if (current.rows[0].owner_id !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      assertWorkshopNotArchived(current.rows[0].status);
      await assertWeeklyPlanCanClose(client, cohortId, planId, current.rows[0].week_number);
      const written = await client.query(`update weekly_plan wp set status = 'closed', closed_by = $1::uuid, closed_at = now() from cohort c where wp.id = $2::uuid and wp.cohort_id = $3::uuid and c.id = wp.cohort_id and c.workspace_id = $4::uuid and c.owner_id = $1::uuid and wp.xmin::text = $5 returning wp.id::text, wp.status, wp.xmin::text as version`, [auth.userId, planId, cohortId, workspaceId, version]);
      if (written.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'weekly_plan.closed', 'weekly_plan', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, planId, ['status', 'closedBy', 'closedAt'], requestId(request)]);
      return written.rows[0];
    });
    return Response.json({ plan: updated });
  });
}
