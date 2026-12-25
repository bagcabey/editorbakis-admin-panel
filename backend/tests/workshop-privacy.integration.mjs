import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; gerçek workshop PostgreSQL kanıtı üretilemedi' };

test('workshop route contract keeps student-sensitive fields owner-only', async () => {
  const detail = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'route.ts'), 'utf8');
  const plan = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'plans', 'route.ts'), 'utf8');
  const attendance = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'attendance', 'route.ts'), 'utf8');
  const planDetail = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'plans', '[planId]', 'route.ts'), 'utf8');
  const students = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'students', 'route.ts'), 'utf8');
  const studentDetail = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'students', '[studentId]', 'route.ts'), 'utf8');
  const sessions = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'sessions', 'route.ts'), 'utf8');
  const sessionDetail = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', 'sessions', '[sessionId]', 'route.ts'), 'utf8');
  const listing = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', 'route.ts'), 'utf8');
  const workspace = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workspace', 'route.ts'), 'utf8');
  const sessionListing = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'sessions', 'route.ts'), 'utf8');
  const sessionMutation = await readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', 'sessions', '[sessionId]', 'route.ts'), 'utf8');
  const identityMigration = await readFile(join(backendDirectory, '004_identity_profiles.sql'), 'utf8');

  assert.match(detail, /if \(!access \|\| !readsWorkshopDetail\(access\)\)/);
  assert.match(detail, /projection: 'team_summary'/);
  const nonOwnerProjection = detail.split('if (!access || !readsWorkshopDetail(access))')[1]?.split('const [sessions')[0] ?? '';
  assert.notEqual(nonOwnerProjection, '');
  assert.match(detail, /const safe = await query\(`[^`]*from eb_security\.workshop_directory/);
  assert.doesNotMatch(nonOwnerProjection, /from cohort\b|student|guardian|display_name|attendance|homework/i);
  const directoryMigration = await readFile(join(backendDirectory, '054_member_directory.sql'), 'utf8');
  assert.match(directoryMigration, /case when c\.capacity = 1 then 'Birebir atölye' else c\.title end as "safeLabel"/);
  assert.match(directoryMigration, /case when c\.capacity = 1 then null else c\.age_band end/);
  assert.match(detail, /wp\.xmin::text as version/);
  assert.match(plan, /owner_id::text from cohort/);
  assert.match(plan, /if \(!access \|\| !readsWorkshopDetail\(access\)\)/);
  assert.match(planDetail, /if \(!access \|\| !readsWorkshopDetail\(access\)\)/);
  assert.match(plan, /WORKSHOP_OWNER_REQUIRED', 403/);
  assert.match(plan, /xmin::text/);
  assert.match(plan, /VERSION_CONFLICT/);
  assert.match(attendance, /requireWorkshopSensitive\(query, cohortId, workspaceId, auth\.userId\)/);
  assert.match(attendance, /requireWorkshopWrite\(query, cohortId, workspaceId, auth\.userId\)/);
  assert.match(attendance, /export async function GET/);
  assert.match(attendance, /sessionStatus === 'cancelled'/);
  assert.match(attendance, /studentStatus === 'withdrawn'/);
  assert.match(attendance, /sr\.status <> 'withdrawn'/);
  assert.match(attendance, /a\.version/);
  assert.match(attendance, /a\.updated_at/);
  assert.doesNotMatch(attendance, /xmin::text/);
  assert.match(attendance, /on conflict \(session_id, student_id\) do nothing/);
  assert.match(planDetail, /requireVersion\(body\.version\)/);
  assert.match(planDetail, /xmin::text = \$6/);
  assert.match(students, /if \(!access \|\| !readsWorkshopDetail\(access\)\) throw new ApiError\('WORKSHOP_OWNER_REQUIRED', 403\)/);
  assert.match(students, /decryptText\(student\.display_name_ciphertext\)/);
  assert.match(students, /from eb_security\.student_owner_detail where cohort_id = \$1::uuid order by created_at/);
  assert.match(students, /version/);
  assert.doesNotMatch(students, /where cohort_id = \$1::uuid and status <> \\'withdrawn\\'/);
  assert.match(students, /count\(\*\) filter \(where status <> \\'withdrawn\\'\) over\s*\(\s*\)::int as student_count/);
  assert.match(students, /studentCount: result\.rows\[0\]\?\.student_count \?\? 0/);
  assert.match(studentDetail, /from eb_security\.student_owner_detail where id = \$1::uuid and cohort_id = \$2::uuid/);
  assert.match(studentDetail, /if \(visibleCohort\.rows\[0\]\) throw new ApiError\('WORKSHOP_OWNER_REQUIRED', 403\)/);
  assert.match(planDetail, /current\.rows\[0\]\.owner_id !== auth\.userId\) throw new ApiError\('WORKSHOP_OWNER_REQUIRED', 403\)/);
  assert.match(sessions, /`Atölye, \$\{weekNumber\}\. hafta`/);
  assert.doesNotMatch(sessions, /\$\{cohort\.title\}/);
  assert.match(sessionDetail, /projection: 'team_summary'/);
  assert.doesNotMatch(sessionDetail, /safeLabel: row\.title/);
  assert.match(listing, /projection: 'team_summary'/);
  assert.equal((listing.match(/count\(distinct ws\.id\) filter \(where ws\.status <> 'cancelled'\)/g) ?? []).length, 2);
  assert.equal((listing.match(/count\(distinct sr\.id\) filter \(where sr\.status <> 'withdrawn'\)/g) ?? []).length, 2);
  assert.match(detail, /ws\.status <> 'cancelled'/);
  assert.match(detail, /status <> 'cancelled' order by "weekNumber"/);
  assert.match(detail, /count\(\*\) filter \(where status <> 'withdrawn'\)/);
  assert.match(listing, /assertAllowedFields\(body, \['id', 'title', 'kind', 'ageBand', 'location', 'description'/);
  assert.match(detail, /assertAllowedFields\(body, \['title', 'ageBand', 'location', 'description'/);
  assert.match(identityMigration, /alter table cohort[\s\S]*add column if not exists description text,[\s\S]*add column if not exists location text/);
  assert.match(workspace, /to_char\("startsOn"::date, 'YYYY-MM-DD'\)/);
  assert.match(workspace, /to_char\("endsOn"::date, 'YYYY-MM-DD'\)/);
  assert.match(listing, /to_char\(c\.starts_on, 'YYYY-MM-DD'\)/);
  assert.match(detail, /to_char\(c\.starts_on, 'YYYY-MM-DD'\)/);
  assert.match(sessionListing, /to_char\(starts_on, 'YYYY-MM-DD'\)/);
  assert.match(sessionListing, /ws\.status <> 'cancelled'/);
  assert.match(sessionMutation, /to_char\(c\.starts_on, 'YYYY-MM-DD'\)/);
  assert.doesNotMatch(listing, /\$\{title\} · Hafta/);
});

test('workshop routes preserve the domain close gate and never count withdrawn/cancelled records', async () => {
  const [planDetail, planList, detail, listing, students] = await Promise.all([
    readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'plans', '[planId]', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'plans', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'students', 'route.ts'), 'utf8'),
  ]);

  assert.match(planDetail, /assertWeeklyPlanCanClose/);
  assert.match(planDetail, /WEEK_CLOSE_PREREQUISITE_MISSING/);
  assert.match(planDetail, /status = 'assigned'/);
  assert.match(planDetail, /status in \('submitted', 'reviewed'\)/);
  assert.match(planDetail, /student_visible/);
  assert.match(planList, /xmin::text as version/);
  assert.match(detail, /ws\.status <> 'cancelled'/);
  assert.match(detail, /count\(\*\) filter \(where status <> 'withdrawn'\)/);
  assert.match(listing, /count\(distinct ws\.id\) filter \(where ws\.status <> 'cancelled'\)/);
  assert.match(listing, /count\(distinct sr\.id\) filter \(where sr\.status <> 'withdrawn'\)/);
  assert.match(students, /status <>/);
  assert.match(students, /withdrawn/);
  assert.match(students, /studentCount: result\.rows\[0\]\?\.student_count \?\? 0/);
});

