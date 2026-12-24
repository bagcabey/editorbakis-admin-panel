'use client';

import { useState, type FormEvent } from 'react';
import { ApiError, api, errorText } from '../api.js';
import { dayText } from '../format.js';
import { Badge, Dialog, Empty, Loadable, useApi } from '../ui.js';

const CONFLICT_TEXT = 'Bu kayıt az önce değişti, güncel hali yüklendi';

const PURPOSES = [
  { code: 'education', name: 'Eğitime katılım', help: 'Atölyeye katılım ve temel kayıt bilgileri' },
  { code: 'guardian_contact', name: 'Veliyle iletişim', help: 'Veliye telefon ya da mesajla ulaşma' },
  { code: 'observation_report', name: 'Gelişim notu', help: 'Eğitmenin gözlem ve değerlendirme notları' },
  { code: 'image_audio', name: 'Fotoğraf ve ses', help: 'Derste görüntü ya da ses kaydı alma' },
  { code: 'recording_share', name: 'Kaydı paylaşma', help: 'Alınan kaydın başkalarıyla paylaşılması' },
] as const;

type Purpose = (typeof PURPOSES)[number]['code'];
type ConsentState = 'valid' | 'missing' | 'expired' | 'withdrawn';
type Consent = {
  id: string; studentId: string; purpose: Purpose; state: ConsentState; retainUntil: string | null;
  policyVersion: string; recordedAt: string; revokedAt: string | null; version: number | string;
};
type ConsentsResponse = { consents: Consent[] };
type Person = { id: string; displayName: string };
type Target = { student: Person; purpose: (typeof PURPOSES)[number]; consent: Consent | null };

function status(consent: Consent | null): { text: string; tone: '' | 'gec' | 'tes' | 'yok' } {
  if (!consent) return { text: '– Kayıt yok', tone: 'yok' };
  const lapsed = consent.retainUntil !== null && new Date(consent.retainUntil).getTime() < Date.now();
  if (consent.state === 'withdrawn') return { text: '✕ Geri alındı', tone: 'gec' };
  if (consent.state === 'expired' || (consent.state === 'valid' && lapsed)) return { text: '! Süresi doldu', tone: 'gec' };
  if (consent.state === 'valid') return { text: '✓ İzin var', tone: 'tes' };
  return { text: '– Bekleniyor', tone: 'yok' };
}

function dateInput(iso: string | null): string {
  return iso ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date(iso)) : '';
}

