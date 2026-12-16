import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; gerçek RLS kanıtı üretilemedi' };

async function asOwner(pool, callback) {
  const client = await pool.connect();
  let transaction = false;
  try {
    await client.query('begin');
    transaction = true;
    await client.query('set local role eb_owner');
    const result = await callback(client);
    await client.query('commit');
    transaction = false;
    return result;
  } catch (error) {
    if (transaction) await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

async function asApp(pool, userId, workspaceId, callback) {
  const client = await pool.connect();
  let transaction = false;
  try {
    await client.query('begin');
    transaction = true;
    await client.query('set local role eb_app');
    await client.query(
      'select eb_security.set_request_context($1::uuid, $2::uuid)',
      [userId, workspaceId],
    );
    const result = await callback(client);
    await client.query('commit');
    transaction = false;
    return result;
  } catch (error) {
    if (transaction) await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

async function asAppWithoutContext(pool, callback) {
  const client = await pool.connect();
  let transaction = false;
  try {
    await client.query('begin');
    transaction = true;
    await client.query('set local role eb_app');
    const result = await callback(client);
    await client.query('commit');
    transaction = false;
    return result;
  } catch (error) {
    if (transaction) await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

async function createFixture(pool) {
  const suffix = randomUUID();
  const ids = {
    workspaceA: randomUUID(),
    workspaceB: randomUUID(),
    alice: randomUUID(),
    bob: randomUUID(),
    carol: randomUUID(),
    templateA: randomUUID(),
    templateB: randomUUID(),
    profileA: randomUUID(),
    profileB: randomUUID(),
    profileC: randomUUID(),
    availabilityA: randomUUID(),
    availabilityB: randomUUID(),
    cohortA: randomUUID(),
    cohortB: randomUUID(),
    cohortC: randomUUID(),
    studentA: randomUUID(),
    studentB: randomUUID(),
    studentC: randomUUID(),
    calendarA: randomUUID(),
    calendarB: randomUUID(),
    calendarC: randomUUID(),
  };

  await asOwner(pool, async (client) => {
    await client.query(
      'insert into workspace (id, name) values ($1, $2), ($3, $4)',
      [ids.workspaceA, `RLS A ${suffix}`, ids.workspaceB, `RLS B ${suffix}`],
    );
    await client.query(
      `insert into app_user
        (id, external_subject, display_name, email, status)
       values
        ($1, $2, $3, $4, 'active'),
        ($5, $6, $7, $8, 'active'),
        ($9, $10, $11, $12, 'active')`,
      [
        ids.alice, `rls-alice-${suffix}`, 'Alice A', `rls-alice-${suffix}@example.test`,
        ids.bob, `rls-bob-${suffix}`, 'Bob A', `rls-bob-${suffix}@example.test`,
        ids.carol, `rls-carol-${suffix}`, 'Carol B', `rls-carol-${suffix}@example.test`,
      ],
    );
    await client.query(
      `insert into workspace_membership (workspace_id, user_id, role)
       values ($1, $2, 'editor'), ($1, $3, 'editor'), ($4, $5, 'editor')`,
      [ids.workspaceA, ids.alice, ids.bob, ids.workspaceB, ids.carol],
    );
    await client.query(
      `insert into editor_profile
        (id, workspace_id, user_id, display_name, headline, bio, timezone)
       values
        ($1, $2, $3, 'Alice A', 'Alice private headline', 'Alice private bio', 'Europe/Istanbul'),
        ($4, $2, $5, 'Bob A', 'Bob private headline', 'Bob private bio', 'Europe/Istanbul'),
        ($6, $7, $8, 'Carol B', 'Carol private headline', 'Carol private bio', 'Europe/Istanbul')`,
      [
        ids.profileA, ids.workspaceA, ids.alice,
        ids.profileB, ids.bob,
        ids.profileC, ids.workspaceB, ids.carol,
      ],
    );
    await client.query(
      `insert into editor_availability
        (id, profile_id, weekday, starts_local, ends_local, label)
       values
        ($1, $2, 1, '09:00', '12:00', 'Alice private hours'),
        ($3, $4, 2, '13:00', '16:00', 'Bob private hours')`,
      [ids.availabilityA, ids.profileA, ids.availabilityB, ids.profileB],
    );
    await client.query(
      `insert into program_template
        (id, workspace_id, title, kind, timezone)
       values
        ($1, $2, 'RLS adult A', 'adult', 'Europe/Istanbul'),
        ($3, $4, 'RLS adult B', 'adult', 'Europe/Istanbul')`,
      [ids.templateA, ids.workspaceA, ids.templateB, ids.workspaceB],
    );
    await client.query(
      `insert into cohort
        (id, workspace_id, program_template_id, owner_id, title, age_band, capacity, starts_on, timezone, description, location)
       values
        ($1, $2, $3, $4, 'Alice private cohort', 'adult-private', 5, '2027-01-01', 'Europe/Istanbul', 'Alice private cohort description', 'Alice private location'),
        ($5, $2, $6, $7, 'Bob private cohort', 'child-private', 6, '2027-01-01', 'Europe/Istanbul', 'Bob private cohort description', 'Bob private location'),
        ($8, $9, $10, $11, 'Carol private cohort', 'adult-private', 7, '2027-01-01', 'Europe/Istanbul', 'Carol private cohort description', 'Carol private location')`,
      [
        ids.cohortA, ids.workspaceA, ids.templateA, ids.alice,
        ids.cohortB, ids.templateA, ids.bob,
        ids.cohortC, ids.workspaceB, ids.templateB, ids.carol,
      ],
    );
    await client.query(
      `insert into student_record
        (id, cohort_id, opaque_ref, display_name_ciphertext, guardian_ref)
       values
        ($1, $2, 'student-a-secret', decode('416c696365', 'hex'), 'guardian-a-secret'),
        ($3, $4, 'student-b-secret', decode('426f62', 'hex'), 'guardian-b-secret'),
        ($5, $6, 'student-c-secret', decode('4361726f6c', 'hex'), 'guardian-c-secret')`,
      [ids.studentA, ids.cohortA, ids.studentB, ids.cohortB, ids.studentC, ids.cohortC],
    );
    await client.query(
      `insert into calendar_entry
        (id, workspace_id, owner_id, event_kind, visibility, title, description, starts_at, ends_at, timezone)
       values
        ($1, $2, $3, 'meeting', 'private', 'Alice private meeting', 'Alice private calendar detail', '2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z', 'Europe/Istanbul'),
         ($4, $2, $5, 'meeting', 'team_summary', 'Bob private meeting', 'Bob private calendar detail', '2027-01-04T11:00:00Z', '2027-01-04T12:00:00Z', 'Europe/Istanbul'),
        ($6, $7, $8, 'meeting', 'private', 'Carol private meeting', 'Carol private calendar detail', '2027-01-04T13:00:00Z', '2027-01-04T14:00:00Z', 'Europe/Istanbul')`,
      [
        ids.calendarA, ids.workspaceA, ids.alice,
        ids.calendarB, ids.bob,
        ids.calendarC, ids.workspaceB, ids.carol,
      ],
    );
  });

  return ids;
}

async function removeFixture(pool, ids) {
  await asOwner(pool, async (client) => {
    await client.query('delete from calendar_entry where id = any($1::uuid[])', [[ids.calendarA, ids.calendarB, ids.calendarC]]);
    await client.query('delete from student_record where id = any($1::uuid[])', [[ids.studentA, ids.studentB, ids.studentC]]);
    await client.query('delete from editor_availability where id = any($1::uuid[])', [[ids.availabilityA, ids.availabilityB]]);
    await client.query('delete from editor_profile where id = any($1::uuid[])', [[ids.profileA, ids.profileB, ids.profileC]]);
    await client.query('delete from cohort where id = any($1::uuid[])', [[ids.cohortA, ids.cohortB, ids.cohortC]]);
    await client.query('delete from program_template where id = any($1::uuid[])', [[ids.templateA, ids.templateB]]);
    await client.query('delete from workspace_membership where user_id = any($1::uuid[])', [[ids.alice, ids.bob, ids.carol]]);
    await client.query('delete from app_user where id = any($1::uuid[])', [[ids.alice, ids.bob, ids.carol]]);
    await client.query('delete from workspace where id = any($1::uuid[])', [[ids.workspaceA, ids.workspaceB]]);
  });
}

test('PostgreSQL RLS isolates editor-owned details and exposes only safe team summaries', integrationOptions, async () => {
  assert.ok(databaseUrl, 'Gerçek PostgreSQL URL zorunlu');
  const pool = new Pool({ connectionString: databaseUrl, max: 4 });
  let fixture;
  try {
    const tables = await pool.query(
      `select c.relname, c.relrowsecurity, c.relforcerowsecurity
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relname = any($1::text[])
       order by c.relname`,
      [['editor_profile', 'editor_availability', 'cohort', 'student_record', 'calendar_entry']],
    );
    assert.equal(tables.rows.length, 5);
    for (const row of tables.rows) {
      assert.equal(row.relrowsecurity, true, `RLS eksik: ${row.relname}`);
      assert.equal(row.relforcerowsecurity, true, `FORCE RLS eksik: ${row.relname}`);
    }

    const privileges = await pool.query(
      `select
         has_table_privilege('eb_app', 'public.editor_profile', 'SELECT') as profile_select,
         has_table_privilege('eb_app', 'public.cohort', 'UPDATE') as cohort_update,
         has_table_privilege('eb_app', 'public.audit_event', 'INSERT') as audit_insert,
         has_table_privilege('eb_app', 'public.audit_event', 'SELECT') as audit_select,
         has_function_privilege('eb_app', 'eb_security.set_request_context(uuid, uuid)', 'EXECUTE') as context_execute`,
    );
    assert.deepEqual(privileges.rows[0], {
      profile_select: true,
      cohort_update: true,
      audit_insert: false,
      audit_select: false,
      context_execute: true,
    });

    fixture = await createFixture(pool);

    const ownerWrites = await asApp(pool, fixture.alice, fixture.workspaceA, async (client) => {
      const profile = await client.query(
        `update editor_profile set bio = 'Alice updated private bio'
         where id = $1 returning bio`,
        [fixture.profileA],
      );
      const availability = await client.query(
        `update editor_availability set label = 'Alice updated private hours'
         where id = $1 returning label`,
        [fixture.availabilityA],
      );
      const cohort = await client.query(
        `update cohort set description = 'Alice updated private description'
         where id = $1 returning description`,
        [fixture.cohortA],
      );
      const student = await client.query(
        `update student_record set status = 'paused'
         where id = $1 returning status`,
        [fixture.studentA],
      );
      const calendar = await client.query(
        `update calendar_entry set description = 'Alice updated private calendar detail'
         where id = $1 returning description`,
        [fixture.calendarA],
      );
      return {
        profile: profile.rowCount,
        availability: availability.rowCount,
        cohort: cohort.rowCount,
        student: student.rowCount,
        calendar: calendar.rowCount,
      };
    });
    assert.deepEqual(ownerWrites, { profile: 1, availability: 1, cohort: 1, student: 1, calendar: 1 });

    const privateIsolation = await asApp(pool, fixture.alice, fixture.workspaceA, async (client) => {
      const reads = [
        await client.query('select id from editor_profile where id = $1', [fixture.profileB]),
        await client.query('select id from editor_availability where id = $1', [fixture.availabilityB]),
        await client.query('select id from cohort where id = $1', [fixture.cohortB]),
        await client.query('select id from student_record where id = $1', [fixture.studentB]),
        await client.query('select id from calendar_entry where id = $1', [fixture.calendarB]),
        await client.query('select id from editor_profile where id = $1', [fixture.profileC]),
      ];
      const writes = [
        await client.query(`update editor_profile set bio = 'forbidden' where id = $1`, [fixture.profileB]),
        await client.query(`update editor_availability set label = 'forbidden' where id = $1`, [fixture.availabilityB]),
        await client.query(`update cohort set description = 'forbidden' where id = $1`, [fixture.cohortB]),
        await client.query(`update student_record set status = 'withdrawn' where id = $1`, [fixture.studentB]),
        await client.query(`update calendar_entry set description = 'forbidden' where id = $1`, [fixture.calendarB]),
      ];
      return {
        readCounts: reads.map((result) => result.rowCount),
        writeCounts: writes.map((result) => result.rowCount),
      };
    });
    assert.deepEqual(privateIsolation.readCounts, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(privateIsolation.writeCounts, [0, 0, 0, 0, 0]);

    const teamSummary = await asApp(pool, fixture.alice, fixture.workspaceA, async (client) => {
      const profile = await client.query(
        'select * from eb_security.editor_profile_team_summary where user_id = $1',
        [fixture.bob],
      );
      const availability = await client.query(
        'select * from eb_security.editor_availability_team_summary where user_id = $1',
        [fixture.bob],
      );
      const cohort = await client.query(
        'select * from eb_security.cohort_team_summary where id = $1',
        [fixture.cohortB],
      );
      const students = await client.query(
        'select * from eb_security.student_team_summary where cohort_id = $1',
        [fixture.cohortB],
      );
      const calendar = await client.query(
        'select * from eb_security.calendar_team_summary where id = $1',
        [fixture.calendarB],
      );
      const privateCalendar = await client.query(
        'select * from eb_security.calendar_team_summary where id = $1',
        [fixture.calendarA],
      );
      return { profile, availability, cohort, students, calendar, privateCalendar };
    });
    assert.equal(teamSummary.profile.rowCount, 1);
    assert.equal(teamSummary.profile.rows[0].display_name, 'Bob A');
    assert.equal('bio' in teamSummary.profile.rows[0], false);
    assert.equal('headline' in teamSummary.profile.rows[0], false);
    assert.equal(teamSummary.availability.rowCount, 1);
    assert.equal('starts_local' in teamSummary.availability.rows[0], false);
    assert.equal('ends_local' in teamSummary.availability.rows[0], false);
    assert.equal('label' in teamSummary.availability.rows[0], false);
    assert.equal(teamSummary.cohort.rowCount, 1);
    assert.equal('description' in teamSummary.cohort.rows[0], false);
    assert.equal('location' in teamSummary.cohort.rows[0], false);
    assert.equal('age_band' in teamSummary.cohort.rows[0], false);
    assert.equal(teamSummary.students.rowCount, 1);
    assert.equal('opaque_ref' in teamSummary.students.rows[0], false);
    assert.equal('guardian_ref' in teamSummary.students.rows[0], false);
    assert.equal(teamSummary.calendar.rowCount, 1);
    assert.equal(teamSummary.calendar.rows[0].safe_label, 'busy');
    assert.equal('title' in teamSummary.calendar.rows[0], false);
    assert.equal('description' in teamSummary.calendar.rows[0], false);
    assert.equal('project_id' in teamSummary.calendar.rows[0], false);
    assert.equal(teamSummary.privateCalendar.rowCount, 0);

    const noContext = await asAppWithoutContext(pool, async (client) => {
      const profile = await client.query('select count(*)::integer as count from editor_profile');
      const cohort = await client.query('select count(*)::integer as count from cohort');
      const summary = await client.query('select count(*)::integer as count from eb_security.cohort_team_summary');
      return [profile.rows[0].count, cohort.rows[0].count, summary.rows[0].count];
    });
    assert.deepEqual(noContext, [0, 0, 0]);

    const forgedContext = await asAppWithoutContext(pool, async (client) => {
      await client.query(
        `select set_config('app.user_id', $1, true), set_config('app.workspace_id', $2, true)`,
        [fixture.alice, fixture.workspaceB],
      );
      const profile = await client.query('select count(*)::integer as count from editor_profile');
      const cohort = await client.query('select count(*)::integer as count from cohort');
      const summary = await client.query('select count(*)::integer as count from eb_security.calendar_team_summary');
      return [profile.rows[0].count, cohort.rows[0].count, summary.rows[0].count];
    });
    assert.deepEqual(forgedContext, [0, 0, 0]);

    await assert.rejects(
      asAppWithoutContext(pool, async (client) => {
        await client.query(
          'select eb_security.set_request_context($1::uuid, $2::uuid)',
          [fixture.alice, fixture.workspaceB],
        );
      }),
      /REQUEST_CONTEXT_MEMBERSHIP_REQUIRED/,
    );
  } finally {
    if (fixture) await removeFixture(pool, fixture);
    await pool.end();
  }
});
