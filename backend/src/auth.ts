import { createHash, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from 'node:crypto';
import { trustedQuery, withTrustedTransaction } from './db.js';
import { consumeLoginRateLimits, consumeRateLimit, requestNetworkKey } from './rate-limit.js';
import { assertSameOrigin } from './security/csrf.js';
import type { Membership, Session, WorkspaceRole } from './types.js';

const SESSION_COOKIE = 'eb_session';
const SESSION_TTL_DAYS = 30;
const FAILED_LOGIN_LIMIT = 5;
const LOCKOUT_MINUTES = 15;
const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 128;
const MAX_EMAIL_LENGTH = 320;
const MAX_DISPLAY_NAME_LENGTH = 120;
const MAX_INVITE_TOKEN_LENGTH = 512;
const BOOTSTRAP_LOCK_KEY = 1_987_325_076;
const EMAIL_LOCK_PREFIX = 'editorbakis.auth.email:';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/u;

function deriveKey(password: string, salt: Buffer, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    nodeScrypt(password, salt, keyLength, { N: 16_384, r: 8, p: 1 }, (error, derived) => {
      if (error) reject(error);
      else resolve(derived as Buffer);
    });
  });
}

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  status: string;
  memberships: Membership[];
};

export type AuthContext = Session & { user: AuthUser };

export type InvitationRegistration = {
  userId: string;
  workspaceId: string;
  role: WorkspaceRole;
  customRoleId: string | null;
};

function authError(code: string): Error {
  return new Error(code);
}

export function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function isValidEmail(email: string): boolean {
  return email.length > 0 && email.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(email);
}

export function isValidPassword(password: unknown): password is string {
  return typeof password === 'string'
    && password.length >= MIN_PASSWORD_LENGTH
    && password.length <= MAX_PASSWORD_LENGTH
    && !/[\u0000\r\n]/u.test(password);
}

function validateDisplayName(value: unknown): string {
  const displayName = typeof value === 'string' ? value.trim() : '';
  if (!displayName || displayName.length > MAX_DISPLAY_NAME_LENGTH || /[\u0000\r\n]/u.test(displayName)) {
    throw authError('INVALID_DISPLAY_NAME');
  }
  return displayName;
}

function assertPassword(password: unknown, code = 'PASSWORD_POLICY_INVALID'): asserts password is string {
  if (!isValidPassword(password)) throw authError(code);
}

function secretsEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export function getSessionCookieName(): string {
  return SESSION_COOKIE;
}

