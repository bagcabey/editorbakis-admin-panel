import { ApiError, correlationId, errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import {
  assertAllowedFields,
  audit,
  limitOf,
  optionalText,
  requireThreadKind,
  requireUuid,
} from '../_shared.js';

export const dynamic = 'force-dynamic';

function participantList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) {
    throw new ApiError('THREAD_PARTICIPANTS_INVALID', 400);
  }
  const ids = value.map((entry) => requireUuid(entry, 'THREAD_PARTICIPANT_INVALID'));
  if (new Set(ids).size !== ids.length) throw new ApiError('THREAD_PARTICIPANTS_INVALID', 400);
  return ids;
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const url = new URL(request.url);
      const result = await query<Record<string, unknown>>(
        `select t.id::text as id, t.kind, t.subject, t.status,
                t.created_by::text as "createdBy", t.created_at as "createdAt",
                t.updated_at as "updatedAt",
                array_agg(m.user_id::text order by m.created_at asc) as "participantIds"
           from collaboration_thread t
           join collaboration_thread_member mine
             on mine.workspace_id = t.workspace_id
            and mine.thread_id = t.id
            and mine.user_id = $2::uuid
           join collaboration_thread_member m
             on m.workspace_id = t.workspace_id and m.thread_id = t.id
          where t.workspace_id = $1::uuid
          group by t.id
          order by t.updated_at desc
          limit $3`,
        [workspaceId, context.userId, limitOf(url.searchParams.get('limit'))],
      );
      return Response.json({ threads: result.rows }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin', 'editor']);
      const body = await parseJson(request);
      assertAllowedFields(body, ['kind', 'subject', 'participantIds']);
      const kind = requireThreadKind(body.kind);
      const subject = optionalText(body.subject, 'THREAD_SUBJECT_INVALID', 240);
      const participantIds = participantList(body.participantIds);
      if (kind === 'direct' && participantIds.length !== 1) throw new ApiError('THREAD_PARTICIPANTS_INVALID', 400);
      if (participantIds.includes(context.userId)) throw new ApiError('THREAD_SELF_PARTICIPANT_INVALID', 400);

      const created = await withTransaction(async (client) => {
        const members = await client.query<{ count: string }>(
          `select count(*)::text as count
             from eb_security.workspace_team_summary
            where workspace_id = $1::uuid
              and "editorId" = any($2::uuid[])`,
          [workspaceId, participantIds],
        );
        if (Number(members.rows[0]?.count ?? '0') !== participantIds.length) throw new ApiError('THREAD_PARTICIPANT_NOT_MEMBER', 400);

        const thread = await client.query<{ id: string; created_at: string }>(
          `insert into collaboration_thread (workspace_id, kind, subject, created_by)
           values ($1::uuid, $2, $3, $4::uuid)
           returning id::text, created_at`,
          [workspaceId, kind, subject, context.userId],
        );
        const threadId = thread.rows[0]!.id;
        await client.query(
          `insert into collaboration_thread_member (workspace_id, thread_id, user_id, member_role)
           values ($1::uuid, $2::uuid, $3::uuid, 'owner')`,
          [workspaceId, threadId, context.userId],
        );
        await client.query(
          `insert into collaboration_thread_member (workspace_id, thread_id, user_id)
           select $1::uuid, $2::uuid, member_id
             from unnest($3::uuid[]) as members(member_id)`,
          [workspaceId, threadId, participantIds],
        );
        await audit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'collaboration.thread.created',
          resourceType: 'collaboration_thread',
          resourceId: threadId,
          reason: 'COLLABORATION_THREAD_CREATED',
          changedFields: ['kind', 'subject', 'participants'],
          correlationId: correlationId(request),
          afterData: { kind, participantCount: participantIds.length + 1 },
        });
        return { id: threadId, kind, subject, status: 'open', createdAt: thread.rows[0]!.created_at };
      });
      return Response.json({ thread: created }, { status: 201 });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
