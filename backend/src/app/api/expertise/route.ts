import {
  ApiError,
  correlationId,
  parseJson,
  withAuthenticatedRequest,
} from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';
import {
  GENRES,
  type Expertise,
  type ExpertiseResponse,
  type GenreCode,
  type InterestLevel,
  type ServiceOption,
} from '../../panel/types.js';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'cache-control': 'private, no-store', vary: 'Cookie' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const LEVELS = new Set<InterestLevel>(['wants', 'open', 'no']);
const GENRE_CODES = new Set<GenreCode>(GENRES.map(([code]) => code));
const EXPERTISE_FIELDS = new Set([
  'intro', 'workingOn', 'openTo', 'capacityNote', 'acceptingWork', 'services', 'genres', 'version',
]);
const INTEREST_FIELDS = new Set(['code', 'level']);

type InterestRow = { code: string; level: InterestLevel };
type ExpertiseRow = {
  editorId: string;
  displayName: string;
  role: string;
  headline: string | null;
  avatarUrl: string | null;
  intro: string;
  workingOn: string;
  openTo: string;
  capacityNote: string;
  acceptingWork: boolean;
  services: InterestRow[];
  genres: InterestRow[];
  openTaskCount: number;
  version: number;
  updatedAt: string | Date | null;
};
type ServiceRow = ServiceOption;
type AvatarRow = { avatar_data: Uint8Array; avatar_content_type: string };

const EXPERTISE_SQL = `
  select m."editorId"::text as "editorId", m."displayName", m.role,
         m.headline, m."avatarUrl", m."openTaskCount",
         coalesce(e.intro, '') as intro,
         coalesce(e.working_on, '') as "workingOn",
         coalesce(e.open_to, '') as "openTo",
         coalesce(e.capacity_note, '') as "capacityNote",
         coalesce(e.accepting_work, false) as "acceptingWork",
         coalesce(e.version, 0)::integer as version,
         e.updated_at as "updatedAt",
         coalesce((
           select json_agg(json_build_object('code', esi.service_code, 'level', esi.level) order by esi.service_code)
             from public.editor_service_interest esi
            where esi.workspace_id = m.workspace_id
              and esi.user_id = m."editorId"
         ), '[]'::json) as services,
         coalesce((
           select json_agg(json_build_object('code', egi.genre_code, 'level', egi.level) order by egi.genre_code)
             from public.editor_genre_interest egi
            where egi.workspace_id = m.workspace_id
              and egi.user_id = m."editorId"
         ), '[]'::json) as genres
    from eb_security.editor_expertise_team_summary m
    left join public.editor_expertise e
      on e.workspace_id = m.workspace_id and e.user_id = m."editorId"
   where m.workspace_id = $1::uuid
   order by lower(m."displayName"), m."editorId"`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertAllowedFields(body: Record<string, unknown>): void {
  const unknown = Object.keys(body).filter((field) => !EXPERTISE_FIELDS.has(field));
  if (unknown.length) throw new ApiError('EXPERTISE_FIELDS_INVALID', 400, { fields: unknown });
}

function requiredText(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length > 1_200) {
    throw new ApiError('EXPERTISE_TEXT_INVALID', 400);
  }
  return value.trim();
}

function parseInterestRows(value: unknown, kind: 'service' | 'genre'): InterestRow[] {
  if (!Array.isArray(value)) throw new ApiError(`EXPERTISE_${kind.toUpperCase()}_INVALID`, 400);
  const seen = new Set<string>();
  return value.map((item) => {
    if (!isRecord(item) || Object.keys(item).some((field) => !INTEREST_FIELDS.has(field))) {
      throw new ApiError(`EXPERTISE_${kind.toUpperCase()}_INVALID`, 400);
    }
    const code = typeof item.code === 'string' ? item.code.trim() : '';
    if (!code || seen.has(code)) throw new ApiError(`EXPERTISE_${kind.toUpperCase()}_DUPLICATE`, 400);
    if (!LEVELS.has(item.level as InterestLevel)) throw new ApiError('EXPERTISE_LEVEL_INVALID', 400);
    seen.add(code);
    return { code, level: item.level as InterestLevel };
  });
}