function ConsentDialog({ workshopId, target, onClose, onSaved, onConflict }: {
  workshopId: string; target: Target; onClose: () => void; onSaved: (message: string) => void; onConflict: () => void;
}) {
  const { student, purpose, consent } = target;
  const [state, setState] = useState<'valid' | 'missing' | 'expired'>(!consent || consent.state === 'withdrawn' ? 'valid' : consent.state);
  const [retainUntil, setRetainUntil] = useState(dateInput(consent?.retainUntil ?? null));
  const [policyVersion, setPolicyVersion] = useState(consent?.policyVersion ?? '');
  const [withdrawing, setWithdrawing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const itemPath = `/api/workshops/${encodeURIComponent(workshopId)}/consents/${encodeURIComponent(student.id)}/${purpose.code}`;

  const run = async (work: () => Promise<unknown>, message: string) => {
    setBusy(true); setError('');
    try { await work(); onSaved(message); onClose(); }
    catch (caught) {
      if (caught instanceof ApiError && (caught.code.includes('VERSION_CONFLICT') || caught.code === 'CONSENT_ALREADY_EXISTS')) { onConflict(); onClose(); return; }
      setError(errorText(caught)); setBusy(false);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = { state, retainUntil: retainUntil ? `${retainUntil}T23:59:59+03:00` : null, policyVersion: policyVersion.trim() };
    void run(() => consent
      ? api(itemPath, 'PATCH', { ...body, version: consent.version })
      : api(`/api/workshops/${encodeURIComponent(workshopId)}/consents`, 'POST', { ...body, studentId: student.id, purpose: purpose.code }), 'İzin kaydedildi.');
  };

  return <Dialog title={`${student.displayName}: ${purpose.name}`} onClose={busy ? () => undefined : onClose}>
    {withdrawing && consent ? <>
      <div className="pg"><p>İzin geri alındı olarak işaretlenir. Eski kayıt silinmez, işlem geçmişinde görünür.</p>{error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}</div>
      <div className="pa">
        <button type="button" className="dg tehlike" disabled={busy} onClick={() => { void run(() => api(`${itemPath}?version=${encodeURIComponent(String(consent.version))}`, 'DELETE'), 'İzin geri alındı.'); }}>{busy ? 'İşleniyor…' : 'İzni geri al'}</button>
        <button type="button" className="dg" disabled={busy} onClick={() => setWithdrawing(false)}>Vazgeç</button>
      </div>
    </> : <form onSubmit={submit} aria-busy={busy}>
      <div className="pg at-form">
        <p className="silik">{purpose.help}</p>
        <label>Durum<select value={state} onChange={(event) => setState(event.target.value as typeof state)}>
          <option value="valid">İzin verildi</option><option value="missing">Bekleniyor</option>{consent ? <option value="expired">Süresi doldu</option> : null}
        </select></label>
        <label>Geçerlilik sonu (isteğe bağlı)<input type="date" value={retainUntil} onChange={(event) => setRetainUntil(event.target.value)} /></label>
        <label>Onay metni<input value={policyVersion} onChange={(event) => setPolicyVersion(event.target.value)} maxLength={80} placeholder="Örnek: Veli onay formu, Ocak 2027" required /></label>
      </div>
      {error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}
      <div className="pa">
        <button type="submit" className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : 'İzni kaydet'}</button>
        {consent && consent.state === 'valid' ? <button type="button" className="dg" disabled={busy} onClick={() => setWithdrawing(true)}>İzni geri al</button> : null}
      </div>
    </form>}
  </Dialog>;
}

export function AtolyeIzinleri({ workshopId, students, canEdit, notify }: { workshopId: string; students: Person[]; canEdit: boolean; notify: (message: string) => void }) {
  const consents = useApi<ConsentsResponse>(`/api/workshops/${encodeURIComponent(workshopId)}/consents`);
  const [target, setTarget] = useState<Target | null>(null);
  const rows = consents.data?.consents ?? [];
  return <section className="kutu at-wide">
    <div className="at-section-head"><div><h2>İzinler</h2><p className="silik">{canEdit ? 'Katılımcının ya da velisinin verdiği onayları buraya işle. Değiştirmek için duruma bas.' : 'Katılımcı ve veli onayları. Kaydı atölyenin eğitmeni tutar.'}</p></div></div>
    <Loadable loading={consents.loading} error={consents.error} onRetry={consents.reload} />
    {consents.data ? students.length ? <div className="at-izin-kap" role="region" aria-label="İzin tablosu" tabIndex={0}><table className="at-izin">
      <thead><tr><th scope="col">Katılımcı</th>{PURPOSES.map((purpose) => <th scope="col" key={purpose.code}>{purpose.name}</th>)}</tr></thead>
      <tbody>{students.map((student) => <tr key={student.id}><th scope="row">{student.displayName}</th>{PURPOSES.map((purpose) => {
        const consent = rows.find((item) => item.studentId === student.id && item.purpose === purpose.code) ?? null;
        const now = status(consent);
        const content = <><Badge tone={now.tone}>{now.text}</Badge>{consent?.retainUntil ? <small>{dayText(dateInput(consent.retainUntil), true)} gününe kadar</small> : null}</>;
        return <td key={purpose.code} data-ad={purpose.name}>{canEdit
          ? <button type="button" aria-label={`${student.displayName}, ${purpose.name}: ${now.text}. Değiştir`} onClick={() => setTarget({ student, purpose, consent })}>{content}</button>
          : <div>{content}</div>}</td>;
      })}</tr>)}</tbody>
    </table></div> : <Empty>Katılımcı eklenince izinleri burada görünür.</Empty> : null}
    {target ? <ConsentDialog workshopId={workshopId} target={target} onClose={() => setTarget(null)} onSaved={(message) => { notify(message); consents.reload(); }} onConflict={() => { consents.reload(); notify(CONFLICT_TEXT); }} /> : null}
  </section>;
}
