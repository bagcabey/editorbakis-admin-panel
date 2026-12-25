import { ApiError, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields, assertSessionStatusTransition, busyCalendarKinds, requestId, requireIanaTimezone, requireUuid, requireVersion, requireWindow } from '../../_shared.js';
import { loadWorkshopAccess, readsWorkshopDetail } from '../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ sessionId: string }> };

function overlaps(startA: string, endA: string, startB: string, endB: string) {
  return Date.parse(startA) < Date.parse(endB) && Date.parse(startB) < Date.parse(endA);
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const sessionId = requireUuid((await context.params).sessionId, 'SESSION_ID_INVALID');
    const result = await query(`select ws.id::text, ws.cohort_id::text as "cohortId", c.title, c.owner_id::text as "ownerId", ws.week_number as "weekNumber", ws.starts_at as "startsAt", ws.ends_at as "endsAt", ws.timezone, ws.status, ws.version, ws.recording_consent_state as "recordingConsentState", ce.recurrence_rule as "recurrenceRule", ce.recurrence_series_id::text as "recurrenceSeriesId" from workshop_session ws join cohort c on c.id = ws.cohort_id left join calendar_entry ce on ce.id = ws.calendar_entry_id where ws.id = $1::uuid and c.workspace_id = $2::uuid`, [sessionId, workspaceId]);
    const row = result.rows[0];
    if (!row) throw new ApiError('SESSION_NOT_FOUND', 404);
    const access = await loadWorkshopAccess(query, row.cohortId, workspaceId, auth.userId);
    if (!access) throw new ApiError('SESSION_NOT_FOUND', 404);
    if (!readsWorkshopDetail(access)) return Response.json({ session: { id: row.id, cohortId: row.cohortId, weekNumber: row.weekNumber, startsAt: row.startsAt, endsAt: row.endsAt, timezone: row.timezone, status: row.status, projection: 'team_summary' } });
    return Response.json({ session: row });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const sessionId = requireUuid((await context.params).sessionId, 'SESSION_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['startsAt', 'endsAt', 'timezone', 'scope', 'status', 'version']);
    const version = requireVersion(body.version);
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ?? requestId(request);
    const result = await withTransaction(async (client) => {
      if (idempotency) await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [idempotency]);
      const replay = await client.query(`select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'session.rescheduled', $4::uuid)::text as resource_id`, [workspaceId, auth.userId, correlation, sessionId]);
      if (replay.rows[0]?.resource_id) return { sessionIds: [sessionId], replayed: true };
      const current = await client.query(`select ws.id::text, ws.cohort_id::text as "cohortId", ws.week_number as "weekNumber", ws.starts_at::text as "startsAt", ws.ends_at::text as "endsAt", ws.timezone, ws.status, ws.version, c.owner_id::text as "ownerId", c.title, to_char(c.starts_on, 'YYYY-MM-DD') as "startsOn", case when c.ends_on is null then null else to_char(c.ends_on, 'YYYY-MM-DD') end as "endsOn", ce.id::text as "calendarId", ce.recurrence_series_id::text as "seriesId" from workshop_session ws join cohort c on c.id = ws.cohort_id left join calendar_entry ce on ce.id = ws.calendar_entry_id where ws.id = $1::uuid and c.workspace_id = $2::uuid for update`, [sessionId, workspaceId]);
      const target = current.rows[0];
      if (!target) throw new ApiError('SESSION_NOT_FOUND', 404);
      if (target.ownerId !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      if (String(target.version) !== String(version)) throw new ApiError('VERSION_CONFLICT', 409);
      if (body.status !== undefined) {
        if (typeof body.status !== 'string' || !['planned', 'ready', 'in_progress', 'completed', 'cancelled'].includes(body.status)) throw new ApiError('SESSION_STATUS_INVALID', 400);
        assertSessionStatusTransition(target.status, body.status);
        if (body.status === 'cancelled') {
          const updated = await client.query(`update workshop_session set status = 'cancelled', version = version + 1 where id = $1::uuid and version::text = $2 returning id::text, status, version`, [sessionId, version]);
          if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
          await client.query(`update calendar_entry set status = 'cancelled', version = version + 1 where id = $1::uuid`, [target.calendarId]);
          await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'session.cancelled', 'workshop_session', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, sessionId, ['status'], correlation]);
          return { sessionIds: [sessionId], replayed: false };
        }
      }
      if (body.startsAt === undefined || body.endsAt === undefined || body.scope === undefined) throw new ApiError('RESCHEDULE_SCOPE_REQUIRED', 409);
      if (body.scope !== 'only_this_session' && body.scope !== 'this_and_following') throw new ApiError('RESCHEDULE_SCOPE_REQUIRED', 409);
      const window = requireWindow(body.startsAt, body.endsAt);
      const timezone = requireIanaTimezone(body.timezone ?? target.timezone);
      const targetStart = Date.parse(target.startsAt);
      const delta = Date.parse(window.startsAt) - targetStart;
      const sessions = await client.query(`select ws.id::text, ws.week_number as "weekNumber", ws.starts_at::text as "startsAt", ws.ends_at::text as "endsAt", ws.timezone, ws.version, ws.calendar_entry_id::text as "calendarId", ce.recurrence_series_id::text as "seriesId" from workshop_session ws left join calendar_entry ce on ce.id = ws.calendar_entry_id where ws.cohort_id = $1::uuid and ws.status not in ('completed', 'cancelled') and ws.week_number >= $2 ${target.seriesId ? 'and ce.recurrence_series_id = $3::uuid' : ''} order by ws.week_number for update`, target.seriesId ? [target.cohortId, target.weekNumber, target.seriesId] : [target.cohortId, target.weekNumber]);
      const affected = body.scope === 'only_this_session' ? sessions.rows.filter((row) => row.id === sessionId) : sessions.rows;
      const affectedIds = affected.map((row) => row.id);
      const proposals = affected.map((row) => row.id === sessionId ? { ...row, newStartsAt: window.startsAt, newEndsAt: window.endsAt, newTimezone: timezone } : { ...row, newStartsAt: new Date(Date.parse(row.startsAt) + delta).toISOString(), newEndsAt: new Date(Date.parse(row.endsAt) + delta).toISOString(), newTimezone: timezone });
      const existing = await client.query(`select id::text, starts_at::text as "startsAt", ends_at::text as "endsAt" from calendar_entry where workspace_id = $1::uuid and owner_id = $2::uuid and status <> 'cancelled' and event_kind = any($3::text[]) and id <> all($4::uuid[])`, [workspaceId, auth.userId, busyCalendarKinds, proposals.map((row) => row.calendarId).filter(Boolean)]);
      for (const proposal of proposals) {
        for (const event of existing.rows) if (overlaps(proposal.newStartsAt, proposal.newEndsAt, event.startsAt, event.endsAt)) throw new ApiError('CALENDAR_CONFLICT', 409);
        for (const other of proposals) if (other.id !== proposal.id && overlaps(proposal.newStartsAt, proposal.newEndsAt, other.newStartsAt, other.newEndsAt)) throw new ApiError('CALENDAR_CONFLICT', 409);
      }
      for (const proposal of proposals) {
        const updated = await client.query(`update workshop_session set starts_at = $1::timestamptz, ends_at = $2::timestamptz, timezone = $3, version = version + 1 where id = $4::uuid and version::text = $5`, [proposal.newStartsAt, proposal.newEndsAt, proposal.newTimezone, proposal.id, proposal.id === sessionId ? version : proposal.version]);
        if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
        await client.query(`update calendar_entry set starts_at = $1::timestamptz, ends_at = $2::timestamptz, timezone = $3, version = version + 1 where id = $4::uuid`, [proposal.newStartsAt, proposal.newEndsAt, proposal.newTimezone, proposal.calendarId]);
      }
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'session.rescheduled', 'workshop_session', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, sessionId, ['startsAt', 'endsAt', 'timezone', 'scope'], correlation]);
      return { sessionIds: affectedIds, replayed: false };
    });
    return Response.json({ session: result }, { ...(result.replayed ? { headers: { 'idempotent-replay': 'true' } } : {}) });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const sessionId = requireUuid((await context.params).sessionId, 'SESSION_ID_INVALID');
    const version = requireVersion(new URL(request.url).searchParams.get('version') ?? request.headers.get('if-match')?.replace(/^W\/?"|"$/g, ''));
    const result = await withTransaction(async (client) => {
      const updated = await client.query(`update workshop_session ws set status = 'cancelled', version = version + 1 from cohort c where ws.id = $1::uuid and ws.cohort_id = c.id and c.workspace_id = $2::uuid and c.owner_id = $3::uuid and ws.version::text = $4 returning ws.id::text, ws.status, ws.version, ws.calendar_entry_id::text as "calendarId"`, [sessionId, workspaceId, auth.userId, version]);
      if (updated.rowCount !== 1) throw new ApiError('SESSION_NOT_FOUND_OR_VERSION_CONFLICT', 409);
      await client.query('update calendar_entry set status = \'cancelled\', version = version + 1 where id = $1::uuid', [updated.rows[0].calendarId]);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'session.cancelled', 'workshop_session', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, sessionId, ['status'], requestId(request)]);
      return updated.rows[0];
    });
    return Response.json({ session: result });
  });
}