export async function hashPassword(password: string): Promise<string> {
  assertPassword(password);
  const salt = randomBytes(16);
  const derived = await deriveKey(password, salt, 64);
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  if (typeof password !== 'string' || typeof encoded !== 'string') return false;
  const parts = encoded.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const saltEncoded = parts[1] ?? '';
  const expectedEncoded = parts[2] ?? '';
  if (!BASE64URL_PATTERN.test(saltEncoded) || !BASE64URL_PATTERN.test(expectedEncoded)) return false;
  try {
    const salt = Buffer.from(saltEncoded, 'base64url');
    const expected = Buffer.from(expectedEncoded, 'base64url');
    if (salt.length !== 16 || expected.length !== 64) return false;
    const actual = await deriveKey(password, salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function hashOpaqueToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get('cookie') ?? '';
  for (const part of raw.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    if (key === name) return part.slice(separator + 1).trim() || null;
  }
  return null;
}

function mapMemberships(rows: Array<{ user_id: string; workspace_id: string; role: WorkspaceRole; custom_role_id: string | null }>): Membership[] {
  return rows.map((row) => ({ userId: row.user_id, workspaceId: row.workspace_id, role: row.role, customRoleId: row.custom_role_id }));
}

function buildContext(
  user: { id: string; email: string; display_name: string; status: string },
  memberships: Membership[],
): AuthContext {
  return {
    userId: user.id,
    memberships,
    user: {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      status: user.status,
      memberships,
    },
  };
}

export async function authenticateRequest(request: Request): Promise<AuthContext | null> {
  // Every state-changing route enters through this shared authentication
  // boundary. GET/HEAD/OPTIONS are intentionally no-ops in assertSameOrigin.
  assertSameOrigin(request);
  const token = readCookie(request, SESSION_COOKIE);
  if (!token || token.length > MAX_INVITE_TOKEN_LENGTH) return null;
  const tokenDigest = hashOpaqueToken(token);
  const result = await trustedQuery<{
    user_id: string;
    email: string;
    display_name: string;
    user_status: string;
    workspace_id: string;
    role: WorkspaceRole;
    custom_role_id: string | null;
  }>(
    `
      select au.id::text as user_id, au.email, au.display_name, au.status::text as user_status,
             wm.workspace_id::text as workspace_id, wm.role::text as role,
             wm.custom_role_id::text as custom_role_id
      from auth_session s
      join app_user au on au.id = s.user_id
      join workspace_membership wm on wm.user_id = au.id
      where s.token_hash = $1
        and s.revoked_at is null
        and s.expires_at > now()
        and au.status = 'active'
        and wm.membership_status = 'active'
      order by wm.created_at asc, wm.id asc
    `,
    [tokenDigest],
  );
  if (result.rows.length === 0) return null;
  const first = result.rows[0]!;
  const memberships = mapMemberships(result.rows);
  void trustedQuery('update auth_session set last_seen_at = now() where token_hash = $1 and revoked_at is null', [tokenDigest]).catch(() => undefined);
  return buildContext(
    { id: first.user_id, email: first.email, display_name: first.display_name, status: first.user_status },
    memberships,
  );
}

export function hasRole(context: AuthContext, workspaceId: string, roles: WorkspaceRole[]): boolean {
  return context.memberships.some((membership) => membership.workspaceId === workspaceId && roles.includes(membership.role));
}

type LoginOutcome =
  | { kind: 'invalid' }
  | { kind: 'locked' }
  | { kind: 'success'; token: string; context: AuthContext };

export async function login(emailInput: unknown, passwordInput: unknown, request: Request): Promise<{ context: AuthContext; token: string }> {
  const email = normalizeEmail(emailInput);
  const password = typeof passwordInput === 'string' ? passwordInput : '';
  if (!isValidEmail(email) || password.length > MAX_PASSWORD_LENGTH) throw authError('INVALID_CREDENTIALS');

  let allowed: boolean;
  try {
    allowed = await consumeLoginRateLimits(request, email);
  } catch {
    // A missing/unavailable security table must never become a login bypass.
    throw authError('LOGIN_RATE_LIMIT_UNAVAILABLE');
  }
  if (!allowed) throw authError('LOGIN_RATE_LIMITED');

  const outcome = await withTrustedTransaction<LoginOutcome>(async (client) => {
    await client.query('select pg_advisory_xact_lock(hashtext($1))', [`${EMAIL_LOCK_PREFIX}${email}`]);
    const userResult = await client.query<{
      id: string;
      email: string;
      display_name: string;
      status: string;
      password_hash: string | null;
      locked_until: Date | null;
    }>(
      'select id::text, email, display_name, status::text, password_hash, locked_until from app_user where lower(email) = $1 order by created_at asc, id asc limit 1 for update',
      [email],
    );
    const user = userResult.rows[0];
    if (!user || user.status !== 'active' || !user.password_hash) return { kind: 'invalid' };
    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) return { kind: 'locked' };

    if (!(await verifyPassword(password, user.password_hash))) {
      await client.query(
        `update app_user
         set failed_login_count = failed_login_count + 1,
             locked_until = case
               when failed_login_count + 1 >= $2 then now() + ($3 * interval '1 minute')
               else locked_until
             end,
             updated_at = now()
         where id = $1::uuid`,
        [user.id, FAILED_LOGIN_LIMIT, LOCKOUT_MINUTES],
      );
      return { kind: 'invalid' };
    }

    const token = randomBytes(32).toString('base64url');
    const clientIp = (request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? '').split(',')[0]?.trim() ?? '';
    const userAgent = request.headers.get('user-agent')?.slice(0, 512) ?? '';
    await client.query(
      `update app_user
       set failed_login_count = 0, locked_until = null, last_login_at = now(), updated_at = now()
       where id = $1::uuid`,
      [user.id],
    );
    await client.query(
      `delete from auth_session
       where user_id = $1::uuid and (expires_at <= now() or revoked_at is not null)`,
      [user.id],
    );
    await client.query(
      `insert into auth_session (user_id, token_hash, expires_at, ip_hash, user_agent_hash)
       values ($1::uuid, $2, now() + ($3 * interval '1 day'), $4, $5)`,
      [user.id, hashOpaqueToken(token), SESSION_TTL_DAYS, clientIp ? hashOpaqueToken(clientIp) : null, userAgent ? hashOpaqueToken(userAgent) : null],
    );
    const membershipResult = await client.query<{ user_id: string; workspace_id: string; role: WorkspaceRole; custom_role_id: string | null }>(
      `select user_id::text, workspace_id::text, role::text,
              custom_role_id::text as custom_role_id
         from workspace_membership
        where user_id = $1::uuid and membership_status = 'active'
        order by created_at asc, id asc`,
      [user.id],
    );
    const memberships = mapMemberships(membershipResult.rows);
    return {
      kind: 'success',
      token,
      context: buildContext(
        { id: user.id, email: user.email, display_name: user.display_name, status: user.status },
        memberships,
      ),
    };
  });

  if (outcome.kind === 'locked') throw authError('ACCOUNT_TEMPORARILY_LOCKED');
  if (outcome.kind === 'invalid') throw authError('INVALID_CREDENTIALS');
  return { token: outcome.token, context: outcome.context };
}

export async function logout(request: Request): Promise<void> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token || token.length > MAX_INVITE_TOKEN_LENGTH) return;
  await trustedQuery(
    'update auth_session set revoked_at = coalesce(revoked_at, now()) where token_hash = $1 and revoked_at is null',
    [hashOpaqueToken(token)],
  );
}

