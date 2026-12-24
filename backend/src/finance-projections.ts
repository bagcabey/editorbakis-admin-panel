import type {
  FinanceDeal,
  FinanceEdge,
  FinanceInstallment,
  FinanceMovement,
  FinanceNode,
  FinancePayable,
} from './app/panel/types.js';
import { signedMovementAmount } from './finance-validation.js';

export function numberValue(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

export function nullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : numberValue(value);
}

export function textValue(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

export function nullableText(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

export function financeNode(row: Record<string, unknown>): FinanceNode {
  return {
    id: textValue(row.id),
    parentId: nullableText(row.parent_id ?? row.parentId),
    kind: textValue(row.kind) as FinanceNode['kind'],
    code: textValue(row.code),
    name: textValue(row.name),
    note: textValue(row.note),
    shareBp: nullableNumber(row.share_bp ?? row.shareBp),
    monthlyPlanKurus: nullableNumber(row.monthly_plan_kurus ?? row.monthlyPlanKurus),
    sortOrder: numberValue(row.sort_order ?? row.sortOrder),
    active: Boolean(row.active),
    isLeaf: Boolean(row.is_leaf ?? row.isLeaf),
    version: numberValue(row.version),
    inKurus: numberValue(row.in_kurus ?? row.inKurus),
    outKurus: numberValue(row.out_kurus ?? row.outKurus),
    balanceKurus: numberValue(row.balance_kurus ?? row.balanceKurus),
  };
}

export function financeEdge(row: Record<string, unknown>): FinanceEdge {
  return {
    fromId: textValue(row.from_id ?? row.fromId),
    toId: textValue(row.to_id ?? row.toId),
    amountKurus: numberValue(row.amount_kurus ?? row.amountKurus),
    count: numberValue(row.count),
  };
}

export function financeMovement(row: Record<string, unknown>): FinanceMovement {
  return {
    id: textValue(row.id),
    kind: textValue(row.kind) as FinanceMovement['kind'],
    fromId: textValue(row.from_id ?? row.fromId),
    fromName: textValue(row.from_name ?? row.fromName),
    toId: textValue(row.to_id ?? row.toId),
    toName: textValue(row.to_name ?? row.toName),
    amountKurus: numberValue(row.amount_kurus ?? row.amountKurus),
    occurredOn: textValue(row.occurred_on ?? row.occurredOn),
    note: textValue(row.note),
    workId: nullableText(row.work_id ?? row.workId),
    workTitle: nullableText(row.work_title ?? row.workTitle),
    editorId: nullableText(row.editor_id ?? row.editorId),
    editorName: nullableText(row.editor_name ?? row.editorName),
    dealId: nullableText(row.deal_id ?? row.dealId),
    installmentId: nullableText(row.installment_id ?? row.installmentId),
    payableId: nullableText(row.payable_id ?? row.payableId),
    reversesId: nullableText(row.reverses_id ?? row.reversesId),
    reversedById: nullableText(row.reversed_by_id ?? row.reversedById),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : textValue(row.created_at ?? row.createdAt),
  };
}

export function financeInstallment(row: Record<string, unknown>, today: string): FinanceInstallment {
  const amount = numberValue(row.amount_kurus ?? row.amountKurus);
  const paid = numberValue(row.paid_kurus ?? row.paidKurus);
  const dueOn = textValue(row.due_on ?? row.dueOn);
  const status = paid >= amount ? 'paid' : paid > 0 ? 'partial' : dueOn < today ? 'overdue' : 'waiting';
  return { id: textValue(row.id), dueOn, amountKurus: amount, paidKurus: paid, status };
}

export function financeDeal(row: Record<string, unknown>, installments: FinanceInstallment[]): FinanceDeal {
  return {
    id: textValue(row.id),
    workId: nullableText(row.work_id ?? row.workId),
    workTitle: nullableText(row.work_title ?? row.workTitle),
    workshopId: nullableText(row.workshop_id ?? row.workshopId),
    clientName: textValue(row.client_name ?? row.clientName),
    serviceCode: nullableText(row.service_code ?? row.serviceCode),
    description: textValue(row.description),
    totalKurus: numberValue(row.total_kurus ?? row.totalKurus),
    receivedKurus: numberValue(row.received_kurus ?? row.receivedKurus),
    agreedOn: textValue(row.agreed_on ?? row.agreedOn),
    status: textValue(row.status) as FinanceDeal['status'],
    version: numberValue(row.version),
    installments,
  };
}

export function financePayable(row: Record<string, unknown>): FinancePayable {
  const amount = numberValue(row.amount_kurus ?? row.amountKurus);
  const paid = numberValue(row.paid_kurus ?? row.paidKurus);
  let status = textValue(row.status) as FinancePayable['status'];
  if (status !== 'cancelled' && paid >= amount) status = 'paid';
  return {
    id: textValue(row.id),
    editorId: textValue(row.editor_id ?? row.editorId),
    editorName: textValue(row.editor_name ?? row.editorName),
    taskId: nullableText(row.task_id ?? row.taskId),
    workId: nullableText(row.work_id ?? row.workId),
    workTitle: nullableText(row.work_title ?? row.workTitle),
    description: textValue(row.description),
    amountKurus: amount,
    paidKurus: paid,
    dueOn: nullableText(row.due_on ?? row.dueOn),
    status,
    version: numberValue(row.version),
  };
}

export function movementSignedAmount(row: Record<string, unknown>): number {
  return signedMovementAmount(row);
}

