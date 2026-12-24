'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, errorText } from '../api.js';
import { dayText, genreName, parseMoney, todayIso } from '../format.js';
import { Avatar, Dialog, Empty, Loadable, useApi } from '../ui.js';
import type { BoardTask, BoardWork, Expertise, ExpertiseResponse, InterestLevel } from '../types.js';

type GorevVerDialogProps = {
  work: BoardWork;
  task?: BoardTask;
  editorId?: string;
  serviceCode?: string;
  onClose: () => void;
  onDone: () => void;
};

const interestText: Record<InterestLevel | 'missing', string> = {
  wants: 'Özellikle ister',
  open: 'Olur',
  no: 'İstemez',
  missing: 'Belirtmemiş',
};

const interestOf = <T extends { code: string; level: InterestLevel }>(items: T[], code: string | null): string =>
  interestText[items.find((item) => item.code === code)?.level ?? 'missing'];

const editorSort = (left: Expertise, right: Expertise): number =>
  left.displayName.localeCompare(right.displayName, 'tr', { sensitivity: 'base' });

export function GorevVerDialog({ work, task, editorId, serviceCode, onClose, onDone }: GorevVerDialogProps) {
  const expertise = useApi<ExpertiseResponse>('/api/expertise');
  const [selectedEditor, setSelectedEditor] = useState(editorId ?? task?.editorId ?? '');
  const [selectedService, setSelectedService] = useState(serviceCode ?? task?.serviceCode ?? '');
  const [dueOn, setDueOn] = useState(task?.dueOn ?? '');
  const [note, setNote] = useState(task?.note ?? '');
  const [fee, setFee] = useState('');
  const [expandedEditor, setExpandedEditor] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);

  useEffect(() => {
    if (!selectedService && expertise.data?.services[0]) setSelectedService(expertise.data.services[0].code);
  }, [expertise.data, selectedService]);

  const editors = useMemo(() => [...(expertise.data?.editors ?? [])].sort(editorSort), [expertise.data?.editors]);
  const today = todayIso();
  const minimumDate = task?.dueOn && task.dueOn < today ? task.dueOn : today;
  const selectedServiceName = expertise.data?.services.find((item) => item.code === selectedService)?.name ?? task?.serviceName ?? 'Hizmet seçilmedi';

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setFormError('');
    if (!selectedService) { setFormError('Önce hangi hizmetin yapılacağını seç.'); return; }
    if (!task && !expertise.data?.services.some((service) => service.code === selectedService)) { setFormError('Geçerli bir hizmet seç.'); return; }
    if (!selectedEditor) { setFormError('Görevi yapacak kişiyi seç.'); return; }
    if (!editors.some((editor) => editor.editorId === selectedEditor)) { setFormError('Seçtiğin editör artık listede değil. Listeyi yenileyip yeniden dene.'); return; }
    if (!dueOn) { setFormError('Teslim tarihini seç.'); return; }
    const feeKurus = fee.trim() ? parseMoney(fee) : null;
    if (fee.trim() && feeKurus === null) { setFormError('Ücreti 1.500,00 biçiminde yaz.'); return; }

    setBusy(true);
    try {
      if (task) {
        await api<{ task: BoardTask }>(`/api/board/${encodeURIComponent(task.id)}`, 'PATCH', {
          action: 'update', version: task.version, editorId: selectedEditor, dueOn, note,
        });
      } else {
        await api<{ task: BoardTask }>('/api/assignments', 'POST', {
          workId: work.id, serviceCode: selectedService, editorId: selectedEditor, dueOn, note,
          feeKurus: feeKurus ?? null,
        });
      }
      onDone();
    } catch (caught: unknown) {
      setFormError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  const cancelTask = async () => {
    if (!task || busy) return;
    setBusy(true);
    setFormError('');
    try {
      await api<{ task: BoardTask }>(`/api/board/${encodeURIComponent(task.id)}`, 'PATCH', { action: 'cancel', version: task.version });
      onDone();
    } catch (caught: unknown) {
      setFormError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return <Dialog title={task ? 'Görevi değiştir' : 'Görev ver'} wide={false} onClose={onClose}>
    <Loadable loading={expertise.loading} error={expertise.error} onRetry={expertise.reload} />
    {expertise.data ? <form className="pg" onSubmit={(event) => { void submit(event); }}>
      <fieldset>
        <legend>1. Hangi hizmet?</legend>
        <select aria-label="Hangi hizmet" value={selectedService} disabled={Boolean(task)} onChange={(event) => setSelectedService(event.target.value)}>
          <option value="">Hizmet seç</option>
          {expertise.data.services.map((service) => <option key={service.code} value={service.code}>{service.name}</option>)}
        </select>
        {task ? <p className="silik">Bu görevde hizmet değiştirilemez: {selectedServiceName}</p> : null}
      </fieldset>

      <fieldset>
        <legend>2. Kime?</legend>
        {editors.length ? <div className="kay" aria-label="Editör seçimi">
          {editors.map((editor) => {
            const serviceInterest = interestOf(editor.services, selectedService || null);
            const genreInterest = interestOf(editor.genres, work.genre);
            const expanded = expandedEditor === editor.editorId;
            return <div className="sc gorev-kisi" key={editor.editorId} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: '1 1 230px', minWidth: 0, cursor: 'pointer' }}>
                <input type="radio" name="editorId" value={editor.editorId} checked={selectedEditor === editor.editorId}
                  onChange={() => setSelectedEditor(editor.editorId)} aria-label={`${editor.displayName} seç`} />
                <Avatar id={editor.editorId} name={editor.displayName} />
                <span style={{ minWidth: 0, display: 'grid', gap: 5 }}>
                  <strong>{editor.displayName}</strong>
                  <span className="silik">Elinde {editor.openTaskCount} iş, {editor.acceptingWork ? 'iş alıyor' : 'şu an iş almıyor'}</span>
                  <span><b>Hizmet:</b> {serviceInterest}, <b>{genreName(work.genre)}:</b> {genreInterest}</span>
                  {editor.workingOn ? <span className="silik">Şu an: {editor.workingOn}</span> : null}
                </span>
              </label>
              <button type="button" className="dg" onClick={() => setExpandedEditor(expanded ? null : editor.editorId)}
                aria-expanded={expanded}>{expanded ? 'Profili kapat' : 'Profili oku'}</button>
              {expanded ? <div style={{ flexBasis: '100%', paddingLeft: 32, display: 'grid', gap: 6 }}>
                {editor.headline ? <p><b>{editor.headline}</b></p> : null}
                <p>{editor.intro || 'Kendini tanıtan bir bilgi yazmamış.'}</p>
                {editor.openTo ? <p><b>Çalışma biçimi:</b> {editor.openTo}</p> : null}
                {editor.capacityNote ? <p className="silik">{editor.capacityNote}</p> : null}
              </div> : null}
            </div>;
          })}
        </div> : <Empty>Uzmanlık bilgisi bulunan bir editör yok.</Empty>}
      </fieldset>

      <fieldset>
        <legend>3. Ne zamana?</legend>
        <label>Teslim tarihi<input type="date" min={minimumDate} value={dueOn} onChange={(event) => setDueOn(event.target.value)} required /></label>
        {dueOn ? <p className="silik">{dayText(dueOn, true)} teslim</p> : null}
        <label>Not (istersen)<textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Editöre iletmek istediğin not" /></label>
        {!task ? <label>Ücret (isteğe bağlı, TL)<input inputMode="decimal" value={fee} onChange={(event) => setFee(event.target.value)} placeholder="Örnek: 1.500,00" /></label> : null}
      </fieldset>

      {formError ? <p className="uyari" role="alert">{formError}</p> : null}
      {cancelConfirm ? <div className="uyari" role="alert"><p>Bu görev iptal edilecek ve tekrar düzenlenemeyecek.</p><div className="dgl">
        <button type="button" className="dg" onClick={() => setCancelConfirm(false)} disabled={busy}>Vazgeç</button>
        <button type="button" className="dg tehlike" onClick={() => { void cancelTask(); }} disabled={busy}>{busy ? 'İptal ediliyor…' : 'Görevi iptal et'}</button>
      </div></div> : null}
      <div className="pa">
        <p>{selectedEditor && dueOn ? `${work.title} için görev hazır.` : 'Bilgileri tamamla.'}</p>
        <button type="button" className="dg" onClick={onClose} disabled={busy}>İptal</button>
        {task && !cancelConfirm ? <button type="button" className="dg tehlike" onClick={() => setCancelConfirm(true)} disabled={busy}>Görevi iptal et</button> : null}
        {cancelConfirm ? <button type="button" className="dg" onClick={() => setCancelConfirm(false)} disabled={busy}>Vazgeç</button> : null}
        <button type="submit" className="dg ana" disabled={busy || !editors.length || cancelConfirm}>{busy ? 'Kaydediliyor…' : task ? 'Değişikliği kaydet' : 'Görevi ver'}</button>
      </div>
    </form> : null}
  </Dialog>;
}
