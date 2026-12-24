import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';
import { appendFinanceAudit, loadNode } from '../../../../../finance-service.js';
import { allowedFields, jsonResponse, optionalText, requiredNonNegativeAmount, requiredText, requiredUuid, requiredVersion, pgFinanceError } from '../../../../../finance-validation.js';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ nodeId: string }> };

function share(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 10000) throw new ApiError('FINANCE_SHARE_INVALID', 400);
  return value;
}

export async function PATCH(request: Request, routeContext: RouteContext) {
  const { nodeId } = await routeContext.params;
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const id = requiredUuid(nodeId, 'FINANCE_NODE_ID_INVALID');
    const body = await parseJson(request);
    allowedFields(body, ['version', 'name', 'note', 'shareBp', 'monthlyPlanKurus', 'active']);
    const version = requiredVersion(request, body);
    const assignments: string[] = [];
    const values: unknown[] = [];
    const changed: string[] = [];
    if (body.name !== undefined) { assignments.push(`name = $${values.length + 1}`); values.push(requiredText(body.name, 'FINANCE_NAME_INVALID', 240)); changed.push('name'); }
    if (body.note !== undefined) { assignments.push(`note = $${values.length + 1}`); values.push(optionalText(body.note, 'FINANCE_NOTE_INVALID', 4000)); changed.push('note'); }
    if (body.shareBp !== undefined) { assignments.push(`share_bp = $${values.length + 1}`); values.push(share(body.shareBp)); changed.push('shareBp'); }
    if (body.monthlyPlanKurus !== undefined) {
      assignments.push(`monthly_plan_kurus = $${values.length + 1}`);
      values.push(body.monthlyPlanKurus === null ? null : requiredNonNegativeAmount(body.monthlyPlanKurus, 'FINANCE_MONTHLY_PLAN_INVALID'));
      changed.push('monthlyPlanKurus');
    }
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') throw new ApiError('FINANCE_ACTIVE_INVALID', 400);
      assignments.push(`active = $${values.length + 1}`); values.push(body.active); changed.push('active');
    }
    if (!assignments.length) throw new ApiError('FINANCE_FIELDS_INVALID', 400);
    try {
      const result = await withTransaction(async (client) => {
        const updated = await client.query(
          `update finance_node
              set ${assignments.join(', ')}, version = version + 1, updated_at = now()
            where id = $${values.length + 1}::uuid and workspace_id = $${values.length + 2}::uuid and version = $${values.length + 3}
            returning version`,
          [...values, id, workspaceId, version],
        );
        if (updated.rowCount !== 1) {
          const current = await client.query(`select version from finance_node where id = $1::uuid and workspace_id = $2::uuid`, [id, workspaceId]);
          if (!current.rows[0]) throw new ApiError('FINANCE_NODE_NOT_FOUND', 404);
          throw new ApiError('VERSION_CONFLICT', 409, { currentVersion: Number(current.rows[0].version) });
        }
        const node = await loadNode(client, workspaceId, id);
        if (!node) throw new ApiError('FINANCE_NODE_NOT_FOUND', 404);
        await appendFinanceAudit(client, workspaceId, auth.userId, 'finance.node.updated', 'finance_node', id, correlationId(request), changed, version, node.version, { changed });
        return node;
      });
      return jsonResponse({ node: result });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      pgFinanceError(error);
    }
  });
}

