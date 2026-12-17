import { ApiError, correlationId, errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields } from '../../workshops/_shared.js';
import { appendAudit, isTeamPersistenceError, requireUuid, requiredText, safeLimit } from '../_shared.js';

export const dynamic = 'force-dynamic';

const resourceTypes = new Set(['work', 'project', 'project_service', 'project_operation', 'editor_task', 'cohort']);
const dataClasses = new Set(['internal', 'manuscript', 'student_sensitive', 'private_note', 'finance']);
const genericActions = new Set(['read', 'update', 'comment', 'manage', 'export']);
const workshopActions = new Set(['read_workshop', 'read_feedback', 'read_student_sensitive', 'write_workshop', 'reschedule']);

function persistenceResponse(error: unknown): Response {
  if (isTeamPersistenceError(error)) return Response.json({ error: 'TEAM_OPERATIONS_UNAVAILABLE' }, { status: 503 });
  return errorResponse(error);
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const url = new URL(request.url);
      const limit = safeLimit(url.searchParams.get('limit'));
      const result = await query<Record<string, unknown>>(
        `select ag.id::text as id, ag.subject_user_id::text as "subjectUserId",
                subject.display_name as "subjectName", ag.resource_type as "resourceType",
                ag.resource_id::text as "resourceId", ag.data_class::text as "dataClass",
                ag.actions, ag.reason, ag.granted_by::text as "grantedBy",
                grantor.display_name as "grantedByName", ag.expires_at as "expiresAt",
                ag.revoked_at as "revokedAt", ag.created_at as "createdAt"
           from access_grant ag
           join app_user subject on subject.id = ag.subject_user_id
           join app_user grantor on grantor.id = ag.granted_by
          where ag.workspace_id = $1::uuid
          order by ag.created_at desc
          limit $2`,
        [workspaceId, limit],
      );
      return Response.json({ grants: result.rows }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const body = await parseJson(request);
      assertAllowedFields(body, ['subjectUserId', 'resourceType', 'resourceId', 'dataClass', 'actions', 'reason', 'expiresAt']);
      const subjectUserId = requireUuid(body.subjectUserId, 'GRANT_SUBJECT_INVALID');
      const resourceType = requiredText(body.resourceType, 'GRANT_RESOURCE_TYPE_INVALID', 60);
      const resourceId = requireUuid(body.resourceId, 'GRANT_RESOURCE_ID_INVALID');
      const dataClass = requiredText(body.dataClass, 'GRANT_DATA_CLASS_INVALID', 40);
      const reason = requiredText(body.reason, 'GRANT_REASON_INVALID', 500);
      if (!resourceTypes.has(resourceType)) return Response.json({ error: 'GRANT_RESOURCE_TYPE_INVALID' }, { status: 400 });
      if (!dataClasses.has(dataClass)) return Response.json({ error: 'GRANT_DATA_CLASS_INVALID' }, { status: 400 });
      if (!Array.isArray(body.actions) || body.actions.length < 1 || body.actions.length > 5 || body.actions.some((action) => typeof action !== 'string')) {
        return Response.json({ error: 'GRANT_ACTIONS_INVALID' }, { status: 400 });
      }
      const actions = [...new Set(body.actions as string[])];
      const actionSet = resourceType === 'cohort' ? workshopActions : genericActions;
      if (actions.some((action) => !actionSet.has(action))) return Response.json({ error: 'GRANT_ACTIONS_INVALID' }, { status: 400 });
      if (actions.some((action) => action === 'read_student_sensitive' || action === 'read_feedback') && dataClass !== 'student_sensitive') {
        return Response.json({ error: 'GRANT_STUDENT_DATA_CLASS_REQUIRED' }, { status: 403 });
      }
      if (dataClass === 'finance' && !actions.every((action) => action === 'read')) return Response.json({ error: 'GRANT_FINANCE_ACTION_INVALID' }, { status: 400 });
      if (dataClass === 'student_sensitive' && actions.some((action) => action === 'export' || action === 'read')) return Response.json({ error: 'GRANT_STUDENT_ACTION_INVALID' }, { status: 403 });
      const expiresAt = typeof body.expiresAt === 'string' ? new Date(body.expiresAt) : null;
      if (!expiresAt || !Number.isFinite(expiresAt.getTime())) return Response.json({ error: 'GRANT_EXPIRY_INVALID' }, { status: 400 });
      const maxExpiry = Date.now() + 90 * 24 * 60 * 60 * 1000;
      if (expiresAt.getTime() <= Date.now() || expiresAt.getTime() > maxExpiry) return Response.json({ error: 'GRANT_EXPIRY_INVALID' }, { status: 400 });

      const grant = await withTransaction(async (client) => {
        const subject = await client.query<{ id: string }>(
          `select wm.user_id::text as id from workspace_membership wm
           where wm.workspace_id = $1::uuid and wm.user_id = $2::uuid and wm.membership_status = 'active'`,
          [workspaceId, subjectUserId],
        );
        if (!subject.rows[0]) throw new ApiError('GRANT_SUBJECT_NOT_MEMBER', 404);
        const resource = await client.query<{ allowed: boolean }>(
          `select case
             when $2::text = 'work' then exists (select 1 from work where id = $1::uuid and workspace_id = $3::uuid)
             when $2::text = 'project' then exists (select 1 from project where id = $1::uuid and workspace_id = $3::uuid)
             when $2::text = 'project_service' then exists (
               select 1 from project_service ps join project p on p.id = ps.project_id
                where ps.id = $1::uuid and p.workspace_id = $3::uuid
             )
             when $2::text = 'project_operation' then exists (
               select 1 from project_operation po
               join project_service ps on ps.id = po.project_service_id
               join project p on p.id = ps.project_id
                where po.id = $1::uuid and p.workspace_id = $3::uuid
             )
             when $2::text = 'editor_task' then exists (
               select 1 from editor_task et
               join project_operation po on po.id = et.project_operation_id
               join project_service ps on ps.id = po.project_service_id
               join project p on p.id = ps.project_id
                where et.id = $1::uuid and p.workspace_id = $3::uuid
             )
             when $2::text = 'cohort' then exists (select 1 from cohort where id = $1::uuid and workspace_id = $3::uuid)
             else false
           end as allowed`,
          [resourceId, resourceType, workspaceId],
        );
        if (!resource.rows[0]?.allowed) throw new ApiError('GRANT_RESOURCE_NOT_FOUND', 404);
        const inserted = await client.query<Record<string, unknown>>(
          `insert into access_grant (workspace_id, subject_user_id, resource_type, resource_id, data_class, actions, reason, granted_by, expires_at)
           values ($1::uuid, $2::uuid, $3, $4::uuid, $5::data_class, $6::text[], $7, $8::uuid, $9::timestamptz)
           returning id::text as id, subject_user_id::text as "subjectUserId", resource_type as "resourceType",
                     resource_id::text as "resourceId", data_class::text as "dataClass", actions, reason,
                     expires_at as "expiresAt", revoked_at as "revokedAt", created_at as "createdAt"`,
          [workspaceId, subjectUserId, resourceType, resourceId, dataClass, actions, reason, context.userId, expiresAt.toISOString()],
        );
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'team.grant.created',
          resourceType: 'access_grant',
          resourceId: inserted.rows[0]!.id as string,
          reason: 'GRANT_CREATED',
          changedFields: ['subject_user_id', 'resource_type', 'resource_id', 'data_class', 'actions', 'expires_at'],
          correlationId: correlationId(request),
          afterData: { subjectUserId, resourceType, resourceId, dataClass, actions, expiresAt: expiresAt.toISOString() },
        });
        return inserted.rows[0]!;
      });
      return Response.json({ grant }, { status: 201 });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}
