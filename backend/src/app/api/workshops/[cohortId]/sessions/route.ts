import { ApiError, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields, assertWorkshopNotArchived, busyCalendarKinds, optionalUuid, requestId, requireIanaTimezone, requireUuid, requireWindow } from '../../_shared.js';
import { loadWorkshopAccess, readsWorkshopDetail } from '../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

async function loadCohort(client: { query: Function }, cohortId: string, workspaceId: string) {
  const result = await client.query(`select id::text, title, owner_id::text as "ownerId", status::text as status, timezone, to_char(starts_on, 'YYYY-MM-DD') as "startsOn", case when ends_on is null then null else to_char(ends_on, 'YYYY-MM-DD') end as "endsOn" from cohort where id = $1::uuid and workspace_id = $2::uuid`, [cohortId, workspaceId]);
  return result.rows[0] ?? null;
}

async function assertNoConflict(client: { query: Function }, workspaceId: string, ownerId: string, startsAt: string, endsAt: string) {
  const result = await client.query(`select id::text from calendar_entry where workspace_id = $1::uuid and owner_id = $2::uuid and status <> 'cancelled' and event_kind = any($3::text[]) and starts_at < $4::timestamptz and ends_at > $5::timestamptz limit 1`, [workspaceId, ownerId, busyCalendarKinds, endsAt, startsAt]);
  if (result.rows[0]) throw new ApiError('CALENDAR_CONFLICT', 409);
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const cohort = await loadCohort({ query }, cohortId, workspaceId);
    if (!cohort) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
    const access = await loadWorkshopAccess(query, cohortId, workspaceId, auth.userId);
    if (!access) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
    const result = await query(`select ws.id::text, ws.week_number as "weekNumber", ws.starts_at as "startsAt", ws.ends_at as "endsAt", ws.timezone, ws.status, ws.version, ws.recording_consent_state as "recordingConsentState", ws.cohort_id::text as "cohortId", ce.recurrence_rule as "recurrenceRule", ce.recurrence_series_id::text as "recurrenceSeriesId" from workshop_session ws left join calendar_entry ce on ce.id = ws.calendar_entry_id where ws.cohort_id = $1::uuid and ws.status <> 'cancelled' order by ws.week_number`, [cohortId]);
    if (!readsWorkshopDetail(access)) return Response.json({ sessions: result.rows.map((row) => ({ id: row.id, weekNumber: row.weekNumber, startsAt: row.startsAt, endsAt: row.endsAt, timezone: row.timezone, status: row.status, projection: 'team_summary' })) });
    return Response.json({ sessions: result.rows });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['id', 'weekNumber', 'startsAt', 'endsAt', 'timezone', 'recurrenceSeriesId']);
    const weekNumber = Number(body.weekNumber);
    if (!Number.isInteger(weekNumber) || weekNumber < 1) throw new ApiError('SESSION_INPUT_INVALID', 400);
    const window = requireWindow(body.startsAt, body.endsAt);
    const timezone = requireIanaTimezone(body.timezone ?? 'Europe/Istanbul');
    const sessionId = body.id === undefined ? crypto.randomUUID() : requireUuid(body.id, 'SESSION_ID_INVALID');
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ?? requestId(request);
    const result = await withTransaction(async (client) => {
      const cohort = await loadCohort(client, cohortId, workspaceId);
      if (!cohort) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
      if (cohort.ownerId !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      assertWorkshopNotArchived(cohort.status);
      if (idempotency) await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [idempotency]);
      const replay = await client.query<{ resource_id: string | null }>(`select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'session.created')::text as resource_id`, [workspaceId, auth.userId, correlation]);
      if (replay.rows[0]?.resource_id) return { id: replay.rows[0].resource_id, weekNumber, startsAt: window.startsAt, endsAt: window.endsAt, timezone, replayed: true };
      const existingWeek = await client.query(`select id::text from workshop_session where cohort_id = $1::uuid and week_number = $2`, [cohortId, weekNumber]);
      if (existingWeek.rows[0]) throw new ApiError('SESSION_WEEK_ALREADY_EXISTS', 409);
      await assertNoConflict(client, workspaceId, auth.userId, window.startsAt, window.endsAt);
      const seriesId = optionalUuid(body.recurrenceSeriesId, 'RECURRENCE_ID_INVALID') ?? crypto.randomUUID();
      await client.query('insert into workshop_session (id, cohort_id, week_number, starts_at, ends_at, timezone) values ($1::uuid, $2::uuid, $3, $4::timestamptz, $5::timestamptz, $6)', [sessionId, cohortId, weekNumber, window.startsAt, window.endsAt, timezone]);
      const calendar = await client.query<{ id: string }>('insert into calendar_entry (workspace_id, owner_id, workshop_session_id, event_kind, visibility, title, starts_at, ends_at, timezone, recurrence_series_id) values ($1::uuid, $2::uuid, $3::uuid, \'workshop\', \'team_summary\', $4, $5::timestamptz, $6::timestamptz, $7, $8::uuid) returning id::text', [workspaceId, auth.userId, sessionId, `Atölye oturumu · Hafta ${weekNumber}`, window.startsAt, window.endsAt, timezone, seriesId]);
      await client.query('update workshop_session set calendar_entry_id = $1::uuid where id = $2::uuid', [calendar.rows[0]!.id, sessionId]);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'session.created', 'workshop_session', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, sessionId, ['weekNumber', 'startsAt', 'endsAt', 'timezone', 'recurrenceSeriesId'], correlation]);
      return { id: sessionId, weekNumber, startsAt: window.startsAt, endsAt: window.endsAt, timezone, replayed: false };
    });
    return Response.json({ session: result }, { status: result.replayed ? 200 : 201, ...(result.replayed ? { headers: { 'idempotent-replay': 'true' } } : {}) });
  });
}
