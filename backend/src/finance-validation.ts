import { ApiError } from './api-utils.js';
import { istanbulToday } from './istanbul-date.js';

export const FINANCE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
export const FINANCE_DATE = /^\d{4}-\d{2}-\d{2}$/u;
export const FINANCE_IDEMPOTENCY = /^[A-Za-z0-9._:-]{8,240}$/u;

export function allowedFields(body: Record<string, unknown>, fields: string[]): void {
  const unknown = Object.keys(body).filter((field) => !fields.includes(field));
  if (unknown.length) throw new ApiError('FINANCE_FIELDS_INVALID', 400, { fields: unknown });
}

export function requiredUuid(value: unknown, code: string): string {
  if (typeof value !== 'string' || !FINANCE_UUID.test(value)) throw new ApiError(code, 400);
  return value;
}

export function optionalUuid(value: unknown, code: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requiredUuid(value, code);
}

export function requiredDate(value: unknown, code: string): string {
  if (typeof value !== 'string' || !FINANCE_DATE.test(value)) throw new ApiError(code, 400);
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    throw new ApiError(code, 400);
  }
  return value;
}

export function optionalDate(value: unknown, code: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requiredDate(value, code);
}

export function requiredAmount(value: unknown, code: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) throw new ApiError(code, 400);
  return value;
}

export function optionalAmount(value: unknown, code: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  return requiredAmount(value, code);
}

export function requiredNonNegativeAmount(value: unknown, code: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new ApiError(code, 400);
  return value;
}

export function requiredText(value: unknown, code: string, maxLength: number): string {
  if (typeof value !== 'string') throw new ApiError(code, 400);
  const text = value.trim();
  if (!text || text.length > maxLength || /[\u0000\r\n]/u.test(text)) throw new ApiError(code, 400);
  return text;
}

export function optionalText(value: unknown, code: string, maxLength: number): string {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || value.trim().length > maxLength || /[\u0000\r\n]/u.test(value)) {
    throw new ApiError(code, 400);
  }
  return value.trim();
}

export function requiredVersion(request: Request, body: Record<string, unknown>): number {
  const header = request.headers.get('if-match')?.trim().replace(/^W\//u, '').replace(/^"|"$/gu, '');
  const value = body.version ?? header;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new ApiError('VERSION_REQUIRED', 428);
  }
  return value;
}

export function requiredIdempotency(value: unknown): string {
  if (typeof value !== 'string' || !FINANCE_IDEMPOTENCY.test(value.trim())) {
    throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
  }
  return value.trim();
}

export function monthRange(value: string): string {
  return `${value.slice(0, 7)}-01`;
}

export function defaultFinanceRange(): { from: string; to: string } {
  const today = istanbulToday();
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

export function rangeFromSearchParams(search: URLSearchParams): { from: string; to: string } {
  const defaults = defaultFinanceRange();
  const from = requiredDate(search.get('from') ?? defaults.from, 'FINANCE_FROM_INVALID');
  const to = requiredDate(search.get('to') ?? defaults.to, 'FINANCE_TO_INVALID');
  if (from > to) throw new ApiError('FINANCE_RANGE_INVALID', 400);
  return { from, to };
}

export function safeSlug(value: string): string {
  const transliterated = value
    .replaceAll('ç', 'c').replaceAll('Ç', 'C')
    .replaceAll('ğ', 'g').replaceAll('Ğ', 'G')
    .replaceAll('ı', 'i').replaceAll('İ', 'I')
    .replaceAll('ö', 'o').replaceAll('Ö', 'O')
    .replaceAll('ş', 's').replaceAll('Ş', 'S')
    .replaceAll('ü', 'u').replaceAll('Ü', 'U')
    .normalize('NFKD').replaceAll(/[^\p{ASCII}]/gu, '');
  return transliterated.toLowerCase().replaceAll(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 70) || 'kalem';
}

export function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'private, no-store', vary: 'Cookie' },
  });
}

export function signedMovementAmount(row: { reverses_id?: unknown; amount_kurus?: unknown }): number {
  const amount = Number(row.amount_kurus ?? 0);
  return row.reverses_id ? -amount : amount;
}

export function pgFinanceError(error: unknown): never {
  const message = error instanceof Error ? error.message : '';
  if (message === 'AMOUNT_EXCEEDS_DUE') throw new ApiError('AMOUNT_EXCEEDS_DUE', 409);
  if (message === 'FINANCE_INSTALLMENTS_TOTAL_MISMATCH') throw new ApiError('INSTALLMENTS_TOTAL_MISMATCH', 400);
  if (message === 'FINANCE_NODE_CYCLE') throw new ApiError('FINANCE_NODE_CYCLE', 400);
  if (message === 'FINANCE_ROOT_IMMUTABLE') throw new ApiError('FINANCE_ROOT_IMMUTABLE', 400);
  if (message === 'FINANCE_MOVEMENT_APPEND_ONLY') throw new ApiError('FINANCE_MOVEMENT_APPEND_ONLY', 409);
  if (message === 'FINANCE_PAYABLE_HAS_PAYMENT' || message === 'FINANCE_PAYABLE_CANCELLED') throw new ApiError(message, 409);
  if (message.startsWith('FINANCE_')) throw new ApiError(message, 400);
  const pgCode = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  if (pgCode === '23505') throw new ApiError('FINANCE_DUPLICATE', 409);
  throw error;
}

