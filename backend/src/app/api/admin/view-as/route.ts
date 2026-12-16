import { correlationId, parseJson, withAuthenticatedRequest } from '../../../../api-utils.js';
import {
  assertAdmin,
  assertAllowedFields,
  createViewAsGrant,
  durationSeconds,
  listViewAsGrants,
  readSafeProjection,
  subjectUserId,
} from './_shared.js';

export const dynamic = 'force-dynamic';

function noStoreHeaders(): HeadersInit {
  return { 'cache-control': 'no-store', vary: 'cookie' };
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    assertAdmin(context, workspaceId);
    const grants = await listViewAsGrants(workspaceId, context.userId);
    return Response.json({ grants }, { headers: noStoreHeaders() });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    assertAdmin(context, workspaceId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['subjectUserId', 'durationSeconds']);
    const grant = await createViewAsGrant({
      workspaceId,
      actorId: context.userId,
      subjectId: subjectUserId(body.subjectUserId),
      durationSeconds: durationSeconds(body.durationSeconds),
      correlationId: correlationId(request),
    });
    const projection = await readSafeProjection(context.userId, workspaceId, grant);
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
      { status: 201, headers: noStoreHeaders() },
    );
  });
}
