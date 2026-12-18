import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { withTransaction } from '../../../../../../db.js';
import { assertAllowedFields, requireUuid, requireVersion } from '../../../../workshops/_shared.js';
import { appendAudit } from '../../../../team/_shared.js';
import { noStoreHeaders, parsePermissionCodes, roleErrorResponse } from '../../_shared.js';

export const dynamic = 'force-dynamic';

export async function PUT(request: Request, { params }: { params: Promise<{ roleId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const roleId = requireUuid((await params).roleId, 'CUSTOM_ROLE_ID_INVALID');
      const body = await parseJson(request);
      assertAllowedFields(body, ['version', 'permissions']);
      const expectedVersion = Number(requireVersion(body.version));
      const permissionCodes = parsePermissionCodes(body.permissions);
      const role = await withTransaction(async (client) => {
        const currentResult = await client.query<{ code: string; label: string; version: number; active: boolean }>(
          `select code, label, version, active
             from public.workspace_custom_role
            where workspace_id = $1::uuid and id = $2::uuid
            for update`,
          [workspaceId, roleId],
        );
        const current = currentResult.rows[0];
        if (!current) throw new ApiError('CUSTOM_ROLE_NOT_FOUND', 404);
        if (current.version !== expectedVersion) throw new ApiError('VERSION_CONFLICT', 409, { expectedVersion, currentVersion: current.version });
        if (!current.active) throw new ApiError('CUSTOM_ROLE_ARCHIVED', 409);

        const allowed = await client.query<{ code: string }>(
          `select code from public.workspace_permission
            where code = any($1::text[])
              and active and enabled_for_custom_roles
            order by code`,
          [permissionCodes],
        );
        const allowedCodes = allowed.rows.map((row) => row.code).sort();
        if (allowedCodes.length !== permissionCodes.length || allowedCodes.some((code, index) => code !== permissionCodes[index])) {
          throw new ApiError('PERMISSION_NOT_ALLOWED', 400);
        }

        const before = await client.query<{ permission_code: string }>(
          `select permission_code from public.workspace_custom_role_permission where workspace_id = $1::uuid and role_id = $2::uuid order by permission_code`,
          [workspaceId, roleId],
        );
        await client.query(`delete from public.workspace_custom_role_permission where workspace_id = $1::uuid and role_id = $2::uuid`, [workspaceId, roleId]);
        for (const permissionCode of permissionCodes) {
          await client.query(
            `insert into public.workspace_custom_role_permission (workspace_id, role_id, permission_code, assigned_by)
             values ($1::uuid, $2::uuid, $3, $4::uuid)`,
            [workspaceId, roleId, permissionCode, context.userId],
          );
        }
        const updated = await client.query<{ version: number }>(
          `update public.workspace_custom_role
              set version = version + 1, updated_by = $1::uuid, updated_at = now()
            where workspace_id = $2::uuid and id = $3::uuid and version = $4
            returning version`,
          [context.userId, workspaceId, roleId, expectedVersion],
        );
        const updatedVersion = updated.rows[0]?.version;
        if (!updatedVersion) throw new ApiError('VERSION_CONFLICT', 409, { expectedVersion, currentVersion: expectedVersion + 1 });
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'custom_role.permissions_replaced',
          resourceType: 'workspace_custom_role',
          resourceId: roleId,
          reason: 'CUSTOM_ROLE_ADMIN',
          changedFields: ['permissions'],
          correlationId: correlationId(request),
          expectedVersion,
          currentVersion: updatedVersion,
          beforeData: { permissions: before.rows.map((row) => row.permission_code) },
          afterData: { permissions: permissionCodes },
        });
        return { id: roleId, code: current.code, label: current.label, version: updatedVersion, permissions: permissionCodes };
      });
      return Response.json({ role }, { headers: noStoreHeaders() });
    } catch (error) {
      return roleErrorResponse(error);
    }
  });
}
