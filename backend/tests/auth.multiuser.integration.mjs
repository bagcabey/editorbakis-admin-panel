import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import {
  authenticateRequest,
  bootstrapUser,
  clearSessionCookie,
  hashOpaqueToken,
  hashPassword,
  login,
  setSessionCookie,
  verifyPassword,
} from '../dist/auth.js';
import * as loginRoute from '../dist/app/api/auth/login/route.js';
import * as logoutRoute from '../dist/app/api/auth/logout/route.js';
import * as meRoute from '../dist/app/api/auth/me/route.js';
import * as invitationRoute from '../dist/app/api/auth/invitation/route.js';
import * as registerRoute from '../dist/app/api/auth/register/route.js';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';
import { resolveTestTrustedDatabaseUrl } from './helpers/test-api-env.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
if (databaseUrl) {
  process.env.EDITORBAKIS_TRUSTED_DATABASE_URL = resolveTestTrustedDatabaseUrl(databaseUrl);
}
const integrationOptions = databaseUrl
  ? {}
  : { skip: 'EDITORBAKIS_DATABASE_URL yok; gerçek PostgreSQL auth kanıtı üretilemedi' };

function jsonRequest(url, body, headers = {}) {
  return new Request(url, {
    method: 'POST',
    headers: { ...sameOriginHeaders(), 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

function cookieToken(response) {
  const cookie = response.headers.get('set-cookie') ?? '';
  return cookie.split(';', 1)[0]?.split('=', 2)[1] ?? '';
}

async function createFixture(pool, suffix) {
  const workspace = await pool.query(
    'insert into workspace (name) values ($1) returning id::text',
    [`auth integration ${suffix}`],
  );
  const workspaceId = workspace.rows[0].id;
  const userIds = [];

  async function createUser(email, displayName, password, role = 'editor') {
    const passwordHash = await hashPassword(password);
    const user = await pool.query(
      `insert into app_user (external_subject, display_name, email, status, password_hash, password_updated_at)
       values ($1, $2, $3, 'active', $4, now()) returning id::text`,
      [`password:${email}`, displayName, email, passwordHash],
    );
    const userId = user.rows[0].id;
    userIds.push(userId);
    await pool.query(
      'insert into workspace_membership (workspace_id, user_id, role) values ($1::uuid, $2::uuid, $3::workspace_role)',
      [workspaceId, userId, role],
    );
    await pool.query(
      'insert into editor_profile (workspace_id, user_id, display_name, timezone) values ($1::uuid, $2::uuid, $3, \'Europe/Istanbul\')',
      [workspaceId, userId, displayName],
    );
    return userId;
  }

  return { workspaceId, userIds, createUser };
}

async function cleanupFixture(pool, fixture) {
  if (!fixture) return;
  const members = await pool.query('select user_id::text from workspace_membership where workspace_id = $1::uuid', [fixture.workspaceId]);
  const userIds = [...new Set([...fixture.userIds, ...members.rows.map((row) => row.user_id)])];
  await pool.query(
    'delete from workspace_invitation where workspace_id = $1::uuid or invited_by = any($2::uuid[])',
    [fixture.workspaceId, userIds],
  );
  await pool.query('delete from finance_node where workspace_id = $1::uuid', [fixture.workspaceId]);
  if (userIds.length) {
    await pool.query('delete from auth_session where user_id = any($1::uuid[])', [userIds]);
    await pool.query('delete from editor_profile where user_id = any($1::uuid[])', [userIds]);
    await pool.query('delete from workspace_membership where user_id = any($1::uuid[])', [userIds]);
    await pool.query('delete from app_user where id = any($1::uuid[])', [userIds]);
  }
  await pool.query('delete from workspace where id = $1::uuid', [fixture.workspaceId]);
}

test('PostgreSQL multi-user auth proves normalization, lockout, invite single-use, cookie safety, and logout invalidation', integrationOptions, async () => {
  const pool = new Pool({ connectionString: databaseUrl });
  const suffix = randomUUID();
  let fixture;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousBootstrapKey = process.env.EDITORBAKIS_BOOTSTRAP_KEY;
  try {
    fixture = await createFixture(pool, suffix);
    const aliceEmail = `alice-${suffix}@example.test`;
    const bobEmail = `bob-${suffix}@example.test`;
    const alicePassword = 'Alice-password-123';
    const bobPassword = 'Bob-password-123';
    const aliceId = await fixture.createUser(aliceEmail, 'Alice Editor', alicePassword);
    const bobId = await fixture.createUser(bobEmail, 'Bob Editor', bobPassword);

    await assert.rejects(() => hashPassword('short'), /PASSWORD_POLICY_INVALID/);
    const hash = await hashPassword(alicePassword);
    assert.equal(await verifyPassword(alicePassword, hash), true);
    assert.equal(await verifyPassword('wrong-password', hash), false);

    const aliceLogin = await login(`  ${aliceEmail.toUpperCase()}  `, alicePassword, new Request('http://local/login', { headers: { 'user-agent': 'auth-test' } }));
    assert.equal(aliceLogin.context.userId, aliceId);
    assert.equal(aliceLogin.context.user.email, aliceEmail);
    assert.equal(aliceLogin.context.memberships[0].workspaceId, fixture.workspaceId);

    const bobLogin = await login(bobEmail, bobPassword, new Request('http://local/login', { headers: { 'user-agent': 'auth-test' } }));
    assert.equal(bobLogin.context.userId, bobId);
    assert.notEqual(aliceLogin.token, bobLogin.token);
    assert.equal((await authenticateRequest(new Request('http://local/me', { headers: { cookie: `eb_session=${aliceLogin.token}` } }))).userId, aliceId);
    assert.equal((await authenticateRequest(new Request('http://local/me', { headers: { cookie: `eb_session=${bobLogin.token}` } }))).userId, bobId);

    process.env.NODE_ENV = 'production';
    const cookieResponse = setSessionCookie(Response.json({ ok: true }), aliceLogin.token);
    const setCookie = cookieResponse.headers.get('set-cookie') ?? '';
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /Secure/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, /Max-Age=2592000/);
    assert.equal(cookieResponse.headers.get('cache-control'), 'no-store');
    const clearResponse = clearSessionCookie(Response.json({ ok: true }));
    assert.match(clearResponse.headers.get('set-cookie') ?? '', /Secure/);
    assert.match(clearResponse.headers.get('set-cookie') ?? '', /Max-Age=0/);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await loginRoute.POST(jsonRequest('http://local/api/auth/login', { email: aliceEmail, password: 'wrong-password-123' }));
      assert.equal(response.status, 401);
    }
    const lockedResponse = await loginRoute.POST(jsonRequest('http://local/api/auth/login', { email: aliceEmail, password: alicePassword }));
    assert.equal(lockedResponse.status, 423);
    const lockRow = await pool.query('select failed_login_count, locked_until > now() as locked from app_user where id = $1::uuid', [aliceId]);
    assert.equal(lockRow.rows[0].failed_login_count, 5);
    assert.equal(lockRow.rows[0].locked, true);

    const inviteEmail = `invited-${suffix}@example.test`;
    const inviteToken = randomBytes(32).toString('base64url');
    const invitation = await pool.query(
      `insert into workspace_invitation (workspace_id, email, role, token_hash, invited_by, expires_at)
       values ($1::uuid, $2, 'editor', $3, $4::uuid, now() + interval '7 days') returning id::text`,
      [fixture.workspaceId, inviteEmail, hashOpaqueToken(inviteToken), bobId],
    );
    const inspect = async (token) => (await (await invitationRoute.POST(jsonRequest('http://local/api/auth/invitation', { inviteToken: token }))).json()).invitation;
    const openInvitation = await inspect(inviteToken);
    assert.equal(openInvitation.status, 'valid');
    assert.equal(openInvitation.email, inviteEmail);
    const registrationResponse = await registerRoute.POST(jsonRequest('http://local/api/auth/register', {
      inviteToken,
      email: ` ${inviteEmail.toUpperCase()} `,
      displayName: 'Invited Editor',
      password: 'Invited-password-123',
    }));
    assert.equal(registrationResponse.status, 200);
    const accepted = await pool.query('select accepted_at is not null as accepted from workspace_invitation where id = $1::uuid', [invitation.rows[0].id]);
    assert.equal(accepted.rows[0].accepted, true);
    const secondRegistration = await registerRoute.POST(jsonRequest('http://local/api/auth/register', {
      inviteToken,
      email: inviteEmail,
      displayName: 'Invited Again',
      password: 'Invited-password-123',
    }));
    assert.equal(secondRegistration.status, 410);
    const usedInvitation = await inspect(inviteToken);
    assert.equal(usedInvitation.status, 'used');
    assert.equal(usedInvitation.email, undefined);
    assert.equal((await inspect(randomBytes(32).toString('base64url'))).status, 'unknown');
    const returningLogin = await loginRoute.POST(jsonRequest('http://local/api/auth/login', { email: inviteEmail, password: 'Invited-password-123' }));
    assert.equal(returningLogin.status, 200);

    const cancelledToken = randomBytes(32).toString('base64url');
    await pool.query(
      `insert into workspace_invitation (workspace_id, email, role, token_hash, invited_by, expires_at, cancelled_at)
       values ($1::uuid, $2, 'editor', $3, $4::uuid, now() + interval '7 days', now())`,
      [fixture.workspaceId, `cancelled-${suffix}@example.test`, hashOpaqueToken(cancelledToken), bobId],
    );
    assert.equal((await inspect(cancelledToken)).status, 'cancelled');
    const cancelledRegistration = await registerRoute.POST(jsonRequest('http://local/api/auth/register', {
      inviteToken: cancelledToken,
      email: `cancelled-${suffix}@example.test`,
      displayName: 'Cancelled Editor',
      password: 'Cancelled-password-123',
    }));
    assert.equal(cancelledRegistration.status, 410);

    const raceToken = randomBytes(32).toString('base64url');
    const raceEmail = `race-${suffix}@example.test`;
    await pool.query(
      `insert into workspace_invitation (workspace_id, email, role, token_hash, invited_by, expires_at)
       values ($1::uuid, $2, 'editor', $3, $4::uuid, now() + interval '7 days')`,
      [fixture.workspaceId, raceEmail, hashOpaqueToken(raceToken), bobId],
    );
    const raced = await Promise.all([1, 2].map((n) => registerRoute.POST(jsonRequest('http://local/api/auth/register', {
      inviteToken: raceToken, email: raceEmail, displayName: `Race ${n}`, password: 'Racing-password-123',
    }))));
    assert.equal(raced.filter((response) => response.status === 200).length, 1);
    const raceUsers = await pool.query('select count(*)::int as count from app_user where email = $1', [raceEmail]);
    assert.equal(raceUsers.rows[0].count, 1);

    const expiredToken = randomBytes(32).toString('base64url');
    await pool.query(
      `insert into workspace_invitation (workspace_id, email, role, token_hash, invited_by, created_at, expires_at)
       values ($1::uuid, $2, 'editor', $3, $4::uuid, now() - interval '2 days', now() - interval '1 minute')`,
      [fixture.workspaceId, `expired-${suffix}@example.test`, hashOpaqueToken(expiredToken), bobId],
    );
    const expiredRegistration = await registerRoute.POST(jsonRequest('http://local/api/auth/register', {
      inviteToken: expiredToken,
      email: `expired-${suffix}@example.test`,
      displayName: 'Expired Editor',
      password: 'Expired-password-123',
    }));
    assert.equal(expiredRegistration.status, 410);
    assert.equal((await inspect(expiredToken)).status, 'expired');

    const sessionToken = cookieToken(registrationResponse);
    assert.ok(sessionToken);
    const meBeforeLogout = await meRoute.GET(new Request('http://local/api/auth/me', { headers: { cookie: `eb_session=${sessionToken}` } }));
    assert.equal(meBeforeLogout.status, 200);
    const logoutResponse = await logoutRoute.POST(new Request('http://local/api/auth/logout', {
      method: 'POST',
      headers: sameOriginHeaders({ cookie: `eb_session=${sessionToken}` }),
    }));
    assert.equal(logoutResponse.status, 200);
    assert.match(logoutResponse.headers.get('set-cookie') ?? '', /Max-Age=0/);
    const meAfterLogout = await meRoute.GET(new Request('http://local/api/auth/me', { headers: { cookie: `eb_session=${sessionToken}` } }));
    assert.equal(meAfterLogout.status, 401);

    process.env.EDITORBAKIS_BOOTSTRAP_KEY = 'integration-bootstrap-secret';
    await assert.rejects(
      () => bootstrapUser({ setupKey: 'integration-bootstrap-secret', email: `bootstrap-${suffix}@example.test`, password: 'Bootstrap-password-123', displayName: 'Second Admin' }),
      /BOOTSTRAP_ALREADY_COMPLETE/,
    );
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousBootstrapKey === undefined) delete process.env.EDITORBAKIS_BOOTSTRAP_KEY;
    else process.env.EDITORBAKIS_BOOTSTRAP_KEY = previousBootstrapKey;
    await cleanupFixture(pool, fixture);
    await pool.end();
  }
});

