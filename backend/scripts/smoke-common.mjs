export const sensitiveResponseKeys = Object.freeze([
  'workspaceId',
  'assigneeId',
  'finance',
  'private_note',
  'student_sensitive',
]);

export const protectedSmokeRoutes = Object.freeze([
  '/api/workspace',
  '/api/works',
  '/api/team',
  '/api/tasks',
  '/api/calendar',
  '/api/workshops',
  '/api/authors',
  '/api/earnings',
  '/api/documents',
  '/api/admin/catalog',
  '/api/admin/records/work/00000000-0000-4000-8000-000000000000',
  '/api/admin/roles',
  '/api/admin/security',
  '/api/admin/trash',
  '/api/admin/view-as',
]);

export const requiredSecurityHeaders = Object.freeze([
  'content-security-policy',
  'strict-transport-security',
  'x-content-type-options',
  'referrer-policy',
]);

export function getSmokeUrl(env = process.env) {
  const value = env.EDITORBAKIS_SMOKE_URL?.trim();
  if (!value) throw new Error('EDITORBAKIS_SMOKE_URL_REQUIRED');
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('EDITORBAKIS_SMOKE_URL_INVALID');
  }
  if (url.protocol !== 'https:') throw new Error('EDITORBAKIS_SMOKE_URL_MUST_USE_HTTPS');
  return url;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

export function responseContainsSensitiveKey(text) {
  return sensitiveResponseKeys.find((key) => new RegExp(`"${escapeRegExp(key)}"`, 'u').test(text)) ?? null;
}

export function safeUnauthenticatedBody(body) {
  return body !== null
    && typeof body === 'object'
    && !Array.isArray(body)
    && Object.keys(body).length === 1
    && body.error === 'UNAUTHENTICATED';
}
