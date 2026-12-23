'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { BrandLogo, Icon, type IconName } from './icons.js';

type View = 'home' | 'works' | 'my-work' | 'authors' | 'tasks' | 'calendar' | 'shared-calendar' | 'reports' | 'deliveries' | 'workshops' | 'messages' | 'help' | 'announcements' | 'library' | 'catalog' | 'earnings' | 'leave' | 'documents' | 'notifications' | 'team' | 'audit' | 'profile' | 'settings';
type User = { id: string; email: string; displayName: string; memberships: { workspaceId: string; role: string; customRoleId?: string | null }[] };
type Availability = { id?: string; weekday: number; startsLocal: string; endsLocal: string; label?: string; isActive?: boolean };
type Profile = { id: string; displayName: string; headline?: string; bio?: string; timezone: string; status: string; version: number; availability: Availability[] };
type Member = { id: string; displayName: string; role: string; customRoleId?: string | null; customRoleCode?: string | null; customRoleLabel?: string | null; headline?: string; status: string; version?: number; workCount: number; workshopCount: number };
type CustomRoleRecord = { id: string; code: string; label: string; description?: string | null; active: boolean; version: number; permissions: string[] };
type CustomPermissionRecord = { code: string; label: string; description: string };
type Service = { id: string; code: string; name: string; domain: string; kind: string; dataClass: string };
type CatalogRecord = Service & { workflowTemplateVersion: number; publiclySelectable: boolean; sortOrder: number; description: string | null; active: boolean; status: string; version: number; updatedAt?: string; archivedAt?: string | null };
type WorkService = { id: string; code: string; name: string; status: string; ownerId?: string };
type Work = { id: string; title: string; authorDisplayName: string | null; status: string; version: number; primaryEditorId: string | null; primaryEditorName: string; canManage?: boolean; taskCount: number; completedTaskCount: number; services: WorkService[] };
type WorkOperation = { id: string; code: string; status: string; version: number; taskId?: string | null; taskStatus?: string | null; progress?: number | null };
type WorkDetail = { work: { id: string; title: string; authorDisplayName: string | null; status: string; version: number; primaryEditorName: string; canManage: boolean }; services: WorkService[]; operations?: WorkOperation[] };
type EditorTaskResponse = { data: { id: string; status: string; progress: number; version: number } };
type OperationDraft = { progress: string; taskStatus: string };
type CalendarEvent = { id: string; title: string; eventKind: string; startsAt: string; endsAt: string; timezone: string; status: string; version: number; ownerId: string; ownerName: string; description?: string; recurrenceSeriesId?: string | null };
type WorkshopService = { code: string; name: string };
type Workshop = { id: string; title: string; ageBand?: string; capacity: number; startsOn: string; endsOn?: string; timezone: string; status: string; location?: string; description?: string; version: number; ownerId: string; ownerName: string; studentCount: number | null; sessionCount: number; services?: WorkshopService[] };
type WorkshopPlan = { id: string; weekNumber: number; objective: string; status: string; closedAt?: string | null };
type WorkshopStudent = { id: string; displayName: string; guardianRef?: string | null; status: string; version?: string };
type ConsentRecord = { id?: string; studentId?: string; studentOpaqueRef: string; purpose: string; state: string; retainUntil?: string | null; policyVersion: string; recordedAt: string; version?: string };
type TeamLoad = { editorId: string; displayName: string; scheduledMinutes: number; capacityMinutes: number; occupancyPercent: number };
type Data = { user: User; workspaceId: string; profile: Profile | null; team: Member[]; teamLoad: TeamLoad[]; services: Service[]; works: Work[]; calendar: CalendarEvent[]; workshops: Workshop[] };
type AuthorRecord = { id: string; displayName: string; status: string; version: number; email?: string | null; phone?: string | null; workCount: number; activeProjectCount: number; lastActivityAt?: string | null; canManage: boolean };
type AuthorDetailRecord = AuthorRecord & { works?: Array<{ id: string; title: string; status: string }> };
type AuthorFilter = 'active' | 'archived' | 'all';
type TaskRecord = { id: string; projectId: string; workId: string; workTitle: string; authorDisplayName: string; serviceName: string; operationCode: string; title: string; status: string; progress: number; progressNote?: string | null; blocker?: string | null; version: number; committedDue?: string | null; updatedAt: string };
type ReportRecord = { id: string; editorId: string; editorName: string; periodStart: string; periodEnd: string; summary: string; metrics: Record<string, unknown>; version: number; createdAt: string; updatedAt: string };
type ApprovalRecord = { id: string; deliveryId: string; workId?: string | null; workTitle?: string | null; deliveryStatus?: string | null; requestedByName?: string | null; status: string; requestNote?: string | null; decisionNote?: string | null; version: number; requestedAt: string; reviewedAt?: string | null };
type EarningRecord = { id: string; ownerId: string; ownerName?: string; periodStart: string; periodEnd: string; grossAmount: string; taxAmount: string; netAmount: string; currency: string; status: string; note?: string | null; version: number };
type LeaveRecord = { id: string; ownerId: string; ownerName?: string; startsOn: string; endsOn: string; reason: string; status: string; reviewerNote?: string | null; version: number };
type DocumentRecord = { id: string; ownerId: string; ownerName?: string; documentKind: string; originalName: string; declaredMimeType: string; byteSize: number; scanStatus: string; storageState: string; storageAvailable: boolean; scanReason?: string | null; version: number; createdAt: string; download: { available: boolean; href: string } };
type CollaborationThread = { id: string; kind: string; subject?: string | null; status: string; participantIds: string[]; updatedAt: string };
type CollaborationMessage = { id: string; threadId: string; authorId: string; authorDisplayName?: string; body: string; createdAt: string };
type HelpArticle = { id: string; category: string; title: string; body: string; status: string; version: number; updatedAt: string };
type HelpRequest = { id: string; category: string; title: string; body: string; status: string; answer?: string | null; version: number; updatedAt: string };
type LibraryRecord = { id: string; category: string; title: string; body: string; status: string; version: number; publishedAt?: string | null; updatedAt: string };
type Announcement = { id: string; title: string; body: string; status: string; version: number; publishedAt?: string | null; expiresAt?: string | null; updatedAt: string; isRead?: boolean; readerCount?: number | null; readers?: Array<{ displayName: string; readAt: string }> };
type IncidentSummary = { id: string; title: string; summary: string; severity: string; status: string; ownerName: string; updatedAt: string; linkCount: number; timelineCount: number; evidenceCount: number };
type ViewAsResult = { viewAs: { grantId: string; subjectUserId: string; expiresAt: string; readOnly: boolean; pii: boolean }; projection: { subject: { displayName: string; role: string; status: string }; profile?: { displayName: string; status: string } | null; availability?: Array<{ weekday: number; isActive: boolean }>; calendar?: Array<{ editorId: string; eventKind: string; startsAt: string; endsAt: string; timezone: string; status: string }>; workshops?: Array<{ programKind: string; status: string; startsOn: string; endsOn: string | null; capacity: number; studentCount: number; sessionCount: number }>; workload: { workCount: number; workshopCount: number; scheduledMinutes: number; capacityMinutes: number; occupancyPercent: number | null }; privacy: { readOnly: boolean; pii: boolean; redactedFields: string[] } } };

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
const calendarKindLabel: Record<string, string> = { work: 'İş', workshop: 'Atölye', meeting: 'Toplantı', delivery: 'Teslim', blocked: 'Bloklu zaman' };
const calendarDateInZone = (value: string, timeZone: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', timeZone }).format(new Date(value));
const calendarDayOrdinal = (value: { year: number; month: number; day: number }) => Date.UTC(value.year, value.month - 1, value.day) / 86_400_000;
const calendarErrorLabel = (value: string) => ({
  CALENDAR_VERSION_CONFLICT: 'Bu etkinlik başka bir sekmede güncellendi. Takvimi yenileyip güncel kaydı karşılaştır.',
  CALENDAR_TIME_CONFLICT: 'Bu saat aralığı başka bir etkinlikle çakışıyor.',
  IDEMPOTENCY_KEY_REQUIRED: 'Seri güncellemesi yeniden gönderim anahtarı olmadan çalıştırılamadı. Tekrar dene.',
  CALENDAR_SERIES_REQUIRED: 'Bu kayıt bir seriye bağlı değil; yalnızca bu etkinlik güncellenebilir.',
}[value] ?? value);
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

function isCatalogManager(user: User, workspaceId: string): boolean {
  return ['admin', 'lead_editor'].includes(activeWorkspaceRole(user, workspaceId));
}

function initials(displayName: string): string {
  return displayName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
}

function roleLabel(role: string): string {
  return ({ admin: 'CEO', lead_editor: 'Baş editör', editor: 'Editör' } as Record<string, string>)[role] ?? 'Editör';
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
  INVITATION_NOT_FOUND: 'Davet kaydı bulunamadı. Davet listesini yenile.',
  INVITATION_ALREADY_ACCEPTED: 'Bu davet zaten kabul edilmiş.',
  INVITATION_CANCELLED: 'Bu davet iptal edilmiş.',
  INVITATION_RESEND_NOT_ALLOWED: 'Bu davet yeniden gönderilemez. Yeni bir davet oluştur.',
  MEMBER_NOT_FOUND: 'Ekip üyesi bulunamadı. Listeyi yenileyip tekrar dene.',
  MEMBER_ROLE_INVALID: 'Ekip rolü geçersiz.',
  MEMBER_STATUS_INVALID: 'Ekip durumu geçersiz.',
  MEMBER_PATCH_EMPTY: 'Değiştirilecek bir ekip alanı seçilmedi.',
  LAST_ADMIN_REQUIRED: 'Çalışma alanında en az bir CEO kalmalı.',
  SELF_MEMBER_CHANGE_NOT_ALLOWED: 'Kendi rolünü veya durumunu bu ekrandan değiştiremezsin.',
  SELF_MEMBER_REMOVE_NOT_ALLOWED: 'Kendi üyeliğini bu ekrandan kaldıramazsın.',
  DATABASE_MIGRATION_REQUIRED: 'Sunucu veritabanı güncellemesi eksik. Yönetici migration adımını tamamlamalı.',
  INSUFFICIENT_ROLE: 'Bu işlem için ekip rolün yeterli değil.',
  CATALOG_CODE_EXISTS: 'Bu katalog kodu zaten kullanılıyor.',
  CATALOG_ITEM_NOT_FOUND: 'Katalog kalemi bulunamadı. Listeyi yenile.',
  CATALOG_PATCH_EMPTY: 'Değiştirilecek bir katalog alanı seçilmedi.',
  CATALOG_INPUT_INVALID: 'Katalog alanlarını kontrol et.',
  CATALOG_KIND_DOMAIN_MISMATCH: 'Kalem türü seçilen alanla uyumlu değil.',
  CATALOG_STATUS_INVALID: 'Katalog yaşam döngüsü geçersiz.',
  WORKSHOP_OWNER_REQUIRED: 'Bu işlem yalnızca atölye sahibine açık.',
  WORKSHOP_ARCHIVED: 'Arşivli atölye düzenlenemez. Önce geri al.',
  WORKSHOP_ARCHIVE_USE_ACTION: 'Arşivleme için Arşivle eylemini kullan.',
  WORKSHOP_NOT_ARCHIVED: 'Bu atölye zaten arşivli değil.',
  WORKSHOP_NOT_FOUND_OR_VERSION_CONFLICT: 'Atölye değişti veya bulunamadı. Listeyi yenileyip tekrar dene.',
  CALENDAR_OWNER_REQUIRED: 'Bu işlem yalnızca etkinlik sahibine açık.',
  WORK_INPUT_INVALID: 'İş adı, yazar ve en az bir hizmet gerekli.',
  WORK_OWNER_REQUIRED: 'Bu işlem yalnızca iş sahibine açık.',
  WORK_ARCHIVED: 'Arşivli iş düzenlenemez. Önce geri al.',
  WORK_ARCHIVE_USE_ACTION: 'Arşivleme için Arşivle eylemini kullan.',
  WORK_NOT_ARCHIVED: 'Bu iş zaten arşivli değil.',
  WORK_NOT_FOUND_OR_VERSION_CONFLICT: 'İş değişti veya bulunamadı. Listeyi yenileyip tekrar dene.',
  CALENDAR_INPUT_INVALID: 'Takvim alanlarını kontrol et.',
  WORKSHOP_INPUT_INVALID: 'Atölye alanlarını kontrol et.',
  WORKSHOP_KIND_INVALID: 'Atölye türünü kontrol et.',
  WORKSHOP_SERVICE_INVALID: 'Atölye hizmet kapsamını kontrol et; yalnızca aktif eğitim hizmetleri seçilebilir.',
  AUTHOR_ALREADY_EXISTS: 'Bu isimde bir yazar zaten kayıtlı.',
  AUTHOR_NOT_FOUND: 'Yazar bulunamadı. Listeyi yenileyip tekrar dene.',
  AUTHOR_INPUT_INVALID: 'Yazar alanlarını kontrol et.',
  AUTHOR_PATCH_EMPTY: 'Değiştirilecek bir yazar alanı seçilmedi.',
  AUTHOR_ARCHIVED: 'Arşivli yazar düzenlenemez. Önce arşivden geri al.',
  AUTHOR_NOT_ACTIVE: 'Bu yazar zaten arşivli.',
  AUTHOR_NOT_ARCHIVED: 'Bu yazar arşivli değil.',
  CHILD_WORKSHOP_AGE_BAND_REQUIRED: 'Çocuk atölyesinde yaş grubu zorunludur.',
  CHILD_STUDENT_GUARDIAN_REQUIRED: 'Çocuk atölyesinde veli iletişim referansı zorunludur.',
  WEEKLY_PLAN_CLOSED: 'Kapatılmış haftalık plan yeniden açılamaz.',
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
  const response = await fetch(path, { ...options, signal: options?.signal ?? AbortSignal.timeout(15_000), credentials: 'same-origin', headers: { accept: 'application/json', 'content-type': 'application/json', ...(options?.headers ?? {}) } });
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
function handleTabKeyDown<T extends string>(event: ReactKeyboardEvent<HTMLButtonElement>, tabs: readonly [T, string][], current: T, select: (next: T) => void, dataAttribute: string) {
  const currentIndex = tabs.findIndex(([key]) => key === current);
  let nextIndex = -1;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % tabs.length;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  if (event.key === 'Home') nextIndex = 0;
  if (event.key === 'End') nextIndex = tabs.length - 1;
  if (nextIndex < 0) return;
  event.preventDefault();
  const next = tabs[nextIndex]?.[0];
  if (!next) return;
  select(next);
  event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[${dataAttribute}="${next}"]`)?.focus();
}

function useDialogAccessibility(open: boolean, onClose: () => void, selector = '.drawer[role="dialog"]') {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const returnTarget = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialogElement = document.querySelector<HTMLElement>(selector);
    if (!dialogElement) return;
    const dialog = dialogElement;
    const focusableSelector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = () => Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector)).filter((element) => element.offsetParent !== null);
    focusables()[0]?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const current = focusables();
      if (!current.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = current[0]!;
      const last = current[current.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      returnTarget?.focus();
    };
  }, [open, selector]);
}

type ConfirmDialogOptions = { title: string; message: string; confirmLabel: string; cancelLabel: string; destructive?: boolean };
type PromptDialogOptions = ConfirmDialogOptions & { initialValue?: string; placeholder?: string; required?: boolean; requiredMessage?: string };
type ConfirmDialogRequest = ConfirmDialogOptions & { kind: 'confirm'; resolve: (value: boolean) => void };
type PromptDialogRequest = PromptDialogOptions & { kind: 'prompt'; resolve: (value: string | null) => void };
type DialogRequest = ConfirmDialogRequest | PromptDialogRequest;
type DialogController = { confirm: (options: ConfirmDialogOptions) => Promise<boolean>; prompt: (options: PromptDialogOptions) => Promise<string | null> };

const DialogContext = createContext<DialogController | null>(null);

function useActionDialog(): DialogController {
  const context = useContext(DialogContext);
  if (!context) throw new Error('ACTION_DIALOG_CONTEXT_REQUIRED');
  return context;
}

function ActionDialog({ request, onResolve }: { request: ConfirmDialogRequest | null; onResolve: (value: boolean) => void }) {
  useDialogAccessibility(Boolean(request), () => onResolve(false), '.action-dialog[role="dialog"]');
  if (!request) return null;
  return <div className="drawer-backdrop action-dialog-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onResolve(false); }}><section className="drawer action-dialog" role="dialog" aria-modal="true" aria-labelledby="action-dialog-title" aria-describedby="action-dialog-message" tabIndex={-1} onClick={(event) => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">İŞLEM ONAYI</span><h2 id="action-dialog-title">{request.title}</h2></div></div><div className="action-dialog-body"><p id="action-dialog-message">{request.message}</p></div><div className="form-actions"><button type="button" className="button button-soft" onClick={() => onResolve(false)}>{request.cancelLabel}</button><button type="button" className={`button ${request.destructive ? 'button-danger' : 'button-primary'}`} onClick={() => onResolve(true)}>{request.confirmLabel}</button></div></section></div>;
}

function PromptDialog({ request, onResolve }: { request: PromptDialogRequest | null; onResolve: (value: string | null) => void }) {
  const [value, setValue] = useState(request?.initialValue ?? '');
  const [validationError, setValidationError] = useState('');
  useDialogAccessibility(Boolean(request), () => onResolve(null), '.action-dialog[role="dialog"]');
  useEffect(() => {
    setValue(request?.initialValue ?? '');
    setValidationError('');
  }, [request]);
  if (!request) return null;
  const dialogRequest = request;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dialogRequest.required && !value.trim()) {
      setValidationError(dialogRequest.requiredMessage ?? 'Bu alan zorunlu.');
      return;
    }
    onResolve(value);
  }
  return <div className="drawer-backdrop action-dialog-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onResolve(null); }}><section className="drawer action-dialog" role="dialog" aria-modal="true" aria-labelledby="prompt-dialog-title" aria-describedby="prompt-dialog-message" tabIndex={-1} onClick={(event) => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">BİLGİ GİRİŞİ</span><h2 id="prompt-dialog-title">{dialogRequest.title}</h2></div></div><form onSubmit={submit}><div className="action-dialog-body"><p id="prompt-dialog-message">{dialogRequest.message}</p><label className="action-dialog-label" htmlFor="action-dialog-input">Yanıt</label><input id="action-dialog-input" value={value} onChange={(event) => { setValue(event.target.value); setValidationError(''); }} placeholder={dialogRequest.placeholder} aria-invalid={validationError ? 'true' : undefined} aria-describedby={validationError ? 'prompt-dialog-message prompt-dialog-error' : 'prompt-dialog-message'} />{validationError && <div id="prompt-dialog-error" className="form-error" role="alert">{validationError}</div>}</div><div className="form-actions"><button type="button" className="button button-soft" onClick={() => onResolve(null)}>{dialogRequest.cancelLabel}</button><button type="submit" className={`button ${dialogRequest.destructive ? 'button-danger' : 'button-primary'}`}>{dialogRequest.confirmLabel}</button></div></form></section></div>;
}

function DialogProvider({ children }: { children: React.ReactNode }) {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const controller = useMemo<DialogController>(() => ({
    confirm: (options) => new Promise<boolean>((resolve) => setRequest({ ...options, kind: 'confirm', resolve })),
    prompt: (options) => new Promise<string | null>((resolve) => setRequest({ ...options, kind: 'prompt', resolve })),
  }), []);
  function resolveDialog(value: boolean | string | null) {
    if (!request) return;
    setRequest(null);
    if (request.kind === 'confirm') request.resolve(value === true);
    else request.resolve(typeof value === 'string' ? value : null);
  }
  return <DialogContext.Provider value={controller}>{children}{request?.kind === 'confirm' ? <ActionDialog request={request} onResolve={resolveDialog} /> : <PromptDialog request={request?.kind === 'prompt' ? request : null} onResolve={resolveDialog} />}</DialogContext.Provider>;
}

function Login({ onLoggedIn, notice }: { onLoggedIn: (user: User) => void; notice?: string }) {
  const [mode, setMode] = useState<'login' | 'bootstrap' | 'register'>('login'); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [displayName, setDisplayName] = useState(''); const [setupKey, setSetupKey] = useState(''); const [inviteToken, setInviteToken] = useState(''); const [bootstrapAvailable, setBootstrapAvailable] = useState(false); const [error, setError] = useState(notice ?? ''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (notice) setError(notice); }, [notice]);
  useEffect(() => { const invite = new URLSearchParams(window.location.search).get('invite'); if (invite) { setInviteToken(invite); setMode('register'); } fetch('/api/auth/me', { credentials: 'same-origin', headers: { accept: 'application/json' } }).then(async (response) => { const body = await response.json().catch(() => ({})) as { bootstrapAvailable?: unknown }; setBootstrapAvailable(Boolean(body.bootstrapAvailable)); }).catch(() => undefined); }, []);
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { const endpoint = mode === 'login' ? '/api/auth/login' : mode === 'bootstrap' ? '/api/auth/bootstrap' : '/api/auth/register'; const result = await api<{ user: User }>(endpoint, { method: 'POST', body: JSON.stringify({ email, password, displayName, setupKey, inviteToken }) }); onLoggedIn(result.user); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Giriş başarısız'); } finally { setBusy(false); } }
  return <main className="auth-shell"><div className="auth-art"><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-copy"><span className="eyebrow">Editör Bakış · Çalışma sistemi</span><h1>Dağınık işleri değil,<br /><em>ekosistemi</em> yönet.</h1><p>Editörlük, atölye ve takvim akışını aynı çalışma masasında güvenli biçimde buluştur.</p><div className="art-stats"><span><b>01</b> kendi takvimin</span><span><b>02</b> ekip özeti</span><span><b>03</b> kayıtlı akış</span></div></div></div><section className="auth-card"><Logo /><div className="auth-heading"><span className="eyebrow">Güvenli giriş</span><h2>{mode === 'login' ? 'Çalışma alanına gir' : mode === 'bootstrap' ? 'İlk yönetici hesabını aç' : 'Davetini tamamla'}</h2><p>{mode === 'login' ? 'Editör Bakış ekibinin ortak çalışma masasına devam et.' : mode === 'bootstrap' ? 'Bu adım yalnızca boş çalışma alanının ilk kurulumu içindir.' : 'Yönetici davetiyle kendi hesabını oluştur; profil ve takvim alanın sana ait olsun.'}</p></div><form onSubmit={submit}>{(mode === 'bootstrap' || mode === 'register') && <label>Ad soyad<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" required /></label>}{mode === 'bootstrap' && <label>Kurulum anahtarı<input value={setupKey} onChange={(event) => setSetupKey(event.target.value)} required /></label>}{mode === 'register' && <label>Davet anahtarı<input value={inviteToken} onChange={(event) => setInviteToken(event.target.value)} required /></label>}<label>E-posta<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label><label>Şifre<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? 8 : 10} required /></label>{error && <div className="form-error" role="alert" aria-live="assertive">{error}</div>}<button className="button button-primary button-wide" disabled={busy}>{busy ? 'İşleniyor…' : mode === 'login' ? 'Giriş yap' : mode === 'bootstrap' ? 'Çalışma alanını kur' : 'Hesabımı oluştur'}</button></form><div className="auth-foot">{bootstrapAvailable && <button className="text-button" onClick={() => { setMode(mode === 'bootstrap' ? 'login' : 'bootstrap'); setError(''); }}>{mode === 'bootstrap' ? 'Giriş ekranına dön' : 'İlk kurulumu aç'}</button>}{mode === 'login' && !bootstrapAvailable && <button className="text-button" onClick={() => { setMode('register'); setError(''); }}>Davetim var</button>}<span>Oturumlar şifreli ve süreli tutulur.</span></div></section></main>;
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
  return <><div className="page-head"><div><span className="eyebrow">YÖNETİM & GÜVENLİK</span><h1>Denetim Merkezi</h1><p>Operasyon olaylarını, sahiplik sınırlarını ve çözüm akışını tek yerde izle.</p></div><div className="top-actions"><button className="button button-soft" onClick={() => setView('team')}>Ekip & yetki</button><button className="button button-primary" onClick={() => setView('home')}>Çalışma masası</button></div></div><div className="stat-grid"><StatCard value={incidents.length} label="Kayıtlı olay" accent="plum" /><StatCard value={incidents.filter((incident) => !['resolved', 'closed'].includes(incident.status)).length} label="Açık olay" accent="yellow" /><StatCard value={incidents.filter((incident) => incident.severity === 'critical' || incident.severity === 'high').length} label="Öncelikli" accent="sage" /><StatCard value={incidents.reduce((count, incident) => count + incident.evidenceCount, 0)} label="Kanıt kaydı" accent="sky" /></div><section className="panel"><div className="panel-head"><div><span className="eyebrow">OLAY KAYITLARI</span><h2>Güvenli özet</h2><p>Bu ekran yönetici içindir. Öğrenci PII'ı veya editörün kişisel notları bu listede gösterilmez.</p></div><Pill tone="plum">Salt okunur özet</Pill></div>{loading ? <div className="empty compact" role="status"><b>Denetim kayıtları yükleniyor…</b><span>Güvenli görünüm hazırlanıyor.</span></div> : error ? <div className="form-error" role="alert">{error}</div> : incidents.length ? <div className="compact-list">{incidents.map((incident) => <div className="compact-row" key={incident.id}><div><b>{incident.title}</b><small>{incident.summary} · {incident.ownerName} · {dateLabel(incident.updatedAt)}</small></div><Pill tone={incident.status === 'resolved' || incident.status === 'closed' ? 'green' : incident.severity === 'critical' || incident.severity === 'high' ? 'yellow' : 'plum'}>{statusLabel[incident.status] ?? incident.status}</Pill></div>)}</div> : <Empty title="Kayıtlı olay yok" text="Sistem şu anda açık bir denetim olayı bildirmiyor." action="Ekip & yetki" onClick={() => setView('team')} />}</section><AdminSecuritySummary data={data} /></>;
}

function AdminSecuritySummary({ data }: { data: Data }) {
  const [summary, setSummary] = useState<{ users: Array<{ id: string; displayName: string; email: string; memberships: Array<{ role: string }> }>; roles: Array<{ code: string; label: string }>; permissions: Array<{ code: string; label: string }> } | null>(null); const [error, setError] = useState('');
  useEffect(() => { if (!isWorkspaceAdmin(data.user, data.workspaceId)) return; api<typeof summary>('/api/admin/security?scope=workspace').then(setSummary).catch((caught) => setError(caught instanceof Error ? caught.message : 'Yönetici güvenlik özeti yüklenemedi')); }, [data.user, data.workspaceId]);
  if (!isWorkspaceAdmin(data.user, data.workspaceId)) return null;
  return <section className="panel"><div className="panel-head"><div><span className="eyebrow">YETKİ KONTROLÜ</span><h2>Yönetici erişim özeti</h2><p>Üyeler, çalışma alanı rolleri ve tanımlı platform izinleri; hassas audit payload’ları hariç tutulur.</p></div><Pill tone="plum">CEO</Pill></div>{error ? <div className="form-error" role="alert">{error}</div> : summary ? <><div className="compact-list">{summary.users.map((user) => <div className="compact-row" key={user.id}><div><b>{user.displayName}</b><small>{user.email} · {user.memberships.map((membership) => roleLabel(membership.role)).join(', ') || 'Üyelik yok'}</small></div><Pill tone="green">Aktif</Pill></div>)}</div><div className="subtle">{summary.roles.length} platform rolü · {summary.permissions.length} izin tanımı</div></> : <div className="empty compact" role="status"><b>Yetki özeti yükleniyor…</b><span>Yönetici kapsamı doğrulanıyor.</span></div>}</section>;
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
  return <section className="panel panel-accent"><div className="panel-head"><div><span className="eyebrow">GÜVENLİ YÖNETİCİ GÖRÜNÜMÜ</span><h2>Salt-okunur view-as</h2><p>Gerçek yönetici grant’i açılır; sonuç audit edilir, sürelidir ve hedef editörün PII alanlarını içermez.</p></div><Pill tone="plum">CEO</Pill></div><div className="form-grid"><label>Editör seç<select value={candidateId} onChange={(event) => setCandidateId(event.target.value)} disabled={busy || Boolean(viewAs)}><option value="">Bir editör seç</option>{data.team.filter((member) => member.id !== data.user.id).map((member) => <option value={member.id} key={member.id}>{member.displayName} · {roleLabel(member.role)}</option>)}</select></label><div className="form-actions"><button type="button" className="button button-dark" disabled={!candidateId || busy || Boolean(viewAs)} onClick={() => { void startViewAs(); }}>{busy && !viewAs ? 'Başlatılıyor…' : 'Salt-okunur görünümü başlat'}</button></div></div>{viewAs && <><div className="compact-row" role="status"><div><b>{viewAs.projection.subject.displayName} görünümü açık</b><small>{viewAs.projection.workload.workCount} iş · {viewAs.projection.workload.workshopCount} atölye · grant {viewAs.viewAs.grantId} · {dateLabel(viewAs.viewAs.expiresAt)} tarihine kadar</small><small>Salt okunur: {String(viewAs.viewAs.readOnly)} · PII: {String(viewAs.viewAs.pii)} · {viewAs.projection.privacy.redactedFields.length} alan redakte</small></div><Pill tone="green">Salt okunur</Pill><button type="button" className="link-button" disabled={busy} onClick={() => { void refreshViewAs(); }}>{busy ? 'Yenileniyor…' : 'GET ile yenile'}</button><button type="button" className="link-button" disabled={busy} onClick={() => { void stopViewAs(); }}>DELETE ile kapat</button></div><div className="dashboard-grid"><section className="drawer-section"><span className="eyebrow">PANEL ÖZETİ</span><h3>{viewAs.projection.subject.displayName}</h3><div className="info-stack"><span><b>Rol</b>{roleLabel(viewAs.projection.subject.role)}</span><span><b>Durum</b>{viewAs.projection.subject.status}</span><span><b>Planlı zaman</b>{Math.round(viewAs.projection.workload.scheduledMinutes / 60)} saat</span><span><b>Doluluk</b>{viewAs.projection.workload.occupancyPercent === null ? 'Tanımsız' : `%${viewAs.projection.workload.occupancyPercent}`}</span></div></section><section className="drawer-section"><span className="eyebrow">GÜVENLİ TAKVİM</span><h3>{viewAs.projection.calendar?.length ?? 0} etkinlik</h3><div className="compact-list">{viewAs.projection.calendar?.slice(0, 5).map((event) => <div className="compact-row" key={`${event.startsAt}-${event.eventKind}`}><div><b>{event.eventKind}</b><small>{zonedDateLabel(event.startsAt, event.timezone)} – {zonedDateLabel(event.endsAt, event.timezone, true)}</small></div><Pill tone="plum">Salt okunur</Pill></div>)}</div></section></div><section className="drawer-section"><span className="eyebrow">ATÖLYE ÖZETİ</span><h3>{viewAs.projection.workshops?.length ?? 0} program</h3><div className="compact-list">{viewAs.projection.workshops?.map((workshop) => <div className="compact-row" key={`${workshop.startsOn}-${workshop.programKind}`}><div><b>{workshop.programKind}</b><small>{dayLabel(workshop.startsOn)} · {workshop.sessionCount} oturum · {workshop.studentCount}/{workshop.capacity} öğrenci</small></div><Pill tone="yellow">{statusLabel[workshop.status] ?? workshop.status}</Pill></div>)}</div></section></>}{error && <div className="form-error" role="alert">{error}</div>}</section>;
}

type CatalogDraft = {
  code: string;
  name: string;
  domain: string;
  kind: string;
  dataClass: string;
  workflowTemplateVersion: string;
  publiclySelectable: boolean;
  sortOrder: string;
  description: string;
  status: string;
};

function emptyCatalogDraft(): CatalogDraft {
  return { code: '', name: '', domain: 'editorial', kind: 'client_service', dataClass: 'manuscript', workflowTemplateVersion: '1', publiclySelectable: true, sortOrder: '100', description: '', status: 'active' };
}

function CatalogModule({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  const manager = isCatalogManager(data.user, data.workspaceId);
  const [items, setItems] = useState<CatalogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<CatalogRecord | null>(null);
  const [draft, setDraft] = useState<CatalogDraft>(emptyCatalogDraft);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      if (manager) {
        const result = await api<{ items: CatalogRecord[] }>('/api/admin/catalog');
        setItems(result.items);
      } else {
        const result = await api<{ domains: Array<{ items?: CatalogRecord[] }> }>('/api/works/catalog');
        setItems(result.domains.flatMap((domain) => domain.items ?? []).map((item) => ({ ...item, active: true, status: 'active', version: 0 })));
      }
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Hizmet kataloğu yüklenemedi');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [manager]);

  function closeForm() {
    setEditing(null);
    setDraft(emptyCatalogDraft());
    setShowForm(false);
  }

  function startNew() {
    closeForm();
    setShowForm(true);
    setNotice('');
  }

  function startEdit(item: CatalogRecord) {
    setShowForm(true);
    setEditing(item);
    setDraft({ code: item.code, name: item.name, domain: item.domain, kind: item.kind, dataClass: item.dataClass, workflowTemplateVersion: String(item.workflowTemplateVersion), publiclySelectable: item.publiclySelectable, sortOrder: String(item.sortOrder), description: item.description ?? '', status: item.status });
    setNotice('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!manager) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const payload = { name: draft.name, domain: draft.domain, kind: draft.kind, dataClass: draft.dataClass, workflowTemplateVersion: Number(draft.workflowTemplateVersion), publiclySelectable: draft.publiclySelectable, sortOrder: Number(draft.sortOrder), description: draft.description || null, ...(editing ? { version: editing.version, status: draft.status } : { code: draft.code }) };
      await api(editing ? `/api/admin/catalog/${editing.id}` : '/api/admin/catalog', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      const wasEditing = Boolean(editing);
      closeForm(); setNotice(wasEditing ? 'Katalog kalemi güncellendi.' : 'Katalog kalemi eklendi.');
      await refresh();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Katalog kalemi kaydedilemedi');
    } finally { setBusy(false); }
  }

  async function changeStatus(item: CatalogRecord, status: string) {
    if (!manager) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api(`/api/admin/catalog/${item.id}`, { method: 'PATCH', body: JSON.stringify({ version: item.version, status }) });
      setNotice(status === 'archived' ? 'Katalog kalemi arşivlendi.' : status === 'inactive' ? 'Katalog kalemi pasifleştirildi.' : 'Katalog kalemi yeniden aktifleştirildi.');
      await refresh();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Katalog durumu güncellenemedi');
    } finally { setBusy(false); }
  }

  const statusText: Record<string, string> = { active: 'Aktif', inactive: 'Pasif', archived: 'Arşiv' };
  return <>
    <div className="page-head"><div><span className="eyebrow">KURUM · HİZMET KATALOĞU</span><h1>Hizmet kataloğu</h1><p>{manager ? 'Editoryal ve eğitim hizmetlerini tek kaynaktan yönet; değişiklikler yeni iş seçimlerine uygulanır.' : 'Ekibin kullandığı aktif hizmet kapsamını ve hizmet tanımlarını oku.'}</p></div>{manager && <button className="button button-primary" onClick={startNew}><Icon name="plus" size={15} /> Yeni katalog kalemi</button>}</div>
     <div className="scope-banner"><Icon name="lock" size={18} /><div><b>{manager ? 'Yönetim sınırı' : 'Salt okunur görünüm'}</b><span>{manager ? 'Yalnız CEO ve baş editör katalog kalemlerini ekleyebilir, düzenleyebilir veya arşivleyebilir.' : 'Editörler aktif katalog kapsamını okuyabilir; katalog kalemi ekleme, düzenleme ve arşivleme yetkisi yalnız CEO ve baş editördedir.'}</span></div><Pill tone={manager ? 'green' : 'neutral'}>{manager ? 'Yönetilebilir' : 'Salt okunur'}</Pill></div>
    {notice && <div className="form-success" role="status">{notice}</div>}
    {manager && showForm && <form className="panel form-panel" onSubmit={submit}><div className="panel-head"><div><span className="eyebrow">{editing ? 'KATALOG KALEMİ DÜZENLE' : 'YENİ KATALOG KALEMİ'}</span><h2>{editing ? draft.name : 'Hizmet tanımı ekle'}</h2><p>{editing ? `Sürüm ${editing.version}; eşzamanlı değişiklikler korunur.` : 'Kod benzersiz ve kalıcı kimlik olarak kullanılır.'}</p></div><button type="button" className="icon-button" aria-label="Katalog formunu kapat" onClick={closeForm}><Icon name="close" size={16} /></button></div><div className="form-grid"><label>Katalog kodu<input value={draft.code} disabled={Boolean(editing)} onChange={(event) => setDraft({ ...draft, code: event.target.value })} placeholder="editorial.copy_edit" required /></label><label>Görünen ad<input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required /></label><label>Alan<select value={draft.domain} onChange={(event) => { const domain = event.target.value; setDraft({ ...draft, domain, kind: domain === 'education' ? 'education_program' : 'client_service' }); }}><option value="editorial">Editoryal</option><option value="education">Eğitim</option></select></label><label>Kalem türü<select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value })}><option value="client_service">Hizmet</option><option value="education_program">Eğitim programı</option></select></label><label>Veri sınıfı<select value={draft.dataClass} onChange={(event) => setDraft({ ...draft, dataClass: event.target.value })}><option value="manuscript">Eser bağlamı</option><option value="student_sensitive">Öğrenci hassas</option><option value="internal">İç operasyon</option><option value="private_note">Özel not</option><option value="finance">Finans</option></select></label><label>İş akışı sürümü<input type="number" min="1" max="1000" value={draft.workflowTemplateVersion} onChange={(event) => setDraft({ ...draft, workflowTemplateVersion: event.target.value })} required /></label><label>Sıralama<input type="number" min="0" max="100000" value={draft.sortOrder} onChange={(event) => setDraft({ ...draft, sortOrder: event.target.value })} required /></label>{editing && <label>Yaşam döngüsü<select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}><option value="active">Aktif</option><option value="inactive">Pasif</option><option value="archived">Arşiv</option></select></label>}<label className="full">Açıklama<textarea value={draft.description} maxLength={2000} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Bu hizmetin operasyon kapsamı" /></label><label className="check-card selected full"><input type="checkbox" checked={draft.publiclySelectable} onChange={(event) => setDraft({ ...draft, publiclySelectable: event.target.checked })} /><span><b>İş ve atölye seçimlerinde göster</b><small>Pasif veya arşiv kalemleri yeni kayıtlarda seçilemez.</small></span></label></div>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button type="button" className="button button-soft" onClick={closeForm}>Vazgeç</button><button className="button button-primary" disabled={busy}>{busy ? 'Kaydediliyor…' : editing ? 'Değişiklikleri kaydet' : 'Katalog kalemini ekle'}</button></div></form>}
    <section className="panel"><div className="panel-head"><div><span className="eyebrow">KAYITLAR</span><h2>{items.length} hizmet kalemi</h2><p>{manager ? 'Pasif ve arşiv kayıtları da sürümleriyle görünür.' : 'Yalnızca aktif ve seçimlere açık hizmetler gösterilir.'}</p></div><button className="button button-soft" onClick={() => { void load(); }} disabled={loading}>Yenile</button></div><ResourceState loading={loading} error={error}>{items.length ? <div className="compact-list">{items.map((item) => <div className="compact-row catalog-row" key={item.id}><div><b>{item.name}</b><small>{item.code} · {item.domain === 'education' ? 'Eğitim' : 'Editoryal'} · {item.description || 'Açıklama eklenmedi.'}</small></div><div className="row-actions"><Pill tone={item.status === 'active' ? 'green' : item.status === 'archived' ? 'neutral' : 'yellow'}>{statusText[item.status] ?? item.status}</Pill>{manager && <><button className="link-button" disabled={busy} onClick={() => startEdit(item)}>Düzenle</button>{item.status === 'active' && <button className="link-button" disabled={busy} onClick={() => { void changeStatus(item, 'inactive'); }}>Pasifleştir</button>}{item.status !== 'archived' && <button className="link-button danger-link" disabled={busy} onClick={() => { void changeStatus(item, 'archived'); }}>Arşivle</button>}{item.status !== 'active' && <button className="link-button" disabled={busy} onClick={() => { void changeStatus(item, 'active'); }}>Aktifleştir</button>}</>}</div></div>)}</div> : <Empty title="Katalog kalemi yok" text={manager ? 'İlk hizmet veya eğitim programını ekleyerek kurum sözlüğünü oluştur.' : 'Yönetici aktif bir katalog kalemi yayınladığında burada görünür.'} action={manager ? 'Yeni katalog kalemi' : 'Yenile'} onClick={manager ? startNew : () => { void load(); }} />}</ResourceState></section>
  </>;
}

function CustomRoleAdminPanel({ data }: { data: Data }) {
  const admin = isWorkspaceAdmin(data.user, data.workspaceId);
  const [roles, setRoles] = useState<CustomRoleRecord[]>([]);
  const [permissions, setPermissions] = useState<CustomPermissionRecord[]>([]);
  const [draft, setDraft] = useState<{ id: string | null; code: string; label: string; description: string; version: number; active: boolean; permissions: string[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load() { if (!admin) return; setLoading(true); try { const result = await api<{ roles: CustomRoleRecord[]; permissions: CustomPermissionRecord[] }>('/api/admin/roles'); setRoles(result.roles); setPermissions(result.permissions); setError(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Özel roller yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, [admin]);
  function edit(role?: CustomRoleRecord) { setError(''); setDraft(role ? { id: role.id, code: role.code, label: role.label, description: role.description ?? '', version: role.version, active: role.active, permissions: [...role.permissions] } : { id: null, code: '', label: '', description: '', version: 1, active: true, permissions: [] }); }
  async function save(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (!draft || busy) return; setBusy(true); setError(''); try { let saved: CustomRoleRecord; if (draft.id) { const result = await api<{ role: CustomRoleRecord }>(`/api/admin/roles/${draft.id}`, { method: 'PATCH', body: JSON.stringify({ version: draft.version, label: draft.label, description: draft.description, status: draft.active ? 'active' : 'archived' }) }); saved = result.role; } else { const result = await api<{ role: CustomRoleRecord }>('/api/admin/roles', { method: 'POST', body: JSON.stringify({ code: draft.code, label: draft.label, description: draft.description }) }); saved = result.role; } if (saved.active && (draft.id !== null || draft.permissions.length > 0)) { const result = await api<{ role: CustomRoleRecord }>(`/api/admin/roles/${saved.id}/permissions`, { method: 'PUT', body: JSON.stringify({ version: saved.version, permissions: draft.permissions }) }); saved = { ...saved, ...result.role }; } setDraft(null); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Özel rol kaydedilemedi'); } finally { setBusy(false); } }
  if (!admin) return null;
  return <section className="panel role-management-panel"><div className="panel-head"><div><span className="eyebrow">ROL & YETKİ YÖNETİMİ</span><h2>Özel görev rolleri</h2><p>Temel üyelik rollerini bozmadan görev bazlı ek yetkileri burada tanımla ve sürümle.</p></div><div className="row-actions"><button type="button" className="button button-soft" onClick={() => edit()} disabled={busy}>＋ Yeni özel rol</button><button type="button" className="link-button" onClick={() => { void load(); }} disabled={loading}>{loading ? 'Yükleniyor…' : 'Yenile'}</button></div></div>{draft && <form className="form-panel role-form" onSubmit={save}><div className="form-grid"><label>Rol kodu<input value={draft.code} disabled={Boolean(draft.id) || busy} onChange={(event) => setDraft({ ...draft, code: event.target.value })} placeholder="workshop_coordinator" required /></label><label>Görünen ad<input value={draft.label} disabled={busy} onChange={(event) => setDraft({ ...draft, label: event.target.value })} placeholder="Atölye koordinatörü" required /></label><label className="full">Açıklama<textarea value={draft.description} disabled={busy} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Bu rol hangi operasyon sınırında kullanılır?" /></label><label className="check-card selected full"><input type="checkbox" checked={draft.active} disabled={busy} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} /><span><b>Rol aktif</b><small>Arşivlenen rol yeni davetlerde seçilemez.</small></span></label><div className="full"><span className="label">Yetkiler</span><div className="permission-grid">{permissions.map((permission) => <label className={`check-card ${draft.permissions.includes(permission.code) ? 'selected' : ''}`} key={permission.code}><input type="checkbox" checked={draft.permissions.includes(permission.code)} disabled={busy || !draft.active} onChange={(event) => setDraft({ ...draft, permissions: event.target.checked ? [...draft.permissions, permission.code].sort() : draft.permissions.filter((code) => code !== permission.code) })} /><span><b>{permission.label}</b><small>{permission.code} · {permission.description}</small></span></label>)}</div></div></div><div className="form-actions"><button type="button" className="button button-soft" onClick={() => setDraft(null)} disabled={busy}>Vazgeç</button><button className="button button-primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Rolü kaydet'}</button></div></form>}{error && <div className="form-error" role="alert">{error}</div>}<div className="compact-list">{roles.length ? roles.map((role) => <div className="compact-row role-row" key={role.id}><div><b>{role.label}</b><small>{role.code} · {role.permissions.length} yetki · sürüm {role.version}</small></div><Pill tone={role.active ? 'green' : 'neutral'}>{role.active ? 'Aktif' : 'Arşiv'}</Pill><button type="button" className="link-button" disabled={busy} onClick={() => edit(role)}>Düzenle</button></div>) : <div className="empty compact"><b>Özel rol yok.</b><span>Atölye koordinasyonu veya teslim sorumluluğu gibi görevleri temel rolden bağımsız tanımlayabilirsin.</span></div>}</div></section>;
}

function Team({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  return <><TeamAdminViewAs data={data} /><CustomRoleAdminPanel data={data} /><TeamBase data={data} refresh={refresh} /></>;
}

function TeamBase({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  const activeMembership = data.user.memberships.find((membership) => membership.workspaceId === data.workspaceId); const activeRole = activeMembership?.role ?? 'editor'; const canInvite = activeRole === 'admin'; const canGrantAdmin = activeRole === 'admin'; const [showForm, setShowForm] = useState(false); const [email, setEmail] = useState(''); const [role, setRole] = useState('editor'); const [customRoleId, setCustomRoleId] = useState(''); const [customRoles, setCustomRoles] = useState<CustomRoleRecord[]>([]); const [inviteSent, setInviteSent] = useState(false); const [invitations, setInvitations] = useState<InvitationRecord[]>([]); const [invitationLoading, setInvitationLoading] = useState(false); const [invitationBusy, setInvitationBusy] = useState<string | null>(null); const [memberBusy, setMemberBusy] = useState<string | null>(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const { confirm } = useActionDialog();
  async function loadInvitations() { if (!canInvite) return; setInvitationLoading(true); try { const result = await api<{ invitations: InvitationRecord[] }>('/api/team/invitations?limit=20'); setInvitations(result.invitations); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Davet kayıtları yüklenemedi'); } finally { setInvitationLoading(false); } }
  async function loadCustomRoles() { if (!canInvite) return; try { const result = await api<{ roles: CustomRoleRecord[]; permissions: CustomPermissionRecord[] }>('/api/admin/roles'); setCustomRoles(result.roles.filter((item) => item.active)); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Özel roller yüklenemedi'); } }
  useEffect(() => { void loadInvitations(); void loadCustomRoles(); }, [canInvite]);
  async function submit(event: FormEvent) { event.preventDefault(); if (busy) return; setBusy(true); setError(''); setInviteSent(false); try { await api<{ emailSent: boolean }>('/api/team/invitations', { method: 'POST', body: JSON.stringify({ email, role, ...(customRoleId ? { customRoleId } : {}) }) }); setInviteSent(true); setEmail(''); setCustomRoleId(''); await refresh(); await loadInvitations(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Davet e-postası gönderilemedi'); } finally { setBusy(false); } }
  async function resendInvitation(invitation: InvitationRecord) { if (invitationBusy) return; setInvitationBusy(invitation.id); setError(''); try { await api(`/api/team/invitations/${invitation.id}`, { method: 'POST' }); await loadInvitations(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Davet yeniden gönderilemedi'); } finally { setInvitationBusy(null); } }
  async function cancelInvitation(invitation: InvitationRecord) { if (invitationBusy) return; setInvitationBusy(invitation.id); setError(''); try { await api(`/api/team/invitations/${invitation.id}`, { method: 'DELETE' }); await loadInvitations(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Davet iptal edilemedi'); } finally { setInvitationBusy(null); } }
  async function updateMember(member: Member, patch: { role?: string; status?: string; customRoleId?: string | null }) {
    if (!canInvite || member.id === data.user.id || memberBusy) return;
    if (patch.status === 'suspended' && !await confirm({ title: 'Üyeyi askıya al', message: `${member.displayName} askıya alınsın mı?`, confirmLabel: 'Askıya al', cancelLabel: 'Vazgeç', destructive: true })) return;
    setMemberBusy(member.id); setError('');
    try { await api(`/api/team/members/${member.id}`, { method: 'PATCH', body: JSON.stringify(patch) }); await refresh(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Ekip üyesi güncellenemedi'); }
    finally { setMemberBusy(null); }
  }
  async function removeMember(member: Member) {
    if (!canInvite || member.id === data.user.id || memberBusy) return;
    if (!await confirm({ title: 'Üyeyi çalışma alanından çıkar', message: `${member.displayName} çalışma alanından çıkarılsın mı?`, confirmLabel: 'Çıkar', cancelLabel: 'Vazgeç', destructive: true })) return;
    setMemberBusy(member.id); setError('');
    try { await api(`/api/team/members/${member.id}`, { method: 'DELETE' }); await refresh(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Ekip üyesi çıkarılamadı'); }
    finally { setMemberBusy(null); }
  }
  function invitationStatus(invitation: InvitationRecord): { label: string; tone: 'green' | 'red' | 'yellow' | 'neutral' } { if (invitation.acceptedAt) return { label: 'Kabul edildi', tone: 'green' }; if (invitation.cancelledAt) return { label: 'İptal edildi', tone: 'neutral' }; if (new Date(invitation.expiresAt).getTime() <= Date.now()) return { label: 'Süresi doldu', tone: 'red' }; if (invitation.deliveryStatus === 'failed') return { label: 'E-posta başarısız', tone: 'red' }; if (invitation.deliveryStatus === 'sent' || invitation.deliveryStatus === 'delivered') return { label: 'E-posta gönderildi', tone: 'green' }; return { label: 'Gönderim bekliyor', tone: 'yellow' }; }
  return <>
    <div className="page-head"><div><span className="eyebrow">ROL & GÖRÜNÜRLÜK</span><h1>Ekip & yetki</h1><p>Herkes ortak özeti görür; düzenleme alanı sahiplik ve role göre açılır.</p></div>{canInvite && <button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Editör davet et</button>}</div>
     {showForm && <form className="panel form-panel" onSubmit={submit}><div className="panel-head"><div><span className="eyebrow">DAVET AKIŞI</span><h2>Editör kendi hesabını açsın</h2><p>Şifreyi editör belirler; davet yedi gün geçerlidir ve e-posta ile gönderilir.</p></div><button type="button" className="icon-button" onClick={() => setShowForm(false)}>×</button></div><div className="form-grid"><label>E-posta<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Rol<select value={role} onChange={(event) => setRole(event.target.value)}><option value="editor">Editör</option><option value="lead_editor">Baş editör</option>{canGrantAdmin && <option value="admin">CEO</option>}</select></label>{customRoles.length > 0 && <label>Ek görev rolü<select value={customRoleId} onChange={(event) => setCustomRoleId(event.target.value)}><option value="">Özel rol atama</option>{customRoles.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select><small className="field-help">Temel rolün yerine geçmez; güvenli ek yetkileri davet kabul edildiğinde aktarır.</small></label>}</div>{inviteSent && <div className="invite-result" role="status"><b>Davet e-postası gönderildi</b><span>Alıcı kendi bağlantısından hesabını oluşturacak. Davet yedi gün geçerlidir.</span></div>}{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Kapat</button><button className="button button-primary" disabled={busy}>{busy ? 'E-posta gönderiliyor…' : 'Davet gönder'}</button></div></form>}
    <section className="panel"><div className="panel-head"><div><span className="eyebrow">ORTAK ÖZET</span><h2>Ekip kapasitesi</h2><p>Detaylar gizli; yalnızca bu haftanın planlı zaman ve doluluk oranı görünür.</p></div></div><div className="load-list">{data.teamLoad.map((load) => <div className="load-row" key={load.editorId}><span className="avatar small">{load.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><div><b>{load.displayName}{load.editorId === data.user.id ? ' · sen' : ''}</b><small>{Math.round(load.scheduledMinutes / 60)} saat planlı · {load.capacityMinutes ? `${Math.round(load.capacityMinutes / 60)} saat uygunluk` : 'uygunluk tanımlanmadı'}</small></div><div className="load-meter"><span><i style={{ width: `${load.occupancyPercent}%` }} /></span><b>%{load.occupancyPercent}</b></div></div>)}</div></section>
     {canInvite && <section className="panel"><div className="panel-head"><div><span className="eyebrow">DAVET TAKİBİ</span><h2>Gönderilen davetler</h2><p>Başarısız teslimatlar burada görünür; aynı daveti yeniden gönderebilir veya iptal edebilirsin.</p></div><button type="button" className="link-button" disabled={invitationLoading} onClick={() => { void loadInvitations(); }}>{invitationLoading ? 'Yenileniyor…' : 'Yenile'}</button></div>{invitations.length ? <div className="compact-list">{invitations.map((invitation) => { const status = invitationStatus(invitation); const locked = Boolean(invitation.acceptedAt || invitation.cancelledAt); return <div className="compact-row" key={invitation.id}><div><b>{invitation.email}</b><small>{roleLabel(invitation.role)}{invitation.customRoleLabel ? ` · ${invitation.customRoleLabel}` : ''} · {zonedDateLabel(invitation.createdAt)} · {invitation.deliveryAttempts} deneme{invitation.lastDeliveryError ? ` · ${invitation.lastDeliveryError}` : ''}</small></div><Pill tone={status.tone}>{status.label}</Pill>{!locked && <div className="row-actions"><button type="button" className="link-button" disabled={invitationBusy === invitation.id} onClick={() => { void resendInvitation(invitation); }}>{invitationBusy === invitation.id ? 'İşleniyor…' : 'Yeniden gönder'}</button><button type="button" className="link-button danger-link" disabled={invitationBusy === invitation.id} onClick={() => { void cancelInvitation(invitation); }}>İptal</button></div>}</div>; })}</div> : invitationLoading ? <div className="empty compact"><b>Davetler yükleniyor…</b><span>Gönderim durumları kontrol ediliyor.</span></div> : <div className="empty compact"><b>Henüz davet yok.</b><span>Yeni bir editör davet ettiğinde teslimat durumu burada izlenir.</span></div>}{error && !showForm && <div className="form-error" role="alert">{error}</div>}</section>}
      <section className="panel"><div className="panel-head"><div><span className="eyebrow">ÜYELİK YÖNETİMİ</span><h2>Çalışma alanı üyeleri</h2><p>CEO, ekip üyelerinin rolünü ve erişim durumunu yönetebilir. Kendi hesabın bu listede korunur.</p></div></div><div className="member-grid">{data.team.map((member) => { const editable = canInvite && member.id !== data.user.id; const memberBusyNow = memberBusy === member.id; return <article className="member-card" key={member.id}><div className="member-top"><span className="avatar large">{member.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><Pill tone={member.id === data.user.id ? 'green' : 'neutral'}>{member.id === data.user.id ? 'Sen' : roleLabel(member.role)}</Pill></div><h2>{member.displayName}</h2><p>{member.headline || 'Profil açıklaması eklenmedi.'}</p>{member.customRoleLabel && <div className="member-role-note"><b>Ek görev:</b> {member.customRoleLabel}</div>}<div className="member-stats"><span><b>{member.workCount}</b> iş</span><span><b>{member.workshopCount}</b> atölye</span></div><div className="member-foot"><small>{member.status === 'active' ? 'Aktif' : member.status}</small>{editable && <div className="row-actions"><select aria-label={`${member.displayName} rolü`} value={member.role} disabled={memberBusyNow} onChange={(event) => { void updateMember(member, { role: event.target.value }); }}><option value="editor">Editör</option><option value="lead_editor">Baş editör</option><option value="admin">CEO</option></select>{customRoles.filter((item) => item.active).length > 0 && <select aria-label={`${member.displayName} ek görev rolü`} value={member.customRoleId ?? ''} disabled={memberBusyNow} onChange={(event) => { void updateMember(member, { customRoleId: event.target.value || null }); }}><option value="">Ek görev rolü yok</option>{customRoles.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>}<button type="button" className="link-button" disabled={memberBusyNow} onClick={() => { void updateMember(member, { status: member.status === 'active' ? 'suspended' : 'active' }); }}>{memberBusyNow ? 'Kaydediliyor…' : member.status === 'active' ? 'Askıya al' : 'Etkinleştir'}</button><button type="button" className="link-button danger-link" disabled={memberBusyNow} onClick={() => { void removeMember(member); }}>Çıkar</button></div>}</div></article>; })}</div>{error && !showForm && <div className="form-error" role="alert">{error}</div>}</section>
  </>;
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
  const profile = data.profile; const [displayName, setDisplayName] = useState(profile?.displayName ?? data.user.displayName); const [headline, setHeadline] = useState(profile?.headline ?? ''); const [bio, setBio] = useState(profile?.bio ?? ''); const [timezone, setTimezone] = useState(profile?.timezone ?? 'Europe/Istanbul'); const [availability, setAvailability] = useState<Availability[]>(profile?.availability ?? []); const [message, setMessage] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const avatarSrc = `/api/profile?asset=avatar&v=${profile?.version ?? 0}`;
  useEffect(() => { if (profile) { setDisplayName(profile.displayName); setHeadline(profile.headline ?? ''); setBio(profile.bio ?? ''); setTimezone(profile.timezone); setAvailability(profile.availability ?? []); } }, [profile]);
  async function submit(event: FormEvent) { event.preventDefault(); setError(''); setMessage(''); if (!profile || busy) return; setBusy(true); try { await api('/api/profile', { method: 'PATCH', body: JSON.stringify({ version: profile.version, displayName, headline, bio, timezone, availability }) }); setMessage('Profil kaydedildi.'); await refresh(); } catch (caught) { const code = caught instanceof Error ? caught.message : 'PROFILE_SAVE_FAILED'; const labels: Record<string, string> = { VERSION_CONFLICT: 'Profil başka bir sekmede güncellendi. Güncel veriyi alıp tekrar dene.', AVAILABILITY_OVERLAP: 'Aynı gün içindeki uygunluk aralıkları çakışamaz.', DUPLICATE_AVAILABILITY: 'Aynı uygunluk aralığı birden fazla kez eklenemez.', AVAILABILITY_INVALID: 'Uygunluk aralığının başlangıç ve bitiş saatlerini kontrol et.' }; setError(labels[code] ?? 'Profil kaydedilemedi'); } finally { setBusy(false); } }
  function addAvailability() { setAvailability([...availability, { weekday: 1, startsLocal: '10:00', endsLocal: '18:00', label: 'Çalışma saati', isActive: true }]); }
  return <><div className="page-head"><div><span className="eyebrow">KİŞİSEL ALAN</span><h1>Profilim</h1><p>Profilini ve hangi saatlerde çalışabildiğini burada yönet.</p></div><Pill tone="green">Yalnızca sen düzenleyebilirsin</Pill></div>{profile ? <form onSubmit={submit} className="profile-layout"><section className="panel profile-hero"><div className="profile-hero-top"><AvatarDisplay displayName={displayName} src={avatarSrc} size="hero" /><div><span className="eyebrow">EDİTÖR PROFİLİ</span><h2>{displayName}</h2><p>{headline || 'Uzmanlık başlığını ekle; ekip senin çalışma alanını güvenli özet olarak görsün.'}</p></div></div><div className="profile-stat-grid"><div><b>{data.works.filter((work) => work.primaryEditorId === data.user.id).length}</b><small>aktif iş</small></div><div><b>{data.workshops.filter((workshop) => workshop.ownerId === data.user.id).length}</b><small>atölye</small></div><div><b>{availability.filter((item) => item.isActive !== false).length}</b><small>aktif uygunluk</small></div></div></section><section className="panel"><div className="panel-head"><div><span className="eyebrow">BİLGİLER</span><h2>Profil ayrıntıları</h2></div></div><div className="form-grid"><label>Görünen ad<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></label><label>Uzmanlık başlığı<input value={headline} onChange={(event) => setHeadline(event.target.value)} placeholder="Örn. Roman ve anlatı editörü" /></label><label className="full">Kısa bio<textarea value={bio} onChange={(event) => setBio(event.target.value)} placeholder="Ekip arkadaşlarının görmesi gereken kısa açıklama" /></label><label>Zaman dilimi<select value={timezone} onChange={(event) => setTimezone(event.target.value)}><option>Europe/Istanbul</option><option>Europe/Berlin</option><option>UTC</option></select></label></div></section><section className="panel availability-panel"><div className="panel-head"><div><span className="eyebrow">TAKVİM ALTYAPISI</span><h2>Uygunluk aralıkları</h2><p>Atölye oturumları ve çalışma blokları için referans alınır.</p></div><button type="button" className="button button-soft" onClick={addAvailability}>＋ Aralık ekle</button></div>{availability.length ? availability.map((item, index) => <div className={`availability-row ${item.isActive === false ? 'is-inactive' : ''}`} key={`${item.weekday}-${index}`}><select aria-label={`${weekdays[item.weekday - 1] ?? 'Gün'} uygunluk günü`} value={item.weekday} onChange={(event) => setAvailability(availability.map((entry, idx) => idx === index ? { ...entry, weekday: Number(event.target.value) } : entry))}>{weekdays.map((day, dayIndex) => <option key={day} value={dayIndex + 1}>{day}</option>)}</select><input aria-label="Uygunluk başlangıç saati" type="time" value={item.startsLocal} onChange={(event) => setAvailability(availability.map((entry, idx) => idx === index ? { ...entry, startsLocal: event.target.value } : entry))} /><span>—</span><input aria-label="Uygunluk bitiş saati" type={item.endsLocal === '24:00' ? 'text' : 'time'} inputMode="numeric" value={item.endsLocal} onChange={(event) => setAvailability(availability.map((entry, idx) => idx === index ? { ...entry, endsLocal: event.target.value } : entry))} /><input aria-label="Uygunluk etiketi" value={item.label ?? ''} onChange={(event) => setAvailability(availability.map((entry, idx) => idx === index ? { ...entry, label: event.target.value } : entry))} placeholder="Etiket" /><label className="availability-toggle"><input type="checkbox" checked={item.isActive !== false} onChange={(event) => setAvailability(availability.map((entry, idx) => idx === index ? { ...entry, isActive: event.target.checked } : entry))} /><span>Aktif</span></label><button type="button" className="remove-button" aria-label={`${weekdays[item.weekday - 1] ?? 'Uygunluk'} aralığını kaldır`} onClick={() => setAvailability(availability.filter((_, idx) => idx !== index))}>×</button></div>) : <div className="empty compact"><b>Uygunluk tanımlanmadı.</b><span>İlk aralığı ekleyerek takvim planlamasını kolaylaştır.</span></div>}</section><div className="form-actions sticky-actions">{error && <div className="form-error" role="alert">{error}</div>}{message && <div className="form-success" role="status">✓ {message}</div>}<button className="button button-primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}</button></div></form> : <div className="panel"><Empty title="Profil bulunamadı" text="Bu kullanıcı için editör profili oluşturulmamış." action="Yenile" onClick={refresh} /></div>}</>;
}

function Settings({ user, workspaceId, onLogout }: { user: User; workspaceId: string; onLogout: () => void }) {
  type UserSettings = { timezone: string; defaultSection: string; compactMode: boolean; version: number };
  type WorkspaceSettings = { timezone: string; weekStartsOn: number; defaultWorkView: string; retentionDays: number; version: number };
  const activeRole = user.memberships.find((membership) => membership.workspaceId === workspaceId)?.role ?? 'editor';
  const admin = activeRole === 'admin';
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [workspaceSettings, setWorkspaceSettings] = useState<WorkspaceSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  async function load() {
    setLoading(true);
    try {
      const result = await api<{ user: UserSettings; workspace: WorkspaceSettings }>('/api/settings');
      setUserSettings(result.user);
      setWorkspaceSettings(result.workspace);
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Ayarlar yüklenemedi');
    } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  async function saveUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userSettings) return;
    setSaving(true); setError(''); setSaved('');
    try {
      const result = await api<{ user: UserSettings }>('/api/settings', { method: 'PATCH', body: JSON.stringify({ timezone: userSettings.timezone, defaultSection: userSettings.defaultSection, compactMode: userSettings.compactMode, userVersion: userSettings.version }) });
      if (result.user) setUserSettings(result.user);
      setSaved('Kişisel ayarların kaydedildi.');
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Kişisel ayarlar kaydedilemedi'); }
    finally { setSaving(false); }
  }
  async function saveWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceSettings || !admin) return;
    setSaving(true); setError(''); setSaved('');
    try {
      const result = await api<{ workspace: WorkspaceSettings }>('/api/settings', { method: 'PATCH', body: JSON.stringify({ workspaceTimezone: workspaceSettings.timezone, weekStartsOn: workspaceSettings.weekStartsOn, defaultWorkView: workspaceSettings.defaultWorkView, retentionDays: workspaceSettings.retentionDays, workspaceVersion: workspaceSettings.version }) });
      if (result.workspace) setWorkspaceSettings(result.workspace);
      setSaved('Çalışma alanı ayarları kaydedildi.');
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Çalışma alanı ayarları kaydedilemedi'); }
    finally { setSaving(false); }
  }
  if (loading) return <div className="panel empty compact" role="status" aria-busy="true"><b>Ayarlar yükleniyor…</b><span>Oturum ve çalışma alanı tercihleri doğrulanıyor.</span></div>;
  return <><div className="page-head"><div><span className="eyebrow">SİSTEM</span><h1>Ayarlar</h1><p>Oturum, kişisel görünüm ve çalışma alanı tercihlerini gerçek kayıt üzerinden yönet.</p></div></div>{error && <div className="form-error" role="alert">{error}</div>}{saved && <div className="form-success" role="status">{saved}</div>}<div className="settings-grid"><section className="panel settings-card"><div className="panel-head"><div><span className="eyebrow">KİŞİSEL TERCİHLER</span><h2>{user.email}</h2><p>Bu tercihler yalnızca kendi hesabını etkiler.</p></div></div>{userSettings ? <form onSubmit={saveUser}><div className="form-grid"><label>Zaman dilimi<input value={userSettings.timezone} onChange={(event) => setUserSettings({ ...userSettings, timezone: event.target.value })} placeholder="Europe/Istanbul" required /></label><label>Varsayılan bölüm<select value={userSettings.defaultSection} onChange={(event) => setUserSettings({ ...userSettings, defaultSection: event.target.value })}><option value="home">Çalışma masası</option><option value="works">Tüm işler</option><option value="calendar">Takvimim</option><option value="workshops">Atölyeler</option><option value="team">Editörler</option><option value="profile">Profilim</option></select></label><label className="check-card full"><input type="checkbox" checked={userSettings.compactMode} onChange={(event) => setUserSettings({ ...userSettings, compactMode: event.target.checked })} /><span><b>Sıkı liste görünümü</b><small>Yoğun listelerde satır aralığını azalt.</small></span></label></div><div className="form-actions"><button className="button button-primary" disabled={saving}>{saving ? 'Kaydediliyor…' : 'Kişisel ayarları kaydet'}</button></div></form> : <div className="empty compact"><b>Kişisel ayar kaydı yok.</b><button type="button" className="button button-soft" onClick={() => { void load(); }}>Yeniden dene</button></div>}</section>{admin && <section className="panel panel-accent"><div className="panel-head"><div><span className="eyebrow">ÇALIŞMA ALANI</span><h2>Kurumsal varsayılanlar</h2><p>Bu tercihler tüm editörlerin güvenli ortak varsayılanlarını belirler.</p></div><Pill tone="plum">CEO</Pill></div>{workspaceSettings ? <form onSubmit={saveWorkspace}><div className="form-grid"><label>Çalışma alanı zaman dilimi<input value={workspaceSettings.timezone} onChange={(event) => setWorkspaceSettings({ ...workspaceSettings, timezone: event.target.value })} required /></label><label>Hafta başlangıcı<select value={workspaceSettings.weekStartsOn} onChange={(event) => setWorkspaceSettings({ ...workspaceSettings, weekStartsOn: Number(event.target.value) })}>{weekdays.map((day, index) => <option value={index + 1} key={day}>{day}</option>)}</select></label><label>İş görünümü<select value={workspaceSettings.defaultWorkView} onChange={(event) => setWorkspaceSettings({ ...workspaceSettings, defaultWorkView: event.target.value })}><option value="list">Liste</option><option value="board">Pano</option></select></label><label>Saklama süresi (gün)<input type="number" min="30" max="3650" value={workspaceSettings.retentionDays} onChange={(event) => setWorkspaceSettings({ ...workspaceSettings, retentionDays: Number(event.target.value) })} /></label></div><div className="form-actions"><button className="button button-dark" disabled={saving}>{saving ? 'Kaydediliyor…' : 'Çalışma alanı ayarlarını kaydet'}</button></div></form> : <div className="empty compact"><b>Çalışma alanı ayarı yok.</b><span>Yönetici görünümü için kayıt oluşturulması gerekiyor.</span></div>}</section>}<section className="panel settings-card"><span className="eyebrow">OTURUM</span><h2>{user.email}</h2><p>Rol: <b>{roleLabel(activeRole)}</b>. Oturum süreli, HttpOnly ve rol sınırlarıyla korunur.</p><button className="button button-soft" onClick={onLogout}>Güvenli çıkış</button></section><section className="panel panel-accent"><span className="eyebrow">VERİ KORUMA</span><h2>Alanlar neden ayrıldı?</h2><p>Öğrenci bilgileri, kişisel notlar ve editoryal çalışma ayrıntıları yalnızca sahiplik kuralı içinden okunur. Ekip görünümü güvenli özetle sınırlıdır.</p></section></div></>;
}

type NotificationRecord = { id: string; kind: string; resourceType?: string; resourceId?: string; status: string; attempts: number; createdAt: string; lastError?: string | null };
type NotificationPreferences = { id?: string; emailEnabled: boolean; inAppEnabled: boolean; editorialUpdates: boolean; workshopReminders: boolean; teamUpdates: boolean; version: number };
type UserSetting = { timezone: string; defaultSection: string; compactMode: boolean; version: number };
type WorkspaceSetting = { timezone: string; weekStartsOn: number; defaultWorkView: string; retentionDays: number; version: number };
type SessionRecord = { id: string; createdAt: string; expiresAt: string; lastSeenAt: string; current: boolean };
type InvitationRecord = { id: string; email: string; role: string; customRoleId?: string | null; customRoleCode?: string | null; customRoleLabel?: string | null; createdAt: string; expiresAt: string; deliveryStatus: string; deliveryAttempts: number; lastDeliveryAttemptAt?: string | null; lastDeliveryError?: string | null; resendCount: number; acceptedAt?: string | null; cancelledAt?: string | null };
type QualityRecord = { id: string; operationId: string; operationCode: string; code: string; label: string; status: string; version: number; decisionNote?: string | null; canManage?: boolean };
type ReviewRecord = { id: string; operationCode: string; reviewerName: string; status: string; decisionNote?: string | null; version: number; updatedAt: string };
type DeliveryRecord = { id: string; deliverableLabel: string; fileVersionId: string | null; channel: string; status: string; version: number; createdAt: string };
type WorkshopSessionRecord = { id: string; weekNumber: number; startsAt: string; endsAt: string; timezone: string; status: string; version?: number };
type AttendanceRecord = { id: string; sessionId: string; studentId: string; status: string; correctedReason?: string | null; version: number };
type HomeworkRecord = { id: string; weeklyPlanId: string; studentId: string; title: string; instructions?: string | null; dueAt?: string | null; status: string; version: string };
type IncidentRecord = IncidentSummary & { version?: number; resolutionSummary?: string | null };
type AuditRecord = { id: string; action: string; resourceType: string; resourceId?: string | null; allowed: boolean; reason?: string | null; changedFields: string[]; occurredAt: string; actorDisplayName?: string | null };

const viewFromLocation = (): View => {
  if (typeof window === 'undefined') return 'home';
  const value = new URLSearchParams(window.location.search).get('view');
  return ['home', 'works', 'my-work', 'authors', 'tasks', 'calendar', 'shared-calendar', 'reports', 'deliveries', 'workshops', 'messages', 'help', 'announcements', 'library', 'catalog', 'earnings', 'leave', 'documents', 'notifications', 'team', 'audit', 'profile', 'settings'].includes(value ?? '') ? value as View : 'home';
};


function zonedDateLabel(value: string | number | Date, timeZone = 'Europe/Istanbul', withTime = true): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Tarih belirtilmedi';
  return new Intl.DateTimeFormat('tr-TR', withTime ? { dateStyle: 'medium', timeStyle: 'short', timeZone } : { dateStyle: 'medium', timeZone }).format(date);
}

function AvatarDisplay({ displayName, src, size = 'normal' }: { displayName: string; src?: string | null; size?: 'tiny' | 'small' | 'normal' | 'large' | 'hero' }) {
  const [failed, setFailed] = useState(false);
  const dimension = size === 'hero' ? 'hero-avatar' : size === 'large' ? 'large' : size === 'small' ? 'small' : size === 'tiny' ? 'tiny' : '';
  if (src && !failed) return <span className={`avatar ${dimension} avatar-image`}><img src={src} alt={`${displayName} profil fotoğrafı`} onError={() => setFailed(true)} /></span>;
  return <span className={`avatar ${dimension}`}>{initials(displayName)}</span>;
}

function ServiceSelector({ services, selected, onChange, disabled = false }: { services: Service[]; selected: string[]; onChange: (codes: string[]) => void; disabled?: boolean }) {
  const groups = useMemo(() => {
    const map = new Map<string, Service[]>();
    for (const service of services) {
      const key = service.domain === 'education' || service.kind === 'education' || service.kind === 'education_program' || service.code.includes('workshop') ? 'Eğitim & atölye' : service.kind === 'review' ? 'Kalite & inceleme' : 'Editörlük';
      map.set(key, [...(map.get(key) ?? []), service]);
    }
    return [...map.entries()];
  }, [services]);
  return <div className="service-selector" aria-label="Hizmet kapsamı seçici">
    {groups.map(([group, items]) => <fieldset className="service-group" key={group} disabled={disabled}>
      <legend>{group}</legend>
      <div className="check-grid">{items.map((service) => <label className={`check-card ${selected.includes(service.code) ? 'selected' : ''}`} key={service.code}>
        <input type="checkbox" checked={selected.includes(service.code)} onChange={(event) => onChange(event.target.checked ? [...selected, service.code] : selected.filter((code) => code !== service.code))} />
        <span><b>{service.name}</b><small>{service.code.replace(/^editorial\./, '')}</small></span>
      </label>)}</div>
    </fieldset>)}
  </div>;
}

function NotificationCenter({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [retryingIds, setRetryingIds] = useState<Set<string>>(() => new Set());
  const retryingIdsRef = useRef<Set<string>>(new Set());
  const [markingReadIds, setMarkingReadIds] = useState<Set<string>>(() => new Set());
  const markingReadIdsRef = useRef<Set<string>>(new Set());
  const popoverRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  async function load() {
    setLoading(true);
    try { const result = await api<{ notifications: NotificationRecord[] }>('/api/notifications?limit=30'); setNotifications(result.notifications); setError(''); setActionError(''); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Bildirimler yüklenemedi'); }
    finally { setLoading(false); }
  }
  const loadRef = useRef(load);
  loadRef.current = load;
  async function markRead(notification: NotificationRecord) {
    if (notification.status === 'read' || markingReadIdsRef.current.has(notification.id)) return;
    markingReadIdsRef.current.add(notification.id);
    setMarkingReadIds(new Set(markingReadIdsRef.current));
    setActionError('');
    try {
      await api(`/api/notifications/${notification.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'read' }) });
      setNotifications((items) => items.map((item) => item.id === notification.id ? { ...item, status: 'read' } : item));
      setActionError('');
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Bildirim okunamadı');
    } finally {
      markingReadIdsRef.current.delete(notification.id);
      setMarkingReadIds(new Set(markingReadIdsRef.current));
    }
  }
  async function retry(notification: NotificationRecord) {
    if (retryingIdsRef.current.has(notification.id)) return;
    retryingIdsRef.current.add(notification.id);
    setRetryingIds(new Set(retryingIdsRef.current));
    try { await api(`/api/notifications/${notification.id}`, { method: 'POST' }); await loadRef.current(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Bildirim yeniden denenemedi'); }
    finally {
      retryingIdsRef.current.delete(notification.id);
      setRetryingIds(new Set(retryingIdsRef.current));
    }
  }
  useEffect(() => {
    if (!open) return;
    const returnTarget = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusableSelector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusFirstControl = () => {
      const popover = popoverRef.current;
      if (!popover) return;
      const first = Array.from(popover.querySelectorAll<HTMLElement>(focusableSelector)).find((element) => element.offsetParent !== null);
      (first ?? popover).focus();
    };
    const animationFrame = window.requestAnimationFrame(focusFirstControl);
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); } };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const trigger = target instanceof Element ? target.closest('[aria-controls="notification-center-popover"]') : null;
      if (!popoverRef.current?.contains(target) && !trigger) closeRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    void loadRef.current();
    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
      if (returnTarget?.isConnected) returnTarget.focus();
    };
  }, [open]);
  if (!open) return null;
  return <div ref={popoverRef} className="notification-popover" role="dialog" aria-modal="false" aria-labelledby="notification-center-title" tabIndex={-1}><div className="notification-head"><div><span className="eyebrow">GÜNCELLEMELER</span><h2 id="notification-center-title">Bildirimler</h2></div><button className="icon-button" aria-label="Bildirimleri kapat" onClick={() => closeRef.current()}><Icon name="close" size={16} /></button></div>{loading ? <div className="empty compact" role="status"><b>Bildirimler yükleniyor…</b><span>Yeni atamalar ve durum değişiklikleri kontrol ediliyor.</span></div> : error ? <div className="form-error" role="alert"><span>{error}</span><button type="button" className="button button-soft" onClick={() => { void loadRef.current(); }}>Yeniden dene</button></div> : notifications.length ? <div className="notification-list">{actionError && <div className="form-error" role="alert"><span>{actionError}</span><span>İşlem düğmesini kullanarak tekrar deneyebilirsin.</span></div>}{notifications.map((notification) => { const markingRead = markingReadIds.has(notification.id); return <div className={`notification-item ${notification.status === 'read' ? 'read' : ''}`} key={notification.id}><div><b>{notification.kind.replaceAll('_', ' ')}</b><small>{zonedDateLabel(notification.createdAt)}</small>{notification.lastError && <span className="notification-error">{notification.lastError}</span>}</div><div className="notification-actions">{notification.status !== 'read' && <button className="link-button" disabled={markingRead} aria-busy={markingRead} onClick={() => { void markRead(notification); }}>{markingRead ? 'Kaydediliyor…' : 'Okundu'}</button>}{notification.status === 'failed' && <button className="link-button" disabled={retryingIds.has(notification.id)} aria-busy={retryingIds.has(notification.id)} onClick={() => { void retry(notification); }}>{retryingIds.has(notification.id) ? 'Deneniyor…' : 'Yeniden dene'}</button>}</div></div>; })}</div> : <div className="empty compact"><b>Yeni bildirim yok.</b><span>Atama, davet ve çalışma durumu değişiklikleri burada görünür.</span></div>}</div>;
}

