import { GENRES, STAGES, type GenreCode, type Role, type StageCode } from './types.js';

const ZONE = 'Europe/Istanbul';
export const todayIso = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date());
const noon = (day: string): Date => new Date(`${day.slice(0, 10)}T12:00:00Z`);
const valid = (date: Date): boolean => !Number.isNaN(date.getTime());
export const dayText = (day: string | null | undefined, withYear = false): string => day && valid(noon(day)) ? noon(day).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' as const } : {}), timeZone: 'UTC' }) : 'Tarih yok';
export const momentText = (iso: string | null | undefined): string => iso && valid(new Date(iso)) ? new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: ZONE }) : 'Tarih yok';
export const daysUntil = (day: string): number => Math.round((noon(day).getTime() - noon(todayIso()).getTime()) / 86_400_000);
export const dueText = (day: string): string => {
  const left = daysUntil(day);
  return left < 0 ? `${-left} gün gecikti` : left === 0 ? 'Bugün teslim' : left === 1 ? 'Yarın teslim' : `${dayText(day)} teslim`;
};
/** Kuruştan okunur lira: 1.250 TL, 1.250,50 TL */
export const money = (kurus: number): string => `${(kurus / 100).toLocaleString('tr-TR', { minimumFractionDigits: kurus % 100 ? 2 : 0, maximumFractionDigits: 2 })} TL`;
/** "1.250,50" ya da "1250" metnini kuruşa çevirir; geçersizse null. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/\s|TL|₺/giu, '');
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/u.test(clean)) return null;
  const [lira = '0', kurus = ''] = clean.replaceAll('.', '').split(',');
  const value = Number(lira) * 100 + Number(kurus.padEnd(2, '0') || '0');
  return Number.isSafeInteger(value) ? value : null;
}
export const genreName = (code: GenreCode | null): string => GENRES.find(([key]) => key === code)?.[1] ?? 'Tür belirtilmedi';
export const stageName = (code: StageCode): string => STAGES.find(([key]) => key === code)?.[1] ?? code;
export const roleName = (role: Role): string => role === 'admin' ? 'Yönetici' : role === 'lead_editor' ? 'Baş editör' : 'Editör';
export const initials = (name: string): string => name.trim().split(/\s+/u).map((part) => part[0] ?? '').slice(0, 2).join('').toLocaleUpperCase('tr-TR');
const COLORS = ['#a23b4a', '#37687d', '#8a5a12', '#2f4a3c', '#5a4a86', '#b0522f', '#7a3f74', '#0f6b70', '#94501a', '#3f5a9c'];
/** Aynı kayda her zaman aynı kapak ya da kişi rengi. */
export const colorOf = (id: string): string => COLORS[[...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7) % COLORS.length]!;