function secureCookieSuffix(): string {
  return process.env.NODE_ENV === 'production' || process.env.EDITORBAKIS_COOKIE_SECURE === '1' ? '; Secure' : '';
}

export function setSessionCookie(response: Response, token: string): Response {
  if (!BASE64URL_PATTERN.test(token) || token.length < 32 || token.length > MAX_INVITE_TOKEN_LENGTH) {
    throw authError('SESSION_TOKEN_INVALID');
  }
  response.headers.set(
    'set-cookie',
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_DAYS * 86400}; Priority=High${secureCookieSuffix()}`,
  );
  response.headers.set('cache-control', 'no-store');
  return response;
}

export function clearSessionCookie(response: Response): Response {
  response.headers.set(
    'set-cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Priority=High${secureCookieSuffix()}`,
  );
  response.headers.set('cache-control', 'no-store');
  return response;
}

export async function bootstrapUser(input: { setupKey: unknown; email: unknown; password: unknown; displayName: unknown }): Promise<{ userId: string; workspaceId: string }> {
  const configuredKey = process.env.EDITORBAKIS_BOOTSTRAP_KEY ?? '';
  if (!configuredKey || typeof input.setupKey !== 'string' || !secretsEqual(input.setupKey, configuredKey)) {
    throw authError('BOOTSTRAP_NOT_ALLOWED');
  }
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email) || !isValidPassword(input.password)) throw authError('INVALID_BOOTSTRAP_INPUT');
  const displayName = validateDisplayName(input.displayName);
  const passwordHash = await hashPassword(input.password);

  return withTrustedTransaction(async (client) => {
    await client.query('select pg_advisory_xact_lock($1)', [BOOTSTRAP_LOCK_KEY]);
    const count = await client.query<{ count: string }>('select count(*)::text as count from app_user');
    if (Number(count.rows[0]?.count ?? '0') > 0) throw authError('BOOTSTRAP_ALREADY_COMPLETE');
    const workspace = await client.query<{ id: string }>(`insert into workspace (name) values ('Editör Bakış') returning id::text`);
    const workspaceId = workspace.rows[0]!.id;
    const user = await client.query<{ id: string }>(
      `insert into app_user (external_subject, display_name, email, status, password_hash, password_updated_at)
       values ($1, $2, $3, 'active', $4, now()) returning id::text`,
      [`password:${email}`, displayName, email, passwordHash],
    );
    const userId = user.rows[0]!.id;
    await client.query(
      `insert into workspace_membership (workspace_id, user_id, role) values ($1::uuid, $2::uuid, 'admin')`,
      [workspaceId, userId],
    );
    await client.query(
      `insert into editor_profile (workspace_id, user_id, display_name, timezone) values ($1::uuid, $2::uuid, $3, 'Europe/Istanbul')`,
      [workspaceId, userId, displayName],
    );
    return { userId, workspaceId };
  });
}

