import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../db.js';
import { assertAllowedFields, requestId, requireUuid, requireVersion } from '../../../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string; planId: string }> };

async function loadPlan(planId: string, cohortId: string, workspaceId: string) {
  const result = await query(`select wp.id::text, wp.cohort_id::text as "cohortId", wp.week_number as "weekNumber", wp.objective, wp.status, wp.xmin::text as version, wp.closed_at as "closedAt", c.owner_id::text as "ownerId" from weekly_plan wp join cohort c on c.id = wp.cohort_id where wp.id = $1::uuid and wp.cohort_id = $2::uuid and c.workspace_id = $3::uuid`, [planId, cohortId, workspaceId]);
  return result.rows[0] ?? null;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const planId = requireUuid(params.planId, 'PLAN_ID_INVALID');
    const plan = await loadPlan(planId, cohortId, workspaceId);
    if (!plan) throw new ApiError('PLAN_NOT_FOUND', 404);
    if (plan.ownerId !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
    return Response.json({ plan });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const planId = requireUuid(params.planId, 'PLAN_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['objective', 'status', 'version']);
    const version = requireVersion(body.version);
    if (body.status !== undefined && !['planned', 'in_progress', 'closed'].includes(String(body.status))) throw new ApiError('WEEKLY_PLAN_STATUS_INVALID', 400);
    const result = await withTransaction(async (client) => {
      const current = await client.query<{ owner_id: string }>('select c.owner_id::text from weekly_plan wp join cohort c on c.id = wp.cohort_id where wp.id = $1::uuid and wp.cohort_id = $2::uuid and c.workspace_id = $3::uuid', [planId, cohortId, workspaceId]);
      if (!current.rows[0]) throw new ApiError('PLAN_NOT_FOUND', 404);
      if (current.rows[0].owner_id !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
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
    const version = requireVersion(new URL(request.url).searchParams.get('version') ?? request.headers.get('if-match')?.replace(/^W\/?"|"$/g, ''));
    const updated = await query(`update weekly_plan wp set status = 'closed', closed_by = $1::uuid, closed_at = now() from cohort c where wp.id = $2::uuid and wp.cohort_id = $3::uuid and c.id = wp.cohort_id and c.workspace_id = $4::uuid and c.owner_id = $1::uuid and wp.xmin::text = $5 returning wp.id::text, wp.status, wp.xmin::text as version`, [auth.userId, planId, cohortId, workspaceId, version]);
    if (updated.rowCount !== 1) throw new ApiError('PLAN_NOT_FOUND_OR_VERSION_CONFLICT', 409);
    return Response.json({ plan: updated.rows[0] });
  });
}
