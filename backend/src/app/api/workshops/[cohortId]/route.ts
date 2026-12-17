import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields, requestId, requireIanaTimezone, requireUuid, requireVersion } from '../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

function optionalTextField(value: unknown, field: 'location' | 'description', maxLength: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > maxLength) throw new ApiError('WORKSHOP_INPUT_INVALID', 400, { field });
  return value.trim() || null;
}

async function loadCohort(cohortId: string, workspaceId: string, userId: string) {
  const result = await query(`select c.id::text, c.title, c.age_band as "ageBand", c.location, c.description, c.capacity, to_char(c.starts_on, 'YYYY-MM-DD') as "startsOn", case when c.ends_on is null then null else to_char(c.ends_on, 'YYYY-MM-DD') end as "endsOn", c.timezone, c.status, c.xmin::text as version, c.owner_id::text as "ownerId", au.display_name as "ownerName", c.owner_id = $3::uuid as "canManage" from cohort c join app_user au on au.id = c.owner_id where c.id = $1::uuid and c.workspace_id = $2::uuid`, [cohortId, workspaceId, userId]);
  if (result.rows[0]) return result.rows[0];
  const safe = await query(`
    select id, title, "ageBand", capacity,
           to_char("startsOn"::date, 'YYYY-MM-DD') as "startsOn",
           case when "endsOn" is null then null else to_char("endsOn"::date, 'YYYY-MM-DD') end as "endsOn",
           timezone, status,
           location, description, "ownerId", "ownerName"
      from eb_security.workspace_workshop_summary
     where id = $1
  `, [cohortId]);
  const row = safe.rows[0];
  return row ? { ...row, canManage: false, version: null } : null;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const cohort = await loadCohort(cohortId, workspaceId, auth.userId);
    if (!cohort) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
    if (!cohort.canManage) {
      const sessions = await query(`select id, "weekNumber", "startsAt", "endsAt", timezone, status from eb_security.workspace_workshop_session_summary where "cohortId" = $1 and status <> 'cancelled' order by "weekNumber"`, [cohortId]);
      return Response.json({
        workshop: {
          id: cohort.id,
          capacity: cohort.capacity,
          startsOn: cohort.startsOn,
          endsOn: cohort.endsOn,
          timezone: cohort.timezone,
          status: cohort.status,
          projection: 'team_summary',
        },
        sessions: sessions.rows,
        plans: [],
      });
    }
    const [sessions, plans, students] = await Promise.all([
      query(`select ws.id::text, ws.week_number as "weekNumber", ws.starts_at as "startsAt", ws.ends_at as "endsAt", ws.timezone, ws.status, ws.recording_consent_state as "recordingConsentState", ws.version, ce.recurrence_rule as "recurrenceRule", ce.recurrence_series_id::text as "recurrenceSeriesId" from workshop_session ws left join calendar_entry ce on ce.id = ws.calendar_entry_id where ws.cohort_id = $1::uuid and ws.status <> 'cancelled' order by ws.week_number`, [cohortId]),
      query(`select wp.id::text, wp.week_number as "weekNumber", wp.objective, wp.status, wp.xmin::text as version, wp.closed_at as "closedAt" from weekly_plan wp where wp.cohort_id = $1::uuid order by wp.week_number`, [cohortId]),
      query(`select count(*) filter (where status <> 'withdrawn')::int as count from eb_security.student_workshop_safe where cohort_id = $1::uuid`, [cohortId]),
    ]);
    return Response.json({ workshop: { ...cohort, studentCount: students.rows[0]?.count ?? 0 }, sessions: sessions.rows, plans: plans.rows });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['title', 'ageBand', 'location', 'description', 'capacity', 'startsOn', 'endsOn', 'timezone', 'status', 'version']);
    const version = requireVersion(body.version);
    const hasLocation = Object.prototype.hasOwnProperty.call(body, 'location');
    const hasDescription = Object.prototype.hasOwnProperty.call(body, 'description');
    const location = hasLocation ? optionalTextField(body.location, 'location', 240) : null;
    const description = hasDescription ? optionalTextField(body.description, 'description', 5000) : null;
    if (body.timezone !== undefined) requireIanaTimezone(body.timezone);
    if (body.status !== undefined && !['planned', 'active', 'completed', 'archived'].includes(String(body.status))) throw new ApiError('WORKSHOP_STATUS_INVALID', 400);
    const correlation = requestId(request);
    const result = await withTransaction(async (client) => {
      const ownership = await client.query('select 1 from cohort where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid', [cohortId, workspaceId, auth.userId]);
      if (!ownership.rows[0]) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      const replay = await client.query(`select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'workshop.updated', $4::uuid)::text as resource_id`, [workspaceId, auth.userId, correlation, cohortId]);
      if (replay.rows[0]?.resource_id) return loadCohort(cohortId, workspaceId, auth.userId);
      const updated = await client.query(`update cohort set title = coalesce($1, title), age_band = coalesce($2, age_band), location = case when $3::boolean then $4 else location end, description = case when $5::boolean then $6 else description end, capacity = coalesce($7::integer, capacity), starts_on = coalesce($8::date, starts_on), ends_on = case when $9::boolean then $10::date else ends_on end, timezone = coalesce($11, timezone), status = coalesce($12, status) where id = $13::uuid and workspace_id = $14::uuid and owner_id = $15::uuid and xmin::text = $16 returning id::text`, [typeof body.title === 'string' && body.title.trim() ? body.title.trim() : null, typeof body.ageBand === 'string' ? body.ageBand : null, hasLocation, location, hasDescription, description, Number.isInteger(Number(body.capacity)) ? Number(body.capacity) : null, typeof body.startsOn === 'string' ? body.startsOn : null, Object.prototype.hasOwnProperty.call(body, 'endsOn'), typeof body.endsOn === 'string' && body.endsOn ? body.endsOn : null, typeof body.timezone === 'string' ? body.timezone : null, typeof body.status === 'string' ? body.status : null, cohortId, workspaceId, auth.userId, version]);
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.updated', 'cohort', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, cohortId, ['title', 'ageBand', 'location', 'description', 'capacity', 'startsOn', 'endsOn', 'timezone', 'status'], correlation]);
      return loadCohort(cohortId, workspaceId, auth.userId);
    });
    return Response.json({ workshop: result });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const version = requireVersion(new URL(request.url).searchParams.get('version') ?? request.headers.get('if-match')?.replace(/^W\/?"|"$/g, ''));
    const correlation = requestId(request);
    const result = await withTransaction(async (client) => {
      const updated = await client.query(`update cohort set status = 'archived' where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid and xmin::text = $4 returning id::text, status, xmin::text as version`, [cohortId, workspaceId, auth.userId, version]);
      if (updated.rowCount !== 1) throw new ApiError('WORKSHOP_NOT_FOUND_OR_VERSION_CONFLICT', 409);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.archived', 'cohort', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, cohortId, ['status'], correlation]);
      return updated.rows[0];
    });
    return Response.json({ workshop: result });
  });
}
