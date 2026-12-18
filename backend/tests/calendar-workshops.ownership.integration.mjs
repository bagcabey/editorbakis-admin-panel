import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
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
    : { skip: 'EDITORBAKIS_DATABASE_URL/DATABASE_URL yok; gerçek PostgreSQL sahiplik testi çalıştırılmadı' };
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
      // Next dev compiles the first route lazily.
    }
    await wait(250);
  }
  apiProcess.kill();
  throw new Error(`Atölye/takvim API ayağa kalkmadı: ${stderr.slice(-2000)}`);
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

test('calendar/workshop ownership, safe projections, conflict, timezone, version and idempotency work against PostgreSQL', integrationOptions, async () => {
  assert.ok(databaseUrl, 'EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 iken PostgreSQL URL zorunludur');
  const pool = new Pool({ connectionString: databaseUrl });
  const fixture = { workspaceId: null, userIds: [], tokens: [] };
  let api = null;
  try {
    fixture.workspaceId = (await pool.query('insert into workspace (name) values ($1) returning id::text', [`ownership-${randomUUID()}`])).rows[0].id;
    for (const [displayName, email] of [
      ['Atölye Sahibi', `workshop-owner-${randomUUID()}@example.test`],
      ['Ekip Editörü', `workshop-peer-${randomUUID()}@example.test`],
    ]) {
      const userId = (await pool.query(
        `insert into app_user (external_subject, display_name, email, status)
         values ($1, $2, $3, 'active') returning id::text`,
        [`ownership-test:${email}`, displayName, email],
      )).rows[0].id;
      fixture.userIds.push(userId);
      await pool.query(`insert into workspace_membership (workspace_id, user_id, role) values ($1::uuid, $2::uuid, 'editor')`, [fixture.workspaceId, userId]);
      const token = randomBytes(32).toString('base64url');
      fixture.tokens.push(token);
      await pool.query(`insert into auth_session (user_id, token_hash, expires_at) values ($1::uuid, $2, now() + interval '1 hour')`, [userId, hashToken(token)]);
    }

    api = await startApi(databaseUrl);
    const ownerToken = fixture.tokens[0];
    const peerToken = fixture.tokens[1];
    const suffix = randomUUID();
    const workshopPayload = {
      title: `Sahiplik atölyesi ${suffix}`,
      kind: 'child',
      ageBand: '8-12',
      location: 'İstanbul · Kadıköy stüdyo',
      description: 'Haftalık çocuk yazarlık atölyesi.',
      capacity: 8,
      startsOn: '2031-02-03',
      endsOn: '2031-02-17',
      timezone: 'Europe/Istanbul',
      firstSessionAt: '2031-02-03T10:00:00+03:00',
      weeks: 1,
      durationMinutes: 60,
    };
    const idempotencyKey = `workshop-${suffix}`;
    const created = await request(api.baseUrl, ownerToken, '/api/workshops', {
      method: 'POST',
      headers: { 'idempotency-key': idempotencyKey },
      body: JSON.stringify(workshopPayload),
    });
    assert.equal(created.response.status, 201, JSON.stringify(created.body));
    const cohortId = created.body.workshop.id;
    const replay = await request(api.baseUrl, ownerToken, '/api/workshops', {
      method: 'POST',
      headers: { 'idempotency-key': idempotencyKey },
      body: JSON.stringify(workshopPayload),
    });
    assert.equal(replay.response.status, 200, JSON.stringify(replay.body));
    assert.equal(replay.response.headers.get('idempotent-replay'), 'true');
    assert.equal(replay.body.workshop.id, cohortId);

    const peerWorkshop = await request(api.baseUrl, peerToken, `/api/workshops/${cohortId}`);
    assert.equal(peerWorkshop.response.status, 200, JSON.stringify(peerWorkshop.body));
    assert.equal(peerWorkshop.body.workshop.projection, 'team_summary');
    assert.equal(peerWorkshop.body.plans.length, 0);
    assert.equal(peerWorkshop.body.sessions.length, 1);
    assert.equal('studentCount' in peerWorkshop.body.workshop, false);

    const ownerWorkshop = await request(api.baseUrl, ownerToken, `/api/workshops/${cohortId}`);
    assert.equal(ownerWorkshop.response.status, 200, JSON.stringify(ownerWorkshop.body));
    assert.equal(ownerWorkshop.body.workshop.canManage, true);
    assert.equal(ownerWorkshop.body.workshop.location, workshopPayload.location);
    assert.equal(ownerWorkshop.body.workshop.description, workshopPayload.description);
    assert.equal(ownerWorkshop.body.workshop.studentCount, 0);

    const ownerWorkshopList = await request(api.baseUrl, ownerToken, '/api/workshops');
    assert.equal(ownerWorkshopList.response.status, 200, JSON.stringify(ownerWorkshopList.body));
    const ownerWorkshopSummary = ownerWorkshopList.body.workshops.find((item) => item.id === cohortId);
    assert.equal(ownerWorkshopSummary.location, workshopPayload.location);
    assert.equal(ownerWorkshopSummary.description, workshopPayload.description);

    const updatedWorkshop = await request(api.baseUrl, ownerToken, `/api/workshops/${cohortId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        version: ownerWorkshop.body.workshop.version,
        location: 'İstanbul · Beşiktaş stüdyo',
        description: 'Güncellenmiş atölye açıklaması.',
      }),
    });
    assert.equal(updatedWorkshop.response.status, 200, JSON.stringify(updatedWorkshop.body));
    assert.equal(updatedWorkshop.body.workshop.location, 'İstanbul · Beşiktaş stüdyo');
    assert.equal(updatedWorkshop.body.workshop.description, 'Güncellenmiş atölye açıklaması.');

    const studentKey = `student-${suffix}`;
    const student = await request(api.baseUrl, ownerToken, `/api/workshops/${cohortId}/students`, {
      method: 'POST',
      headers: { 'idempotency-key': studentKey },
      body: JSON.stringify({ displayName: 'Gizli Öğrenci', guardianRef: 'guardian-private-ref' }),
    });
    assert.equal(student.response.status, 201, JSON.stringify(student.body));
    const studentReplay = await request(api.baseUrl, ownerToken, `/api/workshops/${cohortId}/students`, {
      method: 'POST',
      headers: { 'idempotency-key': studentKey },
      body: JSON.stringify({ displayName: 'Gizli Öğrenci', guardianRef: 'guardian-private-ref' }),
    });
    assert.equal(studentReplay.response.status, 200, JSON.stringify(studentReplay.body));
    assert.equal(studentReplay.body.student.id, student.body.student.id);

    const ownerStudents = await request(api.baseUrl, ownerToken, `/api/workshops/${cohortId}/students`);
    assert.equal(ownerStudents.response.status, 200, JSON.stringify(ownerStudents.body));
    assert.equal(ownerStudents.body.students.length, 1);
    assert.equal(ownerStudents.body.students[0].id, student.body.student.id);

    const peerStudents = await request(api.baseUrl, peerToken, `/api/workshops/${cohortId}/students`);
    assert.equal(peerStudents.response.status, 403, JSON.stringify(peerStudents.body));
    assert.equal(peerStudents.body.error, 'WORKSHOP_OWNER_REQUIRED');
    assert.doesNotMatch(JSON.stringify(peerStudents.body), /Gizli Öğrenci|guardian-private-ref|opaqueRef|studentId/);

    const ownerWorkshopAfterStudent = await request(api.baseUrl, ownerToken, `/api/workshops/${cohortId}`);
    assert.equal(ownerWorkshopAfterStudent.response.status, 200, JSON.stringify(ownerWorkshopAfterStudent.body));
    assert.equal(ownerWorkshopAfterStudent.body.workshop.studentCount, 1);

    const workspaceAfterStudent = await request(api.baseUrl, ownerToken, '/api/workspace');
    assert.equal(workspaceAfterStudent.response.status, 200, JSON.stringify(workspaceAfterStudent.body));
    assert.equal(workspaceAfterStudent.body.workshops.find((item) => item.id === cohortId).studentCount, 1);

    const secondWorkshop = await request(api.baseUrl, ownerToken, '/api/workshops', {
      method: 'POST',
      headers: { 'idempotency-key': `workshop-second-${suffix}` },
      body: JSON.stringify({
        ...workshopPayload,
        title: `İkinci atölye ${suffix}`,
        startsOn: '2031-03-03',
        endsOn: '2031-03-17',
        firstSessionAt: '2031-03-03T10:00:00+03:00',
      }),
    });
    assert.equal(secondWorkshop.response.status, 201, JSON.stringify(secondWorkshop.body));
    const secondStudent = await request(api.baseUrl, ownerToken, `/api/workshops/${secondWorkshop.body.workshop.id}/students`, {
      method: 'POST',
      headers: { 'idempotency-key': studentKey },
      body: JSON.stringify({ displayName: 'İkinci Öğrenci', guardianRef: 'guardian-second-ref' }),
    });
    assert.equal(secondStudent.response.status, 201, JSON.stringify(secondStudent.body));
    assert.notEqual(secondStudent.body.student.id, student.body.student.id);
    const secondStudents = await request(api.baseUrl, ownerToken, `/api/workshops/${secondWorkshop.body.workshop.id}/students`);
    assert.equal(secondStudents.response.status, 200, JSON.stringify(secondStudents.body));
    assert.deepEqual(secondStudents.body.students.map((item) => item.id), [secondStudent.body.student.id]);
    const firstStudentAfterCrossCohortReplay = await request(api.baseUrl, ownerToken, `/api/workshops/${cohortId}/students`, {
      method: 'POST',
      headers: { 'idempotency-key': studentKey },
      body: JSON.stringify({ displayName: 'Gizli Öğrenci', guardianRef: 'guardian-private-ref' }),
    });
    assert.equal(firstStudentAfterCrossCohortReplay.response.status, 200, JSON.stringify(firstStudentAfterCrossCohortReplay.body));
    assert.equal(firstStudentAfterCrossCohortReplay.body.student.id, student.body.student.id);

    const peerStudent = await request(api.baseUrl, peerToken, `/api/workshops/${cohortId}/students/${student.body.student.id}`);
    assert.equal(peerStudent.response.status, 403, JSON.stringify(peerStudent.body));
    assert.equal(peerStudent.body.error, 'WORKSHOP_OWNER_REQUIRED');

    const adjacent = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Bitişik toplantı',
        description: 'sahibin özel takvim ayrıntısı',
        startsAt: '2031-02-03T11:00:00+03:00',
        endsAt: '2031-02-03T12:00:00+03:00',
        timezone: 'Europe/Istanbul',
        recurrenceRule: 'FREQ=WEEKLY;COUNT=2',
      }),
    });
    assert.equal(adjacent.response.status, 201, JSON.stringify(adjacent.body));
    const eventId = adjacent.body.event.id;
    const conflict = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Çakışan blok',
        startsAt: '2031-02-03T10:30:00+03:00',
        endsAt: '2031-02-03T11:30:00+03:00',
        timezone: 'Europe/Istanbul',
      }),
    });
    assert.equal(conflict.response.status, 409, JSON.stringify(conflict.body));
    assert.equal(conflict.body.error, 'CALENDAR_TIME_CONFLICT');

    const peerCalendar = await request(api.baseUrl, peerToken, '/api/calendar?from=2031-02-03T00%3A00%3A00%2B03%3A00&to=2031-02-04T00%3A00%3A00%2B03%3A00');
    assert.equal(peerCalendar.response.status, 200, JSON.stringify(peerCalendar.body));
    const redacted = peerCalendar.body.events.find((event) => event.id === eventId);
    assert.ok(redacted);
    assert.equal(redacted.title, 'Meşgul');
    assert.equal(redacted.description, null);
    assert.equal(redacted.ownerId, null);
    assert.equal(redacted.recurrenceRule, null);

    const updated = await request(api.baseUrl, ownerToken, `/api/calendar/${eventId}`, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, title: 'Güncel toplantı', timezone: 'Europe/Istanbul' }),
    });
    assert.equal(updated.response.status, 200, JSON.stringify(updated.body));
    assert.equal(updated.body.event.version, 2);
    const stale = await request(api.baseUrl, ownerToken, `/api/calendar/${eventId}`, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, title: 'Eski sürüm' }),
    });
    assert.equal(stale.response.status, 409, JSON.stringify(stale.body));
    assert.equal(stale.body.error, 'CALENDAR_VERSION_CONFLICT');
    const foreignPatch = await request(api.baseUrl, peerToken, `/api/calendar/${eventId}`, {
      method: 'PATCH',
      body: JSON.stringify({ version: 2, title: 'Yetkisiz yazım' }),
    });
    assert.equal(foreignPatch.response.status, 403, JSON.stringify(foreignPatch.body));
    const invalidTimezone = await request(api.baseUrl, ownerToken, '/api/calendar', {
      method: 'POST',
      body: JSON.stringify({ title: 'Hatalı saat dilimi', startsAt: '2031-02-03T13:00:00+03:00', endsAt: '2031-02-03T14:00:00+03:00', timezone: 'Not/AZone' }),
    });
    assert.equal(invalidTimezone.response.status, 400, JSON.stringify(invalidTimezone.body));
    assert.equal(invalidTimezone.body.error, 'CALENDAR_TIMEZONE_INVALID');
  } finally {
    if (api?.process) api.process.kill();
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local session_replication_role = replica');
      if (fixture.workspaceId) {
        await client.query('delete from audit_event where workspace_id = $1::uuid', [fixture.workspaceId]);
        await client.query('delete from calendar_entry where workspace_id = $1::uuid', [fixture.workspaceId]);
        await client.query('delete from workshop_session where cohort_id in (select id from cohort where workspace_id = $1::uuid)', [fixture.workspaceId]);
        await client.query('delete from weekly_plan where cohort_id in (select id from cohort where workspace_id = $1::uuid)', [fixture.workspaceId]);
        await client.query('delete from student_record where cohort_id in (select id from cohort where workspace_id = $1::uuid)', [fixture.workspaceId]);
        await client.query('delete from cohort where workspace_id = $1::uuid', [fixture.workspaceId]);
        await client.query('delete from program_template where workspace_id = $1::uuid', [fixture.workspaceId]);
        await client.query('delete from auth_session where user_id = any($1::uuid[])', [fixture.userIds]);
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
