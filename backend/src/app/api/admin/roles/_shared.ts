import { ApiError, errorResponse } from '../../../../api-utils.js';

export const roleStatuses = new Set(['active', 'archived']);
export const roleCodePattern = /^[a-z][a-z0-9_]{1,63}$/u;

export type CustomRole = {
  id: string;
  workspaceId: string;
  code: string;
  label: string;
  description: string | null;
  active: boolean;
  version: number;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  archivedBy: string | null;
  archivedAt: string | null;
  permissions: string[];
};

export type CustomPermission = {
  code: string;
  label: string;
  description: string;
};

export function roleSelectSql(): string {
  return `select r.id::text as id,
                 r.workspace_id::text as "workspaceId",
                 r.code,
                 r.label,
                 r.description,
                 r.active,
                 r.version,
                 r.created_by::text as "createdBy",
                 r.updated_by::text as "updatedBy",
                 r.created_at as "createdAt",
                 r.updated_at as "updatedAt",
                 r.archived_by::text as "archivedBy",
                 r.archived_at as "archivedAt",
                 coalesce(array_agg(rp.permission_code order by rp.permission_code)
                   filter (where rp.permission_code is not null), '{}') as permissions
            from public.workspace_custom_role r
            left join public.workspace_custom_role_permission rp on rp.role_id = r.id`;
}

export function safeRole(row: Record<string, unknown>): CustomRole {
  return {
    id: String(row.id),
    workspaceId: String(row.workspaceId),
    code: String(row.code),
    label: String(row.label),
    description: row.description === null || row.description === undefined ? null : String(row.description),
    active: Boolean(row.active),
    version: Number(row.version),
    createdBy: String(row.createdBy),
    updatedBy: String(row.updatedBy),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
    archivedBy: row.archivedBy === null || row.archivedBy === undefined ? null : String(row.archivedBy),
    archivedAt: row.archivedAt === null || row.archivedAt === undefined ? null : String(row.archivedAt),
    permissions: Array.isArray(row.permissions) ? row.permissions.map(String) : [],
  };
}

export function safePermission(row: Record<string, unknown>): CustomPermission {
  return { code: String(row.code), label: String(row.label), description: String(row.description) };
}

export function roleLabel(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError('CUSTOM_ROLE_LABEL_INVALID', 400);
  const normalized = value.trim();
  if (normalized.length < 2 || normalized.length > 120 || /[\u0000\r\n]/u.test(normalized)) {
    throw new ApiError('CUSTOM_ROLE_LABEL_INVALID', 400);
  }
  return normalized;
}

export function roleCode(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError('CUSTOM_ROLE_CODE_INVALID', 400);
  const normalized = value.trim().toLowerCase();
  if (!roleCodePattern.test(normalized) || ['admin', 'lead_editor', 'editor', 'coordinator'].includes(normalized)) {
    throw new ApiError('CUSTOM_ROLE_CODE_INVALID', 400);
  }
  return normalized;
}

export function roleDescription(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') throw new ApiError('CUSTOM_ROLE_DESCRIPTION_INVALID', 400);
  const normalized = value.trim();
  if (normalized.length > 2000 || /[\u0000\r\n]/u.test(normalized)) {
    throw new ApiError('CUSTOM_ROLE_DESCRIPTION_INVALID', 400);
  }
  return normalized || null;
}

export function parsePermissionCodes(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 50) throw new ApiError('CUSTOM_ROLE_PERMISSIONS_INVALID', 400);
  const codes = value.map((code) => {
    if (typeof code !== 'string' || !/^[a-z][a-z0-9_.]{1,95}$/u.test(code.trim())) {
      throw new ApiError('CUSTOM_ROLE_PERMISSION_INVALID', 400);
    }
    return code.trim().toLowerCase();
  });
  return [...new Set(codes)].sort();
}

export function roleErrorResponse(error: unknown): Response {
  const code = error && typeof error === 'object' ? (error as { code?: unknown }).code : undefined;
  if (code === '23505') return Response.json({ error: 'CUSTOM_ROLE_ALREADY_EXISTS' }, { status: 409 });
  if (code === '23503') return Response.json({ error: 'CUSTOM_ROLE_REFERENCE_INVALID' }, { status: 400 });
  if (code === '23514') return Response.json({ error: 'CUSTOM_ROLE_INPUT_INVALID' }, { status: 400 });
  return errorResponse(error);
}

export function noStoreHeaders(): HeadersInit {
  return { 'cache-control': 'no-store', vary: 'cookie' };
}
