import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';
import { appendFinanceAudit, loadPayable } from '../../../../../finance-service.js';
import { allowedFields, jsonResponse, optionalDate, optionalText, requiredAmount, requiredUuid, requiredVersion, pgFinanceError } from '../../../../../finance-validation.js';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ payableId: string }> };

export async function PATCH(request: Request, routeContext: RouteContext) {
  const { payableId } = await routeContext.params;
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const id = requiredUuid(payableId, 'FINANCE_PAYABLE_ID_INVALID');
    const body = await parseJson(request);
    allowedFields(body, ['version', 'amountKurus', 'dueOn', 'status', 'description']);
    const version = requiredVersion(request, body);
    if (body.status !== undefined && body.status !== 'cancelled') throw new ApiError('FINANCE_PAYABLE_STATUS_INVALID', 400);
    try {
      const payable = await withTransaction(async (client) => {
        const locked = await client.query(
          `select p.* from finance_payable p
            where p.id = $1::uuid and p.workspace_id = $2::uuid
            for update`,
          [id, workspaceId],
        );
        const current = locked.rows[0] as Record<string, unknown> | undefined;
        if (!current) throw new ApiError('FINANCE_PAYABLE_NOT_FOUND', 404);
        if (Number(current.version) !== version) throw new ApiError('VERSION_CONFLICT', 409, { currentVersion: Number(current.version) });
        const paidResult = await client.query(
          `select coalesce(sum(case when reverses_id is null then amount_kurus else -amount_kurus end), 0)::numeric as paid
             from finance_movement where payable_id = $1::uuid and workspace_id = $2::uuid`,
          [id, workspaceId],
        );
        current.paid = paidResult.rows[0]?.paid ?? 0;
        const assignments: string[] = [];
        const values: unknown[] = [];
        const changed: string[] = [];
        if (body.amountKurus !== undefined) {
          const amountKurus = requiredAmount(body.amountKurus, 'FINANCE_AMOUNT_INVALID');
          if (amountKurus < Number(current.paid)) throw new ApiError('PAID_AMOUNT_IMMUTABLE', 409);
          assignments.push(`amount_kurus = $${values.length + 1}`); values.push(amountKurus); changed.push('amountKurus');
        }
        if (body.dueOn !== undefined) { assignments.push(`due_on = $${values.length + 1}::date`); values.push(optionalDate(body.dueOn, 'FINANCE_DUE_ON_INVALID')); changed.push('dueOn'); }
        if (body.description !== undefined) { assignments.push(`description = $${values.length + 1}`); values.push(optionalText(body.description, 'FINANCE_DESCRIPTION_INVALID', 4000)); changed.push('description'); }
        if (body.status !== undefined) { assignments.push(`status = 'cancelled'`); changed.push('status'); }
        if (!assignments.length) throw new ApiError('FINANCE_FIELDS_INVALID', 400);
        const updated = await client.query(
          `update finance_payable set ${assignments.join(', ')}, version = version + 1, updated_at = now()
            where id = $${values.length + 1}::uuid and workspace_id = $${values.length + 2}::uuid and version = $${values.length + 3}
            returning version`,
          [...values, id, workspaceId, version],
        );
        if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
        const next = await loadPayable(client, workspaceId, id);
        if (!next) throw new ApiError('FINANCE_PAYABLE_NOT_FOUND', 404);
        await appendFinanceAudit(client, workspaceId, auth.userId, 'finance.payable.updated', 'finance_payable', id, correlationId(request), changed, version, next.version, { changed });
        return next;
      });
      return jsonResponse({ payable });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      pgFinanceError(error);
    }
  });
}

