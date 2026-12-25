import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields, assertWorkshopNotArchived, requestId, requireUuid } from '../../_shared.js';
import { requireWorkshopWrite, loadWorkshopAccess, readsWorkshopDetail } from '../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const owner = await query<{ owner_id: string }>('select owner_id::text from cohort where id = $1::uuid and workspace_id = $2::uuid', [cohortId, workspaceId]);
    if (!owner.rows[0]) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
    const plans = await query(`select id::text, week_number as "weekNumber", objective, status, xmin::text as version, closed_at as "closedAt" from weekly_plan where cohort_id = $1::uuid order by week_number`, [cohortId]);
    const access = await loadWorkshopAccess(query, cohortId, workspaceId, auth.userId);
    if (!access || !readsWorkshopDetail(access)) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
    return Response.json({ plans: plans.rows });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    await requireWorkshopWrite(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['id', 'weekNumber', 'objective', 'version']);
    const planId = body.id === undefined ? crypto.randomUUID() : requireUuid(body.id, 'PLAN_ID_INVALID');
    const weekNumber = Number(body.weekNumber);
    const objective = typeof body.objective === 'string' ? body.objective.trim() : '';
    if (!Number.isInteger(weekNumber) || weekNumber < 1 || !objective) throw new ApiError('WEEKLY_PLAN_INVALID', 400);
    const expectedVersion = body.version === undefined ? 0 : Number(body.version);
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) throw new ApiError('VERSION_REQUIRED', 428);
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ?? requestId(request);
    const result = await withTransaction(async (client) => {
      const cohort = await client.query<{ owner_id: string; status: string }>('select owner_id::text, status::text as status from cohort where id = $1::uuid and workspace_id = $2::uuid', [cohortId, workspaceId]);
      if (!cohort.rows[0]) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
      if (cohort.rows[0].owner_id !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      assertWorkshopNotArchived(cohort.rows[0].status);
      if (idempotency) await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [idempotency]);
      const replay = await client.query<{ resource_id: string | null }>(`select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'weekly_plan.created')::text as resource_id`, [workspaceId, auth.userId, correlation]);
      if (replay.rows[0]?.resource_id) return { kind: 'success' as const, id: replay.rows[0].resource_id, weekNumber, objective, replayed: true };
      const existing = await client.query<{ id: string; version: string }>('select id::text, xmin::text as version from weekly_plan where cohort_id = $1::uuid and week_number = $2', [cohortId, weekNumber]);
      if (existing.rows[0]) {
        await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'weekly_plan.conflict', 'weekly_plan', $3::uuid, false, 'VERSION_CONFLICT', $4::text[], $5)`, [workspaceId, auth.userId, existing.rows[0].id, ['weekNumber', 'objective'], correlation]);
        return expectedVersion === 0 ? { kind: 'exists' as const } : { kind: 'conflict' as const, currentVersion: Number(existing.rows[0].version) };
      }
      if (expectedVersion !== 0) {
        await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'weekly_plan.conflict', 'cohort', $3::uuid, false, 'VERSION_CONFLICT', $4::text[], $5)`, [workspaceId, auth.userId, cohortId, ['weekNumber', 'objective'], correlation]);
        return { kind: 'conflict' as const, currentVersion: 0 };
      }
      const inserted = await client.query(`insert into weekly_plan (id, cohort_id, week_number, objective) values ($1::uuid, $2::uuid, $3, $4) returning id::text, week_number as "weekNumber", objective, status, xmin::text as version`, [planId, cohortId, weekNumber, objective]);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'weekly_plan.created', 'weekly_plan', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, planId, ['weekNumber', 'objective'], correlation]);
      return { kind: 'success' as const, ...inserted.rows[0], replayed: false };
    });
    if (result.kind === 'exists') return Response.json({ error: 'PLAN_WEEK_ALREADY_EXISTS' }, { status: 409 });
    if (result.kind === 'conflict') return Response.json({ error: 'VERSION_CONFLICT', currentVersion: result.currentVersion }, { status: 409 });
    return Response.json({ plan: result }, { status: result.replayed ? 200 : 201, ...(result.replayed ? { headers: { 'idempotent-replay': 'true' } } : {}) });
  });
}
