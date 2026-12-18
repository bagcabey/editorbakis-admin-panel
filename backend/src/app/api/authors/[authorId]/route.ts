import { parseJson, requireRole, withAuthenticatedRequest, ApiError } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields, requestId, requireVersion } from '../../workshops/_shared.js';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ authorId: string }> };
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
        `select id, display_name, status, version, email, phone,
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
    assertAllowedFields(body, ['version', 'displayName', 'email', 'phone', 'privateNotes']);
    const expectedVersion = Number(requireVersion(body.version));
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
    if (!assignments.length) throw new ApiError('AUTHOR_PATCH_EMPTY', 400);
    const versionParam = values.length + 1;
    const idParam = values.length + 2;
    const workspaceParam = values.length + 3;
    let result: string;
    try {
      result = await withTransaction(async (client) => {
        const current = await client.query<{ status: string; version: number }>(
          `select status, version
             from author
            where id = $1::uuid and workspace_id = $2::uuid
            for update`,
          [authorId, workspaceId],
        );
        const currentRow = current.rows[0];
        if (!currentRow) throw new ApiError('AUTHOR_NOT_FOUND', 404);
        if (currentRow.version !== expectedVersion) throw new ApiError('VERSION_CONFLICT', 409, { currentVersion: currentRow.version });
        if (currentRow.status === 'archived') throw new ApiError('AUTHOR_ARCHIVED', 409);
        const updated = await client.query<{ id: string }>(
          `update author
              set ${assignments.join(', ')}, version = version + 1, updated_at = now()
            where id = $${idParam}::uuid
              and workspace_id = $${workspaceParam}::uuid
              and version = $${versionParam}
            returning id::text`,
          [...values, expectedVersion, authorId, workspaceId],
        );
        if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'author.updated', 'author', $3::uuid,
                  true, 'AUTHOR_MANAGER', $4::text[], $5)`,
          [workspaceId, context.userId, authorId, Object.keys(body).filter((field) => field !== 'version'), request.headers.get('x-request-id') || crypto.randomUUID()],
        );
        return updated.rows[0]!.id;
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ApiError('AUTHOR_ALREADY_EXISTS', 409);
      throw error;
    }
    const [author, works] = await Promise.all([
      query<AuthorRow>(
        `select id, display_name, status, version, email, phone,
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

export async function DELETE(request: Request, routeContext: RouteContext) {
  const { authorId } = await routeContext.params;
  if (!UUID_PATTERN.test(authorId)) return Response.json({ error: 'AUTHOR_ID_INVALID' }, { status: 400 });
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    requireRole(context, workspaceId, ['admin', 'lead_editor']);
    const body = await readBody(request);
    assertAllowedFields(body, ['version']);
    const expectedVersion = Number(requireVersion(body.version));
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ?? requestId(request);

    const result = await withTransaction(async (client) => {
      const current = await client.query<{ id: string; status: string; version: number }>(
        `select id::text, status, version
           from author
          where id = $1::uuid and workspace_id = $2::uuid
          for update`,
        [authorId, workspaceId],
      );
      const row = current.rows[0];
      if (!row) throw new ApiError('AUTHOR_NOT_FOUND', 404);
      const replay = await client.query<{ resourceId: string | null }>(
        `select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'author.archived', $4::uuid)::text as "resourceId"`,
        [workspaceId, context.userId, correlation, authorId],
      );
      if (replay.rows[0]?.resourceId) return { id: authorId, status: 'archived', version: row.version, replayed: true };
      if (row.version !== expectedVersion) throw new ApiError('VERSION_CONFLICT', 409, { currentVersion: row.version });
      if (row.status === 'archived') throw new ApiError('AUTHOR_NOT_ACTIVE', 409);
      const archived = await client.query<{ id: string; status: string; version: number }>(
        `update author
            set status = 'archived', version = version + 1, updated_at = now()
          where id = $1::uuid and workspace_id = $2::uuid and status <> 'archived' and version = $3
          returning id::text, status, version`,
        [authorId, workspaceId, expectedVersion],
      );
      if (archived.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      const next = archived.rows[0]!;
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'author.archived', 'author', $3::uuid,
                true, 'AUTHOR_MANAGER', $4::text[], $5, $6, $7)`,
        [workspaceId, context.userId, authorId, ['status'], correlation, expectedVersion, next.version],
      );
      return { ...next, replayed: false };
    });
    return Response.json(
      { author: result },
      result.replayed ? { headers: { 'idempotent-replay': 'true' } } : undefined,
    );
  });
}

