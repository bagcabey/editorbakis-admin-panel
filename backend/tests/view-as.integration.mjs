import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { hashPassword, login } from '../dist/auth.js';
import * as viewAsCollection from '../dist/app/api/admin/view-as/route.js';
import * as viewAsDetail from '../dist/app/api/admin/view-as/[grantId]/route.js';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';
import { resolveTestTrustedDatabaseUrl } from './helpers/test-api-env.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
if (databaseUrl) {
  process.env.EDITORBAKIS_TRUSTED_DATABASE_URL = resolveTestTrustedDatabaseUrl(databaseUrl);
}
const integrationOptions = databaseUrl
  ? {}
  : { skip: 'EDITORBAKIS_DATABASE_URL yok; gerçek PostgreSQL view-as kanıtı üretilemedi' };

function jsonRequest(url, body, cookie) {
  return new Request(url, {
    method: 'POST',
    headers: { ...sameOriginHeaders(), 'content-type': 'application/json', cookie: `eb_session=${cookie}` },
    body: JSON.stringify(body),
  });
}

function cookieRequest(url, method, cookie) {
  return new Request(url, { method, headers: sameOriginHeaders({ cookie: `eb_session=${cookie}` }) });
}

async function createUser(pool, workspaceId, email, displayName, role) {
  const passwordHash = await hashPassword('view-as-test-password-123');
  const user = await pool.query(
    `insert into app_user (external_subject, display_name, email, status, password_hash, password_updated_at)
     values ($1, $2, $3, 'active', $4, now()) returning id::text`,
    [`password:${email}`, displayName, email, passwordHash],
  );
  const userId = user.rows[0].id;
  await pool.query(
    'insert into workspace_membership (workspace_id, user_id, role) values ($1::uuid, $2::uuid, $3::workspace_role)',
    [workspaceId, userId, role],
  );
  await pool.query(
    `insert into editor_profile (workspace_id, user_id, display_name, timezone)
     values ($1::uuid, $2::uuid, $3, 'Europe/Istanbul')`,
    [workspaceId, userId, displayName],
  );
  return userId;
}

