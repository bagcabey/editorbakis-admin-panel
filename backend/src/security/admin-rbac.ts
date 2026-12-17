export type AdminSecurityScope = 'workspace' | 'platform';

export const ADMIN_SECURITY_ROLES = ['super_admin', 'security_admin', 'audit_reader'] as const;

export const ADMIN_SECURITY_PERMISSIONS = [
  'admin.security.read',
  'admin.users.read',
  'admin.roles.read',
  'admin.permissions.read',
  'admin.audit.read',
] as const;

export function parseAdminSecurityScope(value: string | null): AdminSecurityScope {
  if (!value || value === 'workspace') return 'workspace';
  if (value === 'platform') return 'platform';
  throw new Error('ADMIN_SECURITY_SCOPE_INVALID');
}

export function parseAdminSecurityLimit(value: string | null): number {
  if (!value) return 50;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100) throw new Error('ADMIN_SECURITY_LIMIT_INVALID');
  return parsed;
}
