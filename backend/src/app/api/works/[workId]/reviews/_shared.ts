import { ApiError, correlationId } from '../../../../../api-utils.js';

export const reviewStatuses = new Set(['requested', 'assigned', 'in_review', 'changes_requested', 'approved', 'waived']);

export function requestId(request: Request): string {
  return correlationId(request);
}

export function requireUuid(value: unknown, code = 'INVALID_ID'): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new ApiError(code, 400);
  }
  return value;
}

export function requireVersion(value: unknown): string {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^[0-9]+$/u.test(value) && value !== '0') return value;
  throw new ApiError('VERSION_REQUIRED', 428);
}

export function assertAllowedFields(body: Record<string, unknown>, allowed: string[]): void {
  const unknown = Object.keys(body).filter((field) => !allowed.includes(field));
  if (unknown.length > 0) throw new ApiError('UNKNOWN_FIELD', 400, { fields: unknown });
}

export function optionalDecisionNote(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') throw new ApiError('DECISION_NOTE_INVALID', 400);
  const note = value.trim();
  if (note.length > 4000) throw new ApiError('DECISION_NOTE_INVALID', 400);
  return note || null;
}

export function requireDecisionNote(value: unknown): string {
  const note = optionalDecisionNote(value);
  if (!note) throw new ApiError('DECISION_NOTE_REQUIRED', 400);
  return note;
}

export function transitionAllowed(from: string, to: string): boolean {
  const transitions: Record<string, string[]> = {
    requested: ['assigned', 'in_review', 'changes_requested'],
    assigned: ['in_review', 'changes_requested'],
    in_review: ['changes_requested', 'approved', 'waived'],
    changes_requested: [],
    approved: [],
    waived: [],
  };
  return transitions[from]?.includes(to) ?? false;
}
