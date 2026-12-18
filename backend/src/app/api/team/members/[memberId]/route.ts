import { correlationId, errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields } from '../../../workshops/_shared.js';
import type { WorkspaceRole } from '../../../../../types.js';
import { appendAudit, isTeamPersistenceError, requireUuid } from '../../_shared.js';
import { isManagedWorkspaceRole, mayAssignWorkspaceRole } from '../../../../../security/workspace-role-authority.js';
import { parseCustomRoleReference, resolveActiveCustomRole } from '../../../../../security/custom-role-assignment.js';

export const dynamic = 'force-dynamic';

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
                wm.role::text as role, wm.membership_status as status, wm.version,
                wm.custom_role_id::text as "customRoleId", cr.code as "customRoleCode", cr.label as "customRoleLabel",
                au.last_login_at as "lastLoginAt"
           from workspace_membership wm
           join app_user au on au.id = wm.user_id
           left join workspace_custom_role cr
             on cr.id = wm.custom_role_id and cr.workspace_id = wm.workspace_id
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
      assertAllowedFields(body, ['role', 'status', 'version', 'customRoleId', 'customRoleCode']);
      const customRoleReference = parseCustomRoleReference(body);
      const expectedVersion = body.version === undefined ? null : Number(body.version);
      if (expectedVersion !== null && (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1)) {
        return Response.json({ error: 'MEMBER_VERSION_INVALID' }, { status: 400 });
      }
      const nextRole = body.role === undefined ? null : isManagedWorkspaceRole(body.role) ? body.role : null;
      const nextStatus = body.status === undefined ? null : statuses.includes(body.status as (typeof statuses)[number]) ? body.status as (typeof statuses)[number] : null;
      if (body.role !== undefined && !nextRole) return Response.json({ error: 'MEMBER_ROLE_INVALID' }, { status: 400 });
      if (body.status !== undefined && !nextStatus) return Response.json({ error: 'MEMBER_STATUS_INVALID' }, { status: 400 });
      if (!nextRole && !nextStatus && !customRoleReference.provided) return Response.json({ error: 'MEMBER_PATCH_EMPTY' }, { status: 400 });
      const actorRole = context.memberships.find((membership) => membership.workspaceId === workspaceId)?.role;
      if (nextRole && (!actorRole || !mayAssignWorkspaceRole(actorRole, nextRole))) {
        return Response.json({ error: 'ADMIN_ROLE_REQUIRES_ADMIN' }, { status: 403 });
      }

      const member = await withTransaction(async (client) => {
        const current = await client.query<{
          role: WorkspaceRole;
          status: string;
          version: number;
          displayName: string;
          customRoleId: string | null;
          customRoleCode: string | null;
        }>(
          `select wm.role::text as role, wm.membership_status as status, wm.version, au.display_name as "displayName",
                  wm.custom_role_id::text as "customRoleId", cr.code as "customRoleCode"
             from workspace_membership wm join app_user au on au.id = wm.user_id
             left join workspace_custom_role cr
               on cr.id = wm.custom_role_id and cr.workspace_id = wm.workspace_id
            where wm.workspace_id = $1::uuid and wm.user_id = $2::uuid
            for update of wm, au`,
          [workspaceId, memberId],
        );
        const before = current.rows[0];
        // A caller presenting an optimistic version has already identified a
        // prior member record. If a concurrent deactivation makes that row
        // invisible to the RLS read policy, report the same stale-write
        // conflict as an updated version instead of leaking a misleading 404.
        if (!before) throw new Error(expectedVersion !== null ? 'MEMBER_VERSION_CONFLICT' : 'MEMBER_NOT_FOUND');
        if (expectedVersion !== null && before.version !== expectedVersion) {
          throw new Error('MEMBER_VERSION_CONFLICT');
        }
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
        const resolvedCustomRole = customRoleReference.provided
          ? await resolveActiveCustomRole(client, workspaceId, customRoleReference)
          : null;
        const customRoleId = customRoleReference.provided ? resolvedCustomRole?.id ?? null : before.customRoleId;
        const customRoleCode = customRoleReference.provided ? resolvedCustomRole?.code ?? null : before.customRoleCode;
        const roleChanged = nextRole !== null && role !== before.role;
        const statusChanged = nextStatus !== null && status !== before.status;
        const customRoleChanged = customRoleReference.provided && customRoleId !== before.customRoleId;
        const changed = roleChanged || statusChanged || customRoleChanged;
        if (changed) {
          const updated = await client.query<{ version: number }>(
            `update workspace_membership
                set role = $3::workspace_role,
                    membership_status = $4,
                    custom_role_id = $5::uuid,
                    version = version + 1
              where workspace_id = $1::uuid and user_id = $2::uuid
              returning version`,
            [workspaceId, memberId, role, status, customRoleId],
          );
          if (!updated.rows[0]) throw new Error('MEMBER_VERSION_CONFLICT');
        }
        if ((nextStatus && status !== 'active' && status !== before.status) || roleChanged) {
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
          changedFields: [ ...(roleChanged ? ['role'] : []), ...(statusChanged ? ['membership_status'] : []), ...(customRoleChanged ? ['custom_role_id'] : []), ...(((nextStatus && status !== 'active' && status !== before.status) || roleChanged) ? ['sessions_revoked'] : []) ],
          correlationId: correlationId(request),
          expectedVersion: expectedVersion ?? before.version,
          currentVersion: changed ? before.version + 1 : before.version,
          beforeData: { role: before.role, status: before.status, customRoleId: before.customRoleId },
          afterData: { role, status, customRoleId },
        });
        return { id: memberId, displayName: before.displayName, role, status, customRoleId, customRoleCode, version: changed ? before.version + 1 : before.version };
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
