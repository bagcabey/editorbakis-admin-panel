import { ApiError, correlationId, parseJson, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ eventId: string }> };

const VISIBILITIES = ['private', 'team_summary', 'workspace'] as const;
const STATUSES = ['planned', 'confirmed', 'completed', 'cancelled'] as const;
const PATCH_FIELDS = new Set(['version', 'title', 'description', 'startsAt', 'endsAt', 'timezone', 'visibility', 'recurrenceRule', 'recurrenceSeriesId', 'status', 'projectId', 'projectOperationId', 'workshopSessionId']);
const EXPLICIT_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
    const eventId = requireUuid((await context.params).eventId);
    const event = await loadEvent(eventId, workspaceId, auth.userId);
    if (!event) throw new ApiError('EVENT_NOT_FOUND', 404);
    return Response.json({ event });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const eventId = requireUuid((await context.params).eventId);
    const body = await parseJson(request);
    allowedFields(body);
    const version = expectedVersion(request, body);
    const correlation = correlationId(request);
    const visible = await query<{ id: string; ownerId: string | null }>(
      `select id, "ownerId" from eb_security.workspace_calendar_projection where id = $1::text`,
      [eventId],
    );
    if (visible.rows[0] && visible.rows[0].ownerId === null) throw new ApiError('CALENDAR_OWNER_REQUIRED', 403);
    const result = await withTransaction(async (client) => {
      const currentResult = await client.query(
        `select id::text, owner_id::text as "ownerId", project_id::text as "projectId", project_operation_id::text as "projectOperationId", workshop_session_id::text as "workshopSessionId", event_kind as "eventKind", title, description, starts_at as "startsAt", ends_at as "endsAt", timezone, visibility, recurrence_rule as "recurrenceRule", recurrence_series_id::text as "recurrenceSeriesId", status, version
           from calendar_entry
          where id = $1::uuid and workspace_id = $2::uuid
          for update`,
        [eventId, workspaceId],
      );
      const current = currentResult.rows[0];
      if (!current) throw new ApiError('EVENT_NOT_FOUND', 404);
      if (current.ownerId !== auth.userId) throw new ApiError('CALENDAR_OWNER_REQUIRED', 403);
      if (current.workshopSessionId) throw new ApiError('WORKSHOP_EVENT_ROUTE_REQUIRED', 400);
      if (current.version !== version) throw new ApiError('CALENDAR_VERSION_CONFLICT', 409, { currentVersion: current.version });

      const nextTitle = title(body.title, current.title);
      const nextDescription = description(body.description, current.description);
      const currentStartsAt = current.startsAt instanceof Date ? current.startsAt.toISOString() : String(current.startsAt);
      const currentEndsAt = current.endsAt instanceof Date ? current.endsAt.toISOString() : String(current.endsAt);
      const window = requireWindow(body.startsAt ?? currentStartsAt, body.endsAt ?? currentEndsAt);
      const nextTimezone = requireIanaTimezone(body.timezone ?? current.timezone);
      const nextVisibility = visibility(body.visibility, current.visibility);
      const nextStatus = status(body.status, current.status);
      const nextRecurrence = recurrence(body.recurrenceRule, current.recurrenceRule);
      const nextSeries = body.recurrenceSeriesId === undefined ? current.recurrenceSeriesId : body.recurrenceSeriesId === null ? null : requireUuid(body.recurrenceSeriesId, 'CALENDAR_RECURRENCE_ID_INVALID');
      const nextProjectId = body.projectId === undefined ? current.projectId : optionalUuid(body.projectId, 'CALENDAR_PROJECT_ID_INVALID');
      const nextProjectOperationId = body.projectOperationId === undefined ? current.projectOperationId : optionalUuid(body.projectOperationId, 'CALENDAR_PROJECT_OPERATION_ID_INVALID');
      const nextWorkshopSessionId = body.workshopSessionId === undefined ? current.workshopSessionId : optionalUuid(body.workshopSessionId, 'CALENDAR_WORKSHOP_SESSION_ID_INVALID');
      if (nextWorkshopSessionId && current.eventKind !== 'workshop') throw new ApiError('WORKSHOP_EVENT_KIND_REQUIRED', 400);
      await assertCalendarContext(client, workspaceId, nextProjectId, nextProjectOperationId, nextWorkshopSessionId);
      if (nextStatus !== 'cancelled') await assertNoOverlap(client, workspaceId, auth.userId, window.startsAt, window.endsAt, eventId);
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
        [nextTitle, nextDescription, window.startsAt, window.endsAt, nextTimezone, nextVisibility, nextRecurrence, nextSeries, nextStatus, nextProjectId, nextProjectOperationId, nextWorkshopSessionId, eventId, workspaceId, auth.userId, version],
      );
      if (updated.rowCount !== 1) throw new ApiError('CALENDAR_VERSION_CONFLICT', 409);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'calendar.updated', 'calendar_entry', $3::uuid, true, 'CALENDAR_OWNER', $4::text[], $5, $6, $7)`,
        [workspaceId, auth.userId, eventId, Object.keys(body).filter((field) => field !== 'version'), correlation, version, version + 1],
      );
      return updated.rows[0];
    });
    return new Response(JSON.stringify({ event: result }), { status: 200, headers: { 'content-type': 'application/json', etag: `"${result.version}"` } });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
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
