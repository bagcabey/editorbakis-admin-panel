'use client';

import { useState, type FormEvent } from 'react';
import { api, errorText } from '../../api.js';
import { money, parseMoney, todayIso } from '../../format.js';
import type { FinanceDeal, FinancePayable } from '../../types.js';
import { Field, FinanceDialog } from './dialoglar.js';
import { inputMoney, type DealDialogData, type DialogProps } from './model.js';

type Row = { key: string; id: string | null; dueOn: string; amount: string; paidKurus: number };
type DealStatus = FinanceDeal['status'];

type EditDealProps = DialogProps
  & Pick<DealDialogData, 'services' | 'servicesLoading' | 'servicesError' | 'onRetryServices'>
  & { deal: FinanceDeal };

export function EditDealDialog({ deal, services, servicesLoading, servicesError, onRetryServices, onClose, onSuccess }: EditDealProps) {
  const [clientName, setClientName] = useState(deal.clientName);
  const [description, setDescription] = useState(deal.description ?? '');
  const [serviceCode, setServiceCode] = useState(deal.serviceCode ?? '');
  const [agreedOn, setAgreedOn] = useState(deal.agreedOn.slice(0, 10));
  const [status, setStatus] = useState<DealStatus>(deal.status);
  const [rows, setRows] = useState<Row[]>(() => deal.installments.map((item) => ({
    key: item.id, id: item.id, dueOn: item.dueOn.slice(0, 10), amount: inputMoney(item.amountKurus), paidKurus: item.paidKurus,
  })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const total = rows.reduce((sum, row) => sum + (parseMoney(row.amount) ?? 0), 0);
  const change = (key: string, patch: Partial<Row>) => setRows((old) => old.map((row) => row.key === key ? { ...row, ...patch } : row));
  const knownService = services.some((service) => service.code === serviceCode);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const installments = rows.map((row) => ({ ...(row.id ? { id: row.id } : {}), dueOn: row.dueOn, amountKurus: parseMoney(row.amount) ?? 0 }));
    if (!clientName.trim() || !agreedOn || !installments.length || installments.some((item) => !item.dueOn || item.amountKurus <= 0)) {
      setError('Müşteriyi, anlaşma gününü ve her taksidin tarihiyle tutarını doldur.');
      return;
    }
    const planChanged = installments.length !== deal.installments.length || installments.some((item, index) => {
      const before = deal.installments[index];
      return !before || item.id !== before.id || item.dueOn !== before.dueOn.slice(0, 10) || item.amountKurus !== before.amountKurus;
    });
    setBusy(true);
    setError('');
    void api(`/api/finance/deals/${deal.id}`, 'PATCH', {
      version: deal.version,
      clientName: clientName.trim(),
      serviceCode: serviceCode || null,
      description: description.trim(),
      agreedOn,
      status,
      ...(planChanged ? { installments } : {}),
    }).then(() => onSuccess(status === 'cancelled' && deal.status !== 'cancelled' ? 'Anlaşma iptal edildi.' : 'Anlaşma güncellendi.'))
      .catch((caught: unknown) => { setError(errorText(caught)); setBusy(false); });
  };

  return (
    <FinanceDialog title="Anlaşmayı düzenle" submitLabel="Değişiklikleri kaydet" busy={busy} error={error} onClose={onClose} onSubmit={submit}>
      <div className="finance-inline">
        <Field label="Müşteri"><input value={clientName} onChange={(event) => setClientName(event.target.value)} required /></Field>
        <Field label="Anlaşma günü"><input type="date" value={agreedOn} onChange={(event) => setAgreedOn(event.target.value)} required /></Field>
      </div>
      <div className="finance-inline">
        <Field label="Hizmet">
          <select value={serviceCode} onChange={(event) => setServiceCode(event.target.value)} disabled={servicesLoading || Boolean(servicesError)}>
            <option value="">Hizmet seçilmedi</option>
            {serviceCode && !knownService ? <option value={serviceCode}>Şu anki hizmet</option> : null}
            {services.map((service) => <option key={service.code} value={service.code}>{service.name}</option>)}
          </select>
        </Field>
        <Field label="Durum">
          <select value={status} onChange={(event) => setStatus(event.target.value as DealStatus)}>
            <option value="active">Sürüyor</option>
            <option value="closed">Kapandı</option>
            <option value="cancelled">İptal edildi</option>
          </select>
        </Field>
      </div>
      {servicesError ? <p className="finance-error-inline">{servicesError} <button type="button" className="dg" onClick={onRetryServices}>Hizmetleri yeniden dene</button></p> : null}
      {status === 'cancelled' && deal.receivedKurus > 0 ? (
        <p role="note">Bu anlaşmadan {money(deal.receivedKurus)} alındı. İptal parayı geri göndermez; iade edeceksen “İade” işlemini ayrıca kaydet.</p>
      ) : null}
      <Field label="Açıklama"><textarea value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
      <div>
        <strong>Taksitler</strong>
        {rows.map((row, index) => {
          const locked = row.paidKurus > 0;
          return (
            <div className="finance-edit-row" key={row.key}>
              <Field label={`${index + 1}. vade`}><input type="date" value={row.dueOn} disabled={locked} onChange={(event) => change(row.key, { dueOn: event.target.value })} required /></Field>
              <Field label="Tutar"><input value={row.amount} inputMode="decimal" disabled={locked} onChange={(event) => change(row.key, { amount: event.target.value })} required /></Field>
              {locked ? null : <button type="button" className="dg" aria-label={`${index + 1}. taksidi sil`} disabled={rows.length === 1} onClick={() => setRows((old) => old.filter((item) => item.key !== row.key))}>Sil</button>}
              {locked ? <small className="silik">{money(row.paidKurus)} alındı, bu taksit kilitli.</small> : null}
            </div>
          );
        })}
        <button type="button" className="dg" disabled={rows.length >= 24} onClick={() => setRows((old) => [...old, { key: crypto.randomUUID(), id: null, dueOn: todayIso(), amount: '', paidKurus: 0 }])}>Taksit ekle</button>
        <p className="finance-edit-total"><span>Yeni toplam</span><span>{money(total)}</span></p>
      </div>
    </FinanceDialog>
  );
}

export function EditPayableDialog({ payable, onClose, onSuccess }: DialogProps & { payable: FinancePayable }) {
  const [amount, setAmount] = useState(inputMoney(payable.amountKurus));
  const [dueOn, setDueOn] = useState(payable.dueOn?.slice(0, 10) ?? '');
  const [description, setDescription] = useState(payable.description ?? '');
  const [cancel, setCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const amountKurus = parseMoney(amount);
    if (!cancel && (amountKurus === null || amountKurus <= 0)) { setError('Tutarı 1.500,00 biçiminde yaz.'); return; }
    if (!cancel && amountKurus !== null && amountKurus < payable.paidKurus) { setError(`Tutar, ödenmiş ${money(payable.paidKurus)} altına inemez.`); return; }
    setBusy(true);
    setError('');
    void api(`/api/finance/payables/${payable.id}`, 'PATCH', cancel
      ? { version: payable.version, status: 'cancelled' }
      : { version: payable.version, amountKurus, dueOn: dueOn || null, description: description.trim() })
      .then(() => onSuccess(cancel ? 'Ödenecek kaydı iptal edildi.' : 'Ödenecek kaydı güncellendi.'))
      .catch((caught: unknown) => { setError(errorText(caught)); setBusy(false); });
  };

  return (
    <FinanceDialog title={`${payable.editorName}: ödeneceği düzenle`} submitLabel={cancel ? 'Kaydı iptal et' : 'Değişiklikleri kaydet'} busy={busy} error={error} onClose={onClose} onSubmit={submit}>
      <div className="finance-inline">
        <Field label="Tutar"><input value={amount} inputMode="decimal" disabled={cancel} onChange={(event) => setAmount(event.target.value)} required /></Field>
        <Field label="Ödeme günü"><input type="date" value={dueOn} disabled={cancel} onChange={(event) => setDueOn(event.target.value)} /></Field>
      </div>
      <Field label="Açıklama"><textarea value={description} disabled={cancel} onChange={(event) => setDescription(event.target.value)} /></Field>
      {payable.paidKurus > 0
        ? <p className="silik">{money(payable.paidKurus)} ödendi. Ödeme yapılmış kayıt iptal edilemez.</p>
        : <Field label="Kayıt"><select value={cancel ? 'cancel' : 'keep'} onChange={(event) => setCancel(event.target.value === 'cancel')}><option value="keep">Geçerli kalsın</option><option value="cancel">İptal et, editöre ödenmeyecek</option></select></Field>}
    </FinanceDialog>
  );
}

export function AddPayableDialog({ editors, works, loading, loadError, onRetry, onClose, onSuccess }: DialogProps & { editors: { id: string; displayName: string }[]; works: { id: string; title: string }[]; loading: boolean; loadError: string; onRetry: () => void }) {
  const [editorId, setEditorId] = useState('');
  const [workId, setWorkId] = useState('');
  const [amount, setAmount] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const amountKurus = parseMoney(amount);
    if (!editorId) { setError('Editörü seç.'); return; }
    if (amountKurus === null || amountKurus <= 0) { setError('Tutarı 1.500,00 biçiminde yaz.'); return; }
    setBusy(true);
    setError('');
    void api('/api/finance/payables', 'POST', { editorId, workId: workId || null, amountKurus, dueOn: dueOn || null, description: description.trim() })
      .then(() => onSuccess('Editör alacağı eklendi.'))
      .catch((caught: unknown) => { setError(errorText(caught)); setBusy(false); });
  };

  return (
    <FinanceDialog title="Editör alacağı ekle" submitLabel="Alacağı ekle" busy={busy} error={error} onClose={onClose} onSubmit={submit}>
      {loadError ? <div className="uyari" role="alert"><p>{loadError}</p><button type="button" className="dg" onClick={onRetry}>Yeniden dene</button></div> : null}
      <Field label="Editör"><select value={editorId} disabled={loading} onChange={(event) => setEditorId(event.target.value)} required><option value="">{loading ? 'Yükleniyor…' : 'Seç'}</option>{editors.map((editor) => <option key={editor.id} value={editor.id}>{editor.displayName}</option>)}</select></Field>
      <Field label="Eser (isteğe bağlı)"><select value={workId} disabled={loading} onChange={(event) => setWorkId(event.target.value)}><option value="">Bir esere bağlı değil</option>{works.map((work) => <option key={work.id} value={work.id}>{work.title}</option>)}</select></Field>
      <div className="finance-inline">
        <Field label="Tutar"><input value={amount} inputMode="decimal" onChange={(event) => setAmount(event.target.value)} required /></Field>
        <Field label="Ödeme günü"><input type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} /></Field>
      </div>
      <Field label="Açıklama"><textarea value={description} onChange={(event) => setDescription(event.target.value)} required /></Field>
    </FinanceDialog>
  );
}