test('PostgreSQL view-as admin projection is read-only, scoped, expiring, and revocable', integrationOptions, async () => {
  const pool = new Pool({ connectionString: databaseUrl });
  const suffix = randomUUID();
  let workspaceId;
  let adminId;
  let editorId;
  let grantId;
  let adminToken;
  try {
    workspaceId = (await pool.query('insert into workspace (name) values ($1) returning id::text', [`view-as ${suffix}`])).rows[0].id;
    adminId = await createUser(pool, workspaceId, `admin-${suffix}@example.test`, 'View Admin', 'admin');
    editorId = await createUser(pool, workspaceId, `editor-${suffix}@example.test`, 'View Editor', 'editor');
    adminToken = (await login(`admin-${suffix}@example.test`, 'view-as-test-password-123', new Request('http://local'))).token;

    const created = await viewAsCollection.POST(jsonRequest('http://local/api/admin/view-as', {
      subjectUserId: editorId,
      durationSeconds: 120,
    }, adminToken));
    assert.equal(created.status, 201);
    assert.equal(created.headers.get('set-cookie'), null);
    assert.equal(created.headers.get('cache-control'), 'no-store');
    const createdBody = await created.json();
    grantId = createdBody.viewAs.grantId;
    assert.equal(createdBody.viewAs.readOnly, true);
    assert.equal(createdBody.viewAs.pii, false);
    assert.equal(createdBody.projection.actor.userId, adminId);
    assert.equal(createdBody.projection.subject.id, editorId);
    assert.equal(createdBody.projection.subject.displayName, 'View Editor');
    assert.equal(Object.hasOwn(createdBody.projection.subject, 'email'), false);
    assert.equal(Object.hasOwn(createdBody.projection, 'studentIdentity'), false);

    const read = await viewAsDetail.GET(cookieRequest(`http://local/api/admin/view-as/${grantId}`, 'GET', adminToken), {
      params: Promise.resolve({ grantId }),
    });
    assert.equal(read.status, 200);
    assert.equal(read.headers.get('cache-control'), 'no-store');
    const readBody = await read.json();
    assert.equal(readBody.projection.subject.id, editorId);
    assert.equal(readBody.projection.privacy.pii, false);

    await pool.query(`update app_user set status = 'suspended' where id = $1::uuid`, [editorId]);
    const inactiveUser = await viewAsDetail.GET(cookieRequest(`http://local/api/admin/view-as/${grantId}`, 'GET', adminToken), {
      params: Promise.resolve({ grantId }),
    });
    assert.equal(inactiveUser.status, 410);
    assert.equal((await inactiveUser.json()).error, 'VIEW_AS_SUBJECT_INACTIVE');
    await pool.query(`update app_user set status = 'active' where id = $1::uuid`, [editorId]);

    await pool.query(`update workspace_membership set membership_status = 'suspended' where workspace_id = $1::uuid and user_id = $2::uuid`, [workspaceId, editorId]);
    const inactiveMembership = await viewAsDetail.GET(cookieRequest(`http://local/api/admin/view-as/${grantId}`, 'GET', adminToken), {
      params: Promise.resolve({ grantId }),
    });
    assert.equal(inactiveMembership.status, 410);
    assert.equal((await inactiveMembership.json()).error, 'VIEW_AS_SUBJECT_INACTIVE');
    await pool.query(`update workspace_membership set membership_status = 'active' where workspace_id = $1::uuid and user_id = $2::uuid`, [workspaceId, editorId]);

    await pool.query(`update workspace_membership set role = 'lead_editor' where workspace_id = $1::uuid and user_id = $2::uuid`, [workspaceId, editorId]);
    const changedRole = await viewAsDetail.GET(cookieRequest(`http://local/api/admin/view-as/${grantId}`, 'GET', adminToken), {
      params: Promise.resolve({ grantId }),
    });
    assert.equal(changedRole.status, 200);
    assert.equal((await changedRole.json()).projection.subject.id, editorId);
    await pool.query(`update workspace_membership set role = 'editor' where workspace_id = $1::uuid and user_id = $2::uuid`, [workspaceId, editorId]);

    await pool.query(`update access_grant set resource_id = $2::uuid where id = $1::uuid`, [grantId, randomUUID()]);
    const changedScope = await viewAsDetail.GET(cookieRequest(`http://local/api/admin/view-as/${grantId}`, 'GET', adminToken), {
      params: Promise.resolve({ grantId }),
    });
    assert.equal(changedScope.status, 404);
    assert.equal((await changedScope.json()).error, 'VIEW_AS_GRANT_NOT_FOUND');
    await pool.query(`update access_grant set resource_id = subject_user_id where id = $1::uuid`, [grantId]);

    const revoked = await viewAsDetail.DELETE(cookieRequest(`http://local/api/admin/view-as/${grantId}`, 'DELETE', adminToken), {
      params: Promise.resolve({ grantId }),
    });
    assert.equal(revoked.status, 204);

    const afterRevoke = await viewAsDetail.GET(cookieRequest(`http://local/api/admin/view-as/${grantId}`, 'GET', adminToken), {
      params: Promise.resolve({ grantId }),
    });
    assert.equal(afterRevoke.status, 410);
    assert.equal((await afterRevoke.json()).error, 'VIEW_AS_REVOKED');
  } finally {
    const cleanup = await pool.connect();
    try {
      await cleanup.query('begin');
      await cleanup.query('set local session_replication_role = replica');
      if (grantId) await cleanup.query('delete from access_grant where id = $1::uuid', [grantId]);
      if (workspaceId) {
        await cleanup.query('delete from editor_profile where workspace_id = $1::uuid', [workspaceId]);
        await cleanup.query('delete from workspace_membership where workspace_id = $1::uuid', [workspaceId]);
        await cleanup.query('delete from auth_session where user_id in ($1::uuid, $2::uuid)', [adminId, editorId]);
        await cleanup.query('delete from app_user where id in ($1::uuid, $2::uuid)', [adminId, editorId]);
        await cleanup.query('delete from workspace where id = $1::uuid', [workspaceId]);
      }
      await cleanup.query('commit');
    } catch (error) {
      await cleanup.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      cleanup.release();
      await pool.end();
    }
  }
});
