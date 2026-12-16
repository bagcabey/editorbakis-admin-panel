import { correlationId, errorResponse, parseJson, requireAuth, workspaceIdOf } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';

export const dynamic = 'force-dynamic';

function idempotencyKey(request: Request): string | null {
  const value = request.headers.get('idempotency-key')?.trim() || null;
  if (value && (value.length < 1 || value.length > 200)) throw new Error('IDEMPOTENCY_KEY_INVALID');
  return value;
}

function replayHeaders(replayed: boolean): HeadersInit | undefined {
  return replayed ? { 'idempotent-replay': 'true' } : undefined;
}

export async function GET(request: Request) {
  try {
    const context = await requireAuth(request);
    const workspaceId = workspaceIdOf(context);
    const result = await query(`select c.id::text, c.title, c.age_band as "ageBand", c.capacity, c.starts_on as "startsOn", c.ends_on as "endsOn", c.timezone, c.status,
      case when c.owner_id = $2::uuid then c.location else null end as location,
      case when c.owner_id = $2::uuid then c.description else null end as description,
      case when c.owner_id = $2::uuid then c.version else null end as version,
      c.owner_id::text as "ownerId", au.display_name as "ownerName",
      count(distinct sr.id)::int as "studentCount", count(distinct ws.id)::int as "sessionCount"
      from cohort c join app_user au on au.id = c.owner_id
      left join student_record sr on sr.cohort_id = c.id
      left join workshop_session ws on ws.cohort_id = c.id
      where c.workspace_id = $1::uuid
      group by c.id, au.display_name order by c.starts_on desc`, [workspaceId, context.userId]);
    return Response.json({ workshops: result.rows });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const context = await requireAuth(request);
    const workspaceId = workspaceIdOf(context);
    const body = await parseJson(request);
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const kind = body.kind === 'child' || body.kind === 'adult' || body.kind === 'one_to_one' ? body.kind : 'adult';
    const startsOn = typeof body.startsOn === 'string' ? body.startsOn : '';
    const endsOn = typeof body.endsOn === 'string' && body.endsOn ? body.endsOn : null;
    const timezone = typeof body.timezone === 'string' ? body.timezone : 'Europe/Istanbul';
    const capacity = Number(body.capacity);
    if (!title || !startsOn || !Number.isInteger(capacity) || capacity < 1 || capacity > 100) return Response.json({ error: 'WORKSHOP_INPUT_INVALID' }, { status: 400 });
    const scheduleFieldsProvided = Object.prototype.hasOwnProperty.call(body, 'firstSessionAt') || Object.prototype.hasOwnProperty.call(body, 'weeks') || Object.prototype.hasOwnProperty.call(body, 'durationMinutes');
    const firstSessionAt = typeof body.firstSessionAt === 'string' ? new Date(body.firstSessionAt) : null;
    const weeks = Number(body.weeks ?? 0);
    const durationMinutes = Number(body.durationMinutes ?? 90);
    if (scheduleFieldsProvided && (!firstSessionAt || !Number.isFinite(firstSessionAt.getTime()) || !Number.isInteger(weeks) || weeks < 1 || weeks > 52 || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 24 * 60)) return Response.json({ error: 'WORKSHOP_SCHEDULE_INVALID' }, { status: 400 });
    const key = idempotencyKey(request);
    const result = await withTransaction(async (client) => {
      if (key) {
        await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
        const replay = await client.query<{ resource_id: string }>(`select resource_id::text from audit_event where workspace_id = $1::uuid and actor_id = $2::uuid and action = 'workshop.created' and resource_type = 'cohort' and correlation_id = $3 order by occurred_at desc limit 1`, [workspaceId, context.userId, key]);
        if (replay.rows[0]?.resource_id) {
          const existing = await client.query<{ id: string; title: string }>('select id::text, title from cohort where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid', [replay.rows[0].resource_id, workspaceId, context.userId]);
          if (existing.rows[0]) return { id: existing.rows[0].id, title: existing.rows[0].title, replayed: true };
        }
      }
      let template = await client.query<{ id: string }>('select id::text from program_template where workspace_id = $1::uuid and kind = $2 and active = true order by created_at limit 1', [workspaceId, kind]);
      if (template.rows.length === 0) template = await client.query<{ id: string }>('insert into program_template (workspace_id, title, kind, timezone) values ($1::uuid, $2, $3, $4) returning id::text', [workspaceId, title, kind, timezone]);
      const cohort = await client.query<{ id: string }>('insert into cohort (workspace_id, program_template_id, owner_id, title, age_band, capacity, starts_on, ends_on, timezone, description, location) values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7::date, $8::date, $9, $10, $11) returning id::text', [workspaceId, template.rows[0]!.id, context.userId, title, typeof body.ageBand === 'string' ? body.ageBand : null, capacity, startsOn, endsOn, timezone, typeof body.description === 'string' ? body.description : null, typeof body.location === 'string' ? body.location : null]);
      const cohortId = cohort.rows[0]!.id;
      if (scheduleFieldsProvided) {
        for (let index = 0; index < weeks; index += 1) {
          const start = new Date(firstSessionAt.getTime() + index * 7 * 86_400_000);
          const end = new Date(start.getTime() + durationMinutes * 60_000);
          const session = await client.query<{ id: string }>('insert into workshop_session (cohort_id, week_number, starts_at, ends_at, timezone) values ($1::uuid, $2, $3::timestamptz, $4::timestamptz, $5) returning id::text', [cohortId, index + 1, start.toISOString(), end.toISOString(), timezone]);
          const calendar = await client.query<{ id: string }>('insert into calendar_entry (workspace_id, owner_id, workshop_session_id, event_kind, visibility, title, starts_at, ends_at, timezone) values ($1::uuid, $2::uuid, $3::uuid, \'workshop\', \'team_summary\', $4, $5::timestamptz, $6::timestamptz, $7) returning id::text', [workspaceId, context.userId, session.rows[0]!.id, `${title} · Hafta ${index + 1}`, start.toISOString(), end.toISOString(), timezone]);
          await client.query('update workshop_session set calendar_entry_id = $1::uuid where id = $2::uuid', [calendar.rows[0]!.id, session.rows[0]!.id]);
        }
      }
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.created', 'cohort', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, context.userId, cohortId, ['title', 'kind', 'startsOn', 'endsOn', 'capacity', 'schedule'], key ?? correlationId(request)]);
      return { id: cohortId, title, replayed: false };
    });
    return Response.json({ workshop: { id: result.id, title: result.title } }, { status: result.replayed ? 200 : 201, headers: replayHeaders(result.replayed) });
  } catch (error) { return errorResponse(error); }
}

