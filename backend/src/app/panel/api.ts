export const SESSION_EXPIRED = 'editorbakis:session-expired';

const MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: 'Oturumun kapandı. Yeniden giriş yap.',
  INSUFFICIENT_ROLE: 'Bu işlemi yalnız yönetici yapabilir.',
  INSUFFICIENT_PERMISSION: 'Bu işlem için yetkin yok.',
  VERSION_CONFLICT: 'Bu kayıt sen bakarken değişti. Sayfayı yenileyip yeniden dene.',
  VERSION_REQUIRED: 'Kayıt eski görünüyor. Sayfayı yenileyip yeniden dene.',
  DATABASE_MIGRATION_REQUIRED: 'Bu bölüm veritabanı güncellenince açılacak.',
  RATE_LIMITED: 'Çok sık denedin. Biraz bekleyip yeniden dene.',
  INVALID_CREDENTIALS: 'E-posta ya da şifre yanlış.',
  FORBIDDEN: 'Bu işlem için yetkin yok.',
  ADMIN_ROLE_LOCKED: 'Yönetici ve baş editör tek kişidir; bu rol değiştirilemez.',
  RECORD_NOT_FOUND: 'Kayıt bulunamadı. Başka bir yerde silinmiş olabilir; sayfayı yenile.',
  RECORD_TRASH_NOT_FOUND: 'Bu silinen kayıt artık listede yok.',
  RECORD_TRASH_CLOSED: 'Bu kayıt zaten geri alınmış ya da kalıcı silinmiş.',
  RECORD_RESTORE_PARENT_MISSING: 'Bu kaydın bağlı olduğu kayıt da silinmiş. Önce onu geri al.',
  RECORD_RESTORE_CONFLICT: 'Aynı bilgiyle yeni bir kayıt açılmış; eskisi geri alınamıyor.',
  FINANCE_ROOT_IMMUTABLE: 'Ana kasa silinemez. Altındaki kutuları silebilirsin.',
  AMOUNT_EXCEEDS_DUE: 'Tutar kalan borçtan fazla. Kalan tutarı kontrol et.',
  AUTHOR_ALREADY_EXISTS: 'Bu yazar zaten kayıtlı.',
  AUTHOR_ARCHIVED: 'Bu yazar arşivde. Önce arşivden çıkar.',
  CALENDAR_CONFLICT: 'Bu saatte takvimde başka bir kayıt var.',
  CALENDAR_TIME_CONFLICT: 'Bu saatte takvimde başka bir kayıt var.',
  CONSENT_ALREADY_EXISTS: 'Bu izin zaten kayıtlı. Listedeki kaydı güncelle.',
  CONSENT_POLICY_VERSION_INVALID: 'İzin metninin sürümünü yaz.',
  DUE_ON_PAST: 'Teslim tarihi geçmişte olamaz.',
  EDITOR_NOT_ACTIVE: 'Bu editörün hesabı etkin değil.',
  FINANCE_DUPLICATE: 'Bu kayıt zaten var.',
  FINANCE_MOVEMENT_APPEND_ONLY: 'Kayıtlı hareket değiştirilemez. Ters kayıtla düzelt.',
  INSTALLMENTS_TOTAL_MISMATCH: 'Taksitlerin toplamı anlaşma tutarını tutmuyor.',
  LEAVE_DATE_CONFLICT: 'Bu tarihlerde başka bir izin kaydı var.',
  PAID_AMOUNT_IMMUTABLE: 'Tutar, ödenmiş olan kısmın altına inemez. Ödeme varsa kayıt iptal edilemez.',
  PAID_INSTALLMENT_IMMUTABLE: 'Ödeme alınmış taksit değiştirilemez ve silinemez.',
  REPORT_ALREADY_EXISTS: 'Bu dönem için rapor zaten var.',
  REVISION_LIMIT_REACHED: 'Bu iş için revizyon hakkı doldu.',
  SESSION_CANCELLED: 'Bu oturum iptal edilmiş.',
  SESSION_INPUT_INVALID: 'Oturumun hafta, tarih ve saat bilgilerini kontrol et.',
  PLAN_WEEK_ALREADY_EXISTS: 'Bu hafta için plan zaten var. Başka bir hafta numarası seç.',
  SESSION_WEEK_ALREADY_EXISTS: 'Bu hafta için oturum zaten var. Başka bir hafta numarası seç.',
  SHARES_MISSING: 'Dağıtım oranları eksik. Önce havuz oranlarını gir.',
  STUDENT_WITHDRAWN: 'Bu katılımcı atölyeden ayrılmış.',
  TASK_ALREADY_OPEN: 'Bu iş için açık bir görev zaten var.',
  THREAD_ARCHIVED: 'Bu konuşma arşivlenmiş.',
  WEEKLY_PLAN_CLOSED: 'Bu haftanın planı kapatılmış.',
  WEEK_CLOSE_PREREQUISITE_MISSING: 'Haftayı kapatmadan önce plan, yoklama ve geri bildirimleri tamamla.',
  WORKSHOP_ARCHIVED: 'Bu atölye arşivde, değiştirilemez.',
  WORKSHOP_OWNER_REQUIRED: 'Bunu yalnız atölyenin sorumlusu yapabilir.',
  WORK_ARCHIVED: 'Bu eser arşivde, değiştirilemez.',
  WORK_HAS_OPEN_TASKS: 'Eserde açık görev var. Önce görevleri bitir ya da iptal et.',
  WORK_MESSAGES_FORBIDDEN: 'Bu eserde mesaj yazma yetkin yok.',
  WORK_OWNER_REQUIRED: 'Bunu yalnız eserin sorumlusu yapabilir.',
};

export class ApiError extends Error {
  constructor(public readonly code: string, public readonly status: number, public readonly details?: unknown) {
    super(MESSAGES[code] ?? (code.endsWith('VERSION_CONFLICT') ? MESSAGES.VERSION_CONFLICT! : status >= 500
      ? 'Sunucuda bir sorun oluştu. Biraz sonra yeniden dene.' : 'İşlem tamamlanamadı. Bilgileri kontrol edip yeniden dene.'));
    this.name = 'ApiError';
  }
}

/** Aynı kökene JSON isteği. Yazmalarda CSRF koruması sunucudaki köken denetimiyle sağlanır. */
export async function api<T>(path: string, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' = 'GET', body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: 'same-origin', signal: AbortSignal.timeout(20_000), headers: { accept: 'application/json', 'content-type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const response = await fetch(path, init);
  const parsed: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const failure = (parsed ?? {}) as { error?: unknown; details?: unknown };
    if (response.status === 401 && !path.startsWith('/api/auth/')) window.dispatchEvent(new Event(SESSION_EXPIRED));
    throw new ApiError(typeof failure.error === 'string' ? failure.error : 'REQUEST_FAILED', response.status, failure.details);
  }
  return parsed as T;
}

export const errorText = (caught: unknown): string => caught instanceof ApiError ? caught.message : 'Bağlantı kurulamadı. İnternetini kontrol edip yeniden dene.';
