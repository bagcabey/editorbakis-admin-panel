import { createHash } from 'node:crypto';
import { ApiError, correlationId, parseJson, requirePermission, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ eventId: string }> };

const VISIBILITIES = ['private', 'team_summary', 'workspace'] as const;
const STATUSES = ['planned', 'confirmed', 'completed', 'cancelled'] as const;
const PATCH_FIELDS = new Set(['version', 'title', 'description', 'startsAt', 'endsAt', 'timezone', 'visibility', 'recurrenceRule', 'recurrenceSeriesId', 'status', 'projectId', 'projectOperationId', 'workshopSessionId', 'scope', 'seriesScope']);
const EXPLICIT_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SERIES_SCOPES = ['only-this', 'following', 'all'] as const;
type SeriesScope = typeof SERIES_SCOPES[number];

type CalendarRow = {
  id: string;
  ownerId: string;
  projectId: string | null;
  projectOperationId: string | null;
  workshopSessionId: string | null;
  eventKind: string;
  title: string;
  description: string | null;
  startsAt: Date | string;
  endsAt: Date | string;
  timezone: string;
  visibility: string;
  recurrenceRule: string | null;
  recurrenceSeriesId: string | null;
  status: string;
  version: number;
};

function requireUuid(value: unknown, code = 'CALENDAR_ID_INVALID'): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(code, 400);
  return value;
}

function requireIanaTimezone(value: unknown): string {
  const timezone = typeof value === 'string' ? value.trim() : '';
  if (!timezone || timezone.length > 100) throw new ApiError('CALENDAR_TIMEZONE_INVALID', 400);
  try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(); } catch { throw new ApiError('CALENDAR_TIMEZONE_INVALID', 400); }
  return timezone;
}

function requireWindow(startsAt: unknown, endsAt: unknown): { startsAt: string; endsAt: string } {
  if (typeof startsAt !== 'string' || !EXPLICIT_OFFSET.test(startsAt)) throw new ApiError('CALENDAR_STARTSAT_INVALID', 400);
  if (typeof endsAt !== 'string' || !EXPLICIT_OFFSET.test(endsAt)) throw new ApiError('CALENDAR_ENDSAT_INVALID', 400);
  const start = Date.parse(startsAt); const end = Date.parse(endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new ApiError('CALENDAR_TIME_RANGE_INVALID', 400);
  return { startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString() };
}

async function assertNoOverlap(client: { query: Function }, workspaceId: string, ownerId: string, startsAt: string, endsAt: string, excludedEventId: string): Promise<void> {
  await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`calendar:${workspaceId}:${ownerId}`]);
  const result = await client.query(
    `select id::text from calendar_entry
      where workspace_id = $1::uuid and owner_id = $2::uuid and status <> 'cancelled'
        and starts_at < $4::timestamptz and ends_at > $3::timestamptz and id <> $5::uuid limit 1`,
    [workspaceId, ownerId, startsAt, endsAt, excludedEventId],
  );
  if (result.rows[0]) throw new ApiError('CALENDAR_TIME_CONFLICT', 409, { conflictingEventId: result.rows[0].id });
}

function allowedFields(body: Record<string, unknown>): void {
  const unknown = Object.keys(body).filter((field) => !PATCH_FIELDS.has(field));
  if (unknown.length) throw new ApiError('CALENDAR_FIELDS_INVALID', 400, { fields: unknown });
}

function expectedVersion(request: Request, body: Record<string, unknown>): number {
  const header = request.headers.get('if-match')?.trim().replace(/^W\//, '').replace(/^"|"$/g, '');
  const version = Number(body.version ?? header);
  if (!Number.isInteger(version) || version < 1) throw new ApiError('VERSION_REQUIRED', 428);
  return version;
}

function title(value: unknown, fallback: string): string {
  if (value === undefined) return fallback;
  const next = typeof value === 'string' ? value.trim() : '';
  if (!next || next.length > 200) throw new ApiError('CALENDAR_TITLE_INVALID', 400);
  return next;
}

function description(value: unknown, fallback: string | null): string | null {
  if (value === undefined) return fallback;
  if (value === null) return null;
  if (typeof value !== 'string' || value.trim().length > 10_000) throw new ApiError('CALENDAR_DESCRIPTION_INVALID', 400);
  return value.trim() || null;
}

function recurrence(value: unknown, fallback: string | null): string | null {
  if (value === undefined) return fallback;
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > 1_000) throw new ApiError('CALENDAR_RECURRENCE_INVALID', 400);
  return value.trim();
}

