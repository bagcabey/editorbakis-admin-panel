import { correlationId, errorResponse, parseJson, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import {
  assertAllowedFields,
  audit,
  isManager,
  limitOf,
  notifyMembers,
  requireCategory,
  requiredBody,
  requiredText,
} from '../_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const url = new URL(request.url);
      const manager = isManager(context, workspaceId);
      const result = await query<Record<string, unknown>>(
        `select r.id::text as id, r.requester_id::text as "requesterId",
                coalesce(s."displayName", 'Workspace member') as "requesterDisplayName",
                r.category, r.title, r.body, r.status,
                r.assigned_to::text as "assignedTo", r.answer,
                r.version, r.created_at as "createdAt", r.updated_at as "updatedAt"
           from help_request r
           left join eb_security.workspace_team_summary s
             on s.workspace_id = r.workspace_id and s."editorId" = r.requester_id
          where r.workspace_id = $1::uuid
            and ($2::boolean or r.requester_id = $3::uuid)
          order by r.updated_at desc
          limit $4`,
        [workspaceId, manager, context.userId, limitOf(url.searchParams.get('limit'))],
      );
      return Response.json({ requests: result.rows }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const body = await parseJson(request);
      assertAllowedFields(body, ['category', 'title', 'body']);
      const category = requireCategory(body.category);
      const title = requiredText(body.title, 'HELP_REQUEST_TITLE_INVALID', 240);
      const requestBody = requiredBody(body.body, 'HELP_REQUEST_BODY_INVALID', 8000);
      const created = await withTransaction(async (client) => {
        const result = await client.query<Record<string, unknown>>(
          `insert into help_request (workspace_id, requester_id, category, title, body)
           values ($1::uuid, $2::uuid, $3, $4, $5)
           returning id::text as id, category, title, body, status, version,
                     created_at as "createdAt", updated_at as "updatedAt"`,
          [workspaceId, context.userId, category, title, requestBody],
        );
        const createdRequest = result.rows[0]!;
        await notifyMembers(client, {
          workspaceId,
          excludedUserId: context.userId,
          managersOnly: true,
          kind: 'help.request.created',
          resourceType: 'help_request',
          resourceId: createdRequest.id as string,
          payload: { requestId: createdRequest.id, title },
        });
        await audit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'collaboration.help_request.created',
          resourceType: 'help_request',
          resourceId: createdRequest.id as string,
          reason: 'HELP_REQUEST_CREATED',
          changedFields: ['category', 'title', 'body'],
          correlationId: correlationId(request),
        });
        return createdRequest;
      });
      return Response.json({ request: created }, { status: 201 });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
