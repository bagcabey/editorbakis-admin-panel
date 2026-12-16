'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { BrandLogo, Icon, type IconName } from './icons.js';

type View = 'home' | 'works' | 'calendar' | 'workshops' | 'team' | 'audit' | 'profile' | 'settings';
type User = { id: string; email: string; displayName: string; memberships: { workspaceId: string; role: string }[] };
type Availability = { id?: string; weekday: number; startsLocal: string; endsLocal: string; label?: string; isActive?: boolean };
type Profile = { id: string; displayName: string; headline?: string; bio?: string; timezone: string; status: string; version: number; availability: Availability[] };
type Member = { id: string; displayName: string; role: string; headline?: string; status: string; workCount: number; workshopCount: number };
type Service = { id: string; code: string; name: string; domain: string; kind: string; dataClass: string };
type WorkService = { id: string; code: string; name: string; status: string; ownerId?: string };
type Work = { id: string; title: string; authorDisplayName: string | null; status: string; version: number; primaryEditorId: string | null; primaryEditorName: string; canManage?: boolean; taskCount: number; completedTaskCount: number; services: WorkService[] };
type WorkOperation = { id: string; code: string; status: string; version: number; taskId?: string | null; taskStatus?: string | null; progress?: number | null };
type WorkDetail = { work: { id: string; title: string; authorDisplayName: string | null; status: string; version: number; primaryEditorName: string; canManage: boolean }; services: WorkService[]; operations?: WorkOperation[] };
type EditorTaskResponse = { data: { id: string; status: string; progress: number; version: number } };
type OperationDraft = { progress: string; taskStatus: string };
type CalendarEvent = { id: string; title: string; eventKind: string; startsAt: string; endsAt: string; timezone: string; status: string; version: number; ownerId: string; ownerName: string; description?: string };
type Workshop = { id: string; title: string; ageBand?: string; capacity: number; startsOn: string; endsOn?: string; timezone: string; status: string; location?: string; description?: string; version: number; ownerId: string; ownerName: string; studentCount: number | null; sessionCount: number };
type WorkshopPlan = { id: string; weekNumber: number; objective: string; status: string; closedAt?: string | null };
type WorkshopStudent = { id: string; displayName: string; status: string; version?: string };
type TeamLoad = { editorId: string; displayName: string; scheduledMinutes: number; capacityMinutes: number; occupancyPercent: number };
type Data = { user: User; workspaceId: string; profile: Profile | null; team: Member[]; teamLoad: TeamLoad[]; services: Service[]; works: Work[]; calendar: CalendarEvent[]; workshops: Workshop[] };
type IncidentSummary = { id: string; title: string; summary: string; severity: string; status: string; ownerName: string; updatedAt: string; linkCount: number; timelineCount: number; evidenceCount: number };
type ViewAsResult = { viewAs: { grantId: string; subjectUserId: string; expiresAt: string; readOnly: boolean; pii: boolean }; projection: { subject: { displayName: string; role: string; status: string }; workload: { workCount: number; workshopCount: number; scheduledMinutes: number; capacityMinutes: number; occupancyPercent: number | null }; privacy: { readOnly: boolean; pii: boolean; redactedFields: string[] } } };

