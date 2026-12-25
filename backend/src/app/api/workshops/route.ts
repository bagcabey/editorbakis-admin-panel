import { ApiError, parseJson, requirePermission, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';
import { assertAllowedFields, busyCalendarKinds, optionalUuid, requestId, requireIanaTimezone, requireUuid, requireWindow } from './_shared.js';

export const dynamic = 'force-dynamic';

type WorkshopCatalogRow = {
  id: string;
  code: string;
  canonical_name: string;
  domain: string;
  item_kind: string;
  data_class: string;
};

const defaultWorkshopServiceByKind: Record<string, string> = {
  adult: 'education.group_five',
  child: 'education.children_workshop',
  one_to_one: 'education.one_to_one',
};

function normalizeWorkshopServiceCodes(value: unknown, kind: string): string[] {
  if (value === undefined) return [defaultWorkshopServiceByKind[kind]!];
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

async function assertNoScheduleConflict(client: { query: Function }, workspaceId: string, ownerId: string, startsAt: string, endsAt: string) {
  const result = await client.query(`select id::text from calendar_entry where workspace_id = $1::uuid and owner_id = $2::uuid and status <> 'cancelled' and event_kind = any($3::text[]) and starts_at < $4::timestamptz and ends_at > $5::timestamptz limit 1`, [workspaceId, ownerId, busyCalendarKinds, endsAt, startsAt]);
  if (result.rows[0]) throw new ApiError('CALENDAR_CONFLICT', 409);
}

async function localWeekWindow(
  client: { query: Function },
  firstSessionAt: string,
  timezone: string,
  weekIndex: number,
  durationMinutes: number,
): Promise<{ startsAt: string; endsAt: string }> {
  const result = await client.query(
    `with local_start as (
       select ($1::timestamptz at time zone $2) as value
     )
     select (
       (date_trunc('day', value)
        + ($3::int * 7) * interval '1 day'
        + (value - date_trunc('day', value))) at time zone $2
     ) as "startsAt",
     (
       (date_trunc('day', value)
        + ($3::int * 7) * interval '1 day'
        + (value - date_trunc('day', value))
        + ($4::int * interval '1 minute')) at time zone $2
     ) as "endsAt"
       from local_start`,
    [firstSessionAt, timezone, weekIndex, durationMinutes],
  );
  const row = result.rows[0];
  if (!row?.startsAt || !row?.endsAt) throw new ApiError('WORKSHOP_SCHEDULE_INVALID', 400);
  return { startsAt: new Date(row.startsAt).toISOString(), endsAt: new Date(row.endsAt).toISOString() };
}

function optionalTextField(value: unknown, field: 'location' | 'description', maxLength: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > maxLength) throw new ApiError('WORKSHOP_INPUT_INVALID', 400, { field });
  return value.trim() || null;
}

async function loadCohortSummary(client: { query: Function }, cohortId: string, workspaceId: string, userId: string) {
  const result = await client.query(`select c.id::text, c.title, c.age_band as "ageBand", c.capacity, to_char(c.starts_on, 'YYYY-MM-DD') as "startsOn", case when c.ends_on is null then null else to_char(c.ends_on, 'YYYY-MM-DD') end as "endsOn", c.timezone, c.status, c.version, c.owner_id::text as "ownerId", au.display_name as "ownerName", count(distinct ws.id) filter (where ws.status <> 'cancelled')::int as "sessionCount", case when c.owner_id = $3::uuid then count(distinct sr.id) filter (where sr.status <> 'withdrawn')::int else null end as "studentCount", c.owner_id = $3::uuid as "canManage" from cohort c join eb_security.member_directory au on au.id = c.owner_id left join eb_security.student_workshop_safe sr on sr.cohort_id = c.id left join workshop_session ws on ws.cohort_id = c.id where c.id = $1::uuid and c.workspace_id = $2::uuid group by c.id, au.display_name`, [cohortId, workspaceId, userId]);
  return result.rows[0] ?? null;
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
  await requirePermission(context, workspaceId, 'workshop.read.summary');
  const result = await query(`select c.id::text, c.title as "safeLabel", c.age_band as "programClass", c.capacity, to_char(c.starts_on, 'YYYY-MM-DD') as "startsOn", case when c.ends_on is null then null else to_char(c.ends_on, 'YYYY-MM-DD') end as "endsOn", c.timezone, c.status, c.location, c.description, c.version, c.owner_id::text as "ownerId", au.display_name as "ownerName", coalesce(jsonb_agg(distinct jsonb_build_object('code', sci.code, 'name', coalesce(cs.catalog_snapshot->>'name', sci.canonical_name))) filter (where cs.catalog_item_id is not null and cs.status = 'active'), '[]'::jsonb) as services, count(distinct ws.id) filter (where ws.status <> 'cancelled')::int as "sessionCount", case when c.owner_id = $2::uuid or eb_security.has_workspace_role($1::uuid, $2::uuid, array['admin', 'lead_editor']::workspace_role[]) then count(distinct sr.id) filter (where sr.status <> 'withdrawn')::int else null end as "studentCount", c.owner_id = $2::uuid as "canManage", (c.owner_id = $2::uuid or eb_security.has_workspace_role($1::uuid, $2::uuid, array['admin', 'lead_editor']::workspace_role[])) as "canView" from cohort c join eb_security.member_directory au on au.id = c.owner_id left join cohort_service cs on cs.cohort_id = c.id left join service_catalog_item sci on sci.id = cs.catalog_item_id left join eb_security.student_workshop_safe sr on sr.cohort_id = c.id left join workshop_session ws on ws.cohort_id = c.id where c.workspace_id = $1::uuid group by c.id, au.display_name order by c.starts_on desc`, [workspaceId, context.userId]);
    const detailed = result.rows.filter((workshop) => workshop.canView);
    const seen = new Set(detailed.map((workshop) => workshop.id));
    // Katılımcısı olunmayan atölyeler yalnız dizin görünümünden, kişisel veri olmadan okunur.
    const directory = await query(`select id, "safeLabel", "programClass", capacity, to_char("startsOn"::date, 'YYYY-MM-DD') as "startsOn", case when "endsOn" is null then null else to_char("endsOn"::date, 'YYYY-MM-DD') end as "endsOn", timezone, status, "ownerName", services, "sessionCount" from eb_security.workshop_directory`);
    const workshops: Array<Record<string, unknown>> = [
      ...detailed.map((workshop) => ({ ...workshop, projection: 'owner_detail' })),
      ...directory.rows.filter((workshop) => !seen.has(workshop.id)).map((workshop) => ({ ...workshop, canManage: false, canView: false, projection: 'team_summary' })),
    ];
    workshops.sort((left, right) => String(right.startsOn).localeCompare(String(left.startsOn)));
    return Response.json({ workshops });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    await requirePermission(context, workspaceId, 'workshop.manage.own');
    const body = await parseJson(request);
    assertAllowedFields(body, ['id', 'title', 'kind', 'ageBand', 'location', 'description', 'startsOn', 'endsOn', 'timezone', 'capacity', 'firstSessionAt', 'weeks', 'durationMinutes', 'serviceCodes']);
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const kind = body.kind === undefined ? 'adult' : body.kind;
    if (kind !== 'child' && kind !== 'adult' && kind !== 'one_to_one') throw new ApiError('WORKSHOP_KIND_INVALID', 400);
    const serviceCodes = normalizeWorkshopServiceCodes(body.serviceCodes, kind);
    const location = optionalTextField(body.location, 'location', 240);
    const description = optionalTextField(body.description, 'description', 5000);
    const startsOn = typeof body.startsOn === 'string' ? body.startsOn : '';
    const endsOn = typeof body.endsOn === 'string' && body.endsOn ? body.endsOn : null;
    const timezone = requireIanaTimezone(body.timezone ?? 'Europe/Istanbul');
    const capacity = Number(body.capacity);
    const ageBand = typeof body.ageBand === 'string' ? body.ageBand.trim() : '';
    if (kind === 'child' && (ageBand.length < 1 || ageBand.length > 80)) throw new ApiError('CHILD_WORKSHOP_AGE_BAND_REQUIRED', 400);
    if (kind !== 'child' && ageBand.length > 80) throw new ApiError('WORKSHOP_INPUT_INVALID', 400);
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(startsOn) || (endsOn && !/^\d{4}-\d{2}-\d{2}$/.test(endsOn)) || !Number.isInteger(capacity) || capacity < 1 || capacity > 100) throw new ApiError('WORKSHOP_INPUT_INVALID', 400);
    const cohortId = body.id === undefined ? crypto.randomUUID() : requireUuid(body.id, 'COHORT_ID_INVALID');
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ?? requestId(request);
    const result = await withTransaction(async (client) => {
      if (idempotency) await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [idempotency]);
      const replay = await client.query<{ resource_id: string | null }>(`select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'workshop.created')::text as resource_id`, [workspaceId, context.userId, correlation]);
      if (replay.rows[0]?.resource_id) {
        const existing = await client.query<{ id: string; title: string; location: string | null; description: string | null }>('select id::text, title, location, description from cohort where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid', [replay.rows[0].resource_id, workspaceId, context.userId]);
        if (existing.rows[0]) return { ...existing.rows[0], replayed: true };
      }
      const existing = await client.query<{ id: string; title: string; location: string | null; description: string | null }>(`select id::text, title, location, description from cohort where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid`, [cohortId, workspaceId, context.userId]);
      if (existing.rows[0]) return { ...existing.rows[0], replayed: true };
      const catalog = await loadWorkshopServices(client, serviceCodes);
      const template = await client.query<{ id: string }>('select id::text from program_template where workspace_id = $1::uuid and kind = $2 and active = true order by created_at limit 1', [workspaceId, kind]);
      const templateId = template.rows[0]?.id ?? (await client.query<{ id: string }>('insert into program_template (workspace_id, title, kind, timezone) values ($1::uuid, $2, $3, $4) returning id::text', [workspaceId, title, kind, timezone])).rows[0]!.id;
      await client.query('insert into cohort (id, workspace_id, program_template_id, owner_id, title, age_band, location, description, capacity, starts_on, ends_on, timezone) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10::date, $11::date, $12)', [cohortId, workspaceId, templateId, context.userId, title, ageBand || null, location, description, capacity, startsOn, endsOn, timezone]);
      for (const item of catalog) {
        await client.query(
          `insert into cohort_service (cohort_id, catalog_item_id, catalog_snapshot)
           values ($1::uuid, $2::uuid, $3::jsonb)`,
          [cohortId, item.id, JSON.stringify({ code: item.code, name: item.canonical_name, domain: item.domain, kind: item.item_kind, dataClass: item.data_class })],
        );
      }
      const scheduleRequested = Object.prototype.hasOwnProperty.call(body, 'firstSessionAt') || Object.prototype.hasOwnProperty.call(body, 'weeks') || Object.prototype.hasOwnProperty.call(body, 'durationMinutes');
      const first = typeof body.firstSessionAt === 'string' ? body.firstSessionAt : null;
      const weeks = Number(body.weeks ?? 0);
      const duration = Number(body.durationMinutes ?? 90);
      if (scheduleRequested && (!first || !Number.isFinite(Date.parse(first)) || !Number.isInteger(weeks) || weeks < 1 || weeks > 52 || !Number.isInteger(duration) || duration < 1 || duration > 480)) throw new ApiError('WORKSHOP_SCHEDULE_INVALID', 400);
      if (first && Number.isFinite(Date.parse(first)) && Number.isInteger(weeks) && weeks > 0 && weeks <= 52 && Number.isInteger(duration) && duration > 0 && duration <= 480) {
        const seriesId = crypto.randomUUID();
        for (let index = 0; index < weeks; index += 1) {
          const window = await localWeekWindow(client, first, timezone, index, duration);
          await assertNoScheduleConflict(client, workspaceId, context.userId, window.startsAt, window.endsAt);
          const session = await client.query<{ id: string }>('insert into workshop_session (cohort_id, week_number, starts_at, ends_at, timezone) values ($1::uuid, $2, $3::timestamptz, $4::timestamptz, $5) returning id::text', [cohortId, index + 1, window.startsAt, window.endsAt, timezone]);
          const calendar = await client.query<{ id: string }>('insert into calendar_entry (workspace_id, owner_id, workshop_session_id, event_kind, visibility, title, starts_at, ends_at, timezone, recurrence_series_id) values ($1::uuid, $2::uuid, $3::uuid, \'workshop\', \'team_summary\', $4, $5::timestamptz, $6::timestamptz, $7, $8::uuid) returning id::text', [workspaceId, context.userId, session.rows[0]!.id, `Atölye, ${index + 1}. hafta`, window.startsAt, window.endsAt, timezone, seriesId]);
          await client.query('update workshop_session set calendar_entry_id = $1::uuid where id = $2::uuid', [calendar.rows[0]!.id, session.rows[0]!.id]);
        }
      }
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.created', 'cohort', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, context.userId, cohortId, ['title', 'kind', 'serviceCodes', 'location', 'description', 'startsOn', 'endsOn', 'capacity', 'schedule'], correlation]);
      return { id: cohortId, title, location, description, replayed: false };
    });
    return Response.json({ workshop: result }, { status: result.replayed ? 200 : 201, ...(result.replayed ? { headers: { 'idempotent-replay': 'true' } } : {}) });
  });
}
