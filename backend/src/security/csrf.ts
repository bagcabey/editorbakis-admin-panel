const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export class CsrfError extends Error {
  readonly code: string;

  constructor(code: string) {
    // api-utils maps NOT_ALLOWED failures to a 403 without importing this
    // security module, while `code` keeps the precise reason available to
    // callers and contract tests.
    super(`CSRF_REQUEST_NOT_ALLOWED:${code}`);
    this.name = 'CsrfError';
    this.code = code;
  }
}

function originOf(value: string, code: string): string {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error(code);
    return parsed.origin;
  } catch {
    throw new CsrfError(code);
  }
}

/**
 * State-changing cookie requests must carry an origin (or a same-origin
 * referer) matching the explicitly configured application origin.  Missing
 * configuration and missing provenance are deliberately rejected.
 */
export function assertSameOrigin(
  request: Request,
  expectedOrigin = process.env.EDITORBAKIS_APP_ORIGIN ?? process.env.EDITORBAKIS_PUBLIC_URL,
): void {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return;
  if (!expectedOrigin?.trim()) throw new CsrfError('CSRF_ORIGIN_NOT_CONFIGURED');

  const expected = originOf(expectedOrigin.trim(), 'CSRF_EXPECTED_ORIGIN_INVALID');
  if (request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
    throw new CsrfError('CSRF_CROSS_SITE');
  }

  const originHeader = request.headers.get('origin')?.trim();
  if (originHeader) {
    if (originHeader === 'null' || originOf(originHeader, 'CSRF_ORIGIN_INVALID') !== expected) {
      throw new CsrfError('CSRF_ORIGIN_MISMATCH');
    }
    return;
  }

  const referer = request.headers.get('referer')?.trim();
  if (referer && originOf(referer, 'CSRF_REFERER_INVALID') === expected) return;
  throw new CsrfError('CSRF_PROVENANCE_REQUIRED');
}
