import type {
  FinanceDeal,
  FinanceMovement,
  FinanceNode,
  FinancePayable,
  FinanceProblem,
  FinanceSummary,
  FinanceWorkRow,
  ServiceOption,
  WorkRow,
} from '../../types.js';
import { money, todayIso } from '../../format.js';

export type RangePreset = 'this-month' | 'last-month' | 'this-year' | 'custom';
export type TabKey = 'flow' | 'movements' | 'deals' | 'payables' | 'works' | 'monthly';
export type DialogName =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'distribute'
  | 'payment'
  | 'deal'
  | 'edit-deal'
  | 'edit-payable'
  | 'add-payable'
  | 'refund'
  | 'add-node'
  | 'edit-node'
  | 'reverse'
  | null;
export type DateRange = { from: string; to: string };
export type MovementsResponse = { movements: FinanceMovement[]; nextCursor: string | null };
export type DialogProps = { onClose: () => void; onSuccess: (message: string) => void };
export type CatalogResponse = { services: ServiceOption[] };
export type LibraryWorksResponse = { canEdit: boolean; works: WorkRow[] };
export type DealDialogData = {
  works: WorkRow[];
  worksLoading: boolean;
  worksError: string;
  onRetryWorks: () => void;
  services: ServiceOption[];
  servicesLoading: boolean;
  servicesError: string;
  onRetryServices: () => void;
};

export const TABS: { key: TabKey; label: string }[] = [
  { key: 'flow', label: 'Akış' },
  { key: 'movements', label: 'Hareketler' },
  { key: 'deals', label: 'Anlaşmalar ve taksitler' },
  { key: 'payables', label: 'Editör ödemeleri' },
  { key: 'works', label: 'Eser kârlılığı' },
  { key: 'monthly', label: 'Aylık' },
];

export const KIND_LABEL: Record<FinanceNode['kind'], string> = {
  source: 'Gelir',
  cash: 'Kasa',
  pool: 'Havuz',
  sink: 'Gider',
};
export const STAGE_LABEL: Record<FinanceNode['kind'], string> = {
  source: 'Gelirler',
  cash: 'Kasa',
  pool: 'Havuzlar',
  sink: 'Giderler',
};
export const MOVEMENT_LABEL: Record<FinanceMovement['kind'], string> = {
  income: 'Gelir',
  transfer: 'Para taşıma',
  expense: 'Gider',
  refund: 'İade',
};
export const PAYABLE_LABEL: Record<FinancePayable['status'], string> = {
  planned: 'Planlandı',
  earned: 'Hak edildi',
  paid: 'Ödendi',
  cancelled: 'İptal edildi',
};
export const DEAL_LABEL: Record<FinanceDeal['status'], string> = {
  active: 'Açık',
  closed: 'Kapandı',
  cancelled: 'İptal edildi',
};
export const INSTALLMENT_LABEL: Record<FinanceDeal['installments'][number]['status'], string> = {
  waiting: 'Bekliyor',
  partial: 'Kısmi',
  paid: 'Ödendi',
  overdue: 'Gecikti',
};

export const dateOf = (year: number, monthIndex: number, day: number): string =>
  new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);

export const currentMonthRange = (): DateRange => {
  const [year, month] = todayIso().split('-').map(Number);
  return { from: dateOf(year!, month! - 1, 1), to: dateOf(year!, month!, 0) };
};

export const rangeFor = (
  preset: RangePreset,
  customFrom: string,
  customTo: string,
): DateRange => {
  const [year, month] = todayIso().split('-').map(Number);
  if (preset === 'last-month') {
    return { from: dateOf(year!, month! - 2, 1), to: dateOf(year!, month! - 1, 0) };
  }
  if (preset === 'this-year') return { from: dateOf(year!, 0, 1), to: dateOf(year!, 12, 0) };
  if (preset === 'custom' && customFrom && customTo && customFrom <= customTo) {
    return { from: customFrom, to: customTo };
  }
  return currentMonthRange();
};