export async function registerWithInvitation(input: {
  inviteToken: unknown;
  email: unknown;
  password: unknown;
  displayName: unknown;
}): Promise<InvitationRegistration> {
  const inviteToken = typeof input.inviteToken === 'string' ? input.inviteToken.trim() : '';
  const email = normalizeEmail(input.email);
  if (!inviteToken || inviteToken.length > MAX_INVITE_TOKEN_LENGTH || !isValidEmail(email) || !isValidPassword(input.password)) {
    throw authError('REGISTRATION_INPUT_INVALID');
  }
  const displayName = validateDisplayName(input.displayName);
  const passwordHash = await hashPassword(input.password);
  const inviteDigest = hashOpaqueToken(inviteToken);

  return withTrustedTransaction(async (client) => {
    await client.query('select pg_advisory_xact_lock(hashtext($1))', [`${EMAIL_LOCK_PREFIX}${email}`]);
    const invitation = await client.query<{
      id: string;
      workspace_id: string;
      role: WorkspaceRole;
      custom_role_id: string | null;
      custom_role_code: string | null;
      custom_role_active: boolean | null;
    }>(
      `select wi.id::text, wi.workspace_id::text, wi.role::text,
              wi.custom_role_id::text as custom_role_id,
              cr.code as custom_role_code,
              cr.active as custom_role_active
       from workspace_invitation wi
       left join workspace_custom_role cr
         on cr.id = wi.custom_role_id
        and cr.workspace_id = wi.workspace_id
       where wi.token_hash = $1
         and lower(wi.email) = $2
         and wi.accepted_at is null
         and wi.cancelled_at is null
         and wi.expires_at > now()
       for update of wi`,
      [inviteDigest, email],
    );
    const invitationRow = invitation.rows[0];
    if (!invitationRow) throw authError('INVITATION_INVALID_OR_EXPIRED');
    if (invitationRow.role !== 'editor' && invitationRow.role !== 'lead_editor') {
      throw authError('INVITATION_ROLE_INVALID');
    }
    if (invitationRow.custom_role_id && (!invitationRow.custom_role_active || !invitationRow.custom_role_code)) {
      throw authError('INVITATION_CUSTOM_ROLE_UNAVAILABLE');
    }

    const existing = await client.query('select id from app_user where lower(email) = $1 limit 1', [email]);
    if (existing.rows[0]) throw authError('EMAIL_ALREADY_EXISTS');

    const accepted = await client.query(
      `update workspace_invitation
       set accepted_at = now()
       where id = $1::uuid and accepted_at is null and cancelled_at is null and expires_at > now()
       returning id`,
      [invitationRow.id],
    );
    if (accepted.rowCount !== 1) throw authError('INVITATION_INVALID_OR_EXPIRED');

    const user = await client.query<{ id: string }>(
      `insert into app_user (external_subject, display_name, email, status, password_hash, password_updated_at)
       values ($1, $2, $3, 'active', $4, now()) returning id::text`,
      [`password:${email}`, displayName, email, passwordHash],
    );
    const userId = user.rows[0]!.id;
    try {
      await client.query(
        `insert into workspace_membership (workspace_id, user_id, role, custom_role_id)
         values ($1::uuid, $2::uuid, $3::workspace_role, $4::uuid)`,
        [invitationRow.workspace_id, userId, invitationRow.role, invitationRow.custom_role_id],
      );
    } catch (error) {
      const code = error && typeof error === 'object' ? (error as { code?: unknown }).code : undefined;
      const constraint = error && typeof error === 'object' ? (error as { constraint?: unknown }).constraint : undefined;
      if (code === '23505' && (constraint === 'workspace_membership_one_active_lead_editor' || constraint === 'workspace_invitation_one_pending_lead_editor')) {
        throw authError('LEAD_EDITOR_SLOT_UNAVAILABLE');
      }
      throw error;
    }
    await client.query(
      `insert into editor_profile (workspace_id, user_id, display_name, timezone) values ($1::uuid, $2::uuid, $3, 'Europe/Istanbul')`,
      [invitationRow.workspace_id, userId, displayName],
    );
    return { userId, workspaceId: invitationRow.workspace_id, role: invitationRow.role, customRoleId: invitationRow.custom_role_id };
  });
}

export type InvitationInspection =
  | { status: 'valid'; email: string; role: WorkspaceRole; expiresAt: string }
  | { status: 'used' | 'expired' | 'cancelled' | 'unavailable' | 'unknown' };

