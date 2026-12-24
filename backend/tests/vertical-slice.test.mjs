import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryEditorTaskRepository } from '../dist/repository.js';
import { handleGetEditorTask, handlePatchEditorTask, handleTransitionEditorTask } from '../dist/http.js';
import { parseBearerToken } from '../dist/oidc-session.js';

const workspaceId = 'workspace-1';
const omer = { userId: 'omer', memberships: [{ workspaceId, userId: 'omer', role: 'editor' }] };
const zeynep = { userId: 'zeynep', memberships: [{ workspaceId, userId: 'zeynep', role: 'editor' }] };
const otherWorkspaceEditor = { userId: 'other', memberships: [{ workspaceId: 'workspace-2', userId: 'other', role: 'editor' }] };

function task(overrides = {}) {
  return {
    id: 'task-1',
    workspaceId,
    projectId: 'project-1',
    projectOwnerId: 'omer',
    assigneeId: 'omer',
    reviewerId: 'zeynep',
    status: 'in_progress',
    progress: 40,
    blocker: null,
    progressNote: null,
    version: 1,
    dataClass: 'manuscript',
    ...overrides,
  };
}

function deps(repository, session) {
  return { repository, authenticate: async () => session };
}

test('owner can update only whitelisted fields and appends audit', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task());
  const response = await handlePatchEditorTask(
    new Request('http://local/api/tasks/task-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'if-match': '"1"', 'x-request-id': 'test-request-1' },
      body: JSON.stringify({ progress: 65, progressNote: 'İlk okuma tamamlandı.' }),
    }),
    'task-1',
    deps(repository, omer),
  );

  assert.equal(response.status, 200);
  const responseBody = await response.json();
  assert.deepEqual(Object.keys(responseBody.data).sort(), ['blocker', 'id', 'progress', 'progressNote', 'projectId', 'status', 'version'].sort());
  assert.equal('assigneeId' in responseBody.data, false);
  assert.equal('workspaceId' in responseBody.data, false);
  assert.equal(repository.tasks.get('task-1').progress, 65);
  assert.equal(repository.tasks.get('task-1').version, 2);
  assert.equal(repository.auditEvents.at(-1).allowed, true);
  assert.deepEqual(repository.auditEvents.at(-1).changedFields, ['progress', 'progressNote']);
  assert.equal(repository.auditEvents.at(-1).correlationId, 'test-request-1');
});

test('owner GET returns only the policy safe projection', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task());
  const response = await handleGetEditorTask(
    new Request('http://local/api/tasks/task-1'),
    'task-1',
    deps(repository, omer),
  );

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data.progressNote, null);
  assert.equal('workspaceId' in body.data, false);
  assert.equal('assigneeId' in body.data, false);
  assert.equal('reviewerId' in body.data, false);
});

test('lead editor GET receives team summary without private fields', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task({ assigneeId: 'zeynep', progressNote: 'Özel ilerleme notu', blocker: 'Özel engel' }));
  const lead = { userId: 'lead', memberships: [{ workspaceId, userId: 'lead', role: 'lead_editor' }] };
  const response = await handleGetEditorTask(
    new Request('http://local/api/tasks/task-1'),
    'task-1',
    deps(repository, lead),
  );

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(Object.keys(body.data).sort(), ['id', 'progress', 'projectId', 'status', 'version'].sort());
  assert.equal('progressNote' in body.data, false);
  assert.equal('blocker' in body.data, false);
});

test('ordinary editor GET receives the shared task summary without private fields', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task({ progressNote: 'Özel ilerleme notu' }));
  const response = await handleGetEditorTask(
    new Request('http://local/api/tasks/task-1'),
    'task-1',
    deps(repository, zeynep),
  );

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(Object.keys(body.data).sort(), ['id', 'progress', 'projectId', 'status', 'version'].sort());
  assert.equal('progressNote' in body.data, false);
  assert.equal('blocker' in body.data, false);
});

test('another editor gets safe 404 and denial audit; no data leak', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task());
  const response = await handlePatchEditorTask(
    new Request('http://local/api/tasks/task-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'if-match': '"1"' },
      body: JSON.stringify({ progress: 99 }),
    }),
    'task-1',
    deps(repository, zeynep),
  );

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'NOT_FOUND' });
  assert.equal(repository.tasks.get('task-1').progress, 40);
  assert.equal(repository.auditEvents.at(-1).allowed, false);
  assert.equal(repository.auditEvents.at(-1).reason, 'TASK_ASSIGNEE_REQUIRED');
});

test('cross-workspace task ID is filtered before domain projection', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task());
  const response = await handlePatchEditorTask(
    new Request('http://local/api/tasks/task-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'if-match': '"1"' },
      body: JSON.stringify({ progress: 99 }),
    }),
    'task-1',
    deps(repository, otherWorkspaceEditor),
  );

  assert.equal(response.status, 404);
  assert.equal(repository.auditEvents.length, 0);
  assert.equal(repository.tasks.get('task-1').progress, 40);
});

