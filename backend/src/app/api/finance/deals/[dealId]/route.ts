import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';
import { appendFinanceAudit, loadDeal } from '../../../../../finance-service.js';
import { allowedFields, jsonResponse, optionalText, requiredAmount, requiredDate, requiredText, requiredUuid, requiredVersion, pgFinanceError } from '../../../../../finance-validation.js';
import { istanbulToday } from '../../../../../istanbul-date.js';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ dealId: string }> };
type PatchInstallment = { id?: string; dueOn: string; amountKurus: number };

function status(value: unknown): 'active' | 'closed' | 'cancelled' {
  if (value !== 'active' && value !== 'closed' && value !== 'cancelled') throw new ApiError('FINANCE_DEAL_STATUS_INVALID', 400);
  return value;
}

function patchInstallments(value: unknown): PatchInstallment[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 120) throw new ApiError('FINANCE_INSTALLMENTS_INVALID', 400);
  return value.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new ApiError('FINANCE_INSTALLMENTS_INVALID', 400);
    const record = item as Record<string, unknown>;
    allowedFields(record, ['id', 'dueOn', 'amountKurus']);
    const id = record.id === undefined || record.id === null || record.id === '' ? null : requiredUuid(record.id, 'FINANCE_INSTALLMENT_ID_INVALID');
    const parsed = { dueOn: requiredDate(record.dueOn, 'FINANCE_INSTALLMENT_DUE_INVALID'), amountKurus: requiredAmount(record.amountKurus, 'FINANCE_INSTALLMENT_AMOUNT_INVALID') };
    return id === null ? parsed : { ...parsed, id };
  });
}

export async function GET(request: Request, routeContext: RouteContext) {
  const { dealId } = await routeContext.params;
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'lead_editor']);
    const id = requiredUuid(dealId, 'FINANCE_DEAL_ID_INVALID');
    const deal = await withTransaction(async (client) => loadDeal(client, workspaceId, id, istanbulToday()));
    if (!deal) throw new ApiError('FINANCE_DEAL_NOT_FOUND', 404);
    return jsonResponse({ canEdit: auth.memberships.some((membership) => membership.workspaceId === workspaceId && membership.role === 'admin'), deal });
  });
}