function AuthorsModule({ data, navigate }: { data: Data; navigate: (next: View, id?: string) => void }) {
  const [authors, setAuthors] = useState<AuthorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [creating, setCreating] = useState(false);
  const createBusyRef = useRef(false);
  const [filter, setFilter] = useState<AuthorFilter>('active');
  const [selected, setSelected] = useState<AuthorDetailRecord | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState<'archive' | 'restore' | null>(null);
  const saveBusyRef = useRef(false);
  const archiveBusyRef = useRef(false);
  const { prompt } = useActionDialog();
  const canManage = ['admin', 'lead_editor'].includes(activeWorkspaceRole(data.user, data.workspaceId));

  useDialogAccessibility(Boolean(selected), () => closeDrawer());

  function authorError(caught: unknown, fallback: string): string {
    if (!(caught instanceof ApiRequestError)) return caught instanceof Error ? caught.message : fallback;
    if (caught.code === 'VERSION_CONFLICT') return 'Bu kayıt başka biri tarafından değişti. Güncel kaydı yenile ve tekrar dene.';
    if (caught.status === 403 || caught.code === 'INSUFFICIENT_ROLE') return 'Yazar yönetimi yalnızca CEO ve baş editöre açıktır; sunucu tarafından reddedildi (HTTP 403).';
    return caught.message || fallback;
  }

  function filterFromLocation(): AuthorFilter {
    if (typeof window === 'undefined') return 'active';
    const value = new URLSearchParams(window.location.search).get('authorFilter');
    return value === 'archived' || value === 'all' || value === 'active' ? value : 'active';
  }

  function syncAuthorUrl(nextFilter: AuthorFilter, id?: string) {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    params.set('view', 'authors');
    params.set('authorFilter', nextFilter);
    if (id) params.set('id', id);
    else params.delete('id');
    window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
  }

  function changeFilter(nextFilter: AuthorFilter) {
    setFilter(nextFilter);
    syncAuthorUrl(nextFilter);
  }

  function prepareEdit(author: AuthorDetailRecord) {
    setEditDisplayName(author.displayName);
    setEditEmail(author.email ?? '');
    setEditPhone(author.phone ?? '');
  }

  async function load() {
    try {
      setLoading(true);
      const result = await api<{ authors: AuthorRecord[] }>('/api/authors');
      setAuthors(result.authors);
      setError('');
    } catch (caught) {
      setError(authorError(caught, 'Yazarlar yüklenemedi'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setFilter(filterFromLocation());
    void load();
    const syncFilter = () => setFilter(filterFromLocation());
    window.addEventListener('popstate', syncFilter);
    return () => window.removeEventListener('popstate', syncFilter);
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createBusyRef.current) return;
    createBusyRef.current = true;
    setCreating(true);
    setError('');
    try {
      await api('/api/authors', { method: 'POST', body: JSON.stringify({ displayName, email: email || null, phone: phone || null, privateNotes: null }) });
      setShowForm(false);
      setDisplayName('');
      setEmail('');
      setPhone('');
      await load();
    } catch (caught) {
      setError(authorError(caught, 'Yazar oluşturulamadı'));
    } finally {
      createBusyRef.current = false;
      setCreating(false);
    }
  }

  async function openAuthor(author: AuthorRecord) {
    setSelected(author);
    prepareEdit(author);
    setDrawerLoading(true);
    setDrawerError('');
    setConflict(false);
    syncAuthorUrl(filter, author.id);
    try {
      const result = await api<{ author: AuthorDetailRecord }>(`/api/authors/${author.id}`);
      setSelected(result.author);
      prepareEdit(result.author);
    } catch (caught) {
      setDrawerError(authorError(caught, 'Yazar ayrıntıları yüklenemedi'));
    } finally {
      setDrawerLoading(false);
    }
  }

  function closeDrawer() {
    setSelected(null);
    setDrawerError('');
    setConflict(false);
    navigate('authors');
    syncAuthorUrl(filter);
  }

  async function reloadSelected() {
    if (!selected) return;
    await openAuthor(selected);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !canManage || saveBusyRef.current) return;
    saveBusyRef.current = true;
    setSaving(true);
    setDrawerError('');
    setConflict(false);
    try {
      const result = await api<{ author: AuthorRecord }>(`/api/authors/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ version: selected.version, displayName: editDisplayName, email: editEmail || null, phone: editPhone || null }),
      });
      setSelected(result.author);
      prepareEdit(result.author);
      setAuthors((current) => current.map((author) => author.id === result.author.id ? result.author : author));
      setDrawerError('');
    } catch (caught) {
      setDrawerError(authorError(caught, 'Yazar güncellenemedi'));
      if (caught instanceof ApiRequestError && caught.code === 'VERSION_CONFLICT') setConflict(true);
    } finally {
      saveBusyRef.current = false;
      setSaving(false);
    }
  }

  async function archive() {
    if (!selected || !canManage || selected.status === 'archived' || archiveBusyRef.current) return;
    const reason = await prompt({ title: 'Yazarı arşivle', message: `“${selected.displayName}” kaydı arşive taşınacak. Kayıt silinmez ve sürüm kontrollü olarak geri alınabilir. Arşivleme gerekçesini yaz.`, confirmLabel: 'Arşivle', cancelLabel: 'Vazgeç', placeholder: 'Arşivleme gerekçesi', required: true, requiredMessage: 'Arşivleme gerekçesi boş bırakılamaz.', destructive: true });
    if (!reason?.trim()) return;
    archiveBusyRef.current = true;
    setArchiveBusy('archive');
    setDrawerError('');
    setConflict(false);
    try {
      const result = await api<{ author: { id: string; status: string; version: number } }>(`/api/authors/${selected.id}`, { method: 'DELETE', headers: { 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ version: selected.version }) });
      const next = { ...selected, status: result.author.status, version: result.author.version };
      setSelected(next);
      setAuthors((current) => current.map((author) => author.id === next.id ? { ...author, status: next.status, version: next.version } : author));
    } catch (caught) {
      setDrawerError(authorError(caught, 'Yazar arşivlenemedi'));
      if (caught instanceof ApiRequestError && caught.code === 'VERSION_CONFLICT') setConflict(true);
    } finally {
      archiveBusyRef.current = false;
      setArchiveBusy(null);
    }
  }

  async function restore() {
    if (!selected || !canManage || selected.status !== 'archived' || archiveBusyRef.current) return;
    archiveBusyRef.current = true;
    setArchiveBusy('restore');
    setDrawerError('');
    setConflict(false);
    try {
      const result = await api<{ author: { id: string; status: string; version: number } }>(`/api/authors/${selected.id}/restore`, { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ version: selected.version }) });
      const next = { ...selected, status: result.author.status, version: result.author.version };
      setSelected(next);
      setAuthors((current) => current.map((author) => author.id === next.id ? { ...author, status: next.status, version: next.version } : author));
    } catch (caught) {
      setDrawerError(authorError(caught, 'Yazar arşivden geri alınamadı'));
      if (caught instanceof ApiRequestError && caught.code === 'VERSION_CONFLICT') setConflict(true);
    } finally {
      archiveBusyRef.current = false;
      setArchiveBusy(null);
    }
  }

  const visibleAuthors = authors.filter((author) => filter === 'all' || author.status === filter);
  const filterLabel = filter === 'active' ? 'Aktif' : filter === 'archived' ? 'Arşiv' : 'Tümü';
  return <>
    <div className="page-head"><div><span className="eyebrow">İLİŞKİLİ KAYITLAR</span><h1>Yazarlar</h1><p>Yazar kaydını eserlerden ayrı tut; iletişim ve özel notları yalnız yetkili rol görür.</p></div><div className="top-actions">{canManage && <button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Yazar ekle</button>}<button className="button button-soft" onClick={() => navigate('works')}>Eserlere git</button></div></div>
    {!canManage && <div className="scope-banner" role="status"><Icon name="lock" size={18} /><div><b>Salt okunur yazar görünümü</b><span>Editör rolü yazar yönetemez. Düzenleme, arşivleme ve geri alma sunucu tarafında da 403 ile korunur.</span></div><Pill tone="neutral">Salt okunur</Pill></div>}
    {showForm && canManage && <form className="panel form-panel" onSubmit={create} aria-busy={creating}><div className="form-grid"><label>Ad soyad<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required minLength={2} disabled={creating} /></label><label>E-posta<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={creating} /></label><label>Telefon<input value={phone} onChange={(event) => setPhone(event.target.value)} disabled={creating} /></label></div><div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)} disabled={creating}>Vazgeç</button><button className="button button-primary" disabled={creating} aria-busy={creating}>{creating ? 'Oluşturuluyor…' : 'Yazar kaydını oluştur'}</button></div></form>}
    <section className="panel"><div className="panel-head"><div><span className="eyebrow">ESER BAĞLANTILARI</span><h2>{visibleAuthors.length} {filterLabel.toLocaleLowerCase('tr-TR')} yazar kaydı</h2></div><button className="link-button" onClick={() => { void load(); }} disabled={loading} aria-busy={loading}>{loading ? 'Yükleniyor…' : 'Yenile'}</button></div><div className="table-toolbar"><div><b>Yazar durumu</b><span> · filtre URL’de korunur</span></div><div className="work-filters" role="group" aria-label="Yazar filtreleri"><button type="button" className={filter === 'active' ? 'filter-active' : ''} aria-pressed={filter === 'active'} onClick={() => changeFilter('active')}>Aktif</button><button type="button" className={filter === 'archived' ? 'filter-active' : ''} aria-pressed={filter === 'archived'} onClick={() => changeFilter('archived')}>Arşiv</button><button type="button" className={filter === 'all' ? 'filter-active' : ''} aria-pressed={filter === 'all'} onClick={() => changeFilter('all')}>Tümü</button></div></div><ResourceState loading={loading} error={error} onRetry={() => { void load(); }}>{visibleAuthors.length ? <div className="compact-list">{visibleAuthors.map((author) => { const firstWork = data.works.find((work) => work.authorDisplayName?.trim() === author.displayName); return <div className="compact-row" key={author.id}><AvatarDisplay displayName={author.displayName} size="small" /><button className="compact-row-button" onClick={() => { void openAuthor(author); }} aria-label={`${author.displayName} yazarını aç`}><b>{author.displayName}</b><small>{author.workCount} eser · {author.activeProjectCount} aktif proje{author.canManage && author.email ? ` · ${author.email}` : ''}</small></button><div className="row-actions"><Pill tone={author.status === 'active' ? 'green' : 'yellow'}>{author.status === 'active' ? 'Aktif' : 'Arşiv'}</Pill><button className="link-button" onClick={() => { void openAuthor(author); }}>{canManage ? 'Düzenle' : 'Ayrıntıyı aç'}</button>{firstWork && <button className="link-button" onClick={() => navigate('works', firstWork.id)}>Eseri aç</button>}</div></div>; })}</div> : <Empty title={filter === 'all' ? 'Yazar kaydı yok' : `${filterLabel} yazar yok`} text={filter === 'all' ? 'İlk yazar kaydını oluşturarak eser ilişkilerini düzenli tut.' : 'Bu filtrede gösterilecek yazar bulunmuyor.'} action={canManage && filter !== 'all' ? 'Tümünü gör' : canManage ? 'Yazar ekle' : 'Eserlere git'} onClick={() => { if (canManage && filter !== 'all') changeFilter('all'); else if (canManage) setShowForm(true); else navigate('works'); }} />}</ResourceState></section>
    {selected && <div className="drawer-backdrop" onClick={closeDrawer}><aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="author-detail-title" onClick={(event) => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">{canManage ? 'YAZAR DÜZENLEME' : 'YAZAR DETAYI'}</span><h2 id="author-detail-title">{selected.displayName}</h2></div><button className="icon-button" aria-label="Yazar ayrıntısını kapat" onClick={closeDrawer}><Icon name="close" size={16} /></button></div>{drawerLoading ? <div className="empty compact" role="status" aria-busy="true"><b>Yazar ayrıntıları yükleniyor…</b><span>Güncel sürüm ve yetki doğrulanıyor.</span></div> : <><div className="scope-banner"><Icon name={canManage ? 'check' : 'lock'} size={18} /><div><b>{canManage ? 'Yönetici düzenleme alanı' : 'Salt okunur görünüm'}</b><span>{canManage ? 'Değişiklikler sürüm kontrollüdür; arşivli kayıt önce geri alınmalıdır.' : 'Bu kayıt okunabilir; değişiklikler sunucu tarafında 403 ile engellenir.'}</span></div><Pill tone={selected.status === 'active' ? 'green' : 'yellow'}>{selected.status === 'active' ? 'Aktif' : 'Arşiv'}</Pill></div><section className="drawer-section archive-panel" aria-live="polite" aria-busy={Boolean(archiveBusy)}><div className="section-title"><div><h3>Arşiv ve sürüm</h3><small>Sürüm {selected.version} · Kayıt silinmez.</small></div><Pill tone={selected.status === 'active' ? 'green' : 'yellow'}>{selected.status === 'active' ? 'Aktif' : 'Arşiv'}</Pill></div>{canManage && <div className="form-actions"><span className="subtle">{archiveBusy ? archiveBusy === 'archive' ? 'Arşivleniyor…' : 'Geri alınıyor…' : ''}</span>{selected.status === 'active' ? <button type="button" className="button button-dark" disabled={Boolean(archiveBusy)} onClick={() => { void archive(); }}>Arşivle</button> : <button type="button" className="button button-primary" disabled={Boolean(archiveBusy)} onClick={() => { void restore(); }}>{archiveBusy === 'restore' ? 'Geri alınıyor…' : 'Arşivden geri al'}</button>}</div>}</section><form className="drawer-section form-grid" onSubmit={save} aria-busy={saving}><label>Ad soyad<input value={editDisplayName} onChange={(event) => setEditDisplayName(event.target.value)} required minLength={2} disabled={!canManage || saving || selected.status === 'archived'} /></label><label>E-posta<input type="email" value={editEmail} onChange={(event) => setEditEmail(event.target.value)} disabled={!canManage || saving || selected.status === 'archived'} /></label><label>Telefon<input value={editPhone} onChange={(event) => setEditPhone(event.target.value)} disabled={!canManage || saving || selected.status === 'archived'} /></label>{drawerError && <div className="form-error full" role="alert"><span>{drawerError}</span>{conflict && <button type="button" className="button button-soft" onClick={() => { void reloadSelected(); }}>Güncel kaydı yenile</button>}{drawerError.includes('403') && <small>Rolün değişmiş olabilir; sayfayı yenileyip yetkini kontrol et.</small>}</div>}<div className="form-actions full">{canManage && <button className="button button-primary" disabled={saving || selected.status === 'archived'} aria-busy={saving}>{saving ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}</button>}</div></form></>}</aside></div>}
  </>;
}

function MessagesModule({ data }: { data: Data }) {
  const [threads, setThreads] = useState<CollaborationThread[]>([]); const [selected, setSelected] = useState<CollaborationThread | null>(null); const [messages, setMessages] = useState<CollaborationMessage[]>([]); const [participantId, setParticipantId] = useState(''); const [subject, setSubject] = useState(''); const [body, setBody] = useState(''); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [messagesLoading, setMessagesLoading] = useState(false); const [messagesError, setMessagesError] = useState(''); const [sendError, setSendError] = useState(''); const [creatingThread, setCreatingThread] = useState(false); const [sendingMessage, setSendingMessage] = useState(false); const createThreadBusyRef = useRef(false); const sendMessageBusyRef = useRef(false); const messagesRequestRef = useRef(0);
  async function load() { try { setLoading(true); const result = await api<{ threads: CollaborationThread[] }>('/api/collaboration/threads'); setThreads(result.threads); setError(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Mesajlar yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, []);
  async function openThread(thread: CollaborationThread) { const requestId = ++messagesRequestRef.current; setSelected(thread); setMessages([]); setMessagesError(''); setMessagesLoading(true); try { const result = await api<{ messages: CollaborationMessage[] }>(`/api/collaboration/threads/${thread.id}/messages`); if (messagesRequestRef.current === requestId) setMessages(result.messages); } catch (caught) { if (messagesRequestRef.current === requestId) setMessagesError(caught instanceof Error ? caught.message : 'Mesaj dizisi yüklenemedi'); } finally { if (messagesRequestRef.current === requestId) setMessagesLoading(false); } }
  async function createThread(event: FormEvent) { event.preventDefault(); if (!participantId || createThreadBusyRef.current) return; createThreadBusyRef.current = true; setCreatingThread(true); setError(''); try { const result = await api<{ thread: CollaborationThread }>('/api/collaboration/threads', { method: 'POST', body: JSON.stringify({ kind: 'direct', subject: subject || null, participantIds: [participantId] }) }); setSubject(''); setParticipantId(''); await load(); await openThread(result.thread); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Mesaj dizisi oluşturulamadı'); } finally { createThreadBusyRef.current = false; setCreatingThread(false); } }
  async function sendMessage(event: FormEvent) { event.preventDefault(); if (!selected || !body.trim() || messagesLoading || sendMessageBusyRef.current) return; sendMessageBusyRef.current = true; setSendingMessage(true); setSendError(''); try { const result = await api<{ message: CollaborationMessage }>(`/api/collaboration/threads/${selected.id}/messages`, { method: 'POST', body: JSON.stringify({ body: body.trim() }) }); setMessages((current) => [...current, result.message]); setBody(''); } catch (caught) { setSendError(caught instanceof Error ? caught.message : 'Mesaj gönderilemedi'); } finally { sendMessageBusyRef.current = false; setSendingMessage(false); } }
  return <><div className="page-head"><div><span className="eyebrow">EKİP İLETİŞİMİ</span><h1>Mesajlar</h1><p>İş ataması yerine operasyonel koordinasyon için ekip içi mesaj dizilerini kullan.</p></div></div><div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><span className="eyebrow">DİZİLER</span><h2>{threads.length} konuşma</h2></div><button className="link-button" onClick={() => { void load(); }}>Yenile</button></div><form className="inline-form" onSubmit={createThread}><select value={participantId} onChange={(event) => setParticipantId(event.target.value)} aria-label="Konuşulacak editör" required disabled={creatingThread}><option value="">Editör seç</option>{data.team.filter((member) => member.id !== data.user.id).map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}</select><input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Konu (opsiyonel)" disabled={creatingThread} /><button className="button button-soft" disabled={creatingThread} aria-busy={creatingThread}>{creatingThread ? 'Oluşturuluyor…' : 'Yeni konuşma'}</button></form><ResourceState loading={loading} error={error}>{threads.length ? <div className="compact-list">{threads.map((thread) => <button className={`compact-row compact-row-button ${selected?.id === thread.id ? 'selected' : ''}`} key={thread.id} onClick={() => { void openThread(thread); }}><div><b>{thread.subject || 'Ekip konuşması'}</b><small>{thread.kind} · {thread.status} · {zonedDateLabel(thread.updatedAt)}</small></div><Pill tone="plum">{thread.participantIds.length} kişi</Pill></button>)}</div> : <Empty title="Konuşma yok" text="Bir editör seçerek ilk operasyon konuşmasını başlat." action="Yenile" onClick={() => { void load(); }} />}</ResourceState></section><section className="panel"><div className="panel-head"><div><span className="eyebrow">MESAJ AKIŞI</span><h2>{selected?.subject || 'Bir konuşma seç'}</h2></div></div>{selected ? messagesLoading ? <div className="empty compact" role="status"><b>Mesajlar yükleniyor…</b><span>Konuşma geçmişi getiriliyor.</span></div> : messagesError ? <div className="form-error" role="alert"><span>{messagesError}</span><button type="button" className="button button-soft" onClick={() => { void openThread(selected); }}>Yeniden dene</button></div> : <><div className="notification-list">{messages.length ? messages.map((message) => <div className="notification-item" key={message.id}><div><b>{message.authorDisplayName || (message.authorId === data.user.id ? 'Sen' : 'Ekip üyesi')}</b><small>{zonedDateLabel(message.createdAt)}</small><span>{message.body}</span></div></div>) : <div className="empty compact"><b>Henüz mesaj yok.</b><span>İlk mesajı gönder.</span></div>}</div>{sendError && <div className="form-error" role="alert">{sendError}</div>}<form className="inline-form" onSubmit={sendMessage}><input value={body} onChange={(event) => setBody(event.target.value)} placeholder="Mesajını yaz" aria-label="Mesajını yaz" required disabled={sendingMessage} /><button className="button button-primary" disabled={sendingMessage || messagesLoading} aria-busy={sendingMessage}>{sendingMessage ? 'Gönderiliyor…' : 'Gönder'}</button></form></> : <div className="empty compact"><b>Mesaj dizisi seçilmedi.</b><span>Sol listeden bir konuşma aç.</span></div>}</section></div></>;
}

function HelpModule({ data }: { data: Data }) {
  const admin = isWorkspaceAdmin(data.user, data.workspaceId); const [articles, setArticles] = useState<HelpArticle[]>([]); const [requests, setRequests] = useState<HelpRequest[]>([]); const [articlesLoading, setArticlesLoading] = useState(true); const [articlesError, setArticlesError] = useState(''); const [requestsLoading, setRequestsLoading] = useState(true); const [requestsError, setRequestsError] = useState(''); const [showForm, setShowForm] = useState(false); const [category, setCategory] = useState('general'); const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [submitting, setSubmitting] = useState(false); const submitBusyRef = useRef(false);
  const { prompt } = useActionDialog();
  async function loadArticles() { try { setArticlesLoading(true); const result = await api<{ articles: HelpArticle[] }>('/api/collaboration/help'); setArticles(result.articles.filter((article) => article.status === 'published' || admin)); setArticlesError(''); } catch (caught) { setArticlesError(caught instanceof Error ? caught.message : 'Yardım makaleleri yüklenemedi'); } finally { setArticlesLoading(false); } }
  async function loadRequests() { try { setRequestsLoading(true); const result = await api<{ requests: HelpRequest[] }>('/api/collaboration/help'); setRequests(result.requests); setRequestsError(''); } catch (caught) { setRequestsError(caught instanceof Error ? caught.message : 'Destek talepleri yüklenemedi'); } finally { setRequestsLoading(false); } }
  async function load() { await Promise.all([loadArticles(), loadRequests()]); }
  useEffect(() => { void load(); }, [admin]);
  async function submit(event: FormEvent) { event.preventDefault(); if (submitBusyRef.current) return; submitBusyRef.current = true; setSubmitting(true); setRequestsError(''); try { await api('/api/collaboration/help', { method: 'POST', body: JSON.stringify({ kind: 'request', category, title, body }) }); setShowForm(false); setTitle(''); setBody(''); await loadRequests(); } catch (caught) { setRequestsError(caught instanceof Error ? caught.message : 'Yardım talebi gönderilemedi'); } finally { submitBusyRef.current = false; setSubmitting(false); } }
  async function updateRequest(request: HelpRequest, status: 'in_progress' | 'resolved' | 'closed') { if (!admin) return; const answer = await prompt({ title: 'Destek talebine yanıt', message: 'Yanıt (boş bırakılabilir).', initialValue: request.answer ?? '', confirmLabel: 'Yanıtı kaydet', cancelLabel: 'Vazgeç' }); if (answer === null) return; try { await api(`/api/collaboration/help/${request.id}`, { method: 'PATCH', body: JSON.stringify({ status, answer: answer.trim() || null, version: request.version }) }); await loadRequests(); } catch (caught) { setRequestsError(caught instanceof Error ? caught.message : 'Yardım talebi güncellenemedi'); } }
  return <><div className="page-head"><div><span className="eyebrow">DESTEK & BİLGİ</span><h1>Yardım merkezi</h1><p>Çalışma akışının nasıl yürüdüğünü oku veya ekip içi destek talebi bırak.</p></div><button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Destek talebi</button></div>{showForm && <form className="panel form-panel" onSubmit={submit}><div className="form-grid"><label>Kategori<select value={category} onChange={(event) => setCategory(event.target.value)} disabled={submitting}><option value="general">Genel</option><option value="workflow">İş akışı</option><option value="account">Hesap</option><option value="privacy">Gizlilik</option></select></label><label>Başlık<input value={title} onChange={(event) => setTitle(event.target.value)} required disabled={submitting} /></label><label className="full">Açıklama<textarea value={body} onChange={(event) => setBody(event.target.value)} required disabled={submitting} /></label></div><div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)} disabled={submitting}>Vazgeç</button><button className="button button-primary" disabled={submitting} aria-busy={submitting}>{submitting ? 'Gönderiliyor…' : 'Talebi gönder'}</button></div></form>}<section className="panel"><div className="panel-head"><div><span className="eyebrow">BİLGİ BANKASI</span><h2>{articles.length} makale</h2></div><button className="link-button" onClick={() => { void loadArticles(); }}>Yenile</button></div><ResourceState loading={articlesLoading} error={articlesError}>{articles.length ? <div className="compact-list">{articles.map((article) => <details className="compact-row" key={article.id}><summary><b>{article.title}</b><small>{article.category} · {article.updatedAt}</small></summary><p>{article.body}</p></details>)}</div> : <Empty title="Yayınlanmış yardım makalesi yok" text="Yönetici bilgi bankasına makale eklediğinde burada görünür." action="Yenile" onClick={() => { void loadArticles(); }} />}</ResourceState></section><section className="panel"><div className="panel-head"><div><span className="eyebrow">{admin ? 'EKİP TALEPLERİ' : 'TALEPLERİM'}</span><h2>{requests.length} destek kaydı</h2></div><button className="link-button" onClick={() => { void loadRequests(); }}>Yenile</button></div>{requestsLoading ? <div className="empty compact" role="status"><b>Destek talepleri yükleniyor…</b><span>Mevcut taleplerin ve durumlarının kaydı alınıyor.</span></div> : requestsError ? <div className="form-error" role="alert"><span>{requestsError}</span><button type="button" className="button button-soft" onClick={() => { void loadRequests(); }}>Yeniden dene</button></div> : requests.length ? <div className="compact-list">{requests.map((request) => <div className="compact-row" key={request.id}><div><b>{request.title}</b><small>{request.category} · {request.body}</small>{request.answer && <span className="form-success">Yanıt: {request.answer}</span>}</div><div className="row-actions"><Pill tone={request.status === 'resolved' || request.status === 'closed' ? 'green' : 'yellow'}>{request.status}</Pill>{admin && request.status !== 'closed' && <><button className="link-button" onClick={() => { void updateRequest(request, request.status === 'open' ? 'in_progress' : 'resolved'); }}>{request.status === 'open' ? 'Üstlen' : 'Çöz'}</button><button className="link-button danger-link" onClick={() => { void updateRequest(request, 'closed'); }}>Kapat</button></>}</div></div>)}</div> : <div className="empty compact"><b>Destek talebi yok.</b><span>Bir konuda takılırsan destek talebi oluştur.</span></div>}</section></>;
}

function AnnouncementsModule({ data }: { data: Data }) {
  const [items, setItems] = useState<Announcement[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [actionError, setActionError] = useState(''); const [showForm, setShowForm] = useState(false); const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [creating, setCreating] = useState(false); const [acknowledgingIds, setAcknowledgingIds] = useState<Set<string>>(() => new Set()); const createBusyRef = useRef(false); const acknowledgingIdsRef = useRef<Set<string>>(new Set()); const admin = isWorkspaceAdmin(data.user, data.workspaceId);
  async function load() { try { setLoading(true); const result = await api<{ announcements: Announcement[] }>('/api/collaboration/announcements'); setItems(result.announcements); setError(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Duyurular yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, []);
  async function create(event: FormEvent) { event.preventDefault(); if (createBusyRef.current) return; createBusyRef.current = true; setCreating(true); setError(''); try { await api('/api/collaboration/announcements', { method: 'POST', body: JSON.stringify({ title, body, status: 'published', expiresAt: null }) }); setShowForm(false); setTitle(''); setBody(''); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Duyuru yayınlanamadı'); } finally { createBusyRef.current = false; setCreating(false); } }
  async function acknowledge(item: Announcement) { if (item.isRead || acknowledgingIdsRef.current.has(item.id)) return; acknowledgingIdsRef.current.add(item.id); setAcknowledgingIds(new Set(acknowledgingIdsRef.current)); setActionError(''); try { await api(`/api/collaboration/announcements/${item.id}/read`, { method: 'POST' }); await load(); } catch (caught) { setActionError(caught instanceof Error ? caught.message : 'Duyuru okundu olarak işaretlenemedi'); } finally { acknowledgingIdsRef.current.delete(item.id); setAcknowledgingIds(new Set(acknowledgingIdsRef.current)); } }
  return <><div className="page-head"><div><span className="eyebrow">ORTAK BİLGİLENDİRME</span><h1>Duyurular</h1><p>Çalışma alanının ortak ve süreli bilgilendirmelerini buradan takip et. Önemli duyurularda “okudum ve anladım” kaydı bırak.</p></div>{admin && <button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Duyuru yayınla</button>}</div>{showForm && <form className="panel form-panel" onSubmit={create}><div className="form-grid"><label className="full">Başlık<input value={title} onChange={(event) => setTitle(event.target.value)} required disabled={creating} /></label><label className="full">Metin<textarea value={body} onChange={(event) => setBody(event.target.value)} required disabled={creating} /></label></div><div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)} disabled={creating}>Vazgeç</button><button className="button button-primary" disabled={creating} aria-busy={creating}>{creating ? 'Yayınlanıyor…' : 'Yayınla'}</button></div></form>}<section className="panel"><ResourceState loading={loading} error={error}>{actionError && <div className="form-error" role="alert"><span>{actionError}</span><span>İşlem düğmesini kullanarak tekrar deneyebilirsin.</span></div>}{items.length ? <div className="compact-list">{items.map((item) => { const acknowledging = acknowledgingIds.has(item.id); return <article className="compact-row" key={item.id}><div><b>{item.title}</b><small>{item.publishedAt || item.updatedAt}{admin && item.readerCount !== null && item.readerCount !== undefined ? ` · ${item.readerCount} kişi okudu` : ''}</small><p>{item.body}</p><div className="row-actions">{item.status === 'published' && <button className="button button-soft" disabled={item.isRead || acknowledging} aria-busy={acknowledging} onClick={() => { void acknowledge(item); }}>{item.isRead ? 'Okundu ve anlaşıldı' : acknowledging ? 'Kaydediliyor…' : 'Okudum ve anladım'}</button>}{item.isRead && <Pill tone="green">Okundu</Pill>}{admin && Boolean(item.readers?.length) && <details><summary>Okuyanları gör</summary><div className="subtle">{item.readers?.map((reader) => <span className="reader-chip" key={`${item.id}-${reader.displayName}-${reader.readAt}`}>{reader.displayName} · {zonedDateLabel(reader.readAt)}</span>)}</div></details>}</div></div><Pill tone={item.status === 'published' ? 'green' : 'yellow'}>{item.status}</Pill></article>; })}</div> : <Empty title="Duyuru yok" text="Yayınlandığında ortak bilgilendirmeler burada görünür." action="Yenile" onClick={() => { void load(); }} />}</ResourceState></section></>;
}

function LibraryModule({ data }: { data: Data }) {
  const admin = isWorkspaceAdmin(data.user, data.workspaceId);
  const [articles, setArticles] = useState<LibraryRecord[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [showForm, setShowForm] = useState(false); const [category, setCategory] = useState('general'); const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [creating, setCreating] = useState(false); const createBusyRef = useRef(false);
  async function load() { try { setLoading(true); const result = await api<{ articles: LibraryRecord[] }>('/api/collaboration/library'); setArticles(result.articles); setError(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Kütüphane yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, []);
  async function create(event: FormEvent) { event.preventDefault(); if (createBusyRef.current) return; createBusyRef.current = true; setCreating(true); setError(''); try { await api('/api/collaboration/library', { method: 'POST', body: JSON.stringify({ category, title, body, status: 'published' }) }); setShowForm(false); setCategory('general'); setTitle(''); setBody(''); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Kütüphane kaydı oluşturulamadı'); } finally { createBusyRef.current = false; setCreating(false); } }
  return <><div className="page-head"><div><span className="eyebrow">KURUMSAL STANDARTLAR</span><h1>Kurum kütüphanesi</h1><p>Editör Bakış yönergeleri, kontrol listeleri ve kurum içi çalışma kaynakları.</p></div>{admin && <button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Kaynak ekle</button>}</div>{showForm && <form className="panel form-panel" onSubmit={create}><div className="form-grid"><label>Kategori<select value={category} onChange={(event) => setCategory(event.target.value)} disabled={creating}><option value="general">Genel kaynak</option><option value="workflow">İş akışı standardı</option><option value="account">Hesap rehberi</option><option value="privacy">Gizlilik ve prosedür</option></select></label><label>Başlık<input value={title} onChange={(event) => setTitle(event.target.value)} required disabled={creating} /></label><label className="full">İçerik<textarea value={body} onChange={(event) => setBody(event.target.value)} required disabled={creating} /></label></div><div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)} disabled={creating}>Vazgeç</button><button className="button button-primary" disabled={creating} aria-busy={creating}>{creating ? 'Yayınlanıyor…' : 'Yayınla'}</button></div></form>}<section className="panel"><div className="panel-head"><div><span className="eyebrow">ORTAK KAYNAKLAR</span><h2>{articles.length} kaynak</h2></div><button className="link-button" onClick={() => { void load(); }}>Yenile</button></div><ResourceState loading={loading} error={error}>{articles.length ? <div className="compact-list">{articles.map((article) => <details className="compact-row" key={article.id}><summary><b>{article.title}</b><small>{article.category} · {article.publishedAt || article.updatedAt}</small></summary><p>{article.body}</p></details>)}</div> : <Empty title="Kütüphane boş" text="Yönetici yönerge veya kontrol listesi yayınladığında burada görünür." action={admin ? 'Kaynak ekle' : 'Yenile'} onClick={() => { if (admin) setShowForm(true); else void load(); }} />}</ResourceState></section><section className="panel"><div className="panel-head"><div><span className="eyebrow">HİZMET KATALOĞU</span><h2>{data.services.length} hizmet kalemi</h2></div></div><div className="compact-list">{data.services.map((service) => <div className="compact-row" key={service.id}><div><b>{service.name}</b><small>{service.domain} · {service.code} · {service.kind}</small></div><Pill tone="plum">Katalog</Pill></div>)}</div></section></>;
}

function NotificationsModule({ navigate }: { navigate: (next: View, id?: string) => void }) {
  return <><div className="page-head"><div><span className="eyebrow">GÜNCELLEMELER</span><h1>Bildirimler</h1><p>Davet, atama ve durum değişikliklerini kendi hesabına ait bildirim akışından yönet.</p></div></div><section className="panel notifications-page"><NotificationCenter open onClose={() => navigate('home')} /></section></>;
}

function TasksModule({ navigate }: { navigate: (next: View, id?: string) => void }) {
  const [tasks, setTasks] = useState<TaskRecord[]>([]); const [status, setStatus] = useState(''); const [queryText, setQueryText] = useState(''); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  async function load() { setLoading(true); try { const params = new URLSearchParams(); if (status) params.set('status', status); if (queryText.trim()) params.set('q', queryText.trim()); const result = await api<{ tasks: TaskRecord[] }>(`/api/tasks?${params.toString()}`); setTasks(result.tasks); setError(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Görevler yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, [status]);
  return <><div className="page-head"><div><span className="eyebrow">OPERASYON</span><h1>Görevler</h1><p>İşlerin içindeki operasyon adımlarını, durumlarını ve teslim baskısını izle.</p></div></div><section className="panel"><div className="toolbar"><input value={queryText} onChange={(event) => setQueryText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void load(); }} placeholder="Görev, eser veya hizmet ara" aria-label="Görev ara" /><select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Görev durumu"><option value="">Tüm durumlar</option>{Object.entries(statusLabel).filter(([key]) => ['backlog', 'planned', 'in_progress', 'ready_for_review', 'completed', 'blocked', 'waiting_for_input', 'cancelled'].includes(key)).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select><button className="button button-soft" onClick={() => { void load(); }}>Yenile</button></div><ResourceState loading={loading} error={error}>{tasks.length ? <div className="compact-list">{tasks.map((task) => <div className="compact-row" key={task.id}><div className="progress-row"><div><b>{task.title}</b><small>{task.workTitle} · {task.serviceName} · {task.operationCode}</small>{task.blocker && <span className="notification-error">Blokaj: {task.blocker}</span>}</div><div className="progress"><span><i style={{ width: `${task.progress}%` }} /></span><small>%{task.progress}</small></div></div><div className="row-actions"><Pill tone={task.status === 'completed' ? 'green' : task.status === 'blocked' ? 'red' : 'yellow'}>{statusLabel[task.status] ?? task.status}</Pill><button className="link-button" onClick={() => navigate('works', task.workId)}>İşi aç</button></div></div>)}</div> : <Empty title="Görev bulunamadı" text="Filtreyi değiştir veya eserler alanından yeni bir iş akışı oluştur." action="İşlere git" onClick={() => navigate('works')} />}</ResourceState></section></>;
}

function ReportsModule({ data }: { data: Data }) {
  const admin = isWorkspaceAdmin(data.user, data.workspaceId); const [reports, setReports] = useState<ReportRecord[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [showForm, setShowForm] = useState(false); const [periodStart, setPeriodStart] = useState(''); const [periodEnd, setPeriodEnd] = useState(''); const [summary, setSummary] = useState('');
  async function load() { setLoading(true); try { const result = await api<{ reports: ReportRecord[] }>(admin ? '/api/reports' : '/api/reports/me'); setReports(result.reports); setError(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Raporlar yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, [admin]);
  async function create(event: FormEvent) { event.preventDefault(); try { await api('/api/reports/me', { method: 'POST', body: JSON.stringify({ periodStart, periodEnd, summary }) }); setShowForm(false); setSummary(''); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Rapor oluşturulamadı'); } }
  return <><div className="page-head"><div><span className="eyebrow">PERFORMANS & ÖZET</span><h1>Raporlar</h1><p>{admin ? 'Ekip raporlarını ve dönemsel görünürlüğü yönetici rolüyle incele.' : 'Kendi dönem raporunu oluştur ve geçmiş özetlerini takip et.'}</p></div>{!admin && <button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Rapor oluştur</button>}</div>{showForm && <form className="panel form-panel" onSubmit={create}><div className="form-grid"><label>Dönem başlangıcı<input type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} required /></label><label>Dönem bitişi<input type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} required /></label><label className="full">Özet<textarea value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={4000} placeholder="Bu dönemin kısa operasyon özeti" /></label></div><div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Vazgeç</button><button className="button button-primary">Kaydet</button></div></form>}<section className="panel"><ResourceState loading={loading} error={error}>{reports.length ? <div className="compact-list">{reports.map((report) => <div className="compact-row" key={report.id}><div><b>{report.periodStart} – {report.periodEnd}</b><small>{report.editorName} · {report.summary || 'Özet eklenmedi'}</small></div><Pill tone="green">{Object.entries(report.metrics ?? {}).map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`).slice(0, 2).join(' · ') || 'Ölçüm kaydı'}</Pill></div>)}</div> : <Empty title="Rapor kaydı yok" text={admin ? 'Ekip raporları editörler kendi dönemlerini kapattığında görünür.' : 'İlk dönem raporunu oluşturarak operasyon özetini kaydet.'} action={admin ? 'Yenile' : 'Rapor oluştur'} onClick={() => { if (admin) void load(); else setShowForm(true); }} />}</ResourceState></section></>;
}

