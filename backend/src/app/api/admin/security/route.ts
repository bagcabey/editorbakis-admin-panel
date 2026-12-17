import { correlationId, withAuthenticatedRequest } from '../../../../api-utils.js';
import { parseAdminSecurityLimit, parseAdminSecurityScope } from '../../../../security/admin-rbac.js';
import { loadAdminSecurityOverview } from './_shared.js';

export const dynamic = 'force-dynamic';

function noStoreHeaders(): HeadersInit {
  return { 'cache-control': 'no-store', vary: 'cookie' };
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    const url = new URL(request.url);
    const overview = await loadAdminSecurityOverview({
      workspaceId,
      actorId: context.userId,
      scope: parseAdminSecurityScope(url.searchParams.get('scope')),
      limit: parseAdminSecurityLimit(url.searchParams.get('limit')),
      correlationId: correlationId(request),
    });
    return Response.json(overview, { headers: noStoreHeaders() });
  });
}
