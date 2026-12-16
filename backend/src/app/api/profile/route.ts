import { parseJson, correlationId, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';

export const dynamic = 'force-dynamic';

const PROFILE_FIELDS = new Set(['displayName', 'headline', 'bio', 'timezone', 'availability']);
const AVAILABILITY_FIELDS = new Set(['id', 'weekday', 'startsLocal', 'endsLocal', 'label', 'isActive']);

type AvailabilityInput = {
  weekday: number;
  startsLocal: string;
  endsLocal: string;
  label: string | null;
  isActive: boolean;
};

const PROFILE_SELECT = `
  select ep.id::text,
         ep.display_name as "displayName",
         ep.headline,
         ep.bio,
         ep.timezone,
         ep.status,
         ep.version,
         coalesce(
           json_agg(
             json_build_object(
               'id', ea.id::text,
               'weekday', ea.weekday,
               'startsLocal', to_char(ea.starts_local, 'HH24:MI'),
               'endsLocal', to_char(ea.ends_local, 'HH24:MI'),
               'label', ea.label,
               'isActive', ea.is_active
             ) order by ea.weekday, ea.starts_local
           ) filter (where ea.id is not null),
           '[]'
         ) as availability
    from editor_profile ep
    left join editor_availability ea on ea.profile_id = ep.id`;

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isValidTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 100 || (value !== 'UTC' && !value.includes('/'))) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

function clockMinutes(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : -1;
}

function isValidClock(value: unknown, allowEndOfDay: boolean): value is string {
  if (typeof value !== 'string' || !/^([01]\d|2[0-4]):[0-5]\d$/.test(value)) return false;
  if (!allowEndOfDay && value === '24:00') return false;
  return value === '24:00' || !value.startsWith('24:');
}

function availabilityOverlaps(left: AvailabilityInput, right: AvailabilityInput): boolean {
  return left.weekday === right.weekday
    && clockMinutes(left.startsLocal) < clockMinutes(right.endsLocal)
    && clockMinutes(right.startsLocal) < clockMinutes(left.endsLocal);
}

function normalizeAvailability(value: unknown): AvailabilityInput[] {
  if (!Array.isArray(value)) throw new Error('AVAILABILITY_INVALID');

  const normalized: AvailabilityInput[] = [];
  for (const candidate of value) {
    if (!isRecord(candidate) || Object.keys(candidate).some((key) => !AVAILABILITY_FIELDS.has(key))) {
      throw new Error('AVAILABILITY_INVALID');
    }

    const weekday = candidate.weekday;
    const startsLocal = candidate.startsLocal;
    const endsLocal = candidate.endsLocal;
    if (typeof weekday !== 'number' || !Number.isInteger(weekday) || weekday < 1 || weekday > 7
      || typeof startsLocal !== 'string' || typeof endsLocal !== 'string'
      || !isValidClock(startsLocal, false) || !isValidClock(endsLocal, true)
      || clockMinutes(startsLocal) >= clockMinutes(endsLocal)) {
      throw new Error('AVAILABILITY_INVALID');
    }

    let label: string | null = null;
    if (candidate.label !== undefined && candidate.label !== null) {
      if (typeof candidate.label !== 'string' || candidate.label.trim().length > 120) throw new Error('AVAILABILITY_INVALID');
      label = candidate.label.trim() || null;
    }

    const isActive = candidate.isActive === undefined ? true : candidate.isActive;
    if (typeof isActive !== 'boolean') throw new Error('AVAILABILITY_INVALID');

    const next: AvailabilityInput = {
      weekday: weekday as number,
      startsLocal: startsLocal as string,
      endsLocal: endsLocal as string,
      label,
      isActive,
    };
    if (normalized.some((item) => item.weekday === next.weekday
      && item.startsLocal === next.startsLocal
      && item.endsLocal === next.endsLocal)) {
      throw new Error('DUPLICATE_AVAILABILITY');
    }
    if (normalized.some((item) => availabilityOverlaps(item, next))) throw new Error('AVAILABILITY_OVERLAP');
    normalized.push(next);
  }

  return normalized.sort((left, right) => left.weekday - right.weekday || clockMinutes(left.startsLocal) - clockMinutes(right.startsLocal));
}

function optionalText(value: unknown, max: number, code: string): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || value.trim().length > max) throw new Error(code);
  return value.trim() || null;
}