export async function PATCH(request: Request, routeContext: RouteContext) {
  const { dealId } = await routeContext.params;
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const id = requiredUuid(dealId, 'FINANCE_DEAL_ID_INVALID');
    const body = await parseJson(request);
    allowedFields(body, ['version', 'clientName', 'serviceCode', 'description', 'totalKurus', 'agreedOn', 'status', 'installments']);
    const version = requiredVersion(request, body);
    try {
      const deal = await withTransaction(async (client) => {
        const locked = await client.query(`select * from finance_deal where id = $1::uuid and workspace_id = $2::uuid for update`, [id, workspaceId]);
        const current = locked.rows[0] as Record<string, unknown> | undefined;
        if (!current) throw new ApiError('FINANCE_DEAL_NOT_FOUND', 404);
        if (Number(current.version) !== version) throw new ApiError('VERSION_CONFLICT', 409, { currentVersion: Number(current.version) });
        const currentInstallments = await client.query(
          `select i.id::text as id, i.due_on::text as due_on, i.amount_kurus,
                  coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::numeric as paid,
                  exists (select 1 from finance_movement fm where fm.installment_id = i.id) as has_movement
             from finance_installment i
             left join finance_movement m on m.installment_id = i.id
            where i.workspace_id = $1::uuid and i.deal_id = $2::uuid
            group by i.id, i.due_on, i.amount_kurus, i.sort_order
            order by i.sort_order, i.id`,
          [workspaceId, id],
        );
        const assignments: string[] = [];
        const values: unknown[] = [];
        const changed: string[] = [];
        if (body.clientName !== undefined) { assignments.push(`client_name = $${values.length + 1}`); values.push(requiredText(body.clientName, 'FINANCE_CLIENT_NAME_INVALID', 240)); changed.push('clientName'); }
        if (body.serviceCode !== undefined) { assignments.push(`service_code = $${values.length + 1}`); values.push(body.serviceCode === null || body.serviceCode === '' ? null : requiredText(body.serviceCode, 'FINANCE_SERVICE_CODE_INVALID', 160).toLowerCase()); changed.push('serviceCode'); }
        if (body.description !== undefined) { assignments.push(`description = $${values.length + 1}`); values.push(optionalText(body.description, 'FINANCE_DESCRIPTION_INVALID', 4000)); changed.push('description'); }
        if (body.agreedOn !== undefined) { assignments.push(`agreed_on = $${values.length + 1}::date`); values.push(requiredDate(body.agreedOn, 'FINANCE_AGREED_ON_INVALID')); changed.push('agreedOn'); }
        if (body.status !== undefined) { assignments.push(`status = $${values.length + 1}`); values.push(status(body.status)); changed.push('status'); }

        let nextTotal = Number(current.total_kurus);
        let nextInstallments: PatchInstallment[] | null = null;
        if (body.installments !== undefined) {
          nextInstallments = patchInstallments(body.installments);
          const byId = new Map(currentInstallments.rows.map((row) => [String(row.id), row as Record<string, unknown>]));
          const used = new Set<string>();
          for (const [index, item] of nextInstallments.entries()) {
            // Kimliksiz satır her zaman yeni taksittir; sıraya göre eşlemek başka bir taksidin üstüne yazardı.
            const existing = item.id ? byId.get(item.id) : undefined;
            if (item.id && (!existing || used.has(item.id))) throw new ApiError('FINANCE_INSTALLMENT_ID_INVALID', 400);
            if (existing) {
              const existingId = String(existing.id);
              used.add(existingId);
              const paid = Number(existing.paid);
              if (paid > 0 && (item.amountKurus !== Number(existing.amount_kurus) || item.dueOn !== String(existing.due_on).slice(0, 10))) {
                throw new ApiError('PAID_INSTALLMENT_IMMUTABLE', 409);
              }
              if (item.amountKurus < paid) throw new ApiError('PAID_INSTALLMENT_IMMUTABLE', 409);
              await client.query(
                `update finance_installment set due_on = $1::date, amount_kurus = $2, sort_order = $3, version = version + 1, updated_at = now()
                  where id = $4::uuid and workspace_id = $5::uuid`,
                [item.dueOn, item.amountKurus, index, existingId, workspaceId],
              );
            } else {
              await client.query(
                `insert into finance_installment (id, workspace_id, deal_id, due_on, amount_kurus, sort_order)
                 values (gen_random_uuid(), $1::uuid, $2::uuid, $3::date, $4, $5)`,
                [workspaceId, id, item.dueOn, item.amountKurus, index],
              );
            }
          }
          for (const row of currentInstallments.rows) {
            const existingId = String(row.id);
            if (used.has(existingId)) continue;
            if (Number(row.paid) > 0 || Boolean(row.has_movement)) throw new ApiError('PAID_INSTALLMENT_IMMUTABLE', 409);
            await client.query(`delete from finance_installment where id = $1::uuid and workspace_id = $2::uuid`, [existingId, workspaceId]);
          }
          nextTotal = nextInstallments.reduce((sum, item) => sum + item.amountKurus, 0);
          if (!Number.isSafeInteger(nextTotal) || nextTotal <= 0) throw new ApiError('FINANCE_TOTAL_INVALID', 400);
          assignments.push(`total_kurus = $${values.length + 1}`); values.push(nextTotal); changed.push('installments', 'totalKurus');
        } else if (body.totalKurus !== undefined) {
          nextTotal = requiredAmount(body.totalKurus, 'FINANCE_TOTAL_INVALID');
          const currentSum = currentInstallments.rows.reduce((sum, row) => sum + Number(row.amount_kurus), 0);
          if (nextTotal !== currentSum) throw new ApiError('INSTALLMENTS_TOTAL_MISMATCH', 400);
          assignments.push(`total_kurus = $${values.length + 1}`); values.push(nextTotal); changed.push('totalKurus');
        }
        if (!assignments.length) throw new ApiError('FINANCE_FIELDS_INVALID', 400);
        const updated = await client.query(
          `update finance_deal set ${assignments.join(', ')}, version = version + 1, updated_at = now()
            where id = $${values.length + 1}::uuid and workspace_id = $${values.length + 2}::uuid and version = $${values.length + 3}
            returning version`,
          [...values, id, workspaceId, version],
        );
        if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
        const next = await loadDeal(client, workspaceId, id, istanbulToday());
        if (!next) throw new ApiError('FINANCE_DEAL_NOT_FOUND', 404);
        await appendFinanceAudit(client, workspaceId, auth.userId, 'finance.deal.updated', 'finance_deal', id, correlationId(request), changed, version, next.version, { changed });
        return next;
      });
      return jsonResponse({ deal });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      pgFinanceError(error);
    }
  });
}

