import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; runtime RLS kanıtı üretilemedi' };

const tokenHash = (token) => createHash('sha256').update(token).digest('hex');

function requestFor(token) {
  return new Request('http://local.test/api/workspace', {
    headers: { cookie: `eb_session=${token}` },
  });
}

async function responseBody(response) {
  return response.json();
}

test('request runtime context isolates work/calendar/profile/workshop data across workspaces', integrationOptions, async () => {
  assert.ok(databaseUrl, 'Gerçek runtime RLS testi için PostgreSQL URL gerekli');
  const pool = new Pool({ connectionString: databaseUrl });
  const fixture = {
    workspaceA: randomUUID(),
    workspaceB: randomUUID(),
    alice: randomUUID(),
    bob: randomUUID(),
    carol: randomUUID(),
    aliceProfile: randomUUID(),
    bobProfile: randomUUID(),
    templateA: randomUUID(),
    templateB: randomUUID(),
    cohortB: randomUUID(),
    studentB: randomUUID(),
    calendarB: randomUUID(),
    workB: randomUUID(),
    projectB: randomUUID(),
    serviceB: randomUUID(),
    operationB: randomUUID(),
    taskB: randomUUID(),
    aliceToken: randomBytes(32).toString('base64url'),
    carolToken: randomBytes(32).toString('base64url'),
  };
  try {
    const roleMemberships = await pool.query(
      `select granted_role.rolname as role_name
         from pg_auth_members m
         join pg_roles member_role on member_role.oid = m.member
         join pg_roles granted_role on granted_role.oid = m.roleid
        where member_role.rolname = current_user
          and granted_role.rolname = any($1::text[])`,
      [['eb_app', 'eb_owner']],
    );
    assert.deepEqual(
      roleMemberships.rows.map((row) => row.role_name).sort(),
      ['eb_app', 'eb_owner'],
      'runtime DB actor must be able to SET ROLE eb_app and eb_owner',
    );
    await pool.query('begin');
    await pool.query(
      'insert into workspace (id, name) values ($1::uuid, $2), ($3::uuid, $4)',
      [fixture.workspaceA, 'Runtime A', fixture.workspaceB, 'Runtime B'],
    );
    await pool.query(
      `insert into app_user (id, external_subject, display_name, email, status)
       values ($1::uuid, $2, 'Alice', $3, 'active'),
              ($4::uuid, $5, 'Bob', $6, 'active'),
              ($7::uuid, $8, 'Carol', $9, 'active')`,
      [
        fixture.alice, `runtime:${fixture.alice}`, `runtime-${fixture.alice}@test.invalid`,
        fixture.bob, `runtime:${fixture.bob}`, `runtime-${fixture.bob}@test.invalid`,
        fixture.carol, `runtime:${fixture.carol}`, `runtime-${fixture.carol}@test.invalid`,
      ],
    );
    await pool.query(
      `insert into workspace_membership (workspace_id, user_id, role)
       values ($1::uuid, $2::uuid, 'editor'), ($1::uuid, $3::uuid, 'editor'), ($4::uuid, $5::uuid, 'editor')`,
      [fixture.workspaceA, fixture.alice, fixture.bob, fixture.workspaceB, fixture.carol],
    );
    await pool.query(
      `insert into editor_profile (id, workspace_id, user_id, display_name, headline, bio, timezone)
       values ($1::uuid, $3::uuid, $4::uuid, 'Alice', 'Alice headline', 'Alice bio', 'Europe/Istanbul'),
              ($2::uuid, $3::uuid, $5::uuid, 'Bob', 'Bob private headline', 'Bob private bio', 'Europe/Istanbul')`,
      [fixture.aliceProfile, fixture.bobProfile, fixture.workspaceA, fixture.alice, fixture.bob],
    );
    await pool.query(
      `insert into program_template (id, workspace_id, title, kind, timezone)
       values ($1::uuid, $2::uuid, 'Runtime template A', 'adult', 'Europe/Istanbul'),
              ($3::uuid, $4::uuid, 'Runtime template B', 'adult', 'Europe/Istanbul')`,
      [fixture.templateA, fixture.workspaceA, fixture.templateB, fixture.workspaceB],
    );
    await pool.query(
      `insert into cohort (id, workspace_id, program_template_id, owner_id, title, age_band, capacity, starts_on, timezone, description, location)
       values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'Bob private workshop', 'private-age', 8, '2032-01-01', 'Europe/Istanbul', 'Bob private workshop detail', 'Private room')`,
      [fixture.cohortB, fixture.workspaceA, fixture.templateA, fixture.bob],
    );
    await pool.query(
      `insert into student_record (id, cohort_id, opaque_ref, display_name_ciphertext, guardian_ref)
       values ($1::uuid, $2::uuid, $3, decode('426f62', 'hex'), $4)`,
      [fixture.studentB, fixture.cohortB, `runtime-student-secret-${fixture.studentB}`, `runtime-guardian-secret-${fixture.studentB}`],
    );
    await pool.query(
      `insert into calendar_entry (id, workspace_id, owner_id, event_kind, visibility, title, description, starts_at, ends_at, timezone)
       values ($1::uuid, $2::uuid, $3::uuid, 'meeting', 'team_summary', 'Bob private meeting', 'Bob private calendar detail', '2032-01-03T10:00:00Z', '2032-01-03T11:00:00Z', 'Europe/Istanbul')`,
      [fixture.calendarB, fixture.workspaceA, fixture.bob],
    );
    const catalog = await pool.query(`select id::text from service_catalog_item where code = 'editorial.copy_edit' limit 1`);
    assert.equal(catalog.rows.length, 1, 'service catalog seed missing');
    await pool.query(
      `insert into work (id, workspace_id, title, author_display_name, data_class, created_by)
       values ($1::uuid, $2::uuid, 'Bob private manuscript', 'Private author', 'manuscript', $3::uuid)`,
      [fixture.workB, fixture.workspaceA, fixture.bob],
    );
    await pool.query(
      `insert into project (id, workspace_id, work_id, primary_editor_id, status, created_by)
       values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'active', $4::uuid)`,
      [fixture.projectB, fixture.workspaceA, fixture.workB, fixture.bob],
    );
    await pool.query(
      `insert into project_service (id, project_id, catalog_item_id, catalog_snapshot, owner_id, status)
       values ($1::uuid, $2::uuid, $3::uuid, '{}'::jsonb, $4::uuid, 'accepted')`,
      [fixture.serviceB, fixture.projectB, catalog.rows[0].id, fixture.bob],
    );
    await pool.query(
      `insert into project_operation (id, project_service_id, operation_code, assignee_id, status)
       values ($1::uuid, $2::uuid, 'editorial.copy_edit', $3::uuid, 'in_progress')`,
      [fixture.operationB, fixture.serviceB, fixture.bob],
    );
    await pool.query(
      `insert into editor_task (id, project_operation_id, title, assignee_id, status, progress, progress_note, blocker)
       values ($1::uuid, $2::uuid, 'Bob private task', $3::uuid, 'in_progress', 45, 'private progress note', 'private blocker')`,
      [fixture.taskB, fixture.operationB, fixture.bob],
    );
    await pool.query(
      `insert into auth_session (user_id, token_hash, expires_at)
       values ($1::uuid, $2, now() + interval '1 hour'), ($3::uuid, $4, now() + interval '1 hour')`,
      [fixture.alice, tokenHash(fixture.aliceToken), fixture.carol, tokenHash(fixture.carolToken)],
    );
    await pool.query('commit');

    const securityClient = await pool.connect();
    try {
      await securityClient.query('begin');
      await securityClient.query('set local role eb_app');
      const withoutContext = await securityClient.query('select count(*)::integer as count from editor_profile');
      assert.equal(withoutContext.rows[0].count, 0, 'eb_app without request context must see no private profile rows');
      await securityClient.query(
        'select eb_security.set_request_context($1::uuid, $2::uuid)',
        [fixture.alice, fixture.workspaceA],
      );
      await assert.rejects(
        securityClient.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'runtime.spoof', 'work', null, true, 'TEST', '{}'::text[], 'runtime-spoof')`,
          [fixture.workspaceA, fixture.bob],
        ),
        /AUDIT_CONTEXT_MISMATCH/,
      );
      await securityClient.query('rollback');
    } finally {
      securityClient.release();
    }

    const { GET } = await import('../dist/app/api/workspace/route.js');
    const { GET: getTeam } = await import('../dist/app/api/team/route.js');
    const aliceResponse = await GET(requestFor(fixture.aliceToken));
    assert.equal(aliceResponse.status, 200);
    const alice = await responseBody(aliceResponse);
    assert.equal(alice.workspaceId, fixture.workspaceA);
    assert.equal(alice.team.some((row) => row.displayName === 'Bob'), true);
    const bobTeam = alice.team.find((row) => row.displayName === 'Bob');
    assert.equal('headline' in bobTeam, false);
    assert.equal('bio' in bobTeam, false);

    const teamResponse = await getTeam(requestFor(fixture.aliceToken));
    assert.equal(teamResponse.status, 200);
    const teamBody = await responseBody(teamResponse);
    const teamBob = teamBody.members.find((row) => row.displayName === 'Bob');
    assert.equal('email' in teamBob, false);
    assert.equal('headline' in teamBob, false);
    assert.equal('timezone' in teamBob, false);

    const bobCalendar = alice.calendar.find((row) => row.id === fixture.calendarB);
    assert.equal(bobCalendar.title, 'Toplantı zamanı');
    assert.equal(bobCalendar.description, undefined);
    assert.equal(bobCalendar.ownerId, null);

    const bobWorkshop = alice.workshops.find((row) => row.id === fixture.cohortB);
    assert.equal(bobWorkshop.title, 'Atölye kohortu');
    assert.equal(bobWorkshop.description, undefined);
    assert.equal(bobWorkshop.location, undefined);
    assert.equal(bobWorkshop.ownerId, null);
    assert.equal('ageBand' in bobWorkshop, false);

    const bobWork = alice.works.find((row) => row.id === fixture.workB);
    assert.equal(bobWork.title, 'Çalışma');
    assert.equal(bobWork.authorDisplayName, 'Private author');
    assert.equal(bobWork.primaryEditorId, null);
    assert.equal('progressNote' in bobWork, false);
    assert.equal('blocker' in bobWork, false);

    const carolResponse = await GET(requestFor(fixture.carolToken));
    assert.equal(carolResponse.status, 200);
    const carol = await responseBody(carolResponse);
    assert.equal(carol.workspaceId, fixture.workspaceB);
    assert.equal(carol.team.some((row) => row.displayName === 'Alice' || row.displayName === 'Bob'), false);
    assert.equal(carol.calendar.some((row) => row.id === fixture.calendarB), false);
    assert.equal(carol.workshops.some((row) => row.id === fixture.cohortB), false);
    assert.equal(carol.works.some((row) => row.id === fixture.workB), false);
  } finally {
    await pool.query('rollback').catch(() => undefined);
    await pool.query('begin').catch(() => undefined);
    await pool.query('delete from audit_event where workspace_id = $1::uuid', [fixture.workspaceA]).catch(() => undefined);
    await pool.query('delete from editor_task where id = $1::uuid', [fixture.taskB]).catch(() => undefined);
    await pool.query('delete from project_operation where id = $1::uuid', [fixture.operationB]).catch(() => undefined);
    await pool.query('delete from project_service where id = $1::uuid', [fixture.serviceB]).catch(() => undefined);
    await pool.query('delete from project where id = $1::uuid', [fixture.projectB]).catch(() => undefined);
    await pool.query('delete from work where id = $1::uuid', [fixture.workB]).catch(() => undefined);
    await pool.query('delete from calendar_entry where id = $1::uuid', [fixture.calendarB]).catch(() => undefined);
    await pool.query('delete from student_record where id = $1::uuid', [fixture.studentB]).catch(() => undefined);
    await pool.query('delete from cohort where id = $1::uuid', [fixture.cohortB]).catch(() => undefined);
    await pool.query('delete from program_template where id = any($1::uuid[])', [[fixture.templateA, fixture.templateB]]).catch(() => undefined);
    await pool.query('delete from auth_session where user_id = any($1::uuid[])', [[fixture.alice, fixture.carol]]).catch(() => undefined);
    await pool.query('delete from editor_profile where id = any($1::uuid[])', [[fixture.aliceProfile, fixture.bobProfile]]).catch(() => undefined);
    await pool.query('delete from workspace_membership where user_id = any($1::uuid[])', [[fixture.alice, fixture.bob, fixture.carol]]).catch(() => undefined);
    await pool.query('delete from app_user where id = any($1::uuid[])', [[fixture.alice, fixture.bob, fixture.carol]]).catch(() => undefined);
    await pool.query('delete from workspace where id = any($1::uuid[])', [[fixture.workspaceA, fixture.workspaceB]]).catch(() => undefined);
    await pool.query('commit').catch(() => undefined);
    await pool.end();
  }
});