export const inputMoney = (kurus: number): string => String(kurus / 100).replace('.', ',');
export const remaining = (total: number, paid: number): number => Math.max(0, total - paid);

export const shareBasisPoints = (text: string): number | null => {
  const value = Number(text.replace(',', '.'));
  return Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value * 100) : null;
};

export const formatMonth = (month: string): string => {
  const [year, value] = month.split('-').map(Number);
  return year && value
    ? new Intl.DateTimeFormat('tr-TR', { month: 'short', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(Date.UTC(year, value - 1, 1)))
    : month;
};

export const problemTone = (problem: FinanceProblem): string =>
  problem.severity === 'critical' ? 'critical' : '';

/** Gelir dalından para çıkar, gider dalına para girer; kasa ve havuzda bakiye esastır. */
export const flowAmount = (node: FinanceNode): number => {
  if (node.kind === 'source') return node.outKurus;
  if (node.kind === 'sink') return node.inKurus;
  return node.balanceKurus;
};

export const FLOW_LABEL: Record<FinanceNode['kind'], string> = {
  source: 'Gelen',
  cash: 'Bakiye',
  pool: 'Bakiye',
  sink: 'Harcanan',
};

export const monthsInRange = (from: string, to: string): number => {
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);
  return Math.max(1, (toYear! - fromYear!) * 12 + toMonth! - fromMonth! + 1);
};

/** Plan aylıktır; uzun aralıkta ay sayısıyla çarpılır. Aşım %100'ün üstünde görünür. */
export const planPercent = (node: FinanceNode, months: number): number | null => (
  node.monthlyPlanKurus && node.monthlyPlanKurus > 0
    ? Math.round((Math.max(0, node.inKurus) / (node.monthlyPlanKurus * months)) * 100)
    : null
);

export const activeLeaves = (
  nodes: FinanceNode[],
  kinds: FinanceNode['kind'][],
): FinanceNode[] => nodes.filter((node) => node.active && node.isLeaf && kinds.includes(node.kind));

export const nodePath = (node: FinanceNode, nodes: FinanceNode[]): string => {
  const byId = new Map(nodes.map((item) => [item.id, item]));
  const parts: string[] = [];
  let current: FinanceNode | undefined = node;
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    parts.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return parts.join(' / ');
};

export const nodeOptionLabel = (node: FinanceNode, nodes: FinanceNode[]): string => {
  const name = node.kind === 'cash' || node.kind === 'pool' ? node.name : nodePath(node, nodes);
  return node.kind === 'cash' || node.kind === 'pool'
    ? `${name}, bakiye ${money(node.balanceKurus)}`
    : name;
};

export const defaultEditorPaymentSink = (sinks: FinanceNode[]): FinanceNode | undefined =>
  sinks.find((node) => /editör|editor|ödeme|payment/i.test(`${node.code} ${node.name}`)) ?? sinks[0];

// Gelir dalı olmayan katalog hizmetlerinin parası bu dallarda izlenir.
const SERVICE_BRANCH: Record<string, string> = {
  'editorial.line_edit': 'editorial.copy_edit',
  'education.group_five': 'education.creative_writing',
};

/** Hizmetin gelir dalı; eşleşme yoksa boş döner ve dalı kullanıcı seçer. */
export const sourceForService = (sources: FinanceNode[], serviceCode: string | null | undefined): string => {
  if (!serviceCode) return '';
  const find = (code: string | undefined) => sources.find((node) => node.code === code)?.id;
  return find(serviceCode) ?? find(SERVICE_BRANCH[serviceCode]) ?? '';
};

export const otherIncomeSource = (sources: FinanceNode[]): string =>
  sources.find((node) => node.code === 'other_income')?.id ?? '';

export const isOpenPayable = (item: FinancePayable): boolean => (
  item.status !== 'paid'
  && item.status !== 'cancelled'
  && remaining(item.amountKurus, item.paidKurus) > 0
);

export type { FinanceDeal, FinanceMovement, FinanceNode, FinancePayable, FinanceProblem, FinanceSummary, FinanceWorkRow, ServiceOption, WorkRow };