function parseVersion(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new ApiError('EXPERTISE_VERSION_INVALID', 400);
  }
  return value as number;
}

function parseInput(body: unknown): {
  intro: string;
  workingOn: string;
  openTo: string;
  capacityNote: string;
  acceptingWork: boolean;
  services: InterestRow[];
  genres: InterestRow[];
  version: number;
} {
  if (!isRecord(body)) throw new ApiError('EXPERTISE_FIELDS_INVALID', 400);
  assertAllowedFields(body);
  if (!Object.prototype.hasOwnProperty.call(body, 'version')) throw new ApiError('VERSION_REQUIRED', 428);
  if (typeof body.acceptingWork !== 'boolean') throw new ApiError('EXPERTISE_ACCEPTING_WORK_INVALID', 400);
  const services = parseInterestRows(body.services, 'service');
  const genres = parseInterestRows(body.genres, 'genre');
  for (const genre of genres) {
    if (!GENRE_CODES.has(genre.code as GenreCode)) throw new ApiError('EXPERTISE_GENRE_INVALID', 400);
  }
  return {
    intro: requiredText(body.intro),
    workingOn: requiredText(body.workingOn),
    openTo: requiredText(body.openTo),
    capacityNote: requiredText(body.capacityNote),
    acceptingWork: body.acceptingWork,
    services,
    genres,
    version: parseVersion(body.version),
  };
}

function toExpertise(row: ExpertiseRow): Expertise {
  return {
    editorId: row.editorId,
    displayName: row.displayName,
    role: row.role as Expertise['role'],
    headline: row.headline,
    avatarUrl: row.avatarUrl,
    intro: row.intro,
    workingOn: row.workingOn,
    openTo: row.openTo,
    capacityNote: row.capacityNote,
    acceptingWork: row.acceptingWork,
    services: row.services.map((item) => ({ code: item.code, level: item.level })),
    genres: row.genres.map((item) => ({ code: item.code as GenreCode, level: item.level })),
    openTaskCount: row.openTaskCount,
    version: row.version,
    updatedAt: row.updatedAt === null ? null : new Date(row.updatedAt).toISOString(),
  };
}

