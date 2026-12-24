import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { PATCH as PATCH_WORK, DELETE as DELETE_WORK } from '../dist/app/api/works/[workId]/route.js';
import { POST as RESTORE_WORK } from '../dist/app/api/works/[workId]/restore/route.js';
import { PATCH as PATCH_WORKSHOP, DELETE as DELETE_WORKSHOP } from '../dist/app/api/workshops/[cohortId]/route.js';
import { POST as RESTORE_WORKSHOP } from '../dist/app/api/workshops/[cohortId]/restore/route.js';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
const trustedDatabaseUrl = process.env.EDITORBAKIS_TRUSTED_DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl && trustedDatabaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL ve EDITORBAKIS_TRUSTED_DATABASE_URL yok; arşiv/kurtarma gerçek PostgreSQL kanıtı üretilemedi' };

const tokenHash = (token) => createHash('sha256').update(token).digest('hex');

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

async function body(response) {
  return response.json();
}

test('work ve workshop archive/restore actionları, archived PATCH kilidi, audit ve kalıcı version sınırını korur', integrationOptions, async () => {
  assert.ok(databaseUrl);
  assert.ok(trustedDatabaseUrl);
  const pool = new Pool({ connectionString: databaseUrl });
  const ids = {
    workspace: randomUUID(),
    owner: randomUUID(),
    admin: randomUUID(),
    peer: randomUUID(),
    work: randomUUID(),
    project: randomUUID(),
    template: randomUUID(),
    cohort: randomUUID(),
  };
  const ownerToken = `archive-owner-${randomUUID()}`;
  const adminToken = `archive-admin-${randomUUID()}`;
  const peerToken = `archive-peer-${randomUUID()}`;
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('insert into workspace (id, name) values ($1::uuid, $2)', [ids.workspace, 'Archive recovery integration']);
    await client.query(`insert into app_user (id, external_subject, display_name, email, status)
      values ($1::uuid, $2, 'Arşiv sahibi', $3, 'active'),
             ($4::uuid, $5, 'CEO denetim', $6, 'active'),
             ($7::uuid, $8, 'Başka editör', $9, 'active')`, [
      ids.owner, `archive:${ids.owner}`, `${ids.owner}@example.test`,
      ids.admin, `archive:${ids.admin}`, `${ids.admin}@example.test`,
      ids.peer, `archive:${ids.peer}`, `${ids.peer}@example.test`,
    ]);
    await client.query(`insert into workspace_membership (workspace_id, user_id, role)
      values ($1::uuid, $2::uuid, 'editor'), ($1::uuid, $3::uuid, 'admin'), ($1::uuid, $4::uuid, 'editor')`, [ids.workspace, ids.owner, ids.admin, ids.peer]);
    await client.query(`insert into auth_session (user_id, token_hash, expires_at)
      values ($1::uuid, $2, now() + interval '1 hour'), ($3::uuid, $4, now() + interval '1 hour'), ($5::uuid, $6, now() + interval '1 hour')`, [
      ids.owner, tokenHash(ownerToken), ids.admin, tokenHash(adminToken), ids.peer, tokenHash(peerToken),
    ]);
    await client.query(`insert into work (id, workspace_id, title, author_display_name, created_by)
      values ($1::uuid, $2::uuid, 'Arşivlenecek eser', 'Yazar', $3::uuid)`, [ids.work, ids.workspace, ids.owner]);
    await client.query(`insert into project (id, workspace_id, work_id, primary_editor_id, status, created_by)
      values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'active', $4::uuid)`, [ids.project, ids.workspace, ids.work, ids.owner]);
    await client.query(`insert into program_template (id, workspace_id, title, kind, timezone)
      values ($1::uuid, $2::uuid, 'Kurtarma şablonu', 'adult', 'Europe/Istanbul')`, [ids.template, ids.workspace]);
    await client.query(`insert into cohort (id, workspace_id, program_template_id, owner_id, title, capacity, starts_on, timezone)
      values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'Arşivlenecek atölye', 8, '2032-01-01', 'Europe/Istanbul')`, [ids.cohort, ids.workspace, ids.template, ids.owner]);
    await client.query('commit');

    const editorArchiveWork = await DELETE_WORK(request(`/api/works/${ids.work}`, ownerToken, {
      method: 'DELETE',
      body: JSON.stringify({ version: 1 }),
    }), { params: Promise.resolve({ workId: ids.work }) });
    assert.equal(editorArchiveWork.status, 403, 'eseri yalnız yönetici arşivler');

    const archiveWork = await DELETE_WORK(request(`/api/works/${ids.work}`, adminToken, {
      method: 'DELETE',
      body: JSON.stringify({ version: 1 }),
    }), { params: Promise.resolve({ workId: ids.work }) });
    assert.equal(archiveWork.status, 200);
    assert.equal((await body(archiveWork)).work.version, 2);

    const blockedWorkPatch = await PATCH_WORK(request(`/api/works/${ids.work}`, adminToken, {
      method: 'PATCH',
      body: JSON.stringify({ version: 2, title: 'Arşivli kayda yazma' }),
    }), { params: Promise.resolve({ workId: ids.work }) });
    assert.equal(blockedWorkPatch.status, 409);
    assert.equal((await body(blockedWorkPatch)).error, 'WORK_ARCHIVED');

    const restoreWork = await RESTORE_WORK(request(`/api/works/${ids.work}/restore`, adminToken, {
      method: 'POST',
      headers: { 'idempotency-key': 'work-restore-owner-1' },
      body: JSON.stringify({ version: 2, status: 'active' }),
    }), { params: Promise.resolve({ workId: ids.work }) });
    assert.equal(restoreWork.status, 200);
    assert.equal((await body(restoreWork)).work.version, 3);
    const replayWork = await RESTORE_WORK(request(`/api/works/${ids.work}/restore`, adminToken, {
      method: 'POST',
      headers: { 'idempotency-key': 'work-restore-owner-1' },
      body: JSON.stringify({ version: 2, status: 'active' }),
    }), { params: Promise.resolve({ workId: ids.work }) });
    assert.equal(replayWork.status, 200);
    assert.equal(replayWork.headers.get('idempotent-replay'), 'true');

    const blockedWorkArchivePatch = await PATCH_WORK(request(`/api/works/${ids.work}`, adminToken, {
      method: 'PATCH',
      body: JSON.stringify({ version: 3, status: 'archived' }),
    }), { params: Promise.resolve({ workId: ids.work }) });
    assert.equal(blockedWorkArchivePatch.status, 409);
    assert.equal((await body(blockedWorkArchivePatch)).error, 'WORK_ARCHIVE_USE_ACTION');

    const archiveWorkAgain = await DELETE_WORK(request(`/api/works/${ids.work}`, adminToken, {
      method: 'DELETE',
      body: JSON.stringify({ version: 3 }),
    }), { params: Promise.resolve({ workId: ids.work }) });
    assert.equal(archiveWorkAgain.status, 200);
    const adminRestoreWork = await RESTORE_WORK(request(`/api/works/${ids.work}/restore`, adminToken, {
      method: 'POST',
      body: JSON.stringify({ version: 4, status: 'planned' }),
    }), { params: Promise.resolve({ workId: ids.work }) });
    assert.equal(adminRestoreWork.status, 200);

    const updateWorkshop = await PATCH_WORKSHOP(request(`/api/workshops/${ids.cohort}`, ownerToken, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, title: 'Güncellenen atölye' }),
    }), { params: Promise.resolve({ cohortId: ids.cohort }) });
    assert.equal(updateWorkshop.status, 200);
    assert.equal((await body(updateWorkshop)).workshop.version, 2);

    const archiveWorkshop = await DELETE_WORKSHOP(request(`/api/workshops/${ids.cohort}?version=2`, ownerToken, { method: 'DELETE' }), { params: Promise.resolve({ cohortId: ids.cohort }) });
    assert.equal(archiveWorkshop.status, 200);
    assert.equal((await body(archiveWorkshop)).workshop.version, 3);
    const blockedWorkshopPatch = await PATCH_WORKSHOP(request(`/api/workshops/${ids.cohort}`, ownerToken, {
      method: 'PATCH',
      body: JSON.stringify({ version: 3, title: 'Arşivli atölyeye yazma' }),
    }), { params: Promise.resolve({ cohortId: ids.cohort }) });
    assert.equal(blockedWorkshopPatch.status, 409);
    assert.equal((await body(blockedWorkshopPatch)).error, 'WORKSHOP_ARCHIVED');

    const restoreWorkshop = await RESTORE_WORKSHOP(request(`/api/workshops/${ids.cohort}/restore`, ownerToken, {
      method: 'POST',
      headers: { 'idempotency-key': 'workshop-restore-owner-1' },
      body: JSON.stringify({ version: 3, status: 'active' }),
    }), { params: Promise.resolve({ cohortId: ids.cohort }) });
    assert.equal(restoreWorkshop.status, 200);
    assert.equal((await body(restoreWorkshop)).workshop.version, 4);
    const directVersion = await client.query('select version, status from cohort where id = $1::uuid', [ids.cohort]);
    assert.deepEqual(directVersion.rows[0], { version: 4, status: 'active' });

    const blockedWorkshopArchivePatch = await PATCH_WORKSHOP(request(`/api/workshops/${ids.cohort}`, ownerToken, {
      method: 'PATCH',
      body: JSON.stringify({ version: 4, status: 'archived' }),
    }), { params: Promise.resolve({ cohortId: ids.cohort }) });
    assert.equal(blockedWorkshopArchivePatch.status, 409);
    assert.equal((await body(blockedWorkshopArchivePatch)).error, 'WORKSHOP_ARCHIVE_USE_ACTION');

    const archiveWorkshopAgain = await DELETE_WORKSHOP(request(`/api/workshops/${ids.cohort}?version=4`, ownerToken, { method: 'DELETE' }), { params: Promise.resolve({ cohortId: ids.cohort }) });
    assert.equal(archiveWorkshopAgain.status, 200);
    const adminRestoreWorkshop = await RESTORE_WORKSHOP(request(`/api/workshops/${ids.cohort}/restore`, adminToken, {
      method: 'POST',
      body: JSON.stringify({ version: 5, status: 'planned' }),
    }), { params: Promise.resolve({ cohortId: ids.cohort }) });
    assert.equal(adminRestoreWorkshop.status, 200);

    const audit = await client.query(`select action, count(*)::int as count
      from audit_event where workspace_id = $1::uuid and action in ('work.archived', 'work.restored', 'workshop.archived', 'workshop.restored')
      group by action order by action`, [ids.workspace]);
    assert.deepEqual(audit.rows, [
      { action: 'work.archived', count: 2 },
      { action: 'work.restored', count: 2 },
      { action: 'workshop.archived', count: 2 },
      { action: 'workshop.restored', count: 2 },
    ]);
  } finally {
    await client.query('begin').catch(() => undefined);
    try {
      await client.query('set local session_replication_role = replica');
      await client.query('delete from audit_event where workspace_id = $1::uuid', [ids.workspace]);
      await client.query('delete from cohort_service where cohort_id = $1::uuid', [ids.cohort]);
      await client.query('delete from cohort where id = $1::uuid', [ids.cohort]);
      await client.query('delete from program_template where id = $1::uuid', [ids.template]);
      await client.query('delete from project where id = $1::uuid', [ids.project]);
      await client.query('delete from work where id = $1::uuid', [ids.work]);
      await client.query('delete from auth_session where user_id = any($1::uuid[])', [[ids.owner, ids.admin, ids.peer]]);
      await client.query('delete from workspace_membership where workspace_id = $1::uuid', [ids.workspace]);
      await client.query('delete from app_user where id = any($1::uuid[])', [[ids.owner, ids.admin, ids.peer]]);
      await client.query('delete from workspace where id = $1::uuid', [ids.workspace]);
      await client.query('commit');
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      client.release();
      await pool.end();
    }
  }
});
