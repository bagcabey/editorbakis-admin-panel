import { correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields } from '../../workshops/_shared.js';
import { appendAudit } from '../../team/_shared.js';
import {
  noStoreHeaders,
  roleCode,
  roleDescription,
  roleErrorResponse,
  roleLabel,
  roleSelectSql,
  safePermission,
  safeRole,
} from './_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin', 'lead_editor']);
      const [rolesResult, permissionsResult] = await Promise.all([
        query<Record<string, unknown>>(`${roleSelectSql()} where r.workspace_id = $1::uuid group by r.id order by r.active desc, r.label, r.code`, [workspaceId]),
        query<Record<string, unknown>>(`select code, label, description from public.workspace_permission where active and enabled_for_custom_roles order by code`),
      ]);
      return Response.json({ roles: rolesResult.rows.map(safeRole), permissions: permissionsResult.rows.map(safePermission) }, { headers: noStoreHeaders() });
    } catch (error) {
      return roleErrorResponse(error);
    }
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const body = await parseJson(request);
      assertAllowedFields(body, ['code', 'label', 'description']);
      const code = roleCode(body.code);
      const label = roleLabel(body.label);
      const description = roleDescription(body.description);
      const role = await withTransaction(async (client) => {
        const result = await client.query<Record<string, unknown>>(
          `insert into public.workspace_custom_role
             (workspace_id, code, label, description, created_by, updated_by)
           values ($1::uuid, $2, $3, $4, $5::uuid, $5::uuid)
           returning id::text as id, workspace_id::text as "workspaceId", code, label,
                     description, active, version, created_by::text as "createdBy",
                     updated_by::text as "updatedBy", created_at as "createdAt",
                     updated_at as "updatedAt", archived_by::text as "archivedBy",
                     archived_at as "archivedAt", '{}'::text[] as permissions`,
          [workspaceId, code, label, description, context.userId],
        );
        const row = result.rows[0]!;
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'custom_role.created',
          resourceType: 'workspace_custom_role',
          resourceId: String(row.id),
          reason: 'CUSTOM_ROLE_ADMIN',
          changedFields: ['code', 'label', 'description'],
          correlationId: correlationId(request),
          expectedVersion: null,
          currentVersion: 1,
          afterData: { code, label, description },
        });
        return safeRole(row);
      });
      return Response.json({ role }, { status: 201, headers: noStoreHeaders() });
    } catch (error) {
      return roleErrorResponse(error);
    }
  });
}