function requireUuid(value: unknown, code: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(code, 400);
  return value;
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (_auth, workspaceId) => {
    const url = new URL(request.url);
    if (url.searchParams.get('asset') === 'avatar') {
      const editorId = requireUuid(url.searchParams.get('editorId'), 'EXPERTISE_AVATAR_EDITOR_INVALID');
      const result = await query<AvatarRow>(
        `select avatar_data, avatar_content_type
           from eb_security.editor_expertise_avatar
          where workspace_id = $1::uuid and user_id = $2::uuid`,
        [workspaceId, editorId],
      );
      const row = result.rows[0];
      if (!row) throw new ApiError('AVATAR_NOT_FOUND', 404);
      return new Response(new Uint8Array(row.avatar_data), {
        status: 200,
        headers: {
          'Content-Type': row.avatar_content_type,
          'Cache-Control': 'private, no-store',
          Vary: 'Cookie',
          'Content-Disposition': 'inline; filename="profile-avatar"',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    const result = await query<ExpertiseRow>(EXPERTISE_SQL, [workspaceId]);
    const services = await query<ServiceRow>(
      `select code, canonical_name as name, domain
         from public.service_catalog_item
        where active = true and catalog_status = 'active'
        order by domain, sort_order, canonical_name, code`,
    );
    return Response.json({
      services: services.rows,
      editors: result.rows.map(toExpertise),
    } satisfies ExpertiseResponse, { headers: NO_STORE_HEADERS });
  });
}

export async function PUT(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    let body: unknown;
    try {
      body = await parseJson(request);
    } catch {
      throw new ApiError('EXPERTISE_JSON_INVALID', 400);
    }
    const input = parseInput(body);
    const correlation = correlationId(request);
    const expertise = await withTransaction(async (client) => {
      await client.query(
        'select pg_advisory_xact_lock(hashtextextended($1, 0))',
        [`editor_expertise:${workspaceId}:${auth.userId}`],
      );
      const current = await client.query<{ version: number }>(
        `select version
           from public.editor_expertise
          where workspace_id = $1::uuid and user_id = $2::uuid
          for update`,
        [workspaceId, auth.userId],
      );
      const existingVersion = current.rows[0]?.version;
      if (existingVersion === undefined ? input.version !== 0 : existingVersion !== input.version) {
        throw new ApiError('VERSION_CONFLICT', 409);
      }

      const serviceCodes = input.services.map((item) => item.code);
      if (serviceCodes.length) {
        const catalog = await client.query<{ code: string }>(
          `select code
             from public.service_catalog_item
            where active = true and catalog_status = 'active' and code = any($1::text[])`,
          [serviceCodes],
        );
        if (catalog.rows.length !== serviceCodes.length) throw new ApiError('EXPERTISE_SERVICE_INVALID', 400);
      }

      const written = existingVersion === undefined
        ? await client.query<{ version: number }>(
          `insert into public.editor_expertise
             (workspace_id, user_id, intro, working_on, open_to, capacity_note, accepting_work, version, updated_at)
           values ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, 0, now())
           returning version`,
          [workspaceId, auth.userId, input.intro, input.workingOn, input.openTo, input.capacityNote, input.acceptingWork],
        )
        : await client.query<{ version: number }>(
          `update public.editor_expertise
              set intro = $3, working_on = $4, open_to = $5, capacity_note = $6,
                  accepting_work = $7, version = version + 1, updated_at = now()
            where workspace_id = $1::uuid and user_id = $2::uuid and version = $8
           returning version`,
          [workspaceId, auth.userId, input.intro, input.workingOn, input.openTo, input.capacityNote, input.acceptingWork, input.version],
        );
      if (!written.rows[0]) throw new ApiError('VERSION_CONFLICT', 409);
      const nextVersion = written.rows[0].version;

      await client.query(
        `delete from public.editor_service_interest where workspace_id = $1::uuid and user_id = $2::uuid`,
        [workspaceId, auth.userId],
      );
      for (const item of input.services) {
        await client.query(
          `insert into public.editor_service_interest (workspace_id, user_id, service_code, level)
           values ($1::uuid, $2::uuid, $3, $4)`,
          [workspaceId, auth.userId, item.code, item.level],
        );
      }
      await client.query(
        `delete from public.editor_genre_interest where workspace_id = $1::uuid and user_id = $2::uuid`,
        [workspaceId, auth.userId],
      );
      for (const item of input.genres) {
        await client.query(
          `insert into public.editor_genre_interest (workspace_id, user_id, genre_code, level)
           values ($1::uuid, $2::uuid, $3, $4)`,
          [workspaceId, auth.userId, item.code, item.level],
        );
      }

      await client.query(
        `select eb_audit.append_event(
          $1::uuid, $2::uuid, 'expertise.updated', 'editor_expertise', $3::uuid,
          true, 'EXPERTISE_OWNER', $4::text[], $5, $6, $7, null, null)`,
        [
          workspaceId,
          auth.userId,
          auth.userId,
          ['intro', 'working_on', 'open_to', 'capacity_note', 'accepting_work', 'services', 'genres'],
          correlation,
          input.version,
          nextVersion,
        ],
      );

      const response = await client.query<ExpertiseRow>(EXPERTISE_SQL, [workspaceId]);
      const row = response.rows.find((candidate) => candidate.editorId === auth.userId);
      if (!row) throw new ApiError('EXPERTISE_NOT_FOUND', 404);
      return toExpertise(row);
    });
    return Response.json({ expertise }, { headers: NO_STORE_HEADERS });
  });
}
