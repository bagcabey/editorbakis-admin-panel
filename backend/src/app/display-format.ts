const DISPLAY_TIME_ZONE = 'Europe/Istanbul';

const enumLabels: Record<string, string> = {
  admin: 'Yönetici',
  lead_editor: 'Baş editör',
  editor: 'Editör',
  active: 'Aktif',
  inactive: 'Pasif',
  archived: 'Arşiv',
  pending: 'Bekliyor',
  approved: 'Onaylandı',
  paid: 'Ödendi',
  cancelled: 'İptal',
  rejected: 'Reddedildi',
  published: 'Yayında',
  draft: 'Taslak',
  open: 'Açık',
  in_progress: 'Devam ediyor',
  completed: 'Tamamlandı',
  confirmed: 'Kesinleşti',
  planned: 'Planlandı',
  accepted: 'Kabul edildi',
  awaiting_acceptance: 'Onay bekliyor',
  waiting_for_input: 'Bilgi bekliyor',
  waiting_on_client: 'Müşteri yanıtı bekleniyor',
  ready_for_review: 'İnceleme bekliyor',
  blocked: 'Bloklu',
  requested: 'Talep edildi',
  assigned: 'Atandı',
  in_review: 'İncelemede',
  changes_requested: 'Değişiklik istendi',
  passed: 'Geçti',
  failed: 'Başarısız',
  not_applicable: 'Uygulanamaz',
  sent: 'Gönderildi',
  read: 'Okundu',
  clean: 'Temiz',
  quarantined: 'Karantinada',
  personal: 'Kişisel',
  finance: 'Finansal',
  general: 'Genel',
  workflow: 'İş akışı',
  account: 'Hesap',
  privacy: 'Gizlilik',
  group: 'Grup',
  direct: 'Doğrudan',
  owner: 'Sahip',
  member: 'Üye',
  editorial: 'Editoryal',
  education: 'Eğitim',
  client_service: 'Editoryal hizmet',
  education_program: 'Eğitim programı',
  first_read: 'İlk okuma',
  'editorial.first_read': 'İlk okuma',
  'editorial.copy_edit': 'Kopya editörlüğü',
  'editorial.proofread': 'Son okuma',
  'editorial.publishing_prep': 'Yayına hazırlık',
  'editorial.developmental': 'Gelişimsel editörlük',
  'education.one_to_one': 'Birebir eğitim',
  'education.group_five': 'Küçük grup eğitimi',
  'qa.visual.fixture': 'Görsel QA bildirimi',
  work: 'İş',
  workshop: 'Atölye',
  meeting: 'Toplantı',
  delivery: 'Teslim',
  'blocked time': 'Bloklu zaman',
  resolved: 'Çözüldü',
  closed: 'Kapatıldı',
  started: 'Başlatıldı',
};

function asDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const raw = String(value).trim();
  const date = /^\d{4}-\d{2}-\d{2}$/u.test(raw)
    ? new Date(`${raw}T12:00:00`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateParts(value: string | number | Date | null | undefined) {
  const date = asDate(value);
  if (!date) return null;
  const parts = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: DISPLAY_TIME_ZONE }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return { day: Number(get('day')), month: get('month'), year: Number(get('year')) };
}

export function formatDate(value: string | number | Date | null | undefined): string {
  const date = asDate(value);
  return date ? new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: DISPLAY_TIME_ZONE }).format(date) : 'Tarih belirtilmedi';
}

export function formatDateTime(value: string | number | Date | null | undefined): string {
  const date = asDate(value);
  return date ? new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short', timeZone: DISPLAY_TIME_ZONE }).format(date) : 'Tarih belirtilmedi';
}

export function formatDateRange(start: string | number | Date | null | undefined, end: string | number | Date | null | undefined): string {
  const first = dateParts(start);
  const last = dateParts(end);
  if (!first && !last) return 'Tarih belirtilmedi';
  if (!first) return formatDate(end);
  if (!last) return formatDate(start);
  if (first.day === last.day && first.month === last.month && first.year === last.year) return `${first.day} ${first.month} ${first.year}`;
  if (first.month === last.month && first.year === last.year) return `${first.day}–${last.day} ${first.month} ${first.year}`;
  if (first.year === last.year) return `${first.day} ${first.month} – ${last.day} ${last.month} ${first.year}`;
  return `${first.day} ${first.month} ${first.year} – ${last.day} ${last.month} ${last.year}`;
}

export function labelEnum(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return 'Belirtilmedi';
  if (enumLabels[raw]) return enumLabels[raw];
  if (raw.includes('.')) return raw.split('.').map((part) => enumLabels[part] ?? part.replaceAll('_', ' ')).join(' · ');
  return raw.replaceAll('_', ' ');
}

export const DISPLAY_TIMEZONE = DISPLAY_TIME_ZONE;
