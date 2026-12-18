import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL veya DATABASE_URL yok; gerçek PostgreSQL kanıtı üretilemedi' };

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function requestFor(token, method = 'GET', body, requestId = randomUUID()) {
  const headers = {
    cookie: `eb_session=${token}`,
    'x-request-id': requestId,
  };
  const init = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  init.headers = sameOriginHeaders(headers);
  return new Request('http://local.test/api/profile', init);
}

async function responseJson(response) {
  return response.json();
}

test('profile API is self-only, validates availability/timezone/version, and audits atomically', integrationOptions, async () => {
  assert.ok(databaseUrl, 'Gerçek PostgreSQL testi için EDITORBAKIS_DATABASE_URL veya DATABASE_URL gerekli');

  const pool = new Pool({ connectionString: databaseUrl });
  const fixture = {
    workspaceId: randomUUID(),
    firstUserId: randomUUID(),
    secondUserId: randomUUID(),
    firstProfileId: randomUUID(),
    secondProfileId: randomUUID(),
    firstToken: randomBytes(32).toString('base64url'),
    secondToken: randomBytes(32).toString('base64url'),
  };

  try {
    await pool.query('begin');
    await pool.query('insert into workspace (id, name) values ($1::uuid, $2)', [fixture.workspaceId, 'Profile integration test']);
    await pool.query(
      `insert into app_user (id, external_subject, display_name, email, status)
       values ($1::uuid, $2, $3, $4, 'active'), ($5::uuid, $6, $7, $8, 'active')`,
      [
        fixture.firstUserId, `integration:${fixture.firstUserId}`, 'Profile Owner', `profile-${fixture.firstUserId}@test.invalid`,
        fixture.secondUserId, `integration:${fixture.secondUserId}`, 'Second Editor', `profile-${fixture.secondUserId}@test.invalid`,
      ],
    );
    await pool.query(
      `insert into workspace_membership (workspace_id, user_id, role)
       values ($1::uuid, $2::uuid, 'editor'), ($1::uuid, $3::uuid, 'editor')`,
      [fixture.workspaceId, fixture.firstUserId, fixture.secondUserId],
    );
    await pool.query(
      `insert into editor_profile (id, workspace_id, user_id, display_name, headline, timezone)
       values ($1::uuid, $3::uuid, $4::uuid, $5, $6, 'Europe/Istanbul'),
              ($2::uuid, $3::uuid, $7::uuid, $8, $9, 'Europe/Istanbul')`,
      [
        fixture.firstProfileId, fixture.secondProfileId, fixture.workspaceId,
        fixture.firstUserId, 'Profile Owner', 'Roman editörü',
        fixture.secondUserId, 'Second Editor', 'İkinci editör',
      ],
    );
    await pool.query(
      `insert into editor_availability (profile_id, weekday, starts_local, ends_local, label, is_active)
       values ($1::uuid, 1, '09:00', '12:00', 'Sabah', true)`,
      [fixture.firstProfileId],
    );
    await pool.query(
      `insert into auth_session (user_id, token_hash, expires_at)
       values ($1::uuid, $2, now() + interval '1 hour'), ($3::uuid, $4, now() + interval '1 hour')`,
      [fixture.firstUserId, tokenHash(fixture.firstToken), fixture.secondUserId, tokenHash(fixture.secondToken)],
    );
    await pool.query('commit');

    const { GET, PATCH } = await import('../dist/app/api/profile/route.js');

    const firstGet = await GET(requestFor(fixture.firstToken));
    assert.equal(firstGet.status, 200);
    const firstGetBody = await responseJson(firstGet);
    assert.equal(firstGetBody.profile.id, fixture.firstProfileId);
    assert.deepEqual(firstGetBody.profile.availability.map((item) => [item.weekday, item.startsLocal, item.endsLocal]), [[1, '09:00', '12:00']]);

    const firstPatch = await PATCH(requestFor(fixture.firstToken, 'PATCH', {
      version: 1,
      headline: 'Geliştirici editör',
      timezone: 'Europe/Berlin',
      availability: [
        { id: 'client-row-id-is-not-authoritative', weekday: 3, startsLocal: '10:00', endsLocal: '12:00', label: 'Çarşamba', isActive: true },
        { weekday: 1, startsLocal: '09:00', endsLocal: '12:00', label: 'Sabah', isActive: false },
      ],
    }, 'profile-integration-valid'));
    assert.equal(firstPatch.status, 200);
    const firstPatchBody = await responseJson(firstPatch);
    assert.equal(firstPatchBody.profile.version, 2);
    assert.equal(firstPatchBody.profile.timezone, 'Europe/Berlin');
    assert.deepEqual(firstPatchBody.profile.availability.map((item) => [item.weekday, item.startsLocal, item.endsLocal, item.isActive]), [
      [1, '09:00', '12:00', false],
      [3, '10:00', '12:00', true],
    ]);

    const audit = await pool.query(
      `select action, actor_id::text as actor_id, resource_id::text as resource_id,
              changed_fields, correlation_id, expected_version, current_version
         from audit_event
        where workspace_id = $1::uuid and resource_id = $2::uuid and action = 'profile.updated'`,
      [fixture.workspaceId, fixture.firstProfileId],
    );
    assert.equal(audit.rows.length, 1);
    assert.equal(audit.rows[0].actor_id, fixture.firstUserId);
    assert.equal(audit.rows[0].resource_id, fixture.firstProfileId);
    assert.deepEqual(audit.rows[0].changed_fields, ['headline', 'timezone', 'availability']);
    assert.equal(audit.rows[0].correlation_id, 'profile-integration-valid');
    assert.equal(audit.rows[0].expected_version, 1);
    assert.equal(audit.rows[0].current_version, 2);

    const invalidTimezone = await PATCH(requestFor(fixture.firstToken, 'PATCH', { version: 2, timezone: 'Not/AZone' }));
    assert.equal(invalidTimezone.status, 400);
    assert.deepEqual(await responseJson(invalidTimezone), { error: 'INVALID_TIMEZONE' });

    const overlappingAvailability = await PATCH(requestFor(fixture.firstToken, 'PATCH', {
      version: 2,
      availability: [
        { weekday: 2, startsLocal: '09:00', endsLocal: '12:00' },
        { weekday: 2, startsLocal: '11:00', endsLocal: '13:00' },
      ],
    }));
    assert.equal(overlappingAvailability.status, 409);
    assert.deepEqual(await responseJson(overlappingAvailability), { error: 'AVAILABILITY_OVERLAP' });

    const staleVersion = await PATCH(requestFor(fixture.firstToken, 'PATCH', { version: 1, displayName: 'Sessiz üzerine yazma' }));
    assert.equal(staleVersion.status, 409);
    assert.deepEqual(await responseJson(staleVersion), { error: 'VERSION_CONFLICT' });

    const forbiddenTarget = await PATCH(requestFor(fixture.secondToken, 'PATCH', {
      version: 1,
      profileId: fixture.firstProfileId,
      displayName: 'Başkasının profili',
    }));
    assert.equal(forbiddenTarget.status, 400);
    assert.deepEqual(await responseJson(forbiddenTarget), { error: 'PROFILE_PATCH_INVALID' });

    const secondPatch = await PATCH(requestFor(fixture.secondToken, 'PATCH', {
      version: 1,
      timezone: 'UTC',
      availability: [],
    }));
    assert.equal(secondPatch.status, 200);
    const secondPatchBody = await responseJson(secondPatch);
    assert.equal(secondPatchBody.profile.id, fixture.secondProfileId);
    assert.equal(secondPatchBody.profile.version, 2);
    assert.equal(secondPatchBody.profile.timezone, 'UTC');
    assert.deepEqual(secondPatchBody.profile.availability, []);

    const rows = await pool.query(
      `select id::text, user_id::text as user_id, display_name, timezone, version
         from editor_profile
        where id = any($1::uuid[])
        order by id::text`,
      [[fixture.firstProfileId, fixture.secondProfileId]],
    );
    const firstRow = rows.rows.find((row) => row.id === fixture.firstProfileId);
    const secondRow = rows.rows.find((row) => row.id === fixture.secondProfileId);
    assert.deepEqual(firstRow, {
      id: fixture.firstProfileId,
      user_id: fixture.firstUserId,
      display_name: 'Profile Owner',
      timezone: 'Europe/Berlin',
      version: 2,
    });
    assert.deepEqual(secondRow, {
      id: fixture.secondProfileId,
      user_id: fixture.secondUserId,
      display_name: 'Second Editor',
      timezone: 'UTC',
      version: 2,
    });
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
