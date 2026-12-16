import { createHash } from 'node:crypto';
import { parseJson, correlationId, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';

export const dynamic = 'force-dynamic';

const PROFILE_FIELDS = new Set(['displayName', 'headline', 'bio', 'timezone', 'availability']);
const AVAILABILITY_FIELDS = new Set(['id', 'weekday', 'startsLocal', 'endsLocal', 'label', 'isActive']);
const AVATAR_CONTENT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const MIN_AVATAR_DIMENSION = 32;
const MAX_AVATAR_DIMENSION = 4096;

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
         case when ep.avatar_data is null then null else json_build_object(
           'url', '/api/profile?asset=avatar',
           'contentType', ep.avatar_content_type,
           'bytes', ep.avatar_bytes,
           'sha256', ep.avatar_sha256,
           'updatedAt', ep.avatar_updated_at
         ) end as avatar,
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

type AvatarDimensions = { width: number; height: number };

type AvatarPayload = {
  bytes: Uint8Array;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  sha256: string;
  dimensions: AvatarDimensions;
};

function isFile(value: FormDataEntryValue | null): value is File {
  return typeof File !== 'undefined' && value instanceof File;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) * 0x1000000)
    + ((bytes[offset + 1] ?? 0) << 16)
    + ((bytes[offset + 2] ?? 0) << 8)
    + (bytes[offset + 3] ?? 0);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0)
    + ((bytes[offset + 1] ?? 0) << 8)
    + ((bytes[offset + 2] ?? 0) << 16)
    + ((bytes[offset + 3] ?? 0) * 0x1000000);
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) + ((bytes[offset + 1] ?? 0) << 8);
}

function asciiAt(bytes: Uint8Array, offset: number, value: string): boolean {
  return [...value].every((character, index) => bytes[offset + index] === character.charCodeAt(0));
}

function jpegDimensions(bytes: Uint8Array): AvatarDimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset];
    offset += 1;
    if (marker === undefined) return null;
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 1 >= bytes.length) return null;
    const segmentLength = (bytes[offset] ?? 0) * 256 + (bytes[offset + 1] ?? 0);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return null;
    const isStartOfFrame = (marker >= 0xc0 && marker <= 0xc3)
      || (marker >= 0xc5 && marker <= 0xc7)
      || (marker >= 0xc9 && marker <= 0xcb)
      || (marker >= 0xcd && marker <= 0xcf);
    if (isStartOfFrame) {
      if (segmentLength < 7) return null;
      const height = (bytes[offset + 3] ?? 0) * 256 + (bytes[offset + 4] ?? 0);
      const width = (bytes[offset + 5] ?? 0) * 256 + (bytes[offset + 6] ?? 0);
      return { width, height };
    }
    offset += segmentLength;
  }
  return null;
}

