import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { Pool } from 'pg';
import { PATCH } from '../dist/app/api/team/members/[memberId]/route.js';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';
import { resolveTestTrustedDatabaseUrl } from './helpers/test-api-env.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; ekip rol/durum concurrency kanıtı üretilemedi' };

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function requestFor(token, method, memberId, body) {
  const headers = sameOriginHeaders({
    cookie: token ? `eb_session=${token}` : undefined,
    'content-type': 'application/json',
  });
  if (!token) delete headers.cookie;
  return new Request(`http://local.test/api/team/members/${memberId}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function routeContext(memberId) {
  return { params: Promise.resolve({ memberId }) };
}

async function json(response) {
  return response.json();
}

test('team membership authority: unauthenticated/peer denial and version race fail closed', integrationOptions, async () => {
  assert.ok(databaseUrl, 'Gerçek PostgreSQL testi için EDITORBAKIS_DATABASE_URL veya DATABASE_URL gerekli');
  process.env.EDITORBAKIS_TRUSTED_DATABASE_URL = resolveTestTrustedDatabaseUrl(databaseUrl);

  const pool = new Pool({ connectionString: databaseUrl });
  const ids = {
    workspace: randomUUID(),
    admin: randomUUID(),
    editor: randomUUID(),
  };
  const adminToken = randomBytes(32).toString('base64url');
  const editorToken = randomBytes(32).toString('base64url');

  try {
    await pool.query('begin');
    await pool.query('insert into workspace (id, name) values ($1::uuid, $2)', [ids.workspace, `membership-authority-${ids.workspace}`]);
    await pool.query(`insert into app_user (id, external_subject, display_name, email, status)
      values ($1::uuid, $2, 'QA CEO', $3, 'active'), ($4::uuid, $5, 'QA Editör', $6, 'active')`, [
      ids.admin, `qa-membership:${ids.admin}`, `${ids.admin}@example.test`,
      ids.editor, `qa-membership:${ids.editor}`, `${ids.editor}@example.test`,
    ]);
    await pool.query(`insert into workspace_membership (workspace_id, user_id, role, membership_status, version)
      values ($1::uuid, $2::uuid, 'admin', 'active', 1), ($1::uuid, $3::uuid, 'editor', 'active', 1)`, [ids.workspace, ids.admin, ids.editor]);
    await pool.query(`insert into auth_session (user_id, token_hash, expires_at)
      values ($1::uuid, $2, now() + interval '1 hour'), ($3::uuid, $4, now() + interval '1 hour')`, [
      ids.admin, tokenHash(adminToken), ids.editor, tokenHash(editorToken),
    ]);
    await pool.query('commit');

    const unauthenticated = await PATCH(
      requestFor(null, 'PATCH', ids.editor, { version: 1, status: 'suspended' }),
      routeContext(ids.editor),
    );
    assert.equal(unauthenticated.status, 401);
    assert.deepEqual(await json(unauthenticated), { error: 'UNAUTHENTICATED' });

    const peer = await PATCH(
      requestFor(editorToken, 'PATCH', ids.editor, { version: 1, status: 'suspended' }),
      routeContext(ids.editor),
    );
    assert.equal(peer.status, 403);
    assert.deepEqual(await json(peer), { error: 'INSUFFICIENT_ROLE' });

    const concurrent = await Promise.all([
      PATCH(requestFor(adminToken, 'PATCH', ids.editor, { version: 1, status: 'suspended' }), routeContext(ids.editor)),
      PATCH(requestFor(adminToken, 'PATCH', ids.editor, { version: 1, status: 'deactivated' }), routeContext(ids.editor)),
    ]);
    assert.deepEqual(concurrent.map((response) => response.status).sort((left, right) => left - right), [200, 409]);
    const conflict = concurrent.find((response) => response.status === 409);
    assert.ok(conflict, 'eşzamanlı ikinci yönetici kararı 409 dönmeli');
    assert.deepEqual(await json(conflict), { error: 'MEMBER_VERSION_CONFLICT' });
    const successful = concurrent.find((response) => response.status === 200);
    assert.ok(successful, 'eşzamanlı kararlardan biri başarılı olmalı');
    const successfulBody = await json(successful);

    const persisted = await pool.query(
      'select role::text as role, membership_status as status, version from workspace_membership where workspace_id = $1::uuid and user_id = $2::uuid',
      [ids.workspace, ids.editor],
    );
    assert.deepEqual(persisted.rows[0], { role: 'editor', status: successfulBody.member.status, version: 2 });
  } finally {
    await pool.query('begin').catch(() => undefined);
    try {
      await pool.query('set local session_replication_role = replica');
      await pool.query('delete from audit_event where workspace_id = $1::uuid', [ids.workspace]);
      await pool.query('delete from auth_session where user_id = any($1::uuid[])', [[ids.admin, ids.editor]]);
      await pool.query('delete from workspace_membership where workspace_id = $1::uuid', [ids.workspace]);
      await pool.query('delete from app_user where id = any($1::uuid[])', [[ids.admin, ids.editor]]);
      await pool.query('delete from workspace where id = $1::uuid', [ids.workspace]);
      await pool.query('commit');
    } catch (error) {
      await pool.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      await pool.end();
    }
  }
});
