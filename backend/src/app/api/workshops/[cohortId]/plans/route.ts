import { errorResponse, parseJson, requireAuth, workspaceIdOf } from '../../../../../api-utils.js';
import { query } from '../../../../../db.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const auth = await requireAuth(request);
    const workspaceId = workspaceIdOf(auth);
    const { cohortId } = await context.params;
    const body = await parseJson(request);
    const weekNumber = Number(body.weekNumber);
    const objective = typeof body.objective === 'string' ? body.objective.trim() : '';
    if (!Number.isInteger(weekNumber) || weekNumber < 1 || !objective) return Response.json({ error: 'WEEKLY_PLAN_INVALID' }, { status: 400 });
    const owner = await query('select 1 from cohort where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid', [cohortId, workspaceId, auth.userId]);
    if (!owner.rows[0]) return Response.json({ error: 'WORKSHOP_OWNER_REQUIRED' }, { status: 403 });
    const result = await query(`insert into weekly_plan (cohort_id, week_number, objective) values ($1::uuid, $2, $3) on conflict (cohort_id, week_number) do update set objective = excluded.objective returning id::text, week_number as "weekNumber", objective, status`, [cohortId, weekNumber, objective]);
    return Response.json({ plan: result.rows[0] }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

