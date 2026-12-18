import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { GET } from '../dist/app/api/workspace/route.js';
import { getPool } from '../dist/db.js';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; gerçek PostgreSQL senaryosu çalıştırılmadı' };

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function cookieRequest(token) {
  return new Request('http://local/api/workspace', {
    headers: { cookie: 'eb_session=' + token },
  });
}

function assertDateOnly(value, label) {
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/, `${label} date-only sözleşmesini ihlal ediyor: ${value}`);
}

async function seedFixture(pool) {
  const runId = randomUUID();
  const weekStartSql = "date_trunc('week', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul'";
  const ids = {
    workspace: randomUUID(),
    owner: randomUUID(),
    teammate: randomUUID(),
    ownerProfile: randomUUID(),
    teammateProfile: randomUUID(),
    ownerAvailabilityOne: randomUUID(),
    ownerAvailabilityTwo: randomUUID(),
    teammateAvailability: randomUUID(),
    safeService: randomUUID(),
    sensitiveService: randomUUID(),
    safeWork: randomUUID(),
    completedWork: randomUUID(),
    safeProject: randomUUID(),
    completedProject: randomUUID(),
    safeProjectService: randomUUID(),
    safeOperation: randomUUID(),
    taskCompleted: randomUUID(),
    taskPlanned: randomUUID(),
    ownerCohort: randomUUID(),
    teammateCohort: randomUUID(),
    ownerStudentActive: randomUUID(),
    ownerStudentWithdrawn: randomUUID(),
    ownerSessionReady: randomUUID(),
    ownerSessionCancelled: randomUUID(),
    teammateSession: randomUUID(),
    ownerEvent: randomUUID(),
    teammateEvent: randomUUID(),
    ownerSessionToken: 'owner-token-' + runId,
    teammateSessionToken: 'teammate-token-' + runId,
    childTemplate: randomUUID(),
    adultTemplate: randomUUID(),
  };

  try {

  await pool.query('insert into workspace (id, name) values ($1, $2)', [ids.workspace, 'Workspace visibility ' + runId]);
  await pool.query('insert into app_user (id, external_subject, display_name, email, status) values ($1, $2, $3, $4, $5), ($6, $7, $8, $9, $10)', [
    ids.owner, 'visibility-owner-' + runId, 'Owner Editor', 'owner-' + runId + '@example.test', 'active',
    ids.teammate, 'visibility-teammate-' + runId, 'Teammate Editor', 'teammate-' + runId + '@example.test', 'active',
  ]);
  await pool.query('insert into workspace_membership (workspace_id, user_id, role) values ($1, $2, $3), ($1, $4, $5)', [
    ids.workspace, ids.owner, 'editor', ids.teammate, 'editor',
  ]);
  await pool.query('insert into editor_profile (id, workspace_id, user_id, display_name, headline, bio, timezone, status) values ($1, $2, $3, $4, $5, $6, $7, $8), ($9, $2, $10, $11, $12, $13, $14, $15)', [
    ids.ownerProfile, ids.workspace, ids.owner, 'Owner Editor', 'Gelişim editörü', 'OWNER_PRIVATE_BIO', 'Europe/Istanbul', 'active',
    ids.teammateProfile, ids.teammate, 'Teammate Editor', 'Editör', 'TEAM_PRIVATE_BIO', 'Europe/Istanbul', 'active',
  ]);
  await pool.query('insert into editor_availability (id, profile_id, weekday, starts_local, ends_local, label) values ($1, $2, 1, $3, $4, $5), ($6, $7, 1, $3, $4, $5), ($8, $2, 2, $3, $4, $5)', [
    ids.ownerAvailabilityOne, ids.ownerProfile, '09:00', '11:00', 'owner availability',
    ids.teammateAvailability, ids.teammateProfile,
    ids.ownerAvailabilityTwo,
  ]);
  await pool.query('insert into service_catalog_item (id, code, canonical_name, domain, item_kind, data_class, publicly_selectable) values ($1, $2, $3, $4, $5, $6, $7), ($8, $9, $10, $11, $12, $13, $14)', [
    ids.safeService, 'visibility.safe.' + runId, 'İzinli editoryal hizmet', 'editorial', 'client_service', 'manuscript', true,
    ids.sensitiveService, 'visibility.sensitive.' + runId, 'Çocuk özel programı', 'education', 'education_program', 'student_sensitive', false,
  ]);
  await pool.query('insert into work (id, workspace_id, title, author_display_name, data_class, created_by) values ($1, $2, $3, $4, $5, $6), ($7, $2, $8, $9, $5, $6)', [
    ids.safeWork, ids.workspace, 'İzinli eser özeti', 'PRIVATE_CLIENT_NAME', 'manuscript', ids.owner,
    ids.completedWork, 'Tamamlanmış eser', 'PRIVATE_COMPLETED_CLIENT',
  ]);
  await pool.query('insert into project (id, workspace_id, work_id, primary_editor_id, status, committed_due, created_by) values ($1, $2, $3, $4, $5, now(), $4), ($6, $2, $7, $4, $8, now(), $4)', [
    ids.safeProject, ids.workspace, ids.safeWork, ids.owner, 'active',
    ids.completedProject, ids.completedWork, 'completed',
  ]);
  await pool.query('insert into project_service (id, project_id, catalog_item_id, catalog_snapshot, owner_id, status) values ($1, $2, $3, $4, $5, $6)', [
    ids.safeProjectService, ids.safeProject, ids.safeService, JSON.stringify({ code: 'visibility.safe.' + runId }), ids.owner, 'accepted',
  ]);
  await pool.query('insert into project_operation (id, project_service_id, operation_code, assignee_id, status) values ($1, $2, $3, $4, $5)', [
    ids.safeOperation, ids.safeProjectService, 'safe-operation', ids.owner, 'in_progress',
  ]);
  await pool.query('insert into editor_task (id, project_operation_id, title, assignee_id, status) values ($1, $2, $3, $4, $5), ($6, $2, $7, $4, $8)', [
    ids.taskCompleted, ids.safeOperation, 'safe task one', ids.owner, 'completed',
    ids.taskPlanned, 'safe task two', 'planned',
  ]);

  await pool.query('insert into program_template (id, workspace_id, title, kind, timezone) values ($1, $2, $3, $4, $5), ($6, $2, $7, $8, $5)', [
    ids.childTemplate, ids.workspace, 'Çocuk programı ' + runId, 'child', 'Europe/Istanbul',
    ids.adultTemplate, 'Yetişkin programı ' + runId, 'adult',
  ]);
  await pool.query('insert into cohort (id, workspace_id, program_template_id, owner_id, title, age_band, capacity, starts_on, ends_on, timezone, status, description, location) values ($1, $2, $3, $4, $5, $6, 5, current_date, current_date + 21, $7, $8, $9, $10), ($11, $2, $12, $13, $14, $15, 4, current_date, current_date + 21, $7, $8, $16, $17)', [
    ids.ownerCohort, ids.workspace, ids.childTemplate, ids.owner, 'Owner çocuk kohortu', '8-11', 'Europe/Istanbul', 'active', 'OWNER_ONLY_COHORT_DESCRIPTION', 'OWNER_ROOM',
    ids.teammateCohort, ids.adultTemplate, ids.teammate, 'Teammate yetişkin kohortu', 'adult', 'TEAM_PRIVATE_COHORT_DESCRIPTION', 'TEAM_PRIVATE_ROOM',
  ]);
  await pool.query('insert into student_record (id, cohort_id, opaque_ref, display_name_ciphertext, guardian_ref, status) values ($1, $2, $3, $4, $5, $6), ($7, $2, $8, $9, $10, $11)', [
    ids.ownerStudentActive, ids.ownerCohort, 'student-' + runId + '-active', Buffer.from('OWNER_STUDENT_NAME'), 'OWNER_GUARDIAN_REF', 'active',
    ids.ownerStudentWithdrawn, 'student-' + runId + '-withdrawn', Buffer.from('WITHDRAWN_STUDENT_NAME'), 'WITHDRAWN_GUARDIAN_REF', 'withdrawn',
  ]);
  await pool.query(
    "insert into workshop_session (id, cohort_id, week_number, starts_at, ends_at, timezone, status) values " +
    "($1, $2, 1, " + weekStartSql + " + interval '1 day 10 hours', " + weekStartSql + " + interval '1 day 12 hours', $3, $4), " +
    "($5, $2, 2, " + weekStartSql + " + interval '2 days 10 hours', " + weekStartSql + " + interval '2 days 12 hours', $3, $6), " +
    "($7, $8, 1, " + weekStartSql + " + interval '3 days 10 hours', " + weekStartSql + " + interval '3 days 12 hours', $3, $4)",
    [ids.ownerSessionReady, ids.ownerCohort, 'Europe/Istanbul', 'ready', ids.ownerSessionCancelled, 'cancelled', ids.teammateSession, ids.teammateCohort],
  );
  await pool.query(
    "insert into calendar_entry (id, workspace_id, owner_id, event_kind, visibility, title, description, starts_at, ends_at, timezone) values " +
    "($1, $2, $3, $4, $5, $6, $7, " + weekStartSql + " + interval '1 day 10 hours', " + weekStartSql + " + interval '1 day 12 hours', $8), " +
    "($9, $2, $10, $11, $12, $13, $14, " + weekStartSql + " + interval '2 days 10 hours', " + weekStartSql + " + interval '2 days 11 hours', $8)",
    [ids.ownerEvent, ids.workspace, ids.owner, 'work', 'private', 'Owner çalışma', 'OWNER_EVENT_DESCRIPTION', 'Europe/Istanbul', ids.teammateEvent, ids.teammate, 'workshop', 'team_summary', 'Team visible label', 'TEAM_PRIVATE_EVENT_DESCRIPTION'],
  );
  await pool.query("insert into auth_session (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day'), ($3, $4, now() + interval '1 day')", [
    ids.owner, hashToken(ids.ownerSessionToken), ids.teammate, hashToken(ids.teammateSessionToken),
  ]);
    return ids;
  } catch (error) {
    await cleanup(pool, ids).catch(() => undefined);
    throw error;
  }
}

