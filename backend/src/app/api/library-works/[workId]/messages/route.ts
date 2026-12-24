import { ApiError, correlationId, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import {
  appendBoardAudit,
  assertAllowedFields,
  enqueueBoardNotification,
  PRIVATE_HEADERS,
  requireText,
  requireUuid,
} from '../../../../../board-shared.js';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ workId: string }> };
type MessageRow = {
  id: string;
  author_id: string;
  author_name: string;
  body: string;
  created_at: string;
};

async function assertMessageAccess(workspaceId: string, workId: string): Promise<{ title: string; canWrite: boolean }> {
  const result = await query<{ title: string; allowed: boolean; can_write: boolean }>(
    `select b.title,
            eb_security.board_private_work_access($1::uuid, $2::uuid, eb_security.request_user_id()) as allowed,
            eb_security.board_message_write_access($1::uuid, $2::uuid, eb_security.request_user_id()) as can_write
       from eb_security.board_work_summary b
      where b.workspace_id = $1::text and b.work_id = $2::text`,
    [workspaceId, workId],
  );
  if (!result.rows[0]) throw new ApiError('WORK_NOT_FOUND', 404);
  if (!result.rows[0].allowed) throw new ApiError('WORK_MESSAGES_FORBIDDEN', 403);
  return { title: result.rows[0].title, canWrite: result.rows[0].can_write };
}
function messageProjection(row: MessageRow) {
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_name,
    body: row.body,
    createdAt: row.created_at,
  };
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (_auth, workspaceId) => {
    const { workId: rawWorkId } = await context.params;
    const workId = requireUuid(rawWorkId, 'WORK_NOT_FOUND');
    await assertMessageAccess(workspaceId, workId);
    const result = await query<MessageRow>(
      `select id, author_id, author_name, body, created_at
         from eb_security.board_work_message
        where work_id = $1::text
        order by created_at asc, id asc`,
      [workId],
    );
    return Response.json({ messages: result.rows.map(messageProjection) }, { headers: PRIVATE_HEADERS });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const { workId: rawWorkId } = await context.params;
    const workId = requireUuid(rawWorkId, 'WORK_NOT_FOUND');
    const work = await assertMessageAccess(workspaceId, workId);
    if (!work.canWrite) throw new ApiError('WORK_MESSAGES_FORBIDDEN', 403);
    const body = await parseJson(request);
    assertAllowedFields(body, ['body']);
    const messageBody = requireText(body.body, 'WORK_MESSAGE_INVALID', 4000);
    const correlation = correlationId(request);

    const message = await withTransaction(async (client) => {
      const author = await client.query<{ display_name: string }>(
        `select display_name from public.app_user where id = $1::uuid`,
        [auth.userId],
      );
      const messageId = crypto.randomUUID();
      const inserted = await client.query<MessageRow>(
        `insert into public.work_message (id, work_id, author_id, body)
         values ($1::uuid, $2::uuid, $3::uuid, $4)
         returning id::text, author_id::text, $5::text as author_name, body,
                   to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at`,
        [messageId, workId, auth.userId, messageBody, author.rows[0]?.display_name ?? 'Ekip üyesi'],
      );
      const recipients = await client.query<{ user_id: string }>(
        `select user_id::text
           from eb_security.board_notification_recipients($1::uuid, $2::uuid, $3::uuid)`,
        [workspaceId, workId, auth.userId],
      );
      const actorName = author.rows[0]?.display_name ?? 'Ekip üyesi';
      for (const recipient of recipients.rows) {
        await enqueueBoardNotification(
          client,
          workspaceId,
          recipient.user_id,
          'work.message',
          'work_message',
          messageId,
          { workId, workTitle: work.title, actorName, messageId },
          `work.message:${messageId}:${recipient.user_id}`,
        );
      }
      await appendBoardAudit(client, workspaceId, auth.userId, 'work.message.created', 'work_message', messageId, ['body'], correlation, null, null, 'WORK_MESSAGE_CREATED');
      return messageProjection(inserted.rows[0]!);
    });

    return Response.json({ message }, { status: 201, headers: PRIVATE_HEADERS });
  });
}
