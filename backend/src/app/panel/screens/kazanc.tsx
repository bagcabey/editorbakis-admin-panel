'use client';

import { useMemo } from 'react';
import { dayText, money } from '../format.js';
import { Badge, Empty, Loadable, PageHead, useApi } from '../ui.js';
import type { FinancePayable, MyFinance } from '../types.js';
import '../kazanc.css';

const PAYABLE_STATUS: Record<FinancePayable['status'], { label: string; tone: '' | 'gec' | 'tes' | 'yok' }> = {
  planned: { label: 'Planlandı', tone: 'yok' },
  earned: { label: 'Hak edildi', tone: '' },
  paid: { label: 'Ödendi', tone: 'tes' },
  cancelled: { label: 'İptal edildi', tone: 'gec' },
};

function PayableRow({ payable }: { payable: MyFinance['payables'][number] }) {
  const status = PAYABLE_STATUS[payable.status];
  const displayName = payable.workTitle ?? (payable.description || 'İş belirtilmemiş');
  return <li className="kazanc-row">
    <div className="kazanc-row-main">
      <strong>{displayName}</strong>
      {payable.workTitle ? <span className="silik">{payable.description}</span> : null}
    </div>
    <div className="kazanc-row-detail"><span className="para">{money(payable.amountKurus)}</span><Badge tone={status.tone}>{status.label}</Badge></div>
    <div className="kazanc-row-meta">
      <span>{payable.paidKurus > 0 ? `${money(payable.paidKurus)} ödendi` : 'Henüz ödeme yok'}</span>
      <span>{payable.dueOn ? `Ödeme tarihi: ${dayText(payable.dueOn, true)}` : 'Ödeme tarihi belirtilmedi'}</span>
    </div>
  </li>;
}

export default function KazancScreen() {
  const state = useApi<MyFinance>('/api/finance/mine');
  const data = state.data;
  const payableCount = useMemo(() => data?.payables.length ?? 0, [data]);
  return <>
    <PageHead title="Kazancım" text="Hak edişlerini ve aldığın ödemeleri buradan takip edersin." />
    <Loadable loading={state.loading} error={state.error} onRetry={state.reload} />
    {!state.loading && !state.error && data ? <div className="kazanc-page">
      <section className="kazanc-ozet" aria-label="Kazanç özeti">
        <article className="kutu kazanc-metrik"><span>Ödenecek</span><strong className="para">{money(data.dueKurus)}</strong><small>Hak edilmiş, henüz ödenmemiş</small></article>
        <article className="kutu kazanc-metrik"><span>Bugüne kadar ödenen</span><strong className="para">{money(data.paidKurus)}</strong><small>Hesabına geçen toplam</small></article>
        <article className="kutu kazanc-metrik"><span>Süren işlerden beklenen</span><strong className="para">{money(data.plannedKurus)}</strong><small>Planlanmış hak ediş</small></article>
      </section>

      <div className="kazanc-columns">
        <section className="kutu kazanc-section">
          <div className="kazanc-section-head"><div><h2>İş bazında kazanç</h2><p className="silik">{payableCount ? `${payableCount} kayıt` : 'Henüz hak ediş kaydı yok.'}</p></div></div>
          {data.payables.length ? <ul className="kazanc-list">{data.payables.map((payable) => <PayableRow key={payable.id} payable={payable} />)}</ul> : <Empty>İş tamamlandıkça hak edişlerin burada görünür.</Empty>}
        </section>

        <section className="kutu kazanc-section">
          <div className="kazanc-section-head"><div><h2>Ödeme geçmişi</h2><p className="silik">Hesabına yapılan ödemeler.</p></div></div>
          {data.payments.length ? <ul className="kazanc-list kazanc-payment-list">{data.payments.map((payment) => <li className="kazanc-row" key={payment.id}>
            <div className="kazanc-row-main"><strong className="para">{money(payment.amountKurus)}</strong><span>{payment.note || 'Ödeme'}</span></div>
            <span className="kazanc-payment-date">{dayText(payment.occurredOn, true)}</span>
          </li>)}</ul> : <Empty>Ödeme yapıldığında geçmiş burada görünür.</Empty>}
        </section>
      </div>
    </div> : null}
  </>;
}