test('mass assignment and owner reassignment are rejected', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task());
  const response = await handlePatchEditorTask(
    new Request('http://local/api/tasks/task-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'if-match': '"1"' },
      body: JSON.stringify({ progress: 50, assigneeId: 'zeynep', owner_id: 'zeynep', status: 'ready_for_review' }),
    }),
    'task-1',
    deps(repository, omer),
  );

  assert.equal(response.status, 400);
  assert.equal(repository.tasks.get('task-1').assigneeId, 'omer');
  assert.match((await response.json()).reason, /MASS_ASSIGNMENT_REJECTED/);
});

test('status is not a generic PATCH field; transition uses its own command', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task());
  const patchResponse = await handlePatchEditorTask(
    new Request('http://local/api/tasks/task-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'if-match': '"1"' },
      body: JSON.stringify({ status: 'ready_for_review' }),
    }),
    'task-1',
    deps(repository, omer),
  );
  assert.equal(patchResponse.status, 400);
  assert.equal(repository.tasks.get('task-1').status, 'in_progress');

  const transitionResponse = await handleTransitionEditorTask(
    new Request('http://local/api/tasks/task-1/transition', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'if-match': '"1"' },
      body: JSON.stringify({ to: 'ready_for_review', reason: 'Hazırlandı' }),
    }),
    'task-1',
    deps(repository, omer),
  );
  assert.equal(transitionResponse.status, 409);
  assert.equal((await transitionResponse.json()).reason, 'OUTPUT_AND_DOD_REQUIRED');
  assert.equal(repository.tasks.get('task-1').status, 'in_progress');
});

test('blocked and waiting states require their own domain records', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task());
  const response = await handleTransitionEditorTask(
    new Request('http://local/api/tasks/task-1/transition', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'if-match': '"1"' },
      body: JSON.stringify({ to: 'blocked' }),
    }),
    'task-1',
    deps(repository, omer),
  );
  assert.equal(response.status, 409);
  assert.equal((await response.json()).reason, 'BLOCKER_RECORD_REQUIRED');
  assert.equal(repository.tasks.get('task-1').status, 'in_progress');
});

test('stale version returns conflict and does not silently overwrite', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task({ version: 2, progress: 60 }));
  const response = await handlePatchEditorTask(
    new Request('http://local/api/tasks/task-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'if-match': '"1"' },
      body: JSON.stringify({ progress: 70 }),
    }),
    'task-1',
    deps(repository, omer),
  );

  assert.equal(response.status, 409);
  assert.equal(repository.tasks.get('task-1').progress, 60);
  assert.equal(repository.auditEvents.at(-1).reason, 'VERSION_CONFLICT');
});

test('missing If-Match blocks mutation before validation', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task());
  const response = await handlePatchEditorTask(
    new Request('http://local/api/tasks/task-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ progress: 70 }),
    }),
    'task-1',
    deps(repository, omer),
  );

  assert.equal(response.status, 428);
  assert.equal(repository.tasks.get('task-1').progress, 40);
});

test('unauthenticated request never reaches repository mutation', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task());
  const response = await handlePatchEditorTask(
    new Request('http://local/api/tasks/task-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'if-match': '"1"' },
      body: JSON.stringify({ progress: 70 }),
    }),
    'task-1',
    deps(repository, null),
  );

  assert.equal(response.status, 401);
  assert.equal(repository.tasks.get('task-1').progress, 40);
  assert.equal(repository.auditEvents.length, 0);
});

test('audit failure rolls back the mutation and returns a safe 500', async () => {
  const repository = new MemoryEditorTaskRepository();
  repository.tasks.set('task-1', task());
  repository.failAudit = true;
  const response = await handlePatchEditorTask(
    new Request('http://local/api/tasks/task-1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'if-match': '"1"', 'x-request-id': 'audit-failure-1' },
      body: JSON.stringify({ progress: 70 }),
    }),
    'task-1',
    deps(repository, omer),
  );

  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'INTERNAL_ERROR', requestId: 'audit-failure-1' });
  assert.equal(repository.tasks.get('task-1').progress, 40);
  assert.equal(repository.tasks.get('task-1').version, 1);
  assert.equal(repository.auditEvents.length, 0);
});

test('OIDC bearer parser fails closed on missing, malformed, or whitespace tokens', () => {
  assert.equal(parseBearerToken(new Request('http://local')), null);
  assert.equal(parseBearerToken(new Request('http://local', { headers: { authorization: 'Basic abc' } })), null);
  assert.equal(parseBearerToken(new Request('http://local', { headers: { authorization: 'Bearer a b' } })), null);
  assert.equal(parseBearerToken(new Request('http://local', { headers: { authorization: 'Bearer signed.jwt.token' } })), 'signed.jwt.token');
});
