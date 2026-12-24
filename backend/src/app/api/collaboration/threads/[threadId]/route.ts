import { ApiError, correlationId, errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import {
  assertAllowedFields,
  audit,
  isManager,
  optionalText,
  requireThreadStatus,
  requireUuid,
  requireVersion,
} from '../../_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, routeContext: { params: Promise<{ threadId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin', 'editor']);
      const threadId = requireUuid((await routeContext.params).threadId, 'THREAD_ID_INVALID');
      const result = await query<Record<string, unknown>>(
        `select t.id::text as id, t.kind, t.subject, t.status,
                t.created_by::text as "createdBy", t.created_at as "createdAt",
                t.updated_at as "updatedAt",
                array_agg(m.user_id::text order by m.created_at asc) as "participantIds"
           from collaboration_thread t
           join collaboration_thread_member mine
             on mine.workspace_id = t.workspace_id
            and mine.thread_id = t.id
            and mine.user_id = $3::uuid
           join collaboration_thread_member m
             on m.workspace_id = t.workspace_id and m.thread_id = t.id
          where t.workspace_id = $1::uuid and t.id = $2::uuid
          group by t.id`,
        [workspaceId, threadId, context.userId],
      );
      if (!result.rows[0]) return Response.json({ error: 'THREAD_NOT_FOUND' }, { status: 404 });
      return Response.json({ thread: result.rows[0] }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function PATCH(request: Request, routeContext: { params: Promise<{ threadId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const threadId = requireUuid((await routeContext.params).threadId, 'THREAD_ID_INVALID');
      const body = await parseJson(request);
      assertAllowedFields(body, ['status', 'subject', 'version']);
      const hasStatus = Object.hasOwn(body, 'status');
      const hasSubject = Object.hasOwn(body, 'subject');
      if (!hasStatus && !hasSubject) throw new ApiError('THREAD_PATCH_EMPTY', 400);
      const status = hasStatus ? requireThreadStatus(body.status) : null;
      const subject = hasSubject ? optionalText(body.subject, 'THREAD_SUBJECT_INVALID', 240) : null;
      const version = requireVersion(body.version);

      const updated = await withTransaction(async (client) => {
        const current = await client.query<{ created_by: string; version: number }>(
          `select created_by::text, version
             from collaboration_thread
            where workspace_id = $1::uuid and id = $2::uuid`,
          [workspaceId, threadId],
        );
        const row = current.rows[0];
        if (!row) return { kind: 'missing' as const };
        const manager = isManager(context, workspaceId);
        if (row.created_by !== context.userId && !manager) throw new ApiError('THREAD_OWNER_REQUIRED', 403);
        if (row.version !== version) throw new ApiError('THREAD_VERSION_CONFLICT', 409);
        const result = await client.query<Record<string, unknown>>(
          `update collaboration_thread
              set status = case when $3::boolean then $4 else status end,
                  subject = case when $5::boolean then $6 else subject end,
                  version = version + 1, updated_at = now()
            where workspace_id = $1::uuid and id = $2::uuid and version = $7
            returning id::text as id, kind, subject, status, version,
                      created_at as "createdAt", updated_at as "updatedAt"`,
          [workspaceId, threadId, hasStatus, status, hasSubject, subject, version],
        );
        await audit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'collaboration.thread.updated',
          resourceType: 'collaboration_thread',
          resourceId: threadId,
          reason: 'COLLABORATION_THREAD_UPDATED',
          changedFields: [...(hasStatus ? ['status'] : []), ...(hasSubject ? ['subject'] : []), 'version'],
          correlationId: correlationId(request),
        });
        return { kind: 'updated' as const, thread: result.rows[0] };
      });
      if (updated.kind === 'missing') return Response.json({ error: 'THREAD_NOT_FOUND' }, { status: 404 });
      return Response.json({ thread: updated.thread });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
