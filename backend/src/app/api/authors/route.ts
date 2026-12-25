import { parseJson, requireRole, withAuthenticatedRequest, ApiError } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';
import { assertAllowedFields } from '../workshops/_shared.js';

export const dynamic = 'force-dynamic';

type AuthorRow = {
  id: string;
  display_name: string;
  status: string;
  version: number;
  email: string | null;
  phone: string | null;
  work_count: number;
  active_project_count: number;
  last_activity_at: string | null;
  can_manage: boolean;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

function requiredText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized.length >= 2 && normalized.length <= maxLength && !/[\u0000\r\n]/u.test(normalized) ? normalized : null;
}

function optionalText(value: unknown, maxLength: number): string | null | undefined {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim();
  if (normalized.length > maxLength || /[\u0000\r\n]/u.test(normalized)) return undefined;
  return normalized || null;
}

function projectAuthor(row: AuthorRow) {
  return {
    id: row.id,
    displayName: row.display_name,
    status: row.status,
    version: row.version,
    email: row.email,
    phone: row.phone,
    workCount: row.work_count,
    activeProjectCount: row.active_project_count,
    lastActivityAt: row.last_activity_at,
    canManage: row.can_manage,
  };
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    return await parseJson(request);
  } catch {
    throw new ApiError('INVALID_REQUEST_BODY', 400);
  }
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async () => {
    const result = await query<AuthorRow>(`
      select id, display_name, status, version, email, phone,
             work_count, active_project_count, last_activity_at, can_manage
        from eb_security.workspace_author_summary
       order by display_name asc, id asc
    `);
    return Response.json({ authors: result.rows.map(projectAuthor) });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    requireRole(context, workspaceId, ['admin']);
    const body = await readBody(request);
    assertAllowedFields(body, ['displayName', 'email', 'phone', 'privateNotes']);
    const displayName = requiredText(body.displayName, 160);
    // Gönderilmeyen isteğe bağlı alan boş sayılır; yalnız yanlış türdeki değer reddedilir.
    const email = optionalText(body.email ?? null, 320);
    const phone = optionalText(body.phone ?? null, 40);
    const privateNotes = optionalText(body.privateNotes ?? null, 8000);
    if (!displayName || email === undefined || phone === undefined || privateNotes === undefined || (email !== null && !EMAIL_PATTERN.test(email))) {
      return Response.json({ error: 'AUTHOR_INPUT_INVALID' }, { status: 400 });
    }

    let author: string;
    try {
      author = await withTransaction(async (client) => {
        const result = await client.query<{ id: string }>(
          `insert into author (workspace_id, display_name, email, phone, private_notes, created_by)
           values ($1::uuid, $2, $3, $4, $5, $6::uuid)
           returning id::text`,
          [workspaceId, displayName, email, phone, privateNotes, context.userId],
        );
        const id = result.rows[0]!.id;
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'author.created', 'author', $3::uuid,
                  true, 'AUTHOR_MANAGER', $4::text[], $5)`,
          [workspaceId, context.userId, id, ['displayName', 'email', 'phone', 'privateNotes'], request.headers.get('x-request-id') || crypto.randomUUID()],
        );
        return id;
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ApiError('AUTHOR_ALREADY_EXISTS', 409);
      throw error;
    }

    const created = await query<AuthorRow>(
      `select id, display_name, status, version, email, phone,
              work_count, active_project_count, last_activity_at, can_manage
         from eb_security.workspace_author_summary
        where id = $1::text`,
      [author],
    );
    return Response.json({ author: projectAuthor(created.rows[0]!) }, { status: 201 });
  });
}

