import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const backendDirectory = fileURLToPath(new URL('..', import.meta.url));

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function requestFor(token, body, idempotencyKey) {
  return new Request('http://local.test/api/workshops', {
    method: 'POST',
    headers: sameOriginHeaders({
      cookie: `eb_session=${token}`,
      'content-type': 'application/json',
      'idempotency-key': idempotencyKey,
    }),
    body: JSON.stringify(body),
  });
}

async function json(response) {
  return response.json().catch(() => null);
}

test('QA regression: the admin panel workshop payload must not return UNKNOWN_FIELD', async () => {
  assert.ok(databaseUrl);
  const pool = new Pool({ connectionString: databaseUrl });
  const fixture = {
    workspaceId: randomUUID(),
    userId: randomUUID(),
    token: randomBytes(32).toString('base64url'),
  };
  const idempotencyKey = `qa-workshop-${randomUUID()}`;
  const payload = {
    title: `QA atölyesi ${fixture.workspaceId}`,
    kind: 'adult',
    startsOn: '2032-04-05',
    endsOn: '2032-04-26',
    timezone: 'Europe/Istanbul',
    capacity: 5,
    firstSessionAt: '2032-04-05T10:00:00+03:00',
    weeks: 2,
    durationMinutes: 90,
    serviceCodes: ['education.group_five'],
    location: 'Zoom',
    description: 'QA açıklaması',
  };

  try {
    await pool.query('begin');
    await pool.query('insert into workspace (id, name) values ($1::uuid, $2)', [fixture.workspaceId, 'QA UNKNOWN_FIELD workspace']);
    await pool.query(
      `insert into app_user (id, external_subject, display_name, email, status)
       values ($1::uuid, $2, 'QA Yönetici', $3, 'active')`,
      [fixture.userId, `qa-unknown-field:${fixture.userId}`, `qa-${fixture.userId}@example.test`],
    );
    await pool.query(
      `insert into workspace_membership (workspace_id, user_id, role)
       values ($1::uuid, $2::uuid, 'admin')`,
      [fixture.workspaceId, fixture.userId],
    );
    await pool.query(
      `insert into auth_session (user_id, token_hash, expires_at)
       values ($1::uuid, $2, now() + interval '1 hour')`,
      [fixture.userId, tokenHash(fixture.token)],
    );
    await pool.query('commit');

    const { POST } = await import('../dist/app/api/workshops/route.js');
    const createdResponse = await POST(requestFor(fixture.token, payload, idempotencyKey));
    const createdBody = await json(createdResponse);
    assert.equal(
      createdResponse.status,
      201,
      `UI atölye payloadı UNKNOWN_FIELD üretmemeli: ${JSON.stringify(createdBody)}`,
    );
    assert.notEqual(createdBody?.error, 'UNKNOWN_FIELD');

    const cohortId = createdBody?.workshop?.id;
    assert.ok(cohortId);
    const saved = await pool.query(
      `select location, description from cohort where id = $1::uuid and workspace_id = $2::uuid`,
      [cohortId, fixture.workspaceId],
    );
    assert.deepEqual(saved.rows[0], { location: 'Zoom', description: 'QA açıklaması' });

    const replayResponse = await POST(requestFor(fixture.token, payload, idempotencyKey));
    const replayBody = await json(replayResponse);
    assert.equal(replayResponse.status, 200, JSON.stringify(replayBody));
    assert.equal(replayResponse.headers.get('idempotent-replay'), 'true');
    assert.equal(replayBody?.workshop?.id, cohortId);
  } finally {
    await pool.query('rollback').catch(() => undefined);
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local session_replication_role = replica');
      await client.query('delete from audit_event where workspace_id = $1::uuid', [fixture.workspaceId]);
      await client.query('delete from calendar_entry where workspace_id = $1::uuid', [fixture.workspaceId]);
      await client.query('delete from workshop_session where cohort_id in (select id from cohort where workspace_id = $1::uuid)', [fixture.workspaceId]);
      await client.query('delete from weekly_plan where cohort_id in (select id from cohort where workspace_id = $1::uuid)', [fixture.workspaceId]);
      await client.query('delete from student_record where cohort_id in (select id from cohort where workspace_id = $1::uuid)', [fixture.workspaceId]);
      await client.query('delete from cohort where workspace_id = $1::uuid', [fixture.workspaceId]);
      await client.query('delete from program_template where workspace_id = $1::uuid', [fixture.workspaceId]);
      await client.query('delete from auth_session where user_id = $1::uuid', [fixture.userId]);
      await client.query('delete from workspace_membership where workspace_id = $1::uuid', [fixture.workspaceId]);
      await client.query('delete from app_user where id = $1::uuid', [fixture.userId]);
      await client.query('delete from workspace where id = $1::uuid', [fixture.workspaceId]);
      await client.query('commit');
    } catch (cleanupError) {
      await client.query('rollback').catch(() => undefined);
      throw cleanupError;
    } finally {
      client.release();
      await pool.end();
    }
  }
});

test('QA contract: an actually unknown workshop field is rejected once as UNKNOWN_FIELD', async () => {
  const { assertAllowedFields } = await import('../dist/app/api/workshops/_shared.js');
  assert.throws(
    () => assertAllowedFields({ title: 'Geçerli', definitelyUnknown: true }, ['title']),
    (error) => error?.code === 'UNKNOWN_FIELD' && error?.details?.fields?.length === 1 && error.details.fields[0] === 'definitelyUnknown',
  );
});

test('QA regression contract: every workshop field emitted by the new panel is accepted by the route allow-list', async () => {
  const [frontendSource, routeSource] = await Promise.all([
    readFile(join(backendDirectory, 'src', 'app', 'panel', 'screens', 'atolyeler.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', 'route.ts'), 'utf8'),
  ]);
  const createCall = frontendSource.match(/await api\(\s*['"]\/api\/workshops['"][\s\S]*?serviceCodes\s*\}\s*\);/s)?.[0] ?? '';
  assert.notEqual(createCall, '', 'Yeni panel atölye oluşturma payloadı bulunamadı');
  for (const field of ['title', 'kind', 'ageBand', 'location', 'description', 'startsOn', 'endsOn', 'timezone', 'capacity', 'firstSessionAt', 'weeks', 'durationMinutes', 'serviceCodes']) {
    assert.match(createCall, new RegExp(`\\b${field}\\s*(?::|,|\\})`), `Yeni panel atölye payloadında alan eksik: ${field}`);
  }
  const allowList = routeSource.match(/assertAllowedFields\(body,\s*\[([\s\S]*?)\]\)/)?.[1] ?? '';
  const routeFields = [...allowList.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  for (const field of ['title', 'kind', 'ageBand', 'serviceCodes', 'startsOn', 'endsOn', 'capacity', 'timezone', 'firstSessionAt', 'weeks', 'durationMinutes', 'location', 'description']) {
    assert.ok(routeFields.includes(field), `Atölye alanı allow-list'te eksik: ${field}`);
  }
});
