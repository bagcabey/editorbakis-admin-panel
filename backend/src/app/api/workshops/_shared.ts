import { ApiError, correlationId } from '../../../api-utils.js';

export const workshopKinds = new Set(['child', 'adult', 'one_to_one']);
export const sessionStatuses = new Set(['planned', 'ready', 'in_progress', 'completed', 'cancelled']);
export const planStatuses = new Set(['planned', 'in_progress', 'closed']);
export const calendarKinds = new Set(['work', 'workshop', 'meeting', 'delivery', 'blocked']);
export const busyCalendarKinds = ['work', 'workshop', 'meeting', 'delivery'];

export function assertSessionStatusTransition(current: string, next: string): void {
  if (current === next) return;
  const allowed: Record<string, string[]> = {
    planned: ['ready', 'in_progress', 'cancelled'],
    ready: ['in_progress', 'cancelled'],
    in_progress: ['completed', 'cancelled'],
    completed: [],
    cancelled: [],
  };
  if (!allowed[current]?.includes(next)) throw new ApiError('SESSION_STATUS_TRANSITION_INVALID', 409);
}

export function requestId(request: Request): string {
  return correlationId(request);
}

export function requireUuid(value: unknown, code = 'INVALID_ID'): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new ApiError(code, 400);
  }
  return value;
}

export function optionalUuid(value: unknown, code = 'INVALID_ID'): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requireUuid(value, code);
}

export function requireVersion(value: unknown): string {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^[0-9]+$/.test(value) && value !== '0') return value;
  throw new ApiError('VERSION_REQUIRED', 428);
}

export function requireIanaTimezone(value: unknown): string {
  if (typeof value !== 'string' || (value !== 'UTC' && !value.includes('/'))) throw new ApiError('TIMEZONE_INVALID', 400);
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
  } catch {
    throw new ApiError('TIMEZONE_INVALID', 400);
  }
  return value;
}

export function requireWindow(startsAt: unknown, endsAt: unknown): { startsAt: string; endsAt: string } {
  if (typeof startsAt !== 'string' || typeof endsAt !== 'string') throw new ApiError('TIME_RANGE_INVALID', 400);
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new ApiError('TIME_RANGE_INVALID', 400);
  return { startsAt, endsAt };
}

export function assertAllowedFields(body: Record<string, unknown>, allowed: string[], code = 'UNKNOWN_FIELD'): void {
  const unknown = Object.keys(body).filter((field) => !allowed.includes(field));
  if (unknown.length > 0) throw new ApiError(code, 400, { fields: unknown });
}

export function overlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return Date.parse(startA) < Date.parse(endB) && Date.parse(startB) < Date.parse(endA);
}

export function parseRequestBodyVersion(body: Record<string, unknown>): string {
  return requireVersion(body.version);
}

/**
 * Nested workshop writes must not be able to mutate records after the parent
 * cohort has been archived. Reads intentionally do not use this guard.
 */
export function assertWorkshopNotArchived(status: unknown): void {
  if (status === 'archived') throw new ApiError('WORKSHOP_ARCHIVED', 409);
}

export function safeOwnerId(ownerId: string, userId: string): string | null {
  return ownerId === userId ? ownerId : null;
}
