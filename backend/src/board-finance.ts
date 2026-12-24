import type { PoolClient } from 'pg';

/**
 * 050 is maintained separately from this slice.  A board assignment must not
 * fail on installations where that migration is not present, but when the
 * table exists the insert uses only the stable 050 contract columns.
 */
export async function createPlannedPayable(
  client: PoolClient,
  input: {
    workspaceId: string;
    editorId: string;
    workId: string;
    taskId: string;
    description: string;
    amountKurus: number;
    dueOn: string;
    createdBy: string;
  },
): Promise<void> {
  const table = await client.query<{ exists: boolean }>(
    `select to_regclass('public.finance_payable') is not null as exists`,
  );
  if (!table.rows[0]?.exists) return;
  await client.query(
    `insert into public.finance_payable
      (workspace_id, editor_id, work_id, task_id, description,
       amount_kurus, due_on, status, version, created_by)
     values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5,
             $6::bigint, $7::date, 'planned', 1, $8::uuid)`,
    [input.workspaceId, input.editorId, input.workId, input.taskId, input.description, input.amountKurus, input.dueOn, input.createdBy],
  );
}