function visibility(value: unknown, fallback: string): string {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !VISIBILITIES.includes(value as typeof VISIBILITIES[number])) throw new ApiError('CALENDAR_VISIBILITY_INVALID', 400);
  return value;
}

function status(value: unknown, fallback: string): string {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !STATUSES.includes(value as typeof STATUSES[number])) throw new ApiError('CALENDAR_STATUS_INVALID', 400);
  return value;
}

function optionalUuid(value: unknown, code: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requireUuid(value, code);
}

function seriesScope(body: Record<string, unknown>): SeriesScope {
  const scope = body.scope;
  const series = body.seriesScope;
  if (scope !== undefined && series !== undefined && scope !== series) throw new ApiError('CALENDAR_SERIES_SCOPE_CONFLICT', 400);
  const value = scope ?? series ?? 'only-this';
  if (typeof value !== 'string' || !SERIES_SCOPES.includes(value as SeriesScope)) throw new ApiError('CALENDAR_SERIES_SCOPE_INVALID', 400);
  return value as SeriesScope;
}

function idempotencyKey(request: Request): string | null {
  const value = request.headers.get('idempotency-key')?.trim() || null;
  if (value && value.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
  return value;
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalize(item)]),
    );
  }
  return value;
}

function requestHash(eventId: string, body: Record<string, unknown>): string {
  return createHash('sha256').update(JSON.stringify(canonicalize({ eventId, body }))).digest('hex');
}

function asIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function lockOwnerCalendar(client: { query: Function }, workspaceId: string, ownerId: string): Promise<unknown> {
  return client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`calendar:${workspaceId}:${ownerId}`]);
}

function nextSeriesWindow(
  row: CalendarRow,
  anchor: CalendarRow,
  anchorWindow: { startsAt: string; endsAt: string },
  hasWindowChange: boolean,
): { startsAt: string; endsAt: string } {
  if (!hasWindowChange) return { startsAt: asIso(row.startsAt), endsAt: asIso(row.endsAt) };
  const anchorStart = Date.parse(asIso(anchor.startsAt));
  const requestedStart = Date.parse(anchorWindow.startsAt);
  const duration = Date.parse(anchorWindow.endsAt) - requestedStart;
  const shiftedStart = Date.parse(asIso(row.startsAt)) + requestedStart - anchorStart;
  return {
    startsAt: new Date(shiftedStart).toISOString(),
    endsAt: new Date(shiftedStart + duration).toISOString(),
  };
}

async function assertSeriesNoOverlap(
  client: { query: Function },
  workspaceId: string,
  ownerId: string,
  proposed: Array<{ id: string; startsAt: string; endsAt: string; status: string }>,
): Promise<void> {
  await lockOwnerCalendar(client, workspaceId, ownerId);
  const active = proposed.filter((item) => item.status !== 'cancelled');
  for (let left = 0; left < active.length; left += 1) {
    for (let right = left + 1; right < active.length; right += 1) {
      if (active[left]!.startsAt < active[right]!.endsAt && active[left]!.endsAt > active[right]!.startsAt) {
        throw new ApiError('CALENDAR_TIME_CONFLICT', 409, { conflictingEventId: active[right]!.id });
      }
    }
  }
  const targetIds = proposed.map((item) => item.id);
  const existing = await client.query(
    `select id::text, starts_at as "startsAt", ends_at as "endsAt"
       from calendar_entry
      where workspace_id = $1::uuid
        and owner_id = $2::uuid
        and status <> 'cancelled'
        and not (id = any($3::uuid[]))`,
    [workspaceId, ownerId, targetIds],
  );
  for (const candidate of active) {
    const candidateStart = Date.parse(candidate.startsAt);
    const candidateEnd = Date.parse(candidate.endsAt);
    const conflict = existing.rows.find((item: { id: string; startsAt: Date | string; endsAt: Date | string }) => {
      const existingStart = Date.parse(asIso(item.startsAt));
      const existingEnd = Date.parse(asIso(item.endsAt));
      return candidateStart < existingEnd && candidateEnd > existingStart;
    });
    if (conflict) throw new ApiError('CALENDAR_TIME_CONFLICT', 409, { conflictingEventId: conflict.id });
  }
}

