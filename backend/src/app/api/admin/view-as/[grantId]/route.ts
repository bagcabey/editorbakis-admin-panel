import { correlationId, withAuthenticatedRequest } from '../../../../../api-utils.js';
import {
  assertAdmin,
  auditViewAsRead,
  grantId,
  loadViewAsGrant,
  readSafeProjection,
  revokeViewAsGrant,
} from '../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ grantId: string }> };

function noStoreHeaders(): HeadersInit {
  return { 'cache-control': 'no-store', vary: 'cookie' };
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    assertAdmin(auth, workspaceId);
    const id = grantId((await context.params).grantId);
    const grant = await loadViewAsGrant({ workspaceId, actorId: auth.userId, id });
    const projection = await readSafeProjection(auth.userId, workspaceId, grant);
    await auditViewAsRead({
      workspaceId,
      actorId: auth.userId,
      grantId: grant.id,
      subjectUserId: grant.subjectUserId,
      correlationId: correlationId(request),
    });
    return Response.json(
      {
        viewAs: {
          grantId: grant.id,
          subjectUserId: grant.subjectUserId,
          expiresAt: grant.expiresAt,
          readOnly: true,
          pii: false,
        },
        projection,
      },
      { headers: noStoreHeaders() },
    );
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    assertAdmin(auth, workspaceId);
    const id = grantId((await context.params).grantId);
    await revokeViewAsGrant({
      workspaceId,
      actorId: auth.userId,
      id,
      correlationId: correlationId(request),
    });
    return new Response(null, { status: 204, headers: noStoreHeaders() });
  });
}