test('PostgreSQL workshop privacy gate verifies RLS and optimistic-version primitives', integrationOptions, async () => {
  assert.ok(databaseUrl, 'EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 iken veritabanı bağlantısı zorunludur');
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const tables = await pool.query(
      `select c.relname, c.relrowsecurity, c.relforcerowsecurity
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relname = any($1::text[])
       order by c.relname`,
      [['cohort', 'student_record', 'workshop_session', 'weekly_plan', 'attendance', 'calendar_entry']],
    );
    assert.deepEqual(tables.rows, [
      { relname: 'attendance', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'calendar_entry', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'cohort', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'student_record', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'weekly_plan', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'workshop_session', relrowsecurity: true, relforcerowsecurity: true },
    ]);

    const columns = await pool.query(
      `select table_name, column_name
       from information_schema.columns
       where table_schema = 'public'
         and table_name in ('cohort', 'workshop_session', 'weekly_plan', 'attendance')
         and column_name in ('version', 'owner_id', 'session_id', 'student_id', 'location', 'description')
       order by table_name, column_name`,
    );
    const columnKeys = columns.rows.map((row) => `${row.table_name}.${row.column_name}`);
    assert.ok(columnKeys.includes('cohort.version'));
    assert.ok(columnKeys.includes('cohort.location'));
    assert.ok(columnKeys.includes('cohort.description'));
    assert.ok(columnKeys.includes('workshop_session.version'));
    assert.ok(columnKeys.includes('attendance.session_id'));
    assert.ok(columnKeys.includes('attendance.student_id'));
    assert.ok(!columnKeys.includes('weekly_plan.version'), 'weekly_plan için route xmin tabanlı optimistic token kullanmalı');
  } finally {
    await pool.end();
  }
});
