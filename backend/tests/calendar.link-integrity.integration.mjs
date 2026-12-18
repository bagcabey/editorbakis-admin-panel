import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? { skip: false }
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; C9-RLS-01 gerçek PostgreSQL kanıtı üretilemedi' };

async function expectRlsDenied(client, text, values, label) {
  const savepoint = `c9_${label}`;
  await client.query(`savepoint "${savepoint}"`);
  let queryError;
  try {
    await client.query(text, values);
  } catch (error) {
    queryError = error;
  } finally {
    // A failed statement aborts the transaction until it is rolled back to a
    // savepoint.  Always recover before asserting the exact denial reason so
    // an unexpected database error cannot poison the pooled client.
    await client.query(`rollback to savepoint "${savepoint}"`);
    await client.query(`release savepoint "${savepoint}"`);
  }

  assert.ok(queryError, `${label}: linked-resource insert eb_app RLS tarafından reddedilmeli`);
  assert.equal(queryError.code, '42501', `${label}: beklenmeyen PostgreSQL hata kodu: ${queryError.code ?? 'yok'}`);
  assert.match(queryError.message, /row-level security policy/u, `${label}: hata RLS politikası kaynaklı olmalı`);
}

async function insertCalendar(client, values) {
  return client.query(
    `insert into calendar_entry
      (id, workspace_id, owner_id, project_id, project_operation_id, workshop_session_id,
       event_kind, visibility, title, starts_at, ends_at, timezone)
     values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid,
       $7, 'team_summary', $8, $9::timestamptz, $10::timestamptz, 'Europe/Istanbul')`,
    values,
  );
}

