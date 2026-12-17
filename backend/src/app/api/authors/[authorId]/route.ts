import { parseJson, requireRole, withAuthenticatedRequest, ApiError } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields } from '../../workshops/_shared.js';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ authorId: string }> };
type AuthorRow = {
  id: string;
  display_name: string;
  status: string;
  version: number;
  email: string | null;
  phone: string | null;
  private_notes: string | null;
  work_count: number;
  active_project_count: number;
  last_activity_at: string | null;
  can_manage: boolean;
};
type AuthorWorkRow = {
  id: string;
  title: string;
  status: string;
  committed_due: string | null;
  primary_editor_name: string;
  task_count: number;
  completed_task_count: number;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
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

function projectAuthor(row: AuthorRow, works: AuthorWorkRow[]) {
  return {
    id: row.id,
    displayName: row.display_name,
    status: row.status,
    version: row.version,
    email: row.email,
    phone: row.phone,
    privateNotes: row.private_notes,
    workCount: row.work_count,
    activeProjectCount: row.active_project_count,
    lastActivityAt: row.last_activity_at,
    canManage: row.can_manage,
    works: works.map((work) => ({
      id: work.id,
      title: work.title,
      status: work.status,
      committedDue: work.committed_due,
      primaryEditorName: work.primary_editor_name,
      taskCount: work.task_count,
      completedTaskCount: work.completed_task_count,
    })),
  };
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    return await parseJson(request);
  } catch {
    throw new ApiError('INVALID_REQUEST_BODY', 400);
  }
}

export async function GET(request: Request, routeContext: RouteContext) {
  const { authorId } = await routeContext.params;
  if (!UUID_PATTERN.test(authorId)) return Response.json({ error: 'AUTHOR_ID_INVALID' }, { status: 400 });
  return withAuthenticatedRequest(request, async () => {
    const [author, works] = await Promise.all([
      query<AuthorRow>(
        `select id, display_name, status, version, email, phone, private_notes,
                work_count, active_project_count, last_activity_at, can_manage
           from eb_security.workspace_author_summary
          where id = $1::text`,
        [authorId],
      ),
      query<AuthorWorkRow>(
        `select id, title, status, committed_due, primary_editor_name,
                task_count, completed_task_count
           from eb_security.workspace_author_work_summary
          where author_id = $1::text
          order by committed_due nulls last, title asc`,
        [authorId],
      ),
    ]);
    const row = author.rows[0];
    if (!row) return Response.json({ error: 'AUTHOR_NOT_FOUND' }, { status: 404 });
    return Response.json({ author: projectAuthor(row, works.rows) });
  });
}

export async function PATCH(request: Request, routeContext: RouteContext) {
  const { authorId } = await routeContext.params;
  if (!UUID_PATTERN.test(authorId)) return Response.json({ error: 'AUTHOR_ID_INVALID' }, { status: 400 });
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    requireRole(context, workspaceId, ['admin', 'lead_editor']);
    const body = await readBody(request);
    assertAllowedFields(body, ['version', 'displayName', 'email', 'phone', 'privateNotes', 'status']);
    if (!Number.isInteger(body.version) || Number(body.version) < 1) throw new ApiError('VERSION_REQUIRED', 400);
    const assignments: string[] = [];
    const values: unknown[] = [];
    if (Object.hasOwn(body, 'displayName')) {
      const value = requiredText(body.displayName, 160);
      if (!value) return Response.json({ error: 'AUTHOR_INPUT_INVALID' }, { status: 400 });
      assignments.push(`display_name = $${values.length + 1}`);
      values.push(value);
    }
    if (Object.hasOwn(body, 'email')) {
      const value = optionalText(body.email, 320);
      if (value === undefined || (value !== null && !EMAIL_PATTERN.test(value))) return Response.json({ error: 'AUTHOR_INPUT_INVALID' }, { status: 400 });
      assignments.push(`email = $${values.length + 1}`);
      values.push(value);
    }
    if (Object.hasOwn(body, 'phone')) {
      const value = optionalText(body.phone, 40);
      if (value === undefined) return Response.json({ error: 'AUTHOR_INPUT_INVALID' }, { status: 400 });
      assignments.push(`phone = $${values.length + 1}`);
      values.push(value);
    }
    if (Object.hasOwn(body, 'privateNotes')) {
      const value = optionalText(body.privateNotes, 8000);
      if (value === undefined) return Response.json({ error: 'AUTHOR_INPUT_INVALID' }, { status: 400 });
      assignments.push(`private_notes = $${values.length + 1}`);
      values.push(value);
    }
    if (Object.hasOwn(body, 'status')) {
      if (body.status !== 'active' && body.status !== 'archived') return Response.json({ error: 'AUTHOR_STATUS_INVALID' }, { status: 400 });
      assignments.push(`status = $${values.length + 1}`);
      values.push(body.status);
    }
    if (!assignments.length) throw new ApiError('AUTHOR_PATCH_EMPTY', 400);
    const expectedVersion = Number(body.version);
    const versionParam = values.length + 1;
    const idParam = values.length + 2;
    const workspaceParam = values.length + 3;
    const result = await withTransaction(async (client) => {
      const updated = await client.query<{ id: string }>(
        `update author
            set ${assignments.join(', ')}, version = version + 1, updated_at = now()
          where id = $${idParam}::uuid
            and workspace_id = $${workspaceParam}::uuid
            and version = $${versionParam}
          returning id::text`,
        [...values, expectedVersion, authorId, workspaceId],
      );
      if (updated.rowCount !== 1) {
        const current = await client.query<{ version: number }>(
          'select version from author where id = $1::uuid and workspace_id = $2::uuid',
          [authorId, workspaceId],
        );
        if (!current.rows[0]) throw new ApiError('AUTHOR_NOT_FOUND', 404);
        throw new ApiError('VERSION_CONFLICT', 409, { currentVersion: current.rows[0].version });
      }
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'author.updated', 'author', $3::uuid,
                true, 'AUTHOR_MANAGER', $4::text[], $5)`,
        [workspaceId, context.userId, authorId, Object.keys(body).filter((field) => field !== 'version'), request.headers.get('x-request-id') || crypto.randomUUID()],
      );
      return updated.rows[0]!.id;
    });
    const [author, works] = await Promise.all([
      query<AuthorRow>(
        `select id, display_name, status, version, email, phone, private_notes,
                work_count, active_project_count, last_activity_at, can_manage
           from eb_security.workspace_author_summary
          where id = $1::text`,
        [result],
      ),
      query<AuthorWorkRow>(
        `select id, title, status, committed_due, primary_editor_name,
                task_count, completed_task_count
           from eb_security.workspace_author_work_summary
          where author_id = $1::text
          order by committed_due nulls last, title asc`,
        [result],
      ),
    ]);
    return Response.json({ author: projectAuthor(author.rows[0]!, works.rows) });
  });
}

