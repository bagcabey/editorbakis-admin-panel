import { ApiError, correlationId, parseJson, requirePermission, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';

export const dynamic = 'force-dynamic';

const EVENT_KINDS = ['work', 'workshop', 'meeting', 'delivery', 'blocked'] as const;
const VISIBILITIES = ['private', 'team_summary', 'workspace'] as const;
const STATUSES = ['planned', 'confirmed', 'completed', 'cancelled'] as const;
const EXPLICIT_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type EventKind = typeof EVENT_KINDS[number];
type Visibility = typeof VISIBILITIES[number];
type EventStatus = typeof STATUSES[number];

function requireUuid(value: unknown, code = 'CALENDAR_ID_INVALID'): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(code, 400);
  return value;
}

function requireIanaTimezone(value: unknown): string {
  const timezone = typeof value === 'string' ? value.trim() : '';
  if (!timezone || timezone.length > 100) throw new ApiError('CALENDAR_TIMEZONE_INVALID', 400);
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format();
  } catch {
    throw new ApiError('CALENDAR_TIMEZONE_INVALID', 400);
  }
  return timezone;
}

function requireWindow(startsAt: unknown, endsAt: unknown): { startsAt: string; endsAt: string } {
  if (typeof startsAt !== 'string' || !EXPLICIT_OFFSET.test(startsAt)) throw new ApiError('CALENDAR_STARTSAT_INVALID', 400);
  if (typeof endsAt !== 'string' || !EXPLICIT_OFFSET.test(endsAt)) throw new ApiError('CALENDAR_ENDSAT_INVALID', 400);
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) throw new ApiError('CALENDAR_TIME_RANGE_INVALID', 400);
  if (end <= start) throw new ApiError('CALENDAR_TIME_RANGE_INVALID', 400);
  return { startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString() };
}

function requireInstant(value: unknown, code: string): string {
  if (typeof value !== 'string' || !EXPLICIT_OFFSET.test(value)) throw new ApiError(code, 400);
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) throw new ApiError(code, 400);
  return new Date(timestamp).toISOString();
}

function optionalUuid(value: unknown, code: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requireUuid(value, code);
}

function requiredTitle(value: unknown): string {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title || title.length > 200) throw new ApiError('CALENDAR_TITLE_INVALID', 400);
  return title;
}

function optionalDescription(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.trim().length > 10_000) throw new ApiError('CALENDAR_DESCRIPTION_INVALID', 400);
  return value.trim() || null;
}

function eventKind(value: unknown, workshopSessionId: string | null): EventKind {
  if (typeof value !== 'string' || !EVENT_KINDS.includes(value as EventKind)) throw new ApiError('CALENDAR_EVENT_KIND_INVALID', 400);
  if (value === 'workshop' && !workshopSessionId) throw new ApiError('WORKSHOP_SESSION_REQUIRED', 400);
  if (value !== 'workshop' && workshopSessionId) throw new ApiError('WORKSHOP_EVENT_KIND_REQUIRED', 400);
  return value as EventKind;
}

function visibility(value: unknown): Visibility {
  if (typeof value !== 'string' || !VISIBILITIES.includes(value as Visibility)) throw new ApiError('CALENDAR_VISIBILITY_INVALID', 400);
  return value as Visibility;
}

function status(value: unknown): EventStatus {
  if (typeof value !== 'string' || !STATUSES.includes(value as EventStatus)) throw new ApiError('CALENDAR_STATUS_INVALID', 400);
  return value as EventStatus;
}

function optionalRecurrence(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > 1_000) throw new ApiError('CALENDAR_RECURRENCE_INVALID', 400);
  return value.trim();
}

function allowedFields(body: Record<string, unknown>, fields: string[]): void {
  const unknown = Object.keys(body).filter((field) => !fields.includes(field));
  if (unknown.length) throw new ApiError('CALENDAR_FIELDS_INVALID', 400, { fields: unknown });
}