test('C9-RLS-01 rejects same-workspace cross-editor project, operation, and workshop links', integrationOptions, async () => {
  assert.ok(databaseUrl, 'EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 iken EDITORBAKIS_DATABASE_URL zorunludur');
  const pool = new Pool({ connectionString: databaseUrl });
  const fixture = { workspaceId: null, userIds: [], workId: null, projectId: null, operationId: null, cohortId: null, sessionId: null, catalogId: null };
  try {
    fixture.workspaceId = (await pool.query(`insert into workspace (name) values ($1) returning id::text`, [`c9-calendar-${randomUUID()}`])).rows[0].id;
    for (const label of ['owner', 'peer']) {
      const email = `c9-${label}-${randomUUID()}@example.test`;
      const user = await pool.query(
        `insert into app_user (external_subject, display_name, email, status)
         values ($1, $2, $3, 'active') returning id::text`,
        [`c9:${email}`, `C9 ${label}`, email],
      );
      fixture.userIds.push(user.rows[0].id);
      await pool.query(
        `insert into workspace_membership (workspace_id, user_id, role)
         values ($1::uuid, $2::uuid, 'editor')`,
        [fixture.workspaceId, user.rows[0].id],
      );
    }
    const ownerId = fixture.userIds[0];
    const peerId = fixture.userIds[1];
    fixture.workId = (await pool.query(
      `insert into work (workspace_id, title, author_display_name, created_by)
       values ($1::uuid, 'C9 iş', 'C9 yazar', $2::uuid) returning id::text`,
      [fixture.workspaceId, ownerId],
    )).rows[0].id;
    fixture.projectId = (await pool.query(
      `insert into project (workspace_id, work_id, primary_editor_id, created_by)
       values ($1::uuid, $2::uuid, $3::uuid, $3::uuid) returning id::text`,
      [fixture.workspaceId, fixture.workId, ownerId],
    )).rows[0].id;
    fixture.catalogId = (await pool.query(
      `insert into service_catalog_item (code, canonical_name, domain, item_kind)
       values ($1, 'C9 redaksiyon', 'editorial', 'client_service') returning id::text`,
      [`c9-${randomUUID()}`],
    )).rows[0].id;
    const projectServiceId = (await pool.query(
      `insert into project_service (project_id, catalog_item_id, catalog_snapshot)
       values ($1::uuid, $2::uuid, '{}'::jsonb) returning id::text`,
      [fixture.projectId, fixture.catalogId],
    )).rows[0].id;
    fixture.operationId = (await pool.query(
      `insert into project_operation (project_service_id, operation_code, assignee_id)
       values ($1::uuid, 'C9-EDIT', $2::uuid) returning id::text`,
      [projectServiceId, ownerId],
    )).rows[0].id;

    const templateId = (await pool.query(
      `insert into program_template (workspace_id, title, kind, timezone)
       values ($1::uuid, 'C9 atölye', 'adult', 'Europe/Istanbul') returning id::text`,
      [fixture.workspaceId],
    )).rows[0].id;
    fixture.cohortId = (await pool.query(
      `insert into cohort (workspace_id, program_template_id, owner_id, title, capacity, starts_on, timezone)
       values ($1::uuid, $2::uuid, $3::uuid, 'C9 kohort', 10, '2027-01-01', 'Europe/Istanbul') returning id::text`,
      [fixture.workspaceId, templateId, ownerId],
    )).rows[0].id;
    fixture.sessionId = (await pool.query(
      `insert into workshop_session (cohort_id, week_number, starts_at, ends_at, timezone)
       values ($1::uuid, 1, '2027-01-20T10:00:00+03:00', '2027-01-20T11:00:00+03:00', 'Europe/Istanbul') returning id::text`,
      [fixture.cohortId],
    )).rows[0].id;

    const client = await pool.connect();
    let transactionStarted = false;
    try {
      await client.query('begin');
      transactionStarted = true;
      await client.query('set local role eb_app');
      await client.query('select eb_security.set_request_context($1::uuid, $2::uuid)', [peerId, fixture.workspaceId]);
      await expectRlsDenied(client, `insert into calendar_entry
        (id, workspace_id, owner_id, project_id, event_kind, visibility, title, starts_at, ends_at, timezone)
        values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::text, 'team_summary'::text, $6::text, $7::timestamptz, $8::timestamptz, 'Europe/Istanbul'::text)`,
      [randomUUID(), fixture.workspaceId, peerId, fixture.projectId, 'work', 'C9 project denied', '2027-01-21T10:00:00+03:00', '2027-01-21T11:00:00+03:00'], 'project');
      await expectRlsDenied(client, `insert into calendar_entry
        (id, workspace_id, owner_id, project_operation_id, event_kind, visibility, title, starts_at, ends_at, timezone)
        values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'work', 'team_summary', $5, $6::timestamptz, $7::timestamptz, 'Europe/Istanbul')`,
      [randomUUID(), fixture.workspaceId, peerId, fixture.operationId, 'C9 operation denied', '2027-01-21T12:00:00+03:00', '2027-01-21T13:00:00+03:00'], 'operation');
      await expectRlsDenied(client, `insert into calendar_entry
        (id, workspace_id, owner_id, workshop_session_id, event_kind, visibility, title, starts_at, ends_at, timezone)
        values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'workshop', 'team_summary', $5, $6::timestamptz, $7::timestamptz, 'Europe/Istanbul')`,
      [randomUUID(), fixture.workspaceId, peerId, fixture.sessionId, 'C9 workshop denied', '2027-01-21T14:00:00+03:00', '2027-01-21T15:00:00+03:00'], 'workshop');
      await client.query('rollback');
      transactionStarted = false;
    } finally {
      if (transactionStarted) await client.query('rollback').catch(() => undefined);
      client.release();
    }

    await pool.query(
      `insert into access_grant (workspace_id, subject_user_id, resource_type, resource_id, data_class, actions, reason, granted_by, expires_at)
       values ($1::uuid, $2::uuid, 'project_operation', $3::uuid, 'manuscript', array['calendar_link'], 'C9 integration grant', $4::uuid, now() + interval '1 hour')`,
      [fixture.workspaceId, peerId, fixture.operationId, ownerId],
    );
    const grantedClient = await pool.connect();
    let grantedTransactionStarted = false;
    try {
      await grantedClient.query('begin');
      grantedTransactionStarted = true;
      await grantedClient.query('set local role eb_app');
      await grantedClient.query('select eb_security.set_request_context($1::uuid, $2::uuid)', [peerId, fixture.workspaceId]);
      await insertCalendar(grantedClient, [randomUUID(), fixture.workspaceId, peerId, null, fixture.operationId, null, 'work', 'C9 granted operation', '2027-01-21T16:00:00+03:00', '2027-01-21T17:00:00+03:00']);
      await grantedClient.query('rollback');
      grantedTransactionStarted = false;
    } finally {
      if (grantedTransactionStarted) await grantedClient.query('rollback').catch(() => undefined);
      grantedClient.release();
    }
  } finally {
    const cleanup = await pool.connect();
    try {
      await cleanup.query('begin');
      await cleanup.query('set local session_replication_role = replica');
      if (fixture.workspaceId) {
        await cleanup.query('delete from access_grant where workspace_id = $1::uuid', [fixture.workspaceId]);
        await cleanup.query('delete from calendar_entry where workspace_id = $1::uuid', [fixture.workspaceId]);
        await cleanup.query('delete from workshop_session where cohort_id in (select id from cohort where workspace_id = $1::uuid)', [fixture.workspaceId]);
        await cleanup.query('delete from cohort where workspace_id = $1::uuid', [fixture.workspaceId]);
        await cleanup.query('delete from program_template where workspace_id = $1::uuid', [fixture.workspaceId]);
        await cleanup.query('delete from project_operation where project_service_id in (select ps.id from project_service ps join project p on p.id = ps.project_id where p.workspace_id = $1::uuid)', [fixture.workspaceId]);
        await cleanup.query('delete from project_service where project_id in (select id from project where workspace_id = $1::uuid)', [fixture.workspaceId]);
        await cleanup.query('delete from project where workspace_id = $1::uuid', [fixture.workspaceId]);
        await cleanup.query('delete from work where workspace_id = $1::uuid', [fixture.workspaceId]);
        if (fixture.catalogId) await cleanup.query('delete from service_catalog_item where id = $1::uuid', [fixture.catalogId]);
        await cleanup.query('delete from workspace_membership where workspace_id = $1::uuid', [fixture.workspaceId]);
        if (fixture.userIds.length) await cleanup.query('delete from app_user where id = any($1::uuid[])', [fixture.userIds]);
        await cleanup.query('delete from workspace where id = $1::uuid', [fixture.workspaceId]);
      }
      await cleanup.query('commit');
    } catch (error) {
      await cleanup.query('rollback');
      throw error;
    } finally {
      cleanup.release();
      await pool.end();
    }
  }
});