async function readOwnProfile(workspaceId: string, userId: string) {
  return query(`${PROFILE_SELECT}
   where ep.workspace_id = $1::uuid and ep.user_id = $2::uuid
   group by ep.id`, [workspaceId, userId]);
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    const result = await readOwnProfile(workspaceId, context.userId);
    return Response.json({ profile: result.rows[0] ?? null });
  });
}

export async function PATCH(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {

    let body: Record<string, unknown>;
    try {
      const parsed = await parseJson(request);
      if (!isRecord(parsed)) return Response.json({ error: 'PROFILE_PATCH_INVALID' }, { status: 400 });
      body = parsed;
    } catch {
      return Response.json({ error: 'PROFILE_PATCH_INVALID' }, { status: 400 });
    }

    const expectedVersion = Number(body.version);
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) return Response.json({ error: 'VERSION_REQUIRED' }, { status: 428 });

    const changedFields = Object.keys(body).filter((key) => key !== 'version');
    if (changedFields.length === 0 || changedFields.some((key) => !PROFILE_FIELDS.has(key))) {
      return Response.json({ error: 'PROFILE_PATCH_INVALID' }, { status: 400 });
    }

    const displayName = hasOwn(body, 'displayName')
      ? typeof body.displayName === 'string' ? body.displayName.trim() : undefined
      : undefined;
    if (hasOwn(body, 'displayName') && (typeof body.displayName !== 'string' || displayName!.length < 2 || displayName!.length > 120)) {
      return Response.json({ error: 'DISPLAY_NAME_INVALID' }, { status: 400 });
    }

    const headline = hasOwn(body, 'headline') ? optionalText(body.headline, 160, 'HEADLINE_INVALID') : undefined;
    const bio = hasOwn(body, 'bio') ? optionalText(body.bio, 2000, 'BIO_INVALID') : undefined;
    const timezone = hasOwn(body, 'timezone')
      ? typeof body.timezone === 'string' ? body.timezone.trim() : undefined
      : undefined;
    if (hasOwn(body, 'timezone') && !isValidTimezone(timezone)) throw new Error('INVALID_TIMEZONE');
    const availability = hasOwn(body, 'availability') ? normalizeAvailability(body.availability) : undefined;

    const profile = await withTransaction(async (client) => {
      const current = await client.query<{ id: string; version: number }>(
        `select id::text, version
           from editor_profile
          where workspace_id = $1::uuid and user_id = $2::uuid
          for update`,
        [workspaceId, context.userId],
      );
      const row = current.rows[0];
      if (!row) throw new Error('PROFILE_NOT_FOUND');
      if (row.version !== expectedVersion) throw new Error('VERSION_CONFLICT');

      await client.query(
        `update editor_profile
            set display_name = case when $1::boolean then $2 else display_name end,
                headline = case when $3::boolean then $4 else headline end,
                bio = case when $5::boolean then $6 else bio end,
                timezone = case when $7::boolean then $8 else timezone end,
                version = version + 1,
                updated_at = now()
          where id = $9::uuid`,
        [
          hasOwn(body, 'displayName'), displayName ?? null,
          hasOwn(body, 'headline'), headline ?? null,
          hasOwn(body, 'bio'), bio ?? null,
          hasOwn(body, 'timezone'), timezone ?? null,
          row.id,
        ],
      );

      if (availability !== undefined) {
        await client.query('delete from editor_availability where profile_id = $1::uuid', [row.id]);
        for (const item of availability) {
          await client.query(
            `insert into editor_availability
              (profile_id, weekday, starts_local, ends_local, label, is_active)
             values ($1::uuid, $2, $3::time, $4::time, $5, $6)`,
            [row.id, item.weekday, item.startsLocal, item.endsLocal, item.label, item.isActive],
          );
        }
      }

      await client.query(
        `select eb_audit.append_event(
          $1::uuid, $2::uuid, 'profile.updated', 'editor_profile', $3::uuid,
          true, 'PROFILE_OWNER', $4::text[], $5, $6, $7)`,
        [workspaceId, context.userId, row.id, changedFields, correlationId(request), expectedVersion, row.version + 1],
      );

      const updated = await client.query(
        `${PROFILE_SELECT}
          where ep.id = $1::uuid
          group by ep.id`,
        [row.id],
      );
      return updated.rows[0];
    });

    return Response.json({ profile });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'AVAILABILITY_OVERLAP') return Response.json({ error: code }, { status: 409 });
      if (code === 'DUPLICATE_AVAILABILITY') return Response.json({ error: code }, { status: 400 });
      throw error;
    }
  });
}
