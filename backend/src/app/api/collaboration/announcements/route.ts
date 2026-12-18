import { correlationId, parseJson, requirePermission, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields, audit, isManager, notifyMembers, optionalTimestamp, requireArticleStatus, requiredBody, requiredText } from '../_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    const manager = isManager(context, workspaceId);
    const result = await query(`
      select a.id::text as id, a.title, a.body, a.status,
             a.created_by::text as "createdBy", a.published_at as "publishedAt",
             a.expires_at as "expiresAt", a.version, a.created_at as "createdAt",
             a.updated_at as "updatedAt",
             (mine.announcement_id is not null) as "isRead",
             case when $2::boolean then coalesce(readers.reader_count, 0) else null end as "readerCount",
             case when $2::boolean then coalesce(readers.reader_list, '[]'::jsonb) else '[]'::jsonb end as readers
        from collaboration_announcement a
        left join collaboration_announcement_read mine
          on mine.workspace_id = a.workspace_id
         and mine.announcement_id = a.id
         and mine.user_id = $3::uuid
        left join (
          select r.announcement_id,
                 count(*)::integer as reader_count,
                 jsonb_agg(
                   jsonb_build_object(
                     'displayName', coalesce(s."displayName", 'Ekip üyesi'),
                     'readAt', r.read_at
                   ) order by r.read_at desc
                 ) as reader_list
            from collaboration_announcement_read r
            left join eb_security.workspace_team_summary s
              on s.workspace_id = r.workspace_id and s."editorId" = r.user_id
           where r.workspace_id = $1::uuid
           group by r.announcement_id
        ) readers on readers.announcement_id = a.id
       where a.workspace_id = $1::uuid
       order by coalesce(a.published_at, a.created_at) desc
       limit 100`, [workspaceId, manager, context.userId]);
    return Response.json({ announcements: result.rows }, { headers: { 'cache-control': 'private, no-store', vary: 'Cookie' } });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    await requirePermission(context, workspaceId, 'announcement.create');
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
