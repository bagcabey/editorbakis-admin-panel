import { ApiError, parseJson, requirePermission, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields, requestId, requireIanaTimezone, requireUuid, requireVersion } from '../_shared.js';
import { loadWorkshopAccess, readsWorkshopDetail } from '../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

type WorkshopCatalogRow = {
  id: string;
  code: string;
  canonical_name: string;
  domain: string;
  item_kind: string;
  data_class: string;
};

function normalizeWorkshopServiceCodes(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 10) throw new ApiError('WORKSHOP_SERVICE_INVALID', 400);
  const codes = value.map((item) => typeof item === 'string' ? item.trim() : '').filter(Boolean);
  if (codes.length !== value.length || new Set(codes).size !== codes.length || codes.some((code) => !/^education\.[a-z0-9]+(?:[._-][a-z0-9]+)+$/.test(code))) {
    throw new ApiError('WORKSHOP_SERVICE_INVALID', 400);
  }
  return codes;
}

async function loadWorkshopServices(client: { query: <T = unknown>(text: string, values?: unknown[]) => Promise<{ rows: T[] }> }, serviceCodes: string[]): Promise<WorkshopCatalogRow[]> {
  const result = await client.query<WorkshopCatalogRow>(
    `select id::text, code, canonical_name, domain, item_kind, data_class::text
       from service_catalog_item
      where active = true and publicly_selectable = true and code = any($1::text[])`,
    [serviceCodes],
  );
  if (result.rows.length !== serviceCodes.length || result.rows.some((item) => item.domain !== 'education' || item.item_kind !== 'education_program')) {
    throw new ApiError('WORKSHOP_SERVICE_INVALID', 400);
  }
  return serviceCodes.map((code) => result.rows.find((item) => item.code === code)!);
}

async function loadWorkshopServiceSummary(cohortId: string) {
  const result = await query(`select sci.code, coalesce(cs.catalog_snapshot->>'name', sci.canonical_name) as name from cohort_service cs join service_catalog_item sci on sci.id = cs.catalog_item_id where cs.cohort_id = $1::uuid and cs.status = 'active' order by sci.sort_order, sci.canonical_name`, [cohortId]);
  return result.rows;
}

function optionalTextField(value: unknown, field: 'location' | 'description', maxLength: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > maxLength) throw new ApiError('WORKSHOP_INPUT_INVALID', 400, { field });
  return value.trim() || null;
}