function ApprovalsModule({ data }: { data: Data }) {
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const admin = isWorkspaceAdmin(data.user, data.workspaceId);
  const { prompt } = useActionDialog();
  async function load() { if (!admin) { setLoading(false); return; } setLoading(true); try { const result = await api<{ approvals: ApprovalRecord[] }>('/api/approvals?status=pending'); setApprovals(result.approvals); setError(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Onay kuyruğu yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, [admin]);
  async function decide(item: ApprovalRecord, status: 'approved' | 'rejected') { const decisionNote = status === 'rejected' ? await prompt({ title: 'Teslimi reddet', message: 'Ret gerekçesi zorunludur.', confirmLabel: 'Reddet', cancelLabel: 'Vazgeç', required: true, requiredMessage: 'Ret gerekçesi boş bırakılamaz.', destructive: true }) : null; if (status === 'rejected' && !decisionNote?.trim()) return; try { await api(`/api/approvals/${item.id}`, { method: 'PATCH', body: JSON.stringify({ status, decisionNote, version: item.version }) }); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Onay kararı kaydedilemedi'); } }
  if (!admin) return <div className="panel"><Empty title="Yönetici alanı" text="Teslim onayları yalnızca CEO rolünün yönetim görünümünde açılır." action="Çalışma masasına dön" onClick={() => window.history.back()} /></div>;
  return <><div className="page-head"><div><span className="eyebrow">TESLİM AKIŞI</span><h1>Teslim & onay</h1><p>İş teslimlerini idempotent ve sürüm kontrollü biçimde sonuçlandır.</p></div></div><section className="panel"><ResourceState loading={loading} error={error}>{approvals.length ? <div className="compact-list">{approvals.map((item) => <div className="compact-row" key={item.id}><div><b>{item.workTitle || 'İş başlığı bekleniyor'}</b><small>{item.requestedByName || 'Editör'} · {item.requestNote || 'Not yok'} · {item.requestedAt}</small></div><div className="row-actions"><button className="button button-soft" onClick={() => { void decide(item, 'rejected'); }}>Reddet</button><button className="button button-primary" onClick={() => { void decide(item, 'approved'); }}>Onayla</button></div></div>)}</div> : <Empty title="Bekleyen onay yok" text="Yeni teslim onayı istendiğinde bu kuyrukta görünür." action="Yenile" onClick={() => { void load(); }} />}</ResourceState></section></>;
}

function EarningsModule({ data }: { data: Data }) {
  const admin = isWorkspaceAdmin(data.user, data.workspaceId); const [items, setItems] = useState<EarningRecord[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [showForm, setShowForm] = useState(false); const [ownerId, setOwnerId] = useState(data.user.id); const [periodStart, setPeriodStart] = useState(''); const [periodEnd, setPeriodEnd] = useState(''); const [grossAmount, setGrossAmount] = useState(''); const [taxAmount, setTaxAmount] = useState('0'); const [note, setNote] = useState('');
  async function load() { try { setLoading(true); const result = await api<{ earnings: EarningRecord[] }>(admin ? '/api/earnings?scope=workspace' : '/api/earnings'); setItems(result.earnings); setError(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Kazançlar yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, []);
  async function create(event: FormEvent) { event.preventDefault(); try { await api('/api/earnings', { method: 'POST', body: JSON.stringify({ ownerId, periodStart, periodEnd, grossAmount, taxAmount, currency: 'TRY', status: 'pending', note: note || null }) }); setShowForm(false); setGrossAmount(''); setTaxAmount('0'); setNote(''); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Hak ediş kaydı oluşturulamadı'); } }
  async function changeStatus(item: EarningRecord, status: string) { try { await api(`/api/earnings/${item.id}`, { method: 'PATCH', body: JSON.stringify({ version: item.version, status, note: item.note ?? null }) }); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Ödeme durumu güncellenemedi'); } }
  const total = items.reduce((sum, item) => sum + Number(item.netAmount), 0);
  return <><div className="page-head"><div><span className="eyebrow">ÖZEL FİNANS</span><h1>{admin ? 'Hak ediş yönetimi' : 'Kazançlarım'}</h1><p>{admin ? 'Editör bazında hak ediş ve ödeme durumlarını yönet.' : 'Yalnızca sana ait kazanç kayıtları görünür.'}</p></div>{admin && <button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ Hak ediş ekle</button>}</div>{showForm && <form className="panel form-panel" onSubmit={create}><div className="form-grid"><label>Editör<select value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>{data.team.map((member) => <option value={member.id} key={member.id}>{member.displayName}</option>)}</select></label><label>Para birimi<input value="TRY" readOnly /></label><label>Dönem başlangıcı<input type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} required /></label><label>Dönem bitişi<input type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} required /></label><label>Brüt tutar<input inputMode="decimal" value={grossAmount} onChange={(event) => setGrossAmount(event.target.value)} required /></label><label>Vergi kesintisi<input inputMode="decimal" value={taxAmount} onChange={(event) => setTaxAmount(event.target.value)} required /></label><label className="full">Açıklama<textarea value={note} onChange={(event) => setNote(event.target.value)} /></label></div><div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Vazgeç</button><button className="button button-primary">Kaydı oluştur</button></div></form>}<div className="stat-grid"><StatCard value={`${total.toFixed(2)} TRY`} label="toplam net" accent="sage" /><StatCard value={items.filter((item) => item.status === 'paid').length} label="ödenen dönem" accent="yellow" /><StatCard value={items.filter((item) => item.status === 'pending').length} label="bekleyen" accent="plum" /><StatCard value={admin ? items.length : data.user.displayName} label={admin ? 'görüntülenen kayıt' : 'hesap sahibi'} accent="sky" /></div><section className="panel"><ResourceState loading={loading} error={error}>{items.length ? <div className="compact-list">{items.map((item) => <div className="compact-row" key={item.id}><div><b>{item.ownerName || data.user.displayName} · {item.periodStart} – {item.periodEnd}</b><small>Net {item.netAmount} {item.currency} · Brüt {item.grossAmount} · Vergi {item.taxAmount}{item.note ? ` · ${item.note}` : ''}</small></div><div className="row-actions"><Pill tone={item.status === 'paid' ? 'green' : item.status === 'cancelled' ? 'red' : 'yellow'}>{item.status}</Pill>{admin && item.status !== 'paid' && item.status !== 'cancelled' && <button className="link-button" onClick={() => { void changeStatus(item, item.status === 'pending' ? 'approved' : 'paid'); }}>{item.status === 'pending' ? 'Onayla' : 'Ödendi işaretle'}</button>}</div></div>)}</div> : <Empty title="Kazanç kaydı yok" text={admin ? 'İlk hak ediş kaydını ekleyerek ödeme akışını başlat.' : 'Kurum yöneticisi ödeme dönemini oluşturduğunda burada görünür.'} action={admin ? 'Hak ediş ekle' : 'Yenile'} onClick={() => { if (admin) setShowForm(true); else void load(); }} />}</ResourceState></section></>;
}

function LeaveModule({ data }: { data: Data }) {
  const admin = isWorkspaceAdmin(data.user, data.workspaceId); const [items, setItems] = useState<LeaveRecord[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [showForm, setShowForm] = useState(false); const [startsOn, setStartsOn] = useState(''); const [endsOn, setEndsOn] = useState(''); const [reason, setReason] = useState('');
  const { prompt } = useActionDialog();
  async function load() { try { setLoading(true); const result = await api<{ leaveRequests: LeaveRecord[] }>(admin ? '/api/leave-requests?scope=workspace' : '/api/leave-requests'); setItems(result.leaveRequests); setError(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'İzin kayıtları yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, []);
  async function create(event: FormEvent) { event.preventDefault(); try { await api('/api/leave-requests', { method: 'POST', body: JSON.stringify({ startsOn, endsOn, reason }) }); setShowForm(false); setReason(''); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'İzin talebi oluşturulamadı'); } }
  async function cancel(item: LeaveRecord) { try { await api(`/api/leave-requests/${item.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'cancelled', version: item.version }) }); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'İzin talebi iptal edilemedi'); } }
  async function review(item: LeaveRecord, status: 'approved' | 'rejected') { const reviewerNote = await prompt({ title: status === 'approved' ? 'İzin talebini onayla' : 'İzin talebini reddet', message: status === 'approved' ? 'Onay notu (opsiyonel).' : 'Ret gerekçesi (opsiyonel).', confirmLabel: status === 'approved' ? 'Onayla' : 'Reddet', cancelLabel: 'Vazgeç', destructive: status === 'rejected' }); if (reviewerNote === null) return; try { await api(`/api/leave-requests/${item.id}`, { method: 'PATCH', body: JSON.stringify({ status, reviewerNote: reviewerNote.trim() || null, version: item.version }) }); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'İzin kararı kaydedilemedi'); } }
  return <><div className="page-head"><div><span className="eyebrow">ZAMAN & UYGUNLUK</span><h1>{admin ? 'İzin yönetimi' : 'İzin & uygunluk'}</h1><p>{admin ? 'Ekip izin taleplerini ve kapasite etkisini yönet.' : 'İzin talebini gönder; uygunluk aralıklarını Profilim alanında yönet.'}</p></div><button className="button button-primary" onClick={() => setShowForm(!showForm)}>＋ İzin talep et</button></div>{showForm && <form className="panel form-panel" onSubmit={create}><div className="form-grid"><label>Başlangıç<input type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} required /></label><label>Bitiş<input type="date" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} required /></label><label className="full">Gerekçe<textarea value={reason} onChange={(event) => setReason(event.target.value)} required minLength={2} /></label></div><div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Vazgeç</button><button className="button button-primary">Talebi gönder</button></div></form>}<section className="panel"><ResourceState loading={loading} error={error}>{items.length ? <div className="compact-list">{items.map((item) => <div className="compact-row" key={item.id}><div><b>{item.startsOn} – {item.endsOn}</b><small>{item.reason} · {item.ownerName || data.user.displayName}{item.reviewerNote ? ` · ${item.reviewerNote}` : ''}</small></div><div className="row-actions"><Pill tone={item.status === 'approved' ? 'green' : item.status === 'rejected' ? 'red' : 'yellow'}>{item.status}</Pill>{admin && item.status === 'pending' && <><button className="link-button" onClick={() => { void review(item, 'approved'); }}>Onayla</button><button className="link-button danger-link" onClick={() => { void review(item, 'rejected'); }}>Reddet</button></>}{!admin && item.status === 'pending' && item.ownerId === data.user.id && <button className="link-button danger-link" onClick={() => { void cancel(item); }}>İptal et</button>}</div></div>)}</div> : <Empty title="İzin kaydı yok" text={admin ? 'Ekipten yeni izin talebi geldiğinde burada görünür.' : 'Çalışamayacağın tarih aralığını ilk talep olarak gönder.'} action={admin ? 'Yenile' : 'İzin talep et'} onClick={() => { if (admin) void load(); else setShowForm(true); }} />}</ResourceState></section></>;
}

function DocumentsModule() {
  const [items, setItems] = useState<DocumentRecord[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [kind, setKind] = useState('personal');
  async function load() { try { setLoading(true); const result = await api<{ documents: DocumentRecord[] }>('/api/documents'); setItems(result.documents); setError(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Belgeler yüklenemedi'); } finally { setLoading(false); } }
  useEffect(() => { void load(); }, []);
  async function upload(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const input = event.currentTarget.elements.namedItem('file'); if (!(input instanceof HTMLInputElement) || !input.files?.[0]) return; const form = new FormData(); form.set('file', input.files[0]); form.set('documentKind', kind); form.set('idempotencyKey', crypto.randomUUID()); try { const response = await fetch('/api/documents', { method: 'POST', credentials: 'same-origin', headers: { accept: 'application/json' }, body: form }); const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Belge yüklenemedi'); event.currentTarget.reset(); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Belge yüklenemedi'); } }
  return <><div className="page-head"><div><span className="eyebrow">ÖZEL DOSYALAR</span><h1>Belgelerim</h1><p>Kişisel ve finans belgeleri yalnızca sana ait görünümde tutulur; yüklemeler tarama karantinasından geçer.</p></div></div><form className="panel form-panel" onSubmit={upload}><div className="form-grid"><label>Belge türü<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="personal">Kişisel</option><option value="finance">Finans</option><option value="general">Genel</option></select></label><label>Dosya<input name="file" type="file" accept="image/png,image/jpeg,application/pdf" required /></label></div><div className="form-actions"><button className="button button-primary">Karantinaya yükle</button></div></form><section className="panel"><ResourceState loading={loading} error={error}>{items.length ? <div className="compact-list">{items.map((item) => <div className="compact-row" key={item.id}><div><b>{item.originalName}</b><small>{item.documentKind} · {Math.round(item.byteSize / 1024)} KB · {item.createdAt}</small></div><Pill tone={item.scanStatus === 'clean' ? 'green' : 'yellow'}>{item.scanStatus === 'clean' ? 'Temiz' : 'Tarama bekliyor'}</Pill>{item.download.available ? <a className="button button-soft" href={item.download.href} download={item.originalName}>İndir</a> : <span className="subtle">Tarama tamamlanınca indirme açılır.</span>}</div>)}</div> : <Empty title="Belge kaydı yok" text="İlk kişisel belgeni güvenli tarama akışına bırak." action="Yenile" onClick={() => { void load(); }} />}</ResourceState></section></>;
}

function OperationalModule({ title, eyebrow, description, data, navigate, actions }: { title: string; eyebrow: string; description: string; data: Data; navigate: (next: View, id?: string) => void; actions: Array<{ label: string; view: View }> }) {
  return <><div className="page-head"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div></div><div className="stat-grid"><StatCard value={data.works.length} label="kayıtlı eser" accent="plum" /><StatCard value={data.workshops.length} label="atölye" accent="yellow" /><StatCard value={data.calendar.length} label="etkinlik" accent="sage" /><StatCard value={data.team.length} label="aktif ekip" accent="sky" /></div><section className="panel"><div className="panel-head"><div><span className="eyebrow">ÇALIŞMA BAĞLANTILARI</span><h2>İlgili alanlara geç</h2><p>Bu merkez, kayıtları ait oldukları operasyon ekranlarında açar.</p></div></div><div className="compact-list">{actions.map((action) => <div className="compact-row" key={action.view}><div><b>{action.label}</b><small>Mevcut çalışma alanındaki gerçek kayıtları aç.</small></div><button className="button button-soft" onClick={() => navigate(action.view)}>Aç</button></div>)}</div></section></>;
}

const MOBILE_SHELL_MEDIA_QUERY = '(max-width: 820px)';

function EnhancedShell({ view, navigate, data, onLogout, notificationsOpen, setNotificationsOpen, children }: { view: View; navigate: (next: View, id?: string) => void; data: Data; onLogout: () => void; notificationsOpen: boolean; setNotificationsOpen: (open: boolean) => void; children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileViewport, setMobileViewport] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(MOBILE_SHELL_MEDIA_QUERY);
    const update = () => setMobileViewport(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    setSidebarOpen(false);
  }, [view]);
  useEffect(() => {
    if (!sidebarOpen) return;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sidebarOpen]);
  useEffect(() => {
    if (!mobileViewport) return;
    if (!sidebarOpen) {
      document.querySelector<HTMLButtonElement>('.mobile-menu-button')?.focus();
      return;
    }
    const sidebar = document.getElementById('workspace-sidebar');
    if (!sidebar) return;
    const focusableSelector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])';
    const focusables = () => Array.from(sidebar.querySelectorAll<HTMLElement>(focusableSelector)).filter((element) => element.offsetParent !== null);
    focusables()[0]?.focus();
    function trapFocus(event: KeyboardEvent) {
      if (event.key !== 'Tab') return;
      const current = focusables();
      if (!current.length) return;
      const first = current[0]!;
      const last = current[current.length - 1]!;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    window.addEventListener('keydown', trapFocus);
    return () => window.removeEventListener('keydown', trapFocus);
  }, [mobileViewport, sidebarOpen]);
  const admin = isWorkspaceAdmin(data.user, data.workspaceId);
  const groups: { label: string; items: [View, IconName, string][] }[] = [
    { label: 'Çalışma alanı', items: [['home', 'dashboard', 'Çalışma masası'], ['my-work', 'works', 'Bana ait işler'], ['works', 'works', 'Tüm işler'], ['authors', 'profile', 'Yazarlar'], ['tasks', 'check', 'Görevler']] },
    { label: 'Zaman & teslim', items: [['calendar', 'calendar', 'Takvimim'], ['shared-calendar', 'calendar', 'Ortak takvim'], ['reports', 'works', 'Raporlar'], ['deliveries', 'arrow-up-right', 'Teslim & onay']] },
    { label: 'Eğitim & iletişim', items: [['workshops', 'workshop', 'Atölyeler'], ['messages', 'bell', 'Mesajlar'], ['announcements', 'alert', 'Duyurular'], ['help', 'search', 'Yardım merkezi']] },
    { label: 'Kurum', items: [['library', 'works', 'Kurum kütüphanesi'], ['catalog', 'works', 'Hizmet kataloğu'], ['team', 'team', 'Editörler & yetki'], ...(admin ? [['audit', 'alert', 'Denetim merkezi'] as [View, IconName, string]] : [])] },
    { label: 'Benim alanım', items: [['earnings', 'works', 'Kazançlarım'], ['leave', 'calendar', 'İzin & uygunluk'], ['documents', 'works', 'Belgelerim'], ['notifications', 'bell', 'Bildirimler'], ['profile', 'profile', 'Profilim'], ['settings', 'settings', 'Ayarlar']] },
  ];
  const avatarSrc = `/api/profile?asset=avatar&v=${data.profile?.version ?? 0}`;
  return <div className="app-shell">{sidebarOpen && <button className="sidebar-backdrop" aria-label="Menüyü kapat" onClick={() => setSidebarOpen(false)} />}<aside id="workspace-sidebar" className={`sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-hidden={mobileViewport && !sidebarOpen ? true : undefined} inert={mobileViewport && !sidebarOpen ? true : undefined}><Logo /><div className="sidebar-groups">{groups.map((group) => <div className="sidebar-group" key={group.label}><div className="sidebar-caption">{group.label}</div><nav aria-label={group.label}>{group.items.map(([key, icon, label]) => <button key={key} className={view === key ? 'active' : ''} aria-current={view === key ? 'page' : undefined} onClick={() => { navigate(key); setSidebarOpen(false); }}><Icon name={icon} size={17} />{label}{key === 'works' && <small>canlı</small>}</button>)}</nav></div>)}</div><div className="sidebar-bottom"><div className="security-note"><Icon name="lock" size={17} /><p><b>Sınırları belli</b><br />Her editör yalnızca kendi iş, takvim ve atölyesini değiştirir.</p></div><button className="user-chip" onClick={() => { navigate('profile'); setSidebarOpen(false); }}><AvatarDisplay displayName={data.user.displayName} src={avatarSrc} size="small" /><span><b>{data.user.displayName}</b><small>{data.user.email}</small></span><Icon name="chevron-right" size={16} /></button><button className="logout" onClick={onLogout}>Oturumu kapat</button></div></aside><main className="main-area"><header className="topbar"><button className="mobile-menu-button" aria-label="Menüyü aç" aria-controls="workspace-sidebar" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(true)}><Icon name="dashboard" size={17} /><span>Menü</span></button><div><span className="crumb">Editör Bakış <b>/</b> ortak çalışma alanı</span><span className="top-date">{zonedDateLabel(new Date(), data.profile?.timezone, false)}</span></div><div className="top-actions"><button className={`icon-button ${notificationsOpen ? 'active' : ''}`} aria-label="Bildirimleri aç" aria-expanded={notificationsOpen} aria-controls="notification-center-popover" onClick={() => setNotificationsOpen(!notificationsOpen)}><Icon name="bell" size={17} /><span className="notification-dot" /></button><button className="button button-soft" onClick={() => navigate('profile')}>Profilim</button></div><div id="notification-center-popover"><NotificationCenter open={notificationsOpen} onClose={() => setNotificationsOpen(false)} /></div></header><div className="content">{children}</div></main></div>;
}

function EnhancedHome({ data, navigate }: { data: Data; navigate: (next: View, id?: string) => void }) {
  const ownWorks = data.works.filter((work) => canManageWork(work, data.user.id));
  const ownEvents = data.calendar.filter((event) => event.ownerId === data.user.id);
  const ownWorkshops = data.workshops.filter((workshop) => workshop.ownerId === data.user.id);
  return <><div className="page-head"><div><span className="eyebrow">ORTAK ÇALIŞMA ALANI</span><h1>Çalışma masası</h1><p>İşlerini, eğitimlerini ve gününün ritmini tek bakışta yönet.</p></div><div className="top-actions"><button className="button button-soft" onClick={() => navigate('works')}>İşlere git</button><button className="button button-primary" onClick={() => navigate('calendar')}>Takvimi aç</button></div></div><div className="stat-grid"><StatCard value={ownWorks.length} label="Bana ait iş" accent="plum" /><StatCard value={ownWorkshops.length} label="Yürüttüğüm atölye" accent="yellow" /><StatCard value={ownEvents.length} label="Yaklaşan etkinlik" accent="sage" /><StatCard value={data.team.length} label="Aktif ekip" accent="sky" /></div><div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><span className="eyebrow">KENDİ AKIŞIN</span><h2>Yaklaşan takvim</h2><p>Yalnızca sana ait etkinlikler düzenlenebilir.</p></div><button className="link-button" onClick={() => navigate('calendar')}>Takvime git</button></div>{ownEvents.slice(0, 5).map((event) => <div className="compact-row" key={event.id}><div><b>{event.title}</b><small>{zonedDateLabel(event.startsAt, event.timezone)} · {statusLabel[event.status] ?? event.status}</small></div><Pill tone="plum">Benim</Pill></div>)}{!ownEvents.length && <Empty title="Takvimin boş" text="İlk kişisel etkinliğini ekleyerek çalışma ritmini kur." action="Etkinlik ekle" onClick={() => navigate('calendar')} />}</section><section className="panel"><div className="panel-head"><div><span className="eyebrow">EKİP ÖZETİ</span><h2>Kim ne yapıyor?</h2><p>Diğer editörlerin ayrıntıları korunur; yalnızca güvenli özet görünür.</p></div><button className="link-button" onClick={() => navigate('team')}>Ekibe git</button></div>{data.team.length ? <div className="team-mini">{data.team.slice(0, 6).map((member) => <div className="team-mini-row" key={member.id}><AvatarDisplay displayName={member.displayName} size="small" /><div><b>{member.displayName}</b><small>{member.headline || (member.role === 'admin' ? 'Yönetici' : 'Editör')}</small></div><span className="mini-count">{member.workCount} iş</span></div>)}</div> : <Empty title="Ekip özeti boş" text="Çalışma alanına başka bir editör eklendiğinde güvenli özet burada görünür." action="Ekip & yetkiyi aç" onClick={() => navigate('team')} />}</section></div><div className="dashboard-grid lower"><section className="panel"><div className="panel-head"><div><span className="eyebrow">EDİTORYAL AKIŞ</span><h2>Son işler</h2></div><button className="link-button" onClick={() => navigate('works')}>Tümünü gör</button></div><div className="compact-list">{ownWorks.slice(0, 4).map((work) => <button className="compact-row compact-row-button" key={work.id} onClick={() => navigate('works', work.id)}><Icon name="works" size={18} /><div><b>{work.title}</b><small>{work.services?.length ?? 0} hizmet · {statusLabel[work.status] ?? work.status}</small></div></button>)}</div></section><section className="panel panel-accent"><span className="eyebrow">ATÖLYE RİTMİ</span><h2>Sahibine ait, ekibe açık.</h2><p>Her editör kendi programını yönetir. Diğer editörler programın güvenli özetini, oturum ritmini ve kapasitesini okuyabilir.</p><button className="button button-dark" onClick={() => navigate('workshops')}>Atölyeleri aç</button></section></div></>;
}

function ResourceState({ loading, error, onRetry, children }: { loading: boolean; error?: string; onRetry?: () => void; children: React.ReactNode }) {
  if (loading) return <div className="empty compact resource-state resource-state-loading" role="status" aria-busy="true"><span className="state-mark state-mark-loading" aria-hidden="true" /><b>Veri yükleniyor…</b><span>Yetki ve güncel kayıt doğrulanıyor.</span></div>;
  if (error) { const migration = error.toLocaleLowerCase('tr-TR').includes('migration') || error.toLocaleLowerCase('tr-TR').includes('veritabanı güncellemesi'); return <div className="resource-state-error form-error resource-state" role="alert"><span className="state-mark" aria-hidden="true">!</span><div><b>{migration ? 'Bu alanın kurulumu tamamlanmadı' : 'Bu alan şu an açılamadı'}</b><span>{error}</span><small>{migration ? 'Yönetici migration adımını tamamladığında yeniden dene.' : 'Geçici bir sorun olabilir; ekranı yeniden yükleyerek tekrar deneyebilirsin.'}</small><button type="button" className="button button-soft state-retry" onClick={onRetry ?? (() => window.location.reload())}>Yeniden dene</button></div></div>; }
  return <>{children}</>;
}

type WorkTab = 'general' | 'services' | 'operations' | 'quality' | 'reviews' | 'revisions' | 'deliveries' | 'audit';
const workTabs: [WorkTab, string][] = [['general', 'Genel'], ['services', 'Hizmet kapsamı'], ['operations', 'Operasyonlar'], ['quality', 'Kalite'], ['reviews', 'Review'], ['revisions', 'Revizyonlar'], ['deliveries', 'Teslimatlar'], ['audit', 'Denetim geçmişi']];
type WorkFilter = 'all' | 'mine' | 'active' | 'archived';

function EnhancedWorks({ data, refresh, navigate, openId, scope = 'all' }: { data: Data; refresh: () => Promise<void>; navigate: (next: View, id?: string) => void; openId?: string | null; scope?: 'all' | 'mine' }) {
  const [showForm, setShowForm] = useState(false); const [title, setTitle] = useState(''); const [author, setAuthor] = useState(''); const [services, setServices] = useState<string[]>([]); const [error, setError] = useState(''); const [queryText, setQueryText] = useState(''); const [filter, setFilter] = useState<WorkFilter>(scope === 'mine' ? 'mine' : 'all');
  const [selected, setSelected] = useState<Work | null>(null); const [detail, setDetail] = useState<WorkDetail | null>(null); const [tab, setTab] = useState<WorkTab>('general'); const [resource, setResource] = useState<unknown>(null); const [resourceLoading, setResourceLoading] = useState(false); const [resourceError, setResourceError] = useState(''); const [editTitle, setEditTitle] = useState(''); const [editAuthor, setEditAuthor] = useState(''); const [editStatus, setEditStatus] = useState('planned'); const [editServiceCodes, setEditServiceCodes] = useState<string[]>([]); const [archiveBusy, setArchiveBusy] = useState<'archive' | 'restore' | null>(null);
  const { prompt, confirm } = useActionDialog();
  useDialogAccessibility(Boolean(selected), () => { setSelected(null); navigate(scope === 'mine' ? 'my-work' : 'works'); });
  const editorial = data.services.filter((service) => service.domain === 'editorial');
  const visible = data.works.filter((work) => {
    const matchesFilter = filter === 'all'
      || (filter === 'mine' && canManageWork(work, data.user.id))
      || (filter === 'active' && !['completed', 'archived', 'cancelled'].includes(work.status))
      || (filter === 'archived' && work.status === 'archived');
    return matchesFilter && `${work.title} ${work.authorDisplayName ?? ''} ${work.services.map((service) => service.name).join(' ')}`.toLocaleLowerCase('tr-TR').includes(queryText.toLocaleLowerCase('tr-TR'));
  });
  async function loadWork(work: Work) { setSelected(work); setDetail(null); setTab('general'); setResource(null); setResourceError(''); setEditServiceCodes([]); navigate('works', work.id); try { const result = await api<WorkDetail>(`/api/works/${work.id}`); setDetail(result); setEditTitle(result.work.title); setEditAuthor(result.work.authorDisplayName ?? ''); setEditStatus(result.work.status); setEditServiceCodes(result.services.filter((service) => service.status !== 'cancelled').map((service) => service.code)); } catch (caught) { setResourceError(caught instanceof Error ? caught.message : 'İş ayrıntıları yüklenemedi'); } }
  useEffect(() => { if (openId && !selected) { const work = data.works.find((item) => item.id === openId); if (work) void loadWork(work); } }, [openId, data.works]);
  async function loadTab(next: WorkTab) { setTab(next); setResource(null); setResourceError(''); if (!selected || ['general', 'services', 'operations'].includes(next)) return; setResourceLoading(true); try { if (next === 'quality') setResource((await api<{ quality: QualityRecord[] }>(`/api/works/${selected.id}/quality`)).quality); else if (next === 'reviews') setResource((await api<{ reviews: ReviewRecord[] }>(`/api/works/${selected.id}/reviews`)).reviews); else if (next === 'deliveries') setResource((await api<{ deliveries: DeliveryRecord[]; mutation: { enabled: boolean; requiresCleanPrivateFile: boolean } }>(`/api/works/${selected.id}/deliveries`))); else if (next === 'revisions') { const reviews = (await api<{ reviews: ReviewRecord[] }>(`/api/works/${selected.id}/reviews`)).reviews; const revisionLists = await Promise.all(reviews.map((review) => api<{ revisions: unknown[] }>(`/api/works/${selected.id}/reviews/${review.id}/revisions`))); setResource(revisionLists.flatMap((result) => result.revisions)); } else if (next === 'audit') setResource((await api<{ audit: AuditRecord[] }>(`/api/works/${selected.id}/audit`)).audit); } catch (caught) { setResourceError(caught instanceof Error ? caught.message : 'Bu sekme yüklenemedi'); } finally { setResourceLoading(false); } }
  async function requestApproval(delivery: DeliveryRecord) { if (!selected) return; const requestNote = (await prompt({ title: 'Teslim onayı talebi', message: 'Teslim onayı notu (opsiyonel).', confirmLabel: 'Onaya gönder', cancelLabel: 'Vazgeç' })) ?? ''; try { await api('/api/approvals', { method: 'POST', body: JSON.stringify({ deliveryId: delivery.id, requestNote: requestNote.trim() || null, idempotencyKey: crypto.randomUUID() }) }); await loadTab('deliveries'); } catch (caught) { setResourceError(caught instanceof Error ? caught.message : 'Teslim onayı talep edilemedi'); } }
  async function createWork(event: FormEvent) { event.preventDefault(); setError(''); try { if (!services.length) throw new Error('En az bir hizmet seçmelisin.'); await api('/api/works', { method: 'POST', body: JSON.stringify({ title, authorDisplayName: author, serviceCodes: services }) }); setShowForm(false); setTitle(''); setAuthor(''); setServices([]); await refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'İş oluşturulamadı'); } }
  async function saveWork(event: FormEvent) { event.preventDefault(); if (!detail || !detail.work.canManage || detail.work.status === 'archived') return; try { await api(`/api/works/${detail.work.id}`, { method: 'PATCH', body: JSON.stringify({ version: detail.work.version, title: editTitle, authorDisplayName: editAuthor, serviceCodes: editServiceCodes, status: editStatus }) }); await refresh(); const updated = data.works.find((work) => work.id === detail.work.id); if (updated) await loadWork(updated); } catch (caught) { setResourceError(caught instanceof Error ? caught.message : 'İş güncellenemedi'); } }
  async function archiveWork() {
    if (!detail || !detail.work.canManage || detail.work.status === 'archived' || archiveBusy) return;
    if (!await confirm({ title: 'İşi arşivle', message: `“${detail.work.title}” arşive taşınsın mı? Kayıt silinmez; sürümü korunarak geri alınabilir.`, confirmLabel: 'İşi arşivle', cancelLabel: 'Vazgeç', destructive: true })) return;
    setArchiveBusy('archive'); setResourceError('');
    try {
      const result = await api<{ work: { status: string; version: number } }>(`/api/works/${detail.work.id}`, { method: 'DELETE', body: JSON.stringify({ version: detail.work.version }), headers: { 'x-request-id': crypto.randomUUID() } });
      setDetail((current) => current ? { ...current, work: { ...current.work, status: result.work.status, version: result.work.version } } : current);
      setSelected((current) => current ? { ...current, status: result.work.status, version: result.work.version } : current);
      await refresh();
    } catch (caught) { setResourceError(caught instanceof Error ? caught.message : 'İş arşivlenemedi'); } finally { setArchiveBusy(null); }
  }
  async function restoreWork() {
    if (!detail || detail.work.status !== 'archived' || archiveBusy || (!detail.work.canManage && !isWorkspaceAdmin(data.user, data.workspaceId))) return;
    setArchiveBusy('restore'); setResourceError('');
    try {
      const result = await api<{ work: { status: string; version: number } }>(`/api/works/${detail.work.id}/restore`, { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ version: detail.work.version }) });
      setDetail((current) => current ? { ...current, work: { ...current.work, status: result.work.status, version: result.work.version } } : current);
      setSelected((current) => current ? { ...current, status: result.work.status, version: result.work.version } : current);
      await refresh();
    } catch (caught) { setResourceError(caught instanceof Error ? caught.message : 'İş geri alınamadı'); } finally { setArchiveBusy(null); }
  }
  function renderTab() {
    if (!detail) return null;
    if (tab === 'general') { const editable = detail.work.canManage && detail.work.status !== 'archived'; return <div className="drawer-section"><div className="form-grid"><label>Eser adı<input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} disabled={!editable} /></label><label>Yazar / müşteri<input value={editAuthor} onChange={(event) => setEditAuthor(event.target.value)} disabled={!editable} /></label><label>Durum<select value={editStatus} onChange={(event) => setEditStatus(event.target.value)} disabled={!editable}>{workStatusOptions.filter((value) => value !== 'archived').map((value) => <option value={value} key={value}>{statusLabel[value] ?? value}</option>)}</select></label></div><div className="info-stack"><span><b>Sorumlu editör</b>{detail.work.primaryEditorName}</span><span><b>Sürüm</b>{detail.work.version}</span><span><b>Yetki</b>{editable ? 'Düzenleyebilirsin' : detail.work.status === 'archived' ? 'Arşivli kayıt · salt okunur' : 'Salt okunur güvenli özet'}</span></div></div>; }
    if (tab === 'services') { const canManage = Boolean(detail.work.canManage) && detail.work.status !== 'archived'; return <div className="drawer-section"><div className="section-title"><h3>Hizmet kapsamı</h3><Pill tone="plum">{editServiceCodes.length} kalem</Pill></div><ServiceSelector services={editorial} selected={canManage ? editServiceCodes : detail.services.map((service) => service.code)} onChange={canManage ? setEditServiceCodes : () => undefined} disabled={!canManage} /><p className="subtle">{canManage ? 'Bu işin sorumlu editörü hizmet kalemlerini değiştirebilir; kaydettiğinde operasyon akışı güncellenir.' : detail.work.status === 'archived' ? 'Arşivli kayıt salt okunurdur. Geri aldıktan sonra sahibi düzenleyebilir.' : 'Hizmet kapsamı yalnızca sorumlu editör tarafından değiştirilebilir.'}</p></div>; }
    if (tab === 'operations') return <div className="drawer-section"><div className="section-title"><h3>Operasyonlar</h3><Pill>{detail.operations?.length ?? 0}</Pill></div>{detail.operations?.length ? detail.operations.map((operation) => <div className="compact-row" key={operation.id}><div><b>{operation.code}</b><small>{statusLabel[operation.status] ?? operation.status} · %{operation.progress ?? 0}</small></div><div className="progress"><span><i style={{ width: `${operation.progress ?? 0}%` }} /></span></div></div>) : <div className="empty compact"><b>Operasyon zinciri yok.</b><span>Bu kayıt için backend şablonları henüz gelmedi.</span></div>}</div>;
    if (tab === 'quality') return <ResourceState loading={resourceLoading} error={resourceError}><div className="drawer-section"><div className="section-title"><h3>Kalite kapıları</h3><Pill tone="plum">{Array.isArray(resource) ? resource.length : 0} kontrol</Pill></div>{Array.isArray(resource) && resource.length ? resource.map((check) => <div className="compact-row" key={check.id}><div><b>{check.label}</b><small>{check.operationCode} · {check.decisionNote || 'Not yok'}</small></div><Pill tone={check.status === 'passed' ? 'green' : check.status === 'failed' ? 'red' : 'yellow'}>{check.status}</Pill></div>) : <div className="empty compact"><b>Kalite kontrolü tanımlı değil.</b><span>Kalite API’si bağlı; backend kontrol üretmediğinde teslimat güvenlik nedeniyle bloklu kalır.</span></div>}</div></ResourceState>;
    if (tab === 'reviews' || tab === 'revisions') return <ResourceState loading={resourceLoading} error={resourceError}><div className="drawer-section"><div className="section-title"><h3>{tab === 'reviews' ? 'Review akışı' : 'Revizyon turları'}</h3><Pill>{Array.isArray(resource) ? resource.length : 0}</Pill></div>{Array.isArray(resource) && resource.length ? resource.map((item, index) => <div className="compact-row" key={String((item as { id?: string }).id ?? index)}><div><b>{(item as { operationCode?: string; title?: string }).operationCode ?? (item as { title?: string }).title ?? 'Kayıt'}</b><small>{(item as { reviewerName?: string; status?: string; reason?: string }).reviewerName ?? (item as { reason?: string }).reason ?? ''}</small></div><Pill tone={(item as { status?: string }).status === 'approved' ? 'green' : 'yellow'}>{(item as { status?: string }).status ?? 'Planlandı'}</Pill></div>) : <div className="empty compact"><b>Henüz kayıt yok.</b><span>Review ve revizyon kararları gerçek operasyon üzerinden burada görünecek.</span></div>}</div></ResourceState>;
    if (tab === 'deliveries') return <ResourceState loading={resourceLoading} error={resourceError}><div className="drawer-section"><div className="section-title"><h3>Teslimatlar</h3><Pill tone="yellow">Kalite kapısına bağlı</Pill></div>{resource && typeof resource === 'object' && 'deliveries' in resource && Array.isArray((resource as { deliveries: DeliveryRecord[] }).deliveries) && (resource as { deliveries: DeliveryRecord[] }).deliveries.length ? (resource as { deliveries: DeliveryRecord[] }).deliveries.map((delivery) => <div className="compact-row" key={delivery.id}><div><b>{delivery.deliverableLabel}</b><small>{delivery.channel} · {zonedDateLabel(delivery.createdAt)}</small></div><div className="row-actions"><Pill tone={delivery.status === 'sent' ? 'green' : 'yellow'}>{delivery.status}</Pill>{!['accepted', 'superseded'].includes(delivery.status) && <button className="link-button" onClick={() => { void requestApproval(delivery); }}>Onaya gönder</button>}</div></div>) : <div className="empty compact"><b>Teslimat henüz hazırlanmadı.</b><span>Temiz ve özel depolanan dosya, kalite ve review kapıları tamamlanmadan teslimat oluşturulamaz.</span></div>}</div></ResourceState>;
    if (tab === 'audit') return <ResourceState loading={resourceLoading} error={resourceError}><div className="drawer-section"><div className="section-title"><h3>Denetim geçmişi</h3><Pill tone="neutral">Güvenli özet</Pill></div>{Array.isArray(resource) && resource.length ? resource.map((item) => { const audit = item as AuditRecord; return <div className="compact-row" key={audit.id}><div><b>{audit.action.split('.').join(' · ')}</b><small>{audit.actorDisplayName ?? 'Ekip işlemi'} · {zonedDateLabel(audit.occurredAt)}{audit.changedFields.length ? ` · ${audit.changedFields.join(', ')}` : ''}</small></div><Pill tone={audit.allowed ? 'green' : 'red'}>{audit.allowed ? 'Başarılı' : 'Reddedildi'}</Pill></div>; }) : <div className="empty compact"><b>Denetim kaydı yok.</b><span>Bu işte henüz güvenli bir işlem geçmişi oluşmadı.</span></div>}</div></ResourceState>;
  }
  return <><div className="page-head"><div><span className="eyebrow">EDİTORYAL OPERASYON</span><h1>Eserler & işler</h1><p>Her eser, seçilen hizmetler ve gerçek yaşam döngüsü adımlarıyla birlikte yönetilir.</p></div><button className="button button-primary" onClick={() => setShowForm(!showForm)}><Icon name="plus" size={15} /> Yeni iş</button></div>{showForm && <form className="panel form-panel" onSubmit={createWork}><div className="panel-head"><div><span className="eyebrow">YENİ KAYIT</span><h2>İş kapsamını kur</h2><p>Bir eser için birden çok hizmet seç; hizmetler menü kalabalığına dönüşmesin.</p></div><button type="button" className="icon-button" aria-label="Yeni iş formunu kapat" onClick={() => setShowForm(false)}><Icon name="close" size={16} /></button></div><div className="form-grid"><label>Eser adı<input value={title} onChange={(event) => setTitle(event.target.value)} required /></label><label>Yazar / müşteri<input value={author} onChange={(event) => setAuthor(event.target.value)} required /></label><div className="full"><span className="label">Bu eserde yapılacak işler</span><ServiceSelector services={editorial} selected={services} onChange={setServices} /></div></div>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Vazgeç</button><button className="button button-primary" disabled={!services.length}>İşi oluştur</button></div></form>}<section className="panel"><div className="table-toolbar"><div><b>{visible.length} kayıt</b><span> · filtrelenmiş çalışma alanı</span></div><div className="work-filters"><input aria-label="İşlerde ara" placeholder="Eser, yazar veya hizmet ara" value={queryText} onChange={(event) => setQueryText(event.target.value)} /><button className={filter === 'all' ? 'filter-active' : ''} onClick={() => setFilter('all')}>Tümü</button><button className={filter === 'mine' ? 'filter-active' : ''} onClick={() => setFilter('mine')}>Bana ait</button><button className={filter === 'active' ? 'filter-active' : ''} onClick={() => setFilter('active')}>Açık işler</button><button className={filter === 'archived' ? 'filter-active' : ''} onClick={() => setFilter('archived')}>Arşiv</button></div></div><div className="data-table" role="table" aria-label="Eserler ve işler"><div className="table-row table-header" role="row"><span role="columnheader">ESER</span><span role="columnheader">HİZMET KAPSAMI</span><span role="columnheader">SORUMLU</span><span role="columnheader">DURUM</span><span role="columnheader">İLERLEME</span></div>{visible.length ? visible.map((work) => <div className="table-row" role="row" key={work.id}><div><b>{work.title}</b><small>{work.authorDisplayName ?? 'Yazar bilgisi gizli'}</small><button className="link-button" onClick={() => { void loadWork(work); }}>{canManageWork(work, data.user.id) ? 'Düzenle' : 'Oku'}</button></div><div className="service-tags">{work.services.map((service) => <span key={service.id}>{service.name}</span>)}</div><div className="owner-cell"><AvatarDisplay displayName={work.primaryEditorName} size="tiny" />{work.primaryEditorName}</div><Pill tone={work.status === 'archived' ? 'neutral' : work.status === 'completed' ? 'green' : 'yellow'}>{statusLabel[work.status] ?? work.status}</Pill><div className="progress"><span><i style={{ width: `${work.taskCount ? Math.round((work.completedTaskCount / work.taskCount) * 100) : 0}%` }} /></span><small>{work.completedTaskCount}/{work.taskCount}</small></div></div>) : <div className="table-empty"><b>Henüz eser yok.</b><span>İlk işi oluşturarak editoryal kapsamı başlat.</span></div>}</div></section>{selected && <div className="drawer-backdrop" onClick={() => { setSelected(null); navigate('works'); }}><aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="work-detail-title" onClick={(event) => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">{detail?.work.canManage ? 'İŞ DÜZENLEME' : 'İŞ DETAYI'}</span><h2 id="work-detail-title">{detail?.work.title ?? selected.title}</h2></div><button className="icon-button" aria-label="İş detayını kapat" onClick={() => { setSelected(null); navigate('works'); }}><Icon name="close" size={16} /></button></div>{!detail ? <ResourceState loading error={resourceError}>{null}</ResourceState> : <><div className="scope-banner"><Icon name={detail.work.canManage ? 'check' : 'lock'} size={18} /><div><b>{detail.work.canManage ? 'Sahiplik görünümü' : 'Ekip görünümü'}</b><span>{detail.work.canManage ? 'Bu işin ayrıntılarını düzenleyebilirsin.' : 'Bu işte ayrıntılar güvenli salt-okunur özet olarak gösteriliyor.'}</span></div><Pill tone={detail.work.canManage ? 'green' : 'neutral'}>{detail.work.canManage ? 'Düzenlenebilir' : 'Salt okunur'}</Pill></div><div className="drawer-section archive-panel" aria-live="polite" aria-busy={Boolean(archiveBusy)}><div className="section-title"><div><h3>Arşiv ve sürüm</h3><small>Sürüm {detail.work.version} · Arşivleme kaydı silmez.</small></div><Pill tone={detail.work.status === 'archived' ? 'yellow' : 'green'}>{detail.work.status === 'archived' ? 'Arşiv' : 'Aktif'}</Pill></div><div className="form-actions"><span className="subtle">{archiveBusy ? archiveBusy === 'archive' ? 'Arşivleniyor…' : 'Geri alınıyor…' : ''}</span>{detail.work.canManage && detail.work.status !== 'archived' && <button type="button" className="button button-dark" disabled={Boolean(archiveBusy)} onClick={() => { void archiveWork(); }}>Arşivle</button>}{detail.work.status === 'archived' && (detail.work.canManage || isWorkspaceAdmin(data.user, data.workspaceId)) && <button type="button" className="button button-primary" disabled={Boolean(archiveBusy)} onClick={() => { void restoreWork(); }}>{archiveBusy === 'restore' ? 'Geri alınıyor…' : 'Arşivden geri al'}</button>}</div></div><div className="tab-list" role="tablist" aria-label="İş detay sekmeleri" aria-orientation="horizontal">{workTabs.map(([key, label]) => <button id={`work-tab-${key}-tab`} data-work-tab={key} role="tab" aria-selected={tab === key} aria-controls={`work-tab-${key}-panel`} tabIndex={tab === key ? 0 : -1} className={tab === key ? 'active' : ''} key={key} onKeyDown={(event) => handleTabKeyDown(event, workTabs, key, (next) => { void loadTab(next); }, 'data-work-tab')} onClick={() => { void loadTab(key); }}>{label}</button>)}</div><div id={`work-tab-${tab}-panel`} role="tabpanel" aria-labelledby={`work-tab-${tab}-tab`} tabIndex={0}>{renderTab()}</div>{detail.work.canManage && <div className="form-actions drawer-actions"><button className="button button-primary" onClick={(event) => { void saveWork(event); }}>Genel bilgileri kaydet</button></div>}</>}</aside></div>}</>;
}

type CalendarMode = 'month' | 'week' | 'day';
function localInputFromIso(value: string, timeZone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value));
  const get = (name: string) => parts.find((part) => part.type === name)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

function SharedCalendarView({ data, navigate }: { data: Data; navigate: (next: View, id?: string) => void }) {
  const events = data.calendar.filter((event) => event.status !== 'cancelled');
  return <><div className="page-head"><div><span className="eyebrow">ORTAK RİTİM</span><h1>Ortak takvim</h1><p>Ekip arkadaşlarının paylaşılan başlık, saat ve etkinlik türü özetini oku.</p></div></div><div className="scope-banner"><Icon name="lock" size={18} /><div><b>Salt okunur ortak görünüm</b><span>Başka editörlerin etkinliklerini görebilirsin; hiçbir ortak takvim kaydını bu alandan değiştiremezsin.</span></div><Pill>Paylaşılan özet</Pill></div><section className="panel calendar-panel"><div className="panel-head"><div><span className="eyebrow">EKİP TAKVİMİ</span><h2>{events.length} etkinlik</h2><p>Kişisel notlar ve özel ayrıntılar bu görünümde gösterilmez.</p></div></div><div className="calendar-board">{events.length ? events.map((event) => <div className="event-card" key={event.id}><div className="event-date soft"><b>{calendarDateInZone(event.startsAt, event.timezone)}</b><small>{new Intl.DateTimeFormat('tr-TR', { month: 'short', timeZone: event.timezone }).format(new Date(event.startsAt))}</small></div><div><b>{event.title}</b><small>{event.ownerName} · {zonedDateLabel(event.startsAt, event.timezone)} – {zonedDateLabel(event.endsAt, event.timezone, true)} · {calendarKindLabel[event.eventKind] ?? event.eventKind}</small></div><span className="read-only">Salt okunur</span></div>) : <Empty title="Paylaşılan etkinlik yok" text="Editörler görünürlüklerini team_summary olarak paylaştığında burada görünür." action="Takvimime git" onClick={() => { navigate('calendar'); }} />}</div></section></>;
}

function EnhancedCalendar({ data, refresh, sharedOnly = false, navigate }: { data: Data; refresh: () => Promise<void>; sharedOnly?: boolean; navigate: (next: View, id?: string) => void }) {
  return sharedOnly ? <SharedCalendarView data={data} navigate={navigate} /> : <PersonalCalendar data={data} refresh={refresh} />;
}

function PersonalCalendar({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  const [showForm, setShowForm] = useState(false); const [editing, setEditing] = useState<CalendarEvent | null>(null); const [mode, setMode] = useState<CalendarMode>('week'); const [viewDate, setViewDate] = useState(() => new Date(data.calendar.find((event) => event.ownerId === data.user.id && event.status !== 'cancelled')?.startsAt ?? Date.now())); const [title, setTitle] = useState(''); const [eventKind, setEventKind] = useState('work'); const [startsOn, setStartsOn] = useState(''); const [startsTime, setStartsTime] = useState(''); const [endsOn, setEndsOn] = useState(''); const [endsTime, setEndsTime] = useState(''); const [description, setDescription] = useState(''); const [seriesScope, setSeriesScope] = useState<'only-this' | 'following' | 'all'>('only-this'); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const timezone = data.profile?.timezone ?? 'Europe/Istanbul';
  const { confirm } = useActionDialog();
  const own = data.calendar.filter((event) => event.ownerId === data.user.id && event.status !== 'cancelled'); const team = data.calendar.filter((event) => event.ownerId !== data.user.id && event.status !== 'cancelled');
  const visibleOwn = useMemo(() => { const focus = calendarPartsForZone(viewDate, timezone); const focusOrdinal = calendarDayOrdinal(focus); const weekStart = focusOrdinal - ((new Date(Date.UTC(focus.year, focus.month - 1, focus.day)).getUTCDay() + 6) % 7); return own.filter((event) => { const parts = calendarPartsForZone(new Date(event.startsAt), event.timezone); if (mode === 'day') return calendarDayOrdinal(parts) === focusOrdinal; if (mode === 'week') { const ordinal = calendarDayOrdinal(parts); return ordinal >= weekStart && ordinal < weekStart + 7; } return parts.year === focus.year && parts.month === focus.month; }); }, [mode, own, timezone, viewDate]);
  function resetForm() { setEditing(null); setTitle(''); setEventKind('work'); setStartsOn(''); setStartsTime(''); setEndsOn(''); setEndsTime(''); setDescription(''); setSeriesScope('only-this'); setError(''); setShowForm(false); }
  function editEvent(event: CalendarEvent) { const start = localInputFromIso(event.startsAt, timezone); const end = localInputFromIso(event.endsAt, timezone); setEditing(event); setTitle(event.title); setEventKind(event.eventKind); setStartsOn(start.date); setStartsTime(start.time); setEndsOn(end.date); setEndsTime(end.time); setDescription(event.description ?? ''); setSeriesScope('only-this'); setError(''); setShowForm(true); }
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setError(''); setBusy(true); try { const window = calendarLocalWindowToIso(startsOn, startsTime, endsOn, endsTime, timezone); if (editing) { const scope = editing.recurrenceSeriesId ? seriesScope : 'only-this'; const request: RequestInit = { method: 'PATCH', body: JSON.stringify({ version: editing.version, title, description, startsAt: window.startsAt, endsAt: window.endsAt, timezone, visibility: 'team_summary', status: editing.status, scope }) }; if (scope !== 'only-this') request.headers = { 'idempotency-key': crypto.randomUUID() }; await api(`/api/calendar/${editing.id}`, request); } else await api('/api/calendar', { method: 'POST', body: JSON.stringify({ title, eventKind, description, startsAt: window.startsAt, endsAt: window.endsAt, timezone, visibility: 'team_summary' }) }); resetForm(); await refresh(); } catch (caught) { const code = caught instanceof Error ? caught.message : 'CALENDAR_INPUT_INVALID'; setError(calendarErrorLabel(code === 'CALENDAR_TIME_RANGE_INVALID' ? 'Bitiş zamanı başlangıçtan sonra olmalı.' : code === 'CALENDAR_TIMEZONE_INVALID' ? 'Profil zaman dilimi geçersiz.' : code)); } finally { setBusy(false); } }
  async function cancelEvent(event: CalendarEvent) { if (!await confirm({ title: 'Etkinliği iptal et', message: `“${event.title}” etkinliği iptal edilsin mi?`, confirmLabel: 'Etkinliği iptal et', cancelLabel: 'Vazgeç', destructive: true })) return; setBusy(true); try { await api(`/api/calendar/${event.id}`, { method: 'DELETE', body: JSON.stringify({ version: event.version }) }); await refresh(); } catch (caught) { setError(calendarErrorLabel(caught instanceof Error ? caught.message : 'Etkinlik iptal edilemedi')); } finally { setBusy(false); } }
  return <><div className="page-head"><div><span className="eyebrow">ZAMAN & YOĞUNLUK</span><h1>Takvim</h1><p>Kendi etkinliklerini düzenle; ekip arkadaşlarının takvimini güvenli özet olarak oku.</p></div><button className="button button-primary" onClick={() => { resetForm(); setShowForm(true); }}><Icon name="plus" size={15} /> Etkinlik ekle</button></div><div className="scope-banner"><Icon name="lock" size={18} /><div><b>Kişisel düzenleme alanın</b><span>Diğer editörlerin etkinlikleri salt okunur. Kendi etkinliklerinde düzenle, iptal et ve seri kapsamını açıkça gör.</span></div><Pill tone="green">{own.length} kişisel etkinlik</Pill></div>{error && !showForm && <div className="form-error" role="alert">{error}</div>}{showForm && <form className="panel form-panel" onSubmit={submit}><div className="panel-head"><div><span className="eyebrow">{editing ? 'ETKİNLİĞİ DÜZENLE' : 'KİŞİSEL ETKİNLİK'}</span><h2>{editing ? 'Etkinliği güncelle' : 'Takvime ekle'}</h2><p>Zaman dilimi: {timezone}</p></div><button type="button" className="icon-button" aria-label="Takvim formunu kapat" onClick={resetForm}><Icon name="close" size={16} /></button></div><div className="form-grid"><label>Başlık<input name="title" value={title} onChange={(event) => setTitle(event.target.value)} required /></label><label>Tür<select name="eventKind" value={eventKind} onChange={(event) => setEventKind(event.target.value)} disabled={Boolean(editing)}><option value="work">İş</option><option value="meeting">Toplantı</option><option value="delivery">Teslim</option><option value="blocked">Bloklu zaman</option></select></label><label>Başlangıç tarihi<input name="startsOn" type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} required /></label><label>Başlangıç saati<input name="startsTime" type="time" value={startsTime} onChange={(event) => setStartsTime(event.target.value)} required /></label><label>Bitiş tarihi<input name="endsOn" type="date" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} required /></label><label>Bitiş saati<input name="endsTime" type="time" value={endsTime} onChange={(event) => setEndsTime(event.target.value)} required /></label><label className="full">Not<textarea name="description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Bu not yalnızca etkinlik sahibinin görünümünde tutulur." /></label></div>{editing && <div className="form-grid recurrence-choice"><label>Seri kapsamı<select value={seriesScope} onChange={(event) => setSeriesScope(event.target.value as 'only-this' | 'following' | 'all')} disabled={!editing.recurrenceSeriesId}><option value="only-this">Yalnızca bu etkinlik</option><option value="following">Bu ve sonraki etkinlikler</option><option value="all">Tüm seri</option></select><small className="field-help">{editing.recurrenceSeriesId ? 'Seri güncellemesi diğer etkinlikleri de aynı işlem içinde sürümleyerek günceller.' : 'Bu etkinlik bir seriye bağlı değil; yalnızca bu etkinlik güncellenebilir.'}</small></label></div>}{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button type="button" className="button button-soft" onClick={resetForm}>Vazgeç</button><button className="button button-primary" disabled={busy}>{busy ? 'Kaydediliyor…' : editing ? 'Değişiklikleri kaydet' : 'Etkinliği kaydet'}</button></div></form>}<section className="panel calendar-panel"><div className="panel-head"><div><span className="eyebrow">BENİM TAKVİMİM</span><h2>{visibleOwn.length} etkinlik</h2><p>Görünüm değişir; sahiplik kuralı değişmez.</p></div><div className="calendar-view-switch" role="group" aria-label="Takvim görünümü">{(['month', 'week', 'day'] as CalendarMode[]).map((value) => <button key={value} className={mode === value ? 'active' : ''} aria-pressed={mode === value} onClick={() => setMode(value)}>{value === 'month' ? 'Ay' : value === 'week' ? 'Hafta' : 'Gün'}</button>)}</div></div><div className={'calendar-mode-board calendar-mode-' + mode}><div className="calendar-mode-heading" role="status">{mode === 'month' ? 'Ay görünümü' : mode === 'week' ? 'Hafta görünümü' : 'Gün görünümü'} · {visibleOwn.length} etkinlik</div><div className="calendar-mode-events">{visibleOwn.length ? visibleOwn.map((event) => <div className="event-card own" key={event.id}><div className="event-date"><b>{calendarDateInZone(event.startsAt, event.timezone)}</b><small>{new Intl.DateTimeFormat('tr-TR', { month: 'short', timeZone: event.timezone }).format(new Date(event.startsAt))}</small></div><div><b>{event.title}</b><small>{zonedDateLabel(event.startsAt, event.timezone)} – {zonedDateLabel(event.endsAt, event.timezone, true)} · {calendarKindLabel[event.eventKind] ?? event.eventKind}</small>{event.description && <p>{event.description}</p>}</div><div className="event-controls"><Pill tone="green">Benim</Pill><button className="link-button" disabled={busy} onClick={() => editEvent(event)}>Düzenle</button><button className="link-button danger-link" disabled={busy} onClick={() => { void cancelEvent(event); }}>İptal et</button></div></div>) : <Empty title="Bu görünümde etkinlik yok" text="Başka bir görünüm seç veya yeni bir etkinlik ekle." action="Etkinlik ekle" onClick={() => { resetForm(); setShowForm(true); }} />}</div></div></section><section className="panel"><div className="panel-head"><div><span className="eyebrow">EKİP ÖZETİ</span><h2>Diğer editörler</h2><p>Başlık, saat ve tür görünür; kişisel notlar görünmez.</p></div><Pill>Salt okunur</Pill></div><div className="event-list">{team.length ? team.map((event) => <div className="event-card" key={event.id}><div className="event-date soft"><b>{calendarDateInZone(event.startsAt, event.timezone)}</b><small>{new Intl.DateTimeFormat('tr-TR', { month: 'short', timeZone: event.timezone }).format(new Date(event.startsAt))}</small></div><div><b>{event.title}</b><small>{event.ownerName} · {zonedDateLabel(event.startsAt, event.timezone)} · {calendarKindLabel[event.eventKind] ?? event.eventKind}</small></div><span className="read-only">Salt okunur</span></div>) : <div className="empty compact"><b>Paylaşılan etkinlik yok.</b><span>Ekip arkadaşlarının team_summary etkinlikleri burada görünür.</span></div>}</div></section></>;
}

type WorkshopTab = 'program' | 'sessions' | 'students' | 'attendance' | 'plans' | 'homework' | 'feedback' | 'consent' | 'incidents' | 'audit';
const workshopTabs: [WorkshopTab, string][] = [['program', 'Program'], ['sessions', 'Oturumlar'], ['students', 'Öğrenciler'], ['attendance', 'Yoklama'], ['plans', 'Haftalık plan'], ['homework', 'Ödevler'], ['consent', 'İzinler'], ['incidents', 'Olaylar'], ['feedback', 'Geri bildirim'], ['audit', 'Denetim geçmişi']];
type WorkshopFilter = 'all' | 'mine' | 'archived';

function EnhancedWorkshops({ data, refresh, navigate, openId }: { data: Data; refresh: () => Promise<void>; navigate: (next: View, id?: string) => void; openId?: string | null }) {
  const [showForm, setShowForm] = useState(false); const [title, setTitle] = useState(''); const [kind, setKind] = useState('adult'); const [ageBand, setAgeBand] = useState(''); const [serviceCodes, setServiceCodes] = useState<string[]>([]); const [startsOn, setStartsOn] = useState(''); const [capacity, setCapacity] = useState('8'); const [firstSessionAt, setFirstSessionAt] = useState(''); const [weeks, setWeeks] = useState('8'); const [location, setLocation] = useState('Zoom'); const [description, setDescription] = useState(''); const [error, setError] = useState(''); const [selected, setSelected] = useState<Workshop | null>(null); const [detail, setDetail] = useState<{ workshop: Workshop & { canManage?: boolean; version?: number }; sessions: WorkshopSessionRecord[]; plans: WorkshopPlan[] } | null>(null); const [tab, setTab] = useState<WorkshopTab>('program'); const [students, setStudents] = useState<WorkshopStudent[]>([]); const [studentsLoaded, setStudentsLoaded] = useState(false); const [resource, setResource] = useState<unknown>(null); const [resourceLoading, setResourceLoading] = useState(false); const [studentName, setStudentName] = useState(''); const [studentGuardianRef, setStudentGuardianRef] = useState(''); const [planObjective, setPlanObjective] = useState(''); const [planWeek, setPlanWeek] = useState('1'); const [homeworkTitle, setHomeworkTitle] = useState(''); const [homeworkStudentId, setHomeworkStudentId] = useState(''); const [archiveBusy, setArchiveBusy] = useState<'archive' | 'restore' | null>(null); const [filter, setFilter] = useState<WorkshopFilter>('all');
  useDialogAccessibility(Boolean(selected), () => { setSelected(null); navigate('workshops'); });
  const educationServices = data.services.filter((service) => service.domain === 'education' && service.kind === 'education_program');
  const defaultServiceByKind: Record<string, string> = { adult: 'education.group_five', child: 'education.children_workshop', one_to_one: 'education.one_to_one' };
  const timezone = data.profile?.timezone ?? 'Europe/Istanbul';
  const { confirm } = useActionDialog();
  const visibleWorkshops = data.workshops.filter((workshop) => filter === 'all' || (filter === 'mine' && workshop.ownerId === data.user.id) || (filter === 'archived' && workshop.status === 'archived'));
  async function loadWorkshop(workshop: Workshop) { setSelected(workshop); setDetail(null); setTab('program'); setStudents([]); setStudentsLoaded(false); setResource(null); navigate('workshops', workshop.id); try { const next = await api<{ workshop: Workshop & { canManage?: boolean; version?: string }; sessions: WorkshopSessionRecord[]; plans: WorkshopPlan[] }>(`/api/workshops/${workshop.id}`); setDetail(next); if (workshop.ownerId === data.user.id) { const studentResult = await api<{ students: WorkshopStudent[] }>(`/api/workshops/${workshop.id}/students`); setStudents(studentResult.students); setStudentsLoaded(true); } } catch (caught) { setError(caught instanceof Error ? caught.message : 'Atölye ayrıntıları yüklenemedi'); } }
  useEffect(() => { if (openId && !selected) { const workshop = data.workshops.find((item) => item.id === openId); if (workshop) void loadWorkshop(workshop); } }, [openId, data.workshops]);
  async function createWorkshop(event: FormEvent) { event.preventDefault(); setError(''); try { if (!serviceCodes.length) throw new Error('En az bir eğitim hizmeti seçmelisin.'); if (kind === 'child' && !ageBand.trim()) throw new Error('Çocuk atölyesi için yaş grubu gerekli.'); const first = firstSessionAt ? workshopFirstSessionToIso(firstSessionAt, timezone) : undefined; const payload: Record<string, unknown> = { title, kind, ageBand: ageBand.trim() || null, serviceCodes, startsOn, capacity: Number(capacity), location, description, timezone }; if (first) { payload.firstSessionAt = first; payload.weeks = Number(weeks); } await api('/api/workshops', { method: 'POST', body: JSON.stringify(payload) }); setShowForm(false); setTitle(''); setAgeBand(''); setServiceCodes([]); setStartsOn(''); setFirstSessionAt(''); setLocation('Zoom'); setDescription(''); await refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Atölye oluşturulamadı'); } }
  async function loadWorkshopTab(next: WorkshopTab) { setTab(next); setResource(null); if (!selected || !detail) return; setResourceLoading(true); try { if (next === 'sessions') setResource(detail.sessions); else if (next === 'attendance') { const session = detail.sessions.find((item) => item.status !== 'cancelled'); if (!session) setResource([]); else setResource((await api<{ attendance: AttendanceRecord[] }>(`/api/workshops/${selected.id}/attendance?sessionId=${session.id}`)).attendance); } else if (next === 'homework') setResource((await api<{ homework: HomeworkRecord[] }>(`/api/workshops/${selected.id}/homework`)).homework); else if (next === 'consent') setResource((await api<{ consents: ConsentRecord[] }>(`/api/workshops/${selected.id}/consents`)).consents); else if (next === 'incidents') setResource((await api<{ incidents: IncidentRecord[] }>('/api/incidents')).incidents.filter((incident) => incident.linkCount > 0)); else if (next === 'audit') setResource((await api<{ audit: AuditRecord[] }>(`/api/workshops/${selected.id}/audit`)).audit); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Atölye sekmesi yüklenemedi'); } finally { setResourceLoading(false); } }
  async function saveWorkshop(event: FormEvent) { event.preventDefault(); if (!detail?.workshop.canManage || detail.workshop.status === 'archived') return; try { await api(`/api/workshops/${selected!.id}`, { method: 'PATCH', body: JSON.stringify({ version: detail.workshop.version, title: detail.workshop.title, ageBand: detail.workshop.ageBand ?? null, location: detail.workshop.location ?? null, description: detail.workshop.description ?? null, capacity: detail.workshop.capacity, startsOn: detail.workshop.startsOn, timezone: detail.workshop.timezone, status: detail.workshop.status, serviceCodes: (detail.workshop.services ?? []).map((service) => service.code) }) }); await refresh(); await loadWorkshop(selected!); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Atölye güncellenemedi'); } }
  async function archiveWorkshop() {
    if (!detail || !detail.workshop.canManage || detail.workshop.status === 'archived' || archiveBusy) return;
    if (!await confirm({ title: 'Atölyeyi arşivle', message: `“${detail.workshop.title}” arşive taşınsın mı? Kayıt silinmez; sürümü korunarak geri alınabilir.`, confirmLabel: 'Atölyeyi arşivle', cancelLabel: 'Vazgeç', destructive: true })) return;
    setArchiveBusy('archive'); setError('');
    try {
      const result = await api<{ workshop: { status: string; version: number } }>(`/api/workshops/${detail.workshop.id}`, { method: 'DELETE', body: JSON.stringify({ version: detail.workshop.version }), headers: { 'x-request-id': crypto.randomUUID() } });
      setDetail((current) => current ? { ...current, workshop: { ...current.workshop, status: result.workshop.status, version: result.workshop.version } } : current);
      setSelected((current) => current ? { ...current, status: result.workshop.status, version: result.workshop.version } : current);
      await refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Atölye arşivlenemedi'); } finally { setArchiveBusy(null); }
  }
  async function restoreWorkshop() {
    if (!detail || detail.workshop.status !== 'archived' || archiveBusy || (!detail.workshop.canManage && !isWorkspaceAdmin(data.user, data.workspaceId))) return;
    setArchiveBusy('restore'); setError('');
    try {
      const result = await api<{ workshop: { status: string; version: number } }>(`/api/workshops/${detail.workshop.id}/restore`, { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ version: detail.workshop.version }) });
      setDetail((current) => current ? { ...current, workshop: { ...current.workshop, status: result.workshop.status, version: result.workshop.version } } : current);
      setSelected((current) => current ? { ...current, status: result.workshop.status, version: result.workshop.version } : current);
      await refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Atölye geri alınamadı'); } finally { setArchiveBusy(null); }
  }
  async function addStudent(event: FormEvent) { event.preventDefault(); if (!selected || !studentName.trim()) return; try { const result = await api<{ student: WorkshopStudent }>(`/api/workshops/${selected.id}/students`, { method: 'POST', body: JSON.stringify({ displayName: studentName.trim(), guardianRef: studentGuardianRef.trim() || null }) }); setStudents((current) => [...current, result.student]); setStudentName(''); setStudentGuardianRef(''); setStudentsLoaded(true); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Öğrenci eklenemedi'); } }
  async function addPlan(event: FormEvent) { event.preventDefault(); if (!selected || !planObjective.trim()) return; try { const result = await api<{ plan: WorkshopPlan }>(`/api/workshops/${selected.id}/plans`, { method: 'POST', body: JSON.stringify({ weekNumber: Number(planWeek), objective: planObjective.trim() }) }); setDetail((current) => current ? { ...current, plans: [...current.plans.filter((item) => item.weekNumber !== result.plan.weekNumber), result.plan].sort((a, b) => a.weekNumber - b.weekNumber) } : current); setPlanObjective(''); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Haftalık plan eklenemedi'); } }
  async function addHomework(event: FormEvent) { event.preventDefault(); if (!selected || !detail?.plans[0] || !homeworkStudentId || !homeworkTitle.trim()) return; try { await api(`/api/workshops/${selected.id}/homework`, { method: 'POST', body: JSON.stringify({ weeklyPlanId: detail.plans[0].id, studentId: homeworkStudentId, title: homeworkTitle.trim(), instructions: '', dueAt: null }) }); setHomeworkTitle(''); await loadWorkshopTab('homework'); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Ödev eklenemedi'); } }
  async function addConsent(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (!selected || !detail?.workshop.canManage) return; const form = event.currentTarget; const formData = new FormData(form); const studentId = String(formData.get('studentId') ?? ''); const purpose = String(formData.get('purpose') ?? ''); const retainUntil = String(formData.get('retainUntil') ?? ''); const policyVersion = String(formData.get('policyVersion') ?? 'v1').trim(); if (!studentId || !purpose || !policyVersion) { setError('Öğrenci, izin amacı ve politika sürümü gerekli.'); return; } setError(''); try { await api(`/api/workshops/${selected.id}/consents`, { method: 'POST', body: JSON.stringify({ studentId, purpose, state: 'valid', retainUntil: retainUntil || null, policyVersion }) }); form.reset(); await loadWorkshopTab('consent'); } catch (caught) { setError(caught instanceof Error ? caught.message : 'İzin kaydı oluşturulamadı'); } }
  async function cancelSession(session: WorkshopSessionRecord) { if (!selected || !detail?.workshop.canManage) return; try { await api(`/api/workshops/${selected.id}/sessions/${session.id}`, { method: 'PATCH', body: JSON.stringify({ version: session.version, status: 'cancelled' }) }); await loadWorkshop(selected); await loadWorkshopTab('sessions'); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Oturum güncellenemedi'); } }
  function renderTab() { if (!detail || !selected) return null; const owner = Boolean(detail.workshop.canManage) || selected.ownerId === data.user.id;
    if (tab === 'program') return <div className="drawer-section"><div className="form-grid"><label>Atölye adı<input value={detail.workshop.title} disabled={!owner} onChange={(event) => setDetail({ ...detail, workshop: { ...detail.workshop, title: event.target.value } })} /></label><label>Yaş grubu<input value={detail.workshop.ageBand ?? ''} disabled={!owner} placeholder="Yalnızca çocuk atölyelerinde" onChange={(event) => setDetail({ ...detail, workshop: { ...detail.workshop, ageBand: event.target.value } })} /></label><label>Kapasite<input type="number" value={detail.workshop.capacity} disabled={!owner} onChange={(event) => setDetail({ ...detail, workshop: { ...detail.workshop, capacity: Number(event.target.value) } })} /></label><label>Başlangıç<input type="date" value={detail.workshop.startsOn} disabled={!owner} onChange={(event) => setDetail({ ...detail, workshop: { ...detail.workshop, startsOn: event.target.value } })} /></label><label>Konum<input value={detail.workshop.location ?? ''} disabled={!owner} onChange={(event) => setDetail({ ...detail, workshop: { ...detail.workshop, location: event.target.value } })} /></label><label className="full">Açıklama<textarea value={detail.workshop.description ?? ''} disabled={!owner} onChange={(event) => setDetail({ ...detail, workshop: { ...detail.workshop, description: event.target.value } })} /></label></div><div className="drawer-section"><div className="section-title"><h3>Eğitim hizmetleri</h3><Pill tone="plum">{detail.workshop.services?.length ?? 0} kalem</Pill></div><ServiceSelector services={educationServices} selected={(detail.workshop.services ?? []).map((service) => service.code)} onChange={(next) => setDetail({ ...detail, workshop: { ...detail.workshop, services: educationServices.filter((service) => next.includes(service.code)).map((service) => ({ code: service.code, name: service.name })) } })} disabled={!owner} /></div>{owner && <div className="form-actions"><button className="button button-primary" onClick={(event) => { void saveWorkshop(event); }}>Programı kaydet</button></div>}</div>;
    if (tab === 'sessions') return <ResourceState loading={resourceLoading} error={error}><div className="drawer-section"><div className="section-title"><h3>Oturumlar</h3><Pill>{detail.sessions.length} hafta</Pill></div>{detail.sessions.length ? detail.sessions.map((session) => <div className="compact-row" key={session.id}><div><b>Hafta {session.weekNumber}</b><small>{zonedDateLabel(session.startsAt, session.timezone)} · {session.status}</small></div><div className="row-actions"><Pill tone={session.status === 'cancelled' ? 'red' : 'green'}>{statusLabel[session.status] ?? session.status}</Pill>{owner && session.status !== 'cancelled' && <button className="link-button danger-link" onClick={() => { void cancelSession(session); }}>İptal et</button>}</div></div>) : <div className="empty compact"><b>Oturum yok.</b><span>İlk oturumu oluşturduğunda haftalık program burada görünür.</span></div>}</div></ResourceState>;
    if (tab === 'students') return <div className="drawer-section"><div className="section-title"><h3>Öğrenciler</h3><Pill tone="green">{studentsLoaded ? students.length : selected.studentCount ?? 0}</Pill></div>{owner && studentsLoaded ? students.map((student) => <div className="student-row" key={student.id}><AvatarDisplay displayName={student.displayName} size="small" /><div><b>{student.displayName}</b><small>{student.status === 'active' ? 'Aktif öğrenci' : student.status}{student.guardianRef ? ` · Veli: ${student.guardianRef}` : ''}</small></div></div>) : <div className="empty compact"><b>{owner ? 'Öğrenci listesi yüklenemedi.' : 'Öğrenci ayrıntıları gizli.'}</b><span>{owner ? 'Atölyeyi yeniden açıp tekrar deneyebilirsin.' : 'Ekip görünümünde yalnızca sayı ve kapasite görünür.'}</span></div>}{owner && <form className="inline-form" onSubmit={addStudent}><input value={studentName} onChange={(event) => setStudentName(event.target.value)} placeholder="Yeni öğrenci adı" aria-label="Yeni öğrenci adı" required />{detail.workshop.ageBand && <input value={studentGuardianRef} onChange={(event) => setStudentGuardianRef(event.target.value)} placeholder="Veli iletişim referansı" aria-label="Veli iletişim referansı" required />}<button className="button button-dark">Öğrenci ekle</button></form>}</div>;
    if (tab === 'plans') return <div className="drawer-section"><div className="section-title"><h3>Haftalık plan</h3><Pill>{detail.plans.length}</Pill></div>{detail.plans.map((plan) => <div className="plan-row" key={plan.id}><span className="week-badge">{String(plan.weekNumber).padStart(2, '0')}</span><div><b>{plan.objective}</b><small>{plan.status} {plan.closedAt ? `· ${zonedDateLabel(plan.closedAt)}` : ''}</small></div></div>)}{!detail.plans.length && <div className="empty compact"><b>Plan eklenmedi.</b><span>İlk haftalık hedefi bu alandan ekleyebilirsin.</span></div>}{owner && <form className="inline-form" onSubmit={addPlan}><input type="number" min="1" value={planWeek} onChange={(event) => setPlanWeek(event.target.value)} aria-label="Hafta numarası" /><input value={planObjective} onChange={(event) => setPlanObjective(event.target.value)} placeholder="Haftalık hedef" aria-label="Haftalık hedef" required /><button className="button button-dark">Plan ekle</button></form>}</div>;
     if (tab === 'attendance') return <ResourceState loading={resourceLoading} error={error}><div className="drawer-section"><div className="section-title"><h3>Yoklama</h3><Pill tone="yellow">Sahip editör</Pill></div>{owner ? students.map((student) => { const record = Array.isArray(resource) ? (resource as AttendanceRecord[]).find((item) => item.studentId === student.id) : undefined; return <div className="attendance-row" key={student.id}><span>{student.displayName}</span><select defaultValue={record?.status ?? 'pending'} onChange={(event) => { const session = detail.sessions.find((item) => item.status !== 'cancelled'); if (!session) return; void api(`/api/workshops/${selected.id}/attendance`, { method: 'POST', body: JSON.stringify({ sessionId: session.id, studentId: student.id, status: event.target.value, version: record?.version ?? 0 }) }).catch((caught) => setError(caught instanceof Error ? caught.message : 'Yoklama kaydedilemedi')); }}><option value="present">Katıldı</option><option value="late">Geç kaldı</option><option value="excused">Mazeretli</option><option value="absent">Katılmadı</option><option value="pending">Bekliyor</option></select></div>; }) : <div className="empty compact"><b>Yoklama gizli.</b><span>Yoklama yalnızca atölye sahibi editöre açıktır.</span></div>}</div></ResourceState>;
    if (tab === 'homework') return <ResourceState loading={resourceLoading} error={error}><div className="drawer-section"><div className="section-title"><h3>Ödevler</h3><Pill>{Array.isArray(resource) ? resource.length : 0}</Pill></div>{Array.isArray(resource) && resource.length ? resource.map((item) => <div className="compact-row" key={item.id}><div><b>{item.title}</b><small>{item.status} · {item.dueAt ? zonedDateLabel(item.dueAt) : 'Teslim tarihi yok'}</small></div><Pill tone={item.status === 'completed' ? 'green' : 'yellow'}>{item.status}</Pill></div>) : <div className="empty compact"><b>Ödev yok.</b><span>Önce öğrenci ve haftalık plan ekle.</span></div>}{owner && detail.plans.length > 0 && students.length > 0 && <form className="inline-form" onSubmit={addHomework}><select value={homeworkStudentId} onChange={(event) => setHomeworkStudentId(event.target.value)} aria-label="Ödev öğrencisi"><option value="">Öğrenci seç</option>{students.map((student) => <option value={student.id} key={student.id}>{student.displayName}</option>)}</select><input value={homeworkTitle} onChange={(event) => setHomeworkTitle(event.target.value)} placeholder="Ödev başlığı" required /><button className="button button-dark">Ödev ekle</button></form>}</div></ResourceState>;
    if (tab === 'incidents') return <ResourceState loading={resourceLoading} error={error}><div className="drawer-section"><div className="section-title"><h3>Olaylar</h3><Pill tone="yellow">Bağlı kayıtlar</Pill></div>{Array.isArray(resource) && resource.length ? resource.map((incident) => <div className="compact-row" key={incident.id}><div><b>{incident.title}</b><small>{incident.summary} · {incident.timelineCount} zaman çizgisi</small></div><Pill>{incident.status}</Pill></div>) : <div className="empty compact"><b>Bağlı olay yok.</b><span>Incident API’si bağlı; bu atölyeye linklenmiş olaylar burada görünür.</span></div>}</div></ResourceState>;
    if (tab === 'feedback') return <ResourceState loading={resourceLoading} error={error}><div className="drawer-section blocked-state large"><Icon name="alert" size={18} /><div><b>Feedback, ödev tesliminden sonra açılır.</b><span>Bu atölyede teslim ve geri bildirim kaydı oluştuğunda öğrenciye açık geri bildirim özeti burada gösterilecek; şu an bağımsız bir feedback listesi yok.</span></div></div></ResourceState>;
    if (tab === 'consent') return <ResourceState loading={resourceLoading} error={error}><div className="drawer-section"><div className="section-title"><h3>İzin kayıtları</h3><Pill tone="green">{Array.isArray(resource) ? resource.length : 0}</Pill></div>{Array.isArray(resource) && resource.length ? (resource as ConsentRecord[]).map((consent) => <div className="compact-row" key={consent.id ?? `${consent.studentOpaqueRef}-${consent.purpose}`}><div><b>{consent.studentOpaqueRef} · {consent.purpose}</b><small>{consent.state} · politika {consent.policyVersion} · {dateLabel(consent.recordedAt)}</small></div><Pill tone={consent.state === 'valid' ? 'green' : 'yellow'}>{consent.state === 'valid' ? 'Geçerli' : 'Eksik'}</Pill></div>) : <div className="empty compact"><b>İzin kaydı yok.</b><span>{owner ? 'Öğrenci izin kaydı oluşturmak için önce öğrenciyi ve izin amacını seç.' : 'İzin ayrıntıları yalnızca atölye sahibine görünür.'}</span></div>}{owner && <form className="inline-form consent-form" onSubmit={addConsent}><select name="studentId" aria-label="İzin öğrencisi" required disabled={!students.length}><option value="">Öğrenci seç</option>{students.map((student) => <option value={student.id} key={student.id}>{student.displayName}</option>)}</select><select name="purpose" aria-label="İzin amacı" defaultValue="education" required><option value="education">Eğitim süreci</option><option value="guardian_contact">Veli iletişimi</option><option value="observation_report">Gözlem raporu</option><option value="recording_share">Kayıt paylaşımı</option><option value="image_audio">Görsel / ses</option></select><input type="date" name="retainUntil" aria-label="İznin son geçerlilik tarihi" /><input name="policyVersion" aria-label="Politika sürümü" defaultValue="v1" required /><button className="button button-dark" disabled={!students.length}>İzin kaydı ekle</button></form>}</div></ResourceState>;
    if (tab === 'audit') return <ResourceState loading={resourceLoading} error={error}><div className="drawer-section"><div className="section-title"><h3>Denetim geçmişi</h3><Pill tone="neutral">Güvenli özet</Pill></div>{Array.isArray(resource) && resource.length ? resource.map((item) => { const audit = item as AuditRecord; return <div className="compact-row" key={audit.id}><div><b>{audit.action.split('.').join(' · ')}</b><small>{audit.actorDisplayName ?? 'Ekip işlemi'} · {zonedDateLabel(audit.occurredAt)}{audit.changedFields.length ? ` · ${audit.changedFields.join(', ')}` : ''}</small></div><Pill tone={audit.allowed ? 'green' : 'red'}>{audit.allowed ? 'Başarılı' : 'Reddedildi'}</Pill></div>; }) : <div className="empty compact"><b>Denetim kaydı yok.</b><span>Bu atölyede henüz güvenli bir işlem geçmişi oluşmadı.</span></div>}</div></ResourceState>;
  }
  return <><div className="page-head"><div><span className="eyebrow">EĞİTİM & GELİŞİM</span><h1>Atölyeler</h1><p>Kendi programını yönet; diğer editörlerin programlarını güvenli özet olarak oku.</p></div><button className="button button-primary" onClick={() => setShowForm(!showForm)}><Icon name="plus" size={15} /> Atölye oluştur</button></div>{showForm && <form className="panel form-panel" onSubmit={createWorkshop}><div className="panel-head"><div><span className="eyebrow">YENİ PROGRAM</span><h2>Gerçek atölye kaydı</h2><p>Özel eğitim, birebir ve grup programlarını başlangıç oturumu üzerinden planla.</p></div><button type="button" className="icon-button" aria-label="Atölye formunu kapat" onClick={() => setShowForm(false)}><Icon name="close" size={16} /></button></div><div className="form-grid"><label>Atölye adı<input value={title} onChange={(event) => setTitle(event.target.value)} required /></label><label>Program türü<select value={kind} onChange={(event) => { const nextKind = event.target.value; setKind(nextKind); if (nextKind !== 'child') setAgeBand(''); const defaultCode = defaultServiceByKind[nextKind]; if (defaultCode && educationServices.some((service) => service.code === defaultCode)) setServiceCodes([defaultCode]); }}><option value="adult">Yetişkin grup</option><option value="child">Çocuk atölyesi</option><option value="one_to_one">Birebir eğitim</option></select></label>{kind === 'child' && <label>Yaş grubu<input value={ageBand} onChange={(event) => setAgeBand(event.target.value)} placeholder="Örn. 8–12 yaş" required /></label>}<div className="full"><span className="label">Eğitim hizmet kapsamı</span><ServiceSelector services={educationServices} selected={serviceCodes} onChange={setServiceCodes} />{!educationServices.length && <p className="subtle">Eğitim hizmet kataloğu yüklenmedi; yönetici migration ve katalog durumunu kontrol etmeli.</p>}</div><label>Başlangıç tarihi<input type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} required /></label><label>Kapasite<input type="number" min="1" max="100" value={capacity} onChange={(event) => setCapacity(event.target.value)} required /></label><label>İlk oturum<input type="datetime-local" value={firstSessionAt} onChange={(event) => setFirstSessionAt(event.target.value)} /></label><label>Hafta sayısı<input type="number" min="1" max="52" value={weeks} onChange={(event) => setWeeks(event.target.value)} /></label><label>Konum<input value={location} onChange={(event) => setLocation(event.target.value)} /></label><label className="full">Açıklama<textarea value={description} onChange={(event) => setDescription(event.target.value)} /></label></div>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button type="button" className="button button-soft" onClick={() => setShowForm(false)}>Vazgeç</button><button className="button button-primary">Atölyeyi oluştur</button></div></form>}<div className="workshop-toolbar" role="group" aria-label="Atölye filtreleri"><div><b>{visibleWorkshops.length} program</b><span> · ortak özet ve kişisel sahiplik görünümü</span></div><div className="work-filters"><button className={filter === 'all' ? 'filter-active' : ''} onClick={() => setFilter('all')}>Tümü</button><button className={filter === 'mine' ? 'filter-active' : ''} onClick={() => setFilter('mine')}>Bana ait</button><button className={filter === 'archived' ? 'filter-active' : ''} onClick={() => setFilter('archived')}>Arşiv</button></div></div><div className="workshop-grid">{visibleWorkshops.map((workshop) => { const owner = workshop.ownerId === data.user.id; return <article className={`workshop-card ${owner ? 'owned' : ''}`} key={workshop.id} tabIndex={0} role="button" aria-label={`${workshop.title} detayını aç`} onClick={() => { void loadWorkshop(workshop); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void loadWorkshop(workshop); } }}><div className="workshop-top"><Pill tone={owner ? 'plum' : 'neutral'}>{owner ? 'Benim programım' : 'Ekip özeti'}</Pill><Pill tone={workshop.status === 'active' ? 'green' : 'yellow'}>{statusLabel[workshop.status] ?? workshop.status}</Pill></div><h2>{workshop.title}</h2><p>{owner ? workshop.description || 'Açıklama eklenmedi.' : 'Programın ortak özeti açık; öğrenci ayrıntıları gizli.'}</p><div className="workshop-meta"><span>{dayLabel(workshop.startsOn)}</span><span>{workshop.studentCount ?? 0}/{workshop.capacity} öğrenci</span><span>{workshop.sessionCount} oturum</span></div>{workshop.services?.length ? <div className="service-tags">{workshop.services.map((service) => <span key={service.code}>{service.name}</span>)}</div> : null}<div className="card-foot"><span>{workshop.ownerName}</span><span className="link-button" aria-hidden="true">Detayı aç</span></div></article>; })}</div>{!visibleWorkshops.length && <div className="panel"><Empty title="Atölye kaydı yok" text="İlk programını oluşturup öğrenci ve oturum akışını kur." action="Atölye oluştur" onClick={() => setShowForm(true)} /></div>}{selected && <div className="drawer-backdrop" onClick={() => { setSelected(null); navigate('workshops'); }}><aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="workshop-detail-title" onClick={(event) => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">ATÖLYE DETAYI</span><h2 id="workshop-detail-title">{selected.title}</h2></div><button className="icon-button" aria-label="Atölye detayını kapat" onClick={() => { setSelected(null); navigate('workshops'); }}><Icon name="close" size={16} /></button></div>{detail ? <><div className="scope-banner"><Icon name={detail.workshop.canManage ? 'check' : 'lock'} size={18} /><div><b>{detail.workshop.canManage ? 'Sahiplik görünümü' : 'Ekip görünümü'}</b><span>{detail.workshop.canManage ? 'Program, öğrenci, oturum ve planları yönetebilirsin.' : 'Program, oturum ritmi ve kapasite görünür; kişisel öğrenci verisi gizlidir.'}</span></div><Pill>{detail.workshop.canManage ? 'Düzenlenebilir' : 'Salt okunur'}</Pill></div><div className="drawer-section archive-panel" aria-live="polite" aria-busy={Boolean(archiveBusy)}><div className="section-title"><div><h3>Arşiv ve sürüm</h3><small>Sürüm {detail.workshop.version} · Arşivleme kaydı silinmez.</small></div><Pill tone={detail.workshop.status === 'archived' ? 'yellow' : 'green'}>{detail.workshop.status === 'archived' ? 'Arşiv' : 'Aktif'}</Pill></div><div className="form-actions"><span className="subtle">{archiveBusy ? archiveBusy === 'archive' ? 'Arşivleniyor…' : 'Geri alınıyor…' : ''}</span>{detail.workshop.canManage && detail.workshop.status !== 'archived' && <button type="button" className="button button-dark" disabled={Boolean(archiveBusy)} onClick={() => { void archiveWorkshop(); }}>Arşivle</button>}{detail.workshop.status === 'archived' && (detail.workshop.canManage || isWorkspaceAdmin(data.user, data.workspaceId)) && <button type="button" className="button button-primary" disabled={Boolean(archiveBusy)} onClick={() => { void restoreWorkshop(); }}>{archiveBusy === 'restore' ? 'Geri alınıyor…' : 'Arşivden geri al'}</button>}</div></div><div className="tab-list workshop-tabs" role="tablist" aria-label="Atölye yaşam döngüsü sekmeleri" aria-orientation="horizontal">{workshopTabs.map(([key, label]) => <button id={`workshop-tab-${key}-tab`} data-workshop-tab={key} key={key} role="tab" aria-selected={tab === key} aria-controls={`workshop-tab-${key}-panel`} tabIndex={tab === key ? 0 : -1} className={tab === key ? 'active' : ''} onKeyDown={(event) => handleTabKeyDown(event, workshopTabs, key, (next) => { void loadWorkshopTab(next); }, 'data-workshop-tab')} onClick={() => { void loadWorkshopTab(key); }}>{label}</button>)}</div><div id={`workshop-tab-${tab}-panel`} role="tabpanel" aria-labelledby={`workshop-tab-${tab}-tab`} tabIndex={0}>{renderTab()}</div></> : <div className="empty compact" role="status"><b>Atölye ayrıntıları yükleniyor…</b><span>Program sahibi ve güvenli görünürlük doğrulanıyor.</span></div>}{error && <div className="form-error" role="alert">{error}</div>}</aside></div>}</>;
}

export default function WorkspaceApp() {
  const [user, setUser] = useState<User | null>(null); const [data, setData] = useState<Data | null>(null); const [view, setView] = useState<View>('home'); const [openId, setOpenId] = useState<string | null>(null); const [notificationsOpen, setNotificationsOpen] = useState(false); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [authNotice, setAuthNotice] = useState('');
  function navigate(next: View, id?: string) {
    setView(next);
    setOpenId(id ?? null);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams();
      params.set('view', next);
      if (id) params.set('id', id);
      window.history.pushState({}, '', `${window.location.pathname}?${params.toString()}`);
    }
  }
  useEffect(() => {
    const syncLocation = () => {
      setView(viewFromLocation());
      setOpenId(new URLSearchParams(window.location.search).get('id'));
    };
    const onPopState = () => {
      syncLocation();
    };
    syncLocation();
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  async function loadWorkspace() { setLoading(true); try { const result = await api<Data>('/api/workspace'); setData(result); setUser(result.user); setError(''); setAuthNotice(''); } catch (caught) { if (caught instanceof ApiRequestError && caught.status === 401) { setUser(null); setData(null); setAuthNotice(caught.message); } else { setData(null); setError(caught instanceof Error ? caught.message : 'Çalışma alanı yüklenemedi'); } } finally { setLoading(false); } }
  useEffect(() => { const handleSessionExpired = () => { setUser(null); setData(null); setError(''); setAuthNotice('Oturumun sona erdi. Yeniden giriş yap.'); setLoading(false); }; window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired); return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired); }, []);
  useEffect(() => { const controller = new AbortController(); const timeout = window.setTimeout(() => controller.abort(), 10_000); fetch('/api/auth/me', { credentials: 'same-origin', headers: { accept: 'application/json' }, signal: controller.signal }).then(async (response) => { if (response.ok) { const result = await response.json() as { user: User }; setUser(result.user); await loadWorkspace(); } else setLoading(false); }).catch(() => setLoading(false)).finally(() => window.clearTimeout(timeout)); return () => { controller.abort(); window.clearTimeout(timeout); }; }, []);
  async function logout() { await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined); setUser(null); setData(null); setError(''); setAuthNotice(''); setLoading(false); }
  const handleLoggedIn = (nextUser: User) => { setAuthNotice(''); setUser(nextUser); void loadWorkspace(); };
  if (!user && !loading) return <Login onLoggedIn={handleLoggedIn} notice={authNotice} />;
  if (loading) return <div className="loading-screen" role="status" aria-live="polite" aria-busy="true"><Logo /><span>Çalışma alanı hazırlanıyor…</span></div>;
  if (!user) return <Login onLoggedIn={handleLoggedIn} notice={authNotice} />;
  if (!data) return <main className="loading-screen" role="alert" aria-live="assertive"><Logo /><b>Çalışma alanı yüklenemedi.</b><span>{error || 'Çalışma alanı verisi alınamadı.'}</span><button type="button" className="button button-soft" onClick={() => { void loadWorkspace(); }}>Yeniden dene</button></main>;
  const authenticatedUser = user;
  const content = view === 'home' ? <EnhancedHome data={data} navigate={navigate} />
    : view === 'works' ? <EnhancedWorks data={data} refresh={loadWorkspace} navigate={navigate} openId={openId} scope="all" />
    : view === 'my-work' ? <EnhancedWorks data={data} refresh={loadWorkspace} navigate={navigate} openId={openId} scope="mine" />
    : view === 'authors' ? <AuthorsModule data={data} navigate={navigate} />
    : view === 'tasks' ? <TasksModule navigate={navigate} />
    : view === 'calendar' ? <EnhancedCalendar data={data} refresh={loadWorkspace} navigate={navigate} />
    : view === 'shared-calendar' ? <EnhancedCalendar data={data} refresh={loadWorkspace} sharedOnly navigate={navigate} />
    : view === 'reports' ? <ReportsModule data={data} />
    : view === 'deliveries' ? <ApprovalsModule data={data} />
    : view === 'workshops' ? <EnhancedWorkshops data={data} refresh={loadWorkspace} navigate={navigate} openId={openId} />
    : view === 'messages' ? <MessagesModule data={data} />
    : view === 'help' ? <HelpModule data={data} />
    : view === 'announcements' ? <AnnouncementsModule data={data} />
    : view === 'library' ? <LibraryModule data={data} />
    : view === 'catalog' ? <CatalogModule data={data} refresh={loadWorkspace} />
    : view === 'team' ? <Team data={data} refresh={loadWorkspace} />
    : view === 'audit' ? <AuditCenter data={data} setView={(next) => navigate(next)} />
    : view === 'profile' ? <Profile data={data} refresh={loadWorkspace} />
    : view === 'earnings' ? <EarningsModule data={data} />
    : view === 'leave' ? <LeaveModule data={data} />
    : view === 'documents' ? <DocumentsModule />
    : view === 'notifications' ? <NotificationsModule navigate={navigate} />
    : view === 'settings' ? <Settings user={authenticatedUser} workspaceId={data.workspaceId} onLogout={logout} />
    : <OperationalModule data={data} navigate={navigate} title={({ tasks: 'Görevler', reports: 'Raporlar', deliveries: 'Teslim & onay', messages: 'Mesajlar', help: 'Yardım merkezi', announcements: 'Duyurular', library: 'Kurum kütüphanesi', earnings: 'Kazançlarım', leave: 'İzin & uygunluk', documents: 'Belgelerim', notifications: 'Bildirimler' } as Record<string, string>)[view] ?? 'Çalışma alanı'} eyebrow="OPERASYON MERKEZİ" description="Bu görünüm çalışma alanındaki kayıtları, rol sınırlarını ve ilgili operasyon ekranlarını tek yerde toplar." actions={[{ label: 'Eserler & işler', view: 'works' }, { label: 'Takvimim', view: 'calendar' }, { label: 'Atölyeler', view: 'workshops' }]} />;
  return <DialogProvider><EnhancedShell view={view} navigate={navigate} data={data} onLogout={logout} notificationsOpen={notificationsOpen} setNotificationsOpen={setNotificationsOpen}>{error ? <div className="global-error" role="alert" aria-live="assertive"><b>Veri yüklenemedi.</b><span>{error}</span><button className="button button-soft" onClick={loadWorkspace}>Yeniden dene</button></div> : content}</EnhancedShell></DialogProvider>;
}



