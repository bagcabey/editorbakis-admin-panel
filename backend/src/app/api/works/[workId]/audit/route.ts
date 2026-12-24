import { ApiError, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query } from '../../../../../db.js';
import { requireUuid } from '../../../workshops/_shared.js';

export const dynamic = 'force-dynamic';

function noStoreHeaders(): HeadersInit {
  return { 'cache-control': 'no-store', vary: 'cookie' };
}

type Context = { params: Promise<{ workId: string }> };
type AuditRow = {
  id: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  allowed: boolean;
  reason: string | null;
  changed_fields: string[];
  occurred_at: string;
  actor_display_name: string | null;
  projection: 'owner_detail' | 'team_summary';
};

function limitFrom(request: Request): number {
  const raw = Number.parseInt(new URL(request.url).searchParams.get('limit') ?? '50', 10);
  return Number.isFinite(raw) ? Math.min(Math.max(raw, 1), 100) : 50;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const access = await query<{ can_manage: boolean; is_admin: boolean }>(
      `select "canManage" as can_manage,
              eb_security.has_workspace_role($2::uuid, $3::uuid, array['admin'::workspace_role, 'lead_editor'::workspace_role]) as is_admin
         from eb_security.workspace_work_summary
        where id = $1`,
      [workId, workspaceId, auth.userId],
    );
    if (!access.rows[0]) throw new ApiError('WORK_NOT_FOUND', 404);
    const rows = await query<AuditRow>(
      `select id, action, resource_type, resource_id, allowed, reason,
              changed_fields, occurred_at, actor_display_name, projection
         from eb_security.work_audit_summary($1::uuid, $2::integer)`,
      [workId, limitFrom(request)],
    );
    return Response.json(
      {
        audit: rows.rows.map((row) => ({
          id: row.id,
          action: row.action,
          resourceType: row.resource_type,
          resourceId: row.resource_id,
          allowed: row.allowed,
          reason: row.reason,
          changedFields: row.changed_fields ?? [],
          occurredAt: row.occurred_at,
          actorDisplayName: row.actor_display_name,
        })),
        projection: access.rows[0].can_manage || access.rows[0].is_admin ? 'owner_detail' : 'team_summary',
      },
      { headers: noStoreHeaders() },
    );
  });
}
