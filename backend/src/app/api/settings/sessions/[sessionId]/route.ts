import { correlationId, errorResponse, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { clearSessionCookie, hashOpaqueToken } from '../../../../../auth.js';
import { withTransaction } from '../../../../../db.js';
import { appendAudit, isTeamPersistenceError, requireUuid } from '../../../team/_shared.js';

export const dynamic = 'force-dynamic';

function currentToken(request: Request): string | null {
  const cookie = request.headers.get('cookie') ?? '';
  const match = cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith('eb_session='));
  return match ? match.slice('eb_session='.length) : null;
}

export async function DELETE(request: Request, routeContext: { params: Promise<{ sessionId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const sessionId = requireUuid((await routeContext.params).sessionId, 'SESSION_ID_INVALID');
      const currentHash = currentToken(request) ? hashOpaqueToken(currentToken(request)!) : null;
      const result = await withTransaction(async (client) => {
        const revoked = await client.query<{ id: string; tokenHash: string }>(
          `update auth_session set revoked_at = coalesce(revoked_at, now())
            where id = $1::uuid and user_id = $2::uuid and revoked_at is null
            returning id::text, token_hash as "tokenHash"`,
          [sessionId, context.userId],
        );
        if (!revoked.rows[0]) return null;
        await appendAudit(client, {
          workspaceId, actorId: context.userId, action: 'settings.session.revoked', resourceType: 'auth_session', resourceId: sessionId,
          reason: 'SESSION_REVOKED', changedFields: ['revoked_at'], correlationId: correlationId(request),
        });
        return revoked.rows[0]!;
      });
      if (!result) return Response.json({ error: 'SESSION_NOT_FOUND' }, { status: 404 });
      const response = Response.json({ revoked: true, sessionId });
      if (result.tokenHash === currentHash) return clearSessionCookie(response);
      return response;
    } catch (error) {
      if (isTeamPersistenceError(error)) return Response.json({ error: 'SESSION_OPERATIONS_UNAVAILABLE' }, { status: 503 });
      return errorResponse(error);
    }
  });
}
