'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, errorText } from '../../api.js';
import { dayText, money, parseMoney, todayIso } from '../../format.js';
import { Dialog, Loadable } from '../../ui.js';
import type { FinanceDeal, FinanceMovement, FinanceNode, FinancePayable } from '../../types.js';
import { addMonthsClamped } from './yerlesim.js';
import {
  activeLeaves,
  defaultEditorPaymentSink,
  INSTALLMENT_LABEL,
  inputMoney,
  isOpenPayable,
  nodeOptionLabel,
  otherIncomeSource,
  remaining,
  shareBasisPoints,
  sourceForService,
  type DealDialogData,
  type DialogProps,
} from './model.js';

export function Field({ label, children, help }: { label: string; children: ReactNode; help?: string }) {
  return (
    <label>
      <span>{label}</span>
      {children}
      {help ? <small className="silik">{help}</small> : null}
    </label>
  );
}

function DialogStatus({
  title,
  loading,
  error,
  onRetry,
  onClose,
}: {
  title: string;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="finance-dialog-state">
        <Loadable loading={loading} error={error} onRetry={onRetry} />
      </div>
    </Dialog>
  );
}

export function FinanceDialog({
  title,
  submitLabel,
  busy,
  error,
  footerHint,
  onClose,
  onSubmit,
  children,
  wide = false,
}: {
  title: string;
  submitLabel: string;
  busy: boolean;
  error: string;
  footerHint?: string;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog title={title} onClose={onClose} wide={wide}>
      <form className="finance-form" onSubmit={onSubmit}>
        <div className="pg">
          {children}
          {error ? <p className="finance-error" role="alert">{error}</p> : null}
        </div>
        <div className="pa">
          <p>{footerHint ?? 'Kaydettikten sonra özet yenilenir.'}</p>
          <button type="submit" className="dg ana" disabled={busy}>
            {busy ? 'Kaydediliyor…' : submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function NodeOption({ node, nodes }: { node: FinanceNode; nodes: FinanceNode[] }) {
  return <option value={node.id}>{nodeOptionLabel(node, nodes)}</option>;
}

function useIdempotencyKey(): () => string {
  const ref = useRef<string | null>(null);
  return () => {
    if (!ref.current) ref.current = crypto.randomUUID();
    return ref.current;
  };
}

type IncomeDialogProps = DialogProps & {
  nodes: FinanceNode[];
  deals: FinanceDeal[];
  dealsLoading: boolean;
  dealsError: string;
  onRetryDeals: () => void;
};

export function IncomeDialog(props: IncomeDialogProps) {
  if (props.dealsLoading || props.dealsError) {
    return (
      <DialogStatus
        title="Gelir kaydet"
        loading={props.dealsLoading}
        error={props.dealsError}
        onRetry={props.onRetryDeals}
        onClose={props.onClose}
      />
    );
  }
  return <IncomeForm {...props} />;
}

function IncomeForm({ nodes, deals, ...props }: IncomeDialogProps) {
  const sources = activeLeaves(nodes, ['source']);
  const cash = activeLeaves(nodes, ['cash']);
  const firstDeal = deals[0];
  const firstInstallment = firstDeal?.installments.find((item) => item.status !== 'paid');
  const [incomeType, setIncomeType] = useState<'deal' | 'other'>(firstDeal ? 'deal' : 'other');
  const [fromId, setFromId] = useState(firstDeal ? sourceForService(sources, firstDeal.serviceCode) : otherIncomeSource(sources));
  const [toId, setToId] = useState(cash[0]?.id ?? '');
  const [dealId, setDealId] = useState(firstDeal?.id ?? '');
  const [installmentId, setInstallmentId] = useState(firstInstallment?.id ?? '');
  const [amount, setAmount] = useState(
    firstInstallment ? inputMoney(remaining(firstInstallment.amountKurus, firstInstallment.paidKurus)) : '',
  );
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useIdempotencyKey();
  const deal = deals.find((item) => item.id === dealId) ?? null;
  const installments = deal?.installments ?? [];

  const selectDeal = (nextDealId: string) => {
    const nextDeal = deals.find((item) => item.id === nextDealId);
    const nextInstallment = nextDeal?.installments.find((item) => item.status !== 'paid');
    setDealId(nextDealId);
    setFromId(sourceForService(sources, nextDeal?.serviceCode));
    setInstallmentId(nextInstallment?.id ?? '');
    setAmount(nextInstallment ? inputMoney(remaining(nextInstallment.amountKurus, nextInstallment.paidKurus)) : '');
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const amountKurus = parseMoney(amount);
    const dealModeInvalid = incomeType === 'deal' && (!deal || !installmentId);
    if (!fromId || !toId || amountKurus === null || amountKurus <= 0 || dealModeInvalid) {
      setError(incomeType === 'deal'
        ? 'Gelir dalı, kasa, anlaşma, taksit ve geçerli bir tutar seç.'
        : 'Gelir dalı, kasa ve geçerli bir tutar seç.');
      return;
    }
    setBusy(true);
    setError('');
    void api('/api/finance/movements', 'POST', {
      kind: 'income',
      fromId,
      toId,
      amountKurus,
      occurredOn,
      note,
      workId: incomeType === 'deal' ? deal?.workId ?? null : null,
      installmentId: incomeType === 'deal' ? installmentId : null,
      idempotencyKey: key(),
    }).then(() => props.onSuccess('Gelir kaydı oluşturuldu.'))
      .catch((caught: unknown) => {
        setError(errorText(caught));
        setBusy(false);
      });
  };

  return (
    <FinanceDialog
      title="Gelir kaydet"
      submitLabel="Geliri kaydet"
      busy={busy}
      error={error}
      onClose={props.onClose}
      onSubmit={submit}
    >
      <fieldset className="finance-choice-group">
        <legend>Gelir türü</legend>
        <label className="finance-choice">
          <input
            type="radio"
            name="income-type"
            checked={incomeType === 'deal'}
            onChange={() => {
              setIncomeType('deal');
              if (!dealId && firstDeal) selectDeal(firstDeal.id);
            }}
            disabled={!deals.length}
          />
          <span>Bir anlaşmaya bağlı</span>
        </label>
        <label className="finance-choice">
          <input
            type="radio"
            name="income-type"
            checked={incomeType === 'other'}
            onChange={() => {
              setIncomeType('other');
              setFromId(otherIncomeSource(sources));
              setDealId('');
              setInstallmentId('');
              setAmount('');
            }}
          />
          <span>Diğer gelir</span>
        </label>
      </fieldset>

      <div className="finance-inline">
        <Field label="Gelir dalı">
          <select value={fromId} onChange={(event) => setFromId(event.target.value)} required>
            <option value="">Gelir dalı seç</option>
            {sources.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
          </select>
        </Field>
        <Field label="Hangi kasaya">
          <select value={toId} onChange={(event) => setToId(event.target.value)} required>
            {cash.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
          </select>
        </Field>
      </div>

      {incomeType === 'deal' ? (
        <>
          <Field label="Anlaşma">
            <select value={dealId} onChange={(event) => selectDeal(event.target.value)} required>
              {deals.map((item) => (
                <option key={item.id} value={item.id}>{item.clientName}, {item.workTitle ?? item.description}</option>
              ))}
            </select>
          </Field>
          <Field label="Taksit">
            <select
              value={installmentId}
              onChange={(event) => {
                const next = installments.find((item) => item.id === event.target.value);
                setInstallmentId(event.target.value);
                if (next) setAmount(inputMoney(remaining(next.amountKurus, next.paidKurus)));
              }}
              required
            >
              {installments.map((item) => (
                <option key={item.id} value={item.id}>
                  {dayText(item.dueOn)}, {money(item.amountKurus)}, {INSTALLMENT_LABEL[item.status]}
                </option>
              ))}
            </select>
          </Field>
        </>
      ) : (
        <p className="finance-help">Bu kayıt bir anlaşmaya ya da taksite bağlanmadan gelir olarak tutulur.</p>
      )}

      <div className="finance-inline">
        <Field label="Tutar">
          <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" required />
          {incomeType === 'deal' ? (
            <small className="silik">
              Taksitten kalan: {deal && installmentId
                ? money(remaining(
                  installments.find((item) => item.id === installmentId)?.amountKurus ?? 0,
                  installments.find((item) => item.id === installmentId)?.paidKurus ?? 0,
                ))
                : '—'}
            </small>
          ) : null}
        </Field>
        <Field label="Kayıt günü">
          <input type="date" value={occurredOn} onChange={(event) => setOccurredOn(event.target.value)} required />
        </Field>
      </div>
      <Field label="Not (istersen)">
        <textarea value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
    </FinanceDialog>
  );
}

export function ExpenseDialog({ nodes, ...props }: DialogProps & { nodes: FinanceNode[] }) {
  const sources = activeLeaves(nodes, ['cash', 'pool']);
  const sinks = activeLeaves(nodes, ['sink']);
  const [fromId, setFromId] = useState(sources[0]?.id ?? '');
  const [toId, setToId] = useState(sinks[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useIdempotencyKey();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const amountKurus = parseMoney(amount);
    if (!fromId || !toId || amountKurus === null || amountKurus <= 0) {
      setError('Kaynak, gider dalı ve geçerli tutar zorunlu.');
      return;
    }
    setBusy(true);
    setError('');
    void api('/api/finance/movements', 'POST', {
      kind: 'expense', fromId, toId, amountKurus, occurredOn, note, idempotencyKey: key(),
    }).then(() => props.onSuccess('Gider kaydı oluşturuldu.'))
      .catch((caught: unknown) => {
        setError(errorText(caught));
        setBusy(false);
      });
  };

  return (
    <FinanceDialog title="Gider kaydet" submitLabel="Gideri kaydet" busy={busy} error={error} onClose={props.onClose} onSubmit={submit}>
      <div className="finance-inline">
        <Field label="Nereden">
          <select value={fromId} onChange={(event) => setFromId(event.target.value)} required>
            {sources.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
          </select>
        </Field>
        <Field label="Hangi gider dalı">
          <select value={toId} onChange={(event) => setToId(event.target.value)} required>
            {sinks.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
          </select>
        </Field>
      </div>
      <div className="finance-inline">
        <Field label="Tutar"><input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" required /></Field>
        <Field label="Kayıt günü"><input type="date" value={occurredOn} onChange={(event) => setOccurredOn(event.target.value)} required /></Field>
      </div>
      <Field label="Not (istersen)"><textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
    </FinanceDialog>
  );
}

export function TransferDialog({ nodes, ...props }: DialogProps & { nodes: FinanceNode[] }) {
  const options = activeLeaves(nodes, ['cash', 'pool']);
  const [fromId, setFromId] = useState(options[0]?.id ?? '');
  const [toId, setToId] = useState(options[1]?.id ?? options[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useIdempotencyKey();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const amountKurus = parseMoney(amount);
    if (!fromId || !toId || fromId === toId || amountKurus === null || amountKurus <= 0) {
      setError('Farklı bir kaynak ve hedef ile geçerli bir tutar seç.');
      return;
    }
    setBusy(true);
    setError('');
    void api('/api/finance/movements', 'POST', {
      kind: 'transfer', fromId, toId, amountKurus, occurredOn, note, idempotencyKey: key(),
    }).then(() => props.onSuccess('Para taşıma kaydı oluşturuldu.'))
      .catch((caught: unknown) => {
        setError(errorText(caught));
        setBusy(false);
      });
  };

  return (
    <FinanceDialog title="Para taşı" submitLabel="Para taşımayı kaydet" busy={busy} error={error} onClose={props.onClose} onSubmit={submit} footerHint="Bu ekran yalnızca kayıt tutar; para bankada ayrıca gönderilir.">
      <div className="finance-inline">
        <Field label="Nereden">
          <select value={fromId} onChange={(event) => setFromId(event.target.value)} required>
            {options.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
          </select>
        </Field>
        <Field label="Nereye">
          <select value={toId} onChange={(event) => setToId(event.target.value)} required>
            {options.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
          </select>
        </Field>
      </div>
      <div className="finance-inline">
        <Field label="Tutar"><input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" required /></Field>
        <Field label="Kayıt günü"><input type="date" value={occurredOn} onChange={(event) => setOccurredOn(event.target.value)} required /></Field>
      </div>
      <Field label="Not (istersen)"><textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
    </FinanceDialog>
  );
}

function allocationPreview(amountKurus: number, pools: FinanceNode[]): { node: FinanceNode; amount: number }[] {
  const withShare = pools.filter((node) => node.shareBp !== null && node.shareBp > 0);
  if (!withShare.length) return [];
  const totalShare = withShare.reduce((sum, node) => sum + (node.shareBp ?? 0), 0);
  let allocated = 0;
  const result = withShare.map((node) => {
    const amount = Math.floor(amountKurus * (node.shareBp ?? 0) / totalShare);
    allocated += amount;
    return { node, amount };
  });
  if (result.length) result[result.length - 1]!.amount += amountKurus - allocated;
  return result;
}

export function DistributeDialog({ nodes, ...props }: DialogProps & { nodes: FinanceNode[] }) {
  const cash = activeLeaves(nodes, ['cash']);
  const pools = activeLeaves(nodes, ['pool']);
  const [cashNodeId, setCashNodeId] = useState(cash[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useIdempotencyKey();
  const amountKurus = parseMoney(amount) ?? 0;
  const preview = allocationPreview(amountKurus, pools);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (!cashNodeId || amountKurus <= 0 || !preview.length) {
      setError('Kasa, geçerli tutar ve payı tanımlı en az bir havuz gerekli.');
      return;
    }
    setBusy(true);
    setError('');
    void api('/api/finance/distribute', 'POST', {
      cashNodeId, amountKurus, occurredOn, idempotencyKey: key(),
    }).then(() => props.onSuccess('Tutar havuzlara dağıtıldı.'))
      .catch((caught: unknown) => {
        setError(errorText(caught));
        setBusy(false);
      });
  };

  return (
    <FinanceDialog title="Havuzlara dağıt" submitLabel="Dağıtımı kaydet" busy={busy} error={error} onClose={props.onClose} onSubmit={submit}>
      <p>Havuz payları oranlarına göre kuruş kuruş hesaplanır. Son havuz kalan kuruşu alır.</p>
      <Field label="Kasadan">
        <select value={cashNodeId} onChange={(event) => setCashNodeId(event.target.value)} required>
          {cash.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
        </select>
      </Field>
      <div className="finance-inline">
        <Field label="Tutar"><input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" required /></Field>
        <Field label="Kayıt günü"><input type="date" value={occurredOn} onChange={(event) => setOccurredOn(event.target.value)} required /></Field>
      </div>
      <div className="finance-preview">
        <strong>Kuruş önizlemesi</strong>
        {preview.length ? (
          <ul>
            {preview.map((item) => (
              <li key={item.node.id}>
                <span>{item.node.name}, %{((item.node.shareBp ?? 0) / 100).toLocaleString('tr-TR')}</span>
                <strong>{money(item.amount)}</strong>
              </li>
            ))}
          </ul>
        ) : <p className="silik">Tutarı yazınca pay dağılımı burada görünür.</p>}
      </div>
    </FinanceDialog>
  );
}

type PaymentDialogProps = DialogProps & {
  nodes: FinanceNode[];
  payables: FinancePayable[];
  payablesLoading: boolean;
  payablesError: string;
  onRetryPayables: () => void;
  initialPayableId: string | null;
};

export function PaymentDialog(props: PaymentDialogProps) {
  if (props.payablesLoading || props.payablesError) {
    return (
      <DialogStatus
        title="Editöre ödeme kaydet"
        loading={props.payablesLoading}
        error={props.payablesError}
        onRetry={props.onRetryPayables}
        onClose={props.onClose}
      />
    );
  }
  return <PaymentForm {...props} />;
}

function PaymentForm({ nodes, payables, initialPayableId, ...props }: PaymentDialogProps) {
  const cash = activeLeaves(nodes, ['cash']);
  const sinks = activeLeaves(nodes, ['sink']);
  const open = payables.filter(isOpenPayable);
  const startingPayable = open.find((item) => item.id === initialPayableId) ?? open[0];
  const defaultSink = defaultEditorPaymentSink(sinks);
  const [payableId, setPayableId] = useState(startingPayable?.id ?? '');
  const [fromId, setFromId] = useState(cash[0]?.id ?? '');
  const [toId, setToId] = useState(defaultSink?.id ?? '');
  const [amount, setAmount] = useState(
    startingPayable ? inputMoney(remaining(startingPayable.amountKurus, startingPayable.paidKurus)) : '',
  );
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useIdempotencyKey();
  const payable = open.find((item) => item.id === payableId);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const amountKurus = parseMoney(amount);
    if (!payable || !fromId || !toId || amountKurus === null || amountKurus <= 0) {
      setError('Ödenecek editör, kasa ve geçerli bir tutar seç.');
      return;
    }
    setBusy(true);
    setError('');
    void api('/api/finance/movements', 'POST', {
      kind: 'expense', fromId, toId, amountKurus, occurredOn, note,
      editorId: payable.editorId,
      payableId: payable.id,
      workId: payable.workId,
      idempotencyKey: key(),
    }).then(() => props.onSuccess('Editör ödeme kaydı oluşturuldu.'))
      .catch((caught: unknown) => {
        setError(errorText(caught));
        setBusy(false);
      });
  };

  return (
    <FinanceDialog title="Editöre ödeme kaydet" submitLabel="Ödemeyi kaydet" busy={busy} error={error} onClose={props.onClose} onSubmit={submit} footerHint="Bu ekran yalnızca kayıt tutar; para bankada ayrıca gönderilir.">
      {!open.length ? <p className="not">Ödenmeyi bekleyen editör kaydı yok.</p> : null}
      <Field label="Editör ödemesi">
        <select
          value={payableId}
          onChange={(event) => {
            const next = open.find((item) => item.id === event.target.value);
            setPayableId(event.target.value);
            setAmount(next ? inputMoney(remaining(next.amountKurus, next.paidKurus)) : '');
          }}
          required
        >
          {open.map((item) => (
            <option key={item.id} value={item.id}>
              {item.editorName}, {item.workTitle ? `${item.workTitle}, ` : ''}{item.description}, kalan {money(remaining(item.amountKurus, item.paidKurus))}
            </option>
          ))}
        </select>
      </Field>
      <div className="finance-inline">
        <Field label="Nereden">
          <select value={fromId} onChange={(event) => setFromId(event.target.value)} required>
            {cash.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
          </select>
        </Field>
        <Field label="Editör ödemeleri gider dalı">
          <select value={toId} onChange={(event) => setToId(event.target.value)} required>
            {sinks.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
          </select>
        </Field>
      </div>
      <div className="finance-inline">
        <Field label="Tutar"><input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" required /></Field>
        <Field label="Kayıt günü"><input type="date" value={occurredOn} onChange={(event) => setOccurredOn(event.target.value)} required /></Field>
      </div>
      <Field label="Not (istersen)"><textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
    </FinanceDialog>
  );
}

export function DealDialog({
  works,
  worksLoading,
  worksError,
  onRetryWorks,
  services,
  servicesLoading,
  servicesError,
  onRetryServices,
  ...props
}: DialogProps & DealDialogData) {
  const [clientName, setClientName] = useState('');
  const [description, setDescription] = useState('');
  const [workId, setWorkId] = useState('');
  const [serviceCode, setServiceCode] = useState('');
  const [total, setTotal] = useState('');
  const [agreedOn, setAgreedOn] = useState(todayIso());
  const [plan, setPlan] = useState<'single' | 'half' | 'equal'>('single');
  const [firstDueOn, setFirstDueOn] = useState(todayIso());
  const [secondDueOn, setSecondDueOn] = useState(todayIso());
  const [count, setCount] = useState('3');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (serviceCode && !services.some((service) => service.code === serviceCode)) setServiceCode('');
  }, [serviceCode, services]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const totalKurus = parseMoney(total);
    const numberOfInstallments = Number(count);
    if (
      !clientName.trim()
      || !description.trim()
      || !serviceCode
      || totalKurus === null
      || totalKurus <= 0
      || !firstDueOn
      || (plan === 'half' && !secondDueOn)
      || (plan === 'equal' && (!Number.isInteger(numberOfInstallments) || numberOfInstallments < 2 || numberOfInstallments > 24))
    ) {
      setError('Müşteri, hizmet, açıklama, tutar ve taksit planını eksiksiz doldur.');
      return;
    }

    const installments: { dueOn: string; amountKurus: number }[] = [];
    if (plan === 'single') installments.push({ dueOn: firstDueOn, amountKurus: totalKurus });
    if (plan === 'half') {
      const first = Math.floor(totalKurus / 2);
      installments.push(
        { dueOn: firstDueOn, amountKurus: first },
        { dueOn: secondDueOn, amountKurus: totalKurus - first },
      );
    }
    if (plan === 'equal') {
      const base = Math.floor(totalKurus / numberOfInstallments);
      for (let index = 0; index < numberOfInstallments; index += 1) {
        installments.push({
          dueOn: addMonthsClamped(firstDueOn, index),
          amountKurus: index === numberOfInstallments - 1
            ? totalKurus - base * (numberOfInstallments - 1)
            : base,
        });
      }
    }

    setBusy(true);
    setError('');
    void api('/api/finance/deals', 'POST', {
      workId: workId || null,
      clientName: clientName.trim(),
      serviceCode,
      description: description.trim(),
      totalKurus,
      agreedOn,
      installments,
    }).then(() => props.onSuccess('Anlaşma eklendi.'))
      .catch((caught: unknown) => {
        setError(errorText(caught));
        setBusy(false);
      });
  };

  return (
    <FinanceDialog title="Anlaşma ekle" submitLabel="Anlaşmayı ekle" busy={busy} error={error} onClose={props.onClose} onSubmit={submit}>
      <div className="finance-inline">
        <Field label="Müşteri"><input value={clientName} onChange={(event) => setClientName(event.target.value)} required /></Field>
        <Field label="Anlaşma günü"><input type="date" value={agreedOn} onChange={(event) => setAgreedOn(event.target.value)} required /></Field>
      </div>
      <Field label="Hizmet">
        <select value={serviceCode} onChange={(event) => setServiceCode(event.target.value)} disabled={servicesLoading || Boolean(servicesError)} required>
          <option value="">{servicesLoading ? 'Hizmetler yükleniyor…' : servicesError ? 'Hizmetler alınamadı' : 'Hizmet seç'}</option>
          {services.map((service) => <option key={service.code} value={service.code}>{service.name}</option>)}
        </select>
        {servicesError ? <><small className="finance-error-inline">{servicesError}</small><button type="button" className="dg" onClick={onRetryServices}>Hizmetleri yeniden dene</button></> : null}
      </Field>
      <Field label="Eser (istersen)">
        <select value={workId} onChange={(event) => setWorkId(event.target.value)} disabled={worksLoading}>
          <option value="">Eser seçilmedi</option>
          {works.map((work) => <option key={work.id} value={work.id}>{work.title}</option>)}
        </select>
        {worksLoading ? <small className="silik">Eserler yükleniyor…</small> : null}
        {worksError ? <><small className="finance-error-inline">{worksError}</small><button type="button" className="dg" onClick={onRetryWorks}>Eserleri yeniden dene</button></> : null}
        {!worksLoading && !worksError && !works.length ? <small className="silik">Henüz eser kaydı yok.</small> : null}
      </Field>
      <Field label="Açıklama"><textarea value={description} onChange={(event) => setDescription(event.target.value)} required /></Field>
      <Field label="Toplam ücret"><input value={total} onChange={(event) => setTotal(event.target.value)} inputMode="decimal" required /></Field>
      <div className="finance-deal-plan">
        <strong>Taksit planı</strong>
        <select aria-label="Taksit planı" value={plan} onChange={(event) => setPlan(event.target.value as 'single' | 'half' | 'equal')}>
          <option value="single">Tek seferde</option>
          <option value="half">Yarısı başta, yarısı teslimde</option>
          <option value="equal">Eşit taksit</option>
        </select>
        <div className="finance-inline">
          <Field label={plan === 'half' ? 'Başlangıç vadesi' : 'İlk vade'}>
            <input type="date" value={firstDueOn} onChange={(event) => setFirstDueOn(event.target.value)} required />
          </Field>
          {plan === 'half' ? (
            <Field label="Teslim vadesi"><input type="date" value={secondDueOn} onChange={(event) => setSecondDueOn(event.target.value)} required /></Field>
          ) : null}
          {plan === 'equal' ? (
            <Field label="Kaç taksit"><input type="number" min="2" max="24" value={count} onChange={(event) => setCount(event.target.value)} required /></Field>
          ) : null}
        </div>
      </div>
    </FinanceDialog>
  );
}

type RefundDialogProps = DialogProps & {
  nodes: FinanceNode[];
  deals: FinanceDeal[];
  dealsLoading: boolean;
  dealsError: string;
  onRetryDeals: () => void;
};

export function RefundDialog(props: RefundDialogProps) {
  if (props.dealsLoading || props.dealsError) {
    return <DialogStatus title="İade hesapla" loading={props.dealsLoading} error={props.dealsError} onRetry={props.onRetryDeals} onClose={props.onClose} />;
  }
  return <RefundForm {...props} />;
}

function RefundForm({ nodes, deals, ...props }: RefundDialogProps) {
  const cash = activeLeaves(nodes, ['cash']);
  const sources = activeLeaves(nodes, ['source']);
  const [dealId, setDealId] = useState(deals[0]?.id ?? '');
  const [fromId, setFromId] = useState(cash[0]?.id ?? '');
  const [toId, setToId] = useState(sourceForService(sources, deals[0]?.serviceCode));
  const [completed, setCompleted] = useState('0');
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useIdempotencyKey();
  const deal = deals.find((item) => item.id === dealId);
  const paid = deal?.receivedKurus ?? 0;
  const completion = Math.max(0, Math.min(100, Number(completed) || 0));
  const refund = Math.round(paid * (1 - completion / 100));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (!deal || !fromId || !toId || refund <= 0) {
      setError('Anlaşma, kasa, kaynak ve hesaplanabilir ödenen tutar gerekli.');
      return;
    }
    setBusy(true);
    setError('');
    void api('/api/finance/movements', 'POST', {
      kind: 'refund',
      fromId,
      toId,
      amountKurus: refund,
      occurredOn,
      note: `İade, ${deal.clientName}${note ? `, ${note}` : ''}`,
      workId: deal.workId,
      idempotencyKey: key(),
    }).then(() => props.onSuccess('İade kaydı oluşturuldu.'))
      .catch((caught: unknown) => {
        setError(errorText(caught));
        setBusy(false);
      });
  };

  return (
    <FinanceDialog title="İade hesapla" submitLabel="İadeyi kaydet" busy={busy} error={error} onClose={props.onClose} onSubmit={submit} footerHint="İade kaydı açılır; para bankada ayrıca gönderilir.">
      <Field label="Anlaşma">
        <select
          value={dealId}
          onChange={(event) => {
            setDealId(event.target.value);
            setToId(sourceForService(sources, deals.find((item) => item.id === event.target.value)?.serviceCode));
          }}
          required
        >
          {deals.map((item) => <option key={item.id} value={item.id}>{item.clientName}, ödenen {money(item.receivedKurus)}</option>)}
        </select>
      </Field>
      <div className="finance-inline">
        <Field label="Ödenen tutar"><input value={money(paid)} readOnly /></Field>
        <Field label="Tamamlanan oran (%)"><input type="number" min="0" max="100" step="1" value={completed} onChange={(event) => setCompleted(event.target.value)} required /></Field>
      </div>
      <p className="finance-refund-result">Hesaplanan iade: {money(refund)}. İş başlamadan tamamı, başladıysa tamamlanmayan oran iade edilir.</p>
      <div className="finance-inline">
        <Field label="Kasadan">
          <select value={fromId} onChange={(event) => setFromId(event.target.value)} required>
            {cash.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
          </select>
        </Field>
        <Field label="Düşülecek gelir dalı">
          <select value={toId} onChange={(event) => setToId(event.target.value)} required>
            <option value="">Gelir dalı seç</option>
            {sources.map((node) => <NodeOption key={node.id} node={node} nodes={nodes} />)}
          </select>
        </Field>
      </div>
      <Field label="Not (istersen)"><textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
    </FinanceDialog>
  );
}

export function NodeDialog({ parent, ...props }: Omit<DialogProps, 'onSuccess'> & { parent: FinanceNode; onSuccess: (message: string, node: FinanceNode) => void }) {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [share, setShare] = useState('');
  const [plan, setPlan] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canHaveShare = parent.kind === 'pool';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const monthlyPlanKurus = plan.trim() ? parseMoney(plan) : null;
    const shareBp = canHaveShare && share.trim() ? shareBasisPoints(share) : null;
    if (!name.trim() || (plan.trim() && monthlyPlanKurus === null) || (canHaveShare && share.trim() && shareBp === null)) {
      setError('Dal adı zorunlu; tutar ve havuz payı geçerli olmalı.');
      return;
    }
    setBusy(true);
    setError('');
    void api<{ node: FinanceNode }>('/api/finance/nodes', 'POST', {
      parentId: parent.id,
      name: name.trim(),
      note: note.trim(),
      shareBp,
      monthlyPlanKurus,
    }).then(({ node }) => props.onSuccess('Alt dal eklendi.', node))
      .catch((caught: unknown) => {
        setError(errorText(caught));
        setBusy(false);
      });
  };

  return (
    <FinanceDialog title="Dal ekle" submitLabel="Alt dalı ekle" busy={busy} error={error} onClose={props.onClose} onSubmit={submit}>
      <p>Yeni dal, seçtiğin düğümün altında açılır.</p>
      <Field label="Ad"><input value={name} onChange={(event) => setName(event.target.value)} required /></Field>
      <Field label="Not (istersen)"><textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <div className="finance-inline">
        <Field label="Aylık plan"><input value={plan} onChange={(event) => setPlan(event.target.value)} inputMode="decimal" placeholder="Örn. 10.000" /></Field>
        {canHaveShare ? <Field label="Havuz payı (%)"><input value={share} onChange={(event) => setShare(event.target.value)} inputMode="decimal" placeholder="Örn. 25" /></Field> : null}
      </div>
    </FinanceDialog>
  );
}

export function EditNodeDialog({ node, ...props }: DialogProps & { node: FinanceNode }) {
  const [name, setName] = useState(node.name);
  const [note, setNote] = useState(node.note);
  const [active, setActive] = useState(node.active);
  const [share, setShare] = useState(node.shareBp === null ? '' : String(node.shareBp / 100).replace('.', ','));
  const [plan, setPlan] = useState(node.monthlyPlanKurus === null ? '' : inputMoney(node.monthlyPlanKurus));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canHaveShare = node.kind === 'pool';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const monthlyPlanKurus = plan.trim() ? parseMoney(plan) : null;
    const shareBp = canHaveShare && share.trim() ? shareBasisPoints(share) : null;
    if (!name.trim() || (plan.trim() && monthlyPlanKurus === null) || (canHaveShare && share.trim() && shareBp === null)) {
      setError('Dal adı zorunlu; tutar ve havuz payı geçerli olmalı.');
      return;
    }
    setBusy(true);
    setError('');
    void api(`/api/finance/nodes/${encodeURIComponent(node.id)}`, 'PATCH', {
      version: node.version,
      name: name.trim(),
      note: note.trim(),
      active,
      shareBp,
      monthlyPlanKurus,
    }).then(() => props.onSuccess('Dal güncellendi.'))
      .catch((caught: unknown) => {
        setError(errorText(caught));
        setBusy(false);
      });
  };

  return (
    <FinanceDialog title="Dal düzenle" submitLabel="Değişiklikleri kaydet" busy={busy} error={error} onClose={props.onClose} onSubmit={submit}>
      <Field label="Ad"><input value={name} onChange={(event) => setName(event.target.value)} required /></Field>
      <Field label="Not (istersen)"><textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <label className="finance-check"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /><span>Bu dal açık ve kaydedilebilir</span></label>
      <div className="finance-inline">
        <Field label="Aylık plan"><input value={plan} onChange={(event) => setPlan(event.target.value)} inputMode="decimal" /></Field>
        {canHaveShare ? <Field label="Havuz payı (%)"><input value={share} onChange={(event) => setShare(event.target.value)} inputMode="decimal" /></Field> : null}
      </div>
    </FinanceDialog>
  );
}

export function ReverseDialog({ movement, ...props }: DialogProps & { movement: FinanceMovement }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (!note.trim()) {
      setError('Ters kaydın nedenini yaz.');
      return;
    }
    setBusy(true);
    setError('');
    void api(`/api/finance/movements/${encodeURIComponent(movement.id)}/reverse`, 'POST', { note: note.trim() })
      .then(() => props.onSuccess('Ters kayıt açıldı.'))
      .catch((caught: unknown) => {
        setError(errorText(caught));
        setBusy(false);
      });
  };

  return (
    <FinanceDialog title="Ters kayıt aç" submitLabel="Ters kaydı aç" busy={busy} error={error} onClose={props.onClose} onSubmit={submit}>
      <p>{dayText(movement.occurredOn)} tarihli hareket {money(movement.amountKurus)} olarak terslenecek.</p>
      <Field label="Neden"><textarea value={note} onChange={(event) => setNote(event.target.value)} required /></Field>
    </FinanceDialog>
  );
}
