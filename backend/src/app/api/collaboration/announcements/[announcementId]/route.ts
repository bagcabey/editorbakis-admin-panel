import { ApiError, correlationId, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';
import { assertAllowedFields, audit, managerOnly, notifyMembers, optionalTimestamp, requireArticleStatus, requireUuid, requireVersion, requiredBody, requiredText } from '../../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ announcementId: string }> };

export async function PATCH(request: Request, routeContext: Context) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    managerOnly(context, workspaceId);
    const announcementId = requireUuid((await routeContext.params).announcementId, 'ANNOUNCEMENT_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['title', 'body', 'status', 'expiresAt', 'version']);
    const title = requiredText(body.title, 'ANNOUNCEMENT_TITLE_INVALID', 240);
    const text = requiredBody(body.body, 'ANNOUNCEMENT_BODY_INVALID', 12000);
    const status = requireArticleStatus(body.status);
    const expiresAt = optionalTimestamp(body.expiresAt, 'ANNOUNCEMENT_EXPIRY_INVALID');
    const version = requireVersion(body.version);
    const result = await withTransaction(async (client) => {
      const updated = await client.query(`update collaboration_announcement set title = $1, body = $2, status = $3, published_at = case when $3 = 'published' then coalesce(published_at, now()) else null end, expires_at = $4::timestamptz, version = version + 1, updated_at = now() where id = $5::uuid and workspace_id = $6::uuid and version = $7 returning id::text as id, title, body, status, published_at as "publishedAt", expires_at as "expiresAt", version, updated_at as "updatedAt"`, [title, text, status, expiresAt, announcementId, workspaceId, version]);
      if (!updated.rows[0]) throw new ApiError('VERSION_CONFLICT', 409);
      const row = updated.rows[0];
      await audit(client, { workspaceId, actorId: context.userId, action: 'announcement.updated', resourceType: 'collaboration_announcement', resourceId: announcementId, reason: 'ANNOUNCEMENT_UPDATED', changedFields: ['title', 'body', 'status', 'expiresAt'], correlationId: correlationId(request) });
      if (status === 'published') await notifyMembers(client, { workspaceId, excludedUserId: context.userId, kind: 'announcement.published', resourceType: 'collaboration_announcement', resourceId: announcementId, payload: { title } });
      return row;
    });
    return Response.json({ announcement: result });
  });
}
