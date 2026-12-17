import { correlationId, parseJson, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields, audit, managerOnly, notifyMembers, optionalTimestamp, requireArticleStatus, requiredBody, requiredText } from '../_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (_context, workspaceId) => {
    const result = await query(`select id::text as id, title, body, status, created_by::text as "createdBy", published_at as "publishedAt", expires_at as "expiresAt", version, created_at as "createdAt", updated_at as "updatedAt" from collaboration_announcement where workspace_id = $1::uuid order by coalesce(published_at, created_at) desc limit 100`, [workspaceId]);
    return Response.json({ announcements: result.rows }, { headers: { 'cache-control': 'private, no-store', vary: 'Cookie' } });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    managerOnly(context, workspaceId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['title', 'body', 'status', 'expiresAt']);
    const title = requiredText(body.title, 'ANNOUNCEMENT_TITLE_INVALID', 240);
    const text = requiredBody(body.body, 'ANNOUNCEMENT_BODY_INVALID', 12000);
    const status = body.status === undefined ? 'draft' : requireArticleStatus(body.status);
    const expiresAt = optionalTimestamp(body.expiresAt, 'ANNOUNCEMENT_EXPIRY_INVALID');
    const result = await withTransaction(async (client) => {
      const inserted = await client.query(`insert into collaboration_announcement (workspace_id, title, body, status, created_by, published_at, expires_at) values ($1::uuid, $2, $3, $4, $5::uuid, case when $4 = 'published' then now() else null end, $6::timestamptz) returning id::text as id, title, body, status, created_by::text as "createdBy", published_at as "publishedAt", expires_at as "expiresAt", version, created_at as "createdAt", updated_at as "updatedAt"`, [workspaceId, title, text, status, context.userId, expiresAt]);
      await audit(client, { workspaceId, actorId: context.userId, action: 'announcement.created', resourceType: 'collaboration_announcement', resourceId: inserted.rows[0].id, reason: 'ANNOUNCEMENT_CREATED', changedFields: ['title', 'body', 'status', 'expiresAt'], correlationId: correlationId(request) });
      if (status === 'published') await notifyMembers(client, { workspaceId, excludedUserId: context.userId, kind: 'announcement.published', resourceType: 'collaboration_announcement', resourceId: inserted.rows[0].id, payload: { title } });
      return inserted.rows[0];
    });
    return Response.json({ announcement: result }, { status: 201 });
  });
}
