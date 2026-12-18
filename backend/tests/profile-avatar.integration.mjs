import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { test } from 'node:test';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL veya DATABASE_URL yok; gerçek PostgreSQL avatar kanıtı üretilemedi' };

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function requestFor(token, method = 'GET', body, requestId = randomUUID(), headers = {}, path = '/api/profile') {
  const requestHeaders = {
    cookie: `eb_session=${token}`,
    'x-request-id': requestId,
    ...sameOriginHeaders(headers),
  };
  const init = { method, headers: requestHeaders };
  if (body !== undefined) init.body = body;
  return new Request(`http://local.test${path}`, init);
}

function avatarRequestFor(token, requestId) {
  return requestFor(token, 'GET', undefined, requestId, {}, '/api/profile?asset=avatar');
}

function pngHeader(width, height) {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

test('avatar yükleme, okuma, sahiplik, sürüm ve audit sınırlarını korur', integrationOptions, async () => {
  assert.ok(databaseUrl, 'Gerçek PostgreSQL testi için EDITORBAKIS_DATABASE_URL veya DATABASE_URL gerekli');
  const pool = new Pool({ connectionString: databaseUrl });
  const fixture = {
    workspaceId: randomUUID(),
    firstUserId: randomUUID(),
    secondUserId: randomUUID(),
    profileId: randomUUID(),
    firstToken: randomBytes(32).toString('base64url'),
    secondToken: randomBytes(32).toString('base64url'),
  };

  try {
    await pool.query('begin');
    await pool.query('insert into workspace (id, name) values ($1::uuid, $2)', [fixture.workspaceId, 'Avatar integration test']);
    await pool.query(
      `insert into app_user (id, external_subject, display_name, email, status)
       values ($1::uuid, $2, $3, $4, 'active'), ($5::uuid, $6, $7, $8, 'active')`,
      [
        fixture.firstUserId, `integration:${fixture.firstUserId}`, 'Avatar Owner', `avatar-${fixture.firstUserId}@test.invalid`,
        fixture.secondUserId, `integration:${fixture.secondUserId}`, 'Other Editor', `avatar-${fixture.secondUserId}@test.invalid`,
      ],
    );
    await pool.query(
      `insert into workspace_membership (workspace_id, user_id, role)
       values ($1::uuid, $2::uuid, 'editor'), ($1::uuid, $3::uuid, 'editor')`,
      [fixture.workspaceId, fixture.firstUserId, fixture.secondUserId],
    );
    await pool.query(
      `insert into editor_profile (id, workspace_id, user_id, display_name, timezone)
       values ($1::uuid, $2::uuid, $3::uuid, $4, 'Europe/Istanbul')`,
      [fixture.profileId, fixture.workspaceId, fixture.firstUserId, 'Avatar Owner'],
    );
    await pool.query(
      `insert into auth_session (user_id, token_hash, expires_at)
       values ($1::uuid, $2, now() + interval '1 hour'), ($3::uuid, $4, now() + interval '1 hour')`,
      [fixture.firstUserId, tokenHash(fixture.firstToken), fixture.secondUserId, tokenHash(fixture.secondToken)],
    );
    await pool.query('commit');

    const { GET, PATCH, DELETE } = await import('../dist/app/api/profile/route.js');
    const form = new FormData();
    form.set('version', '1');
    form.set('avatar', new Blob([pngHeader(256, 256)], { type: 'image/png' }), 'avatar.png');
    const upload = await PATCH(requestFor(fixture.firstToken, 'PATCH', form, 'avatar-upload'));
    assert.equal(upload.status, 200);
    const uploadBody = await upload.json();
    assert.equal(uploadBody.profile.version, 2);
    assert.equal(uploadBody.profile.avatar.contentType, 'image/png');
    assert.equal(Object.hasOwn(uploadBody.profile.avatar, 'data'), false);

    const asset = await GET(avatarRequestFor(fixture.firstToken, 'avatar-read'));
    assert.equal(asset.status, 200);
    assert.equal(asset.headers.get('content-type'), 'image/png');
    assert.equal(asset.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(new Uint8Array(await asset.arrayBuffer()), pngHeader(256, 256));

    const otherAsset = await GET(avatarRequestFor(fixture.secondToken, 'avatar-other'));
    assert.equal(otherAsset.status, 404);
    assert.deepEqual(await otherAsset.json(), { error: 'AVATAR_NOT_FOUND' });

    const staleUploadForm = new FormData();
    staleUploadForm.set('version', '1');
    staleUploadForm.set('avatar', new Blob([pngHeader(256, 256)], { type: 'image/png' }), 'ignored.png');
    const staleUpload = await PATCH(requestFor(fixture.firstToken, 'PATCH', staleUploadForm, 'avatar-stale'));
    assert.equal(staleUpload.status, 409);
    assert.deepEqual(await staleUpload.json(), { error: 'VERSION_CONFLICT' });

    const removed = await DELETE(requestFor(
      fixture.firstToken,
      'DELETE',
      JSON.stringify({ version: 2 }),
      'avatar-delete',
      { 'content-type': 'application/json' },
    ));
    assert.equal(removed.status, 200);
    const removedBody = await removed.json();
    assert.equal(removedBody.profile.avatar, null);

    const audit = await pool.query(
      `select action, actor_id::text as actor_id, expected_version, current_version
         from audit_event
        where workspace_id = $1::uuid and resource_id = $2::uuid
          and action like 'profile.avatar.%'
        order by occurred_at`,
      [fixture.workspaceId, fixture.profileId],
    );
    assert.deepEqual(audit.rows, [
      { action: 'profile.avatar.updated', actor_id: fixture.firstUserId, expected_version: 1, current_version: 2 },
      { action: 'profile.avatar.deleted', actor_id: fixture.firstUserId, expected_version: 2, current_version: 3 },
    ]);
  } finally {
    await pool.query('rollback').catch(() => undefined);
    await pool.query('begin').catch(() => undefined);
    await pool.query('delete from audit_event where workspace_id = $1::uuid', [fixture.workspaceId]).catch(() => undefined);
    await pool.query('delete from auth_session where user_id = any($1::uuid[])', [[fixture.firstUserId, fixture.secondUserId]]).catch(() => undefined);
    await pool.query('delete from editor_profile where workspace_id = $1::uuid', [fixture.workspaceId]).catch(() => undefined);
    await pool.query('delete from workspace_membership where workspace_id = $1::uuid', [fixture.workspaceId]).catch(() => undefined);
    await pool.query('delete from app_user where id = any($1::uuid[])', [[fixture.firstUserId, fixture.secondUserId]]).catch(() => undefined);
    await pool.query('delete from workspace where id = $1::uuid', [fixture.workspaceId]).catch(() => undefined);
    await pool.query('commit').catch(() => undefined);
    await pool.end();
  }
});
