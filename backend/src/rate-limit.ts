import { createHash } from 'node:crypto';
import { trustedQuery } from './db.js';

const LOGIN_IP_LIMIT = 30;
const LOGIN_ACCOUNT_LIMIT = 12;
const LOGIN_WINDOW_SECONDS = 5 * 60;

export function rateLimitBucketKey(namespace: string, value: string): string {
  if (!namespace.trim() || !value.trim()) throw new Error('RATE_LIMIT_KEY_REQUIRED');
  return createHash('sha256').update(`${namespace.trim()}\0${value.trim()}`, 'utf8').digest('hex');
}

export async function consumeRateLimit(
  namespace: string,
  value: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  if (!Number.isInteger(limit) || limit < 1 || !Number.isInteger(windowSeconds) || windowSeconds < 1) {
    throw new Error('RATE_LIMIT_ARGUMENTS_INVALID');
  }
  const bucketKey = rateLimitBucketKey(namespace, value);
  const result = await trustedQuery<{ allowed: boolean }>(
    'select eb_security.consume_rate_limit($1, $2, $3) as allowed',
    [bucketKey, limit, windowSeconds],
  );
  return result.rows[0]?.allowed === true;
}

function firstForwardedValue(value: string | null): string {
  return value?.split(',')[0]?.trim() ?? '';
}

/**
 * The edge is the only trusted source for these headers.  We never persist the
 * raw address; consumeRateLimit hashes the value before it reaches Postgres.
 * Unknown addresses share a conservative bucket instead of bypassing limits.
 */
export function requestNetworkKey(request: Request): string {
  const candidates = [
    request.headers.get('x-vercel-forwarded-for'),
    request.headers.get('x-forwarded-for'),
    request.headers.get('x-real-ip'),
    request.headers.get('cf-connecting-ip'),
  ];
  const value = candidates.map(firstForwardedValue).find((candidate) => candidate.length > 0) ?? 'unknown';
  return value.slice(0, 128);
}

/**
 * Login is protected by both network and account buckets.  The account bucket
 * prevents an attacker rotating IPs from repeatedly locking one editor, while
 * the network bucket prevents credential spraying from one edge address.
 */
export async function consumeLoginRateLimits(request: Request, normalizedEmail: string): Promise<boolean> {
  const [ipAllowed, accountAllowed] = await Promise.all([
    consumeRateLimit('auth.login.ip', requestNetworkKey(request), LOGIN_IP_LIMIT, LOGIN_WINDOW_SECONDS),
    consumeRateLimit('auth.login.account', normalizedEmail, LOGIN_ACCOUNT_LIMIT, LOGIN_WINDOW_SECONDS),
  ]);
  return ipAllowed && accountAllowed;
}
