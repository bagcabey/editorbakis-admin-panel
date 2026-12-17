import { ApiError, correlationId, errorResponse, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import {
  assertAllowedFields,
  audit,
  enqueueNotification,
  managerOnly,
  optionalBody,
  requireRequestStatus,
  requireUuid,
  requireVersion,
} from '../../_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, routeContext: { params: Promise<{ requestId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const requestId = requireUuid((await routeContext.params).requestId, 'HELP_REQUEST_ID_INVALID');
      const result = await query<Record<string, unknown>>(
        `select r.id::text as id, r.requester_id::text as "requesterId",
                r.category, r.title, r.body, r.status,
                r.assigned_to::text as "assignedTo", r.answer, r.version,
                r.created_at as "createdAt", r.updated_at as "updatedAt"
           from help_request r
          where r.workspace_id = $1::uuid and r.id = $2::uuid
            and ($3::boolean or r.requester_id = $4::uuid)`,
        [workspaceId, requestId, context.memberships.some((m) => m.workspaceId === workspaceId && m.role === 'admin'), context.userId],
      );
      if (!result.rows[0]) return Response.json({ error: 'HELP_REQUEST_NOT_FOUND' }, { status: 404 });
      return Response.json({ request: result.rows[0] }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function PATCH(request: Request, routeContext: { params: Promise<{ requestId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      managerOnly(context, workspaceId);
      const requestId = requireUuid((await routeContext.params).requestId, 'HELP_REQUEST_ID_INVALID');
      const body = await parseJson(request);
      assertAllowedFields(body, ['status', 'assignedTo', 'answer', 'version']);
      const hasStatus = Object.hasOwn(body, 'status');
      const hasAssignedTo = Object.hasOwn(body, 'assignedTo');
      const hasAnswer = Object.hasOwn(body, 'answer');
      if (!hasStatus && !hasAssignedTo && !hasAnswer) throw new ApiError('HELP_REQUEST_PATCH_EMPTY', 400);
      const status = hasStatus ? requireRequestStatus(body.status) : null;
      const assignedTo = hasAssignedTo ? (body.assignedTo === null ? null : requireUuid(body.assignedTo, 'HELP_REQUEST_ASSIGNEE_INVALID')) : null;
      const answer = hasAnswer ? optionalBody(body.answer, 'HELP_REQUEST_ANSWER_INVALID', 12000) : null;
      const version = requireVersion(body.version);

      const updated = await withTransaction(async (client) => {
        const currentResult = await client.query<{ requester_id: string; version: number }>(
          `select requester_id::text, version from help_request
            where workspace_id = $1::uuid and id = $2::uuid`,
          [workspaceId, requestId],
        );
        const current = currentResult.rows[0];
        if (!current) return { kind: 'missing' as const };
        if (current.version !== version) throw new ApiError('HELP_REQUEST_VERSION_CONFLICT', 409);
        if (hasAssignedTo && assignedTo) {
          const assignee = await client.query(
            `select 1 from eb_security.workspace_team_summary
              where workspace_id = $1::uuid and "editorId" = $2::uuid`,
            [workspaceId, assignedTo],
          );
          if (!assignee.rows[0]) throw new ApiError('HELP_REQUEST_ASSIGNEE_INVALID', 400);
        }
        const result = await client.query<Record<string, unknown>>(
          `update help_request
              set status = case when $3::boolean then $4 else status end,
                  assigned_to = case when $5::boolean then $6::uuid else assigned_to end,
                  answer = case when $7::boolean then $8 else answer end,
                  version = version + 1, updated_at = now()
            where workspace_id = $1::uuid and id = $2::uuid and version = $9
            returning id::text as id, requester_id::text as "requesterId",
                      category, title, body, status, assigned_to::text as "assignedTo",
                      answer, version, updated_at as "updatedAt"`,
          [workspaceId, requestId, hasStatus, status, hasAssignedTo, assignedTo, hasAnswer, answer, version],
        );
        const updatedRequest = result.rows[0]!;
        await enqueueNotification(client, {
          workspaceId,
          recipientId: current.requester_id,
          kind: 'help.request.updated',
          resourceType: 'help_request',
          resourceId: requestId,
          payload: { requestId, status: updatedRequest.status },
          idempotencyKey: `help.request.updated:${requestId}:${updatedRequest.version}`,
        });
        await audit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'collaboration.help_request.updated',
          resourceType: 'help_request',
          resourceId: requestId,
          reason: 'HELP_REQUEST_UPDATED',
          changedFields: [
            ...(hasStatus ? ['status'] : []),
            ...(hasAssignedTo ? ['assigned_to'] : []),
            ...(hasAnswer ? ['answer'] : []),
            'version',
          ],
          correlationId: correlationId(request),
        });
        return { kind: 'updated' as const, request: updatedRequest };
      });
      if (updated.kind === 'missing') return Response.json({ error: 'HELP_REQUEST_NOT_FOUND' }, { status: 404 });
      return Response.json({ request: updated.request });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
