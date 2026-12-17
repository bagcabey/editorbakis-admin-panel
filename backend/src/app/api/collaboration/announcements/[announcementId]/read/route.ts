import { ApiError, correlationId, errorResponse, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { withTransaction } from '../../../../../../db.js';
import { audit, requireUuid } from '../../../_shared.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, routeContext: { params: Promise<{ announcementId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const announcementId = requireUuid((await routeContext.params).announcementId, 'ANNOUNCEMENT_ID_INVALID');
      const receipt = await withTransaction(async (client) => {
        const visible = await client.query(
          `select id::text as id
             from collaboration_announcement
            where id = $1::uuid
              and workspace_id = $2::uuid
              and status = 'published'
              and (expires_at is null or expires_at > now())`,
          [announcementId, workspaceId],
        );
        if (!visible.rows[0]) throw new ApiError('ANNOUNCEMENT_NOT_FOUND', 404);
        const result = await client.query(
          `insert into collaboration_announcement_read (workspace_id, announcement_id, user_id, read_at)
           values ($1::uuid, $2::uuid, $3::uuid, now())
           on conflict (workspace_id, announcement_id, user_id)
           do update set read_at = excluded.read_at
           returning announcement_id::text as "announcementId", read_at as "readAt"`,
          [workspaceId, announcementId, context.userId],
        );
        const row = result.rows[0]!;
        await audit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'announcement.read',
          resourceType: 'collaboration_announcement',
          resourceId: announcementId,
          reason: 'ANNOUNCEMENT_ACKNOWLEDGED',
          changedFields: ['read_at'],
          correlationId: correlationId(request),
        });
        return row;
      });
      return Response.json({ receipt });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