function expectedVersion(request: Request, body: Record<string, unknown>): number {
  const header = request.headers.get('if-match')?.trim().replace(/^W\//, '').replace(/^"|"$/g, '');
  const raw = body.version ?? header;
  const version = Number(raw);
  if (!Number.isInteger(version) || version < 1) throw new ApiError('VERSION_REQUIRED', 428);
  return version;
}

function projectionSql(): string {
  return `
    select id, title, "eventKind", "startsAt", "endsAt", timezone, status,
           version, "ownerId", "ownerName", description, visibility,
           "recurrenceRule", "recurrenceSeriesId"
      from eb_security.workspace_calendar_projection
     where ($1::timestamptz is null or "endsAt" > $1::timestamptz)
       and ($2::timestamptz is null or "startsAt" < $2::timestamptz)
     order by "startsAt"`;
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

async function assertNoOverlap(
  client: { query: Function },
  workspaceId: string,
  ownerId: string,
  startsAt: string,
  endsAt: string,
  excludedEventId: string | null = null,
): Promise<void> {
  // The advisory lock makes the check and insert/update one scheduling decision per editor.
  await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`calendar:${workspaceId}:${ownerId}`]);
  const result = await client.query(
    `select id::text
       from calendar_entry
      where workspace_id = $1::uuid
        and owner_id = $2::uuid
        and status <> 'cancelled'
        and starts_at < $4::timestamptz
        and ends_at > $3::timestamptz
        and ($5::uuid is null or id <> $5::uuid)
      limit 1`,
    [workspaceId, ownerId, startsAt, endsAt, excludedEventId],
  );
  if (result.rows[0]) throw new ApiError('CALENDAR_TIME_CONFLICT', 409, { conflictingEventId: result.rows[0].id });
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'calendar.read.team_summary');
    const url = new URL(request.url);
    const fromRaw = url.searchParams.get('from');
    const toRaw = url.searchParams.get('to');
    const from = fromRaw ? requireInstant(fromRaw, 'CALENDAR_FROM_INVALID') : null;
    const to = toRaw ? requireInstant(toRaw, 'CALENDAR_TO_INVALID') : null;
    if (from && to && Date.parse(to) <= Date.parse(from)) throw new ApiError('CALENDAR_FILTER_RANGE_INVALID', 400);
    const result = await query(projectionSql(), [from, to]);
    return Response.json({ events: result.rows });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'calendar.manage.own');
    const body = await parseJson(request);
    allowedFields(body, ['id', 'title', 'description', 'projectId', 'projectOperationId', 'workshopSessionId', 'startsAt', 'endsAt', 'eventKind', 'visibility', 'timezone', 'recurrenceRule', 'recurrenceSeriesId']);
    const title = requiredTitle(body.title);
    const window = requireWindow(body.startsAt, body.endsAt);
    const sharedVisibility = visibility(body.visibility ?? 'team_summary');
    const timezone = requireIanaTimezone(body.timezone ?? 'Europe/Istanbul');
    const projectId = optionalUuid(body.projectId, 'CALENDAR_PROJECT_ID_INVALID');
    const projectOperationId = optionalUuid(body.projectOperationId, 'CALENDAR_PROJECT_OPERATION_ID_INVALID');
    const workshopSessionId = optionalUuid(body.workshopSessionId, 'CALENDAR_WORKSHOP_SESSION_ID_INVALID');
    const kind = eventKind(body.eventKind ?? 'work', workshopSessionId);
    const description = optionalDescription(body.description);
    const recurrenceRule = optionalRecurrence(body.recurrenceRule);
    const recurrenceSeriesId = optionalUuid(body.recurrenceSeriesId, 'CALENDAR_RECURRENCE_ID_INVALID');
    const eventId = body.id === undefined ? crypto.randomUUID() : requireUuid(body.id);
    const correlation = correlationId(request);
    const result = await withTransaction(async (client) => {
      const replay = await client.query(
        `select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'calendar.created')::text as resource_id`,
        [workspaceId, auth.userId, correlation],
      );
      if (replay.rows[0]?.resource_id) {
        const existing = await client.query(`select id::text, title, description, event_kind as "eventKind", starts_at as "startsAt", ends_at as "endsAt", timezone, status, version, owner_id::text as "ownerId", visibility from calendar_entry where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid`, [replay.rows[0].resource_id, workspaceId, auth.userId]);
        if (existing.rows[0]) return existing.rows[0];
      }
      await assertCalendarContext(client, workspaceId, projectId, projectOperationId, workshopSessionId);
      await assertNoOverlap(client, workspaceId, auth.userId, window.startsAt, window.endsAt);
      const row = await client.query(
        `insert into calendar_entry
          (id, workspace_id, owner_id, project_id, project_operation_id, workshop_session_id, event_kind, visibility, title, description, starts_at, ends_at, timezone, recurrence_rule, recurrence_series_id)
         values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7, $8, $9, $10, $11::timestamptz, $12::timestamptz, $13, $14, $15::uuid)
         returning id::text, title, description, event_kind as "eventKind", starts_at as "startsAt", ends_at as "endsAt", timezone, status, version, owner_id::text as "ownerId", visibility, project_id::text as "projectId", project_operation_id::text as "projectOperationId", workshop_session_id::text as "workshopSessionId", recurrence_rule as "recurrenceRule", recurrence_series_id::text as "recurrenceSeriesId"`,
        [eventId, workspaceId, auth.userId, projectId, projectOperationId, workshopSessionId, kind, sharedVisibility, title, description, window.startsAt, window.endsAt, timezone, recurrenceRule, recurrenceSeriesId],
      );
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'calendar.created', 'calendar_entry', $3::uuid, true, 'CALENDAR_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, eventId, ['title', 'description', 'eventKind', 'startsAt', 'endsAt', 'timezone', 'visibility', 'projectId', 'projectOperationId', 'workshopSessionId', 'recurrenceRule'], correlation]);
      return row.rows[0];
    });
    return Response.json({ event: result }, { status: 201 });
  });
}
