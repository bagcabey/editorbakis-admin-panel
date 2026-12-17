import { ApiError, correlationId, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';
import { assertAllowedFields, audit, managerOnly, notifyMembers, optionalBody, requireRequestStatus, requireUuid, requireVersion } from '../../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ requestId: string }> };

export async function PATCH(request: Request, routeContext: Context) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    managerOnly(context, workspaceId);
    const requestId = requireUuid((await routeContext.params).requestId, 'HELP_REQUEST_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['status', 'answer', 'assignedTo', 'version']);
    const status = requireRequestStatus(body.status);
    const answer = optionalBody(body.answer, 'HELP_ANSWER_INVALID', 12000);
    const assignedTo = body.assignedTo === null || body.assignedTo === undefined || body.assignedTo === '' ? null : requireUuid(body.assignedTo, 'HELP_ASSIGNEE_INVALID');
    const version = requireVersion(body.version);
    const result = await withTransaction(async (client) => {
      const updated = await client.query(`update help_request set status = $1, answer = $2, assigned_to = $3::uuid, version = version + 1, updated_at = now() where id = $4::uuid and workspace_id = $5::uuid and version = $6 returning id::text as id, status, answer, assigned_to::text as "assignedTo", version, updated_at as "updatedAt", requester_id::text as "requesterId"`, [status, answer, assignedTo, requestId, workspaceId, version]);
      if (!updated.rows[0]) throw new ApiError('VERSION_CONFLICT', 409);
      const row = updated.rows[0];
      await audit(client, { workspaceId, actorId: context.userId, action: 'help.request.updated', resourceType: 'help_request', resourceId: requestId, reason: 'HELP_REQUEST_UPDATED', changedFields: ['status', 'answer', 'assignedTo'], correlationId: correlationId(request) });
      await notifyMembers(client, { workspaceId, excludedUserId: context.userId, kind: 'help.request.updated', resourceType: 'help_request', resourceId: requestId, payload: { status } });
      return row;
    });
    return Response.json({ request: result });
  });
}
