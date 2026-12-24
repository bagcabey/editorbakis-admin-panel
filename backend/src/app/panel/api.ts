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