async function cleanup(pool, ids) {
  await pool.query('delete from auth_session where user_id in ($1, $2)', [ids.owner, ids.teammate]);
  await pool.query('delete from editor_availability where profile_id in ($1, $2)', [ids.ownerProfile, ids.teammateProfile]);
  await pool.query('delete from editor_profile where id in ($1, $2)', [ids.ownerProfile, ids.teammateProfile]);
  await pool.query('delete from calendar_entry where id in ($1, $2)', [ids.ownerEvent, ids.teammateEvent]);
  await pool.query('delete from workshop_session where id in ($1, $2, $3)', [ids.ownerSessionReady, ids.ownerSessionCancelled, ids.teammateSession]);
  await pool.query('delete from student_record where cohort_id in ($1, $2)', [ids.ownerCohort, ids.teammateCohort]);
  await pool.query('delete from cohort where id in ($1, $2)', [ids.ownerCohort, ids.teammateCohort]);
  await pool.query('delete from program_template where id in ($1, $2)', [ids.childTemplate, ids.adultTemplate]);
  await pool.query('delete from editor_task where id in ($1, $2)', [ids.taskCompleted, ids.taskPlanned]);
  await pool.query('delete from project_operation where id = $1', [ids.safeOperation]);
  await pool.query('delete from project_service where id = $1', [ids.safeProjectService]);
  await pool.query('delete from project where id in ($1, $2)', [ids.safeProject, ids.completedProject]);
  await pool.query('delete from work where id in ($1, $2)', [ids.safeWork, ids.completedWork]);
  // work_sync_author creates workspace-owned author rows for fixture works.
  // Remove them after their work FKs, but before the owning users/workspace.
  await pool.query('delete from author where workspace_id = $1', [ids.workspace]);
  await pool.query('delete from service_catalog_item where id in ($1, $2)', [ids.safeService, ids.sensitiveService]);
  await pool.query('delete from workspace_membership where workspace_id = $1', [ids.workspace]);
  await pool.query('delete from app_user where id in ($1, $2)', [ids.owner, ids.teammate]);
  await pool.query('delete from workspace where id = $1', [ids.workspace]);
}

