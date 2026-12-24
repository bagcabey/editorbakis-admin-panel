import { randomUUID } from 'node:crypto';
import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { appendFinanceAudit, dealSelectSql, loadDeal } from '../../../../finance-service.js';
import { allowedFields, jsonResponse, optionalText, optionalUuid, requiredAmount, requiredDate, requiredText, requiredUuid, pgFinanceError } from '../../../../finance-validation.js';
import { istanbulToday } from '../../../../istanbul-date.js';

export const dynamic = 'force-dynamic';

type InstallmentInput = { dueOn: string; amountKurus: number };

function installments(value: unknown): InstallmentInput[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 120) throw new ApiError('FINANCE_INSTALLMENTS_INVALID', 400);
  return value.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new ApiError('FINANCE_INSTALLMENTS_INVALID', 400);
    const record = item as Record<string, unknown>;
    allowedFields(record, ['dueOn', 'amountKurus']);
    return {
      dueOn: requiredDate(record.dueOn, 'FINANCE_INSTALLMENT_DUE_INVALID'),
      amountKurus: requiredAmount(record.amountKurus, 'FINANCE_INSTALLMENT_AMOUNT_INVALID'),
    };
  });
}

function assertSum(items: InstallmentInput[], total: number): void {
  const sum = items.reduce((current, item) => current + item.amountKurus, 0);
  if (!Number.isSafeInteger(sum) || sum !== total) throw new ApiError('INSTALLMENTS_TOTAL_MISMATCH', 400);
}

async function assertRelatedWorkspace(client: { query: Function }, workspaceId: string, workId: string | null, workshopId: string | null): Promise<void> {
  if (workId) {
    const result = await client.query(`select 1 from work where id = $1::uuid and workspace_id = $2::uuid`, [workId, workspaceId]);
    if (!result.rows[0]) throw new ApiError('FINANCE_WORK_NOT_IN_WORKSPACE', 400);
  }
  if (workshopId) {
    const result = await client.query(`select 1 from cohort where id = $1::uuid and workspace_id = $2::uuid`, [workshopId, workspaceId]);
    if (!result.rows[0]) throw new ApiError('FINANCE_WORKSHOP_NOT_IN_WORKSPACE', 400);
  }
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'lead_editor']);
    const result = await query(`${dealSelectSql()} order by d.agreed_on desc, d.created_at desc, d.id`, [workspaceId]);
    const today = istanbulToday();
    const deals = [];
    for (const row of result.rows) {
      const deal = await withTransaction(async (client) => loadDeal(client, workspaceId, String(row.id), today));
      if (deal) deals.push(deal);
    }
    return jsonResponse({ canEdit: auth.memberships.some((membership) => membership.workspaceId === workspaceId && membership.role === 'admin'), deals });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const body = await parseJson(request);
    allowedFields(body, ['workId', 'workshopId', 'clientName', 'serviceCode', 'description', 'totalKurus', 'agreedOn', 'installments']);
    const workId = optionalUuid(body.workId, 'FINANCE_WORK_ID_INVALID');
    const workshopId = optionalUuid(body.workshopId, 'FINANCE_WORKSHOP_ID_INVALID');
    const clientName = requiredText(body.clientName, 'FINANCE_CLIENT_NAME_INVALID', 240);
    const serviceCode = body.serviceCode === null || body.serviceCode === undefined || body.serviceCode === '' ? null : requiredText(body.serviceCode, 'FINANCE_SERVICE_CODE_INVALID', 160).toLowerCase();
    const description = optionalText(body.description, 'FINANCE_DESCRIPTION_INVALID', 4000);
    const totalKurus = requiredAmount(body.totalKurus, 'FINANCE_TOTAL_INVALID');
    const agreedOn = requiredDate(body.agreedOn, 'FINANCE_AGREED_ON_INVALID');
    const list = installments(body.installments);
    assertSum(list, totalKurus);
    const id = randomUUID();
    try {
      const deal = await withTransaction(async (client) => {
        await assertRelatedWorkspace(client, workspaceId, workId, workshopId);
        await client.query(
          `insert into finance_deal
            (id, workspace_id, work_id, workshop_id, client_name, service_code, description, total_kurus, agreed_on, created_by)
           values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9::date, $10::uuid)`,
          [id, workspaceId, workId, workshopId, clientName, serviceCode, description, totalKurus, agreedOn, auth.userId],
        );
        for (const [sortOrder, installment] of list.entries()) {
          await client.query(
            `insert into finance_installment (id, workspace_id, deal_id, due_on, amount_kurus, sort_order)
             values ($1::uuid, $2::uuid, $3::uuid, $4::date, $5, $6)`,
            [randomUUID(), workspaceId, id, installment.dueOn, installment.amountKurus, sortOrder],
          );
        }
        const result = await loadDeal(client, workspaceId, id, istanbulToday());
        if (!result) throw new ApiError('FINANCE_DEAL_NOT_FOUND', 500);
        await appendFinanceAudit(client, workspaceId, auth.userId, 'finance.deal.created', 'finance_deal', id, correlationId(request), ['workId', 'workshopId', 'clientName', 'serviceCode', 'description', 'totalKurus', 'agreedOn', 'installments'], null, 1, { totalKurus, installmentCount: list.length });
        return result;
      });
      return jsonResponse({ deal }, 201);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      pgFinanceError(error);
    }
  });
}

