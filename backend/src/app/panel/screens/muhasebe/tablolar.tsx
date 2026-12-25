'use client';

import { useEffect, useState } from 'react';
import { api, errorText } from '../../api.js';
import { dayText, money } from '../../format.js';
import { Sil } from '../../sil.js';
import { Loadable, useApi } from '../../ui.js';
import type { FinanceDeal, FinanceMovement, FinancePayable, FinanceSummary, FinanceWorkRow } from '../../types.js';
import {
  DEAL_LABEL,
  INSTALLMENT_LABEL,
  MOVEMENT_LABEL,
  PAYABLE_LABEL,
  formatMonth,
  type DateRange,
  type MovementsResponse,
  type RangePreset,
} from './model.js';

export function MovementTab({
  range,
  canEdit,
  onReverse,
  onDeleted,
}: {
  range: DateRange;
  canEdit: boolean;
  onReverse: (movement: FinanceMovement) => void;
  onDeleted: () => void;
}) {
  const path = `/api/finance/movements?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
  const result = useApi<MovementsResponse>(path);
  const [rows, setRows] = useState<FinanceMovement[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreError, setMoreError] = useState('');

  useEffect(() => {
    if (!result.data) return;
    setRows(result.data.movements);
    setNextCursor(result.data.nextCursor);
    setMoreError('');
  }, [result.data]);

  const loadMore = () => {
    if (!nextCursor || moreLoading) return;
    setMoreLoading(true);
    setMoreError('');
    void api<MovementsResponse>(`${path}&cursor=${encodeURIComponent(nextCursor)}`)
      .then((data) => {
        setRows((old) => [...old, ...data.movements]);
        setNextCursor(data.nextCursor);
      })
      .catch((caught: unknown) => setMoreError(errorText(caught)))
      .finally(() => setMoreLoading(false));
  };

  if (result.loading) return <Loadable loading error="" onRetry={result.reload} />;
  if (result.error) return <Loadable loading={false} error={result.error} onRetry={result.reload} />;
  if (!rows.length) {
    return <div className="finance-empty"><strong>Bu aralıkta hareket yok.</strong><p>Gelir, gider ya da para taşıma kaydı oluşturunca burada görünür.</p></div>;
  }

  return (
    <>
      <div className="finance-table-wrap" tabIndex={0} role="region" aria-label="Para hareketleri tablosu">
        <table className="finance-table finance-movements">
          <thead>
            <tr>
              <th>Gün</th><th>Tür</th><th>Akış</th><th className="para">Tutar</th><th>Bağlantı</th>
              {canEdit ? <th>İşlem</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((movement) => (
              <tr key={movement.id}>
                <td>{dayText(movement.occurredOn)}</td>
                <td>{MOVEMENT_LABEL[movement.kind]}</td>
                <td>{movement.fromName} → {movement.toName}</td>
                <td className="para">{money(movement.amountKurus)}</td>
                <td>{(movement.workTitle ?? movement.editorName ?? movement.note) || '—'}</td>
                {canEdit ? (
                  <td className="finance-table-action">
                    {movement.reversesId ? <span className="finance-status">Ters kayıt</span> : null}
                    {!movement.reversesId && movement.reversedById ? <span className="finance-status">Ters kaydı var</span> : null}
                    {!movement.reversesId && !movement.reversedById ? <button type="button" className="dg" onClick={() => onReverse(movement)}>Ters kayıt aç</button> : null}{' '}
                    <Sil kind="movement" id={movement.id} name={`${dayText(movement.occurredOn)}, ${money(movement.amountKurus)}`} onDone={onDeleted} />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {moreError ? <p className="finance-error" role="alert">{moreError}</p> : null}
      {nextCursor ? <div className="finance-pager"><button type="button" className="dg" onClick={loadMore} disabled={moreLoading}>{moreLoading ? 'Yükleniyor…' : 'Daha fazla hareket'}</button></div> : null}
    </>
  );
}

export function DealsTab({ data, loading, error, onRetry, canEdit, onEdit, onDeleted }: { data: { deals: FinanceDeal[] } | null; loading: boolean; error: string; onRetry: () => void; canEdit: boolean; onEdit: (deal: FinanceDeal) => void; onDeleted: () => void }) {
  if (loading) return <Loadable loading error="" onRetry={onRetry} />;
  if (error) return <Loadable loading={false} error={error} onRetry={onRetry} />;
  if (!data?.deals.length) return <div className="finance-empty"><strong>Henüz anlaşma yok.</strong><p>İlk anlaşmayı eklediğinde taksit planı ve tahsilat durumu burada görünür.</p></div>;

  return (
    <div className="finance-deal-list">
      {data.deals.map((deal) => (
        <article className="finance-deal" key={deal.id}>
          <div>
            <h3>{deal.clientName}</h3>
            <p>{deal.workTitle ?? deal.description}, {dayText(deal.agreedOn, true)}</p>
            <div className="finance-deal-actions">
            <span className={`finance-status ${deal.status}`}>{DEAL_LABEL[deal.status]}</span>
            {canEdit ? <button type="button" className="dg finance-edit" onClick={() => onEdit(deal)}>Anlaşmayı düzenle</button> : null}
            <Sil kind="deal" id={deal.id} name={deal.clientName} onDone={onDeleted} />
            </div>
          </div>
          <strong>{money(deal.receivedKurus)} / {money(deal.totalKurus)}</strong>
          <div className="finance-installments">
            {deal.installments.map((item) => (
              <div className="finance-installment" key={item.id}>
                <span>{dayText(item.dueOn)}, {INSTALLMENT_LABEL[item.status]}</span>
                <strong>{money(item.paidKurus)} / {money(item.amountKurus)}</strong>
              </div>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}

export function PayablesTab({
  data,
  loading,
  error,
  onRetry,
  canEdit,
  onPay,
  onEdit,
  onDeleted,
}: {
  data: { canEdit: boolean; payables: FinancePayable[] } | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
  canEdit: boolean;
  onPay: (payable: FinancePayable) => void;
  onEdit: (payable: FinancePayable) => void;
  onDeleted: () => void;
}) {
  if (loading) return <Loadable loading error="" onRetry={onRetry} />;
  if (error) return <Loadable loading={false} error={error} onRetry={onRetry} />;
  if (!data?.payables.length) return <div className="finance-empty"><strong>Henüz editör ödemesi yok.</strong><p>Görev ücretleri burada plan, hak ediş ve ödeme olarak izlenir.</p></div>;

  return (
    <div className="finance-payable-list">
      {data.payables.map((payable) => (
        <article className="finance-payable" key={payable.id}>
          <div><strong>{payable.editorName}</strong><p>{payable.description}{payable.workTitle ? `, ${payable.workTitle}` : ''}</p></div>
          <strong>{money(payable.paidKurus)} / {money(payable.amountKurus)}</strong>
          <span className={`finance-status ${payable.status}`}>{PAYABLE_LABEL[payable.status]}</span>
          {canEdit ? (
            <div className="finance-payable-actions">
              {payable.status !== 'paid' && payable.status !== 'cancelled' ? <>
                <button type="button" className="dg ana" onClick={() => onPay(payable)}>Ödeme kaydet</button>
                <button type="button" className="dg" onClick={() => onEdit(payable)}>Düzenle</button>
              </> : null}
              <Sil kind="payable" id={payable.id} name={`${payable.editorName}, ${money(payable.amountKurus)}`} onDone={onDeleted} />
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}

export function WorkProfitability({ rows }: { rows: FinanceWorkRow[] }) {
  if (!rows.length) return <div className="finance-empty"><strong>Henüz eser kârlılığı yok.</strong><p>Anlaşmalar ve giderler eserlerle ilişkilendirildikçe kârlılık burada hesaplanır.</p></div>;
  return (
    <div className="finance-table-wrap" tabIndex={0} role="region" aria-label="Eser kârlılığı tablosu">
      <p className="finance-table-note">Bu tablo seçili tarih aralığını değil, eserin tüm zamanlarını gösterir.</p>
      <table className="finance-table">
        <thead><tr><th>Eser</th><th className="para">Anlaşılan</th><th className="para">Alınan</th><th className="para">Editör maliyeti</th><th className="para">Diğer gider</th><th className="para">Kâr</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.workId}><td>{row.title}</td><td className="para">{money(row.agreedKurus)}</td><td className="para">{money(row.receivedKurus)}</td><td className="para">{money(row.editorCostKurus)}</td><td className="para">{money(row.otherCostKurus)}</td><td className="para"><strong>{money(row.profitKurus)}</strong></td></tr>)}</tbody>
      </table>
    </div>
  );
}

function MonthlyChart({ summary }: { summary: FinanceSummary }) {
  const [tooltipKey, setTooltipKey] = useState<string | null>(null);
  const [tableVisible, setTableVisible] = useState(false);
  const max = Math.max(1, ...summary.monthly.flatMap((item) => [item.incomeKurus, item.expenseKurus]));
  const showTooltip = (key: string) => setTooltipKey(key);

  return (
    <>
      <div className="finance-bars-card">
        <div className="finance-chart-toolbar">
          <div className="finance-legend" aria-label="Grafik göstergesi">
            <span><i className="finance-swatch income" aria-hidden="true" />Gelir</span>
            <span><i className="finance-swatch expense" aria-hidden="true" />Gider</span>
          </div>
          <button type="button" className="dg" onClick={() => setTableVisible((value) => !value)}>{tableVisible ? 'Grafiği göster' : 'Tablo olarak gör'}</button>
        </div>
        {!tableVisible ? (
          <div className="finance-bars" aria-label="Aylık gelir ve gider grafiği">
            {summary.monthly.map((item) => (
              <div className="finance-bar-group" key={item.month}>
                <div className="finance-bar-pair">
                  {(['income', 'expense'] as const).map((series) => {
                    const value = series === 'income' ? item.incomeKurus : item.expenseKurus;
                    const key = `${item.month}-${series}`;
                    const highest = value > 0 && value === max;
                    return (
                      <button
                        type="button"
                        className={`finance-bar ${series} ${value === 0 ? 'is-zero' : ''}`}
                        aria-label={`${formatMonth(item.month)} ${series === 'income' ? 'gelir' : 'gider'}: ${money(value)}`}
                        title={`${formatMonth(item.month)}, ${series === 'income' ? 'Gelir' : 'Gider'}: ${money(value)}`}
                        onMouseEnter={() => showTooltip(key)}
                        onFocus={() => showTooltip(key)}
                        onMouseLeave={() => setTooltipKey(null)}
                        onBlur={() => setTooltipKey(null)}
                        key={series}
                      >
                        <span className="finance-bar-fill" style={{ height: `${(value / max) * 100}%` }}>{highest ? <span>{money(value)}</span> : null}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="finance-bar-label">{formatMonth(item.month)}</span>
                {tooltipKey?.startsWith(`${item.month}-`) ? (
                  <p className="finance-chart-tooltip" role="status">
                    {tooltipKey.endsWith('income') ? 'Gelir' : 'Gider'}: {money(tooltipKey.endsWith('income') ? item.incomeKurus : item.expenseKurus)}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
        <p className="finance-chart-caption">Tek eksen kullanılır; ayrıntıyı çubuğun üzerine gelip ya da Tab ile odaklanarak görebilirsin.</p>
      </div>
      {tableVisible ? <MonthlyTable summary={summary} /> : null}
      {!tableVisible ? <MonthlyTable summary={summary} visuallyHidden /> : null}
    </>
  );
}

function MonthlyTable({ summary, visuallyHidden = false }: { summary: FinanceSummary; visuallyHidden?: boolean }) {
  return (
    <div className={`finance-table-wrap ${visuallyHidden ? 'finance-sr-only' : ''}`} {...(visuallyHidden ? {} : { tabIndex: 0, role: 'region', 'aria-label': 'Aylık gelir ve gider tablosu' })}>
      <table className="finance-table">
        <thead><tr><th>Ay</th><th className="para">Gelir</th><th className="para">Gider</th><th className="para">Net</th></tr></thead>
        <tbody>{summary.monthly.map((item) => <tr key={item.month}><td>{formatMonth(item.month)}</td><td className="para">{money(item.incomeKurus)}</td><td className="para">{money(item.expenseKurus)}</td><td className="para"><strong>{money(item.incomeKurus - item.expenseKurus)}</strong></td></tr>)}</tbody>
      </table>
    </div>
  );
}

export function Monthly({ summary }: { summary: FinanceSummary }) {
  if (!summary.monthly.length) return <div className="finance-empty"><strong>Aylık veri yok.</strong><p>Gelir ve gider kaydı oluşunca aynı eksende karşılaştırmalı görünür.</p></div>;
  return <MonthlyChart summary={summary} />;
}

export function RangeControls({ preset, setPreset, from, to, setFrom, setTo }: { preset: RangePreset; setPreset: (value: RangePreset) => void; from: string; to: string; setFrom: (value: string) => void; setTo: (value: string) => void }) {
  return (
    <div className="finance-range">
      <label><span>Aralık</span><select value={preset} onChange={(event) => setPreset(event.target.value as RangePreset)}><option value="this-month">Bu ay</option><option value="last-month">Geçen ay</option><option value="this-year">Bu yıl</option><option value="custom">Özel</option></select></label>
      {preset === 'custom' ? <><label><span>Başlangıç</span><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label><span>Bitiş</span><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label></> : null}
    </div>
  );
}
