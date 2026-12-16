import { errorResponse, parseJson, requireAuth, workspaceIdOf } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const context = await requireAuth(request);
    const workspaceId = workspaceIdOf(context);
    const url = new URL(request.url);
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const result = await query(`select ce.id::text, ce.title, ce.event_kind as "eventKind", ce.starts_at as "startsAt", ce.ends_at as "endsAt", ce.timezone, ce.status, ce.version, ce.owner_id::text as "ownerId", au.display_name as "ownerName", case when ce.owner_id = $2::uuid then ce.description else null end as description, ce.visibility from calendar_entry ce join app_user au on au.id = ce.owner_id where ce.workspace_id = $1::uuid and (ce.owner_id = $2::uuid or ce.visibility in ('team_summary', 'workspace')) and ($3::timestamptz is null or ce.ends_at >= $3::timestamptz) and ($4::timestamptz is null or ce.starts_at < $4::timestamptz) order by ce.starts_at`, [workspaceId, context.userId, from, to]);
    return Response.json({ events: result.rows });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const context = await requireAuth(request);
    const workspaceId = workspaceIdOf(context);
    const body = await parseJson(request);
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const startsAt = typeof body.startsAt === 'string' ? body.startsAt : '';
    const endsAt = typeof body.endsAt === 'string' ? body.endsAt : '';
    const eventKind = typeof body.eventKind === 'string' ? body.eventKind : 'work';
    const visibility = typeof body.visibility === 'string' ? body.visibility : 'team_summary';
    const timezone = typeof body.timezone === 'string' ? body.timezone : 'Europe/Istanbul';
    if (!title || !startsAt || !endsAt || !['work', 'workshop', 'meeting', 'delivery', 'blocked'].includes(eventKind) || !['private', 'team_summary', 'workspace'].includes(visibility)) return Response.json({ error: 'CALENDAR_INPUT_INVALID' }, { status: 400 });
    const result = await withTransaction(async (client) => {
      const row = await client.query(`insert into calendar_entry (workspace_id, owner_id, project_id, event_kind, visibility, title, description, starts_at, ends_at, timezone) values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8::timestamptz, $9::timestamptz, $10) returning id::text, title, event_kind as "eventKind", starts_at as "startsAt", ends_at as "endsAt", timezone, status, version, owner_id::text as "ownerId", description`, [workspaceId, context.userId, typeof body.projectId === 'string' ? body.projectId : null, eventKind, visibility, title, typeof body.description === 'string' ? body.description : null, startsAt, endsAt, timezone]);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'calendar.created', 'calendar_entry', $3::uuid, true, 'CALENDAR_OWNER', $4::text[], $5)`, [workspaceId, context.userId, row.rows[0]!.id, ['title', 'eventKind', 'startsAt', 'endsAt', 'visibility'], request.headers.get('x-request-id') || crypto.randomUUID()]);
      return row.rows[0];
    });
    return Response.json({ event: result }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

