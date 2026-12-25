'use client';

import { useMemo, useState } from 'react';
import { useApi, usePanel, Loadable, PageHead } from '../ui.js';
import type { FinanceDeal, FinanceMovement, FinanceNode, FinancePayable, FinanceProblem, FinanceSummary } from '../types.js';
import {
  DealDialog,
  DistributeDialog,
  EditNodeDialog,
  ExpenseDialog,
  IncomeDialog,
  NodeDialog,
  PaymentDialog,
  RefundDialog,
  ReverseDialog,
  TransferDialog,
} from './muhasebe/dialoglar.js';
import { AddPayableDialog, EditDealDialog, EditPayableDialog } from './muhasebe/duzenle.js';
import { FlowDetails, FlowGraph } from './muhasebe/akis.js';
import {
  DealsTab,
  Monthly,
  MovementTab,
  PayablesTab,
  RangeControls,
  WorkProfitability,
} from './muhasebe/tablolar.js';
import { dayText, money } from '../format.js';
import { currentMonthRange, rangeFor, TABS } from './muhasebe/model.js';
import type { CatalogResponse, DialogName, LibraryWorksResponse, RangePreset, TabKey } from './muhasebe/model.js';
import './muhasebe.css';

type DialogTarget = {
  node?: FinanceNode;
  movement?: FinanceMovement;
  payableId?: string;
  deal?: FinanceDeal;
  payable?: FinancePayable;
};

