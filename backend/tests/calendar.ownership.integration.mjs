import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { buildTestApiEnvironment, resolveTestApplicationDatabaseUrl } from './helpers/test-api-env.mjs';

const databaseUrl = resolveTestApplicationDatabaseUrl();
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; gerçek PostgreSQL takvim kanıtı üretilemedi' };
const backendDirectory = fileURLToPath(new URL('..', import.meta.url));
const dataEncryptionKey = process.env.EDITORBAKIS_DATA_ENCRYPTION_KEY ?? Buffer.alloc(32, 0x45).toString('base64url');

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function getEphemeralPort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : null;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  if (!port) throw new Error('Boş test portu alınamadı');
  return port;
}

function stopApiProcess(apiProcess) {
  if (!apiProcess?.pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(apiProcess.pid), '/T', '/F'], { stdio: 'ignore' });
  else apiProcess.kill('SIGTERM');
}

async function startApi(connectionString) {
  const configuredUrl = process.env.EDITORBAKIS_API_URL?.replace(/\/$/, '');
  if (configuredUrl) return { baseUrl: configuredUrl, process: null };

  const port = await getEphemeralPort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const nextBin = join(backendDirectory, 'node_modules', 'next', 'dist', 'bin', 'next');
  const apiProcess = spawn(process.execPath, [nextBin, 'start', '-p', String(port)], {
    cwd: backendDirectory,
    env: buildTestApiEnvironment(connectionString, { dataEncryptionKey, appOrigin: baseUrl }),
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let stderr = '';
  apiProcess.stderr?.on('data', (chunk) => { stderr += chunk.toString(); });

  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/auth/me`);
      if (response.status < 500) return { baseUrl, process: apiProcess };
    } catch {
      // Next production server needs a short startup window.
    }
    await wait(250);
  }
  stopApiProcess(apiProcess);
  throw new Error(`Takvim API ayağa kalkmadı: ${stderr.slice(-2000)}`);
}

async function request(baseUrl, token, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      cookie: `eb_session=${token}`,
      'content-type': 'application/json',
      origin: baseUrl,
      ...(options.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => null);
  return { response, body };
}

test('calendar ownership, safe team projection, optimistic version, timezone and overlap are enforced', integrationOptions, async () => {
  assert.ok(databaseUrl, 'EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 iken EDITORBAKIS_DATABASE_URL zorunludur');
  const pool = new Pool({ connectionString: databaseUrl });
  const fixture = { workspaceId: null, userIds: [], tokens: [], projectId: null, workId: null };
  let api = null;
  try {
    const workspace = await pool.query(`insert into workspace (name) values ($1) returning id::text`, [`calendar-ownership-${randomUUID()}`]);
    fixture.workspaceId = workspace.rows[0].id;
    for (const [displayName, email] of [['Takvim Sahibi', `calendar-owner-${randomUUID()}@example.test`], ['Ekip Editörü', `calendar-peer-${randomUUID()}@example.test`]]) {
      const user = await pool.query(
        `insert into app_user (external_subject, display_name, email, status)
         values ($1, $2, $3, 'active') returning id::text`,
        [`calendar-test:${email}`, displayName, email],
      );
      const userId = user.rows[0].id;
      fixture.userIds.push(userId);
      await pool.query(`insert into workspace_membership (workspace_id, user_id, role) values ($1::uuid, $2::uuid, 'editor')`, [fixture.workspaceId, userId]);
      const token = randomBytes(32).toString('base64url');
      fixture.tokens.push(token);
      await pool.query(
        `insert into auth_session (user_id, token_hash, expires_at) values ($1::uuid, $2, now() + interval '1 hour')`,
        [userId, hashToken(token)],
      );
    }

    const work = await pool.query(
      `insert into work (workspace_id, title, author_display_name, created_by)
       values ($1::uuid, 'C9 bağlantı işi', 'Audit Author', $2::uuid)
       returning id::text`,
      [fixture.workspaceId, fixture.userIds[0]],
    );
    fixture.workId = work.rows[0].id;
    const project = await pool.query(
      `insert into project (workspace_id, work_id, primary_editor_id, created_by)
       values ($1::uuid, $2::uuid, $3::uuid, $3::uuid)
       returning id::text`,
      [fixture.workspaceId, fixture.workId, fixture.userIds[0]],
    );
    fixture.projectId = project.rows[0].id;

    api = await startApi(databaseUrl);
    const ownerToken = fixture.tokens[0];
    const peerToken = fixture.tokens[1];
    const ownerLinked = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Sahibin iş bağlantısı',
        projectId: fixture.projectId,
        startsAt: '2027-01-11T10:00:00+03:00',
        endsAt: '2027-01-11T11:00:00+03:00',
        timezone: 'Europe/Istanbul',
      }),
    });
    assert.equal(ownerLinked.response.status, 201, JSON.stringify(ownerLinked.body));

    const patchCandidate = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Bağlantı bekleyen kayıt',
        startsAt: '2027-01-11T14:00:00+03:00',
        endsAt: '2027-01-11T15:00:00+03:00',
        timezone: 'Europe/Istanbul',
      }),
    });
    assert.equal(patchCandidate.response.status, 201, JSON.stringify(patchCandidate.body));
    const patchLinked = await request(api.baseUrl, ownerToken, `/api/calendar/${patchCandidate.body.event.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, projectId: fixture.projectId }),
    });
    assert.equal(patchLinked.response.status, 200, JSON.stringify(patchLinked.body));
    assert.equal(patchLinked.body.event.projectId, fixture.projectId);

    const peerPatch = await request(api.baseUrl, peerToken, `/api/calendar/${patchCandidate.body.event.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ version: 2, projectId: fixture.projectId }),
    });
    assert.equal(peerPatch.response.status, 403, JSON.stringify(peerPatch.body));
    assert.equal(peerPatch.body.error, 'CALENDAR_OWNER_REQUIRED');

    const peerLinked = await request(api.baseUrl, peerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Başkasının iş bağlantısı',
        projectId: fixture.projectId,
        startsAt: '2027-01-11T12:00:00+03:00',
        endsAt: '2027-01-11T13:00:00+03:00',
        timezone: 'Europe/Istanbul',
      }),
    });
    assert.equal(peerLinked.response.status, 403, JSON.stringify(peerLinked.body));
    assert.equal(peerLinked.body.error, 'CALENDAR_LINK_NOT_ALLOWED');

    const ownerEvent = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Sahibin çalışma bloğu',
        description: 'Yalnızca sahibinin ayrıntısı',
        eventKind: 'work',
        visibility: 'team_summary',
        timezone: 'Europe/Istanbul',
        startsAt: '2027-01-10T10:00:00+03:00',
        endsAt: '2027-01-10T11:00:00+03:00',
      }),
    });
    assert.equal(ownerEvent.response.status, 201, JSON.stringify(ownerEvent.body));
    assert.equal(ownerEvent.body.event.version, 1);
    const ownerEventId = ownerEvent.body.event.id;

    const overlap = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Çakışan kayıt',
        startsAt: '2027-01-10T10:30:00+03:00',
        endsAt: '2027-01-10T11:30:00+03:00',
        timezone: 'Europe/Istanbul',
      }),
    });
    assert.equal(overlap.response.status, 409);
    assert.equal(overlap.body.error, 'CALENDAR_TIME_CONFLICT');

    const peerEvent = await request(api.baseUrl, peerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Diğer editörün bloğu',
        description: 'Peer özel notu',
        startsAt: '2027-01-10T10:30:00+03:00',
        endsAt: '2027-01-10T11:30:00+03:00',
        timezone: 'Europe/Istanbul',
      }),
    });
    assert.equal(peerEvent.response.status, 201, 'çakışma yalnız aynı editörün planında engellenir');

    const concurrentResults = await Promise.all([1, 2].map((index) => request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: `Eşzamanlı blok ${index}`,
        startsAt: '2027-01-10T12:00:00+03:00',
        endsAt: '2027-01-10T13:00:00+03:00',
        timezone: 'Europe/Istanbul',
      }),
    })));
    assert.deepEqual(concurrentResults.map((result) => result.response.status).sort((a, b) => a - b), [201, 409], 'aynı editör için yarışan iki kayıt yalnızca bir kez kabul edilmeli');

    const privateEvent = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Özel blok',
        description: 'Gizli ayrıntı',
        visibility: 'private',
        startsAt: '2027-01-10T14:00:00+03:00',
        endsAt: '2027-01-10T15:00:00+03:00',
        timezone: 'Europe/Istanbul',
      }),
    });
    assert.equal(privateEvent.response.status, 201);

    const peerCalendar = await request(api.baseUrl, peerToken, '/api/calendar?from=2027-01-10T00%3A00%3A00%2B03%3A00&to=2027-01-11T00%3A00%3A00%2B03%3A00');
    assert.equal(peerCalendar.response.status, 200);
    const peerVisible = peerCalendar.body.events;
    const ownerSummary = peerVisible.find((event) => event.id === ownerEventId);
    assert.ok(ownerSummary, 'ekip özeti team_summary etkinliği göstermeli');
    assert.equal(ownerSummary.description, null, 'başka editörün özel notu özet sorgusuna sızmamalı');
    assert.equal(peerVisible.some((event) => event.id === privateEvent.body.event.id), false, 'private etkinlik ekip özetine sızmamalı');

    const ownerDetail = await request(api.baseUrl, ownerToken, `/api/calendar/${ownerEventId}`);
    assert.equal(ownerDetail.response.status, 200);
    assert.equal(ownerDetail.body.event.description, 'Yalnızca sahibinin ayrıntısı');
    const peerDetail = await request(api.baseUrl, peerToken, `/api/calendar/${ownerEventId}`);
    assert.equal(peerDetail.response.status, 200);
    assert.equal(peerDetail.body.event.description, null);

    const updated = await request(api.baseUrl, ownerToken, `/api/calendar/${ownerEventId}`, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, title: 'Güncellenmiş çalışma bloğu', timezone: 'Europe/Istanbul' }),
    });
    assert.equal(updated.response.status, 200);
    assert.equal(updated.body.event.version, 2);

    const staleUpdate = await request(api.baseUrl, ownerToken, `/api/calendar/${ownerEventId}`, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, title: 'Eski sürüm yazımı' }),
    });
    assert.equal(staleUpdate.response.status, 409);
    assert.equal(staleUpdate.body.error, 'CALENDAR_VERSION_CONFLICT');
    assert.equal(staleUpdate.body.details.currentVersion, 2);

    const foreignPatch = await request(api.baseUrl, peerToken, `/api/calendar/${ownerEventId}`, {
      method: 'PATCH',
      body: JSON.stringify({ version: 2, title: 'Yetkisiz değişiklik' }),
    });
    assert.equal(foreignPatch.response.status, 403);
    assert.equal(foreignPatch.body.error, 'CALENDAR_OWNER_REQUIRED');

    const foreignDelete = await request(api.baseUrl, peerToken, `/api/calendar/${ownerEventId}`, {
      method: 'DELETE',
      body: JSON.stringify({ version: 2 }),
    });
    assert.equal(foreignDelete.response.status, 404);
    assert.equal(foreignDelete.body.error, 'EVENT_NOT_FOUND');

    const staleDelete = await request(api.baseUrl, ownerToken, `/api/calendar/${ownerEventId}`, {
      method: 'DELETE',
      body: JSON.stringify({ version: 1 }),
    });
    assert.equal(staleDelete.response.status, 409);
    assert.equal(staleDelete.body.details.currentVersion, 2);

    const invalidTimezone = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({ title: 'Geçersiz bölge', startsAt: '2027-01-10T16:00:00+03:00', endsAt: '2027-01-10T17:00:00+03:00', timezone: 'Not/AZone' }),
    });
    assert.equal(invalidTimezone.response.status, 400);
    assert.equal(invalidTimezone.body.error, 'CALENDAR_TIMEZONE_INVALID');

    const implicitTimezone = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({ title: 'Ofsetsiz saat', startsAt: '2027-01-10T16:00', endsAt: '2027-01-10T17:00', timezone: 'Europe/Istanbul' }),
    });
    assert.equal(implicitTimezone.response.status, 400);
    assert.equal(implicitTimezone.body.error, 'CALENDAR_STARTSAT_INVALID');

    const invalidRange = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({ title: 'Ters aralık', startsAt: '2027-01-10T18:00:00+03:00', endsAt: '2027-01-10T17:00:00+03:00', timezone: 'Europe/Istanbul' }),
    });
    assert.equal(invalidRange.response.status, 400);
    assert.equal(invalidRange.body.error, 'CALENDAR_TIME_RANGE_INVALID');

    const ownerDelete = await request(api.baseUrl, ownerToken, `/api/calendar/${ownerEventId}`, {
      method: 'DELETE',
      body: JSON.stringify({ version: 2 }),
    });
    assert.equal(ownerDelete.response.status, 200);
    assert.equal(ownerDelete.body.event.status, 'cancelled');
    assert.equal(ownerDelete.body.event.version, 3);
  } finally {
    stopApiProcess(api?.process);
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local session_replication_role = replica');
      if (fixture.workspaceId) {
        await client.query('delete from audit_event where workspace_id = $1::uuid', [fixture.workspaceId]);
        await client.query('delete from calendar_entry where workspace_id = $1::uuid', [fixture.workspaceId]);
        await client.query('delete from project where workspace_id = $1::uuid', [fixture.workspaceId]);
        await client.query('delete from work where workspace_id = $1::uuid', [fixture.workspaceId]);
        await client.query('delete from auth_session where user_id = any($1::uuid[])', [fixture.userIds]);
        await client.query('delete from editor_profile where workspace_id = $1::uuid', [fixture.workspaceId]);
        await client.query('delete from workspace_membership where workspace_id = $1::uuid', [fixture.workspaceId]);
        await client.query('delete from app_user where id = any($1::uuid[])', [fixture.userIds]);
        await client.query('delete from workspace where id = $1::uuid', [fixture.workspaceId]);
      }
      await client.query('commit');
    } catch (cleanupError) {
      await client.query('rollback');
      throw cleanupError;
    } finally {
      client.release();
      await pool.end();
    }
  }
});
