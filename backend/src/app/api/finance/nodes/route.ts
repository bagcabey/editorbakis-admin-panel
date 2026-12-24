import { randomUUID } from 'node:crypto';
import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { appendFinanceAudit, loadNode, nodeSelectSql } from '../../../../finance-service.js';
import { financeNode } from '../../../../finance-projections.js';
import { allowedFields, jsonResponse, optionalText, requiredText, requiredUuid, safeSlug, requiredNonNegativeAmount } from '../../../../finance-validation.js';

export const dynamic = 'force-dynamic';

function share(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 10000) throw new ApiError('FINANCE_SHARE_INVALID', 400);
  return value;
}

async function generatedCode(client: { query: Function }, workspaceId: string, parentId: string, name: string): Promise<string> {
  const parent = await client.query(`select code from finance_node where id = $1::uuid and workspace_id = $2::uuid`, [parentId, workspaceId]);
  if (!parent.rows[0]) throw new ApiError('FINANCE_PARENT_NOT_FOUND', 400);
  const base = `${String(parent.rows[0].code)}.${safeSlug(name).replaceAll('-', '_')}`.slice(0, 120);
  const existing = await client.query(`select code from finance_node where workspace_id = $1::uuid and code like $2`, [workspaceId, `${base}%`]);
  const used = new Set(existing.rows.map((row: { code: string }) => row.code));
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base}_${index}`)) index += 1;
  return `${base}_${index}`.slice(0, 127);
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'lead_editor']);
    const result = await query(nodeSelectSql(), [workspaceId]);
    return jsonResponse({ nodes: result.rows.map((row) => financeNode(row as Record<string, unknown>)) });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const body = await parseJson(request);
    allowedFields(body, ['parentId', 'name', 'note', 'shareBp', 'monthlyPlanKurus']);
    const parentId = requiredUuid(body.parentId, 'FINANCE_PARENT_INVALID');
    const name = requiredText(body.name, 'FINANCE_NAME_INVALID', 240);
    const note = optionalText(body.note, 'FINANCE_NOTE_INVALID', 4000);
    const shareBp = share(body.shareBp);
    const monthlyPlanKurus = body.monthlyPlanKurus === undefined || body.monthlyPlanKurus === null
      ? null : requiredNonNegativeAmount(body.monthlyPlanKurus, 'FINANCE_MONTHLY_PLAN_INVALID');
    const id = randomUUID();
    try {
      const row = await withTransaction(async (client) => {
        const parent = await client.query(`select kind from finance_node where id = $1::uuid and workspace_id = $2::uuid`, [parentId, workspaceId]);
        if (!parent.rows[0]) throw new ApiError('FINANCE_PARENT_NOT_FOUND', 400);
        const code = await generatedCode(client, workspaceId, parentId, name);
        const inserted = await client.query(
          `insert into finance_node
            (id, workspace_id, parent_id, kind, code, name, note, share_bp, monthly_plan_kurus, created_by)
           values ($1::uuid, $2::uuid, $3::uuid, $4::finance_node_kind, $5, $6, $7, $8, $9, $10::uuid)
           returning id::text, parent_id::text, kind::text, code, name, note, share_bp, monthly_plan_kurus, sort_order, active, version,
                     not exists (select 1 from finance_node child where child.parent_id = finance_node.id) as is_leaf,
                     0::bigint as in_kurus, 0::bigint as out_kurus, 0::bigint as balance_kurus`,
          [id, workspaceId, parentId, parent.rows[0].kind, code, name, note, shareBp, monthlyPlanKurus, auth.userId],
        );
        await appendFinanceAudit(client, workspaceId, auth.userId, 'finance.node.created', 'finance_node', id, correlationId(request), ['parentId', 'name', 'note', 'shareBp', 'monthlyPlanKurus'], null, 1, { parentId, name, code });
        return financeNode(inserted.rows[0] as Record<string, unknown>);
      });
      return jsonResponse({ node: row }, 201);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw error;
    }
  });
}

