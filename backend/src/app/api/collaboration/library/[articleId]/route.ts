import { ApiError, correlationId, errorResponse, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import {
  assertAllowedFields,
  audit,
  isManager,
  managerOnly,
  notifyMembers,
  requireArticleStatus,
  requireCategory,
  requireUuid,
  requireVersion,
  requiredBody,
  requiredText,
} from '../../_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, routeContext: { params: Promise<{ articleId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const articleId = requireUuid((await routeContext.params).articleId, 'LIBRARY_ARTICLE_ID_INVALID');
      const result = await query<Record<string, unknown>>(
        `select id::text as id, category, title, body, status,
                created_by::text as "createdBy", published_by::text as "publishedBy",
                published_at as "publishedAt", version,
                created_at as "createdAt", updated_at as "updatedAt"
           from help_article
          where workspace_id = $1::uuid and id = $2::uuid
            and ($3::boolean or status = 'published')`,
        [workspaceId, articleId, isManager(context, workspaceId)],
      );
      if (!result.rows[0]) return Response.json({ error: 'LIBRARY_ARTICLE_NOT_FOUND' }, { status: 404 });
      return Response.json({ article: result.rows[0] }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function PATCH(request: Request, routeContext: { params: Promise<{ articleId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      managerOnly(context, workspaceId);
      const articleId = requireUuid((await routeContext.params).articleId, 'LIBRARY_ARTICLE_ID_INVALID');
      const body = await parseJson(request);
      assertAllowedFields(body, ['category', 'title', 'body', 'status', 'version']);
      const hasCategory = Object.hasOwn(body, 'category');
      const hasTitle = Object.hasOwn(body, 'title');
      const hasBody = Object.hasOwn(body, 'body');
      const hasStatus = Object.hasOwn(body, 'status');
      if (!hasCategory && !hasTitle && !hasBody && !hasStatus) throw new ApiError('LIBRARY_PATCH_EMPTY', 400);
      const category = hasCategory ? requireCategory(body.category) : null;
      const title = hasTitle ? requiredText(body.title, 'LIBRARY_TITLE_INVALID', 240) : null;
      const articleBody = hasBody ? requiredBody(body.body, 'LIBRARY_BODY_INVALID', 12000) : null;
      const status = hasStatus ? requireArticleStatus(body.status) : null;
      const version = requireVersion(body.version);

      const updated = await withTransaction(async (client) => {
        const currentResult = await client.query<{ status: string; version: number }>(
          `select status, version from help_article where workspace_id = $1::uuid and id = $2::uuid`,
          [workspaceId, articleId],
        );
        const current = currentResult.rows[0];
        if (!current) return { kind: 'missing' as const };
        if (current.version !== version) throw new ApiError('LIBRARY_VERSION_CONFLICT', 409);
        const result = await client.query<Record<string, unknown>>(
          `update help_article
              set category = case when $3::boolean then $4 else category end,
                  title = case when $5::boolean then $6 else title end,
                  body = case when $7::boolean then $8 else body end,
                  status = case when $9::boolean then $10 else status end,
                  published_by = case when $9::boolean and $10 = 'published' then $11::uuid else published_by end,
                  published_at = case when $9::boolean and $10 = 'published' then coalesce(published_at, now()) else published_at end,
                  version = version + 1, updated_at = now()
            where workspace_id = $1::uuid and id = $2::uuid and version = $12
            returning id::text as id, category, title, body, status, version,
                      published_at as "publishedAt", updated_at as "updatedAt"`,
          [workspaceId, articleId, hasCategory, category, hasTitle, title, hasBody, articleBody, hasStatus, status, context.userId, version],
        );
        const article = result.rows[0]!;
        await audit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'collaboration.library.article.updated',
          resourceType: 'help_article',
          resourceId: articleId,
          reason: 'LIBRARY_ARTICLE_UPDATED',
          changedFields: [
            ...(hasCategory ? ['category'] : []),
            ...(hasTitle ? ['title'] : []),
            ...(hasBody ? ['body'] : []),
            ...(hasStatus ? ['status'] : []),
            'version',
          ],
          correlationId: correlationId(request),
        });
        if (current.status !== 'published' && status === 'published') {
          await notifyMembers(client, {
            workspaceId,
            excludedUserId: context.userId,
            kind: 'help.article.published',
            resourceType: 'help_article',
            resourceId: articleId,
            payload: { articleId, title: article.title },
          });
        }
        return { kind: 'updated' as const, article };
      });
      if (updated.kind === 'missing') return Response.json({ error: 'LIBRARY_ARTICLE_NOT_FOUND' }, { status: 404 });
      return Response.json({ article: updated.article });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
