import { correlationId, errorResponse, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { clearSessionCookie } from '../../../../../auth.js';
import { withTransaction } from '../../../../../db.js';
import { appendAudit, isTeamPersistenceError } from '../../../team/_shared.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const result = await withTransaction(async (client) => {
        const revoked = await client.query<{ count: string }>(
          `update auth_session set revoked_at = coalesce(revoked_at, now())
            where user_id = $1::uuid and revoked_at is null`,
          [context.userId],
        );
        await appendAudit(client, {
          workspaceId, actorId: context.userId, action: 'settings.session.revoke_all', resourceType: 'auth_session', resourceId: context.userId,
          reason: 'ALL_SESSIONS_REVOKED', changedFields: ['revoked_at'], correlationId: correlationId(request),
        });
        return revoked.rowCount ?? 0;
      });
      return clearSessionCookie(Response.json({ revoked: result }));
    } catch (error) {
      if (isTeamPersistenceError(error)) return Response.json({ error: 'SESSION_OPERATIONS_UNAVAILABLE' }, { status: 503 });
      return errorResponse(error);
    }
  });
}
