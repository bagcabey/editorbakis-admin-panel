import type { PoolClient } from 'pg';
import { financeDeal, financeInstallment, financeMovement, financeNode, financePayable } from './finance-projections.js';
import type { FinanceDeal, FinanceInstallment, FinanceMovement, FinanceNode, FinancePayable } from './app/panel/types.js';

export function nodeSelectSql(): string {
  return `
    select n.id::text as id, n.parent_id::text as parent_id, n.kind::text as kind,
           n.code, n.name, n.note, n.share_bp, n.monthly_plan_kurus,
           n.sort_order, n.active, n.version,
           not exists (select 1 from finance_node child where child.parent_id = n.id) as is_leaf,
           0::bigint as in_kurus, 0::bigint as out_kurus, 0::bigint as balance_kurus
      from finance_node n
     where n.workspace_id = $1::uuid
     order by n.kind, n.parent_id nulls first, n.sort_order, n.name, n.id`;
}

export async function loadNode(client: PoolClient, workspaceId: string, nodeId: string): Promise<FinanceNode | null> {
  const result = await client.query(nodeSelectSql().replace('where n.workspace_id = $1::uuid', 'where n.workspace_id = $1::uuid and n.id = $2::uuid'), [workspaceId, nodeId]);
  return result.rows[0] ? financeNode(result.rows[0] as Record<string, unknown>) : null;
}

export function movementSelectSql(): string {
  return `
    select m.id::text as id, m.kind::text as kind,
           m.from_node::text as from_id, fn.name as from_name,
           m.to_node::text as to_id, tn.name as to_name,
           m.amount_kurus, to_char(m.occurred_on, 'YYYY-MM-DD') as occurred_on,
           m.note, m.work_id::text as work_id, w.title as work_title,
           m.editor_id::text as editor_id, eu.display_name as editor_name,
           m.deal_id::text as deal_id, m.installment_id::text as installment_id,
           m.payable_id::text as payable_id, m.reverses_id::text as reverses_id,
           (select r.id::text from finance_movement r where r.reverses_id = m.id) as reversed_by_id,
           m.created_at
      from finance_movement m
      join finance_node fn on fn.id = m.from_node
      join finance_node tn on tn.id = m.to_node
      left join work w on w.id = m.work_id
      left join eb_security.member_directory eu on eu.id = m.editor_id`;
}

export async function loadMovement(client: PoolClient, workspaceId: string, movementId: string): Promise<FinanceMovement | null> {
  const result = await client.query(
    `${movementSelectSql()} where m.workspace_id = $1::uuid and m.id = $2::uuid`,
    [workspaceId, movementId],
  );
  return result.rows[0] ? financeMovement(result.rows[0] as Record<string, unknown>) : null;
}

export function dealSelectSql(): string {
  return `
    with received as (
      select deal_id,
             coalesce(sum(case when kind = 'income' then case when reverses_id is null then amount_kurus else -amount_kurus end
                                when kind = 'refund' then -case when reverses_id is null then amount_kurus else -amount_kurus end
                                else 0 end), 0)::bigint as received_kurus
        from finance_movement
       where workspace_id = $1::uuid and deal_id is not null
       group by deal_id
    )
    select d.id::text as id, d.work_id::text as work_id, w.title as work_title,
           d.workshop_id::text as workshop_id, d.client_name, d.service_code,
           d.description, d.total_kurus, coalesce(r.received_kurus, 0)::bigint as received_kurus,
           to_char(d.agreed_on, 'YYYY-MM-DD') as agreed_on, d.status, d.version
      from finance_deal d
      left join work w on w.id = d.work_id
      left join received r on r.deal_id = d.id
     where d.workspace_id = $1::uuid`;
}

export async function loadDeal(client: PoolClient, workspaceId: string, dealId: string, today: string): Promise<FinanceDeal | null> {
  const result = await client.query(`${dealSelectSql()} and d.id = $2::uuid`, [workspaceId, dealId]);
  if (!result.rows[0]) return null;
  const installments = await loadInstallments(client, workspaceId, dealId, today);
  return financeDeal(result.rows[0] as Record<string, unknown>, installments);
}

export async function loadInstallments(client: PoolClient, workspaceId: string, dealId: string, today: string): Promise<FinanceInstallment[]> {
  const result = await client.query(
    `select i.id::text as id, to_char(i.due_on, 'YYYY-MM-DD') as due_on, i.amount_kurus,
            coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::bigint as paid_kurus
       from finance_installment i
       left join finance_movement m on m.installment_id = i.id and m.workspace_id = i.workspace_id
      where i.workspace_id = $1::uuid and i.deal_id = $2::uuid
      group by i.id, i.due_on, i.amount_kurus, i.sort_order
      order by i.sort_order, i.due_on, i.id`,
    [workspaceId, dealId],
  );
  return result.rows.map((row) => financeInstallment(row as Record<string, unknown>, today));
}

export function payableSelectSql(): string {
  return `
    with paid as (
      select payable_id,
             coalesce(sum(case when reverses_id is null then amount_kurus else -amount_kurus end), 0)::bigint as paid_kurus
        from finance_movement
       where workspace_id = $1::uuid and payable_id is not null
       group by payable_id
    )
    select p.id::text as id, p.editor_id::text as editor_id, eu.display_name as editor_name,
           p.task_id::text as task_id, p.work_id::text as work_id, w.title as work_title,
           p.description, p.amount_kurus, coalesce(paid.paid_kurus, 0)::bigint as paid_kurus,
           to_char(p.due_on, 'YYYY-MM-DD') as due_on, p.status, p.version
      from finance_payable p
      join eb_security.member_directory eu on eu.id = p.editor_id
      left join work w on w.id = p.work_id
      left join paid on paid.payable_id = p.id
     where p.workspace_id = $1::uuid`;
}

export async function loadPayable(client: PoolClient, workspaceId: string, payableId: string): Promise<FinancePayable | null> {
  const result = await client.query(`${payableSelectSql()} and p.id = $2::uuid`, [workspaceId, payableId]);
  return result.rows[0] ? financePayable(result.rows[0] as Record<string, unknown>) : null;
}

export async function appendFinanceAudit(
  client: PoolClient,
  workspaceId: string,
  actorId: string,
  action: string,
  resourceType: string,
  resourceId: string,
  correlation: string,
  changedFields: string[],
  expectedVersion: number | null = null,
  currentVersion: number | null = null,
  afterData: unknown = null,
): Promise<void> {
  await client.query(
    `select eb_audit.append_event(
      $1::uuid, $2::uuid, $3, $4, $5::uuid, true, 'FINANCE_ADMIN', $6::text[], $7,
      $8, $9, null, $10::jsonb
    )`,
    [workspaceId, actorId, action, resourceType, resourceId, changedFields, correlation, expectedVersion, currentVersion, afterData === null ? null : JSON.stringify(afterData)],
  );
}