/**
 * Read-only lookup behind the one-time sign-up screen.  It never consumes the
 * invitation, and it reveals the invited address only while the link is usable;
 * the authoritative check stays inside registerWithInvitation's transaction.
 */
export async function inspectInvitation(rawToken: unknown, request: Request): Promise<InvitationInspection> {
  const allowed = await consumeRateLimit('auth.invitation.inspect.ip', requestNetworkKey(request), 60, 5 * 60);
  if (!allowed) throw authError('LOGIN_RATE_LIMITED');
  const inviteToken = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!inviteToken || inviteToken.length > MAX_INVITE_TOKEN_LENGTH) return { status: 'unknown' };
  const result = await trustedQuery<{
    email: string;
    role: WorkspaceRole;
    expires_at: Date;
    used: boolean;
    cancelled: boolean;
    expired: boolean;
    role_unavailable: boolean;
  }>(
    `select lower(wi.email) as email, wi.role::text as role, wi.expires_at,
            wi.accepted_at is not null as used,
            wi.cancelled_at is not null as cancelled,
            wi.expires_at <= now() as expired,
            (wi.custom_role_id is not null and coalesce(cr.active, false) = false) as role_unavailable
     from workspace_invitation wi
     left join workspace_custom_role cr
       on cr.id = wi.custom_role_id
      and cr.workspace_id = wi.workspace_id
     where wi.token_hash = $1`,
    [hashOpaqueToken(inviteToken)],
  );
  const row = result.rows[0];
  if (!row) return { status: 'unknown' };
  if (row.used) return { status: 'used' };
  if (row.cancelled) return { status: 'cancelled' };
  if (row.expired) return { status: 'expired' };
  if (row.role_unavailable) return { status: 'unavailable' };
  return { status: 'valid', email: row.email, role: row.role, expiresAt: row.expires_at.toISOString() };
}

function authStatus(code: string): number {
  if (code === 'ACCOUNT_TEMPORARILY_LOCKED') return 423;
  if (code === 'LOGIN_RATE_LIMITED') return 429;
  if (code === 'LOGIN_RATE_LIMIT_UNAVAILABLE') return 503;
  if (code.startsWith('CSRF_REQUEST_NOT_ALLOWED:')) return 403;
  if (code === 'BOOTSTRAP_NOT_ALLOWED' || code === 'UNAUTHENTICATED') return 403;
  if (code === 'BOOTSTRAP_ALREADY_COMPLETE' || code === 'EMAIL_ALREADY_EXISTS') return 409;
  if (code === 'INVITATION_INVALID_OR_EXPIRED') return 410;
  if (code === 'INVITATION_CUSTOM_ROLE_UNAVAILABLE') return 410;
  if (code === 'LEAD_EDITOR_SLOT_UNAVAILABLE') return 409;
  if (code === 'INVALID_CREDENTIALS') return 401;
  if (code === 'INVALID_BOOTSTRAP_INPUT' || code === 'PASSWORD_POLICY_INVALID' || code === 'INVALID_DISPLAY_NAME' || code === 'REGISTRATION_INPUT_INVALID' || code === 'INVALID_REQUEST_BODY') return 400;
  if (code === 'SESSION_TOKEN_INVALID' || code === 'INTERNAL_ERROR') return 500;
  return 500;
}

export function authErrorResponse(error: unknown, fallback = 'AUTHENTICATION_FAILED'): Response {
  const candidate = error instanceof Error ? error.message : '';
  const candidateStatus = candidate ? authStatus(candidate) : 500;
  const status = candidateStatus >= 500 && candidate !== 'SESSION_TOKEN_INVALID' && candidate !== 'INTERNAL_ERROR'
    ? 500
    : candidateStatus;
  const preserveCode = candidate === 'LOGIN_RATE_LIMIT_UNAVAILABLE'
    || candidate.startsWith('CSRF_REQUEST_NOT_ALLOWED:');
  const code = status >= 500 && !preserveCode ? fallback : candidate;
  if (status >= 500) console.error(error);
  return Response.json({ error: code }, { status });
}

export async function activeUserCount(): Promise<number> {
  const result = await trustedQuery<{ count: string }>('select count(*)::text as count from app_user');
  return Number(result.rows[0]?.count ?? '0');
}