async function loadCohort(cohortId: string, workspaceId: string, userId: string) {
  const result = await query(`select c.id::text, c.title, c.age_band as "ageBand", c.location, c.description, c.capacity, to_char(c.starts_on, 'YYYY-MM-DD') as "startsOn", case when c.ends_on is null then null else to_char(c.ends_on, 'YYYY-MM-DD') end as "endsOn", c.timezone, c.status, c.version, c.owner_id::text as "ownerId", au.display_name as "ownerName", coalesce((select jsonb_agg(jsonb_build_object('code', sci.code, 'name', coalesce(cs.catalog_snapshot->>'name', sci.canonical_name)) order by sci.sort_order, sci.canonical_name) from cohort_service cs join service_catalog_item sci on sci.id = cs.catalog_item_id where cs.cohort_id = c.id and cs.status = 'active'), '[]'::jsonb) as services, c.owner_id = $3::uuid as "canManage" from cohort c join app_user au on au.id = c.owner_id where c.id = $1::uuid and c.workspace_id = $2::uuid`, [cohortId, workspaceId, userId]);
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
  return row ? { ...row, services: await loadWorkshopServiceSummary(cohortId), canManage: false, version: null } : null;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'workshop.read.summary');
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const cohort = await loadCohort(cohortId, workspaceId, auth.userId);
    if (!cohort) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
    const access = await loadWorkshopAccess(query, cohortId, workspaceId, auth.userId);
    if (!access || !readsWorkshopDetail(access)) {
      const sessions = await query(`select id, "weekNumber", "startsAt", "endsAt", timezone, status from eb_security.workspace_workshop_session_summary where "cohortId" = $1 and status <> 'cancelled' order by "weekNumber"`, [cohortId]);
      return Response.json({
        workshop: {
          id: cohort.id,
          capacity: cohort.capacity,
          startsOn: cohort.startsOn,
          endsOn: cohort.endsOn,
          timezone: cohort.timezone,
          status: cohort.status,
          services: cohort.services ?? [],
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
    return Response.json({ workshop: { ...cohort, canView: true, studentCount: students.rows[0]?.count ?? 0 }, sessions: sessions.rows, plans: plans.rows });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'workshop.manage.own');
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['title', 'ageBand', 'location', 'description', 'capacity', 'startsOn', 'endsOn', 'timezone', 'status', 'version', 'serviceCodes']);
    const version = requireVersion(body.version);
    const hasLocation = Object.prototype.hasOwnProperty.call(body, 'location');
    const hasDescription = Object.prototype.hasOwnProperty.call(body, 'description');
    const hasServices = Object.prototype.hasOwnProperty.call(body, 'serviceCodes');
    const serviceCodes = hasServices ? normalizeWorkshopServiceCodes(body.serviceCodes) : null;
    const location = hasLocation ? optionalTextField(body.location, 'location', 240) : null;
    const description = hasDescription ? optionalTextField(body.description, 'description', 5000) : null;
    if (body.timezone !== undefined) requireIanaTimezone(body.timezone);
    if (body.status !== undefined && !['planned', 'active', 'completed', 'archived'].includes(String(body.status))) throw new ApiError('WORKSHOP_STATUS_INVALID', 400);
    const correlation = requestId(request);
    const result = await withTransaction(async (client) => {
      const ownership = await client.query<{ status: string; version: number }>('select status::text, version from cohort where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid', [cohortId, workspaceId, auth.userId]);
      if (!ownership.rows[0]) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      if (ownership.rows[0].status === 'archived') throw new ApiError('WORKSHOP_ARCHIVED', 409);
      if (body.status === 'archived') throw new ApiError('WORKSHOP_ARCHIVE_USE_ACTION', 409);
      const catalog = serviceCodes ? await loadWorkshopServices(client, serviceCodes) : null;
      const replay = await client.query(`select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'workshop.updated', $4::uuid)::text as resource_id`, [workspaceId, auth.userId, correlation, cohortId]);
      if (replay.rows[0]?.resource_id) return loadCohort(cohortId, workspaceId, auth.userId);
      const updated = await client.query<{ id: string; version: number }>(`update cohort set title = coalesce($1, title), age_band = coalesce($2, age_band), location = case when $3::boolean then $4 else location end, description = case when $5::boolean then $6 else description end, capacity = coalesce($7::integer, capacity), starts_on = coalesce($8::date, starts_on), ends_on = case when $9::boolean then $10::date else ends_on end, timezone = coalesce($11, timezone), status = coalesce($12, status), version = version + 1, updated_at = now() where id = $13::uuid and workspace_id = $14::uuid and owner_id = $15::uuid and status <> 'archived' and version = $16 returning id::text, version`, [typeof body.title === 'string' && body.title.trim() ? body.title.trim() : null, typeof body.ageBand === 'string' ? body.ageBand : null, hasLocation, location, hasDescription, description, Number.isInteger(Number(body.capacity)) ? Number(body.capacity) : null, typeof body.startsOn === 'string' ? body.startsOn : null, Object.prototype.hasOwnProperty.call(body, 'endsOn'), typeof body.endsOn === 'string' && body.endsOn ? body.endsOn : null, typeof body.timezone === 'string' ? body.timezone : null, typeof body.status === 'string' ? body.status : null, cohortId, workspaceId, auth.userId, version]);
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      if (catalog) {
        await client.query('delete from cohort_service where cohort_id = $1::uuid', [cohortId]);
        for (const item of catalog) {
          await client.query(
            `insert into cohort_service (cohort_id, catalog_item_id, catalog_snapshot)
             values ($1::uuid, $2::uuid, $3::jsonb)`,
            [cohortId, item.id, JSON.stringify({ code: item.code, name: item.canonical_name, domain: item.domain, kind: item.item_kind, dataClass: item.data_class })],
          );
        }
      }
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.updated', 'cohort', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5, $6, $7)`, [workspaceId, auth.userId, cohortId, ['title', 'ageBand', 'location', 'description', 'capacity', 'startsOn', 'endsOn', 'timezone', 'status', ...(catalog ? ['serviceCodes'] : [])], correlation, version, updated.rows[0]!.version]);
      return loadCohort(cohortId, workspaceId, auth.userId);
    });
    return Response.json({ workshop: result });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'workshop.manage.own');
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const version = requireVersion(new URL(request.url).searchParams.get('version') ?? request.headers.get('if-match')?.replace(/^W\/?"|"$/g, ''));
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ?? requestId(request);
    const result = await withTransaction(async (client) => {
      const current = await client.query<{ id: string; status: string; version: number; ownerId: string }>(
        `select id::text, status::text, version, owner_id::text as "ownerId"
           from cohort
          where id = $1::uuid and workspace_id = $2::uuid
          for update`,
        [cohortId, workspaceId],
      );
      const row = current.rows[0];
      if (!row || row.ownerId !== auth.userId) throw new ApiError('WORKSHOP_NOT_FOUND_OR_VERSION_CONFLICT', 409);
      const replay = await client.query<{ resourceId: string | null }>(
        `select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'workshop.archived', $4::uuid)::text as "resourceId"`,
        [workspaceId, auth.userId, correlation, cohortId],
      );
      if (replay.rows[0]?.resourceId) return { id: cohortId, status: 'archived', version: row.version, replayed: true };
      const updated = await client.query(`update cohort set archived_from_status = status, status = 'archived', version = version + 1, updated_at = now() where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid and status <> 'archived' and version = $4 returning id::text, status, version`, [cohortId, workspaceId, auth.userId, version]);
      if (updated.rowCount !== 1) throw new ApiError('WORKSHOP_NOT_FOUND_OR_VERSION_CONFLICT', 409);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.archived', 'cohort', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5, $6, $7)`, [workspaceId, auth.userId, cohortId, ['status', 'archivedFromStatus'], correlation, Number(version), updated.rows[0]!.version]);
      return { ...updated.rows[0], replayed: false };
    });
    return Response.json({ workshop: result }, result.replayed ? { headers: { 'idempotent-replay': 'true' } } : undefined);
  });
}
