import { ApiError, errorResponse } from '../../../../api-utils.js';

export const recordHeaders = { 'cache-control': 'no-store', vary: 'cookie' };

const STATUS: Record<string, number> = {
  RECORD_KIND_INVALID: 400,
  RECORD_NOT_FOUND: 404,
  RECORD_TRASH_NOT_FOUND: 404,
  RECORD_TRASH_CLOSED: 409,
  RECORD_RESTORE_PARENT_MISSING: 409,
  RECORD_RESTORE_CONFLICT: 409,
  FINANCE_ROOT_IMMUTABLE: 409,
  ADMIN_ROLE_LOCKED: 403,
};

/** Veritabanı işlevlerinin anlamlı hata kodlarını HTTP durumuna çevirir. */
export function recordErrorResponse(error: unknown): Response {
  const status = error instanceof Error ? STATUS[error.message] : undefined;
  return errorResponse(status ? new ApiError((error as Error).message, status) : error);
}
