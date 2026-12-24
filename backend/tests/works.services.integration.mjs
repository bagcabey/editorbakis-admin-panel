import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { GET, POST } from '../dist/app/api/works/route.js';
import { GET as GET_CATALOG } from '../dist/app/api/works/catalog/route.js';
import { GET as GET_WORK, PATCH as PATCH_WORK } from '../dist/app/api/works/[workId]/route.js';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; gerçek PostgreSQL works/service kanıtı üretilemedi' };

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function request(path, token, init = {}) {
  return new Request(`http://local${path}`, {
    ...init,
    headers: {
      ...sameOriginHeaders(),
      cookie: `eb_session=${token}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
}

async function seedCatalog(client) {
  await client.query(`
    insert into service_catalog_item (code, canonical_name, domain, item_kind, data_class, publicly_selectable)
    values
      ('editorial.first_read', 'İlk okuma', 'editorial', 'client_service', 'manuscript', true),
      ('editorial.copy_edit', 'Redaksiyon', 'editorial', 'client_service', 'manuscript', true),
      ('education.one_to_one', 'Birebir yazarlık eğitimi', 'education', 'education_program', 'student_sensitive', true)
    on conflict (code) do update set
      canonical_name = excluded.canonical_name,
      domain = excluded.domain,
      item_kind = excluded.item_kind,
      data_class = excluded.data_class,
      publicly_selectable = excluded.publicly_selectable,
      active = true
  `);
}

async function cleanup(client, workspaceId, userIds) {
  await client.query('begin');
  try {
    // audit_event is append-only in production; this test uses a unique workspace
    // and disables triggers only while removing its own fixture.
    await client.query('set local session_replication_role = replica');
    await client.query('delete from audit_event where workspace_id = $1::uuid', [workspaceId]);
    await client.query(`delete from editor_task where project_operation_id in (
      select po.id from project_operation po
      join project_service ps on ps.id = po.project_service_id
      join project p on p.id = ps.project_id
      where p.workspace_id = $1::uuid
    )`, [workspaceId]);
    await client.query(`delete from project_operation where project_service_id in (
      select ps.id from project_service ps join project p on p.id = ps.project_id where p.workspace_id = $1::uuid
    )`, [workspaceId]);
    await client.query(`delete from project_service where project_id in (select id from project where workspace_id = $1::uuid)`, [workspaceId]);
    await client.query('delete from project where workspace_id = $1::uuid', [workspaceId]);
    await client.query('delete from work where workspace_id = $1::uuid', [workspaceId]);
    // work_sync_author creates one workspace-owned author per distinct fixture name.
    await client.query('delete from author where workspace_id = $1::uuid', [workspaceId]);
    await client.query('delete from auth_session where user_id = any($1::uuid[])', [userIds]);
    await client.query('delete from workspace_membership where workspace_id = $1::uuid', [workspaceId]);
    await client.query('delete from app_user where id = any($1::uuid[])', [userIds]);
    await client.query('delete from workspace where id = $1::uuid', [workspaceId]);
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  }
}

test('works route creates catalog-backed owner chain and shares the author display name', integrationOptions, async () => {
  assert.ok(databaseUrl, 'EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 iken EDITORBAKIS_DATABASE_URL zorunludur');
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  const workspaceId = randomUUID();
  const editorA = randomUUID();
  const editorB = randomUUID();
  const otherWorkspace = randomUUID();
  const editorC = randomUUID();
  const tokenA = `works-a-${randomUUID()}`;
  const tokenB = `works-b-${randomUUID()}`;
  const tokenC = `works-c-${randomUUID()}`;
  const userIds = [editorA, editorB, editorC];

  try {
    await client.query('begin');
    await client.query('insert into workspace (id, name) values ($1::uuid, $2)', [workspaceId, `works-test-${workspaceId}`]);
    await client.query('insert into workspace (id, name) values ($1::uuid, $2)', [otherWorkspace, `works-other-${otherWorkspace}`]);
    await client.query(`insert into app_user (id, external_subject, display_name, email, status)
      values ($1::uuid, $2, 'Editör A', $3, 'active'), ($4::uuid, $5, 'Editör B', $6, 'active'), ($7::uuid, $8, 'Editör C', $9, 'active')`, [
      editorA, `works:${editorA}`, `${editorA}@example.test`, editorB, `works:${editorB}`, `${editorB}@example.test`, editorC, `works:${editorC}`, `${editorC}@example.test`,
    ]);
    await client.query(`insert into workspace_membership (workspace_id, user_id, role)
      values ($1::uuid, $2::uuid, 'admin'), ($1::uuid, $3::uuid, 'editor'), ($4::uuid, $5::uuid, 'editor')`, [workspaceId, editorA, editorB, otherWorkspace, editorC]);
    await client.query(`insert into auth_session (user_id, token_hash, expires_at)
      values ($1::uuid, $2, now() + interval '1 hour'), ($3::uuid, $4, now() + interval '1 hour'), ($5::uuid, $6, now() + interval '1 hour')`, [editorA, tokenHash(tokenA), editorB, tokenHash(tokenB), editorC, tokenHash(tokenC)]);
    await seedCatalog(client);
    await client.query('commit');

    const catalogResponse = await GET_CATALOG(request('/api/works/catalog', tokenA));
    assert.equal(catalogResponse.status, 200);
    const catalogBody = await catalogResponse.json();
    assert.ok(catalogBody.services.some((service) => service.code === 'editorial.first_read'));
    assert.ok(catalogBody.services.every((service) => service.domain === 'editorial' && service.kind === 'client_service'));

    const createResponse = await POST(request('/api/works', tokenA, {
      method: 'POST',
      body: JSON.stringify({
        // Valid client input is limited to the route's allowlist. The ownership
        // chain below is created from the authenticated actor on the server.
        title: 'Kediler ve Sessizlik',
        authorDisplayName: 'Deniz Aras',
        serviceCodes: ['editorial.first_read', 'editorial.copy_edit'],
        committedDue: '2026-12-23T12:00:00.000Z',
      }),
    }));
    assert.equal(createResponse.status, 201);
    const created = await createResponse.json();
    assert.equal(created.work.title, 'Kediler ve Sessizlik');
    assert.deepEqual(created.work.serviceCodes, ['editorial.first_read', 'editorial.copy_edit']);

    const clientOwnedChainFields = await POST(request('/api/works', tokenA, {
      method: 'POST',
      body: JSON.stringify({
        title: 'Sunucu zinciri reddedilmeli',
        authorDisplayName: 'Deniz Aras',
        serviceCodes: ['editorial.first_read'],
        ownerId: editorB,
      }),
    }));
    assert.equal(clientOwnedChainFields.status, 400);
    const clientOwnedChainError = await clientOwnedChainFields.json();
    assert.equal(clientOwnedChainError.error, 'UNKNOWN_FIELD');
    assert.deepEqual(clientOwnedChainError.details?.fields, ['ownerId']);

    const chain = await client.query(`
      select w.created_by::text as created_by,
             p.primary_editor_id::text as primary_editor_id,
             ps.owner_id::text as service_owner_id,
             po.assignee_id::text as operation_assignee_id,
             et.assignee_id::text as task_assignee_id,
             ps.catalog_snapshot->>'code' as snapshot_code,
             po.operation_code,
             et.status as task_status
      from work w
      join project p on p.work_id = w.id
      join project_service ps on ps.project_id = p.id
      join project_operation po on po.project_service_id = ps.id
      join editor_task et on et.project_operation_id = po.id
      where w.id = $1::uuid
      order by po.operation_code`, [created.work.id]);
    assert.equal(chain.rows.length, 2);
    for (const row of chain.rows) {
      assert.equal(row.created_by, editorA);
      assert.equal(row.primary_editor_id, editorA);
      assert.equal(row.service_owner_id, editorA);
      assert.equal(row.operation_assignee_id, editorA);
      assert.equal(row.task_assignee_id, editorA);
      assert.equal(row.task_status, 'planned');
    }
    assert.deepEqual(chain.rows.map((row) => row.snapshot_code).sort(), ['editorial.copy_edit', 'editorial.first_read']);

    const ownerList = await GET(request('/api/works', tokenA));
    assert.equal(ownerList.status, 200);
    const ownerBody = await ownerList.json();
    const ownerWork = ownerBody.works.find((work) => work.id === created.work.id);
    assert.equal(ownerWork.canManage, true);
    assert.equal('primaryEditorId' in ownerWork, false);
    assert.equal('ownerId' in ownerWork.services[0], false);
    assert.equal('task' in ownerWork, false);
    assert.equal('operations' in ownerWork, false);

    const teamList = await GET(request('/api/works', tokenB));
    const teamWork = (await teamList.json()).works.find((work) => work.id === created.work.id);
    assert.equal(teamWork.canManage, false);
    assert.equal(teamWork.primaryEditorName, 'Editör A');
    assert.equal('primaryEditorId' in teamWork, false);
    assert.equal('ownerId' in teamWork.services[0], false);

    const ownerDetailResponse = await GET_WORK(request(`/api/works/${created.work.id}`, tokenA), { params: Promise.resolve({ workId: created.work.id }) });
    assert.equal(ownerDetailResponse.status, 200);
    const ownerDetail = await ownerDetailResponse.json();
    assert.equal(ownerDetail.work.canManage, true);
    assert.equal(ownerDetail.operations.length, 2);
    assert.ok(ownerDetail.operations.every((operation) => !('progressNote' in operation) && !('blocker' in operation) && !('assigneeId' in operation)));

    const teamDetailResponse = await GET_WORK(request(`/api/works/${created.work.id}`, tokenB), { params: Promise.resolve({ workId: created.work.id }) });
    assert.equal(teamDetailResponse.status, 200);
    const teamDetail = await teamDetailResponse.json();
    assert.equal(teamDetail.work.canManage, false);
    assert.equal(teamDetail.work.title, 'Çalışma');
    assert.equal(teamDetail.work.authorDisplayName, 'Deniz Aras');
    assert.equal('operations' in teamDetail, false);
    assert.equal('progressNote' in teamDetail, false);
    assert.equal('blocker' in teamDetail, false);

    const forbiddenPatch = await PATCH_WORK(request(`/api/works/${created.work.id}`, tokenB, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, title: 'Başkasının işine yazma' }),
    }), { params: Promise.resolve({ workId: created.work.id }) });
    assert.equal(forbiddenPatch.status, 403);
    assert.deepEqual(await forbiddenPatch.json(), { error: 'INSUFFICIENT_ROLE' });

    await client.query(`update project_service ps set owner_id = $2::uuid
      where ps.project_id = (select p.id from project p where p.work_id = $1::uuid)
        and ps.catalog_item_id = (select id from service_catalog_item where code = 'editorial.first_read')`, [created.work.id, editorB]);
    await client.query(`update project_operation po set assignee_id = $2::uuid
      where po.project_service_id in (
        select ps.id from project_service ps join project p on p.id = ps.project_id
        join service_catalog_item sci on sci.id = ps.catalog_item_id
        where p.work_id = $1::uuid and sci.code = 'editorial.first_read'
      )`, [created.work.id, editorB]);
    const privateServicePatch = await PATCH_WORK(request(`/api/works/${created.work.id}`, tokenA, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, serviceCodes: ['editorial.copy_edit'] }),
    }), { params: Promise.resolve({ workId: created.work.id }) });
    assert.equal(privateServicePatch.status, 403);
    assert.deepEqual(await privateServicePatch.json(), { error: 'WORK_SERVICE_OWNER_REQUIRED' });
    await client.query(`update project_service ps set owner_id = $2::uuid
      where ps.project_id = (select p.id from project p where p.work_id = $1::uuid)
        and ps.catalog_item_id = (select id from service_catalog_item where code = 'editorial.first_read')`, [created.work.id, editorA]);
    await client.query(`update project_operation po set assignee_id = $2::uuid
      where po.project_service_id in (
        select ps.id from project_service ps join project p on p.id = ps.project_id
        join service_catalog_item sci on sci.id = ps.catalog_item_id
        where p.work_id = $1::uuid and sci.code = 'editorial.first_read'
      )`, [created.work.id, editorA]);

    const updateResponse = await PATCH_WORK(request(`/api/works/${created.work.id}`, tokenA, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, serviceCodes: ['editorial.copy_edit'] }),
    }), { params: Promise.resolve({ workId: created.work.id }) });
    assert.equal(updateResponse.status, 200);
    assert.equal((await updateResponse.json()).work.version, 2);
    const updatedDetailResponse = await GET_WORK(request(`/api/works/${created.work.id}`, tokenA), { params: Promise.resolve({ workId: created.work.id }) });
    const updatedDetail = await updatedDetailResponse.json();
    assert.deepEqual(updatedDetail.services.map((service) => service.code), ['editorial.copy_edit']);
    assert.equal(updatedDetail.operations.length, 1);

    const operationBefore = updatedDetail.operations[0];
    assert.ok(Number.isInteger(operationBefore.version));
    assert.ok(Number.isInteger(operationBefore.taskVersion));
    const operationPatch = await PATCH_WORK(request(`/api/works/${created.work.id}`, tokenA, {
      method: 'PATCH',
      body: JSON.stringify({
        version: 2,
        operations: [{
          id: operationBefore.id,
          version: operationBefore.version,
          status: 'in_progress',
          taskId: operationBefore.taskId,
          taskVersion: operationBefore.taskVersion,
          taskStatus: 'in_progress',
          progress: 65,
        }],
      }),
    }), { params: Promise.resolve({ workId: created.work.id }) });
    assert.equal(operationPatch.status, 200);
    assert.equal((await operationPatch.json()).work.version, 3);

    const operationDetailResponse = await GET_WORK(request(`/api/works/${created.work.id}`, tokenA), { params: Promise.resolve({ workId: created.work.id }) });
    const operationDetail = await operationDetailResponse.json();
    assert.equal(operationDetail.operations[0].status, 'in_progress');
    assert.equal(operationDetail.operations[0].taskStatus, 'in_progress');
    assert.equal(Number(operationDetail.operations[0].progress), 65);
    assert.equal(operationDetail.operations[0].version, operationBefore.version + 1);
    assert.equal(operationDetail.operations[0].taskVersion, operationBefore.taskVersion + 1);

    const forbiddenOperationPatch = await PATCH_WORK(request(`/api/works/${created.work.id}`, tokenB, {
      method: 'PATCH',
      body: JSON.stringify({
        version: 3,
        operations: [{
          id: operationDetail.operations[0].id,
          version: operationDetail.operations[0].version,
          status: 'completed',
        }],
      }),
    }), { params: Promise.resolve({ workId: created.work.id }) });
    assert.equal(forbiddenOperationPatch.status, 403);
    assert.deepEqual(await forbiddenOperationPatch.json(), { error: 'INSUFFICIENT_ROLE' });

    const unknownPatch = await PATCH_WORK(request(`/api/works/${created.work.id}`, tokenA, {
      method: 'PATCH',
      body: JSON.stringify({ version: 3, displayName: 'Sessizce yutulmamalı' }),
    }), { params: Promise.resolve({ workId: created.work.id }) });
    assert.equal(unknownPatch.status, 400);
    assert.equal((await unknownPatch.json()).error, 'UNKNOWN_FIELD');

    const staleOperationPatch = await PATCH_WORK(request(`/api/works/${created.work.id}`, tokenA, {
      method: 'PATCH',
      body: JSON.stringify({
        version: 3,
        operations: [{
          id: operationDetail.operations[0].id,
          version: operationBefore.version,
          status: 'closed',
        }],
      }),
    }), { params: Promise.resolve({ workId: created.work.id }) });
    assert.equal(staleOperationPatch.status, 409);

    const stalePatch = await PATCH_WORK(request(`/api/works/${created.work.id}`, tokenA, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, title: 'Eski sürüm' }),
    }), { params: Promise.resolve({ workId: created.work.id }) });
    assert.equal(stalePatch.status, 409);

    const originalTaskSnapshot = (await client.query(`
      select et.id::text as id, et.assignee_id::text as assignee_id, et.progress, et.status
      from editor_task et
      join project_operation po on po.id = et.project_operation_id
      join project_service ps on ps.id = po.project_service_id
      join project p on p.id = ps.project_id
      where p.work_id = $1::uuid
      order by et.id`, [created.work.id])).rows.map((row) => ({
      id: row.id,
      assignee_id: row.assignee_id,
      progress: Number(row.progress),
      status: row.status,
    }));

    const otherActorCreate = await POST(request('/api/works', tokenB, {
      method: 'POST',
      body: JSON.stringify({
        title: 'Editör B kendi işi',
        authorDisplayName: 'Başka Yazar',
        serviceCodes: ['editorial.first_read'],
      }),
    }));
    // Eser açma yalnız yöneticinindir; editör denemesi 403 döner ve iz bırakmaz.
    assert.equal(otherActorCreate.status, 403);
    assert.deepEqual(await otherActorCreate.json(), { error: 'INSUFFICIENT_ROLE' });
    const originalAfterOtherActor = await client.query(`
      select et.id::text as id, et.assignee_id::text as assignee_id, et.progress, et.status
      from editor_task et
      join project_operation po on po.id = et.project_operation_id
      join project_service ps on ps.id = po.project_service_id
      join project p on p.id = ps.project_id
      where p.work_id = $1::uuid
      order by et.id`, [created.work.id]);
    assert.deepEqual(originalAfterOtherActor.rows.map((row) => ({
      id: row.id,
      assignee_id: row.assignee_id,
      progress: Number(row.progress),
      status: row.status,
    })), originalTaskSnapshot);

    const crossWorkspaceList = await GET(request('/api/works', tokenC));
    assert.equal(crossWorkspaceList.status, 200);
    assert.equal((await crossWorkspaceList.json()).works.some((work) => work.id === created.work.id), false);

    const educationResponse = await POST(request('/api/works', tokenA, {
      method: 'POST',
      body: JSON.stringify({ title: 'Eğitim olmamalı', authorDisplayName: 'Yazar', serviceCodes: ['education.one_to_one'] }),
    }));
    assert.equal(educationResponse.status, 403);
    assert.deepEqual(await educationResponse.json(), { error: 'SERVICE_NOT_ALLOWED' });

    const unknownResponse = await POST(request('/api/works', tokenA, {
      method: 'POST',
      body: JSON.stringify({ title: 'Bilinmeyen katalog', authorDisplayName: 'Yazar', serviceCodes: ['editorial.unknown'] }),
    }));
    assert.equal(unknownResponse.status, 404);
    assert.deepEqual(await unknownResponse.json(), { error: 'SERVICE_NOT_FOUND' });

    const duplicateResponse = await POST(request('/api/works', tokenA, {
      method: 'POST',
      body: JSON.stringify({ title: 'Tekrarlı katalog', authorDisplayName: 'Yazar', serviceCodes: ['editorial.first_read', 'editorial.first_read'] }),
    }));
    assert.equal(duplicateResponse.status, 400);
    assert.deepEqual(await duplicateResponse.json(), { error: 'WORK_INPUT_INVALID' });

    const mixedResponse = await POST(request('/api/works', tokenA, {
      method: 'POST',
      body: JSON.stringify({ title: 'Atomik rollback', authorDisplayName: 'Yazar', serviceCodes: ['editorial.first_read', 'editorial.unknown'] }),
    }));
    assert.equal(mixedResponse.status, 404);
    const rollbackCheck = await client.query('select count(*)::int as count from work where workspace_id = $1::uuid and title = $2', [workspaceId, 'Atomik rollback']);
    assert.equal(rollbackCheck.rows[0].count, 0);
  } finally {
    await cleanup(client, workspaceId, userIds).catch(() => undefined);
    client.release();
    await pool.end();
  }
});
