'use client';

import './atolyeler.css';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, api, errorText } from '../api.js';
import { dayText, momentText, todayIso } from '../format.js';
import { AtolyeIzinleri } from './atolye-izinleri.js';
import { IslemGecmisi } from './gecmis.js';
import { Sil } from '../sil.js';
import { Badge, Dialog, Empty, Loadable, PageHead, useApi, usePanel } from '../ui.js';

const ZONE = 'Europe/Istanbul';
const CONFLICT_TEXT = 'Bu kayıt az önce değişti, güncel hali yüklendi';
const ATTENDANCE_NAV_KEY = 'panel-atolyeler-yoklama';

type Service = { code: string; name: string };
type Workshop = {
  id: string;
  title?: string;
  safeLabel?: string;
  ageBand?: string | null;
  capacity: number;
  startsOn: string;
  endsOn: string | null;
  timezone: string;
  status: string;
  location?: string | null;
  description?: string | null;
  version: number | string | null;
  ownerId?: string;
  ownerName?: string;
  studentCount?: number | null;
  sessionCount: number;
  canManage?: boolean;
  canView?: boolean;
  services: Service[];
  projection: string;
};

type Session = { id: string; cohortId?: string; weekNumber: number; startsAt: string; endsAt: string; timezone: string; status: string; version: number; recordingConsentState?: string; projection?: string };
type Plan = { id: string; cohortId?: string; weekNumber: number; objective: string | null; status: string; version: number | string; closedAt: string | null };
type Student = { id: string; displayName: string; guardianRef?: string | null; status: string; version: number | string };
type Attendance = { id: string; sessionId: string; studentId: string; status: AttendanceStatus; correctedReason: string | null; version: number; updatedAt: string };
type Homework = { id: string; weeklyPlanId: string; weekNumber: number; studentId?: string; title: string; instructions?: string | null; dueAt: string | null; status: string; submissionCount: number; latestSubmissionStatus: string | null; feedbackReady: boolean; version?: number | string };
type Submission = { id: string; assignmentId: string; attemptNumber: number; submittedAt: string; fileVersionId: string | null; text?: string | null; status: string; version?: number | string; updatedAt: string };
type Feedback = { id: string; submissionId: string; authorId?: string; visibility: 'student_visible' | 'editor_private'; body?: string; createdAt: string; version?: number | string; updatedAt?: string };
type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused' | 'pending';
type WorkshopListResponse = { workshops: Workshop[] };
type WorkshopDetailResponse = { workshop: Workshop & { studentCount: number }; sessions: Session[]; plans: Plan[] };
type StudentsResponse = { students: Student[]; studentCount: number };
type AttendanceResponse = { attendance: Attendance[] };
type HomeworkResponse = { homework: Homework[] };
type SubmissionResponse = { submissions: Submission[] };
type FeedbackResponse = { feedback: Feedback[] };

type Preset = { id: string; title: string; kind: 'adult' | 'one_to_one' | 'child'; ageBand: string; weeks: number; durationMinutes: number; capacity: number; fee: string; serviceCode: string };
const PRESETS: Preset[] = [
  { id: 'creative-writing', title: 'Yaratıcı Yazarlık', kind: 'adult', ageBand: '', weeks: 12, durationMinutes: 90, capacity: 5, fee: '8.000 TL', serviceCode: 'education.group_five' },
  { id: 'one-to-one', title: 'Birebir Özel Ders', kind: 'one_to_one', ageBand: '', weeks: 12, durationMinutes: 60, capacity: 1, fee: '18.000 TL', serviceCode: 'education.one_to_one' },
  { id: 'children-8-11', title: 'Çocuk 8-11', kind: 'child', ageBand: '8-11', weeks: 6, durationMinutes: 90, capacity: 5, fee: '5.000 TL', serviceCode: 'education.children_workshop' },
  { id: 'children-12-15', title: 'Çocuk 12-15', kind: 'child', ageBand: '12-15', weeks: 6, durationMinutes: 90, capacity: 5, fee: '5.000 TL', serviceCode: 'education.children_workshop' },
];

const SERVICE_OPTIONS = [
  ['education.author_consulting', 'Yazar danışmanlığı'],
  ['education.one_to_one', 'Birebir özel ders'],
  ['education.group_five', 'Beş kişilik grup çalışması'],
  ['education.children_workshop', 'Çocuk atölyesi'],
] as const;

const STATUS_NAMES: Record<string, string> = {
  planned: 'Planlandı', active: 'Devam ediyor', completed: 'Tamamlandı', archived: 'Arşivlendi',
  ready: 'Hazır', in_progress: 'Sürüyor', cancelled: 'İptal edildi', closed: 'Kapatıldı',
  assigned: 'Verildi', submitted: 'Teslim edildi', reviewed: 'İncelendi', excused: 'Muaf',
  present: 'Geldi', absent: 'Gelmedi', late: 'Geç kaldı', pending: 'Bekliyor', paused: 'Duraklatıldı', withdrawn: 'Çıkarıldı',
  in_review: 'İncelemede', feedback_ready: 'Geri bildirim hazır', returned: 'Geri gönderildi',
  not_recorded: 'Kayıt yok', recorded_not_shareable: 'Paylaşılmıyor', recorded_shareable: 'Paylaşılabilir', expired_deleted: 'Süresi doldu',
};
const statusName = (status: string): string => STATUS_NAMES[status] ?? 'Durum bilgisi yok';
const statusTone = (status: string): '' | 'gec' | 'tes' | 'yok' => status === 'completed' || status === 'reviewed' || status === 'feedback_ready' ? 'tes' : status === 'archived' || status === 'cancelled' || status === 'excused' || status === 'withdrawn' ? 'yok' : status === 'late' ? 'gec' : '';
const defaultFirstSession = (): string => `${todayIso()}T20:00`;
const localDateTimeIso = (value: string): string => `${value}:00+03:00`;
const versionValue = (value: number | string | null | undefined): number | string => value ?? 0;
const isVersionConflict = (caught: unknown): boolean => caught instanceof ApiError && caught.code.includes('VERSION_CONFLICT');

