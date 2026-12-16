import { errorResponse, parseJson, requireAuth, workspaceIdOf } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const auth = await requireAuth(request);
    const workspaceId = workspaceIdOf(auth);
    const { cohortId } = await context.params;
    const cohort = await query(`select c.id::text, c.title, c.age_band as "ageBand", c.capacity, c.starts_on as "startsOn", c.ends_on as "endsOn", c.timezone, c.status, c.location, c.description, c.version, c.owner_id::text as "ownerId", au.display_name as "ownerName" from cohort c join app_user au on au.id = c.owner_id where c.id = $1::uuid and c.workspace_id = $2::uuid`, [cohortId, workspaceId]);
    if (!cohort.rows[0]) return Response.json({ error: 'WORKSHOP_NOT_FOUND' }, { status: 404 });
    const sessions = await query(`select id::text, week_number as "weekNumber", starts_at as "startsAt", ends_at as "endsAt", timezone, status, version from workshop_session where cohort_id = $1::uuid order by week_number`, [cohortId]);
    const plans = await query(`select id::text, week_number as "weekNumber", objective, status, closed_at as "closedAt" from weekly_plan where cohort_id = $1::uuid order by week_number`, [cohortId]);
    const isOwner = cohort.rows[0].ownerId === auth.userId;
    return Response.json({ workshop: cohort.rows[0], sessions: sessions.rows, plans: plans.rows, canManage: isOwner });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const auth = await requireAuth(request);
    const workspaceId = workspaceIdOf(auth);
    const { cohortId } = await context.params;
    const body = await parseJson(request);
    const version = Number(body.version);
    if (!Number.isInteger(version) || version < 1) return Response.json({ error: 'VERSION_REQUIRED' }, { status: 428 });
    const result = await withTransaction(async (client) => {
      const updated = await client.query(`update cohort set title = coalesce($1, title), description = coalesce($2, description), location = coalesce($3, location), capacity = coalesce($4::integer, capacity), status = coalesce($5, status), version = version + 1, updated_at = now() where id = $6::uuid and workspace_id = $7::uuid and owner_id = $8::uuid and version = $9 returning id::text, title, description, location, capacity, status, version`, [typeof body.title === 'string' ? body.title.trim() : null, typeof body.description === 'string' ? body.description : null, typeof body.location === 'string' ? body.location : null, Number.isInteger(Number(body.capacity)) ? Number(body.capacity) : null, typeof body.status === 'string' ? body.status : null, cohortId, workspaceId, auth.userId, version]);
      if (updated.rowCount !== 1) throw new Error('VERSION_CONFLICT');
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.updated', 'cohort', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5, $6, $7)`, [workspaceId, auth.userId, cohortId, ['title', 'description', 'location', 'capacity', 'status'], request.headers.get('x-request-id') || crypto.randomUUID(), version, version + 1]);
      return updated.rows[0];
    });
    return Response.json({ workshop: result });
  } catch (error) { return errorResponse(error); }
}