function webpDimensions(bytes: Uint8Array): AvatarDimensions | null {
  if (bytes.length < 16 || !asciiAt(bytes, 0, 'RIFF') || !asciiAt(bytes, 8, 'WEBP')) return null;
  if (asciiAt(bytes, 12, 'VP8X') && bytes.length >= 30) {
    return {
      width: 1 + (bytes[24] ?? 0) + ((bytes[25] ?? 0) << 8) + ((bytes[26] ?? 0) << 16),
      height: 1 + (bytes[27] ?? 0) + ((bytes[28] ?? 0) << 8) + ((bytes[29] ?? 0) << 16),
    };
  }
  if (asciiAt(bytes, 12, 'VP8 ') && bytes.length >= 30 && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
    return { width: readUint16LE(bytes, 26) & 0x3fff, height: readUint16LE(bytes, 28) & 0x3fff };
  }
  if (asciiAt(bytes, 12, 'VP8L') && bytes.length >= 25 && bytes[20] === 0x2f) {
    const bits = readUint32LE(bytes, 21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

function avatarDimensions(contentType: string, bytes: Uint8Array): AvatarDimensions | null {
  if (contentType === 'image/jpeg') return jpegDimensions(bytes);
  if (contentType === 'image/png') {
    if (bytes.length < 24 || !asciiAt(bytes, 0, '\x89PNG\r\n\x1a\n') || !asciiAt(bytes, 12, 'IHDR')) return null;
    return { width: readUint32BE(bytes, 16), height: readUint32BE(bytes, 20) };
  }
  return webpDimensions(bytes);
}

export function avatarPayload(contentType: string, bytes: Uint8Array): AvatarPayload {
  const normalizedContentType = contentType.trim().toLowerCase();
  if (!AVATAR_CONTENT_TYPES.has(normalizedContentType)) throw new Error('AVATAR_CONTENT_TYPE_INVALID');
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_AVATAR_BYTES) throw new Error('AVATAR_TOO_LARGE');
  const dimensions = avatarDimensions(normalizedContentType, bytes);
  if (!dimensions
    || !Number.isInteger(dimensions.width)
    || !Number.isInteger(dimensions.height)
    || dimensions.width < MIN_AVATAR_DIMENSION
    || dimensions.height < MIN_AVATAR_DIMENSION
    || dimensions.width > MAX_AVATAR_DIMENSION
    || dimensions.height > MAX_AVATAR_DIMENSION) {
    throw new Error('AVATAR_CONTENT_INVALID');
  }
  return {
    bytes,
    contentType: normalizedContentType as AvatarPayload['contentType'],
    sha256: createHash('sha256').update(bytes).digest('hex'),
    dimensions,
  };
}

function expectedVersion(value: unknown): number {
  const text = typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
  const version = /^\d+$/.test(text) ? Number(text) : NaN;
  if (!Number.isSafeInteger(version) || version < 1) throw new Error('VERSION_REQUIRED');
  return version;
}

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

async function patchAvatar(request: Request, workspaceId: string, userId: string) {
  const form = await request.formData();
  const keys: string[] = [];
  form.forEach((_value, key) => keys.push(key));
  if (keys.some((key) => key !== 'version' && key !== 'avatar')
    || form.getAll('version').length !== 1
    || form.getAll('avatar').length !== 1) {
    throw new Error('AVATAR_FORM_INVALID');
  }
  const version = expectedVersion(form.get('version'));
  const file = form.get('avatar');
  if (!isFile(file)) throw new Error('AVATAR_FILE_REQUIRED');
  if (!AVATAR_CONTENT_TYPES.has(file.type.trim().toLowerCase())) throw new Error('AVATAR_CONTENT_TYPE_INVALID');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const avatar = avatarPayload(file.type, bytes);

  return withTransaction(async (client) => {
    const current = await client.query<{
      id: string;
      version: number;
      avatar_content_type: string | null;
      avatar_bytes: number | null;
      avatar_sha256: string | null;
    }>(
      `select id::text, version, avatar_content_type, avatar_bytes, avatar_sha256
         from editor_profile
        where workspace_id = $1::uuid and user_id = $2::uuid
        for update`,
      [workspaceId, userId],
    );
    const row = current.rows[0];
    if (!row) throw new Error('PROFILE_NOT_FOUND');
    if (row.version !== version) throw new Error('VERSION_CONFLICT');

    await client.query(
      `update editor_profile
          set avatar_data = $1::bytea,
              avatar_content_type = $2,
              avatar_bytes = $3,
              avatar_sha256 = $4,
              avatar_updated_at = now(),
              version = version + 1,
              updated_at = now()
        where id = $5::uuid`,
      [Buffer.from(avatar.bytes), avatar.contentType, avatar.bytes.byteLength, avatar.sha256, row.id],
    );
    await client.query(
      `select eb_audit.append_event(
        $1::uuid, $2::uuid, 'profile.avatar.updated', 'editor_profile', $3::uuid,
        true, 'PROFILE_OWNER', ARRAY['avatar']::text[], $4, $5, $6,
        $7::jsonb, $8::jsonb)`,
      [
        workspaceId,
        userId,
        row.id,
        correlationId(request),
        version,
        version + 1,
        row.avatar_sha256 === null ? null : {
          contentType: row.avatar_content_type,
          bytes: row.avatar_bytes,
          sha256: row.avatar_sha256,
        },
        { contentType: avatar.contentType, bytes: avatar.bytes.byteLength, sha256: avatar.sha256 },
      ],
    );
    const updated = await client.query(
      `${PROFILE_SELECT}
        where ep.id = $1::uuid
        group by ep.id`,
      [row.id],
    );
    return Response.json({ profile: updated.rows[0] });
  });
}

async function deleteAvatar(request: Request, workspaceId: string, userId: string) {
  let body: Record<string, unknown>;
  try {
    const parsed = await parseJson(request);
    if (!isRecord(parsed) || Object.keys(parsed).some((key) => key !== 'version')) throw new Error('AVATAR_DELETE_INVALID');
    body = parsed;
  } catch (error) {
    if (error instanceof Error && error.message === 'AVATAR_DELETE_INVALID') throw error;
    throw new Error('AVATAR_DELETE_INVALID');
  }
  const version = expectedVersion(body.version);

  return withTransaction(async (client) => {
    const current = await client.query<{
      id: string;
      version: number;
      avatar_content_type: string | null;
      avatar_bytes: number | null;
      avatar_sha256: string | null;
    }>(
      `select id::text, version, avatar_content_type, avatar_bytes, avatar_sha256
         from editor_profile
        where workspace_id = $1::uuid and user_id = $2::uuid
        for update`,
      [workspaceId, userId],
    );
    const row = current.rows[0];
    if (!row) throw new Error('PROFILE_NOT_FOUND');
    if (row.version !== version) throw new Error('VERSION_CONFLICT');
    if (row.avatar_sha256 === null) throw new Error('AVATAR_NOT_FOUND');

    await client.query(
      `update editor_profile
          set avatar_data = null,
              avatar_content_type = null,
              avatar_bytes = null,
              avatar_sha256 = null,
              avatar_updated_at = null,
              version = version + 1,
              updated_at = now()
        where id = $1::uuid`,
      [row.id],
    );
    await client.query(
      `select eb_audit.append_event(
        $1::uuid, $2::uuid, 'profile.avatar.deleted', 'editor_profile', $3::uuid,
        true, 'PROFILE_OWNER', ARRAY['avatar']::text[], $4, $5, $6,
        $7::jsonb, null::jsonb)`,
      [
        workspaceId,
        userId,
        row.id,
        correlationId(request),
        version,
        version + 1,
        { contentType: row.avatar_content_type, bytes: row.avatar_bytes, sha256: row.avatar_sha256 },
      ],
    );
    const updated = await client.query(
      `${PROFILE_SELECT}
        where ep.id = $1::uuid
        group by ep.id`,
      [row.id],
    );
    return Response.json({ profile: updated.rows[0] });
  });
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    if (new URL(request.url).searchParams.get('asset') === 'avatar') {
      const result = await query<{ avatar_data: Uint8Array; avatar_content_type: string }>(
        `select ep.avatar_data, ep.avatar_content_type
           from editor_profile ep
          where ep.workspace_id = $1::uuid and ep.user_id = $2::uuid
            and ep.avatar_data is not null`,
        [workspaceId, context.userId],
      );
      const row = result.rows[0];
      if (!row) throw new Error('AVATAR_NOT_FOUND');
      return new Response(new Uint8Array(row.avatar_data), {
        status: 200,
        headers: {
          'Content-Type': row.avatar_content_type,
          'Content-Length': String(row.avatar_data.byteLength),
          'Cache-Control': 'private, no-store',
          'Content-Disposition': 'inline; filename="profile-avatar"',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    const result = await readOwnProfile(workspaceId, context.userId);
    return Response.json({ profile: result.rows[0] ?? null });
  });
}

export async function PATCH(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    if ((request.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) {
      return patchAvatar(request, workspaceId, context.userId);
    }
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
      if (code.startsWith('AVATAR_')) {
        return Response.json({ error: code }, { status: code === 'AVATAR_TOO_LARGE' ? 413 : 400 });
      }
      if (code === 'AVAILABILITY_OVERLAP') return Response.json({ error: code }, { status: 409 });
      if (code === 'DUPLICATE_AVAILABILITY') return Response.json({ error: code }, { status: 400 });
      throw error;
    }
  });
}

export async function DELETE(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      return await deleteAvatar(request, workspaceId, context.userId);
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code.startsWith('AVATAR_')) {
        return Response.json({ error: code }, { status: code === 'AVATAR_NOT_FOUND' ? 404 : 400 });
      }
      throw error;
    }
  });
}
