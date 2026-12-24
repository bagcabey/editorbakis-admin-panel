import { requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';
import { loadFinanceSummary } from '../../../../finance-summary.js';
import { jsonResponse, rangeFromSearchParams } from '../../../../finance-validation.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'lead_editor']);
    const { from, to } = rangeFromSearchParams(new URL(request.url).searchParams);
    const summary = await withTransaction((client) => loadFinanceSummary(client, workspaceId, from, to));
    summary.canEdit = auth.memberships.some((membership) => membership.workspaceId === workspaceId && membership.role === 'admin');
    return jsonResponse(summary);
  });
}

