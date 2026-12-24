import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { GET as getBoard } from '../dist/app/api/board/route.js';
import { PATCH as patchTask } from '../dist/app/api/board/[taskId]/route.js';
import { POST as createAssignment } from '../dist/app/api/assignments/route.js';
import { GET as getWorks, POST as createWork } from '../dist/app/api/library-works/route.js';
import { GET as getWork, PATCH as patchWork } from '../dist/app/api/library-works/[workId]/route.js';
import { GET as getMessages, POST as createMessage } from '../dist/app/api/library-works/[workId]/messages/route.js';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; gerçek PostgreSQL board kanıtı üretilemedi' };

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

async function seed(client, workspaceId, users, tokens) {
  await client.query('begin');
  await client.query('insert into workspace (id, name) values ($1::uuid, $2)', [workspaceId, `board-test-${workspaceId}`]);
  await client.query(`insert into app_user (id, external_subject, display_name, email, status) values
    ($1::uuid, $2, 'Yönetici', $3, 'active'),
    ($4::uuid, $5, 'Baş Editör', $6, 'active'),
    ($7::uuid, $8, 'Editör A', $9, 'active'),
    ($10::uuid, $11, 'Editör B', $12, 'active')`, [
    users.admin, `board:${users.admin}`, `${users.admin}@example.test`,
    users.lead, `board:${users.lead}`, `${users.lead}@example.test`,
    users.assigned, `board:${users.assigned}`, `${users.assigned}@example.test`,
    users.unrelated, `board:${users.unrelated}`, `${users.unrelated}@example.test`,
  ]);
  await client.query(`insert into workspace_membership (workspace_id, user_id, role, membership_status, member_status)
    values ($1::uuid, $2::uuid, 'admin', 'active', 'active'),
           ($1::uuid, $3::uuid, 'lead_editor', 'active', 'active'),
           ($1::uuid, $4::uuid, 'editor', 'active', 'active'),
           ($1::uuid, $5::uuid, 'editor', 'active', 'active')`, [workspaceId, users.admin, users.lead, users.assigned, users.unrelated]);
  await client.query(`insert into editor_expertise (workspace_id, user_id, accepting_work)
    values ($1::uuid, $2::uuid, true), ($1::uuid, $3::uuid, false)`, [workspaceId, users.assigned, users.unrelated]);
  await client.query(`insert into auth_session (user_id, token_hash, expires_at)
    values ($1::uuid, $2, now() + interval '1 hour'), ($3::uuid, $4, now() + interval '1 hour'),
           ($5::uuid, $6, now() + interval '1 hour'), ($7::uuid, $8, now() + interval '1 hour')`, [
    users.admin, tokenHash(tokens.admin), users.lead, tokenHash(tokens.lead),
    users.assigned, tokenHash(tokens.assigned), users.unrelated, tokenHash(tokens.unrelated),
  ]);
  await client.query('commit');
}

