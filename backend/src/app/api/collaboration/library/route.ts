import { ApiError, correlationId, errorResponse, parseJson, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import {
  assertAllowedFields,
  audit,
  isManager,
  limitOf,
  managerOnly,
  notifyMembers,
  requireArticleStatus,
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
      const statusValue = url.searchParams.get('status');
      if (statusValue && !manager && statusValue !== 'published') throw new ApiError('LIBRARY_STATUS_NOT_ALLOWED', 403);
      if (statusValue) requireArticleStatus(statusValue);
      const result = await query<Record<string, unknown>>(
        `select id::text as id, category, title, body, status,
                created_by::text as "createdBy", published_by::text as "publishedBy",
                published_at as "publishedAt", version,
                created_at as "createdAt", updated_at as "updatedAt"
           from help_article
          where workspace_id = $1::uuid
            and ($2::boolean or status = 'published')
            and ($3::text is null or status = $3)
          order by updated_at desc
          limit $4`,
        [workspaceId, manager, statusValue, limitOf(url.searchParams.get('limit'))],
      );
      return Response.json({ articles: result.rows }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      managerOnly(context, workspaceId);
      const body = await parseJson(request);
      assertAllowedFields(body, ['category', 'title', 'body', 'status']);
      const category = requireCategory(body.category);
      const title = requiredText(body.title, 'LIBRARY_TITLE_INVALID', 240);
      const articleBody = requiredBody(body.body, 'LIBRARY_BODY_INVALID', 12000);
      const status = body.status === undefined ? 'draft' : requireArticleStatus(body.status);
      const article = await withTransaction(async (client) => {
        const result = await client.query<Record<string, unknown>>(
          `insert into help_article
             (workspace_id, category, title, body, status, created_by, published_by, published_at)
           values ($1::uuid, $2, $3, $4, $5, $6::uuid,
                   case when $5 = 'published' then $6::uuid end,
                   case when $5 = 'published' then now() end)
           returning id::text as id, category, title, body, status, version,
                     published_at as "publishedAt", created_at as "createdAt",
                     updated_at as "updatedAt"`,
          [workspaceId, category, title, articleBody, status, context.userId],
        );
        const created = result.rows[0]!;
        await audit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'collaboration.library.article.created',
          resourceType: 'help_article',
          resourceId: created.id as string,
          reason: 'LIBRARY_ARTICLE_CREATED',
          changedFields: ['category', 'title', 'body', 'status'],
          correlationId: correlationId(request),
        });
        if (status === 'published') {
          await notifyMembers(client, {
            workspaceId,
            excludedUserId: context.userId,
            kind: 'help.article.published',
            resourceType: 'help_article',
            resourceId: created.id as string,
            payload: { articleId: created.id, title },
          });
        }
        return created;
      });
      return Response.json({ article }, { status: 201 });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
