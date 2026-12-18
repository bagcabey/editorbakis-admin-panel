import { ApiError, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';
import { assertAllowedFields, requestId, requireUuid, requireVersion } from '../../../workshops/_shared.js';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ authorId: string }> };

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    return await parseJson(request);
  } catch {
    throw new ApiError('INVALID_REQUEST_BODY', 400);
  }
}

export async function POST(request: Request, routeContext: RouteContext) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    requireRole(context, workspaceId, ['admin', 'lead_editor']);
    const authorId = requireUuid((await routeContext.params).authorId, 'AUTHOR_ID_INVALID');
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
        `select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'author.restored', $4::uuid)::text as "resourceId"`,
        [workspaceId, context.userId, correlation, authorId],
      );
      if (replay.rows[0]?.resourceId) return { id: authorId, status: 'active', version: row.version, replayed: true };
      if (row.version !== expectedVersion) throw new ApiError('VERSION_CONFLICT', 409, { currentVersion: row.version });
      if (row.status !== 'archived') throw new ApiError('AUTHOR_NOT_ARCHIVED', 409);
      const restored = await client.query<{ id: string; status: string; version: number }>(
        `update author
            set status = 'active', version = version + 1, updated_at = now()
          where id = $1::uuid and workspace_id = $2::uuid and status = 'archived' and version = $3
          returning id::text, status, version`,
        [authorId, workspaceId, expectedVersion],
      );
      if (restored.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      const next = restored.rows[0]!;
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'author.restored', 'author', $3::uuid,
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
