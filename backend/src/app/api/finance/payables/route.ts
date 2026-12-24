import { randomUUID } from 'node:crypto';
import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { appendFinanceAudit, loadPayable, payableSelectSql } from '../../../../finance-service.js';
import { allowedFields, jsonResponse, optionalDate, optionalUuid, requiredAmount, requiredDate, requiredText, requiredUuid, pgFinanceError } from '../../../../finance-validation.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'lead_editor']);
    const result = await query(`${payableSelectSql()} order by p.due_on nulls last, p.created_at desc, p.id`, [workspaceId]);
    const { financePayable } = await import('../../../../finance-projections.js');
    return jsonResponse({ canEdit: auth.memberships.some((membership) => membership.workspaceId === workspaceId && membership.role === 'admin'), payables: result.rows.map((row) => financePayable(row as Record<string, unknown>)) });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const body = await parseJson(request);
    allowedFields(body, ['editorId', 'workId', 'taskId', 'description', 'amountKurus', 'dueOn']);
    const editorId = requiredUuid(body.editorId, 'FINANCE_EDITOR_ID_INVALID');
    const workId = optionalUuid(body.workId, 'FINANCE_WORK_ID_INVALID');
    const taskId = optionalUuid(body.taskId, 'FINANCE_TASK_ID_INVALID');
    const description = requiredText(body.description, 'FINANCE_DESCRIPTION_INVALID', 4000);
    const amountKurus = requiredAmount(body.amountKurus, 'FINANCE_AMOUNT_INVALID');
    const dueOn = optionalDate(body.dueOn, 'FINANCE_DUE_ON_INVALID');
    const id = randomUUID();
    try {
      const payable = await withTransaction(async (client) => {
        const member = await client.query(`select 1 from workspace_membership where workspace_id = $1::uuid and user_id = $2::uuid and membership_status = 'active'`, [workspaceId, editorId]);
        if (!member.rows[0]) throw new ApiError('FINANCE_EDITOR_NOT_IN_WORKSPACE', 400);
        if (workId) {
          const work = await client.query(`select 1 from work where id = $1::uuid and workspace_id = $2::uuid`, [workId, workspaceId]);
          if (!work.rows[0]) throw new ApiError('FINANCE_WORK_NOT_IN_WORKSPACE', 400);
        }
        if (taskId) {
          const task = await client.query(
            `select 1 from editor_task et join project_operation po on po.id = et.project_operation_id join project_service ps on ps.id = po.project_service_id join project p on p.id = ps.project_id where et.id = $1::uuid and p.workspace_id = $2::uuid and et.assignee_id = $3::uuid`,
            [taskId, workspaceId, editorId],
          );
          if (!task.rows[0]) throw new ApiError('FINANCE_TASK_INVALID', 400);
        }
        await client.query(
          `insert into finance_payable (id, workspace_id, editor_id, work_id, task_id, description, amount_kurus, due_on, created_by)
           values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7, $8::date, $9::uuid)`,
          [id, workspaceId, editorId, workId, taskId, description, amountKurus, dueOn, auth.userId],
        );
        const result = await loadPayable(client, workspaceId, id);
        if (!result) throw new ApiError('FINANCE_PAYABLE_NOT_FOUND', 500);
        await appendFinanceAudit(client, workspaceId, auth.userId, 'finance.payable.created', 'finance_payable', id, correlationId(request), ['editorId', 'workId', 'taskId', 'description', 'amountKurus', 'dueOn'], null, 1, { editorId, amountKurus });
        return result;
      });
      return jsonResponse({ payable }, 201);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      pgFinanceError(error);
    }
  });
}