async function cleanup(client, workspaceId, userIds) {
  await client.query('begin');
  try {
    await client.query('set local session_replication_role = replica');
    await client.query('delete from audit_event where workspace_id = $1::uuid', [workspaceId]);
    await client.query('delete from notification where workspace_id = $1::uuid', [workspaceId]);
    await client.query('delete from work_message where work_id in (select id from work where workspace_id = $1::uuid)', [workspaceId]);
    await client.query('delete from work_stage where work_id in (select id from work where workspace_id = $1::uuid)', [workspaceId]);
    await client.query('delete from work_brief where work_id in (select id from work where workspace_id = $1::uuid)', [workspaceId]);
    await client.query('delete from editor_task where project_operation_id in (select po.id from project_operation po join project_service ps on ps.id = po.project_service_id join project p on p.id = ps.project_id where p.workspace_id = $1::uuid)', [workspaceId]);
    await client.query('delete from project_operation where project_service_id in (select ps.id from project_service ps join project p on p.id = ps.project_id where p.workspace_id = $1::uuid)', [workspaceId]);
    await client.query('delete from project_service where project_id in (select id from project where workspace_id = $1::uuid)', [workspaceId]);
    await client.query('delete from project where workspace_id = $1::uuid', [workspaceId]);
    await client.query('delete from work where workspace_id = $1::uuid', [workspaceId]);
    await client.query('delete from editor_expertise where workspace_id = $1::uuid', [workspaceId]);
    await client.query('delete from editor_profile where workspace_id = $1::uuid', [workspaceId]);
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

async function updateTaskAs(client, workspaceId, userId, taskId, assignment) {
  await client.query('begin');
  try {
    await client.query('set local role eb_app');
    await client.query(`select set_config('app.workspace_id', $1, true), set_config('app.user_id', $2, true)`, [workspaceId, userId]);
    return (await client.query(`update editor_task set ${assignment} where id = $1::uuid`, [taskId])).rowCount;
  } finally {
    await client.query('rollback');
  }
}

async function json(response) {
  return response.json();
}

test('board and library works complete the assignment lifecycle with role and concurrency boundaries', integrationOptions, async () => {
  assert.ok(databaseUrl);
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  const workspaceId = randomUUID();
  const users = { admin: randomUUID(), lead: randomUUID(), assigned: randomUUID(), unrelated: randomUUID() };
  const tokens = { admin: `board-admin-${randomUUID()}`, lead: `board-lead-${randomUUID()}`, assigned: `board-assigned-${randomUUID()}`, unrelated: `board-unrelated-${randomUUID()}` };
  try {
    await seed(client, workspaceId, users, tokens);
    const future = '2099-12-31';
    const createdResponse = await createWork(request('/api/library-works', tokens.admin, { method: 'POST', body: JSON.stringify({ title: 'Sessiz Nehir', author: 'Deniz Aras', genre: 'roman', wordCount: 42000, brief: 'Yönetici ve görevli editörün göreceği çalışma özeti.', fileUrl: 'https://files.example.test/sessiz-nehir.docx' }) }));
    assert.equal(createdResponse.status, 201);
    const createdBody = await json(createdResponse);
    const workId = createdBody.work.id;
    assert.equal(createdBody.work.stage, 'on_degerlendirme');

    const detailAdminResponse = await getWork(request(`/api/library-works/${workId}`, tokens.admin), { params: Promise.resolve({ workId }) });
    assert.equal(detailAdminResponse.status, 200);
    const detailAdmin = await json(detailAdminResponse);
    assert.deepEqual(detailAdmin.stages.map((stage) => stage.code), ['on_degerlendirme', 'gelisim', 'yazar_revizyonu', 'redaksiyon', 'yazar_onayi', 'dizgi', 'son_okuma', 'baski_oncesi']);
    assert.equal(detailAdmin.canMessage, true);
    assert.equal(detailAdmin.work.brief, 'Yönetici ve görevli editörün göreceği çalışma özeti.');

    const unrelatedDetailResponse = await getWork(request(`/api/library-works/${workId}`, tokens.unrelated), { params: Promise.resolve({ workId }) });
    assert.equal(unrelatedDetailResponse.status, 200);
    const unrelatedDetail = await json(unrelatedDetailResponse);
    assert.equal(unrelatedDetail.canReadMessages, false);
    assert.equal('brief' in unrelatedDetail.work, false);
    assert.equal('fileUrl' in unrelatedDetail.work, false);
    assert.equal(unrelatedDetail.stages.length, 8);

    const leadDetailResponse = await getWork(request(`/api/library-works/${workId}`, tokens.lead), { params: Promise.resolve({ workId }) });
    assert.equal(leadDetailResponse.status, 200);
    const leadDetail = await json(leadDetailResponse);
    assert.equal(leadDetail.work.brief, 'Yönetici ve görevli editörün göreceği çalışma özeti.');
    assert.equal(leadDetail.work.fileUrl, 'https://files.example.test/sessiz-nehir.docx');
    assert.equal(leadDetail.canReadMessages, true);
    assert.equal(leadDetail.canMessage, false);

    const listResponse = await getWorks(request('/api/library-works', tokens.unrelated));
    assert.equal(listResponse.status, 200);
    const list = await json(listResponse);
    assert.equal(list.works[0].genre, 'roman');
    assert.equal(list.works[0].wordCount, 42000);
    assert.equal('brief' in list.works[0], false);

    const assignmentResponse = await createAssignment(request('/api/assignments', tokens.admin, { method: 'POST', body: JSON.stringify({ workId, serviceCode: 'editorial.first_read', editorId: users.assigned, dueOn: future, note: 'İlk okuma raporunu hazırla.', feeKurus: 125000 }) }));
    assert.equal(assignmentResponse.status, 201);
    const assignment = await json(assignmentResponse);
    const taskId = assignment.task.id;
    assert.equal(assignment.task.status, 'planned');

    const duplicateAssignment = await createAssignment(request('/api/assignments', tokens.admin, { method: 'POST', body: JSON.stringify({ workId, serviceCode: 'editorial.first_read', editorId: users.assigned, dueOn: future, note: 'İkinci açık görev olmamalı.' }) }));
    assert.equal(duplicateAssignment.status, 409);
    assert.equal((await json(duplicateAssignment)).error, 'TASK_ALREADY_OPEN');

    const raceWorkResponse = await createWork(request('/api/library-works', tokens.admin, { method: 'POST', body: JSON.stringify({ title: 'Eşzamanlı Kıyı', author: 'Ece Kıyı', genre: 'deneme', wordCount: 18000, brief: 'Eşzamanlı görev kilidi testi.' }) }));
    assert.equal(raceWorkResponse.status, 201);
    const raceWorkId = (await json(raceWorkResponse)).work.id;
    const raceResponses = await Promise.all([
      createAssignment(request('/api/assignments', tokens.admin, { method: 'POST', body: JSON.stringify({ workId: raceWorkId, serviceCode: 'editorial.first_read', editorId: users.assigned, dueOn: future, note: '' }) })),
      createAssignment(request('/api/assignments', tokens.admin, { method: 'POST', body: JSON.stringify({ workId: raceWorkId, serviceCode: 'editorial.first_read', editorId: users.assigned, dueOn: future, note: '' }) })),
    ]);
    assert.deepEqual(raceResponses.map((response) => response.status).sort(), [201, 409]);
    const openArchive = await patchWork(request(`/api/library-works/${raceWorkId}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ version: 1, status: 'archived' }) }), { params: Promise.resolve({ workId: raceWorkId }) });
    assert.equal(openArchive.status, 409);
    assert.equal((await json(openArchive)).error, 'WORK_HAS_OPEN_TASKS');

    const editorDetailResponse = await getWork(request(`/api/library-works/${workId}`, tokens.assigned), { params: Promise.resolve({ workId }) });
    const editorDetail = await json(editorDetailResponse);
    assert.equal(editorDetail.canReadMessages, true);
    assert.equal(editorDetail.work.fileUrl, 'https://files.example.test/sessiz-nehir.docx');

    assert.equal(editorDetail.canMessage, true);
    const storedFee = await client.query('select fee_kurus::text as fee from editor_task where id = $1::uuid', [taskId]);
    assert.equal(storedFee.rows[0].fee, '125000');

    // The database itself, not only the route, must hold the assignee to progress fields.
    for (const change of ["due_on = '2099-01-01'", "note = 'x'", "return_note = 'x'", 'fee_kurus = 999', `assignee_id = '${users.unrelated}'`, "status = 'completed'"]) {
      await assert.rejects(updateTaskAs(client, workspaceId, users.assigned, taskId, change), change);
    }
    assert.equal(await updateTaskAs(client, workspaceId, users.assigned, taskId, "status = 'in_progress'"), 1);
    assert.equal(await updateTaskAs(client, workspaceId, users.admin, taskId, 'fee_kurus = 999'), 1);
    assert.equal(await updateTaskAs(client, workspaceId, users.lead, taskId, "status = 'in_progress'").catch(() => 0), 0);

    // An overdue task stays editable while its date is left alone.
    let version = assignment.task.version;
    await client.query(`update editor_task set due_on = '2020-01-01' where id = $1::uuid`, [taskId]);
    const sendUpdate = (dueOn, note) => patchTask(request(`/api/board/${taskId}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ action: 'update', version, editorId: users.assigned, dueOn, note }) }), { params: Promise.resolve({ taskId }) });
    const overdueEdit = await sendUpdate('2020-01-01', 'Gecikmiş ama notu güncellenir.');
    assert.equal(overdueEdit.status, 200);
    version = (await json(overdueEdit)).task.version;
    assert.equal((await sendUpdate('2020-01-02', 'Geçmişe yeni tarih verilemez.')).status, 400);
    const rescheduled = await sendUpdate(future, 'İlk okuma raporunu hazırla.');
    assert.equal(rescheduled.status, 200);
    version = (await json(rescheduled)).task.version;
    const started = await patchTask(request(`/api/board/${taskId}`, tokens.assigned, { method: 'PATCH', body: JSON.stringify({ action: 'start', version }) }), { params: Promise.resolve({ taskId }) });
    assert.equal(started.status, 200);
    version = (await json(started)).task.version;
    const submitted = await patchTask(request(`/api/board/${taskId}`, tokens.assigned, { method: 'PATCH', body: JSON.stringify({ action: 'submit', version }) }), { params: Promise.resolve({ taskId }) });
    assert.equal(submitted.status, 200);
    version = (await json(submitted)).task.version;
    const returned = await patchTask(request(`/api/board/${taskId}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ action: 'return', version, returnNote: 'Raporun kapsamını genişlet.' }) }), { params: Promise.resolve({ taskId }) });
    assert.equal(returned.status, 200);
    const returnedBody = await json(returned);
    assert.equal(returnedBody.task.status, 'in_progress');
    assert.equal(returnedBody.task.returnNote, 'Raporun kapsamını genişlet.');
    version = returnedBody.task.version;
    const resubmitted = await patchTask(request(`/api/board/${taskId}`, tokens.assigned, { method: 'PATCH', body: JSON.stringify({ action: 'submit', version }) }), { params: Promise.resolve({ taskId }) });
    assert.equal(resubmitted.status, 200);
    version = (await json(resubmitted)).task.version;
    const accepted = await patchTask(request(`/api/board/${taskId}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ action: 'accept', version }) }), { params: Promise.resolve({ taskId }) });
    assert.equal(accepted.status, 200);
    const acceptedTask = (await json(accepted)).task;
    assert.equal(acceptedTask.status, 'completed');
    version = acceptedTask.version;
    const closedEdit = await sendUpdate(future, 'Kapanan görev değişmez.');
    assert.equal(closedEdit.status, 409);
    assert.equal((await json(closedEdit)).error, 'TASK_TRANSITION_INVALID');
    const finishedDetail = await json(await getWork(request(`/api/library-works/${workId}`, tokens.admin), { params: Promise.resolve({ workId }) }));
    assert.deepEqual(finishedDetail.work.doneServices, ['editorial.first_read']);

    const stale = await patchTask(request(`/api/board/${taskId}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ action: 'accept', version }) }), { params: Promise.resolve({ taskId }) });
    assert.equal(stale.status, 409);

    const messageResponse = await createMessage(request(`/api/library-works/${workId}/messages`, tokens.assigned, { method: 'POST', body: JSON.stringify({ body: 'İlk okuma tamamlandı.' }) }), { params: Promise.resolve({ workId }) });
    assert.equal(messageResponse.status, 201);
    const leadMessage = await createMessage(request(`/api/library-works/${workId}/messages`, tokens.lead, { method: 'POST', body: JSON.stringify({ body: 'Baş editör mesaj yazamaz.' }) }), { params: Promise.resolve({ workId }) });
    assert.equal(leadMessage.status, 403);
    const leadMessages = await getMessages(request(`/api/library-works/${workId}/messages`, tokens.lead), { params: Promise.resolve({ workId }) });
    assert.equal(leadMessages.status, 200);
    assert.equal((await json(leadMessages)).messages.length, 1);
    const unrelatedMessages = await getMessages(request(`/api/library-works/${workId}/messages`, tokens.unrelated), { params: Promise.resolve({ workId }) });
    assert.equal(unrelatedMessages.status, 403);

    const archiveResponse = await patchWork(request(`/api/library-works/${workId}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ version: 1, status: 'archived' }) }), { params: Promise.resolve({ workId }) });
    assert.equal(archiveResponse.status, 200);
    assert.equal((await json(archiveResponse)).work.status, 'archived');

    const boardResponse = await getBoard(request('/api/board', tokens.unrelated));
    assert.equal(boardResponse.status, 200);
    const board = await json(boardResponse);
    assert.ok(Array.isArray(board.editors));
    assert.equal(board.editors.find((editor) => editor.id === users.assigned)?.acceptingWork, true);
    assert.equal(board.editors.find((editor) => editor.id === users.unrelated)?.acceptingWork, false);
  } finally {
    await cleanup(client, workspaceId, Object.values(users));
    client.release();
    await pool.end();
  }
});
