import { errorResponse, parseJson, requireAuth, workspaceIdOf } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const auth = await requireAuth(request);
    const workspaceId = workspaceIdOf(auth);
    const { cohortId } = await context.params;
    const body = await parseJson(request);
    const weekNumber = Number(body.weekNumber);
    const startsAt = typeof body.startsAt === 'string' ? body.startsAt : '';
    const endsAt = typeof body.endsAt === 'string' ? body.endsAt : '';
    const timezone = typeof body.timezone === 'string' ? body.timezone : 'Europe/Istanbul';
    if (!Number.isInteger(weekNumber) || weekNumber < 1 || !startsAt || !endsAt) return Response.json({ error: 'SESSION_INPUT_INVALID' }, { status: 400 });
    const result = await withTransaction(async (client) => {
      const cohort = await client.query<{ title: string }>('select title from cohort where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid', [cohortId, workspaceId, auth.userId]);
      if (!cohort.rows[0]) throw new Error('WORKSHOP_OWNER_REQUIRED');
      const session = await client.query<{ id: string }>('insert into workshop_session (cohort_id, week_number, starts_at, ends_at, timezone) values ($1::uuid, $2, $3::timestamptz, $4::timestamptz, $5) returning id::text', [cohortId, weekNumber, startsAt, endsAt, timezone]);
      const calendar = await client.query<{ id: string }>('insert into calendar_entry (workspace_id, owner_id, workshop_session_id, event_kind, visibility, title, starts_at, ends_at, timezone) values ($1::uuid, $2::uuid, $3::uuid, \'workshop\', \'team_summary\', $4, $5::timestamptz, $6::timestamptz, $7) returning id::text', [workspaceId, auth.userId, session.rows[0]!.id, `${cohort.rows[0].title} · Hafta ${weekNumber}`, startsAt, endsAt, timezone]);
      await client.query('update workshop_session set calendar_entry_id = $1::uuid where id = $2::uuid', [calendar.rows[0]!.id, session.rows[0]!.id]);
      return { id: session.rows[0]!.id, weekNumber, startsAt, endsAt, timezone };
    });
    return Response.json({ session: result }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