async function assertCalendarContext(
  client: { query: Function },
  workspaceId: string,
  projectId: string | null,
  projectOperationId: string | null,
  workshopSessionId: string | null,
): Promise<void> {
  const result = await client.query(
    `select eb_security.calendar_context_valid(
       $1::uuid, $2::uuid, $3::uuid, $4::uuid
     ) as allowed`,
    [workspaceId, projectId, projectOperationId, workshopSessionId],
  );
  if (!result.rows[0]?.allowed) throw new ApiError('CALENDAR_LINK_NOT_ALLOWED', 403);
}

async function loadEvent(eventId: string, workspaceId: string, userId: string, client?: { query: Function }) {
  const runner = client ?? { query };
  const result = await runner.query(
    `select id, title, "eventKind", "startsAt", "endsAt", timezone, status, version,
            "ownerId", "ownerName", ("ownerId" = $2::text) as "canManage", visibility,
            description, "recurrenceRule", "recurrenceSeriesId"
       from eb_security.workspace_calendar_projection
      where id = $1::text`,
    [eventId, userId],
  );
  return result.rows[0] ?? null;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'calendar.read.team_summary');
    const eventId = requireUuid((await context.params).eventId);
    const event = await loadEvent(eventId, workspaceId, auth.userId);
    if (!event) throw new ApiError('EVENT_NOT_FOUND', 404);
    return Response.json({ event });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'calendar.manage.own');
    const eventId = requireUuid((await context.params).eventId);
    const body = await parseJson(request);
    allowedFields(body);
    const version = expectedVersion(request, body);
    const scope = seriesScope(body);
    const key = idempotencyKey(request);
    if (scope !== 'only-this' && !key) throw new ApiError('IDEMPOTENCY_KEY_REQUIRED', 428);
    const correlation = correlationId(request);
    const hash = requestHash(eventId, body);
    const visible = await query<{ id: string; ownerId: string | null }>(
      `select id, "ownerId" from eb_security.workspace_calendar_projection where id = $1::text`,
      [eventId],
    );
    if (visible.rows[0] && visible.rows[0].ownerId === null) throw new ApiError('CALENDAR_OWNER_REQUIRED', 403);
    const result = await withTransaction(async (client) => {
      await lockOwnerCalendar(client, workspaceId, auth.userId);
      if (key) {
        await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`calendar-series-idempotency:${workspaceId}:${auth.userId}:${key}`]);
        const replay = await client.query<{ requestHash: string; responseStatus: number; responseBody: Record<string, unknown> }>(
          `select request_hash as "requestHash", response_status as "responseStatus", response_body as "responseBody"
             from calendar_series_update_operation
            where workspace_id = $1::uuid and actor_id = $2::uuid and idempotency_key = $3
            for update`,
          [workspaceId, auth.userId, key],
        );
        if (replay.rows[0]) {
          if (replay.rows[0].requestHash !== hash) throw new ApiError('IDEMPOTENCY_KEY_REUSED', 409);
          return { payload: replay.rows[0].responseBody, replayed: true };
        }
      }

      const currentResult = await client.query<CalendarRow>(
        `select id::text, owner_id::text as "ownerId", project_id::text as "projectId", project_operation_id::text as "projectOperationId", workshop_session_id::text as "workshopSessionId", event_kind as "eventKind", title, description, starts_at as "startsAt", ends_at as "endsAt", timezone, visibility, recurrence_rule as "recurrenceRule", recurrence_series_id::text as "recurrenceSeriesId", status, version
           from calendar_entry
          where id = $1::uuid and workspace_id = $2::uuid
          for update`,
        [eventId, workspaceId],
      );
      const current = currentResult.rows[0] as CalendarRow | undefined;
      if (!current) throw new ApiError('EVENT_NOT_FOUND', 404);
      if (current.ownerId !== auth.userId) throw new ApiError('CALENDAR_OWNER_REQUIRED', 403);
      if (current.workshopSessionId) throw new ApiError('WORKSHOP_EVENT_ROUTE_REQUIRED', 400);
      if (current.version !== version) throw new ApiError('CALENDAR_VERSION_CONFLICT', 409, { currentVersion: current.version });

      const nextTitle = title(body.title, current.title);
      const nextDescription = description(body.description, current.description);
      const currentStartsAt = asIso(current.startsAt);
      const currentEndsAt = asIso(current.endsAt);
      const window = requireWindow(body.startsAt ?? currentStartsAt, body.endsAt ?? currentEndsAt);
      const hasWindowChange = body.startsAt !== undefined || body.endsAt !== undefined;
      const nextTimezone = requireIanaTimezone(body.timezone ?? current.timezone);
      const nextVisibility = visibility(body.visibility, current.visibility);
      const nextStatus = status(body.status, current.status);
      const nextRecurrence = recurrence(body.recurrenceRule, current.recurrenceRule);
      const nextSeries = body.recurrenceSeriesId === undefined ? current.recurrenceSeriesId : body.recurrenceSeriesId === null ? null : requireUuid(body.recurrenceSeriesId, 'CALENDAR_RECURRENCE_ID_INVALID');
      const nextProjectId = body.projectId === undefined ? current.projectId : optionalUuid(body.projectId, 'CALENDAR_PROJECT_ID_INVALID');
      const nextProjectOperationId = body.projectOperationId === undefined ? current.projectOperationId : optionalUuid(body.projectOperationId, 'CALENDAR_PROJECT_OPERATION_ID_INVALID');
      const nextWorkshopSessionId = body.workshopSessionId === undefined ? current.workshopSessionId : optionalUuid(body.workshopSessionId, 'CALENDAR_WORKSHOP_SESSION_ID_INVALID');
      if (nextWorkshopSessionId && current.eventKind !== 'workshop') throw new ApiError('WORKSHOP_EVENT_KIND_REQUIRED', 400);
      if (scope !== 'only-this' && !current.recurrenceSeriesId) throw new ApiError('CALENDAR_SERIES_REQUIRED', 409);
      if (scope !== 'only-this' && nextSeries !== current.recurrenceSeriesId) throw new ApiError('CALENDAR_SERIES_ID_IMMUTABLE', 400);

      let targetRows: CalendarRow[] = [current];
      if (scope !== 'only-this') {
        await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`calendar-series:${workspaceId}:${auth.userId}:${current.recurrenceSeriesId}`]);
        const seriesResult = await client.query<CalendarRow>(
          `select id::text, owner_id::text as "ownerId", project_id::text as "projectId", project_operation_id::text as "projectOperationId", workshop_session_id::text as "workshopSessionId", event_kind as "eventKind", title, description, starts_at as "startsAt", ends_at as "endsAt", timezone, visibility, recurrence_rule as "recurrenceRule", recurrence_series_id::text as "recurrenceSeriesId", status, version
             from calendar_entry
            where workspace_id = $1::uuid
              and owner_id = $2::uuid
              and recurrence_series_id = $3::uuid
            order by starts_at asc, id asc
            for update`,
          [workspaceId, auth.userId, current.recurrenceSeriesId],
        );
        if (!seriesResult.rows.length) throw new ApiError('CALENDAR_SERIES_NOT_FOUND', 404);
        if (seriesResult.rows.some((row) => row.workshopSessionId || row.eventKind === 'workshop')) throw new ApiError('WORKSHOP_EVENT_ROUTE_REQUIRED', 400);
        targetRows = scope === 'all'
          ? seriesResult.rows
          : seriesResult.rows.filter((row) => {
            const rowStart = Date.parse(asIso(row.startsAt));
            const currentStart = Date.parse(currentStartsAt);
            return rowStart > currentStart || (rowStart === currentStart && row.id >= current.id);
          });
        if (!targetRows.some((row) => row.id === eventId)) throw new ApiError('CALENDAR_SERIES_ANCHOR_REQUIRED', 409);
      }

      await assertCalendarContext(client, workspaceId, nextProjectId, nextProjectOperationId, nextWorkshopSessionId);
      const proposed = targetRows.map((row) => {
        const nextWindow = nextSeriesWindow(row, current, window, hasWindowChange);
        return { id: row.id, startsAt: nextWindow.startsAt, endsAt: nextWindow.endsAt, status: nextStatus };
      });
      if (scope !== 'only-this' || hasWindowChange) {
        await assertSeriesNoOverlap(client, workspaceId, auth.userId, proposed);
      }

      const updatedRows: Record<string, unknown>[] = [];
      const changedFields = Array.from(new Set([
        ...Object.keys(body).filter((field) => !['version', 'scope', 'seriesScope'].includes(field)),
        ...(body.scope !== undefined || body.seriesScope !== undefined ? ['scope'] : []),
      ]));
      const action = scope === 'only-this' ? 'calendar.updated' : 'calendar.series.updated';
      for (let index = 0; index < targetRows.length; index += 1) {
        const row = targetRows[index]!;
        const proposedWindow = proposed[index]!;
        const updated = await client.query(
          `update calendar_entry
              set title = $1,
                  description = $2,
                  starts_at = $3::timestamptz,
                  ends_at = $4::timestamptz,
                  timezone = $5,
                  visibility = $6,
                  recurrence_rule = $7,
                  recurrence_series_id = $8::uuid,
                  status = $9,
                  project_id = $10::uuid,
                  project_operation_id = $11::uuid,
                  workshop_session_id = $12::uuid,
                  version = version + 1,
                  updated_at = now()
            where id = $13::uuid and workspace_id = $14::uuid and owner_id = $15::uuid and version = $16
            returning id::text, title, description, event_kind as "eventKind", starts_at as "startsAt", ends_at as "endsAt", timezone, status, version, owner_id::text as "ownerId", visibility, project_id::text as "projectId", project_operation_id::text as "projectOperationId", workshop_session_id::text as "workshopSessionId", recurrence_rule as "recurrenceRule", recurrence_series_id::text as "recurrenceSeriesId"`,
          [nextTitle, nextDescription, proposedWindow.startsAt, proposedWindow.endsAt, nextTimezone, nextVisibility, nextRecurrence, nextSeries, nextStatus, nextProjectId, nextProjectOperationId, nextWorkshopSessionId, row.id, workspaceId, auth.userId, row.version],
        );
        if (updated.rowCount !== 1) throw new ApiError('CALENDAR_VERSION_CONFLICT', 409);
        const next = updated.rows[0]!;
        updatedRows.push(next);
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, $3, 'calendar_entry', $4::uuid, true, 'CALENDAR_OWNER', $5::text[], $6, $7, $8)`,
          [workspaceId, auth.userId, action, row.id, changedFields, correlation, row.version, Number(next.version)],
        );
      }

      const payload = {
        event: updatedRows.find((row) => row.id === eventId),
        events: updatedRows,
        scope,
        updatedCount: updatedRows.length,
      };
      if (key) {
        await client.query(
          `insert into calendar_series_update_operation
             (workspace_id, actor_id, anchor_event_id, idempotency_key, request_hash, scope, affected_count, response_status, response_body)
           values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, 200, $8::jsonb)`,
          [workspaceId, auth.userId, eventId, key, hash, scope, updatedRows.length, JSON.stringify(payload)],
        );
      }
      return { payload, replayed: false };
    });
    const eventVersion = Number((result.payload.event as { version?: number } | undefined)?.version ?? 1);
    return new Response(JSON.stringify(result.payload), {
      status: 200,
      headers: {
        'content-type': 'application/json',
        etag: `"${eventVersion}"`,
        ...(result.replayed ? { 'idempotent-replay': 'true' } : {}),
      },
    });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'calendar.manage.own');
    const eventId = requireUuid((await context.params).eventId);
    let body: Record<string, unknown> = {};
    const rawBody = await request.text();
    if (rawBody.trim()) {
      try { body = JSON.parse(rawBody) as Record<string, unknown>; } catch { throw new ApiError('CALENDAR_INPUT_INVALID', 400); }
    }
    const version = expectedVersion(request, body);
    const correlation = correlationId(request);
    const result = await withTransaction(async (client) => {
      const currentResult = await client.query(
        `select id::text, owner_id::text as "ownerId", workshop_session_id::text as "workshopSessionId", version
           from calendar_entry where id = $1::uuid and workspace_id = $2::uuid for update`,
        [eventId, workspaceId],
      );
      const current = currentResult.rows[0];
      if (!current) throw new ApiError('EVENT_NOT_FOUND', 404);
      if (current.ownerId !== auth.userId) throw new ApiError('EVENT_NOT_FOUND', 404);
      if (current.workshopSessionId) throw new ApiError('WORKSHOP_EVENT_ROUTE_REQUIRED', 400);
      if (current.version !== version) throw new ApiError('CALENDAR_VERSION_CONFLICT', 409, { currentVersion: current.version });
      const updated = await client.query(
        `update calendar_entry set status = 'cancelled', version = version + 1, updated_at = now()
          where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid and version = $4
          returning id::text, status, version`,
        [eventId, workspaceId, auth.userId, version],
      );
      if (updated.rowCount !== 1) throw new ApiError('CALENDAR_VERSION_CONFLICT', 409);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'calendar.cancelled', 'calendar_entry', $3::uuid, true, 'CALENDAR_OWNER', $4::text[], $5, $6, $7)`,
        [workspaceId, auth.userId, eventId, ['status'], correlation, version, version + 1],
      );
      return updated.rows[0];
    });
    return Response.json({ event: result });
  });
}
