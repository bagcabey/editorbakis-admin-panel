import { ApiError } from '../../../../api-utils.js';
import { withTrustedTransaction } from '../../../../db.js';
import type { AdminSecurityScope } from '../../../../security/admin-rbac.js';
import type { PoolClient } from 'pg';

export type AdminSecurityOverview = {
  scope: {
    kind: AdminSecurityScope;
    workspaceId: string | null;
  };
  actor: {
    userId: string;
    isWorkspaceAdmin: boolean;
    isPlatformSuperAdmin: boolean;
    hasPlatformSecurityRead: boolean;
  };
  users: Array<{
    id: string;
    displayName: string;
    email: string;
    status: string;
    createdAt: string;
    platformRoles: string[];
    memberships: Array<{
      workspaceId: string;
      workspaceName: string;
      role: string;
      status: string;
    }>;
  }>;
  roles: Array<{
    code: string;
    label: string;
    description: string;
    permissions: string[];
  }>;
  permissions: Array<{
    code: string;
    label: string;
    description: string;
  }>;
  audit: Array<{
    id: string;
    workspaceId: string;
    workspaceName: string;
    actorId: string | null;
    actorDisplayName: string | null;
    action: string;
    resourceType: string;
    resourceId: string | null;
    dataClass: string;
    allowed: boolean;
    reason: string | null;
    changedFields: string[];
    correlationId: string;
    expectedVersion: number | null;
    currentVersion: number | null;
    occurredAt: string;
  }>;
};

async function assertAccess(
  client: PoolClient,
  workspaceId: string,
  actorId: string,
  scope: AdminSecurityScope,
): Promise<{
  isWorkspaceAdmin: boolean;
  isPlatformSuperAdmin: boolean;
  hasPlatformSecurityRead: boolean;
}> {
  const result = await client.query<{
    isWorkspaceAdmin: boolean;
    isPlatformSuperAdmin: boolean;
    hasPlatformSecurityRead: boolean;
  }>(
    `select
       exists (
         select 1
           from workspace_membership wm
           join app_user au on au.id = wm.user_id
          where wm.workspace_id = $2::uuid
            and wm.user_id = $1::uuid
            and wm.role = 'admin'::workspace_role
            and wm.membership_status = 'active'
            and au.status = 'active'
       ) as "isWorkspaceAdmin",
       eb_security.is_platform_super_admin($1::uuid) as "isPlatformSuperAdmin",
       eb_security.has_platform_permission($1::uuid, 'admin.security.read') as "hasPlatformSecurityRead"`,
    [actorId, workspaceId],
  );
  const access = result.rows[0];
  if (!access?.isPlatformSuperAdmin && !access?.isWorkspaceAdmin && !access?.hasPlatformSecurityRead) {
    throw new ApiError('INSUFFICIENT_ROLE', 403);
  }
  if (scope === 'platform' && !access.isPlatformSuperAdmin) throw new ApiError('INSUFFICIENT_ROLE', 403);
  return access;
}

export async function loadAdminSecurityOverview(input: {
  workspaceId: string;
  actorId: string;
  scope: AdminSecurityScope;
  limit: number;
  correlationId: string;
}): Promise<AdminSecurityOverview> {
  return withTrustedTransaction(async (client) => {
    const access = await assertAccess(client, input.workspaceId, input.actorId, input.scope);
    const workspaceFilter = input.scope === 'workspace' ? input.workspaceId : null;

    const [usersResult, rolesResult, permissionsResult, auditResult] = await Promise.all([
      client.query(
        `select
           au.id::text as id,
           au.display_name as "displayName",
           au.email,
           au.status::text as status,
           au.created_at as "createdAt",
           coalesce((
             select array_agg(pur.role_code order by pur.role_code)
               from platform_user_role pur
              where pur.user_id = au.id
           ), '{}') as "platformRoles",
           coalesce((
             select jsonb_agg(jsonb_build_object(
               'workspaceId', scoped_wm.workspace_id::text,
               'workspaceName', scoped_w.name,
               'role', scoped_wm.role::text,
               'status', scoped_wm.membership_status
             ) order by scoped_wm.workspace_id::text)
               from workspace_membership scoped_wm
               join workspace scoped_w on scoped_w.id = scoped_wm.workspace_id
              where scoped_wm.user_id = au.id
                and ($1::uuid is null or scoped_wm.workspace_id = $1::uuid)
           ), '[]'::jsonb) as memberships
         from app_user au
        where ($1::uuid is null or exists (
          select 1 from workspace_membership scoped_wm
           where scoped_wm.workspace_id = $1::uuid
             and scoped_wm.user_id = au.id
             and scoped_wm.membership_status <> 'deactivated'
        ))
        group by au.id, au.display_name, au.email, au.status, au.created_at
        order by au.display_name, au.id
        limit $2`,
        [workspaceFilter, input.limit],
      ),
      client.query(
        `select
           pr.code,
           pr.label,
           pr.description,
           coalesce(array_agg(prp.permission_code order by prp.permission_code) filter (where prp.permission_code is not null), '{}') as permissions
         from platform_role pr
         left join platform_role_permission prp on prp.role_code = pr.code
        group by pr.code, pr.label, pr.description
        order by pr.code`,
      ),
      client.query(
        `select code, label, description
           from platform_permission
          order by code`,
      ),
      client.query(
        `select
           id::text as id,
           workspace_id::text as "workspaceId",
           workspace_name as "workspaceName",
           actor_id::text as "actorId",
           actor_display_name as "actorDisplayName",
           action,
           resource_type as "resourceType",
           resource_id::text as "resourceId",
           data_class as "dataClass",
           allowed,
           reason,
           changed_fields as "changedFields",
           correlation_id as "correlationId",
           expected_version as "expectedVersion",
           current_version as "currentVersion",
           occurred_at as "occurredAt"
          from eb_security.admin_audit_summary
         where ($1::uuid is null or workspace_id = $1::uuid)
         order by occurred_at desc
         limit $2`,
        [workspaceFilter, input.limit],
      ),
    ]);

    await client.query(
      `select eb_audit.append_event(
        $1::uuid, $2::uuid, 'admin.security.read', 'admin_security', null,
        true, 'ADMIN_SECURITY_READ', ARRAY['scope']::text[], $3,
        null, null, null, $4::jsonb
      )`,
      [
        input.workspaceId,
        input.actorId,
        input.correlationId,
        JSON.stringify({ scope: input.scope, workspaceId: workspaceFilter }),
      ],
    );

    return {
      scope: { kind: input.scope, workspaceId: workspaceFilter },
      actor: {
        userId: input.actorId,
        isWorkspaceAdmin: access.isWorkspaceAdmin,
        isPlatformSuperAdmin: access.isPlatformSuperAdmin,
        hasPlatformSecurityRead: access.hasPlatformSecurityRead,
      },
      users: usersResult.rows,
      roles: rolesResult.rows,
      permissions: permissionsResult.rows,
      audit: auditResult.rows,
    } as AdminSecurityOverview;
  });
}