const weekdays = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const dateLabel = (value: string) => new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
export function dayLabel(value: string | null | undefined): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return 'Tarih belirtilmedi';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T12:00:00`) : new Date(raw);
  return Number.isNaN(date.getTime())
    ? 'Tarih belirtilmedi'
    : new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}
const statusLabel: Record<string, string> = { planned: 'Planlandı', active: 'Aktif', in_progress: 'Devam ediyor', ready_for_review: 'İnceleme bekliyor', waiting_for_input: 'Bilgi bekliyor', completed: 'Tamamlandı', draft: 'Taslak', awaiting_acceptance: 'Onay bekliyor', accepted: 'Kabul edildi', blocked: 'Bloklu', cancelled: 'İptal', archived: 'Arşiv' };
const workStatusOptions = ['draft', 'awaiting_acceptance', 'planned', 'active', 'waiting_on_client', 'completed', 'archived', 'cancelled', 'blocked'];
const taskStatusTransitions: Record<string, string[]> = { backlog: ['planned', 'cancelled'], planned: ['in_progress', 'cancelled'], in_progress: ['ready_for_review', 'cancelled'], ready_for_review: ['completed', 'in_progress'], completed: [], blocked: ['planned', 'in_progress', 'cancelled'], waiting_for_input: ['planned', 'in_progress', 'cancelled'], cancelled: [] };

function canManageWork(work: Work, userId: string): boolean {
  return work.canManage === true || work.primaryEditorId === userId;
}

function activeWorkspaceRole(user: User, workspaceId: string): string {
  return user.memberships.find((membership) => membership.workspaceId === workspaceId)?.role ?? 'editor';
}

function isWorkspaceAdmin(user: User, workspaceId: string): boolean {
  return activeWorkspaceRole(user, workspaceId) === 'admin';
}

function initials(displayName: string): string {
  return displayName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
}

const SESSION_EXPIRED_EVENT = 'editorbakis:session-expired';

const errorMessages: Record<string, string> = {
  UNAUTHENTICATED: 'Oturumun sona erdi. Yeniden giriş yap.',
  INVALID_CREDENTIALS: 'E-posta veya şifre hatalı.',
  ACCOUNT_TEMPORARILY_LOCKED: 'Çok fazla başarısız deneme yapıldı. Bir süre sonra tekrar dene.',
  BOOTSTRAP_NOT_ALLOWED: 'İlk kurulum şu anda kullanılamıyor.',
  BOOTSTRAP_ALREADY_COMPLETE: 'Çalışma alanı kurulumu daha önce tamamlandı.',
  INVALID_BOOTSTRAP_INPUT: 'Kurulum bilgilerini kontrol et.',
  REGISTRATION_INPUT_INVALID: 'Davetli kayıt bilgilerini kontrol et.',
  INVITATION_INVALID_OR_EXPIRED: 'Davet geçersiz veya süresi dolmuş.',
  EMAIL_ALREADY_EXISTS: 'Bu e-posta ile kayıtlı bir hesap zaten var.',
  EMAIL_PROVIDER_NOT_CONFIGURED: 'Davet e-postası servisi henüz yapılandırılmamış. Vercel e-posta ayarlarını tamamla.',
  INVITATION_EMAIL_SEND_FAILED: 'Davet kaydı oluşturuldu ancak e-posta gönderilemedi. Ayarları kontrol edip yeniden gönder.',
  INVITATION_DELIVERY_UNAVAILABLE: 'Davet servisi şu anda kullanılamıyor. Veritabanı güncellemesi ve e-posta ayarları kontrol edilmeli.',
  DATABASE_MIGRATION_REQUIRED: 'Sunucu veritabanı güncellemesi eksik. Yönetici migration adımını tamamlamalı.',
  INSUFFICIENT_ROLE: 'Bu işlem için ekip rolün yeterli değil.',
  WORKSHOP_OWNER_REQUIRED: 'Bu işlem yalnızca atölye sahibine açık.',
  CALENDAR_OWNER_REQUIRED: 'Bu işlem yalnızca etkinlik sahibine açık.',
  WORK_INPUT_INVALID: 'İş adı, yazar ve en az bir hizmet gerekli.',
  CALENDAR_INPUT_INVALID: 'Takvim alanlarını kontrol et.',
  WORKSHOP_INPUT_INVALID: 'Atölye alanlarını kontrol et.',
  STUDENT_NAME_INVALID: 'Öğrenci adı 2–160 karakter olmalı.',
  WEEKLY_PLAN_INVALID: 'Haftalık plan için hafta ve hedef gerekli.',
  VERSION_REQUIRED: 'Kayıt sürümü eksik. Veriyi yenileyip tekrar dene.',
  VERSION_CONFLICT: 'Kayıt başka bir işlemle değişti. Veriyi yenileyip tekrar dene.',
  INTERNAL_ERROR: 'Sunucuda beklenmeyen bir hata oluştu. Tekrar dene.',
};

class ApiRequestError extends Error {
  constructor(public readonly code: string, public readonly status: number, public readonly details?: unknown) {
    super(errorMessages[code] ?? (status >= 500 ? 'Sunucuda beklenmeyen bir hata oluştu. Tekrar dene.' : `İşlem tamamlanamadı (${code}).`));
    this.name = 'ApiRequestError';
  }
}

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...options, credentials: 'same-origin', headers: { accept: 'application/json', 'content-type': 'application/json', ...(options?.headers ?? {}) } });
  const parsed = await response.json().catch(() => ({}));
  const body = parsed && typeof parsed === 'object' ? parsed as { error?: unknown; details?: unknown } : {};
  if (!response.ok) {
    const code = typeof body.error === 'string' ? body.error : 'REQUEST_FAILED';
    if (response.status === 401 && !path.startsWith('/api/auth/')) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    throw new ApiRequestError(code, response.status, body.details);
  }
  return body as T;
}

type CalendarWallClock = { year: number; month: number; day: number; hour: number; minute: number; second: number };

function calendarPartsForZone(instant: Date, timeZone: string): CalendarWallClock {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, Number(part.value)]));
  const numberPart = (name: string): number => {
    const value = values[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('CALENDAR_LOCAL_TIME_INVALID');
    return value;
  };
  return { year: numberPart('year'), month: numberPart('month'), day: numberPart('day'), hour: numberPart('hour'), minute: numberPart('minute'), second: numberPart('second') };
}

function calendarZoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = calendarPartsForZone(instant, timeZone);
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - instant.getTime();
}

export function calendarLocalDateTimeToIso(localDate: string, localTime: string, timeZone: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(localTime)) throw new Error('CALENDAR_LOCAL_TIME_REQUIRED');
  try { new Intl.DateTimeFormat('en-US', { timeZone }).format(); } catch { throw new Error('CALENDAR_TIMEZONE_INVALID'); }
  const year = Number(localDate.slice(0, 4));
  const month = Number(localDate.slice(5, 7));
  const day = Number(localDate.slice(8, 10));
  const hour = Number(localTime.slice(0, 2));
  const minute = Number(localTime.slice(3, 5));
  const wallClockMs = Date.UTC(year, month - 1, day, hour, minute, 0);
  let instantMs = wallClockMs - calendarZoneOffsetMs(new Date(wallClockMs), timeZone);
  instantMs = wallClockMs - calendarZoneOffsetMs(new Date(instantMs), timeZone);
  const roundTrip = calendarPartsForZone(new Date(instantMs), timeZone);
  if (roundTrip.year !== year || roundTrip.month !== month || roundTrip.day !== day || roundTrip.hour !== hour || roundTrip.minute !== minute) throw new Error('CALENDAR_LOCAL_TIME_INVALID');
  return new Date(instantMs).toISOString();
}

export function calendarLocalWindowToIso(localStartDate: string, localStartTime: string, localEndDate: string, localEndTime: string, timeZone: string): { startsAt: string; endsAt: string } {
  const startsAt = calendarLocalDateTimeToIso(localStartDate, localStartTime, timeZone);
  const endsAt = calendarLocalDateTimeToIso(localEndDate, localEndTime, timeZone);
  if (Date.parse(endsAt) <= Date.parse(startsAt)) throw new Error('CALENDAR_TIME_RANGE_INVALID');
  return { startsAt, endsAt };
}

export function workshopFirstSessionToIso(localDateTime: string, timeZone: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})T(([01]\d|2[0-3]):[0-5]\d)$/.exec(localDateTime);
  if (!match) throw new Error('CALENDAR_LOCAL_TIME_REQUIRED');
  return calendarLocalDateTimeToIso(match[1]!, match[2]!, timeZone);
}

type CalendarFormSnapshot = { title: string; eventKind: string; startsOn: string; startsTime: string; endsOn: string; endsTime: string; description: string };

export function calendarFormValuesFromFormData(formData: Pick<FormData, 'get'>): CalendarFormSnapshot {
  const value = (name: string): string => {
    const raw = formData.get(name);
    return typeof raw === 'string' ? raw : '';
  };
  return {
    title: value('title'),
    eventKind: value('eventKind'),
    startsOn: value('startsOn'),
    startsTime: value('startsTime'),
    endsOn: value('endsOn'),
    endsTime: value('endsTime'),
    description: value('description'),
  };
}

function Logo() { return <div className="brand"><BrandLogo className="brand-logo" /></div>; }
function Pill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: string }) { return <span className={`pill ${tone}`}>{children}</span>; }
function Empty({ title, text, action, onClick }: { title: string; text: string; action: string; onClick: () => void }) { return <div className="empty"><b>{title}</b><span>{text}</span><button className="button button-soft" onClick={onClick}>{action}</button></div>; }

function Login({ onLoggedIn, notice }: { onLoggedIn: (user: User) => void; notice?: string }) {
  const [mode, setMode] = useState<'login' | 'bootstrap' | 'register'>('login'); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [displayName, setDisplayName] = useState(''); const [setupKey, setSetupKey] = useState(''); const [inviteToken, setInviteToken] = useState(''); const [bootstrapAvailable, setBootstrapAvailable] = useState(false); const [error, setError] = useState(notice ?? ''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (notice) setError(notice); }, [notice]);
  useEffect(() => { const invite = new URLSearchParams(window.location.search).get('invite'); if (invite) { setInviteToken(invite); setMode('register'); } fetch('/api/auth/me', { credentials: 'same-origin', headers: { accept: 'application/json' } }).then(async (response) => { const body = await response.json().catch(() => ({})) as { bootstrapAvailable?: unknown }; setBootstrapAvailable(Boolean(body.bootstrapAvailable)); }).catch(() => undefined); }, []);
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { const endpoint = mode === 'login' ? '/api/auth/login' : mode === 'bootstrap' ? '/api/auth/bootstrap' : '/api/auth/register'; const result = await api<{ user: User }>(endpoint, { method: 'POST', body: JSON.stringify({ email, password, displayName, setupKey, inviteToken }) }); onLoggedIn(result.user); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Giriş başarısız'); } finally { setBusy(false); } }
  return <main className="auth-shell"><div className="auth-art"><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-copy"><span className="eyebrow">Editör Bakış · Çalışma sistemi</span><h1>Dağınık işleri değil,<br /><em>ekosistemi</em> yönet.</h1><p>Editörlük, atölye ve takvim akışını aynı çalışma masasında güvenli biçimde buluştur.</p><div className="art-stats"><span><b>01</b> kendi takvimin</span><span><b>02</b> ekip özeti</span><span><b>03</b> kayıtlı akış</span></div></div></div><section className="auth-card"><Logo /><div className="auth-heading"><span className="eyebrow">Güvenli giriş</span><h2>{mode === 'login' ? 'Çalışma alanına gir' : mode === 'bootstrap' ? 'İlk yönetici hesabını aç' : 'Davetini tamamla'}</h2><p>{mode === 'login' ? 'Editör Bakış ekibinin ortak çalışma masasına devam et.' : mode === 'bootstrap' ? 'Bu adım yalnızca boş çalışma alanının ilk kurulumu içindir.' : 'Yönetici davetiyle kendi hesabını oluştur; profil ve takvim alanın sana ait olsun.'}</p></div><form onSubmit={submit}>{(mode === 'bootstrap' || mode === 'register') && <label>Ad soyad<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" required /></label>}{mode === 'bootstrap' && <label>Kurulum anahtarı<input value={setupKey} onChange={(event) => setSetupKey(event.target.value)} required /></label>}{mode === 'register' && <label>Davet anahtarı<input value={inviteToken} onChange={(event) => setInviteToken(event.target.value)} required /></label>}<label>E-posta<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label><label>Şifre<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? 8 : 10} required /></label>{error && <div className="form-error">{error}</div>}<button className="button button-primary button-wide" disabled={busy}>{busy ? 'İşleniyor…' : mode === 'login' ? 'Giriş yap' : mode === 'bootstrap' ? 'Çalışma alanını kur' : 'Hesabımı oluştur'}</button></form><div className="auth-foot">{bootstrapAvailable && <button className="text-button" onClick={() => { setMode(mode === 'bootstrap' ? 'login' : 'bootstrap'); setError(''); }}>{mode === 'bootstrap' ? 'Giriş ekranına dön' : 'İlk kurulumu aç'}</button>}{mode === 'login' && !bootstrapAvailable && <button className="text-button" onClick={() => { setMode('register'); setError(''); }}>Davetim var</button>}<span>Oturumlar şifreli ve süreli tutulur.</span></div></section></main>;
}

function Shell({ view, setView, user, workspaceId, onLogout, children }: { view: View; setView: (view: View) => void; user: User; workspaceId: string; onLogout: () => void; children: React.ReactNode }) {
  const nav: [View, IconName, string][] = [
    ['home', 'dashboard', 'Çalışma masası'],
    ['works', 'works', 'Eserler & işler'],
    ['calendar', 'calendar', 'Takvim'],
    ['workshops', 'workshop', 'Atölyeler'],
    ['team', 'team', 'Ekip & yetki'],
    ...(isWorkspaceAdmin(user, workspaceId) ? [['audit', 'alert', 'Denetim Merkezi'] as [View, IconName, string]] : []),
    ['profile', 'profile', 'Profilim'],
    ['settings', 'settings', 'Ayarlar'],
  ];
  return <div className="app-shell"><aside className="sidebar"><Logo /><div className="sidebar-caption">ÇALIŞMA ALANI</div><nav>{nav.map(([key, icon, label]) => <button key={key} className={view === key ? 'active' : ''} onClick={() => setView(key)}><Icon name={icon} size={17} />{label}{key === 'works' && <small>canlı</small>}</button>)}</nav><div className="sidebar-bottom"><div className="security-note"><Icon name="lock" size={17} /><p><b>Sınırları belli</b><br />Her editör yalnız kendi alanını değiştirir.</p></div><button className="user-chip" onClick={() => setView('profile')}><span className="avatar">{initials(user.displayName)}</span><span><b>{user.displayName}</b><small>{user.email}</small></span><Icon name="chevron-right" size={16} /></button><button className="logout" onClick={onLogout}>Oturumu kapat</button></div></aside><main className="main-area"><header className="topbar"><div><span className="crumb">Editör Bakış <b>/</b> ortak çalışma alanı</span><span className="top-date">16 Aralık 2026 · Çarşamba</span></div><div className="top-actions"><button className="icon-button" aria-label="Bildirimler"><Icon name="bell" size={17} /><span className="notification-dot" /></button><button className="button button-soft" onClick={() => setView('profile')}>Profilim</button></div></header><div className="content">{children}</div></main></div>;
}

function StatCard({ value, label, accent }: { value: string | number; label: string; accent: string }) { return <div className={`stat-card ${accent}`}><span className="stat-value">{value}</span><span className="stat-label">{label}</span></div>; }
function Home({ data, setView }: { data: Data; setView: (view: View) => void }) {
  const ownWorks = data.works.filter((work) => work.primaryEditorId === data.user.id);
  const ownEvents = data.calendar.filter((event) => event.ownerId === data.user.id);
  const ownWorkshops = data.workshops.filter((workshop) => workshop.ownerId === data.user.id);
  const admin = isWorkspaceAdmin(data.user, data.workspaceId);
  return <>
    <div className="page-head">
      <div><span className="eyebrow">ORTAK ÇALIŞMA ALANI</span><h1>Çalışma masası</h1><p>Bugünün yönünü gör; ayrıntıyı ait olduğu çalışma alanında yönet.</p></div>
      <div className="top-actions"><button className="button button-soft" onClick={() => setView('works')}>İşlere git</button><button className="button button-primary" onClick={() => setView('calendar')}>Takvimi aç</button></div>
    </div>
    <div className="stat-grid"><StatCard value={ownWorks.length} label="Bana ait iş" accent="plum" /><StatCard value={ownWorkshops.length} label="Yürüttüğüm atölye" accent="yellow" /><StatCard value={ownEvents.length} label="Yaklaşan etkinlik" accent="sage" /><StatCard value={data.team.length} label="Aktif ekip" accent="sky" /></div>
    <div className="dashboard-grid">
      <section className="panel"><div className="panel-head"><div><span className="eyebrow">HIZLI YÖN</span><h2>Bir sonraki adım</h2><p>Çalışma masasını özet olarak tut; kayıtları ilgili bölümde aç.</p></div></div><div className="compact-list">
        <div className="compact-row"><div><b>Eserler & işler</b><small>{ownWorks.length ? `${ownWorks.length} işin güncel kapsamını yönet.` : 'İlk editoryal işini oluştur.'}</small></div><button className="link-button" onClick={() => setView('works')}>Aç</button></div>
        <div className="compact-row"><div><b>Atölyeler</b><small>{ownWorkshops.length ? `${ownWorkshops.length} programın öğrenci ve oturumlarını takip et.` : 'İlk programını planla.'}</small></div><button className="link-button" onClick={() => setView('workshops')}>Aç</button></div>
        <div className="compact-row"><div><b>Profilim</b><small>Uygunluk, fotoğraf ve zaman dilimini güncel tut.</small></div><button className="link-button" onClick={() => setView('profile')}>Aç</button></div>
      </div></section>
      <section className="panel"><div className="panel-head"><div><span className="eyebrow">KENDİ AKIŞIN</span><h2>Özet</h2><p>Takvim, iş ve atölye ayrıntıları kendi bölümlerinde açılır.</p></div></div><div className="compact-list">
        <div className="compact-row"><div><b>Takvim</b><small>{ownEvents.length ? `${ownEvents.length} kişisel etkinlik planlı.` : 'Henüz kişisel etkinlik yok.'}</small></div><button className="link-button" onClick={() => setView('calendar')}>Takvime git</button></div>
        <div className="compact-row"><div><b>İş kuyruğu</b><small>{ownWorks.length ? `${ownWorks.filter((work) => work.status !== 'completed').length} iş tamamlanmayı bekliyor.` : 'İş kuyruğun boş.'}</small></div><button className="link-button" onClick={() => setView('works')}>İşlere git</button></div>
        <div className="compact-row"><div><b>Atölye ritmi</b><small>{ownWorkshops.length ? 'Program detaylarını, öğrencileri ve haftalık planı aç.' : 'Atölye kaydı yok.'}</small></div><button className="link-button" onClick={() => setView('workshops')}>Atölyelere git</button></div>
      </div></section>
    </div>
    {admin && <section className="panel panel-accent"><div className="panel-head"><div><span className="eyebrow">YÖNETİCİ ALANI</span><h2>Denetim Merkezi</h2><p>Operasyon sorunlarını ve güvenlik olaylarını yönetici görünümünde, salt okunur özet olarak incele.</p></div><button className="button button-dark" onClick={() => setView('audit')}>Denetim Merkezini aç</button></div></section>}
  </>;
}

function LegacyHome({ data, setView }: { data: Data; setView: (view: View) => void }) {
  const ownWorks = data.works.filter((work) => work.primaryEditorId === data.user.id); const ownEvents = data.calendar.filter((event) => event.ownerId === data.user.id).slice(0, 4); const ownWorkshops = data.workshops.filter((workshop) => workshop.ownerId === data.user.id);
  const nextEvents = ownEvents.slice(0, 3); const nextWorks = ownWorks.slice(0, 3); const nextWorkshops = ownWorkshops.slice(0, 3);
  return <><div className="page-head"><div><span className="eyebrow">ORTAK ÇALIŞMA ALANI</span><h1>Çalışma masası</h1><p>Bugünün yönünü gör, kendi akışına doğrudan geç.</p></div><div className="top-actions"><button className="button button-soft" onClick={() => setView('works')}>İşlere git</button><button className="button button-primary" onClick={() => setView('calendar')}>Takvimi aç</button></div></div><div className="stat-grid"><StatCard value={ownWorks.length} label="Bana ait iş" accent="plum" /><StatCard value={ownEvents.length} label="Yaklaşan etkinlik" accent="sage" /><StatCard value={ownWorkshops.length} label="Yürüttüğüm atölye" accent="yellow" /><StatCard value={data.team.length} label="Aktif ekip" accent="sky" /></div><div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><span className="eyebrow">BUGÜNÜN YÖNÜ</span><h2>Yaklaşan takvim</h2></div><button className="link-button" onClick={() => setView('calendar')}>Tüm takvim →</button></div>{nextEvents.length ? <div className="timeline">{nextEvents.map((event) => <div className="timeline-row" key={event.id}><time>{dateLabel(event.startsAt)}</time><div className="timeline-line"><span className="timeline-dot" /><div><b>{event.title}</b><small>{event.eventKind === 'workshop' ? 'Atölye oturumu' : 'Kişisel takvim'} · {event.timezone}</small></div></div><Pill tone={event.status === 'completed' ? 'green' : 'plum'}>{statusLabel[event.status] ?? event.status}</Pill></div>)}</div> : <Empty title="Takvimin boş" text="İlk çalışma bloğunu ekleyerek gününü başlat." action="Takvime git" onClick={() => setView('calendar')} />}</section><section className="panel"><div className="panel-head"><div><span className="eyebrow">HIZLI YÖN</span><h2>Bir sonraki adım</h2></div></div><div className="compact-list"><div className="compact-row"><div><b>Eserler & işler</b><small>{ownWorks.length ? `${ownWorks.length} işin güncel kapsamını yönet.` : 'İlk editoryal işini oluştur.'}</small></div><button className="link-button" onClick={() => setView('works')}>Aç</button></div><div className="compact-row"><div><b>Atölyeler</b><small>{ownWorkshops.length ? `${ownWorkshops.length} programın takibini sürdür.` : 'İlk programını planla.'}</small></div><button className="link-button" onClick={() => setView('workshops')}>Aç</button></div><div className="compact-row"><div><b>Profilim</b><small>Uygunluk ve zaman dilimini güncel tut.</small></div><button className="link-button" onClick={() => setView('profile')}>Aç</button></div></div></section></div><div className="dashboard-grid lower"><section className="panel"><div className="panel-head"><div><span className="eyebrow">İŞ KUYRUĞUN</span><h2>Kendi işlerin</h2></div><button className="link-button" onClick={() => setView('works')}>Tümünü gör →</button></div>{nextWorks.length ? <div className="compact-list">{nextWorks.map((work) => <div className="compact-row" key={work.id}><div><b>{work.title}</b><small>{work.authorDisplayName ?? 'Yazar bilgisi gizli'} · {work.services?.length ?? 0} hizmet</small></div><Pill tone="yellow">{statusLabel[work.status] ?? work.status}</Pill></div>)}</div> : <Empty title="İş kuyruğun boş" text="İlk eseri kaydederek editoryal akışı başlat." action="Yeni iş oluştur" onClick={() => setView('works')} />}</section><section className="panel"><div className="panel-head"><div><span className="eyebrow">ATÖLYE RİTMİ</span><h2>Yürüttüğün programlar</h2></div><button className="link-button" onClick={() => setView('workshops')}>Atölyelere git →</button></div>{nextWorkshops.length ? <div className="compact-list">{nextWorkshops.map((workshop) => <div className="compact-row" key={workshop.id}><div><b>{workshop.title}</b><small>{dayLabel(workshop.startsOn)} · {workshop.studentCount ?? 0}/{workshop.capacity} öğrenci</small></div><Pill tone={workshop.status === 'active' ? 'green' : 'yellow'}>{statusLabel[workshop.status] ?? workshop.status}</Pill></div>)}</div> : <Empty title="Atölye kaydı yok" text="İlk programını oluşturup öğrenci ve oturum akışını kur." action="Atölye oluştur" onClick={() => setView('workshops')} />}</section></div></>;
  return <><div className="page-head"><div><span className="eyebrow">ORTAK ÇALIŞMA ALANI</span><h1>Günaydın, {data.user.displayName.split(' ')[0]}.</h1><p>Bugün ekibin ritmini ve kendi akışını aynı yerden gör.</p></div><button className="button button-primary" onClick={() => setView('works')}>＋ Yeni iş</button></div><div className="stat-grid"><StatCard value={ownWorks.length} label="Bana ait iş" accent="plum" /><StatCard value={ownWorkshops.length} label="Yürüttüğüm atölye" accent="yellow" /><StatCard value={ownEvents.length} label="Yaklaşan etkinlik" accent="sage" /><StatCard value={data.team.length} label="Aktif ekip" accent="sky" /></div><div className="dashboard-grid"><section className="panel panel-large"><div className="panel-head"><div><span className="eyebrow">KENDİ AKIŞIN</span><h2>Yaklaşan takvim</h2></div><button className="link-button" onClick={() => setView('calendar')}>Takvime git →</button></div>{ownEvents.length ? <div className="timeline">{ownEvents.map((event) => <div className="timeline-row" key={event.id}><time>{dateLabel(event.startsAt)}</time><div className="timeline-line"><span className="timeline-dot" /><div><b>{event.title}</b><small>{event.eventKind === 'workshop' ? 'Atölye oturumu' : 'Kişisel takvim'} · {event.timezone}</small></div></div><Pill tone={event.status === 'completed' ? 'green' : 'plum'}>{statusLabel[event.status] ?? event.status}</Pill></div>)}</div> : <Empty title="Takvimin boş" text="Kendi çalışma akışını oluşturmak için takvimine bir etkinlik ekle." action="Takvime git" onClick={() => setView('calendar')} />}</section><section className="panel"><div className="panel-head"><div><span className="eyebrow">EKİP ÖZETİ</span><h2>Bugün kim ne yapıyor?</h2></div><button className="link-button" onClick={() => setView('team')}>Ekip →</button></div><div className="team-mini">{data.team.slice(0, 5).map((member) => <div className="team-mini-row" key={member.id}><span className="avatar small">{member.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><div><b>{member.displayName}</b><small>{member.headline || (member.role === 'admin' ? 'Yönetici' : 'Editör')}</small></div><span className="mini-count">{member.workCount} iş</span></div>)}</div></section></div><div className="dashboard-grid lower"><section className="panel"><div className="panel-head"><div><span className="eyebrow">EDİTÖRLÜK</span><h2>Son işler</h2></div><button className="link-button" onClick={() => setView('works')}>Tümünü gör →</button></div><div className="compact-list">{ownWorks.slice(0, 4).map((work) => <div className="compact-row" key={work.id}><span className="work-icon">✦</span><div><b>{work.title}</b><small>{work.authorDisplayName ?? 'Yazar bilgisi gizli'} · {work.services?.length ?? 0} hizmet</small></div><Pill tone="yellow">{statusLabel[work.status] ?? work.status}</Pill></div>)}</div></section><section className="panel panel-accent"><span className="eyebrow">ATÖLYE NOTU</span><h2>Akışı sahibine bırak.</h2><p>Ekip görünürlüğü ortak ritmi gösterir; öğrenci ayrıntısı, kişisel not ve düzenleme yetkisi yalnızca sorumlu editörde kalır.</p><button className="button button-dark" onClick={() => setView('workshops')}>Atölyeleri yönet →</button></section></div></>;
}

function Works({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  const [showForm, setShowForm] = useState(false); const [title, setTitle] = useState(''); const [authorDisplayName, setAuthorDisplayName] = useState(''); const [serviceCodes, setServiceCodes] = useState<string[]>([]); const [error, setError] = useState('');
  const [selectedWork, setSelectedWork] = useState<Work | null>(null); const [workDetail, setWorkDetail] = useState<WorkDetail | null>(null); const [detailLoading, setDetailLoading] = useState(false); const [detailError, setDetailError] = useState(''); const [editTitle, setEditTitle] = useState(''); const [editAuthor, setEditAuthor] = useState(''); const [editStatus, setEditStatus] = useState('planned'); const [editServiceCodes, setEditServiceCodes] = useState<string[]>([]); const [operationDrafts, setOperationDrafts] = useState<Record<string, OperationDraft>>({}); const [operationBusy, setOperationBusy] = useState<string | null>(null);
  const editorial = data.services.filter((service) => service.domain === 'editorial');
  function seedWorkDetail(next: WorkDetail) { setWorkDetail(next); setEditTitle(next.work.title); setEditAuthor(next.work.authorDisplayName ?? ''); setEditStatus(next.work.status); setEditServiceCodes(next.services.filter((service) => service.status !== 'cancelled').map((service) => service.code)); setOperationDrafts(Object.fromEntries((next.operations ?? []).map((operation) => [operation.id, { progress: String(operation.progress ?? 0), taskStatus: operation.taskStatus ?? operation.status }] as const))); }
  async function loadWorkDetail(workId: string) { setDetailLoading(true); try { const next = await api<WorkDetail>(`/api/works/${workId}`); seedWorkDetail(next); } catch (caught) { setDetailError(caught instanceof Error ? caught.message : 'İş ayrıntıları yüklenemedi'); } finally { setDetailLoading(false); } }
  async function openWork(work: Work) { setSelectedWork(work); setWorkDetail(null); setDetailError(''); await loadWorkDetail(work.id); }
  async function submit(event: FormEvent) { event.preventDefault(); setError(''); try { await api('/api/works', { method: 'POST', body: JSON.stringify({ title, authorDisplayName, serviceCodes }) }); setShowForm(false); setTitle(''); setAuthorDisplayName(''); setServiceCodes([]); await refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'İş oluşturulamadı'); } }
  async function saveWork(event: FormEvent) { event.preventDefault(); if (!selectedWork || !workDetail?.work.canManage) return; setDetailError(''); try { await api(`/api/works/${selectedWork.id}`, { method: 'PATCH', body: JSON.stringify({ version: workDetail.work.version, title: editTitle, authorDisplayName: editAuthor, serviceCodes: editServiceCodes, status: editStatus }) }); await refresh(); await loadWorkDetail(selectedWork.id); } catch (caught) { setDetailError(caught instanceof Error ? caught.message : 'İş güncellenemedi'); } }
  function updateOperationDraft(operation: WorkOperation, patch: Partial<OperationDraft>) { setOperationDrafts((current) => ({ ...current, [operation.id]: { progress: String(operation.progress ?? 0), taskStatus: operation.taskStatus ?? operation.status, ...current[operation.id], ...patch } })); }
  async function saveOperation(operation: WorkOperation) { if (!workDetail?.work.canManage || !operation.taskId) return; const draft = operationDrafts[operation.id] ?? { progress: String(operation.progress ?? 0), taskStatus: operation.taskStatus ?? operation.status }; const progress = Number(draft.progress); if (!Number.isInteger(progress) || progress < 0 || progress > 100) { setDetailError('İlerleme 0 ile 100 arasında tam sayı olmalı.'); return; } setOperationBusy(operation.id); setDetailError(''); try { const current = await api<EditorTaskResponse>(`/api/editor-tasks/${operation.taskId}`); let task = current.data; if (task.progress !== progress) { const updated = await api<EditorTaskResponse>(`/api/editor-tasks/${operation.taskId}`, { method: 'PATCH', headers: { 'If-Match': `"${task.version}"` }, body: JSON.stringify({ progress }) }); task = updated.data; } if (task.status !== draft.taskStatus) { const transitioned = await api<EditorTaskResponse>(`/api/editor-tasks/${operation.taskId}`, { method: 'POST', headers: { 'If-Match': `"${task.version}"` }, body: JSON.stringify({ to: draft.taskStatus }) }); task = transitioned.data; } await refresh(); await loadWorkDetail(selectedWork!.id); } catch (caught) { setDetailError(caught instanceof Error ? caught.message : 'İşlem güncellenemedi'); } finally { setOperationBusy(null); } }
  return <><div className="page-head"><div><span className="eyebrow">EDİTORYAL AKIŞ</span><h1>Eserler & işler</h1><p>Hizmetleri menü kalabalığına çevirmeden, eser bazında kapsamlandır.</p></div><button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Yeni iş</button></div>{showForm && <form className="panel form-panel" onSubmit={submit}><div className="panel-head"><div><span className="eyebrow">YENİ KAYIT</span><h2>Editoryal iş oluştur</h2></div><button type="button" className="icon-button" onClick={() => setShowForm(false)}>×</button></div><div className="form-grid"><label>Eser adı<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Örn. Kıyıda Bir Ev" required /></label><label>Yazar / müşteri<input value={authorDisplayName} onChange={(event) => setAuthorDisplayName(event.target.value)} placeholder="Ad soyad" required /></label><div className="full"><span className="label">Bu eserde yapılacak hizmetler</span><div className="check-grid">{editorial.map((service) => <label className={`check-card ${serviceCodes.includes(service.code) ? 'selected' : ''}`} key={service.code}><input type="checkbox" checked={serviceCodes.includes(service.code)} onChange={(event) => setServiceCodes(event.target.checked ? [...serviceCodes, service.code] : serviceCodes.filter((code) => code !== service.code))} /><span><b>{service.name}</b><small>{service.code.replace('editorial.', '')}</small></span></label>)}</div></div></div>{error && <div className="form-error">{error}</div>}<div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Vazgeç</button><button className="button button-primary" disabled={!serviceCodes.length}>İşi oluştur</button></div></form>}<section className="panel"><div className="table-toolbar"><div><b>{data.works.length} kayıt</b><span> · ekipteki tüm işler</span></div><div className="filter-pills"><Pill tone="plum">Tümü {data.works.length}</Pill><Pill>Bana ait {data.works.filter((work) => canManageWork(work, data.user.id)).length}</Pill></div></div><div className="data-table"><div className="table-row table-header"><span>ESER</span><span>HİZMET KAPSAMI</span><span>SORUMLU</span><span>DURUM</span><span>İLERLEME</span></div>{data.works.length ? data.works.map((work) => <div className="table-row" key={work.id}><div><b>{work.title}</b><small>{work.authorDisplayName ?? 'Yazar bilgisi gizli'}</small><button type="button" className="link-button" onClick={() => { void openWork(work); }}>{canManageWork(work, data.user.id) ? 'Düzenle' : 'Detay'}</button></div><div className="service-tags">{(work.services ?? []).map((service) => <span key={service.id}>{service.name}</span>)}</div><div className="owner-cell"><span className="avatar tiny">{work.primaryEditorName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span>{work.primaryEditorName}</div><Pill tone={work.status === 'completed' ? 'green' : 'yellow'}>{statusLabel[work.status] ?? work.status}</Pill><div className="progress"><span><i style={{ width: `${work.taskCount ? Math.round((work.completedTaskCount / work.taskCount) * 100) : 0}%` }} /></span><small>{work.completedTaskCount}/{work.taskCount}</small></div></div>) : <div className="table-empty"><b>Henüz eser yok.</b><span>İlk işi oluşturarak editoryal kapsamı başlat.</span></div>}</div></section>{selectedWork && <div className="drawer-backdrop" onClick={() => setSelectedWork(null)}><aside className="drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">{workDetail?.work.canManage ? 'İŞ DÜZENLEME' : 'İŞ DETAYI'}</span><h2>{workDetail?.work.title ?? selectedWork.title}</h2></div><button type="button" className="icon-button" onClick={() => setSelectedWork(null)}>×</button></div>{detailLoading ? <div className="empty compact" role="status"><b>İş ayrıntıları yükleniyor…</b><span>Yetki ve güncel kapsam doğrulanıyor.</span></div> : workDetail ? workDetail.work.canManage ? <form onSubmit={saveWork}><div className="drawer-section"><div className="form-grid"><label>Eser adı<input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} required /></label><label>Yazar / müşteri<input value={editAuthor} onChange={(event) => setEditAuthor(event.target.value)} required /></label><label>İş durumu<select value={editStatus} onChange={(event) => setEditStatus(event.target.value)}>{workStatusOptions.map((status) => <option value={status} key={status}>{statusLabel[status] ?? status}</option>)}</select></label></div></div><div className="drawer-section"><div className="section-title"><h3>Hizmet kapsamı</h3><Pill tone="plum">{editServiceCodes.length} hizmet</Pill></div><div className="check-grid">{editorial.map((service) => <label className={`check-card ${editServiceCodes.includes(service.code) ? 'selected' : ''}`} key={service.code}><input type="checkbox" checked={editServiceCodes.includes(service.code)} onChange={(event) => setEditServiceCodes(event.target.checked ? [...editServiceCodes, service.code] : editServiceCodes.filter((code) => code !== service.code))} /><span><b>{service.name}</b><small>{service.code.replace('editorial.', '')}</small></span></label>)}</div></div><div className="drawer-section"><div className="section-title"><h3>İşlem durumu ve ilerleme</h3><Pill tone="green">{workDetail.operations?.length ?? 0} işlem</Pill></div>{workDetail.operations?.length ? workDetail.operations.map((operation) => { const draft = operationDrafts[operation.id] ?? { progress: String(operation.progress ?? 0), taskStatus: operation.taskStatus ?? operation.status }; const statusOptions = Array.from(new Set([draft.taskStatus, ...(taskStatusTransitions[draft.taskStatus] ?? []).filter((status) => status !== 'blocked' && status !== 'waiting_for_input')])); return <div className="drawer-section" key={operation.id}><div className="section-title"><div><b>{operation.code}</b><small>{statusLabel[operation.status] ?? operation.status}</small></div><Pill tone={operation.taskStatus === 'completed' ? 'green' : 'yellow'}>{statusLabel[draft.taskStatus] ?? draft.taskStatus}</Pill></div>{operation.taskId ? <div className="form-grid"><label>Durum<select value={draft.taskStatus} onChange={(event) => updateOperationDraft(operation, { taskStatus: event.target.value })}>{statusOptions.map((status) => <option value={status} key={status}>{statusLabel[status] ?? status}</option>)}</select></label><label>İlerleme<input type="number" min="0" max="100" value={draft.progress} onChange={(event) => updateOperationDraft(operation, { progress: event.target.value })} /></label><div className="form-actions full"><button type="button" className="button button-dark" disabled={operationBusy === operation.id} onClick={() => { void saveOperation(operation); }}>{operationBusy === operation.id ? 'Kaydediliyor…' : 'İşlemi güncelle'}</button></div></div> : <div className="empty compact"><b>İşlem görevi bulunamadı.</b><span>Bu satır yalnızca salt okunur özet olarak tutuluyor.</span></div>}</div>; }) : <div className="empty compact"><b>İşlem kaydı yok.</b><span>Bu iş için tanımlı işlem bulunmuyor.</span></div>}</div>{detailError && <div className="form-error">{detailError}</div>}<div className="form-actions"><button type="button" className="button button-soft" onClick={() => setSelectedWork(null)}>Kapat</button><button className="button button-primary">İşi kaydet</button></div></form> : <><div className="drawer-section"><div className="section-title"><h3>Hizmet kapsamı</h3><Pill>Salt okunur</Pill></div><div className="service-tags">{workDetail.services.map((service) => <span key={service.id}>{service.name}</span>)}</div></div><div className="drawer-section"><div className="info-stack"><span><b>Sorumlu editör</b>{workDetail.work.primaryEditorName}</span><span><b>Durum</b>{statusLabel[workDetail.work.status] ?? workDetail.work.status}</span><span><b>İlerleme</b>{selectedWork.completedTaskCount}/{selectedWork.taskCount} tamamlandı</span></div><p className="subtle">İşlem durumu ve ilerleme yalnızca sorumlu editör tarafından güncellenebilir.</p></div></> : <div className="empty compact"><b>İş ayrıntısı alınamadı.</b><span>Tekrar deneyebilirsin.</span></div>}</aside></div>}</>;
}

function Calendar({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [startsTime, setStartsTime] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [endsTime, setEndsTime] = useState('');
  const [eventKind, setEventKind] = useState('work');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const timezone = data.profile?.timezone;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      if (!timezone) throw new Error('PROFILE_TIMEZONE_REQUIRED');
      const snapshot = calendarFormValuesFromFormData(new FormData(event.currentTarget));
      setTitle(snapshot.title);
      setEventKind(snapshot.eventKind);
      setStartsOn(snapshot.startsOn);
      setStartsTime(snapshot.startsTime);
      setEndsOn(snapshot.endsOn);
      setEndsTime(snapshot.endsTime);
      setDescription(snapshot.description);
      const window = calendarLocalWindowToIso(snapshot.startsOn, snapshot.startsTime, snapshot.endsOn, snapshot.endsTime, timezone);
      await api('/api/calendar', { method: 'POST', body: JSON.stringify({ title: snapshot.title, ...window, eventKind: snapshot.eventKind, description: snapshot.description, visibility: 'team_summary', timezone }) });
      setShowForm(false);
      setTitle('');
      setStartsOn('');
      setStartsTime('');
      setEndsOn('');
      setEndsTime('');
      setDescription('');
      await refresh();
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : 'CALENDAR_INPUT_INVALID';
      const localMessage: Record<string, string> = {
        CALENDAR_LOCAL_TIME_REQUIRED: 'Başlangıç ve bitiş tarihi ile saati seçmelisin.',
        CALENDAR_LOCAL_TIME_INVALID: 'Seçtiğin yerel saat bu zaman diliminde geçerli değil.',
        CALENDAR_TIME_RANGE_INVALID: 'Bitiş zamanı başlangıçtan sonra olmalı.',
        CALENDAR_TIMEZONE_INVALID: 'Profil zaman dilimi geçersiz.',
        PROFILE_TIMEZONE_REQUIRED: 'Takvim kullanmadan önce Profilim alanında zaman dilimini kaydetmelisin.',
      };
      setError(localMessage[code] ?? code);
    }
  }

  const own = data.calendar.filter((event) => event.ownerId === data.user.id);
  const team = data.calendar.filter((event) => event.ownerId !== data.user.id);
  return <>
    <div className="page-head"><div><span className="eyebrow">ZAMAN & YOĞUNLUK</span><h1>Takvim</h1><p>Kendi takvimini yönet; ekip takvimini güvenli özet olarak izle.</p></div><button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Etkinlik ekle</button></div>
    <div className="scope-banner"><span className="scope-icon">◎</span><div><b>Kişisel düzenleme alanın</b><span>Buradaki etkinlikleri yalnızca sen değiştirebilirsin. Ekip görünümünde yalnız başlık, saat ve tür görünür.</span></div><Pill tone="green">Sahibi: {data.user.displayName}</Pill></div>
    {showForm && <form className="panel form-panel" onSubmit={submit} noValidate>
      <div className="panel-head"><div><span className="eyebrow">KİŞİSEL ETKİNLİK</span><h2>Takvime ekle</h2><p className="field-help">Tarih ve saati seçiciyle veya klavyeyle doldurabilirsin. Zaman dilimi: {timezone ?? 'Profilde tanımlı değil'}</p></div><button type="button" className="icon-button" onClick={() => setShowForm(false)}>×</button></div>
      <div className="form-grid">
        <label>Başlık<input name="title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Örn. Roman dosyası çalışma bloğu" required /></label>
        <label>Tür<select name="eventKind" value={eventKind} onChange={(event) => setEventKind(event.target.value)}><option value="work">İş</option><option value="meeting">Toplantı</option><option value="delivery">Teslim</option><option value="blocked">Bloklu zaman</option></select></label>
        <label>Başlangıç tarihi<input name="startsOn" type="date" value={startsOn} onInput={(event) => setStartsOn(event.currentTarget.value)} onChange={(event) => setStartsOn(event.currentTarget.value)} aria-label="Başlangıç tarihi" required /></label>
        <label>Başlangıç saati<input name="startsTime" type="time" value={startsTime} onInput={(event) => setStartsTime(event.currentTarget.value)} onChange={(event) => setStartsTime(event.currentTarget.value)} aria-label="Başlangıç saati" required /></label>
        <label>Bitiş tarihi<input name="endsOn" type="date" value={endsOn} onInput={(event) => setEndsOn(event.currentTarget.value)} onChange={(event) => setEndsOn(event.currentTarget.value)} aria-label="Bitiş tarihi" required /></label>
        <label>Bitiş saati<input name="endsTime" type="time" value={endsTime} onInput={(event) => setEndsTime(event.currentTarget.value)} onChange={(event) => setEndsTime(event.currentTarget.value)} aria-label="Bitiş saati" required /></label>
        <label className="full">Not<textarea name="description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Bu alan yalnızca senin görünümünde tutulur." /></label>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Vazgeç</button><button className="button button-primary">Etkinliği kaydet</button></div>
    </form>}
    <div className="calendar-layout"><section className="panel"><div className="panel-head"><div><span className="eyebrow">BENİM TAKVİMİM</span><h2>{own.length} etkinlik</h2></div><Pill tone="plum">Düzenlenebilir</Pill></div><div className="event-list">{own.length ? own.map((event) => <div className="event-card own" key={event.id}><div className="event-date"><b>{new Date(event.startsAt).getDate()}</b><small>{new Intl.DateTimeFormat('tr-TR', { month: 'short' }).format(new Date(event.startsAt))}</small></div><div><b>{event.title}</b><small>{dateLabel(event.startsAt)} – {new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(new Date(event.endsAt))} · {event.eventKind}</small>{event.description && <p>{event.description}</p>}</div><Pill tone="green">Benim</Pill></div>) : <Empty title="Kişisel takvim boş" text="İlk çalışma bloğunu, toplantını veya teslim zamanını ekle." action="Etkinlik ekle" onClick={() => setShowForm(true)} />}</div></section><section className="panel"><div className="panel-head"><div><span className="eyebrow">EKİP ÖZETİ</span><h2>Diğer editörler</h2></div><Pill>Salt okunur</Pill></div><div className="event-list">{team.length ? team.map((event) => <div className="event-card" key={event.id}><div className="event-date soft"><b>•</b></div><div><b>{event.title}</b><small>{event.ownerName} · {dateLabel(event.startsAt)}</small></div><span className="read-only">görüntüle</span></div>) : <div className="table-empty"><b>Paylaşılan etkinlik yok.</b><span>Ekip arkadaşlarının team_summary etkinlikleri burada görünür.</span></div>}</div></section></div>
  </>;
}

function Workshops({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  const [selectedWorkshop, setSelected] = useState<Workshop | null>(null); const selected = selectedWorkshop!; const [showForm, setShowForm] = useState(false); const [title, setTitle] = useState(''); const [kind, setKind] = useState('adult'); const [startsOn, setStartsOn] = useState(''); const [weeks, setWeeks] = useState('8'); const [firstSessionAt, setFirstSessionAt] = useState(''); const [capacity, setCapacity] = useState('5'); const [location, setLocation] = useState('Zoom'); const [description, setDescription] = useState(''); const [studentName, setStudentName] = useState(''); const [students, setStudents] = useState<WorkshopStudent[]>([]); const [studentsLoading, setStudentsLoading] = useState(false); const [studentsLoaded, setStudentsLoaded] = useState(false); const [plans, setPlans] = useState<WorkshopPlan[]>([]); const [planWeek, setPlanWeek] = useState('1'); const [planObjective, setPlanObjective] = useState(''); const [planBusy, setPlanBusy] = useState(false); const [error, setError] = useState('');
  async function createWorkshop(event: FormEvent) { event.preventDefault(); setError(''); try { const profileTimezone = data.profile?.timezone; if (!profileTimezone) throw new Error('PROFILE_TIMEZONE_REQUIRED'); const payload: Record<string, unknown> = { title, kind, startsOn, capacity: Number(capacity), location, description, timezone: profileTimezone }; if (firstSessionAt) { payload.firstSessionAt = workshopFirstSessionToIso(firstSessionAt, profileTimezone); payload.weeks = Number(weeks); } await api('/api/workshops', { method: 'POST', body: JSON.stringify(payload) }); setShowForm(false); setTitle(''); setStartsOn(''); setFirstSessionAt(''); setWeeks('8'); setLocation('Zoom'); setDescription(''); await refresh(); } catch (caught) { const code = caught instanceof Error ? caught.message : 'WORKSHOP_INPUT_INVALID'; setError(code === 'PROFILE_TIMEZONE_REQUIRED' ? 'Atölye planlamak için Profilim alanında zaman dilimini kaydetmelisin.' : code === 'CALENDAR_TIMEZONE_INVALID' ? 'Profil zaman dilimi geçersiz.' : code === 'CALENDAR_LOCAL_TIME_REQUIRED' ? 'İlk oturum tarih ve saatini seçmelisin.' : code === 'CALENDAR_LOCAL_TIME_INVALID' ? 'İlk oturum saati bu zaman diliminde geçerli değil.' : 'Atölye oluşturulamadı'); } }
  async function openWorkshop(workshop: Workshop) { const isOwner = workshop.ownerId === data.user.id; setSelected(workshop); setError(''); setStudents([]); setStudentsLoaded(!isOwner); setStudentsLoading(isOwner); setPlans([]); try { const detailRequest = api<{ plans: WorkshopPlan[] }>(`/api/workshops/${workshop.id}`); const studentRequest = isOwner ? api<{ students: WorkshopStudent[] }>(`/api/workshops/${workshop.id}/students`) : Promise.resolve(null); const [detail, studentResult] = await Promise.all([detailRequest, studentRequest]); setPlans(detail.plans ?? []); if (studentResult) { setStudents(studentResult.students); setStudentsLoaded(true); } } catch (caught) { setError(caught instanceof Error ? caught.message : 'Atölye ayrıntıları yüklenemedi'); } finally { setStudentsLoading(false); } }
  async function addStudent(event: FormEvent) { event.preventDefault(); if (!selected || selected.ownerId !== data.user.id) { setError('Bu işlem yalnızca atölye sahibine açık.'); return; } if (!studentName.trim()) return; try { const result = await api<{ student: WorkshopStudent }>(`/api/workshops/${selected.id}/students`, { method: 'POST', body: JSON.stringify({ displayName: studentName }) }); setStudents((current) => [...current, result.student]); setStudentsLoaded(true); setStudentName(''); await refresh(); setSelected((current) => current ? { ...current, studentCount: result.student.status === 'withdrawn' ? current.studentCount : (current.studentCount ?? students.length) + 1 } : current); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Öğrenci eklenemedi'); } }
  async function addPlan(event: FormEvent) { event.preventDefault(); if (!selected || selected.ownerId !== data.user.id) { setError('Bu işlem yalnızca atölye sahibine açık.'); return; } if (!planObjective.trim()) { setError('Haftalık hedef gerekli.'); return; } setPlanBusy(true); setError(''); try { const result = await api<{ plan: WorkshopPlan }>(`/api/workshops/${selected.id}/plans`, { method: 'POST', body: JSON.stringify({ weekNumber: Number(planWeek), objective: planObjective.trim() }) }); setPlans((current) => [...current.filter((plan) => plan.weekNumber !== result.plan.weekNumber), result.plan].sort((left, right) => left.weekNumber - right.weekNumber)); setPlanObjective(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Haftalık plan kaydedilemedi'); } finally { setPlanBusy(false); } }
  return <><div className="page-head"><div><span className="eyebrow">EĞİTİM & GELİŞİM</span><h1>Atölyeler</h1><p>Programları kısa özetlerle izle, ayrıntıyı gerektiğinde aç.</p></div><button className="button button-primary" onClick={() => setShowForm(!showForm)}>Atölye oluştur</button></div>{showForm && <form className="panel form-panel" onSubmit={createWorkshop}><div className="panel-head"><div><span className="eyebrow">YENİ PROGRAM</span><h2>Atölye kaydı</h2></div><button type="button" className="icon-button" aria-label="Atölye formunu kapat" onClick={() => setShowForm(false)}>×</button></div><div className="form-grid"><label>Atölye adı<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Örn. Çarşamba yazı grubu" required /></label><label>Program türü<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="adult">Yetişkin grup</option><option value="child">Çocuk atölyesi</option><option value="one_to_one">Birebir eğitim</option></select></label><label>Başlangıç tarihi<input type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} required /></label><label>Kapasite<input type="number" min="1" max="100" value={capacity} onChange={(event) => setCapacity(event.target.value)} required /></label><label>İlk oturum<input type="datetime-local" value={firstSessionAt} onChange={(event) => setFirstSessionAt(event.target.value)} /><small className="field-help">Doldurursan haftalık oturumlar otomatik oluşur.</small></label><label>Hafta sayısı<input type="number" min="1" max="52" value={weeks} onChange={(event) => setWeeks(event.target.value)} /></label><label>Konum<input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Zoom veya stüdyo adı" /></label><label className="full">Açıklama<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Programın amacı ve kapsamı" /></label></div>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Vazgeç</button><button className="button button-primary">Atölyeyi oluştur</button></div></form>}<div className="workshop-grid">{data.workshops.map((workshop) => { const isOwner = workshop.ownerId === data.user.id; return <article className={`workshop-card ${isOwner ? 'owned' : ''}`} key={workshop.id} role="button" tabIndex={0} aria-label={`${workshop.title} detayını aç`} onClick={() => { void openWorkshop(workshop); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void openWorkshop(workshop); } }}><div className="workshop-top"><Pill tone={isOwner ? 'plum' : 'neutral'}>{isOwner ? 'Benim programım' : 'Ekip özeti'}</Pill><Pill tone={workshop.status === 'active' ? 'green' : 'yellow'}>{statusLabel[workshop.status] ?? workshop.status}</Pill></div><h2>{workshop.title}</h2><div className="workshop-meta"><span>{dayLabel(workshop.startsOn)}</span><span>{workshop.studentCount ?? 0}/{workshop.capacity} öğrenci</span><span>{workshop.sessionCount} oturum</span></div><div className="card-foot"><span>{workshop.ownerName}</span><button type="button" className="link-button" onClick={(event) => { event.stopPropagation(); void openWorkshop(workshop); }}>Detayı aç</button></div></article>; })}</div>{!data.workshops.length && <div className="panel"><Empty title="Atölye kaydı yok" text="İlk programını oluşturup öğrenci ve oturum akışını kur." action="Atölye oluştur" onClick={() => setShowForm(true)} /></div>}{selected && <div className="drawer-backdrop" onClick={() => setSelected(null)}><aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="workshop-detail-title" onClick={(event) => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">ATÖLYE DETAYI</span><h2 id="workshop-detail-title">{selected.title}</h2></div><button type="button" className="icon-button" aria-label="Atölye detayını kapat" onClick={() => setSelected(null)}>×</button></div><div className="scope-banner"><span className="scope-icon">✓</span><div><b>{selected.ownerId === data.user.id ? 'Sahiplik görünümü' : 'Ekip görünümü'}</b><span>{selected.ownerId === data.user.id ? 'Öğrenci bilgileri ve planlar burada düzenlenebilir.' : 'Öğrenci ayrıntıları gizlidir; program özeti görünür.'}</span></div></div>{selected.ownerId === data.user.id ? <><div className="drawer-section owner-workshop-details"><div className="info-stack"><span><b>Konum</b>{selected.location || 'Konum belirtilmedi'}</span><span><b>Açıklama</b>{selected.description || 'Açıklama belirtilmedi'}</span></div></div><div className="drawer-section"><div className="section-title"><h3>{studentsLoading ? 'Öğrenciler yükleniyor…' : 'Öğrenciler'}</h3><Pill tone="green">{studentsLoading ? '…' : `${selected.studentCount ?? students.length} aktif`}</Pill></div>{studentsLoading ? <div className="empty compact" role="status"><b>Öğrenciler yükleniyor…</b><span>Atölye listesindeki kanonik sayı korunuyor.</span></div> : studentsLoaded ? students.map((student) => <div className="student-row" key={student.id}><span className="avatar small">{student.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><div><b>{student.displayName}</b><small>{student.status === 'active' ? 'Aktif öğrenci' : student.status}</small></div><span>✓</span></div>) : <div className="empty compact" role="status"><b>Öğrenci listesi alınamadı.</b><span>Yeniden açarak tekrar deneyebilirsin.</span></div>}<form className="inline-form" onSubmit={addStudent}><input value={studentName} onChange={(event) => setStudentName(event.target.value)} placeholder="Yeni öğrenci adı" aria-label="Yeni öğrenci adı" /><button className="button button-dark">Ekle</button></form></div><div className="drawer-section"><div className="section-title"><h3>Haftalık denetim</h3><Pill tone="green">{plans.length} plan</Pill></div>{plans.length ? plans.map((plan) => <div className="plan-row" key={plan.id}><span className="week-badge">{String(plan.weekNumber).padStart(2, '0')}</span><div><b>{plan.objective}</b><small>{plan.status}</small></div></div>) : <div className="empty compact"><b>Plan eklenmedi.</b><span>İlk haftalık hedefi bu alandan ekleyebilirsin.</span></div>}<form className="inline-form" onSubmit={addPlan}><input type="number" min="1" value={planWeek} onChange={(event) => setPlanWeek(event.target.value)} aria-label="Hafta numarası" /><input value={planObjective} onChange={(event) => setPlanObjective(event.target.value)} placeholder="Haftalık hedef" aria-label="Haftalık hedef" required /><button className="button button-dark" disabled={planBusy}>{planBusy ? 'Kaydediliyor…' : 'Plan ekle'}</button></form></div></> : <div className="drawer-section"><div className="section-title"><h3>Program özeti</h3><Pill>Salt okunur</Pill></div><div className="info-stack"><span><b>Sorumlu editör</b>{selected.ownerName}</span><span><b>Takvim</b>{selected.sessionCount} planlı oturum</span><span><b>Kapasite</b>{selected.capacity} kişilik grup</span></div>{plans.length ? <div className="plan-summary">{plans.map((plan) => <div className="plan-row" key={plan.id}><span className="week-badge">{String(plan.weekNumber).padStart(2, '0')}</span><div><b>{plan.objective}</b><small>{plan.status}</small></div></div>)}</div> : <p className="subtle">Paylaşılmış haftalık plan bulunmuyor.</p>}</div>}{error && <div className="form-error" role="alert">{error}</div>}</aside></div>}</>;
  return <><div className="page-head"><div><span className="eyebrow">EĞİTİM & GELİŞİM</span><h1>Atölyeler</h1><p>Program, öğrenci, oturum ve haftalık planı editör sahipliğiyle yönet.</p></div><button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Atölye oluştur</button></div>{showForm && <form className="panel form-panel" onSubmit={createWorkshop}><div className="panel-head"><div><span className="eyebrow">YENİ PROGRAM</span><h2>Gerçek atölye kaydı</h2></div><button type="button" className="icon-button" onClick={() => setShowForm(false)}>×</button></div><div className="form-grid"><label>Atölye adı<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Örn. Çarşamba yazı grubu" required /></label><label>Program türü<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="adult">Yetişkin grup</option><option value="child">Çocuk atölyesi</option><option value="one_to_one">Birebir eğitim</option></select></label><label>Başlangıç tarihi<input type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} required /></label><label>Kapasite<input type="number" min="1" max="100" value={capacity} onChange={(event) => setCapacity(event.target.value)} required /></label><label>İlk oturum<input type="datetime-local" value={firstSessionAt} onChange={(event) => setFirstSessionAt(event.target.value)} /><small className="field-help">Doldurursan haftalık oturumlar otomatik oluşturulur.</small></label><label>Hafta sayısı<input type="number" min="1" max="52" value={weeks} onChange={(event) => setWeeks(event.target.value)} /></label><label>Konum<input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Zoom veya stüdyo adı" /></label><label className="full">Açıklama<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Programın amacı ve kapsamı" /></label></div>{error && <div className="form-error">{error}</div>}<div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Vazgeç</button><button className="button button-primary">Atölyeyi oluştur</button></div></form>}<div className="workshop-grid">{data.workshops.map((workshop) => <article className={`workshop-card ${workshop.ownerId === data.user.id ? 'owned' : ''}`} key={workshop.id} onClick={() => openWorkshop(workshop)}><div className="workshop-top"><Pill tone={workshop.ownerId === data.user.id ? 'plum' : 'neutral'}>{workshop.ownerId === data.user.id ? 'Benim programım' : 'Ekip özeti'}</Pill><span className="card-arrow">↗</span></div><h2>{workshop.title}</h2><p>{workshop.description || 'Program açıklaması henüz eklenmedi.'}</p><div className="workshop-meta"><span>◷ {dayLabel(workshop.startsOn)}</span><span>♧ {workshop.studentCount ?? 0}/{workshop.capacity} öğrenci</span><span>▦ {workshop.sessionCount} oturum</span></div><div className="card-foot"><span>{workshop.ownerName}</span><Pill tone={workshop.status === 'active' ? 'green' : 'yellow'}>{statusLabel[workshop.status] ?? workshop.status}</Pill></div></article>)}</div>{!data.workshops.length && <div className="panel"><Empty title="Atölye kaydı yok" text="İlk programını oluştur; öğrenci ve haftalık plan akışı onun üzerinden ilerler." action="Atölye oluştur" onClick={() => setShowForm(true)} /></div>}{selected && <div className="drawer-backdrop" onClick={() => setSelected(null)}><aside className="drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">ATÖLYE DETAYI</span><h2>{selected.title}</h2></div><button className="icon-button" onClick={() => setSelected(null)}>×</button></div><div className="scope-banner"><span className="scope-icon">✓</span><div><b>{selected.ownerId === data.user.id ? 'Sahiplik görünümü' : 'Ekip görünümü'}</b><span>{selected.ownerId === data.user.id ? 'Öğrenci bilgileri ve planlar burada düzenlenebilir.' : 'Öğrenci ayrıntıları gizlidir; program özeti görünür.'}</span></div></div>{selected.ownerId === data.user.id ? <><div className="drawer-section owner-workshop-details"><div className="info-stack"><span><b>Konum</b>{selected.location || 'Konum belirtilmedi'}</span><span><b>Açıklama</b>{selected.description || 'Açıklama belirtilmedi'}</span></div></div><div className="drawer-section"><div className="section-title"><h3>{studentsLoading ? 'Öğrenciler yükleniyor…' : 'Öğrenciler'}</h3><Pill tone="green">{studentsLoading ? '…' : `${selected.studentCount ?? students.length} aktif`}</Pill></div>{studentsLoading ? <div className="empty compact" role="status"><b>Öğrenciler yükleniyor…</b><span>Atölye listesindeki kanonik sayı korunuyor.</span></div> : studentsLoaded ? students.map((student) => <div className="student-row" key={student.id}><span className="avatar small">{student.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><div><b>{student.displayName}</b><small>{student.status === 'active' ? 'Aktif öğrenci' : student.status}</small></div><span>✓</span></div>) : <div className="empty compact" role="status"><b>Öğrenci listesi alınamadı.</b><span>Yeniden açarak tekrar deneyebilirsin.</span></div>}<form className="inline-form" onSubmit={addStudent}><input value={studentName} onChange={(event) => setStudentName(event.target.value)} placeholder="Yeni öğrenci adı" /><button className="button button-dark">Ekle</button></form></div><div className="drawer-section"><div className="section-title"><h3>Haftalık denetim</h3><Pill tone="green">{plans.length} plan</Pill></div>{plans.length ? plans.map((plan) => <div className="plan-row" key={plan.id}><span className="week-badge">{String(plan.weekNumber).padStart(2, '0')}</span><div><b>{plan.objective}</b><small>{plan.status}</small></div></div>) : <div className="empty compact"><b>Plan eklenmedi.</b><span>İlk haftalık hedefi bu alandan ekleyebilirsin.</span></div>}<form className="inline-form" onSubmit={addPlan}><input type="number" min="1" value={planWeek} onChange={(event) => setPlanWeek(event.target.value)} aria-label="Hafta numarası" /><input value={planObjective} onChange={(event) => setPlanObjective(event.target.value)} placeholder="Haftalık hedef" aria-label="Haftalık hedef" required /><button className="button button-dark" disabled={planBusy}>{planBusy ? 'Kaydediliyor…' : 'Plan ekle'}</button></form></div></> : <div className="drawer-section"><div className="section-title"><h3>Program özeti</h3><Pill>Salt okunur</Pill></div><div className="info-stack"><span><b>Sorumlu editör</b>{selected.ownerName}</span><span><b>Takvim</b>{selected.sessionCount} planlı oturum</span><span><b>Kapasite</b>{selected.capacity} kişilik grup</span></div>{plans.length ? <div className="plan-summary">{plans.map((plan) => <div className="plan-row" key={plan.id}><span className="week-badge">{String(plan.weekNumber).padStart(2, '0')}</span><div><b>{plan.objective}</b><small>{plan.status}</small></div></div>)}</div> : <p className="subtle">Paylaşılmış haftalık plan bulunmuyor.</p>}</div>}{error && <div className="form-error">{error}</div>}</aside></div>}</>;
}

function AuditCenter({ data, setView }: { data: Data; setView: (view: View) => void }) {
  const admin = isWorkspaceAdmin(data.user, data.workspaceId);
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [loading, setLoading] = useState(admin);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!admin) return;
    let active = true;
    setLoading(true);
    api<{ incidents: IncidentSummary[] }>('/api/incidents')
      .then((result) => { if (active) { setIncidents(result.incidents); setError(''); } })
      .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Denetim kayıtları yüklenemedi'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [admin]);
  if (!admin) return <section className="panel"><Empty title="Yönetici alanı" text="Denetim Merkezi yalnızca çalışma alanı yöneticisine açıktır." action="Çalışma masasına dön" onClick={() => setView('home')} /></section>;
  return <><div className="page-head"><div><span className="eyebrow">YÖNETİM & GÜVENLİK</span><h1>Denetim Merkezi</h1><p>Operasyon olaylarını, sahiplik sınırlarını ve çözüm akışını tek yerde izle.</p></div><div className="top-actions"><button className="button button-soft" onClick={() => setView('team')}>Ekip & yetki</button><button className="button button-primary" onClick={() => setView('home')}>Çalışma masası</button></div></div><div className="stat-grid"><StatCard value={incidents.length} label="Kayıtlı olay" accent="plum" /><StatCard value={incidents.filter((incident) => !['resolved', 'closed'].includes(incident.status)).length} label="Açık olay" accent="yellow" /><StatCard value={incidents.filter((incident) => incident.severity === 'critical' || incident.severity === 'high').length} label="Öncelikli" accent="sage" /><StatCard value={incidents.reduce((count, incident) => count + incident.evidenceCount, 0)} label="Kanıt kaydı" accent="sky" /></div><section className="panel"><div className="panel-head"><div><span className="eyebrow">OLAY KAYITLARI</span><h2>Güvenli özet</h2><p>Bu ekran yönetici içindir. Öğrenci PII'ı veya editörün kişisel notları bu listede gösterilmez.</p></div><Pill tone="plum">Salt okunur özet</Pill></div>{loading ? <div className="empty compact" role="status"><b>Denetim kayıtları yükleniyor…</b><span>Güvenli görünüm hazırlanıyor.</span></div> : error ? <div className="form-error" role="alert">{error}</div> : incidents.length ? <div className="compact-list">{incidents.map((incident) => <div className="compact-row" key={incident.id}><div><b>{incident.title}</b><small>{incident.summary} · {incident.ownerName} · {dateLabel(incident.updatedAt)}</small></div><Pill tone={incident.status === 'resolved' || incident.status === 'closed' ? 'green' : incident.severity === 'critical' || incident.severity === 'high' ? 'yellow' : 'plum'}>{statusLabel[incident.status] ?? incident.status}</Pill></div>)}</div> : <Empty title="Kayıtlı olay yok" text="Sistem şu anda açık bir denetim olayı bildirmiyor." action="Ekip & yetki" onClick={() => setView('team')} />}</section></>;
}

function TeamAdminViewAs({ data }: { data: Data }) {
  const admin = isWorkspaceAdmin(data.user, data.workspaceId);
  const [candidateId, setCandidateId] = useState('');
  const [viewAs, setViewAs] = useState<ViewAsResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!admin) return null;
  async function startViewAs() {
    if (!candidateId || busy) return;
    setBusy(true);
    setError('');
    try {
      const viewAsPayload = { subjectUserId: candidateId, durationSeconds: 300 };
      const result = await api<ViewAsResult>('/api/admin/view-as', { method: 'POST', body: JSON.stringify(viewAsPayload) });
      setViewAs(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Salt-okunur görünüm başlatılamadı');
    } finally {
      setBusy(false);
    }
  }
  async function refreshViewAs() {
    if (!viewAs || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<ViewAsResult>(`/api/admin/view-as/${viewAs.viewAs.grantId}`);
      setViewAs(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Salt-okunur görünüm yenilenemedi');
    } finally {
      setBusy(false);
    }
  }
  async function stopViewAs() {
    if (!viewAs || busy) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/admin/view-as/${viewAs.viewAs.grantId}`, { method: 'DELETE' });
      setViewAs(null);
      setCandidateId('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Salt-okunur görünüm kapatılamadı');
    } finally {
      setBusy(false);
    }
  }
  return <section className="panel panel-accent"><div className="panel-head"><div><span className="eyebrow">GÜVENLİ YÖNETİCİ GÖRÜNÜMÜ</span><h2>Salt-okunur view-as</h2><p>Gerçek yönetici grant’i açılır; sonuç audit edilir, sürelidir ve hedef editörün PII alanlarını içermez.</p></div><Pill tone="plum">Yönetici</Pill></div><div className="form-grid"><label>Editör seç<select value={candidateId} onChange={(event) => setCandidateId(event.target.value)} disabled={busy || Boolean(viewAs)}><option value="">Bir editör seç</option>{data.team.filter((member) => member.id !== data.user.id).map((member) => <option value={member.id} key={member.id}>{member.displayName} · {member.role}</option>)}</select></label><div className="form-actions"><button type="button" className="button button-dark" disabled={!candidateId || busy || Boolean(viewAs)} onClick={() => { void startViewAs(); }}>{busy && !viewAs ? 'Başlatılıyor…' : 'Salt-okunur görünümü başlat'}</button></div></div>{viewAs && <div className="compact-row" role="status"><div><b>{viewAs.projection.subject.displayName} görünümü açık</b><small>{viewAs.projection.workload.workCount} iş · {viewAs.projection.workload.workshopCount} atölye · grant {viewAs.viewAs.grantId} · {dateLabel(viewAs.viewAs.expiresAt)} tarihine kadar</small><small>Salt okunur: {String(viewAs.viewAs.readOnly)} · PII: {String(viewAs.viewAs.pii)} · {viewAs.projection.privacy.redactedFields.length} alan redakte</small></div><Pill tone="green">Salt okunur</Pill><button type="button" className="link-button" disabled={busy} onClick={() => { void refreshViewAs(); }}>{busy ? 'Yenileniyor…' : 'GET ile yenile'}</button><button type="button" className="link-button" disabled={busy} onClick={() => { void stopViewAs(); }}>DELETE ile kapat</button></div>}{error && <div className="form-error" role="alert">{error}</div>}</section>;
}