function localDateTimeInput(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour === '24' ? '00' : values.hour}:${values.minute}`;
}

function serviceChoices(current: Service[]): Array<{ code: string; name: string }> {
  const choices: Array<{ code: string; name: string }> = SERVICE_OPTIONS.map(([code, name]) => ({ code, name }));
  current.forEach((service) => { if (!choices.some((item) => item.code === service.code)) choices.push(service); });
  return choices;
}

function ConfirmDialog({ title, message, actionLabel, onClose, onConfirm, onConflict }: { title: string; message: string; actionLabel: string; onClose: () => void; onConfirm: () => Promise<void>; onConflict?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = async () => {
    setBusy(true); setError('');
    try { await onConfirm(); onClose(); }
    catch (caught) { if (isVersionConflict(caught)) { onConflict?.(); onClose(); } else { setError(errorText(caught)); setBusy(false); } }
  };
  return <Dialog title={title} onClose={busy ? () => undefined : onClose}>
    <div className="pg"><p>{message}</p>{error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}</div>
    <div className="pa"><button type="button" className="dg tehlike" onClick={() => { void confirm(); }} disabled={busy}>{busy ? 'İşleniyor…' : actionLabel}</button><button type="button" className="dg" onClick={onClose} disabled={busy}>Vazgeç</button></div>
  </Dialog>;
}

function ServiceFields({ selected, current, onChange }: { selected: string[]; current: Service[]; onChange: (codes: string[]) => void }) {
  const choices = serviceChoices(current);
  return <fieldset className="at-services-field"><legend>Hizmetler</legend><div className="at-service-options">{choices.map((service) => <label key={service.code}><input type="checkbox" checked={selected.includes(service.code)} onChange={(event) => onChange(event.target.checked ? [...selected, service.code] : selected.filter((code) => code !== service.code))} />{service.name}</label>)}</div></fieldset>;
}

function WorkshopFormDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const initial = PRESETS[0]!;
  const [presetId, setPresetId] = useState(initial.id);
  const [form, setForm] = useState({ title: initial.title, kind: initial.kind, ageBand: initial.ageBand, weeks: String(initial.weeks), durationMinutes: String(initial.durationMinutes), capacity: String(initial.capacity), firstSessionAt: defaultFirstSession(), endsOn: '', location: '', description: '' });
  const [serviceCodes, setServiceCodes] = useState<string[]>([initial.serviceCode]);
  const [fee, setFee] = useState(initial.fee);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const applyPreset = (id: string) => {
    const next = PRESETS.find((item) => item.id === id) ?? initial;
    setPresetId(next.id); setFee(next.fee); setServiceCodes([next.serviceCode]);
    setForm((current) => ({ ...current, title: next.title, kind: next.kind, ageBand: next.ageBand, weeks: String(next.weeks), durationMinutes: String(next.durationMinutes), capacity: String(next.capacity) }));
  };
  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const startsOn = form.firstSessionAt.slice(0, 10);
      await api('/api/workshops', 'POST', { title: form.title.trim(), kind: form.kind, ...(form.kind === 'child' ? { ageBand: form.ageBand.trim() } : {}), location: form.location.trim() || null, description: form.description.trim() || null, startsOn, endsOn: form.endsOn || null, timezone: ZONE, capacity: Number(form.capacity), firstSessionAt: localDateTimeIso(form.firstSessionAt), weeks: Number(form.weeks), durationMinutes: Number(form.durationMinutes), serviceCodes });
      onSaved(); onClose();
    } catch (caught) { setError(errorText(caught)); setBusy(false); }
  };
  return <Dialog title="Atölye aç" onClose={onClose} wide><form onSubmit={(event) => { void submit(event); }} aria-busy={busy}>
    <div className="pg at-form">
      <label>Hazır başlangıç<select value={presetId} onChange={(event) => applyPreset(event.target.value)}>{PRESETS.map((preset) => <option value={preset.id} key={preset.id}>{preset.title}</option>)}</select></label>
      <p className="not">Ücret: {fee}. Bilgi amaçlıdır. Katılımcı ödemeleri Muhasebe'ye girilir.</p>
      <div className="at-form-grid"><label>Atölyenin adı<input value={form.title} onChange={(event) => update('title', event.target.value)} required maxLength={200} /></label><label>İlk ders<input type="datetime-local" value={form.firstSessionAt} onChange={(event) => update('firstSessionAt', event.target.value)} required /></label><label>Kaç hafta<input type="number" min="1" max="52" value={form.weeks} onChange={(event) => update('weeks', event.target.value)} required /></label><label>Ders süresi (dakika)<input type="number" min="1" max="480" value={form.durationMinutes} onChange={(event) => update('durationMinutes', event.target.value)} required /></label><label>Kontenjan<input type="number" min="1" max="100" value={form.capacity} onChange={(event) => update('capacity', event.target.value)} required /></label>{form.kind === 'child' ? <label>Yaş aralığı<input value={form.ageBand} onChange={(event) => update('ageBand', event.target.value)} required /></label> : null}<label>Son tarih (istersen)<input type="date" value={form.endsOn} onChange={(event) => update('endsOn', event.target.value)} /></label><label>Yer (istersen)<input value={form.location} onChange={(event) => update('location', event.target.value)} maxLength={240} /></label><label className="at-field-wide">Açıklama (istersen)<textarea value={form.description} onChange={(event) => update('description', event.target.value)} maxLength={5000} /></label><div className="at-field-wide"><ServiceFields selected={serviceCodes} current={[]} onChange={setServiceCodes} /></div></div>
    </div>
    {error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}
    <div className="pa"><button type="submit" className="dg ana" disabled={busy || !serviceCodes.length}>{busy ? 'Açılıyor…' : 'Atölyeyi aç'}</button></div>
  </form></Dialog>;
}

function EditWorkshopDialog({ workshop, onClose, onSaved, onConflict }: { workshop: Workshop; onClose: () => void; onSaved: () => void; onConflict: () => void }) {
  const [form, setForm] = useState({ title: workshop.title ?? workshop.safeLabel ?? '', ageBand: workshop.ageBand ?? '', location: workshop.location ?? '', description: workshop.description ?? '', capacity: String(workshop.capacity), startsOn: workshop.startsOn, endsOn: workshop.endsOn ?? '' });
  const [serviceCodes, setServiceCodes] = useState(workshop.services.map((service) => service.code));
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(''); setBusy(true);
    try { await api(`/api/workshops/${encodeURIComponent(workshop.id)}`, 'PATCH', { title: form.title.trim(), ageBand: form.ageBand.trim(), location: form.location.trim() || null, description: form.description.trim() || null, capacity: Number(form.capacity), startsOn: form.startsOn, endsOn: form.endsOn || null, serviceCodes, version: versionValue(workshop.version) }); onSaved(); onClose(); }
    catch (caught) { if (isVersionConflict(caught)) { onConflict(); setError(CONFLICT_TEXT); } else setError(errorText(caught)); setBusy(false); }
  };
  return <Dialog title="Atölyeyi düzenle" onClose={onClose} wide><form onSubmit={(event) => { void submit(event); }} aria-busy={busy}><div className="pg at-form"><div className="at-form-grid"><label>Atölyenin adı<input value={form.title} onChange={(event) => update('title', event.target.value)} required maxLength={200} /></label><label>Yaş grubu<input value={form.ageBand} onChange={(event) => update('ageBand', event.target.value)} /></label><label>Başlangıç tarihi<input type="date" value={form.startsOn} onChange={(event) => update('startsOn', event.target.value)} required /></label><label>Son tarih (istersen)<input type="date" value={form.endsOn} onChange={(event) => update('endsOn', event.target.value)} /></label><label>Kontenjan<input type="number" min="1" max="100" value={form.capacity} onChange={(event) => update('capacity', event.target.value)} required /></label><label>Yer<input value={form.location} onChange={(event) => update('location', event.target.value)} maxLength={240} /></label><label className="at-field-wide">Açıklama<textarea value={form.description} onChange={(event) => update('description', event.target.value)} maxLength={5000} /></label><div className="at-field-wide"><ServiceFields selected={serviceCodes} current={workshop.services} onChange={setServiceCodes} /></div></div></div>{error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}<div className="pa"><button type="submit" className="dg ana" disabled={busy || !serviceCodes.length}>{busy ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}</button></div></form></Dialog>;
}

function AddStudentDialog({ workshopId, onClose, onSaved }: { workshopId: string; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(''); const [guardianRef, setGuardianRef] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setBusy(true); setError(''); try { await api(`/api/workshops/${encodeURIComponent(workshopId)}/students`, 'POST', { displayName: name.trim(), guardianRef: guardianRef.trim() || null }); onSaved(); onClose(); } catch (caught) { setError(errorText(caught)); setBusy(false); } };
  return <Dialog title="Katılımcı ekle" onClose={onClose}><form onSubmit={(event) => { void submit(event); }} aria-busy={busy}><div className="pg"><label>Adı soyadı<input value={name} onChange={(event) => setName(event.target.value)} required /></label><label>Veli notu (istersen)<input value={guardianRef} onChange={(event) => setGuardianRef(event.target.value)} /></label></div>{error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}<div className="pa"><button type="submit" className="dg ana" disabled={busy}>{busy ? 'Ekleniyor…' : 'Listeye ekle'}</button></div></form></Dialog>;
}

function StudentEditDialog({ workshopId, student, onClose, onSaved, onConflict }: { workshopId: string; student: Student; onClose: () => void; onSaved: () => void; onConflict: () => void }) {
  const [name, setName] = useState(student.displayName); const [guardianRef, setGuardianRef] = useState(student.guardianRef ?? ''); const [status, setStatus] = useState(student.status); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setBusy(true); setError(''); try { await api(`/api/workshops/${encodeURIComponent(workshopId)}/students/${encodeURIComponent(student.id)}`, 'PATCH', { displayName: name.trim(), guardianRef: guardianRef.trim() || null, status, version: versionValue(student.version) }); onSaved(); onClose(); } catch (caught) { if (isVersionConflict(caught)) { onConflict(); setError(CONFLICT_TEXT); } else setError(errorText(caught)); setBusy(false); } };
  return <Dialog title="Katılımcıyı düzenle" onClose={onClose}><form onSubmit={(event) => { void submit(event); }} aria-busy={busy}><div className="pg"><label>Adı soyadı<input value={name} onChange={(event) => setName(event.target.value)} required /></label><label>Veli notu (istersen)<input value={guardianRef} onChange={(event) => setGuardianRef(event.target.value)} /></label><label>Durum<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="active">Aktif</option><option value="paused">Duraklatıldı</option><option value="completed">Tamamlandı</option><option value="withdrawn">Çıkarıldı</option></select></label></div>{error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}<div className="pa"><button type="submit" className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}</button></div></form></Dialog>;
}

function SessionEditDialog({ workshopId, session, onClose, onSaved, onConflict }: { workshopId: string; session: Session; onClose: () => void; onSaved: () => void; onConflict: () => void }) {
  const [startsAt, setStartsAt] = useState(localDateTimeInput(session.startsAt)); const [endsAt, setEndsAt] = useState(localDateTimeInput(session.endsAt)); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setBusy(true); setError(''); try { await api(`/api/workshops/${encodeURIComponent(workshopId)}/sessions/${encodeURIComponent(session.id)}`, 'PATCH', { startsAt: localDateTimeIso(startsAt), endsAt: localDateTimeIso(endsAt), timezone: ZONE, version: session.version }); onSaved(); onClose(); } catch (caught) { if (isVersionConflict(caught)) { onConflict(); setError(CONFLICT_TEXT); } else setError(errorText(caught)); setBusy(false); } };
  return <Dialog title={`${session.weekNumber}. haftayı düzenle`} onClose={onClose}><form onSubmit={(event) => { void submit(event); }} aria-busy={busy}><div className="pg"><label>Başlangıç<input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required /></label><label>Bitiş<input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required /></label><p className="not">Oturum yeri atölyenin yer bilgisinden alınır.</p></div>{error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}<div className="pa"><button type="submit" className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Saatleri kaydet'}</button></div></form></Dialog>;
}

function SessionAddDialog({ workshopId, sessions, onClose, onSaved }: { workshopId: string; sessions: Session[]; onClose: () => void; onSaved: () => void }) {
  const last = [...sessions].sort((left, right) => left.startsAt.localeCompare(right.startsAt)).at(-1);
  const shifted = (iso: string) => localDateTimeInput(new Date(new Date(iso).getTime() + 7 * 86_400_000).toISOString());
  const [weekNumber, setWeekNumber] = useState(String(Math.max(0, ...sessions.map((item) => item.weekNumber)) + 1));
  const [startsAt, setStartsAt] = useState(last ? shifted(last.startsAt) : defaultFirstSession());
  const [endsAt, setEndsAt] = useState(last ? shifted(last.endsAt) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (endsAt <= startsAt) { setError('Bitiş, başlangıçtan sonra olmalı.'); return; }
    setBusy(true); setError('');
    try {
      await api(`/api/workshops/${encodeURIComponent(workshopId)}/sessions`, 'POST', { weekNumber: Number(weekNumber), startsAt: localDateTimeIso(startsAt), endsAt: localDateTimeIso(endsAt), timezone: ZONE });
      onSaved(); onClose();
    } catch (caught) { setError(errorText(caught)); setBusy(false); }
  };
  return <Dialog title="Oturum ekle" onClose={onClose}><form onSubmit={(event) => { void submit(event); }} aria-busy={busy}>
    <div className="pg at-form">
      <p className="silik">Telafi ya da ek ders için kullan. Her oturumun numarası ayrı olur.</p>
      <label>Oturum numarası<input type="number" min="1" value={weekNumber} onChange={(event) => setWeekNumber(event.target.value)} required /></label>
      <label>Başlangıç<input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required /></label>
      <label>Bitiş<input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required /></label>
    </div>
    {error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}
    <div className="pa"><button type="submit" className="dg ana" disabled={busy}>{busy ? 'Ekleniyor…' : 'Oturumu ekle'}</button></div>
  </form></Dialog>;
}

function PlanDialog({ workshopId, plan, nextWeek, onClose, onSaved, onConflict }: { workshopId: string; plan?: Plan | undefined; nextWeek: number; onClose: () => void; onSaved: () => void; onConflict?: (() => void) | undefined }) {
  const [weekNumber, setWeekNumber] = useState(String(plan?.weekNumber ?? nextWeek)); const [objective, setObjective] = useState(plan?.objective ?? ''); const [status, setStatus] = useState(plan?.status ?? 'planned'); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setBusy(true); setError(''); try { if (plan) await api(`/api/workshops/${encodeURIComponent(workshopId)}/plans/${encodeURIComponent(plan.id)}`, 'PATCH', { objective: objective.trim(), status, version: versionValue(plan.version) }); else await api(`/api/workshops/${encodeURIComponent(workshopId)}/plans`, 'POST', { weekNumber: Number(weekNumber), objective: objective.trim(), version: 0 }); onSaved(); onClose(); } catch (caught) { if (isVersionConflict(caught)) { onConflict?.(); setError(CONFLICT_TEXT); } else setError(errorText(caught)); setBusy(false); } };
  return <Dialog title={plan ? 'Haftalık planı düzenle' : 'Haftalık plan ekle'} onClose={onClose}><form onSubmit={(event) => { void submit(event); }} aria-busy={busy}><div className="pg">{!plan ? <label>Hafta<input type="number" min="1" value={weekNumber} onChange={(event) => setWeekNumber(event.target.value)} required /></label> : <p><b>{plan.weekNumber}. hafta</b></p>}<label>Hedef<textarea value={objective} onChange={(event) => setObjective(event.target.value)} required /></label>{plan ? <label>Durum<select value={status} onChange={(event) => setStatus(event.target.value)} disabled={plan.status === 'closed'}><option value="planned">Planlandı</option><option value="in_progress">Sürüyor</option><option value="closed">Kapatıldı</option></select></label> : null}</div>{error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}<div className="pa"><button type="submit" className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : plan ? 'Değişiklikleri kaydet' : 'Planı ekle'}</button></div></form></Dialog>;
}

function HomeworkDialog({ workshopId, plans, students, homework, onClose, onSaved, onConflict }: { workshopId: string; plans: Plan[]; students: Student[]; homework?: Homework | undefined; onClose: () => void; onSaved: () => void; onConflict?: (() => void) | undefined }) {
  const [planId, setPlanId] = useState(homework?.weeklyPlanId ?? plans[0]?.id ?? ''); const [studentId, setStudentId] = useState(homework?.studentId ?? students[0]?.id ?? ''); const [title, setTitle] = useState(homework?.title ?? ''); const [instructions, setInstructions] = useState(homework?.instructions ?? ''); const [dueAt, setDueAt] = useState(homework?.dueAt ? localDateTimeInput(homework.dueAt) : ''); const [status, setStatus] = useState(homework?.status ?? 'assigned'); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setBusy(true); setError(''); try { if (homework) await api(`/api/workshops/${encodeURIComponent(workshopId)}/homework/${encodeURIComponent(homework.id)}`, 'PATCH', { title: title.trim(), instructions: instructions.trim(), dueAt: dueAt ? localDateTimeIso(dueAt) : null, status, version: versionValue(homework.version) }); else await api(`/api/workshops/${encodeURIComponent(workshopId)}/homework`, 'POST', { weeklyPlanId: planId, studentId, title: title.trim(), instructions: instructions.trim(), dueAt: dueAt ? localDateTimeIso(dueAt) : null }); onSaved(); onClose(); } catch (caught) { if (isVersionConflict(caught)) { onConflict?.(); setError(CONFLICT_TEXT); } else setError(errorText(caught)); setBusy(false); } };
  return <Dialog title={homework ? 'Ödevi düzenle' : 'Ödev ekle'} onClose={onClose} wide><form onSubmit={(event) => { void submit(event); }} aria-busy={busy}><div className="pg"><label>Haftalık plan<select value={planId} onChange={(event) => setPlanId(event.target.value)} disabled={Boolean(homework)} required>{plans.map((plan) => <option value={plan.id} key={plan.id}>Hafta {plan.weekNumber}</option>)}</select></label><label>Katılımcı<select value={studentId} onChange={(event) => setStudentId(event.target.value)} disabled={Boolean(homework)} required>{students.map((student) => <option value={student.id} key={student.id}>{student.displayName}</option>)}</select></label><label>Ödev başlığı<input value={title} onChange={(event) => setTitle(event.target.value)} required /></label><label>Yönerge<textarea value={instructions} onChange={(event) => setInstructions(event.target.value)} required /></label><label>Teslim zamanı (istersen)<input type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} /></label>{homework ? <label>Durum<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="assigned">Verildi</option><option value="submitted">Teslim edildi</option><option value="reviewed">İncelendi</option><option value="excused">Muaf</option></select></label> : null}</div>{error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}<div className="pa"><button type="submit" className="dg ana" disabled={busy}>{busy ? 'Kaydediliyor…' : homework ? 'Değişiklikleri kaydet' : 'Ödevi ekle'}</button></div></form></Dialog>;
}

function AddSubmissionForm({ workshopId, assignmentId, onSaved, onConflict }: { workshopId: string; assignmentId: string; onSaved: () => void; onConflict: () => void }) {
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setBusy(true); setError(''); try { await api(`/api/workshops/${encodeURIComponent(workshopId)}/homework/${encodeURIComponent(assignmentId)}/submissions`, 'POST', { text: text.trim() }); setText(''); onSaved(); } catch (caught) { if (isVersionConflict(caught)) { onConflict(); setError(CONFLICT_TEXT); } else setError(errorText(caught)); setBusy(false); } };
  return <form className="at-submission-form" onSubmit={(event) => { void submit(event); }} aria-busy={busy}><label>Yeni teslim<textarea value={text} onChange={(event) => setText(event.target.value)} required placeholder="Teslim metnini yaz" /></label>{error ? <p className="uyari at-form-error" role="alert">{error}</p> : null}<button type="submit" className="dg ana" disabled={busy}>{busy ? 'Ekleniyor…' : 'Teslim ekle'}</button></form>;
}

function SubmissionDialog({ workshopId, assignment, studentName, canManage, onClose, onConflict }: { workshopId: string; assignment: Homework; studentName: string; canManage: boolean; onClose: () => void; onConflict: () => void }) {
  const submissions = useApi<SubmissionResponse>(`/api/workshops/${encodeURIComponent(workshopId)}/homework/${encodeURIComponent(assignment.id)}/submissions`);
  const [selectedId, setSelectedId] = useState<string | null>(null); const [addOpen, setAddOpen] = useState(false); const [feedbackText, setFeedbackText] = useState(''); const [visibility, setVisibility] = useState<'student_visible' | 'editor_private'>('student_visible'); const [feedbackBusy, setFeedbackBusy] = useState(false); const [feedbackError, setFeedbackError] = useState('');
  useEffect(() => { if (!selectedId && submissions.data?.submissions[0]) setSelectedId(submissions.data.submissions[0].id); }, [selectedId, submissions.data]);
  const feedback = useApi<FeedbackResponse>(selectedId ? `/api/workshops/${encodeURIComponent(workshopId)}/homework/${encodeURIComponent(assignment.id)}/submissions/${encodeURIComponent(selectedId)}/feedback` : null);
  const selected = submissions.data?.submissions.find((item) => item.id === selectedId) ?? null;
  const reload = () => { submissions.reload(); feedback.reload(); };
  const saveFeedback = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setFeedbackBusy(true); setFeedbackError(''); try { await api(`/api/workshops/${encodeURIComponent(workshopId)}/homework/${encodeURIComponent(assignment.id)}/submissions/${encodeURIComponent(selectedId ?? '')}/feedback`, 'POST', { body: feedbackText.trim(), visibility }); setFeedbackText(''); feedback.reload(); } catch (caught) { if (isVersionConflict(caught)) { onConflict(); setFeedbackError(CONFLICT_TEXT); } else setFeedbackError(errorText(caught)); } finally { setFeedbackBusy(false); } };
  return <Dialog title={`${assignment.title}, ${studentName}`} onClose={onClose} wide><div className="at-submission-layout"><section><div className="at-section-head"><div><h2>Teslimler</h2><p className="silik">Katılımcının yaptığı teslimleri burada inceleyebilirsin.</p></div>{canManage ? <button type="button" className="dg" onClick={() => setAddOpen((open) => !open)}>{addOpen ? 'Teslim eklemeyi kapat' : 'Teslim ekle'}</button> : null}</div>{canManage && addOpen ? <AddSubmissionForm workshopId={workshopId} assignmentId={assignment.id} onSaved={() => { submissions.reload(); setAddOpen(false); }} onConflict={onConflict} /> : null}{submissions.loading ? <Loadable loading error={submissions.error} onRetry={submissions.reload} /> : submissions.error ? <Loadable loading={false} error={submissions.error} onRetry={submissions.reload} /> : submissions.data?.submissions.length ? <div className="at-submission-list">{submissions.data.submissions.map((submission) => <button type="button" className={`at-submission ${selectedId === submission.id ? 'selected' : ''}`} key={submission.id} onClick={() => setSelectedId(submission.id)}><span><b>{submission.attemptNumber}. teslim</b><small>{momentText(submission.submittedAt)}</small></span><Badge tone={statusTone(submission.status)}>{statusName(submission.status)}</Badge></button>)}</div> : <Empty>Henüz teslim yok. İlk teslimi ekleyebilirsin.</Empty>}</section><section className="at-feedback-panel">{selected ? <><h2>Seçili teslim</h2><p className="at-submission-body">{selected.text || (selected.fileVersionId ? 'Dosya teslimi' : 'Metin yok.')}</p><h2>Geri bildirim</h2>{feedback.loading ? <Loadable loading error={feedback.error} onRetry={feedback.reload} /> : feedback.error ? <Loadable loading={false} error={feedback.error} onRetry={feedback.reload} /> : feedback.data?.feedback.length ? <div className="at-feedback-list">{feedback.data.feedback.map((item) => <article className="at-feedback" key={item.id}><Badge>{item.visibility === 'student_visible' ? 'Katılımcıya açık' : 'Yalnız eğitmen görür'}</Badge><p>{item.body}</p><small>{momentText(item.createdAt)}</small></article>)}</div> : <Empty>Henüz geri bildirim yok.</Empty>}{canManage ? <form onSubmit={(event) => { void saveFeedback(event); }} className="at-feedback-form" aria-busy={feedbackBusy}><label>Geri bildirim<textarea value={feedbackText} onChange={(event) => setFeedbackText(event.target.value)} required /></label><label>Görünürlük<select value={visibility} onChange={(event) => setVisibility(event.target.value as typeof visibility)}><option value="student_visible">Katılımcıya açık</option><option value="editor_private">Yalnız eğitmen görür</option></select></label>{feedbackError ? <p className="uyari at-form-error" role="alert">{feedbackError}</p> : null}<button type="submit" className="dg ana" disabled={feedbackBusy}>{feedbackBusy ? 'Gönderiliyor…' : 'Geri bildirimi yaz'}</button></form> : null}</> : <Empty>Geri bildirim yazmak için bir teslim seç.</Empty>}</section></div><div className="pa"><button type="button" className="dg" onClick={reload}>Teslimleri yenile</button></div></Dialog>;
}

function AttendanceRow({ student, current, onSaved }: { student: Student; current?: Attendance | undefined; onSaved: (studentId: string, status: AttendanceStatus, version: number) => Promise<void> }) {
  const [status, setStatus] = useState<AttendanceStatus>(current?.status ?? 'pending'); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  useEffect(() => { setStatus(current?.status ?? 'pending'); }, [current?.status, current?.version]);
  const save = async () => { setBusy(true); setError(''); try { await onSaved(student.id, status, current?.version ?? 0); } catch (caught) { setError(isVersionConflict(caught) ? CONFLICT_TEXT : errorText(caught)); } finally { setBusy(false); } };
  return <div className="at-attendance-row"><div><b>{student.displayName}</b>{error ? <p className="at-inline-error" role="alert">{error}</p> : null}</div><select value={status} onChange={(event) => setStatus(event.target.value as AttendanceStatus)} aria-label={`${student.displayName} yoklama durumu`}><option value="present">Geldi</option><option value="absent">Gelmedi</option><option value="late">Geç kaldı</option><option value="excused">İzinli</option><option value="pending">Bekliyor</option></select><button type="button" className="dg" onClick={() => { void save(); }} disabled={busy}>{busy ? 'Kaydediliyor…' : 'Yoklamayı kaydet'}</button></div>;
}

const ATTENDANCE_VIEW: Record<AttendanceStatus, { label: string; tone: '' | 'gec' | 'tes' | 'yok' }> = { present: { label: 'Geldi', tone: 'tes' }, absent: { label: 'Gelmedi', tone: 'gec' }, late: { label: 'Geç kaldı', tone: 'yok' }, excused: { label: 'İzinli', tone: '' }, pending: { label: 'Bekliyor', tone: '' } };

function AttendanceReadRow({ student, current }: { student: Student; current?: Attendance | undefined }) {
  const view = ATTENDANCE_VIEW[current?.status ?? 'pending'];
  return <div className="at-attendance-row salt"><div><b>{student.displayName}</b></div><Badge tone={view.tone}>{view.label}</Badge></div>;
}

function WorkshopList() {
  const { me, go, notify } = usePanel(); const [createOpen, setCreateOpen] = useState(false); const [filter, setFilter] = useState<'active' | 'archived'>('active'); const list = useApi<WorkshopListResponse>('/api/workshops');
  const reload = () => list.reload(); const titleOf = (workshop: Workshop): string => workshop.title ?? workshop.safeLabel ?? 'Atölye';
  if (list.loading) return <><PageHead title="Atölyeler" text="Atölyeleri ve haftalık çalışma düzenini yönet." /><Loadable loading error={list.error} onRetry={reload} /></>;
  if (list.error) return <><PageHead title="Atölyeler" /><Loadable loading={false} error={list.error} onRetry={reload} /></>;
  const workshops = (list.data?.workshops ?? []).filter((workshop) => filter === 'archived' ? workshop.status === 'archived' : workshop.status !== 'archived');
  const openAttendance = (id: string) => { window.sessionStorage.setItem(ATTENDANCE_NAV_KEY, id); go('atolyeler', id); };
  return <>
    <PageHead title="Atölyeler" text="Atölyeleri ve haftalık çalışma düzenini yönet.">{me.role === 'admin' ? <button type="button" className="dg ana" onClick={() => setCreateOpen(true)}>Atölye aç</button> : null}</PageHead>
    <div className="at-filter" role="group" aria-label="Atölye görünümü"><button type="button" className={`dg ${filter === 'active' ? 'ana' : ''}`} aria-pressed={filter === 'active'} onClick={() => setFilter('active')}>Aktif atölyeler</button><button type="button" className={`dg ${filter === 'archived' ? 'ana' : ''}`} aria-pressed={filter === 'archived'} onClick={() => setFilter('archived')}>Arşivdekiler</button></div>
    {workshops.length ? <div className="izg at-grid">{workshops.map((workshop) => { const title = titleOf(workshop); const knownStudents = workshop.studentCount !== null && workshop.studentCount !== undefined; const count = knownStudents ? workshop.studentCount! : 0; return <section className="kutu at-card" key={workshop.id}><div className="at-card-head"><div><button type="button" className="ad" onClick={() => go('atolyeler', workshop.id)}>{title}</button><p className="silik">{workshop.ageBand ? `${workshop.ageBand} yaş grubu, ` : ''}{dayText(workshop.startsOn, true)}</p></div><Badge tone={statusTone(workshop.status)}>{statusName(workshop.status)}</Badge></div><div className="at-meta"><span><b>{knownStudents ? count : workshop.capacity}</b> {knownStudents ? 'katılımcı' : 'kişilik kapasite'}</span><span><b>{workshop.sessionCount}</b> haftalık oturum</span></div>{knownStudents ? <div className="dolu"><i style={{ width: `${Math.min(100, count / Math.max(1, workshop.capacity) * 100)}%` }} /></div> : <p className="silik">Katılımcı sayısı yalnız eğitmene görünür.</p>}<div className="at-services">{workshop.services.map((service) => <Badge key={service.code}>{service.name}</Badge>)}</div><div className="dgl"><button type="button" className="dg" onClick={() => go('atolyeler', workshop.id)}>Atölyeyi aç</button>{workshop.canManage && workshop.status !== 'archived' ? <button type="button" className="dg ana" onClick={() => openAttendance(workshop.id)}>Yoklama al</button> : null}<Sil kind="workshop" id={workshop.id} name={title} onDone={reload} /></div></section>; })}</div> : <section className="kutu"><Empty>{filter === 'archived' ? 'Arşivde atölye yok.' : me.role === 'admin' ? 'Henüz aktif atölye yok. “Atölye aç” ile ilkini oluştur.' : 'Henüz aktif atölye yok. Yönetici yeni bir atölye açtığında burada görünür.'}</Empty></section>}
    {createOpen ? <WorkshopFormDialog onClose={() => setCreateOpen(false)} onSaved={() => { notify('Atölye açıldı.'); reload(); }} /> : null}
  </>;
}

function WorkshopDetail({ id }: { id: string }) {
  const { me, go, notify } = usePanel(); const detail = useApi<WorkshopDetailResponse>(`/api/workshops/${encodeURIComponent(id)}`); const [pickedSessionId, setSelectedSessionId] = useState<string | null>(null); const [studentOpen, setStudentOpen] = useState(false); const [editingStudent, setEditingStudent] = useState<Student | null>(null); const [planOpen, setPlanOpen] = useState(false); const [editingPlan, setEditingPlan] = useState<Plan | null>(null); const [homeworkOpen, setHomeworkOpen] = useState(false); const [editingHomework, setEditingHomework] = useState<Homework | null>(null); const [editingWorkshop, setEditingWorkshop] = useState(false); const [editingSession, setEditingSession] = useState<Session | null>(null); const [addingSession, setAddingSession] = useState(false); const [submissionHomework, setSubmissionHomework] = useState<Homework | null>(null); const [confirm, setConfirm] = useState<{ title: string; message: string; actionLabel: string; run: () => Promise<void> } | null>(null); const attendanceRef = useRef<HTMLElement>(null);
  const canManage = detail.data?.workshop.canManage === true;
  const canView = canManage || detail.data?.workshop.canView === true;
  // Seçim her zaman güncel listeden okunur; seçili oturum silindiyse ilk oturuma geçilir.
  const selectedSessionId = detail.data?.sessions.find((session) => session.id === pickedSessionId)?.id ?? detail.data?.sessions[0]?.id ?? null;
  const students = useApi<StudentsResponse>(canView ? `/api/workshops/${encodeURIComponent(id)}/students` : null); const homework = useApi<HomeworkResponse>(canView ? `/api/workshops/${encodeURIComponent(id)}/homework` : null); const attendance = useApi<AttendanceResponse>(canView && selectedSessionId ? `/api/workshops/${encodeURIComponent(id)}/attendance?sessionId=${encodeURIComponent(selectedSessionId)}` : null);
  useEffect(() => { if (!detail.data || window.sessionStorage.getItem(ATTENDANCE_NAV_KEY) !== id) return; window.sessionStorage.removeItem(ATTENDANCE_NAV_KEY); requestAnimationFrame(() => attendanceRef.current?.scrollIntoView({ block: 'start' })); }, [detail.data, id]);
  if (detail.loading) return <><PageHead title="Atölye" /><Loadable loading error={detail.error} onRetry={detail.reload} /></>;
  if (detail.error || !detail.data) return <><PageHead title="Atölye" /><Loadable loading={false} error={detail.error || 'Atölye ayrıntısı bulunamadı.'} onRetry={detail.reload} /></>;
  const { workshop, sessions, plans } = detail.data; const canEdit = canManage && workshop.status !== 'archived'; const attendanceByStudent = new Map((attendance.data?.attendance ?? []).map((item) => [item.studentId, item])); const allStudents = students.data?.students ?? []; const activeStudents = allStudents.filter((student) => student.status !== 'withdrawn'); const listedStudents = me.role === 'admin' ? allStudents : activeStudents;
  const refreshAll = () => { detail.reload(); students.reload(); homework.reload(); attendance.reload(); };
  const conflict = () => { refreshAll(); notify(CONFLICT_TEXT); };
  const run = async (action: () => Promise<void>, success: string) => { try { await action(); notify(success); refreshAll(); } catch (caught) { if (isVersionConflict(caught)) conflict(); else notify(errorText(caught)); } };
  const saveAttendance = async (studentId: string, status: AttendanceStatus, version: number) => { try { await api(`/api/workshops/${encodeURIComponent(id)}/attendance`, 'POST', { sessionId: selectedSessionId, studentId, status, version }); notify('Yoklama kaydedildi.'); attendance.reload(); } catch (caught) { if (isVersionConflict(caught)) { attendance.reload(); notify(CONFLICT_TEXT); } throw caught; } };
  const title = workshop.title ?? workshop.safeLabel ?? 'Atölye';
  const archive = () => setConfirm({ title: 'Atölyeyi arşivle', message: 'Atölye arşive alınacak. Aktif listeden kalkacak; arşiv filtresinden geri getirebilirsin.', actionLabel: 'Atölyeyi arşivle', run: async () => { await api(`/api/workshops/${encodeURIComponent(id)}?version=${encodeURIComponent(String(versionValue(workshop.version)))}`, 'DELETE'); notify('Atölye arşivlendi.'); refreshAll(); } });
  const restore = () => setConfirm({ title: 'Atölyeyi arşivden geri getir', message: 'Atölye arşivden çıkarılıp önceki durumuna dönecek.', actionLabel: 'Arşivden geri getir', run: async () => { await api(`/api/workshops/${encodeURIComponent(id)}/restore`, 'POST', { version: versionValue(workshop.version) }); notify('Atölye arşivden geri getirildi.'); refreshAll(); } });
  const studentForHomework = (item: Homework): string => allStudents.find((student) => student.id === item.studentId)?.displayName ?? 'Katılımcı';
  return <>
    <button type="button" className="geri" onClick={() => go('atolyeler')}>‹ Atölyelere dön</button>
    <PageHead title={title} text={workshop.description || 'Atölye ayrıntıları, oturumlar ve katılımcı çalışmaları.'}>{canManage ? <div className="at-head-actions">{canEdit ? <><button type="button" className="dg" onClick={() => setEditingWorkshop(true)}>Atölyeyi düzenle</button>{workshop.status === 'planned' ? <button type="button" className="dg" onClick={() => { void run(() => api(`/api/workshops/${encodeURIComponent(id)}`, 'PATCH', { status: 'active', version: versionValue(workshop.version) }), 'Atölye başlatıldı.'); }}>Atölyeyi başlat</button> : null}{workshop.status === 'active' ? <button type="button" className="dg" onClick={() => setConfirm({ title: 'Atölyeyi tamamla', message: 'Atölye tamamlandı olarak işaretlenecek ve aktif atölyeler arasından çıkacak.', actionLabel: 'Atölyeyi tamamla', run: async () => { await api(`/api/workshops/${encodeURIComponent(id)}`, 'PATCH', { status: 'completed', version: versionValue(workshop.version) }); notify('Atölye tamamlandı.'); refreshAll(); } })}>Atölyeyi tamamla</button> : null}<button type="button" className="dg tehlike" onClick={archive}>Atölyeyi arşivle</button><button type="button" className="dg" onClick={() => setStudentOpen(true)}>Katılımcı ekle</button><button type="button" className="dg ana" onClick={() => setHomeworkOpen(true)} disabled={!activeStudents.length || !plans.length}>Ödev ekle</button></> : <button type="button" className="dg ana" onClick={restore}>Arşivden geri getir</button>}<Sil kind="workshop" id={id} name={title} label="Atölyeyi sil" onDone={() => go('atolyeler')} onRestored={() => go('atolyeler', id)} /></div> : null}</PageHead>
    <div className="at-detail-grid">
      <div className="at-col">
      <section className="kutu at-hero"><div className="at-hero-head"><div><Badge tone={statusTone(workshop.status)}>{statusName(workshop.status)}</Badge><h2>{workshop.ageBand ? `${workshop.ageBand} yaş grubu` : 'Yetişkin atölyesi'}</h2></div><div className="at-hero-number"><b>{workshop.capacity}</b><span>kişilik kapasite</span></div></div><dl><dt>Başlangıç</dt><dd>{dayText(workshop.startsOn, true)}</dd><dt>Oturum</dt><dd>{sessions.length} hafta</dd>{workshop.location ? <><dt>Yer</dt><dd>{workshop.location}</dd></> : null}{workshop.ownerName ? <><dt>Eğitmen</dt><dd>{workshop.ownerName}</dd></> : null}</dl></section>
      {canView ? <section className="kutu"><div className="at-section-head"><div><h2>Katılımcılar</h2><p className="silik">Katılımcı bilgilerini yalnız eğitmen, yönetici, baş editör ve izin verilen kişiler görür.</p></div>{canEdit ? <button type="button" className="dg" onClick={() => setStudentOpen(true)}>Katılımcı ekle</button> : null}</div>{canView ? students.loading ? <Loadable loading error={students.error} onRetry={students.reload} /> : students.error ? <Loadable loading={false} error={students.error} onRetry={students.reload} /> : listedStudents.length ? <ul className="at-student-list">{listedStudents.map((student) => <li key={student.id}><div><b>{student.displayName}</b><span>{statusName(student.status)}</span></div>{canEdit || me.role === 'admin' ? <div className="at-row-actions">{canEdit && student.status !== 'withdrawn' ? <><button type="button" className="dg" onClick={() => setEditingStudent(student)}>Katılımcıyı düzenle</button><button type="button" className="dg tehlike" onClick={() => setConfirm({ title: 'Katılımcıyı çıkar', message: `${student.displayName} atölyeden çıkarılacak. Katılımcı kaydı silinmez, durumu çıkarıldı olarak işaretlenir.`, actionLabel: 'Katılımcıyı çıkar', run: async () => { await api(`/api/workshops/${encodeURIComponent(id)}/students/${encodeURIComponent(student.id)}?version=${encodeURIComponent(String(versionValue(student.version)))}`, 'DELETE'); notify('Katılımcı çıkarıldı.'); refreshAll(); } })}>Katılımcıyı çıkar</button></> : null}<Sil kind="student" id={student.id} name={student.displayName} onDone={refreshAll} /></div> : null}</li>)}</ul> : <Empty>{canEdit ? 'Henüz katılımcı yok. Listeye ilk kişiyi ekleyebilirsin.' : 'Bu atölyede henüz katılımcı yok.'}</Empty> : <p className="silik">Bu atölyenin katılımcı listesi senin hesabına açık değil.</p>}</section> : null}
      </div>
      <div className="at-col">
      <section className="kutu"><div className="at-section-head"><div><h2>Haftalık oturumlar</h2><p className="silik">{canView ? 'Bir haftayı seçerek o haftanın yoklamasını aç.' : 'Bu atölyeyi başka bir eğitmen yürütüyor. Takvimini görebilirsin; katılımcı bilgileri ve ödevler gizlidir.'}</p></div>{canEdit ? <button type="button" className="dg" onClick={() => setAddingSession(true)}>Oturum ekle</button> : null}</div>{sessions.length ? <div className="at-session-list">{sessions.map((session) => <div className="at-session-row" key={session.id}><button type="button" className={`at-session ${selectedSessionId === session.id ? 'selected' : ''}`} onClick={() => setSelectedSessionId(session.id)}><span className="at-week">{session.weekNumber}</span><span><b>{session.weekNumber}. hafta</b><small>{momentText(session.startsAt)}, {Math.round((Date.parse(session.endsAt) - Date.parse(session.startsAt)) / 60000)} dakika</small></span><Badge tone={statusTone(session.status)}>{statusName(session.status)}</Badge></button>{(canEdit || me.role === 'admin') && selectedSessionId === session.id ? <div className="at-row-actions">{canEdit ? <><button type="button" className="dg" onClick={() => setEditingSession(session)}>Oturumu düzenle</button>{['planned', 'ready'].includes(session.status) ? <button type="button" className="dg" onClick={() => { void run(() => api(`/api/workshops/${encodeURIComponent(id)}/sessions/${encodeURIComponent(session.id)}`, 'PATCH', { status: 'in_progress', version: session.version }), 'Oturum başladı.'); }}>Oturumu başlat</button> : null}{session.status === 'in_progress' ? <button type="button" className="dg" onClick={() => { void run(() => api(`/api/workshops/${encodeURIComponent(id)}/sessions/${encodeURIComponent(session.id)}`, 'PATCH', { status: 'completed', version: session.version }), 'Oturum tamamlandı.'); }}>Oturumu tamamla</button> : null}{['planned', 'ready', 'in_progress'].includes(session.status) ? <button type="button" className="dg tehlike" onClick={() => setConfirm({ title: 'Oturumu iptal et', message: 'Oturum iptal edilecek ve takvimden kaldırılacak. Bu işlem geri alınamaz.', actionLabel: 'Oturumu iptal et', run: async () => { await api(`/api/workshops/${encodeURIComponent(id)}/sessions/${encodeURIComponent(session.id)}`, 'PATCH', { status: 'cancelled', version: session.version }); notify('Oturum iptal edildi.'); refreshAll(); } })}>Oturumu iptal et</button> : null}</> : null}<Sil kind="session" id={session.id} name={`${session.weekNumber}. hafta oturumu`} onDone={() => { detail.reload(); homework.reload(); }} onRestored={refreshAll} /></div> : null}</div>)}</div> : <Empty>Bu atölyede henüz oturum yok.</Empty>}</section>
      </div>
      {canView ? <section className="kutu at-wide" ref={attendanceRef}><div className="at-section-head"><div><h2>Yoklama</h2><p className="silik">{canEdit ? 'Seçili oturum için her katılımcının durumunu kaydet.' : 'Seçili oturumun yoklaması. Kaydı atölyenin eğitmeni tutar.'}</p></div></div>{selectedSessionId ? attendance.loading ? <Loadable loading error={attendance.error} onRetry={attendance.reload} /> : attendance.error ? <Loadable loading={false} error={attendance.error} onRetry={attendance.reload} /> : activeStudents.length ? <div className="at-attendance-list">{activeStudents.map((student) => canEdit ? <AttendanceRow key={student.id} student={student} current={attendanceByStudent.get(student.id)} onSaved={saveAttendance} /> : <AttendanceReadRow key={student.id} student={student} current={attendanceByStudent.get(student.id)} />)}</div> : <Empty>{canEdit ? 'Yoklama almak için önce katılımcı ekle.' : 'Bu atölyede henüz katılımcı yok.'}</Empty> : <Empty>Yoklama için bir oturum seç.</Empty>}</section> : null}
      {canView ? <section className="kutu"><div className="at-section-head"><div><h2>Haftalık plan</h2><p className="silik">Her haftanın hedefini ve kapanış durumunu izle.</p></div>{canEdit ? <button type="button" className="dg" onClick={() => setPlanOpen(true)}>Plan ekle</button> : null}</div>{plans.length ? <div className="at-plan-list">{plans.map((plan) => <div className="at-plan" key={plan.id}><span className="at-week">{plan.weekNumber}</span><div><b>{plan.weekNumber}. hafta</b><p>{plan.objective || 'Hedef girilmemiş.'}</p></div><Badge tone={statusTone(plan.status)}>{statusName(plan.status)}</Badge>{canEdit || me.role === 'admin' ? <div className="at-row-actions">{canEdit ? <><button type="button" className="dg" onClick={() => setEditingPlan(plan)}>Planı düzenle</button>{plan.status !== 'closed' ? <button type="button" className="dg tehlike" onClick={() => setConfirm({ title: 'Haftalık planı kapat', message: 'Plan kapanacak. Önce yoklama, ödev ve geri bildirimlerin tamamlanmış olması gerekir.', actionLabel: 'Planı kapat', run: async () => { await api(`/api/workshops/${encodeURIComponent(id)}/plans/${encodeURIComponent(plan.id)}?version=${encodeURIComponent(String(versionValue(plan.version)))}`, 'DELETE'); notify('Haftalık plan kapatıldı.'); refreshAll(); } })}>Planı kapat</button> : null}</> : null}<Sil kind="plan" id={plan.id} name={`${plan.weekNumber}. hafta planı`} onDone={refreshAll} /></div> : null}</div>)}</div> : <Empty>Henüz haftalık plan yok.</Empty>}</section> : null}
      {canView ? <section className="kutu"><div className="at-section-head"><div><h2>Ödevler</h2><p className="silik">Katılımcılara verilen ödevleri ve teslim durumlarını takip et.</p></div>{canEdit ? <button type="button" className="dg" onClick={() => setHomeworkOpen(true)} disabled={!activeStudents.length || !plans.length}>Ödev ekle</button> : null}</div>{homework.loading ? <Loadable loading error={homework.error} onRetry={homework.reload} /> : homework.error ? <Loadable loading={false} error={homework.error} onRetry={homework.reload} /> : homework.data?.homework.length ? <div className="at-homework-list">{homework.data.homework.map((item) => <div className="at-homework" key={item.id}><div><b>{item.title}</b><p>Hafta {item.weekNumber}, {canView ? studentForHomework(item) : 'Katılımcı'}</p></div><div className="at-homework-side"><Badge tone={statusTone(item.status)}>{statusName(item.status)}</Badge>{item.dueAt ? <small>{momentText(item.dueAt)}</small> : null}<div className="at-row-actions"><button type="button" className="dg" onClick={() => setSubmissionHomework(item)}>Teslimleri gör</button>{canEdit ? <><button type="button" className="dg" onClick={() => setEditingHomework(item)}>Ödevi düzenle</button>{item.status !== 'excused' ? <button type="button" className="dg tehlike" onClick={() => setConfirm({ title: 'Ödevden muaf tut', message: 'Katılımcı bu ödevden muaf sayılacak. Ödev listede geçmiş kayıt olarak kalır.', actionLabel: 'Muaf tut', run: async () => { await api(`/api/workshops/${encodeURIComponent(id)}/homework/${encodeURIComponent(item.id)}?version=${encodeURIComponent(String(versionValue(item.version)))}`, 'DELETE'); notify('Katılımcı bu ödevden muaf tutuldu.'); refreshAll(); } })}>Muaf tut</button> : null}</> : null}<Sil kind="homework" id={item.id} name={item.title} onDone={refreshAll} /></div></div></div>)}</div> : <Empty>Henüz ödev yok.</Empty>}</section> : null}
    </div>
    {canView ? <AtolyeIzinleri workshopId={id} students={activeStudents} canEdit={canEdit} notify={notify} /> : null}
    {canView ? <IslemGecmisi path={`/api/workshops/${id}/audit`} /> : null}
    {confirm ? <ConfirmDialog title={confirm.title} message={confirm.message} actionLabel={confirm.actionLabel} onClose={() => setConfirm(null)} onConfirm={confirm.run} onConflict={conflict} /> : null}
    {editingWorkshop ? <EditWorkshopDialog workshop={workshop} onClose={() => setEditingWorkshop(false)} onSaved={() => { notify('Atölye güncellendi.'); refreshAll(); }} onConflict={conflict} /> : null}
    {studentOpen ? <AddStudentDialog workshopId={id} onClose={() => setStudentOpen(false)} onSaved={() => { notify('Katılımcı eklendi.'); refreshAll(); }} /> : null}
    {editingStudent ? <StudentEditDialog workshopId={id} student={allStudents.find((item) => item.id === editingStudent.id) ?? editingStudent} onClose={() => setEditingStudent(null)} onSaved={() => { notify('Katılımcı güncellendi.'); refreshAll(); }} onConflict={conflict} /> : null}
    {addingSession ? <SessionAddDialog workshopId={id} sessions={sessions} onClose={() => setAddingSession(false)} onSaved={() => { notify('Oturum eklendi.'); refreshAll(); }} /> : null}
    {editingSession ? <SessionEditDialog workshopId={id} session={sessions.find((item) => item.id === editingSession.id) ?? editingSession} onClose={() => setEditingSession(null)} onSaved={() => { notify('Oturum güncellendi.'); refreshAll(); }} onConflict={conflict} /> : null}
    {planOpen || editingPlan ? <PlanDialog workshopId={id} nextWeek={Math.max(0, ...plans.map((item) => item.weekNumber)) + 1} plan={editingPlan ? plans.find((item) => item.id === editingPlan.id) ?? editingPlan : undefined} onClose={() => { setPlanOpen(false); setEditingPlan(null); }} onSaved={() => { notify(editingPlan ? 'Haftalık plan güncellendi.' : 'Haftalık plan eklendi.'); refreshAll(); }} onConflict={conflict} /> : null}
    {homeworkOpen || editingHomework ? <HomeworkDialog workshopId={id} plans={editingHomework ? plans : plans.filter((plan) => plan.status !== 'closed')} students={editingHomework ? allStudents : activeStudents} homework={editingHomework ? homework.data?.homework.find((item) => item.id === editingHomework.id) ?? editingHomework : undefined} onClose={() => { setHomeworkOpen(false); setEditingHomework(null); }} onSaved={() => { notify(editingHomework ? 'Ödev güncellendi.' : 'Ödev eklendi.'); refreshAll(); }} onConflict={conflict} /> : null}
    {submissionHomework ? <SubmissionDialog workshopId={id} assignment={submissionHomework} studentName={studentForHomework(submissionHomework)} canManage={canManage} onClose={() => setSubmissionHomework(null)} onConflict={conflict} /> : null}
  </>;
}

export default function AtolyelerScreen() {
  const { route } = usePanel();
  return route.id ? <WorkshopDetail id={route.id} /> : <WorkshopList />;
}
