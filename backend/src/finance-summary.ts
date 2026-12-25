import type { PoolClient } from 'pg';
import type { FinanceProblem, FinanceSummary } from './app/panel/types.js';
import { formatLongDate, formatMonth } from './finance-text.js';
import { financeEdge, financeNode, numberValue, textValue } from './finance-projections.js';

function problem(
  code: FinanceProblem['code'],
  severity: FinanceProblem['severity'],
  title: string,
  detail: string,
  amountKurus: number,
  nodeId: string | null = null,
  workId: string | null = null,
  dealId: string | null = null,
  payableId: string | null = null,
): FinanceProblem {
  return { code, severity, title, detail, amountKurus, nodeId, workId, dealId, payableId };
}

export async function loadFinanceSummary(
  client: PoolClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<FinanceSummary> {
  const nodeResult = await client.query(
    `with recursive tree as (
       select n.id as ancestor_id, n.id as descendant_id
         from finance_node n where n.workspace_id = $1::uuid
       union all
       select t.ancestor_id, child.id
         from tree t
         join finance_node child on child.parent_id = t.descendant_id and child.workspace_id = $1::uuid
     ), period_moves as (
       select case when m.reverses_id is null then m.from_node else m.to_node end as from_node,
              case when m.reverses_id is null then m.to_node else m.from_node end as to_node,
              case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end as signed_amount
         from finance_movement m
        where m.workspace_id = $1::uuid and m.occurred_on between $2::date and $3::date
     ), all_moves as (
       select case when m.reverses_id is null then m.from_node else m.to_node end as from_node,
              case when m.reverses_id is null then m.to_node else m.from_node end as to_node,
              case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end as signed_amount
         from finance_movement m where m.workspace_id = $1::uuid
     )
     select n.id::text as id, n.parent_id::text as parent_id, n.kind::text as kind,
            n.code, n.name, n.note, n.share_bp, n.monthly_plan_kurus,
            n.sort_order, n.active, n.version,
            not exists (select 1 from finance_node child where child.parent_id = n.id) as is_leaf,
            coalesce((select sum(pm.signed_amount) from period_moves pm join tree t on t.descendant_id = pm.to_node where t.ancestor_id = n.id), 0)::numeric as in_kurus,
            coalesce((select sum(pm.signed_amount) from period_moves pm join tree t on t.descendant_id = pm.from_node where t.ancestor_id = n.id), 0)::numeric as out_kurus,
            case when n.kind in ('cash', 'pool') then
              coalesce((select sum(case when t_in.ancestor_id is not null then am.signed_amount else 0 end
                              + case when t_out.ancestor_id is not null then -am.signed_amount else 0 end)
                         from all_moves am
                         left join tree t_in on t_in.ancestor_id = n.id and t_in.descendant_id = am.to_node
                         left join tree t_out on t_out.ancestor_id = n.id and t_out.descendant_id = am.from_node
                        where t_in.ancestor_id is not null or t_out.ancestor_id is not null
                      ), 0)::numeric
              else 0::numeric end as balance_kurus
       from finance_node n
      where n.workspace_id = $1::uuid
      order by n.kind, n.parent_id nulls first, n.sort_order, n.name, n.id`,
    [workspaceId, from, to],
  );
  const nodes = nodeResult.rows.map((row) => financeNode(row as Record<string, unknown>));

  const edgeResult = await client.query(
    `select case when m.reverses_id is null then m.from_node else m.to_node end::text as from_id,
            case when m.reverses_id is null then m.to_node else m.from_node end::text as to_id,
            sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end)::numeric as amount_kurus,
            count(*)::integer as count
       from finance_movement m
      where m.workspace_id = $1::uuid and m.occurred_on between $2::date and $3::date
      group by 1, 2
      having sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end) <> 0
      order by 1, 2`,
    [workspaceId, from, to],
  );
  const edges = edgeResult.rows.map((row) => financeEdge(row as Record<string, unknown>));

  const totalsResult = await client.query(
    `with received as (
       select d.id,
              coalesce(sum(case when m.kind = 'income' then case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end
                                 when m.kind = 'refund' then -case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end
                                 else 0 end), 0)::numeric as received
         from finance_deal d left join finance_movement m on m.deal_id = d.id
        where d.workspace_id = $1::uuid group by d.id
     ), paid as (
       select p.id, coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::numeric as paid
         from finance_payable p left join finance_movement m on m.payable_id = p.id
        where p.workspace_id = $1::uuid group by p.id
     ), period_moves as (
       select m.kind, case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end as signed_amount
         from finance_movement m where m.workspace_id = $1::uuid and m.occurred_on between $2::date and $3::date
     )
     select coalesce((select sum(signed_amount) filter (where kind = 'income') from period_moves), 0)::numeric
              - coalesce((select sum(signed_amount) filter (where kind = 'refund') from period_moves), 0)::numeric as income,
            coalesce((select sum(signed_amount) filter (where kind = 'expense') from period_moves), 0)::numeric as expense,
            coalesce((select sum(greatest(d.total_kurus - r.received, 0)) from finance_deal d join received r on r.id = d.id where d.workspace_id = $1::uuid and d.status <> 'cancelled'), 0)::numeric as receivable,
            coalesce((select sum(greatest(p.amount_kurus - x.paid, 0)) from finance_payable p join paid x on x.id = p.id where p.workspace_id = $1::uuid and p.status <> 'cancelled'), 0)::numeric as payable`,
    [workspaceId, from, to],
  );
  const totalRow = totalsResult.rows[0] as Record<string, unknown>;
  const incomeKurus = numberValue(totalRow.income);
  const expenseKurus = numberValue(totalRow.expense);
  const cashKurus = nodes.filter((node) => node.kind === 'cash' && node.parentId === null).reduce((sum, node) => sum + node.balanceKurus, 0);
  const poolKurus = nodes.filter((node) => node.kind === 'pool' && node.parentId === null).reduce((sum, node) => sum + node.balanceKurus, 0);

  const monthlyResult = await client.query(
    `with months as (
       select generate_series(date_trunc('month', $2::date), date_trunc('month', $3::date), interval '1 month')::date as month
     ), moves as (
       select date_trunc('month', m.occurred_on)::date as month, m.kind,
              case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end as signed_amount
         from finance_movement m
        where m.workspace_id = $1::uuid and m.occurred_on between $2::date and $3::date
     )
     select to_char(months.month, 'YYYY-MM') as month,
            (coalesce(sum(moves.signed_amount) filter (where moves.kind = 'income'), 0)
             - coalesce(sum(moves.signed_amount) filter (where moves.kind = 'refund'), 0))::numeric as income,
            coalesce(sum(moves.signed_amount) filter (where moves.kind = 'expense'), 0)::numeric as expense
       from months left join moves on moves.month = months.month
      group by months.month order by months.month`,
    [workspaceId, from, to],
  );
  const monthly = monthlyResult.rows.map((row) => ({
    month: textValue(row.month),
    incomeKurus: numberValue(row.income),
    expenseKurus: numberValue(row.expense),
  }));

  const workResult = await client.query(
    `with deals as (
       select work_id, coalesce(sum(total_kurus), 0)::numeric as agreed
         from finance_deal where workspace_id = $1::uuid and work_id is not null and status <> 'cancelled' group by work_id
     ), revenue as (
       select work_id,
              (coalesce(sum(case when kind = 'income' then case when reverses_id is null then amount_kurus else -amount_kurus end else 0 end), 0)
               - coalesce(sum(case when kind = 'refund' then case when reverses_id is null then amount_kurus else -amount_kurus end else 0 end), 0))::numeric as received,
              coalesce(sum(case when kind = 'expense' and payable_id is not null then case when reverses_id is null then amount_kurus else -amount_kurus end else 0 end), 0)::numeric as editor_cost,
              coalesce(sum(case when kind = 'expense' and payable_id is null then case when reverses_id is null then amount_kurus else -amount_kurus end else 0 end), 0)::numeric as other_cost
         from finance_movement
        where workspace_id = $1::uuid and work_id is not null
        group by work_id
     )
     select w.id::text as work_id, w.title,
            coalesce(d.agreed, 0)::numeric as agreed,
            coalesce(r.received, 0)::numeric as received,
            coalesce(r.editor_cost, 0)::numeric as editor_cost,
            coalesce(r.other_cost, 0)::numeric as other_cost
       from public.work w
       left join deals d on d.work_id = w.id
       left join revenue r on r.work_id = w.id
      where w.workspace_id = $1::uuid
        and (d.work_id is not null or r.work_id is not null)
      order by w.title, w.id`,
    [workspaceId],
  );
  const works = workResult.rows.map((row) => {
    const record = row as Record<string, unknown>;
    const agreedKurus = numberValue(record.agreed);
    const receivedKurus = numberValue(record.received);
    const editorCostKurus = numberValue(record.editor_cost);
    const otherCostKurus = numberValue(record.other_cost);
    return {
      workId: textValue(record.work_id),
      title: textValue(record.title),
      agreedKurus,
      receivedKurus,
      editorCostKurus,
      otherCostKurus,
      profitKurus: receivedKurus - editorCostKurus - otherCostKurus,
    };
  });

  const editorResult = await client.query(
    `with earned as (
       select editor_id, coalesce(sum(amount_kurus) filter (where status in ('earned', 'paid')), 0)::numeric as earned
         from finance_payable where workspace_id = $1::uuid group by editor_id
     ), paid as (
       select p.editor_id, coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::numeric as paid
         from finance_payable p left join finance_movement m on m.payable_id = p.id
        where p.workspace_id = $1::uuid group by p.editor_id
     ), tasks as (
       select et.assignee_id, count(*) filter (where et.status not in ('completed', 'cancelled'))::integer as open_count
         from editor_task et
         join project_operation po on po.id = et.project_operation_id
         join project_service ps on ps.id = po.project_service_id
         join project p on p.id = ps.project_id
        where p.workspace_id = $1::uuid group by et.assignee_id
     )
     select au.id::text as editor_id, au.display_name,
            coalesce(e.earned, 0)::numeric as earned,
            coalesce(pa.paid, 0)::numeric as paid,
            greatest(coalesce(e.earned, 0) - coalesce(pa.paid, 0), 0)::numeric as due,
            coalesce(t.open_count, 0)::integer as open_count
       from workspace_membership wm
       join eb_security.member_directory au on au.id = wm.user_id
       left join earned e on e.editor_id = au.id
       left join paid pa on pa.editor_id = au.id
       left join tasks t on t.assignee_id = au.id
      where wm.workspace_id = $1::uuid
        and ((wm.role = 'editor' and wm.membership_status = 'active') or coalesce(e.earned, 0) <> 0 or coalesce(pa.paid, 0) <> 0)
      order by au.display_name, au.id`,
    [workspaceId],
  );
  const editors = editorResult.rows.map((row) => ({
    editorId: textValue(row.editor_id),
    displayName: textValue(row.display_name),
    earnedKurus: numberValue(row.earned),
    paidKurus: numberValue(row.paid),
    dueKurus: numberValue(row.due),
    openTaskCount: numberValue(row.open_count),
  }));

  const problems: FinanceProblem[] = [];
  const overdueInstallments = await client.query(
    `select i.id::text as id, i.deal_id::text as deal_id, i.amount_kurus, i.due_on::text as due_on,
            (now() at time zone 'Europe/Istanbul')::date - i.due_on as days_late, d.client_name, d.work_id::text as work_id, w.title as work_title,
            coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::numeric as paid
       from finance_installment i
       join finance_deal d on d.id = i.deal_id and d.status <> 'cancelled'
       left join public.work w on w.id = d.work_id and w.workspace_id = d.workspace_id
       left join finance_movement m on m.installment_id = i.id
      where i.workspace_id = $1::uuid and i.due_on < (now() at time zone 'Europe/Istanbul')::date
      group by i.id, i.deal_id, i.amount_kurus, i.due_on, d.client_name, d.work_id, w.title
     having coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0) < i.amount_kurus
      order by i.due_on, i.id`,
    [workspaceId],
  );
  overdueInstallments.rows.forEach((row) => {
    const remaining = Math.max(numberValue(row.amount_kurus) - numberValue(row.paid), 0);
    problems.push(problem('installment_overdue', 'warning', 'Vadesi geçmiş taksit',
      `${textValue(row.client_name)}${row.work_title ? `, ${textValue(row.work_title)}` : ''}: ${formatLongDate(textValue(row.due_on))} vadeli taksit ${numberValue(row.days_late)} gündür bekliyor.`,
      remaining, null, row.work_id ? textValue(row.work_id) : null, textValue(row.deal_id)));
  });

  const overduePayables = await client.query(
    `select p.id::text as id, p.amount_kurus, p.due_on::text as due_on, p.description, p.work_id::text as work_id,
            (now() at time zone 'Europe/Istanbul')::date - p.due_on as days_late, au.display_name as editor_name,
            coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0)::numeric as paid
       from finance_payable p
       join eb_security.member_directory au on au.id = p.editor_id
       left join finance_movement m on m.payable_id = p.id
      where p.workspace_id = $1::uuid and p.due_on < (now() at time zone 'Europe/Istanbul')::date and p.status not in ('cancelled', 'paid')
      group by p.id, p.amount_kurus, p.due_on, p.description, p.work_id, au.display_name
     having coalesce(sum(case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end), 0) < p.amount_kurus`,
    [workspaceId],
  );
  overduePayables.rows.forEach((row) => {
    const remaining = Math.max(numberValue(row.amount_kurus) - numberValue(row.paid), 0);
    problems.push(problem('payable_overdue', 'warning', 'Editöre geciken ödeme',
      `${textValue(row.editor_name)}, ${textValue(row.description)}: ${formatLongDate(textValue(row.due_on))} tarihli ödeme ${numberValue(row.days_late)} gündür bekliyor.`,
      remaining, null, row.work_id ? textValue(row.work_id) : null, null, textValue(row.id)));
  });

  nodes.filter((node) => (node.kind === 'cash' || node.kind === 'pool') && node.isLeaf && node.balanceKurus < 0).forEach((node) => {
    problems.push(problem('negative_balance', 'critical', 'Eksi bakiye', `${node.name} hesabının bakiyesi eksiye düştü.`, -node.balanceKurus, node.id));
  });
  works.filter((row) => row.profitKurus < 0).forEach((row) => {
    problems.push(problem('work_loss', 'critical', 'Zarar eden eser', `${row.title} için alınan gelir, kayıtlı giderleri karşılamıyor.`, -row.profitKurus, null, row.workId));
  });

  const editorPool = nodes.find((node) => node.code === 'pool.editor_payments');
  if (editorPool) {
    const dueResult = await client.query(
      `select coalesce(sum(greatest(p.amount_kurus - coalesce(x.paid, 0), 0)), 0)::numeric as due
         from finance_payable p
         left join (
           select payable_id, sum(case when reverses_id is null then amount_kurus else -amount_kurus end)::numeric as paid
             from finance_movement where workspace_id = $1::uuid group by payable_id
         ) x on x.payable_id = p.id
        where p.workspace_id = $1::uuid and p.status <> 'cancelled'`,
      [workspaceId],
    );
    const due = numberValue(dueResult.rows[0]?.due);
    const short = due - editorPool.balanceKurus;
    if (short > 0) problems.push(problem('pool_short', 'critical', 'Editör havuzu yetersiz', 'Editörlere kayıtlı toplam borç, editör ödemeleri havuzunun bakiyesini aşıyor.', short, editorPool.id));
  }

  const overPlan = await client.query(
    `with recursive tree as (
       select n.id as ancestor_id, n.id as descendant_id
         from finance_node n where n.workspace_id = $1::uuid
       union all
       select t.ancestor_id, child.id from tree t join finance_node child on child.parent_id = t.descendant_id and child.workspace_id = $1::uuid
     ), moves as (
       select date_trunc('month', m.occurred_on)::date as month,
              case when m.reverses_id is null then m.amount_kurus else -m.amount_kurus end as amount,
              case when m.reverses_id is null then m.to_node else m.from_node end as to_node
         from finance_movement m
        where m.workspace_id = $1::uuid and m.kind = 'expense' and m.occurred_on between $2::date and $3::date
     )
     select n.id::text as id, n.name, to_char(m.month, 'YYYY-MM') as month,
            (sum(m.amount) - n.monthly_plan_kurus)::numeric as excess
       from finance_node n
       join tree t on t.ancestor_id = n.id
       join moves m on m.to_node = t.descendant_id
      where n.workspace_id = $1::uuid and n.kind = 'sink' and n.monthly_plan_kurus is not null
      group by n.id, n.name, n.monthly_plan_kurus, m.month
     having sum(m.amount) > n.monthly_plan_kurus`,
    [workspaceId, from, to],
  );
  overPlan.rows.forEach((row) => {
    problems.push(problem('over_plan', 'warning', 'Aylık gider planı aşıldı', `${textValue(row.name)}: ${formatMonth(textValue(row.month))} planı aşıldı.`, numberValue(row.excess), textValue(row.id)));
  });

  const noDeal = await client.query(
    `select work_id::text as work_id, title
       from eb_security.finance_completed_work_without_deal($1::uuid)`,
    [workspaceId],
  );
  noDeal.rows.forEach((row) => {
    problems.push(problem('work_without_deal', 'warning', 'Anlaşması olmayan tamamlanmış eser', `${textValue(row.title)} eserinde tamamlanmış görev var ancak etkin anlaşma kaydı yok.`, 0, null, textValue(row.work_id)));
  });

  return {
    canEdit: true,
    from,
    to,
    nodes,
    edges,
    totals: {
      incomeKurus,
      expenseKurus,
      netKurus: incomeKurus - expenseKurus,
      cashKurus,
      poolKurus,
      receivableKurus: numberValue(totalRow.receivable),
      payableKurus: numberValue(totalRow.payable),
    },
    monthly,
    works,
    editors,
    problems,
  };
}