test('workspace visibility route keeps team summaries safe for owner and teammate sessions', integrationOptions, async () => {
  assert.ok(databaseUrl, 'EDITORBAKIS_DATABASE_URL gerekli');
  const pool = new Pool({ connectionString: databaseUrl });
  let ids;
  try {
    ids = await seedFixture(pool);
    const ownerResponse = await GET(cookieRequest(ids.ownerSessionToken));
    const ownerBody = await ownerResponse.json();
    assert.equal(ownerResponse.status, 200);
    assert.equal(ownerBody.team.length, 2);
    assert.equal(Object.hasOwn(ownerBody.team.find((member) => member.id === ids.teammate), 'email'), false);
    assert.equal(Object.hasOwn(ownerBody.team.find((member) => member.id === ids.teammate), 'bio'), false);
    assert.equal(Object.hasOwn(ownerBody.team.find((member) => member.id === ids.teammate), 'timezone'), false);

    const ownerLoad = ownerBody.teamLoad.find((load) => load.editorId === ids.owner);
    assert.deepEqual({ scheduledMinutes: ownerLoad.scheduledMinutes, capacityMinutes: ownerLoad.capacityMinutes, occupancyPercent: ownerLoad.occupancyPercent }, { scheduledMinutes: 120, capacityMinutes: 240, occupancyPercent: 50 });
    assert.equal(ownerBody.team.find((member) => member.id === ids.owner).workCount, 1);
    assert.equal(ownerBody.team.find((member) => member.id === ids.owner).workshopCount, 1);

    const work = ownerBody.works.find((item) => item.id === ids.safeWork);
    assert.equal(Object.hasOwn(work, 'authorDisplayName'), false);
    assert.equal(work.services[0].name, 'İzinli editoryal hizmet');
    assert.equal(ownerBody.services.some((service) => service.code.includes('visibility.sensitive.')), false);
    assert.equal(JSON.stringify(ownerBody).includes('PRIVATE_CLIENT_NAME'), false);
    assert.equal(JSON.stringify(ownerBody).includes('TEAM_PRIVATE_COHORT_DESCRIPTION'), false);

    const ownWorkshop = ownerBody.workshops.find((item) => item.id === ids.ownerCohort);
    const teamWorkshop = ownerBody.workshops.find((item) => item.id === ids.teammateCohort);
    assertDateOnly(ownWorkshop.startsOn, 'workspace ownWorkshop.startsOn');
    assertDateOnly(ownWorkshop.endsOn, 'workspace ownWorkshop.endsOn');
    assertDateOnly(teamWorkshop.startsOn, 'workspace teamWorkshop.startsOn');
    assertDateOnly(teamWorkshop.endsOn, 'workspace teamWorkshop.endsOn');
    assert.equal(ownWorkshop.description, 'OWNER_ONLY_COHORT_DESCRIPTION');
    assert.equal(ownWorkshop.studentCount, 1);
    assert.equal(ownWorkshop.sessionCount, 1);
    assert.equal(Object.hasOwn(teamWorkshop, 'description'), false);
    assert.equal(Object.hasOwn(teamWorkshop, 'location'), false);
    assert.equal(Object.hasOwn(teamWorkshop, 'ageBand'), false);
    const teammateEvent = ownerBody.calendar.find((item) => item.id === ids.teammateEvent);
    assert.equal(teammateEvent.title, 'Atölye zamanı');
    assert.equal(Object.hasOwn(teammateEvent, 'description'), false);

    const teammateResponse = await GET(cookieRequest(ids.teammateSessionToken));
    const teammateBody = await teammateResponse.json();
    assert.equal(teammateResponse.status, 200);
    assert.equal(teammateBody.profile.bio, 'TEAM_PRIVATE_BIO');
    const ownerWorkshopForTeammate = teammateBody.workshops.find((item) => item.id === ids.ownerCohort);
    assertDateOnly(ownerWorkshopForTeammate.startsOn, 'workspace teammate startsOn');
    assertDateOnly(ownerWorkshopForTeammate.endsOn, 'workspace teammate endsOn');
    assert.equal(Object.hasOwn(ownerWorkshopForTeammate, 'description'), false);
    assert.equal(Object.hasOwn(ownerWorkshopForTeammate, 'location'), false);
    assert.equal(Object.hasOwn(ownerWorkshopForTeammate, 'ageBand'), false);
    assert.equal(teammateBody.calendar.some((item) => item.id === ids.ownerEvent), false);
    assert.equal(teammateBody.calendar.find((item) => item.id === ids.teammateEvent).description, 'TEAM_PRIVATE_EVENT_DESCRIPTION');
  } finally {
    try {
      if (ids) await cleanup(pool, ids);
    } finally {
      await pool.end();
      await getPool().end().catch(() => undefined);
    }
  }
});

