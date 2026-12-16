import { createHash, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from 'node:crypto';
import { query, withTransaction } from './db.js';
import type { Membership, Session, WorkspaceRole } from './types.js';

const SESSION_COOKIE = 'eb_session';
const SESSION_TTL_DAYS = 30;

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

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function getSessionCookieName(): string {
  return SESSION_COOKIE;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveKey(password, salt, 64);
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const salt = Buffer.from(parts[1]!, 'base64url');
    const expected = Buffer.from(parts[2]!, 'base64url');
    const actual = await deriveKey(password, salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get('cookie') ?? '';
  for (const part of raw.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=') || null;
  }
  return null;
}

function mapMemberships(rows: Array<{ user_id: string; workspace_id: string; role: WorkspaceRole }>): Membership[] {
  return rows.map((row) => ({ userId: row.user_id, workspaceId: row.workspace_id, role: row.role }));
}

export async function authenticateRequest(request: Request): Promise<AuthContext | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const result = await query<{
    user_id: string;
    email: string;
    display_name: string;
    user_status: string;
    workspace_id: string;
    role: WorkspaceRole;
  }>(
    `
      select au.id::text as user_id, au.email, au.display_name, au.status::text as user_status,
             wm.workspace_id::text as workspace_id, wm.role::text as role
      from auth_session s
      join app_user au on au.id = s.user_id
      join workspace_membership wm on wm.user_id = au.id
      where s.token_hash = $1
        and s.revoked_at is null
        and s.expires_at > now()
        and au.status = 'active'
    `,
    [tokenHash(token)],
  );
  if (result.rows.length === 0) return null;
  const first = result.rows[0]!;
  const memberships = mapMemberships(result.rows);
  void query('update auth_session set last_seen_at = now() where token_hash = $1', [tokenHash(token)]).catch(() => undefined);
  return {
    userId: first.user_id,
    memberships,
    user: {
      id: first.user_id,
      email: first.email,
      displayName: first.display_name,
      status: first.user_status,
      memberships,
    },
  };
}

export function hasRole(context: AuthContext, workspaceId: string, roles: WorkspaceRole[]): boolean {
  return context.memberships.some((membership) => membership.workspaceId === workspaceId && roles.includes(membership.role));
}

export async function login(emailInput: unknown, passwordInput: unknown, request: Request): Promise<{ context: AuthContext; token: string }> {
  const email = normalizeEmail(emailInput);
  const password = typeof passwordInput === 'string' ? passwordInput : '';
  if (!email || password.length < 8) throw new Error('INVALID_CREDENTIALS');
  const userResult = await query<{
    id: string;
    email: string;
    display_name: string;
    status: string;
    password_hash: string | null;
    locked_until: Date | null;
  }>('select id::text, email, display_name, status::text, password_hash, locked_until from app_user where lower(email) = $1 limit 1', [email]);
  const user = userResult.rows[0];
  if (!user || user.status !== 'active' || !user.password_hash) throw new Error('INVALID_CREDENTIALS');
  if (user.locked_until && user.locked_until.getTime() > Date.now()) throw new Error('ACCOUNT_TEMPORARILY_LOCKED');
  if (!(await verifyPassword(password, user.password_hash))) {
    await query(`update app_user set failed_login_count = failed_login_count + 1, locked_until = case when failed_login_count + 1 >= 5 then now() + interval '15 minutes' else locked_until end where id = $1::uuid`, [user.id]);
    throw new Error('INVALID_CREDENTIALS');
  }

  const token = randomBytes(32).toString('base64url');
  const clientIp = request.headers.get('x-forwarded-for') ?? '';
  const userAgent = request.headers.get('user-agent') ?? '';
  await withTransaction(async (client) => {
    await client.query(`update app_user set failed_login_count = 0, locked_until = null, last_login_at = now(), updated_at = now() where id = $1::uuid`, [user.id]);
    await client.query(`delete from auth_session where user_id = $1::uuid and (expires_at <= now() or revoked_at is not null)`, [user.id]);
    await client.query(`insert into auth_session (user_id, token_hash, expires_at, ip_hash, user_agent_hash) values ($1::uuid, $2, now() + interval '${SESSION_TTL_DAYS} days', $3, $4)`, [user.id, tokenHash(token), clientIp ? tokenHash(clientIp) : null, userAgent ? tokenHash(userAgent) : null]);
  });
  const memberships = await query<{ user_id: string; workspace_id: string; role: WorkspaceRole }>('select user_id::text, workspace_id::text, role::text from workspace_membership where user_id = $1::uuid', [user.id]);
  const mapped = mapMemberships(memberships.rows);
  return {
    token,
    context: { userId: user.id, memberships: mapped, user: { id: user.id, email: user.email, displayName: user.display_name, status: user.status, memberships: mapped } },
  };
}

export async function logout(request: Request): Promise<void> {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) await query('update auth_session set revoked_at = now() where token_hash = $1', [tokenHash(token)]);
}

export function setSessionCookie(response: Response, token: string): Response {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.headers.set('set-cookie', `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_DAYS * 86400}${secure}`);
  return response;
}

export function clearSessionCookie(response: Response): Response {
  response.headers.set('set-cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return response;
}

export async function bootstrapUser(input: { setupKey: unknown; email: unknown; password: unknown; displayName: unknown }): Promise<{ userId: string; workspaceId: string }> {
  const configuredKey = process.env.EDITORBAKIS_BOOTSTRAP_KEY;
  if (!configuredKey || typeof input.setupKey !== 'string' || input.setupKey !== configuredKey) throw new Error('BOOTSTRAP_NOT_ALLOWED');
  const email = normalizeEmail(input.email);
  const password = typeof input.password === 'string' ? input.password : '';
  const displayName = typeof input.displayName === 'string' ? input.displayName.trim() : '';
  if (!email || !displayName || password.length < 10) throw new Error('INVALID_BOOTSTRAP_INPUT');
  const passwordHash = await hashPassword(password);
  return withTransaction(async (client) => {
    const count = await client.query<{ count: string }>('select count(*)::text as count from app_user');
    if (Number(count.rows[0]?.count ?? '0') > 0) throw new Error('BOOTSTRAP_ALREADY_COMPLETE');
    const workspace = await client.query<{ id: string }>(`insert into workspace (name) values ('Editör Bakış') returning id::text`);
    const workspaceId = workspace.rows[0]!.id;
    const user = await client.query<{ id: string }>(`insert into app_user (external_subject, display_name, email, status, password_hash, password_updated_at) values ($1, $2, $3, 'active', $4, now()) returning id::text`, [`password:${email}`, displayName, email, passwordHash]);
    const userId = user.rows[0]!.id;
    await client.query(`insert into workspace_membership (workspace_id, user_id, role) values ($1::uuid, $2::uuid, 'admin')`, [workspaceId, userId]);
    await client.query(`insert into editor_profile (workspace_id, user_id, display_name, timezone) values ($1::uuid, $2::uuid, $3, 'Europe/Istanbul')`, [workspaceId, userId, displayName]);
    return { userId, workspaceId };
  });
}

export async function activeUserCount(): Promise<number> {
  const result = await query<{ count: string }>('select count(*)::text as count from app_user');
  return Number(result.rows[0]?.count ?? '0');
}

