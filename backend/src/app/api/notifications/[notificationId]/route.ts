import { correlationId, errorResponse, parseJson, withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';
import { appendAudit, isTeamPersistenceError, requireUuid } from '../../team/_shared.js';

export const dynamic = 'force-dynamic';

function persistenceResponse(error: unknown): Response {
  if (isTeamPersistenceError(error)) return Response.json({ error: 'NOTIFICATION_OPERATIONS_UNAVAILABLE' }, { status: 503 });
  return errorResponse(error);
}

export async function PATCH(request: Request, routeContext: { params: Promise<{ notificationId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const notificationId = requireUuid((await routeContext.params).notificationId, 'NOTIFICATION_ID_INVALID');
      const body = await parseJson(request);
      const keys = Object.keys(body);
      if (keys.some((key) => key !== 'status') || body.status !== 'read') return Response.json({ error: 'NOTIFICATION_PATCH_INVALID' }, { status: 400 });
      const result = await withTransaction(async (client) => {
        const updated = await client.query<Record<string, unknown>>(
          `update notification
              set status = 'read', read_at = coalesce(read_at, now()), updated_at = now()
            where id = $1::uuid and workspace_id = $2::uuid and recipient_id = $3::uuid
            returning id::text as id, status, read_at as "readAt"`,
          [notificationId, workspaceId, context.userId],
        );
        if (!updated.rows[0]) return null;
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'notification.read',
          resourceType: 'notification',
          resourceId: notificationId,
          reason: 'NOTIFICATION_MARKED_READ',
          changedFields: ['status', 'read_at'],
          correlationId: correlationId(request),
        });
        return updated.rows[0]!;
      });
      if (!result) return Response.json({ error: 'NOTIFICATION_NOT_FOUND' }, { status: 404 });
      return Response.json({ notification: result });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}

export async function POST(request: Request, routeContext: { params: Promise<{ notificationId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const notificationId = requireUuid((await routeContext.params).notificationId, 'NOTIFICATION_ID_INVALID');
      const result = await withTransaction(async (client) => {
        const current = await client.query<{ attempts: number; status: string }>(
          `select attempts, status from notification
            where id = $1::uuid and workspace_id = $2::uuid and recipient_id = $3::uuid
            for update`,
          [notificationId, workspaceId, context.userId],
        );
        const row = current.rows[0];
        if (!row) return { kind: 'missing' as const };
        if (row.status !== 'failed') return { kind: 'notFailed' as const, status: row.status };
        if (row.attempts >= 5) return { kind: 'limit' as const };
        const updated = await client.query<Record<string, unknown>>(
          `update notification
              set status = 'pending', attempts = attempts + 1, last_error = null,
                  failed_at = null, updated_at = now()
            where id = $1::uuid
            returning id::text as id, status, attempts`,
          [notificationId],
        );
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'notification.retry_requested',
          resourceType: 'notification',
          resourceId: notificationId,
          reason: 'NOTIFICATION_RETRY_REQUESTED',
          changedFields: ['status', 'attempts', 'last_error'],
          correlationId: correlationId(request),
        });
        return { kind: 'retried' as const, notification: updated.rows[0] };
      });
      if (result.kind === 'missing') return Response.json({ error: 'NOTIFICATION_NOT_FOUND' }, { status: 404 });
      if (result.kind === 'limit') return Response.json({ error: 'NOTIFICATION_RETRY_LIMIT' }, { status: 429 });
      if (result.kind === 'notFailed') return Response.json({ error: 'NOTIFICATION_NOT_FAILED', status: result.status }, { status: 409 });
      return Response.json({ notification: result.notification });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}
