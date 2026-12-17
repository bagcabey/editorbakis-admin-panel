import { correlationId, parseJson, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields, audit, managerOnly, notifyMembers, requireArticleStatus, requireCategory, requiredBody, requiredText } from '../_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (_context, workspaceId) => {
    const limit = Math.min(Number(new URL(request.url).searchParams.get('limit') ?? 50), 100);
    const [articles, requests] = await Promise.all([
      query(`select id::text as id, category, title, body, status, created_by::text as "createdBy", published_at as "publishedAt", version, updated_at as "updatedAt" from help_article where workspace_id = $1::uuid order by updated_at desc limit $2`, [workspaceId, limit]),
      query(`select id::text as id, category, title, body, status, requester_id::text as "requesterId", assigned_to::text as "assignedTo", answer, version, created_at as "createdAt", updated_at as "updatedAt" from help_request where workspace_id = $1::uuid order by updated_at desc limit $2`, [workspaceId, limit]),
    ]);
    return Response.json({ articles: articles.rows, requests: requests.rows }, { headers: { 'cache-control': 'private, no-store', vary: 'Cookie' } });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    const body = await parseJson(request);
    const kind = body.kind === 'article' ? 'article' : 'request';
    if (kind === 'request') {
      assertAllowedFields(body, ['kind', 'category', 'title', 'body']);
      const category = requireCategory(body.category);
      const title = requiredText(body.title, 'HELP_TITLE_INVALID', 240);
      const text = requiredBody(body.body, 'HELP_BODY_INVALID', 8000);
      const result = await withTransaction(async (client) => {
        const inserted = await client.query(`insert into help_request (workspace_id, requester_id, category, title, body) values ($1::uuid, $2::uuid, $3, $4, $5) returning id::text as id, category, title, body, status, requester_id::text as "requesterId", version, created_at as "createdAt", updated_at as "updatedAt"`, [workspaceId, context.userId, category, title, text]);
        await audit(client, { workspaceId, actorId: context.userId, action: 'help.request.created', resourceType: 'help_request', resourceId: inserted.rows[0].id, reason: 'HELP_REQUEST_CREATED', changedFields: ['category', 'title', 'body'], correlationId: correlationId(request) });
        await notifyMembers(client, { workspaceId, excludedUserId: context.userId, managersOnly: true, kind: 'help.request', resourceType: 'help_request', resourceId: inserted.rows[0].id, payload: { title, category } });
        return inserted.rows[0];
      });
      return Response.json({ request: result }, { status: 201 });
    }
    managerOnly(context, workspaceId);
    assertAllowedFields(body, ['kind', 'category', 'title', 'body', 'status']);
    const category = requireCategory(body.category);
    const title = requiredText(body.title, 'HELP_TITLE_INVALID', 240);
    const text = requiredBody(body.body, 'HELP_BODY_INVALID', 12000);
    const status = body.status === undefined ? 'draft' : requireArticleStatus(body.status);
    const result = await withTransaction(async (client) => {
      const inserted = await client.query(`insert into help_article (workspace_id, category, title, body, status, created_by, published_by, published_at) values ($1::uuid, $2, $3, $4, $5, $6::uuid, case when $5 = 'published' then $6::uuid else null end, case when $5 = 'published' then now() else null end) returning id::text as id, category, title, body, status, created_by::text as "createdBy", published_at as "publishedAt", version, updated_at as "updatedAt"`, [workspaceId, category, title, text, status, context.userId]);
      await audit(client, { workspaceId, actorId: context.userId, action: 'help.article.created', resourceType: 'help_article', resourceId: inserted.rows[0].id, reason: 'HELP_ARTICLE_CREATED', changedFields: ['category', 'title', 'body', 'status'], correlationId: correlationId(request) });
      return inserted.rows[0];
    });
    return Response.json({ article: result }, { status: 201 });
  });
}
