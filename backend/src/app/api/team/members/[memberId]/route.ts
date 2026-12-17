import { correlationId, errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields } from '../../../workshops/_shared.js';
import type { WorkspaceRole } from '../../../../../types.js';
import { appendAudit, isTeamPersistenceError, requireUuid } from '../../_shared.js';

export const dynamic = 'force-dynamic';

const roles: WorkspaceRole[] = ['editor', 'lead_editor', 'admin'];
const statuses = ['active', 'suspended', 'deactivated'] as const;

function persistenceResponse(error: unknown): Response {
  if (isTeamPersistenceError(error)) return Response.json({ error: 'TEAM_OPERATIONS_UNAVAILABLE' }, { status: 503 });
  return errorResponse(error);
}

export async function GET(request: Request, routeContext: { params: Promise<{ memberId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const memberId = requireUuid((await routeContext.params).memberId, 'MEMBER_ID_INVALID');
      const result = await query<Record<string, unknown>>(
        `select wm.user_id::text as id, au.display_name as "displayName", au.email,
                wm.role::text as role, wm.membership_status as status,
                au.last_login_at as "lastLoginAt"
           from workspace_membership wm
           join app_user au on au.id = wm.user_id
          where wm.workspace_id = $1::uuid and wm.user_id = $2::uuid`,
        [workspaceId, memberId],
      );
      if (!result.rows[0]) return Response.json({ error: 'MEMBER_NOT_FOUND' }, { status: 404 });
      return Response.json({ member: result.rows[0] }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}

export async function PATCH(request: Request, routeContext: { params: Promise<{ memberId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const memberId = requireUuid((await routeContext.params).memberId, 'MEMBER_ID_INVALID');
      if (memberId === context.userId) return Response.json({ error: 'SELF_MEMBER_CHANGE_NOT_ALLOWED' }, { status: 409 });
      const body = await parseJson(request);
      assertAllowedFields(body, ['role', 'status']);
      const nextRole = body.role === undefined ? null : roles.includes(body.role as WorkspaceRole) ? body.role as WorkspaceRole : null;
      const nextStatus = body.status === undefined ? null : statuses.includes(body.status as (typeof statuses)[number]) ? body.status as (typeof statuses)[number] : null;
      if (body.role !== undefined && !nextRole) return Response.json({ error: 'MEMBER_ROLE_INVALID' }, { status: 400 });
      if (body.status !== undefined && !nextStatus) return Response.json({ error: 'MEMBER_STATUS_INVALID' }, { status: 400 });
      if (!nextRole && !nextStatus) return Response.json({ error: 'MEMBER_PATCH_EMPTY' }, { status: 400 });
      if (context.memberships.find((membership) => membership.workspaceId === workspaceId)?.role !== 'admin' && nextRole === 'admin') {
        return Response.json({ error: 'ADMIN_ROLE_REQUIRES_ADMIN' }, { status: 403 });
      }

      const member = await withTransaction(async (client) => {
        const current = await client.query<{ role: WorkspaceRole; status: string; displayName: string }>(
          `select wm.role::text as role, wm.membership_status as status, au.display_name as "displayName"
             from workspace_membership wm join app_user au on au.id = wm.user_id
            where wm.workspace_id = $1::uuid and wm.user_id = $2::uuid
            for update of wm, au`,
          [workspaceId, memberId],
        );
        const before = current.rows[0];
        if (!before) throw new Error('MEMBER_NOT_FOUND');
        if (before.role === 'admin' && nextRole && nextRole !== 'admin') {
          const admins = await client.query<{ count: string }>(
            `select count(*)::text as count from workspace_membership wm
              join app_user au on au.id = wm.user_id
             where wm.workspace_id = $1::uuid and wm.role = 'admin'::workspace_role and wm.membership_status = 'active'`,
            [workspaceId],
          );
          if (Number(admins.rows[0]?.count ?? 0) <= 1) throw new Error('LAST_ADMIN_REQUIRED');
        }
        const role = nextRole ?? before.role;
        const status = nextStatus ?? before.status;
        if (nextRole) {
          await client.query(
            `update workspace_membership set role = $3::workspace_role
              where workspace_id = $1::uuid and user_id = $2::uuid`,
            [workspaceId, memberId, role],
          );
        }
        if (nextStatus) {
          await client.query(
            `update workspace_membership set membership_status = $3
              where workspace_id = $1::uuid and user_id = $2::uuid`,
            [workspaceId, memberId, status],
          );
        }
        if ((nextStatus && status !== 'active' && nextStatus !== before.status) || (nextRole && nextRole !== before.role)) {
          await client.query(
            `update auth_session set revoked_at = coalesce(revoked_at, now())
              where user_id = $1::uuid and revoked_at is null
                and ($2::boolean or not exists (
                  select 1 from workspace_membership
                   where user_id = $1::uuid and membership_status = 'active'
                ))`,
            [memberId, Boolean(nextRole && nextRole !== before.role)],
          );
        }
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'team.member.updated',
          resourceType: 'workspace_membership',
          resourceId: memberId,
          reason: 'MEMBER_UPDATED',
          changedFields: [ ...(nextRole ? ['role'] : []), ...(nextStatus ? ['membership_status'] : []), ...(((nextStatus && status !== 'active' && nextStatus !== before.status) || (nextRole && nextRole !== before.role)) ? ['sessions_revoked'] : []) ],
          correlationId: correlationId(request),
          beforeData: { role: before.role, status: before.status },
          afterData: { role, status },
        });
        return { id: memberId, displayName: before.displayName, role, status };
      });
      return Response.json({ member });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}

export async function DELETE(request: Request, routeContext: { params: Promise<{ memberId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const memberId = requireUuid((await routeContext.params).memberId, 'MEMBER_ID_INVALID');
      if (memberId === context.userId) return Response.json({ error: 'SELF_MEMBER_REMOVE_NOT_ALLOWED' }, { status: 409 });
      const removed = await withTransaction(async (client) => {
        const current = await client.query<{ role: WorkspaceRole; displayName: string }>(
          `select wm.role::text as role, au.display_name as "displayName"
             from workspace_membership wm join app_user au on au.id = wm.user_id
            where wm.workspace_id = $1::uuid and wm.user_id = $2::uuid
            for update of wm, au`,
          [workspaceId, memberId],
        );
        const before = current.rows[0];
        if (!before) return null;
        if (before.role === 'admin') {
          const admins = await client.query<{ count: string }>(
            `select count(*)::text as count from workspace_membership
              where workspace_id = $1::uuid and role = 'admin'::workspace_role and membership_status = 'active'`,
            [workspaceId],
          );
          if (Number(admins.rows[0]?.count ?? 0) <= 1) throw new Error('LAST_ADMIN_REQUIRED');
        }
        await client.query(`delete from workspace_membership where workspace_id = $1::uuid and user_id = $2::uuid`, [workspaceId, memberId]);
        await client.query(
          `update auth_session set revoked_at = coalesce(revoked_at, now())
            where user_id = $1::uuid and revoked_at is null
              and not exists (
                select 1 from workspace_membership
                   where user_id = $1::uuid and membership_status = 'active'
              )`,
          [memberId],
        );
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'team.member.removed',
          resourceType: 'workspace_membership',
          resourceId: memberId,
          reason: 'MEMBER_REMOVED',
          changedFields: ['workspace_membership', 'sessions_revoked'],
          correlationId: correlationId(request),
          beforeData: { role: before.role },
        });
        return { id: memberId, displayName: before.displayName };
      });
      if (!removed) return Response.json({ error: 'MEMBER_NOT_FOUND' }, { status: 404 });
      return Response.json({ removed: true, member: removed });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}
