import { ApiError, correlationId, errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../db.js';
import {
  assertAllowedFields,
  audit,
  limitOf,
  requiredBody,
  requireUuid,
} from '../../../_shared.js';

export const dynamic = 'force-dynamic';

async function assertThreadMember(workspaceId: string, userId: string, threadId: string): Promise<void> {
  const result = await query(
    `select 1 from collaboration_thread_member
      where workspace_id = $1::uuid and thread_id = $2::uuid and user_id = $3::uuid`,
    [workspaceId, threadId, userId],
  );
  if (!result.rows[0]) throw new ApiError('THREAD_NOT_FOUND', 404);
}

export async function GET(request: Request, routeContext: { params: Promise<{ threadId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin', 'editor']);
      const threadId = requireUuid((await routeContext.params).threadId, 'THREAD_ID_INVALID');
      await assertThreadMember(workspaceId, context.userId, threadId);
      const url = new URL(request.url);
      const result = await query<Record<string, unknown>>(
        `select m.id::text as id, m.thread_id::text as "threadId",
                m.author_id::text as "authorId",
                coalesce(s."displayName", 'Workspace member') as "authorDisplayName",
                m.body, m.created_at as "createdAt"
           from collaboration_message m
           left join eb_security.workspace_team_summary s
             on s.workspace_id = m.workspace_id and s."editorId" = m.author_id
          where m.workspace_id = $1::uuid and m.thread_id = $2::uuid
          order by m.created_at asc
          limit $3`,
        [workspaceId, threadId, limitOf(url.searchParams.get('limit'))],
      );
      return Response.json({ messages: result.rows }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function POST(request: Request, routeContext: { params: Promise<{ threadId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const threadId = requireUuid((await routeContext.params).threadId, 'THREAD_ID_INVALID');
      const body = await parseJson(request);
      assertAllowedFields(body, ['body'], 'MESSAGE_FIELDS_INVALID');
      const messageBody = requiredBody(body.body, 'MESSAGE_BODY_INVALID', 5000);
      const created = await withTransaction(async (client) => {
        const member = await client.query(
          `select t.status
             from collaboration_thread_member m
             join collaboration_thread t
               on t.workspace_id = m.workspace_id and t.id = m.thread_id
            where m.workspace_id = $1::uuid and m.thread_id = $2::uuid and m.user_id = $3::uuid`,
          [workspaceId, threadId, context.userId],
        );
        if (!member.rows[0]) throw new ApiError('THREAD_NOT_FOUND', 404);
        if (member.rows[0].status === 'archived') throw new ApiError('THREAD_ARCHIVED', 409);
        const result = await client.query<Record<string, unknown>>(
          `insert into collaboration_message (workspace_id, thread_id, author_id, body)
           values ($1::uuid, $2::uuid, $3::uuid, $4)
           returning id::text as id, thread_id::text as "threadId",
                     author_id::text as "authorId", body,
                     created_at as "createdAt"`,
          [workspaceId, threadId, context.userId, messageBody],
        );
        const message = result.rows[0]!;
        await client.query(
          `select eb_security.enqueue_thread_message_notifications($1::uuid, $2::uuid, $3::uuid, $4::uuid)`,
          [workspaceId, threadId, message.id, context.userId],
        );
        await audit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'collaboration.message.created',
          resourceType: 'collaboration_message',
          resourceId: message.id as string,
          reason: 'COLLABORATION_MESSAGE_CREATED',
          changedFields: ['body'],
          correlationId: correlationId(request),
        });
        return message;
      });
      return Response.json({ message: created }, { status: 201 });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