function Team({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  return <><TeamAdminViewAs data={data} /><TeamBase data={data} refresh={refresh} /></>;
}

function TeamBase({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  const activeMembership = data.user.memberships.find((membership) => membership.workspaceId === data.workspaceId); const activeRole = activeMembership?.role ?? 'editor'; const canInvite = activeRole === 'admin' || activeRole === 'coordinator'; const canGrantAdmin = activeRole === 'admin'; const [showForm, setShowForm] = useState(false); const [email, setEmail] = useState(''); const [role, setRole] = useState('editor'); const [inviteSent, setInviteSent] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); if (busy) return; setBusy(true); setError(''); setInviteSent(false); try { await api<{ emailSent: boolean }>('/api/team/invitations', { method: 'POST', body: JSON.stringify({ email, role }) }); setInviteSent(true); setEmail(''); await refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Davet e-postası gönderilemedi'); } finally { setBusy(false); } }
  return <><div className="page-head"><div><span className="eyebrow">ROL & GÖRÜNÜRLÜK</span><h1>Ekip & yetki</h1><p>Herkes ortak özeti görür; düzenleme alanı sahiplik ve role göre açılır.</p></div>{canInvite && <button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Editör davet et</button>}</div>{showForm && <form className="panel form-panel" onSubmit={submit}><div className="panel-head"><div><span className="eyebrow">DAVET AKIŞI</span><h2>Editör kendi hesabını açsın</h2><p>Şifreyi editör belirler; davet yedi gün geçerlidir ve e-posta ile gönderilir.</p></div><button type="button" className="icon-button" onClick={() => setShowForm(false)}>×</button></div><div className="form-grid"><label>E-posta<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Rol<select value={role} onChange={(event) => setRole(event.target.value)}><option value="editor">Editör</option><option value="lead_editor">Baş editör</option><option value="coordinator">Koordinatör</option>{canGrantAdmin && <option value="admin">Yönetici</option>}</select></label></div>{inviteSent && <div className="invite-result" role="status"><b>Davet e-postası gönderildi</b><span>Alıcı kendi bağlantısından hesabını oluşturacak. Davet yedi gün geçerlidir.</span></div>}{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Kapat</button><button className="button button-primary" disabled={busy}>{busy ? 'E-posta gönderiliyor…' : 'Davet gönder'}</button></div></form>}<section className="panel"><div className="panel-head"><div><span className="eyebrow">ORTAK ÖZET</span><h2>Ekip kapasitesi</h2><p>Detaylar gizli; yalnızca bu haftanın planlı zaman ve doluluk oranı görünür.</p></div></div><div className="load-list">{data.teamLoad.map((load) => <div className="load-row" key={load.editorId}><span className="avatar small">{load.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><div><b>{load.displayName}{load.editorId === data.user.id ? ' · sen' : ''}</b><small>{Math.round(load.scheduledMinutes / 60)} saat planlı · {load.capacityMinutes ? `${Math.round(load.capacityMinutes / 60)} saat uygunluk` : 'uygunluk tanımlanmadı'}</small></div><div className="load-meter"><span><i style={{ width: `${load.occupancyPercent}%` }} /></span><b>%{load.occupancyPercent}</b></div></div>)}</div></section><section className="panel"><div className="member-grid">{data.team.map((member) => <article className="member-card" key={member.id}><div className="member-top"><span className="avatar large">{member.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><Pill tone={member.id === data.user.id ? 'green' : 'neutral'}>{member.id === data.user.id ? 'Sen' : member.role}</Pill></div><h2>{member.displayName}</h2><p>{member.headline || 'Profil açıklaması eklenmedi.'}</p><div className="member-stats"><span><b>{member.workCount}</b> iş</span><span><b>{member.workshopCount}</b> atölye</span></div><div className="member-foot"><small>{member.status === 'active' ? 'Aktif' : member.status}</small></div></article>)}</div></section></>;
}

function ProfilePhotoPanel({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  const profile = data.profile;
  const [photoUrl, setPhotoUrl] = useState<string | null>('/api/profile?asset=avatar');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  function selectPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type.toLowerCase())) { setError('Yalnızca PNG, JPG veya WebP dosyası seçebilirsin.'); return; }
    if (file.size > 2 * 1024 * 1024) { setError('Profil fotoğrafı 2 MB’tan küçük olmalı.'); return; }
    setError('');
    const reader = new FileReader();
    reader.onload = () => setPhotoUrl(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);
    if (!profile) { setError('Profil kaydı bulunamadı.'); return; }
    const form = new FormData();
    form.set('version', String(profile.version));
    form.set('avatar', file);
    setBusy(true);
    fetch('/api/profile', { method: 'PATCH', body: form, credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(async (response) => {
        const body = await response.json().catch(() => ({})) as { error?: unknown };
        if (!response.ok) throw new ApiRequestError(typeof body.error === 'string' ? body.error : 'AVATAR_UPLOAD_FAILED', response.status);
        setPhotoUrl(`/api/profile?asset=avatar&v=${Date.now()}`);
        await refresh();
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Profil fotoğrafı yüklenemedi'))
      .finally(() => setBusy(false));
  }
  return <section className="panel"><div className="panel-head"><div><span className="eyebrow">GÖRSEL KİMLİK</span><h2>Profil fotoğrafı</h2><p>Ekip kartında görünecek fotoğrafı buradan yükle. Yükleme mevcut profil sürümüyle doğrulanır ve audit kaydı oluşturur.</p></div></div><div className="profile-hero-top"><span className="avatar hero-avatar" style={photoUrl ? { overflow: 'hidden', padding: 0 } : undefined}>{photoUrl ? <img src={photoUrl} onError={() => setPhotoUrl(null)} alt={`${data.user.displayName} profil fotoğrafı`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials(data.user.displayName)}</span><div><b>{data.user.displayName}</b><small style={{ display: 'block' }}>PNG, JPG veya WebP · en fazla 2 MB</small><label className="button button-soft" style={{ display: 'inline-flex', marginTop: '0.75rem', cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Yükleniyor…' : 'Fotoğraf seç'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={selectPhoto} disabled={busy} style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} /></label>{error && <div className="form-error" role="alert">{error}</div>}</div></div></section>;
}

function Profile({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  return <><ProfilePhotoPanel data={data} refresh={refresh} /><ProfileBase data={data} refresh={refresh} /></>;
}

function ProfileBase({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  const profile = data.profile; const [displayName, setDisplayName] = useState(profile?.displayName ?? data.user.displayName); const [headline, setHeadline] = useState(profile?.headline ?? ''); const [bio, setBio] = useState(profile?.bio ?? ''); const [timezone, setTimezone] = useState(profile?.timezone ?? 'Europe/Istanbul'); const [availability, setAvailability] = useState<Availability[]>(profile?.availability ?? []); const [message, setMessage] = useState(''); const [error, setError] = useState('');
  useEffect(() => { if (profile) { setDisplayName(profile.displayName); setHeadline(profile.headline ?? ''); setBio(profile.bio ?? ''); setTimezone(profile.timezone); setAvailability(profile.availability ?? []); } }, [profile]);
  async function submit(event: FormEvent) { event.preventDefault(); setError(''); setMessage(''); if (!profile) return; try { await api('/api/profile', { method: 'PATCH', body: JSON.stringify({ version: profile.version, displayName, headline, bio, timezone, availability }) }); setMessage('Profil kaydedildi.'); await refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Profil kaydedilemedi'); } }
  function addAvailability() { setAvailability([...availability, { weekday: 1, startsLocal: '10:00', endsLocal: '18:00', label: 'Çalışma saati', isActive: true }]); }
  return <><div className="page-head"><div><span className="eyebrow">KİŞİSEL ALAN</span><h1>Profilim</h1><p>Profilini ve hangi saatlerde çalışabildiğini burada yönet.</p></div><Pill tone="green">Yalnızca sen düzenleyebilirsin</Pill></div>{profile ? <form onSubmit={submit} className="profile-layout"><section className="panel profile-hero"><div className="profile-hero-top"><span className="avatar hero-avatar">{displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><div><span className="eyebrow">EDİTÖR PROFİLİ</span><h2>{displayName}</h2><p>{headline || 'Uzmanlık başlığını ekle; ekip senin çalışma alanını güvenli özet olarak görsün.'}</p></div></div><div className="profile-stat-grid"><div><b>{data.works.filter((work) => work.primaryEditorId === data.user.id).length}</b><small>aktif iş</small></div><div><b>{data.workshops.filter((workshop) => workshop.ownerId === data.user.id).length}</b><small>atölye</small></div><div><b>{availability.length}</b><small>uygunluk aralığı</small></div></div></section><section className="panel"><div className="panel-head"><div><span className="eyebrow">BİLGİLER</span><h2>Profil ayrıntıları</h2></div></div><div className="form-grid"><label>Görünen ad<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></label><label>Uzmanlık başlığı<input value={headline} onChange={(event) => setHeadline(event.target.value)} placeholder="Örn. Roman ve anlatı editörü" /></label><label className="full">Kısa bio<textarea value={bio} onChange={(event) => setBio(event.target.value)} placeholder="Ekip arkadaşlarının görmesi gereken kısa açıklama" /></label><label>Zaman dilimi<select value={timezone} onChange={(event) => setTimezone(event.target.value)}><option>Europe/Istanbul</option><option>Europe/Berlin</option><option>UTC</option></select></label></div></section><section className="panel availability-panel"><div className="panel-head"><div><span className="eyebrow">TAKVİM ALTYAPISI</span><h2>Uygunluk aralıkları</h2><p>Atölye oturumları ve çalışma blokları için referans alınır.</p></div><button type="button" className="button button-soft" onClick={addAvailability}>＋ Aralık ekle</button></div>{availability.length ? availability.map((item, index) => <div className="availability-row" key={`${item.weekday}-${index}`}><select value={item.weekday} onChange={(event) => setAvailability(availability.map((entry, idx) => idx === index ? { ...entry, weekday: Number(event.target.value) } : entry))}>{weekdays.map((day, dayIndex) => <option key={day} value={dayIndex + 1}>{day}</option>)}</select><input type="time" value={item.startsLocal} onChange={(event) => setAvailability(availability.map((entry, idx) => idx === index ? { ...entry, startsLocal: event.target.value } : entry))} /><span>—</span><input type="time" value={item.endsLocal} onChange={(event) => setAvailability(availability.map((entry, idx) => idx === index ? { ...entry, endsLocal: event.target.value } : entry))} /><button type="button" className="remove-button" onClick={() => setAvailability(availability.filter((_, idx) => idx !== index))}>×</button></div>) : <div className="empty compact"><b>Uygunluk tanımlanmadı.</b><span>İlk aralığı ekleyerek takvim planlamasını kolaylaştır.</span></div>}</section><div className="form-actions sticky-actions">{error && <div className="form-error">{error}</div>}{message && <div className="form-success">✓ {message}</div>}<button className="button button-primary">Değişiklikleri kaydet</button></div></form> : <div className="panel"><Empty title="Profil bulunamadı" text="Bu kullanıcı için editör profili oluşturulmamış." action="Yenile" onClick={refresh} /></div>}</>;
}

function Settings({ user, workspaceId, onLogout }: { user: User; workspaceId: string; onLogout: () => void }) { const activeRole = user.memberships.find((membership) => membership.workspaceId === workspaceId)?.role ?? 'editor'; return <><div className="page-head"><div><span className="eyebrow">SİSTEM</span><h1>Ayarlar</h1><p>Çalışma alanı bağlantıları ve oturum kontrolleri.</p></div></div><div className="settings-grid"><section className="panel settings-card"><span className="eyebrow">OTURUM</span><h2>{user.email}</h2><p>Bu oturum süreli, HttpOnly ve ekip rolüyle sınırlandırılmıştır.</p><div className="setting-line"><span>Aktif çalışma alanı</span><b>Editör Bakış</b></div><div className="setting-line"><span>Rol</span><Pill tone="plum">{activeRole}</Pill></div><button className="button button-dark" onClick={onLogout}>Güvenli çıkış</button></section><section className="panel panel-accent"><span className="eyebrow">VERİ KORUMA</span><h2>Alanlar neden ayrıldı?</h2><p>Öğrenci bilgileri, kişisel notlar ve editoryal çalışma ayrıntıları yalnızca sahiplik kuralı içinden okunur. Ekip görünümü operasyonu kolaylaştıran güvenli özetle sınırlıdır.</p></section></div></>; }

export default function WorkspaceApp() {
  const [user, setUser] = useState<User | null>(null); const [data, setData] = useState<Data | null>(null); const [view, setView] = useState<View>('home'); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [authNotice, setAuthNotice] = useState('');
  async function loadWorkspace() { setLoading(true); try { const result = await api<Data>('/api/workspace'); setData(result); setUser(result.user); setError(''); setAuthNotice(''); } catch (caught) { if (caught instanceof ApiRequestError && caught.status === 401) { setUser(null); setData(null); setAuthNotice(caught.message); } else setError(caught instanceof Error ? caught.message : 'Çalışma alanı yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { const handleSessionExpired = () => { setUser(null); setData(null); setError(''); setAuthNotice('Oturumun sona erdi. Yeniden giriş yap.'); setLoading(false); }; window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired); return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired); }, []);
  useEffect(() => { fetch('/api/auth/me', { credentials: 'same-origin', headers: { accept: 'application/json' } }).then(async (response) => { if (response.ok) { const result = await response.json() as { user: User }; setUser(result.user); await loadWorkspace(); } else setLoading(false); }).catch(() => setLoading(false)); }, []);
  async function logout() { await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined); setUser(null); setData(null); setError(''); setAuthNotice(''); setLoading(false); }
  const handleLoggedIn = (nextUser: User) => { setAuthNotice(''); setUser(nextUser); void loadWorkspace(); };
  if (!user && !loading) return <Login onLoggedIn={handleLoggedIn} notice={authNotice} />;
  if (loading || !data) return <div className="loading-screen"><Logo /><span>Çalışma alanı hazırlanıyor…</span></div>;
  if (!user) return <Login onLoggedIn={handleLoggedIn} notice={authNotice} />;
  const authenticatedUser = user;
  const content = view === 'home' ? <Home data={data} setView={setView} /> : view === 'works' ? <Works data={data} refresh={loadWorkspace} /> : view === 'calendar' ? <Calendar data={data} refresh={loadWorkspace} /> : view === 'workshops' ? <Workshops data={data} refresh={loadWorkspace} /> : view === 'team' ? <Team data={data} refresh={loadWorkspace} /> : view === 'audit' ? <AuditCenter data={data} setView={setView} /> : view === 'profile' ? <Profile data={data} refresh={loadWorkspace} /> : <Settings user={authenticatedUser} workspaceId={data.workspaceId} onLogout={logout} />;
  return <Shell view={view} setView={setView} user={authenticatedUser} workspaceId={data.workspaceId} onLogout={logout}>{error ? <div className="global-error"><b>Veri yüklenemedi.</b><span>{error}</span><button className="button button-soft" onClick={loadWorkspace}>Yeniden dene</button></div> : content}</Shell>;
}



