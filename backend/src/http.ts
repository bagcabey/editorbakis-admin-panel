import { updateEditorTask } from './task-service.js';
import { transitionEditorTask } from './transition-service.js';
import { readEditorTask } from './read-service.js';
import { safeTaskProjection as projectTask } from './projection.js';
import type { EditorTaskRepository } from './repository.js';
import type { Session } from './types.js';

export type TaskHandlerDependencies = {
  repository: EditorTaskRepository;
  authenticate(request: Request): Promise<Session | null>;
};

function json(body: unknown, status: number, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

function parseExpectedVersion(value: string | null): number | null {
  if (!value) return null;
  const normalized = value.trim().replace(/^W\//, '').replace(/^"|"$/g, '');
  const version = Number(normalized);
  return Number.isInteger(version) && version > 0 ? version : null;
}

function correlationId(request: Request) {
  return request.headers.get('x-request-id')?.trim() || crypto.randomUUID();
}

export async function handlePatchEditorTask(
  request: Request,
  taskId: string,
  dependencies: TaskHandlerDependencies,
): Promise<Response> {
  if (request.method !== 'PATCH') return json({ error: 'METHOD_NOT_ALLOWED' }, 405, { allow: 'PATCH' });

  const session = await dependencies.authenticate(request);
  if (!session) return json({ error: 'UNAUTHENTICATED' }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'INVALID_JSON' }, 400);
  }

  const requestCorrelationId = correlationId(request);
  let result;
  try {
    result = await updateEditorTask({
      repository: dependencies.repository,
      session,
      taskId,
      rawPatch: body,
      expectedVersion: parseExpectedVersion(request.headers.get('if-match')),
      correlationId: requestCorrelationId,
    });
  } catch {
    return json({ error: 'INTERNAL_ERROR', requestId: requestCorrelationId }, 500, { 'x-request-id': requestCorrelationId });
  }

  switch (result.kind) {
    case 'updated':
      return json({ data: projectTask(result.task, result.visibleFields) }, 200, { etag: `"${result.task.version}"` });
    case 'not_found':
      return json({ error: 'NOT_FOUND' }, 404);
    case 'forbidden':
      return json({ error: 'NOT_FOUND' }, 404);
    case 'invalid':
      return json({ error: 'INVALID_PATCH', reason: result.reason }, 400);
    case 'precondition_required':
      return json({ error: 'IF_MATCH_REQUIRED' }, 428);
    case 'conflict':
      return json({ error: 'VERSION_CONFLICT', currentVersion: result.currentVersion }, 409);
  }
}

export async function handleTransitionEditorTask(
  request: Request,
  taskId: string,
  dependencies: TaskHandlerDependencies,
): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405, { allow: 'POST' });

  const session = await dependencies.authenticate(request);
  if (!session) return json({ error: 'UNAUTHENTICATED' }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'INVALID_JSON' }, 400);
  }
  const raw = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : {};
  const unknownFields = Object.keys(raw).filter((field) => !['to', 'reason'].includes(field));
  if (unknownFields.length > 0) return json({ error: 'INVALID_TRANSITION', reason: `UNKNOWN_FIELD:${unknownFields.join(',')}` }, 400);

  const requestCorrelationId = correlationId(request);
  let result;
  try {
    result = await transitionEditorTask({
      repository: dependencies.repository,
      session,
      taskId,
      to: raw.to,
      reason: raw.reason,
      expectedVersion: parseExpectedVersion(request.headers.get('if-match')),
      correlationId: requestCorrelationId,
    });
  } catch {
    return json({ error: 'INTERNAL_ERROR', requestId: requestCorrelationId }, 500, { 'x-request-id': requestCorrelationId });
  }

  switch (result.kind) {
    case 'updated':
      return json({ data: projectTask(result.task, result.visibleFields) }, 200, { etag: `\"${result.task.version}\"` });
    case 'not_found':
      return json({ error: 'NOT_FOUND' }, 404);
    case 'forbidden':
      return json({ error: 'NOT_FOUND' }, 404);
    case 'invalid':
      return json({ error: 'INVALID_TRANSITION', reason: result.reason }, 409);
    case 'precondition_required':
      return json({ error: 'IF_MATCH_REQUIRED' }, 428);
    case 'conflict':
      return json({ error: 'VERSION_CONFLICT', currentVersion: result.currentVersion }, 409);
  }
}

export async function handleGetEditorTask(
  request: Request,
  taskId: string,
  dependencies: TaskHandlerDependencies,
): Promise<Response> {
  if (request.method !== 'GET') return json({ error: 'METHOD_NOT_ALLOWED' }, 405, { allow: 'GET' });

  const session = await dependencies.authenticate(request);
  if (!session) return json({ error: 'UNAUTHENTICATED' }, 401);
  const requestCorrelationId = correlationId(request);

  try {
    const result = await readEditorTask({
      repository: dependencies.repository,
      session,
      taskId,
      correlationId: requestCorrelationId,
    });
    if (result.kind === 'not_found') return json({ error: 'NOT_FOUND' }, 404);
    return json({ data: result.data }, 200, { etag: `"${result.version}"` });
  } catch {
    return json({ error: 'INTERNAL_ERROR', requestId: requestCorrelationId }, 500, { 'x-request-id': requestCorrelationId });
  }
}
