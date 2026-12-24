import { query } from '../../../../db.js';
import { withAuthenticatedRequest } from '../../../../api-utils.js';
import { numberValue } from '../../../../finance-projections.js';
import { jsonResponse, signedMovementAmount } from '../../../../finance-validation.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const payablesResult = await query(
      `select p.id::text as id, p.editor_id::text as editor_id, p.task_id::text as task_id,
              p.work_id::text as work_id, w.title as work_title, p.description, p.amount_kurus, p.due_on::text as due_on,
              p.status, p.version,
              coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::numeric as paid_kurus
         from finance_payable p
         left join work w on w.id = p.work_id
         left join finance_movement m on m.payable_id = p.id and m.workspace_id = p.workspace_id
        where p.workspace_id = $1::uuid and p.editor_id = $2::uuid
        group by p.id, w.title order by p.due_on nulls last, p.created_at desc, p.id`,
      [workspaceId, auth.userId],
    );
    const paymentsResult = await query(
      `select m.id::text as id, m.amount_kurus, m.reverses_id::text as reverses_id,
              to_char(m.occurred_on, 'YYYY-MM-DD') as occurred_on, m.note
         from finance_movement m
        where m.workspace_id = $1::uuid and m.editor_id = $2::uuid and m.kind = 'expense'
        order by m.occurred_on desc, m.created_at desc, m.id desc`,
      [workspaceId, auth.userId],
    );
    let earnedKurus = 0;
    let plannedKurus = 0;
    let paidKurus = 0;
    const payables = payablesResult.rows.map((row) => {
      const amount = numberValue(row.amount_kurus);
      const paid = numberValue(row.paid_kurus);
      if (row.status === 'planned') plannedKurus += amount;
      if (row.status === 'earned' || row.status === 'paid') earnedKurus += amount;
      paidKurus += paid;
      return {
        id: String(row.id),
        taskId: row.task_id === null ? null : String(row.task_id),
        workId: row.work_id === null ? null : String(row.work_id),
        workTitle: row.work_title === null ? null : String(row.work_title),
        description: String(row.description),
        amountKurus: amount,
        paidKurus: paid,
        dueOn: row.due_on === null ? null : String(row.due_on).slice(0, 10),
        status: row.status === 'cancelled' ? 'cancelled' : paid >= amount ? 'paid' : String(row.status),
        version: Number(row.version),
      };
    });
    const payments = paymentsResult.rows.map((row) => ({
      id: String(row.id),
      amountKurus: signedMovementAmount(row as { reverses_id?: unknown; amount_kurus?: unknown }),
      occurredOn: String(row.occurred_on),
      note: String(row.note ?? ''),
    }));
    return jsonResponse({ earnedKurus, paidKurus, dueKurus: Math.max(earnedKurus - paidKurus, 0), plannedKurus, payables, payments });
  });
}

