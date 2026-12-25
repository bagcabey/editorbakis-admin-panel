import { errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { query } from '../../../db.js';
import { assertAllowedFields } from '../workshops/_shared.js';
import { POST as createInvitation } from './invitations/route.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (_context, workspaceId) => {
    try {
    const result = await query(`
      select "editorId" as id, "displayName", role, "customRoleId", "customRoleCode", "customRoleLabel", status, version, "profileStatus", "workCount", "workshopCount"
      from eb_security.workspace_team_summary
      where workspace_id = $1::uuid
        and not exists (select 1 from eb_security.hidden_record h where h.kind = 'member' and h.record_id = "editorId")
      order by "displayName"
    `, [workspaceId]);
    return Response.json({ members: result.rows });
    } catch (error) { return errorResponse(error); }
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      // Compatibility alias: only the invitation payload is accepted; legacy
      // account fields must fail closed instead of being silently discarded.
      const body = await parseJson(request);
      assertAllowedFields(body, ['email', 'role', 'customRoleId', 'customRoleCode']);
      const invitationRequest = new Request(request.url, {
        method: 'POST',
        headers: request.headers,
        body: JSON.stringify({ email: body.email, role: body.role, customRoleId: body.customRoleId, customRoleCode: body.customRoleCode }),
      });
      return await createInvitation(invitationRequest);
    } catch (error) {
      return errorResponse(error);
    }
  });
}

