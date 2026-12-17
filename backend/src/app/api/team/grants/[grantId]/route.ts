import { correlationId, errorResponse, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';
import { appendAudit, isTeamPersistenceError, requireUuid } from '../../_shared.js';

export const dynamic = 'force-dynamic';

function persistenceResponse(error: unknown): Response {
  if (isTeamPersistenceError(error)) return Response.json({ error: 'TEAM_OPERATIONS_UNAVAILABLE' }, { status: 503 });
  return errorResponse(error);
}

export async function DELETE(request: Request, routeContext: { params: Promise<{ grantId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const grantId = requireUuid((await routeContext.params).grantId, 'GRANT_ID_INVALID');
      const result = await withTransaction(async (client) => {
        const updated = await client.query<Record<string, unknown>>(
          `update access_grant set revoked_at = coalesce(revoked_at, now())
            where id = $1::uuid and workspace_id = $2::uuid
            returning id::text as id, revoked_at as "revokedAt"`,
          [grantId, workspaceId],
        );
        if (!updated.rows[0]) return null;
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'team.grant.revoked',
          resourceType: 'access_grant',
          resourceId: grantId,
          reason: 'GRANT_REVOKED',
          changedFields: ['revoked_at'],
          correlationId: correlationId(request),
        });
        return updated.rows[0]!;
      });
      if (!result) return Response.json({ error: 'GRANT_NOT_FOUND' }, { status: 404 });
      return Response.json({ grant: { id: result.id, revokedAt: result.revokedAt }, revoked: true });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}