export default function MuhasebeScreen() {
  const { notify } = usePanel();
  const initial = currentMonthRange();
  const [preset, setPreset] = useState<RangePreset>('this-month');
  const [customFrom, setCustomFrom] = useState(initial.from);
  const [customTo, setCustomTo] = useState(initial.to);
  const range = useMemo(
    () => rangeFor(preset, customFrom, customTo),
    [preset, customFrom, customTo],
  );
  const [tab, setTab] = useState<TabKey>('flow');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [addedNodeIds, setAddedNodeIds] = useState<string[]>([]);
  const [dialog, setDialog] = useState<DialogName>(null);
  const [dialogNode, setDialogNode] = useState<FinanceNode | null>(null);
  const [dialogMovement, setDialogMovement] = useState<FinanceMovement | null>(null);
  const [dialogPayableId, setDialogPayableId] = useState<string | null>(null);
  const [dialogDeal, setDialogDeal] = useState<FinanceDeal | null>(null);
  const [dialogPayable, setDialogPayable] = useState<FinancePayable | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const summaryPath = `/api/finance/summary?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
  const summary = useApi<FinanceSummary>(summaryPath);
  const needsDeals = tab === 'deals' || dialog === 'income' || dialog === 'refund';
  const needsPayables = tab === 'payables' || dialog === 'payment';
  const deals = useApi<{ canEdit: boolean; deals: FinanceDeal[] }>(needsDeals ? '/api/finance/deals' : null);
  const payables = useApi<{ canEdit: boolean; payables: FinancePayable[] }>(needsPayables ? '/api/finance/payables' : null);
  const catalog = useApi<CatalogResponse>(dialog === 'deal' || dialog === 'edit-deal' ? '/api/works/catalog' : null);
  const libraryWorks = useApi<LibraryWorksResponse>(dialog === 'deal' || dialog === 'add-payable' ? '/api/library-works' : null);
  const team = useApi<{ members: { id: string; displayName: string; role: string; status: string }[] }>(dialog === 'add-payable' ? '/api/team' : null);
  const canEdit = summary.data?.canEdit === true;
  const data = summary.data;

  const openDialog = (name: Exclude<DialogName, null>, target: DialogTarget = {}) => {
    setDialogNode(target.node ?? null);
    setDialogMovement(target.movement ?? null);
    setDialogPayableId(target.payableId ?? null);
    setDialogDeal(target.deal ?? null);
    setDialogPayable(target.payable ?? null);
    setDialog(name);
  };

  const closeDialog = () => {
    setDialog(null);
    setDialogNode(null);
    setDialogMovement(null);
    setDialogPayableId(null);
    setDialogDeal(null);
    setDialogPayable(null);
  };

  const reloadAll = () => {
    summary.reload();
    deals.reload();
    payables.reload();
    catalog.reload();
    libraryWorks.reload();
    setRefreshKey((value) => value + 1);
  };

  const changed = (message: string) => {
    closeDialog();
    notify(message);
    reloadAll();
  };

  const nodeAdded = (message: string, node: FinanceNode) => {
    setAddedNodeIds((old) => [...old, node.id]);
    setCollapsed((old) => {
      const next = new Set(old);
      let parentId = node.parentId;
      while (parentId) {
        next.delete(parentId);
        parentId = data?.nodes.find((item) => item.id === parentId)?.parentId ?? null;
      }
      return next;
    });
    setSelectedId(node.id);
    changed(message);
  };

  const problemClick = (problem: FinanceProblem) => {
    if (problem.nodeId) {
      setTab('flow');
      setSelectedId(problem.nodeId);
      return;
    }
    if (problem.dealId) {
      setTab('deals');
      return;
    }
    if (problem.payableId) {
      setTab('payables');
      return;
    }
    if (problem.workId) setTab('works');
  };

  const toggle = (id: string) => {
    setCollapsed((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (summary.loading) {
    return (
      <div className="muhasebe">
        <PageHead title="Muhasebe" text="Gelir, kasa, havuz ve gider akışını tek yerde izle." />
        <Loadable loading error="" onRetry={summary.reload} />
      </div>
    );
  }
  if (summary.error) {
    return (
      <div className="muhasebe">
        <PageHead title="Muhasebe" text="Gelir, kasa, havuz ve gider akışını tek yerde izle." />
        <Loadable loading={false} error={summary.error} onRetry={summary.reload} />
      </div>
    );
  }
  if (!data) return null;

  const totals = data.totals;
  return (
    <div className="muhasebe">
      <PageHead title="Muhasebe" text="Ne geldi, nerede duruyor, kime gitti.">
        <div className="finance-actions">
          {canEdit ? <>
            <button type="button" className="dg ana" onClick={() => openDialog('income')}>Gelir kaydet</button>
            <button type="button" className="dg" onClick={() => openDialog('expense')}>Gider kaydet</button>
            <button type="button" className="dg" onClick={() => openDialog('deal')}>Anlaşma ekle</button>
            <button type="button" className="dg" onClick={() => openDialog('payment')}>Editöre ödeme</button>
            <button type="button" className="dg" onClick={() => openDialog('add-payable')}>Editör alacağı ekle</button>
          </> : null}
        </div>
      </PageHead>

      <div className="finance-toolbar">
        <RangeControls preset={preset} setPreset={setPreset} from={customFrom} to={customTo} setFrom={setCustomFrom} setTo={setCustomTo} />
        <div className="finance-actions">
          {canEdit ? <>
            <button type="button" className="dg" onClick={() => openDialog('transfer')}>Para taşı</button>
            <button type="button" className="dg" onClick={() => openDialog('distribute')}>Havuzlara dağıt</button>
            <button type="button" className="dg" onClick={() => openDialog('refund')}>İade hesapla</button>
          </> : null}
        </div>
      </div>

      <p className="finance-note">{canEdit ? 'Burası kayıt defteridir; parayı bankadan ayrıca gönderirsin.' : 'Muhasebenin tamamını görebilirsin. Kayıtları yalnız yönetici değiştirir.'}</p>
      <section className="finance-totals" aria-label="Muhasebe özeti">
        <div className="finance-total"><span>Kasada</span><strong>{money(totals.cashKurus)}</strong><small>Tüm zamanların bakiyesi</small></div>
        <div className="finance-total"><span>Havuzlarda</span><strong>{money(totals.poolKurus)}</strong><small>Tüm zamanların bakiyesi</small></div>
        <div className="finance-total"><span>Alacak</span><strong>{money(totals.receivableKurus)}</strong><small>Seçili aralık</small></div>
        <div className="finance-total"><span>Borç</span><strong>{money(totals.payableKurus)}</strong><small>Seçili aralık</small></div>
      </section>
      <p className="finance-sentence">{dayText(data.from, true)} – {dayText(data.to, true)} arasında {money(totals.incomeKurus)} gelir, {money(totals.expenseKurus)} gider kaydedildi. Net sonuç: <span className={totals.netKurus < 0 ? 'finance-status overdue' : 'finance-status paid'}>{money(totals.netKurus)}</span></p>

      {data.problems.length ? (
        <section className="finance-problems" aria-labelledby="finance-problems-title">
          <h2 id="finance-problems-title">Dikkat isteyenler</h2>
          {data.problems.map((problem) => (
            <button type="button" className={`finance-problem ${problem.severity === 'critical' ? 'critical' : ''}`} key={`${problem.code}-${problem.nodeId}-${problem.dealId}-${problem.payableId}`} onClick={() => problemClick(problem)}>
              <span className="finance-problem-mark">!</span><span><strong>{problem.title}</strong><p>{problem.detail}</p></span><span className="para">{money(problem.amountKurus)}</span>
            </button>
          ))}
        </section>
      ) : null}

      <nav className="finance-tabs" role="tablist" aria-label="Muhasebe sekmeleri">
        {TABS.map((item) => <button type="button" role="tab" key={item.key} aria-selected={tab === item.key} onClick={() => setTab(item.key)}>{item.label}</button>)}
      </nav>
      <section className="finance-tab-panel" role="tabpanel">
        {tab === 'flow' ? <div className="finance-flow-layout"><FlowGraph summary={data} selectedId={selectedId} onSelect={setSelectedId} collapsed={collapsed} pinnedIds={addedNodeIds} onToggle={toggle} canEdit={canEdit} onIncome={() => openDialog('income')} /><FlowDetails onDeleted={reloadAll} onClose={() => setSelectedId(null)} key={`${selectedId ?? 'none'}-${refreshKey}`} summary={data} selectedId={selectedId} canEdit={canEdit} onEdit={(node) => openDialog('edit-node', { node })} onAddNode={(node) => openDialog('add-node', { node })} onTransfer={() => openDialog('transfer')} /></div> : null}
        {tab === 'movements' ? <MovementTab onDeleted={reloadAll} key={`${range.from}-${range.to}-${refreshKey}`} range={range} canEdit={canEdit} onReverse={(movement) => openDialog('reverse', { movement })} /> : null}
        {tab === 'deals' ? <DealsTab onDeleted={reloadAll} data={deals.data} loading={deals.loading} error={deals.error} onRetry={deals.reload} canEdit={canEdit} onEdit={(deal) => openDialog('edit-deal', { deal })} /> : null}
        {tab === 'payables' ? <PayablesTab onDeleted={reloadAll} data={payables.data} loading={payables.loading} error={payables.error} onRetry={payables.reload} canEdit={canEdit} onPay={(payable) => openDialog('payment', { payableId: payable.id })} onEdit={(payable) => openDialog('edit-payable', { payable })} /> : null}
        {tab === 'works' ? <WorkProfitability rows={data.works} /> : null}
        {tab === 'monthly' ? <Monthly summary={data} /> : null}
      </section>

      {dialog === 'income' ? <IncomeDialog nodes={data.nodes} deals={deals.data?.deals ?? []} dealsLoading={deals.loading} dealsError={deals.error} onRetryDeals={deals.reload} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'expense' ? <ExpenseDialog nodes={data.nodes} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'transfer' ? <TransferDialog nodes={data.nodes} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'distribute' ? <DistributeDialog nodes={data.nodes} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'payment' ? <PaymentDialog nodes={data.nodes} payables={payables.data?.payables ?? []} payablesLoading={payables.loading} payablesError={payables.error} onRetryPayables={payables.reload} initialPayableId={dialogPayableId} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'deal' ? <DealDialog works={libraryWorks.data?.works ?? []} worksLoading={libraryWorks.loading} worksError={libraryWorks.error} onRetryWorks={libraryWorks.reload} services={catalog.data?.services ?? []} servicesLoading={catalog.loading} servicesError={catalog.error} onRetryServices={catalog.reload} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'refund' ? <RefundDialog nodes={data.nodes} deals={deals.data?.deals ?? []} dealsLoading={deals.loading} dealsError={deals.error} onRetryDeals={deals.reload} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'edit-deal' && dialogDeal ? <EditDealDialog deal={dialogDeal} services={catalog.data?.services ?? []} servicesLoading={catalog.loading} servicesError={catalog.error} onRetryServices={catalog.reload} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'edit-payable' && dialogPayable ? <EditPayableDialog payable={dialogPayable} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'add-payable' ? <AddPayableDialog editors={(team.data?.members ?? []).filter((member) => member.status === 'active' && member.role !== 'admin')} works={libraryWorks.data?.works ?? []} loading={team.loading || libraryWorks.loading} loadError={team.error || libraryWorks.error} onRetry={() => { team.reload(); libraryWorks.reload(); }} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'add-node' && dialogNode ? <NodeDialog parent={dialogNode} onClose={closeDialog} onSuccess={nodeAdded} /> : null}
      {dialog === 'edit-node' && dialogNode ? <EditNodeDialog node={dialogNode} onClose={closeDialog} onSuccess={changed} /> : null}
      {dialog === 'reverse' && dialogMovement ? <ReverseDialog movement={dialogMovement} onClose={closeDialog} onSuccess={changed} /> : null}
    </div>
  );
}
