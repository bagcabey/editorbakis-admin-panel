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
    : { skip: 'EDITORBAKIS_DATABASE_URL veya DATABASE_URL yok; gerçek PostgreSQL testi üretilemedi' };

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function requestFor(token, method = 'GET', body, requestId = randomUUID()) {
  const headers = sameOriginHeaders({ cookie: `eb_session=${token}`, 'x-request-id': requestId });
  const init = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  return new Request('http://local.test/api/expertise', init);
}

async function json(response) {
  return response.json();
}

function validPayload(version = 0, overrides = {}) {
  return {
    intro: 'Kısa uzmanlık tanımı',
    workingOn: 'Roman dosyaları üzerinde çalışıyorum',
    openTo: 'Gelişim ve redaksiyon işleri',
    capacityNote: 'Ayda iki yeni dosya alabilirim',
    acceptingWork: true,
    services: [{ code: 'editorial.fiction', level: 'wants' }],
    genres: [{ code: 'roman', level: 'wants' }],
    version,
    ...overrides,
  };
}

test('uzmanlık API üç rolü okutur, sahibi dışında RLS yazmayı engeller ve sürümü korur', integrationOptions, async () => {
  assert.ok(databaseUrl, 'Gerçek PostgreSQL testi için EDITORBAKIS_DATABASE_URL veya DATABASE_URL gerekli');
  const pool = new Pool({ connectionString: databaseUrl });
  const fixture = {
    workspaceId: randomUUID(),
    adminId: randomUUID(),
    leadId: randomUUID(),
    editorId: randomUUID(),
    adminToken: randomBytes(32).toString('base64url'),
    leadToken: randomBytes(32).toString('base64url'),
    editorToken: randomBytes(32).toString('base64url'),
    profileId: randomUUID(),
    workId: randomUUID(),
    projectId: randomUUID(),
    projectServiceId: randomUUID(),
    operationId: randomUUID(),
    taskId: randomUUID(),
  };

  try {
    await pool.query('begin');
    await pool.query('insert into workspace (id, name) values ($1::uuid, $2)', [fixture.workspaceId, 'Uzmanlık integration test']);
    await pool.query(
      `insert into app_user (id, external_subject, display_name, email, status)
       values ($1::uuid, $2, 'Admin User', $3, 'active'),
              ($4::uuid, $5, 'Lead User', $6, 'active'),
              ($7::uuid, $8, 'Editor User', $9, 'active')`,
      [
        fixture.adminId, `integration:${fixture.adminId}`, `expertise-${fixture.adminId}@test.invalid`,
        fixture.leadId, `integration:${fixture.leadId}`, `expertise-${fixture.leadId}@test.invalid`,
        fixture.editorId, `integration:${fixture.editorId}`, `expertise-${fixture.editorId}@test.invalid`,
      ],
    );
    await pool.query(
      `insert into workspace_membership (workspace_id, user_id, role)
       values ($1::uuid, $2::uuid, 'admin'), ($1::uuid, $3::uuid, 'lead_editor'), ($1::uuid, $4::uuid, 'editor')`,
      [fixture.workspaceId, fixture.adminId, fixture.leadId, fixture.editorId],
    );
    await pool.query(
      `insert into editor_profile (id, workspace_id, user_id, display_name, headline, timezone)
       values ($1::uuid, $2::uuid, $3::uuid, 'Editor User', 'Roman editörü', 'Europe/Istanbul')`,
      [fixture.profileId, fixture.workspaceId, fixture.editorId],
    );
    await pool.query(
      `insert into work (id, workspace_id, title, author_display_name, created_by)
       values ($1::uuid, $2::uuid, 'Açık görev eseri', 'Test Yazarı', $3::uuid)`,
      [fixture.workId, fixture.workspaceId, fixture.adminId],
    );
    await pool.query(
      `insert into project (id, workspace_id, work_id, primary_editor_id, status, created_by)
       values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'active', $5::uuid)`,
      [fixture.projectId, fixture.workspaceId, fixture.workId, fixture.editorId, fixture.adminId],
    );
    await pool.query(
      `insert into project_service (id, project_id, catalog_item_id, catalog_snapshot, owner_id, status)
       select $1::uuid, $2::uuid, id, jsonb_build_object('code', code), $3::uuid, 'accepted'
         from service_catalog_item where code = 'editorial.fiction'`,
      [fixture.projectServiceId, fixture.projectId, fixture.editorId],
    );
    await pool.query(
      `insert into project_operation (id, project_service_id, operation_code, assignee_id, status)
       values ($1::uuid, $2::uuid, 'expertise-test', $3::uuid, 'in_progress')`,
      [fixture.operationId, fixture.projectServiceId, fixture.editorId],
    );
    await pool.query(
      `insert into editor_task (id, project_operation_id, title, assignee_id, status)
       values ($1::uuid, $2::uuid, 'Açık test görevi', $3::uuid, 'in_progress')`,
      [fixture.taskId, fixture.operationId, fixture.editorId],
    );
    await pool.query('commit');

    const { GET, PUT } = await import('../dist/app/api/expertise/route.js');
    for (const token of [fixture.adminToken, fixture.leadToken, fixture.editorToken]) {
      await pool.query(
        `insert into auth_session (user_id, token_hash, expires_at)
         values ($1::uuid, $2, now() + interval '1 hour')`,
        [
          token === fixture.adminToken ? fixture.adminId : token === fixture.leadToken ? fixture.leadId : fixture.editorId,
          tokenHash(token),
        ],
      );
    }

    const adminGet = await GET(requestFor(fixture.adminToken));
    const leadGet = await GET(requestFor(fixture.leadToken));
    const editorGet = await GET(requestFor(fixture.editorToken));
    for (const response of [adminGet, leadGet, editorGet]) assert.equal(response.status, 200);
    const adminBody = await json(adminGet);
    assert.equal(adminBody.editors.length, 3);
    assert.deepEqual(adminBody.editors.map((item) => item.displayName), ['Admin User', 'Editor User', 'Lead User']);
    assert.equal(adminBody.editors.find((item) => item.editorId === fixture.editorId).headline, 'Roman editörü');
    assert.equal(adminBody.editors.find((item) => item.editorId === fixture.editorId).openTaskCount, 1);
    assert.ok(adminBody.services.some((item) => item.code === 'editorial.fiction'));
    for (const code of ['editorial.fiction', 'editorial.academic', 'editorial.thought', 'editorial.children', 'editorial.life_story']) {
      assert.ok(adminBody.services.some((item) => item.code === code), `eksik hizmet: ${code}`);
    }

    const invalidService = await PUT(requestFor(fixture.editorToken, 'PUT', validPayload(0, {
      services: [{ code: 'editorial.not_real', level: 'wants' }],
    })));
    assert.equal(invalidService.status, 400);
    assert.equal((await json(invalidService)).error, 'EXPERTISE_SERVICE_INVALID');

    const invalidLevel = await PUT(requestFor(fixture.editorToken, 'PUT', validPayload(0, {
      services: [{ code: 'editorial.fiction', level: 'maybe' }],
    })));
    assert.equal(invalidLevel.status, 400);
    assert.equal((await json(invalidLevel)).error, 'EXPERTISE_LEVEL_INVALID');

    const invalidGenre = await PUT(requestFor(fixture.editorToken, 'PUT', validPayload(0, {
      genres: [{ code: 'fantasy', level: 'open' }],
    })));
    assert.equal(invalidGenre.status, 400);
    assert.equal((await json(invalidGenre)).error, 'EXPERTISE_GENRE_INVALID');

    const duplicateService = await PUT(requestFor(fixture.editorToken, 'PUT', validPayload(0, {
      services: [
        { code: 'editorial.fiction', level: 'wants' },
        { code: 'editorial.fiction', level: 'open' },
      ],
    })));
    assert.equal(duplicateService.status, 400);
    assert.equal((await json(duplicateService)).error, 'EXPERTISE_SERVICE_DUPLICATE');

    const firstWrite = await PUT(requestFor(fixture.editorToken, 'PUT', validPayload()));
    assert.equal(firstWrite.status, 200);
    const firstBody = await json(firstWrite);
    assert.equal(firstBody.expertise.editorId, fixture.editorId);
    assert.equal(firstBody.expertise.version, 0);
    assert.equal(firstBody.expertise.openTaskCount, 1);

    const secondWrite = await PUT(requestFor(fixture.editorToken, 'PUT', validPayload(0, { intro: 'İkinci sürüm' })));
    assert.equal(secondWrite.status, 200);
    assert.equal((await json(secondWrite)).expertise.version, 1);

    const staleWrite = await PUT(requestFor(fixture.editorToken, 'PUT', validPayload(0)));
    assert.equal(staleWrite.status, 409);
    assert.equal((await json(staleWrite)).error, 'VERSION_CONFLICT');

    const missingVersion = await PUT(requestFor(fixture.leadToken, 'PUT', (() => {
      const body = validPayload();
      delete body.version;
      return body;
    })()));
    assert.equal(missingVersion.status, 428);
    assert.equal((await json(missingVersion)).error, 'VERSION_REQUIRED');

    const appRoleUpdate = async (actorId, targetId) => {
      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query('set local role eb_app');
        await client.query('select eb_security.set_request_context($1::uuid, $2::uuid)', [actorId, fixture.workspaceId]);
        const result = await client.query(
          `update editor_expertise set intro = 'RLS ihlali' where workspace_id = $1::uuid and user_id = $2::uuid`,
          [fixture.workspaceId, targetId],
        );
        assert.equal(result.rowCount, 0);
        await client.query('commit');
      } finally {
        client.release();
      }
    };
    await appRoleUpdate(fixture.adminId, fixture.editorId);
    await appRoleUpdate(fixture.leadId, fixture.editorId);
    await appRoleUpdate(fixture.editorId, fixture.adminId);

    const protectedRow = await pool.query(
      `select intro, version from editor_expertise where workspace_id = $1::uuid and user_id = $2::uuid`,
      [fixture.workspaceId, fixture.editorId],
    );
    assert.equal(protectedRow.rows[0].intro, 'İkinci sürüm');
    assert.equal(protectedRow.rows[0].version, 1);
  } finally {
    await pool.query('rollback').catch(() => undefined);
    await pool.query('begin').catch(() => undefined);
    await pool.query('delete from audit_event where workspace_id = $1::uuid', [fixture.workspaceId]).catch(() => undefined);
    await pool.query('delete from editor_task where id = $1::uuid', [fixture.taskId]).catch(() => undefined);
    await pool.query('delete from project_operation where id = $1::uuid', [fixture.operationId]).catch(() => undefined);
    await pool.query('delete from project_service where id = $1::uuid', [fixture.projectServiceId]).catch(() => undefined);
    await pool.query('delete from project where id = $1::uuid', [fixture.projectId]).catch(() => undefined);
    await pool.query('delete from work where id = $1::uuid', [fixture.workId]).catch(() => undefined);
    await pool.query('delete from auth_session where user_id = any($1::uuid[])', [[fixture.adminId, fixture.leadId, fixture.editorId]]).catch(() => undefined);
    await pool.query('delete from editor_profile where id = $1::uuid', [fixture.profileId]).catch(() => undefined);
    await pool.query('delete from editor_expertise where workspace_id = $1::uuid', [fixture.workspaceId]).catch(() => undefined);
    await pool.query('delete from workspace_membership where workspace_id = $1::uuid', [fixture.workspaceId]).catch(() => undefined);
    await pool.query('delete from app_user where id = any($1::uuid[])', [[fixture.adminId, fixture.leadId, fixture.editorId]]).catch(() => undefined);
    await pool.query('delete from workspace where id = $1::uuid', [fixture.workspaceId]).catch(() => undefined);
    await pool.query('commit').catch(() => undefined);
    await pool.end();
  }
});
