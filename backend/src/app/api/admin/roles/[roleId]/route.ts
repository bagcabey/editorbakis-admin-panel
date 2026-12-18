import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields, requireUuid, requireVersion } from '../../../workshops/_shared.js';
import { appendAudit } from '../../../team/_shared.js';
import {
  noStoreHeaders,
  roleDescription,
  roleErrorResponse,
  roleLabel,
  roleSelectSql,
  roleStatuses,
  safeRole,
} from '../_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ roleId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin', 'lead_editor']);
      const roleId = requireUuid((await params).roleId, 'CUSTOM_ROLE_ID_INVALID');
      const result = await query<Record<string, unknown>>(`${roleSelectSql()} where r.workspace_id = $1::uuid and r.id = $2::uuid group by r.id`, [workspaceId, roleId]);
      const row = result.rows[0];
      if (!row) throw new ApiError('CUSTOM_ROLE_NOT_FOUND', 404);
      return Response.json({ role: safeRole(row) }, { headers: noStoreHeaders() });
    } catch (error) {
      return roleErrorResponse(error);
    }
  });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ roleId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const roleId = requireUuid((await params).roleId, 'CUSTOM_ROLE_ID_INVALID');
      const body = await parseJson(request);
      assertAllowedFields(body, ['version', 'label', 'description', 'status']);
      const expectedVersion = Number(requireVersion(body.version));
      if (Object.keys(body).length === 1) throw new ApiError('CUSTOM_ROLE_PATCH_EMPTY', 400);
      const role = await withTransaction(async (client) => {
        const currentResult = await client.query<Record<string, unknown>>(
          `select r.id::text as id, r.code, r.label, r.description, r.active, r.version
             from public.workspace_custom_role r
            where r.workspace_id = $1::uuid and r.id = $2::uuid
            for update`,
          [workspaceId, roleId],
        );
        const current = currentResult.rows[0];
        if (!current) throw new ApiError('CUSTOM_ROLE_NOT_FOUND', 404);
        const currentVersion = Number(current.version);
        if (currentVersion !== expectedVersion) throw new ApiError('VERSION_CONFLICT', 409, { expectedVersion, currentVersion });
        const status = body.status === undefined ? (Boolean(current.active) ? 'active' : 'archived') : String(body.status).trim();
        if (!roleStatuses.has(status)) throw new ApiError('CUSTOM_ROLE_STATUS_INVALID', 400);
        const label = body.label === undefined ? String(current.label) : roleLabel(body.label);
        const description = body.description === undefined ? (current.description === null ? null : String(current.description)) : roleDescription(body.description);
        const result = await client.query<Record<string, unknown>>(
          `update public.workspace_custom_role
              set label = $1,
                  description = $2,
                  active = $3,
                  version = version + 1,
                  updated_by = $4::uuid,
                  updated_at = now(),
                  archived_by = case when $3 then null else $4::uuid end,
                  archived_at = case when $3 then null else now() end
            where id = $5::uuid and workspace_id = $6::uuid and version = $7
            returning id::text as id, workspace_id::text as "workspaceId", code, label,
                      description, active, version, created_by::text as "createdBy",
                      updated_by::text as "updatedBy", created_at as "createdAt",
                      updated_at as "updatedAt", archived_by::text as "archivedBy",
                      archived_at as "archivedAt"`,
          [label, description, status === 'active', context.userId, roleId, workspaceId, expectedVersion],
        );
        const row = result.rows[0];
        if (!row) throw new ApiError('VERSION_CONFLICT', 409, { expectedVersion, currentVersion: currentVersion + 1 });
        const permissions = await client.query<{ permission_code: string }>(`select permission_code from public.workspace_custom_role_permission where workspace_id = $1::uuid and role_id = $2::uuid order by permission_code`, [workspaceId, roleId]);
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: status === 'active' ? 'custom_role.updated' : 'custom_role.archived',
          resourceType: 'workspace_custom_role',
          resourceId: roleId,
          reason: 'CUSTOM_ROLE_ADMIN',
          changedFields: Object.keys(body).filter((field) => field !== 'version'),
          correlationId: correlationId(request),
          expectedVersion,
          currentVersion: Number(row.version),
          beforeData: { label: current.label, description: current.description, active: current.active },
          afterData: { label, description, active: status === 'active' },
        });
        return safeRole({ ...row, permissions: permissions.rows.map((permission) => permission.permission_code) });
      });
      return Response.json({ role }, { headers: noStoreHeaders() });
    } catch (error) {
      return roleErrorResponse(error);
    }
  });
}
