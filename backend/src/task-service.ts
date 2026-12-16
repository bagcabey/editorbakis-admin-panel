import { decideEditorTaskUpdate } from './policy.js';
import type { EditorTaskPatch, EditorTaskRecord, Session } from './types.js';
import type { EditorTaskRepository } from './repository.js';

const allowedPatchFields = new Set(['progress', 'progressNote']);

export type UpdateTaskResult =
  | { kind: 'updated'; task: EditorTaskRecord; visibleFields: string[] }
  | { kind: 'not_found' }
  | { kind: 'forbidden'; reasonCode: string }
  | { kind: 'invalid'; reason: string }
  | { kind: 'precondition_required' }
  | { kind: 'conflict'; currentVersion: number };

function validatePatch(raw: unknown, current: EditorTaskRecord): { ok: true; patch: EditorTaskPatch; fields: string[] } | { ok: false; reason: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'PATCH_OBJECT_REQUIRED' };
  }

  const body = raw as Record<string, unknown>;
  const fields = Object.keys(body);
  const unexpected = fields.filter((field) => !allowedPatchFields.has(field));
  if (unexpected.length > 0) {
    return { ok: false, reason: `MASS_ASSIGNMENT_REJECTED:${unexpected.join(',')}` };
  }
  if (fields.length === 0) {
    return { ok: false, reason: 'PATCH_NOT_EMPTY' };
  }

  const patch: EditorTaskPatch = {};
  if ('progress' in body) {
    if (!Number.isInteger(body.progress) || (body.progress as number) < 0 || (body.progress as number) > 100) {
      return { ok: false, reason: 'PROGRESS_RANGE_INVALID' };
    }
    patch.progress = body.progress as number;
  }
  if ('progressNote' in body) {
    if (body.progressNote !== null && typeof body.progressNote !== 'string') {
      return { ok: false, reason: 'PROGRESS_NOTE_INVALID' };
    }
    patch.progressNote = body.progressNote as string | null;
  }
  return { ok: true, patch, fields };
}

export async function updateEditorTask(input: {
  repository: EditorTaskRepository;
  session: Session;
  taskId: string;
  rawPatch: unknown;
  expectedVersion: number | null;
  correlationId: string;
  now?: string;
}): Promise<UpdateTaskResult> {
  return input.repository.transaction(async (transaction) => {
    const workspaceIds = input.session.memberships
      .filter((membership) => membership.userId === input.session.userId)
      .map((membership) => membership.workspaceId);
    const task = await transaction.getTask(input.taskId, workspaceIds);
    if (!task) return { kind: 'not_found' };

    const decision = decideEditorTaskUpdate(input.session, task);
    if (!decision.allowed) {
      await transaction.appendAudit({
        workspaceId: task.workspaceId,
        actorId: input.session.userId,
        action: 'editor_task.update.denied',
        resourceType: 'editor_task',
        resourceId: task.id,
        dataClass: task.dataClass,
        allowed: false,
        reason: decision.reasonCode,
        changedFields: [],
        correlationId: input.correlationId,
        expectedVersion: input.expectedVersion,
        currentVersion: task.version,
        occurredAt: input.now ?? new Date().toISOString(),
      });
      return { kind: 'forbidden', reasonCode: decision.reasonCode };
    }

    if (input.expectedVersion === null) return { kind: 'precondition_required' };

    const validation = validatePatch(input.rawPatch, task);
    if (!validation.ok) return { kind: 'invalid', reason: validation.reason };

    const update = await transaction.updateTask(task.id, input.expectedVersion, validation.patch, workspaceIds);
    if (update.kind === 'conflict') {
      await transaction.appendAudit({
        workspaceId: task.workspaceId,
        actorId: input.session.userId,
        action: 'editor_task.update.conflict',
        resourceType: 'editor_task',
        resourceId: task.id,
        dataClass: task.dataClass,
        allowed: false,
        reason: 'VERSION_CONFLICT',
        changedFields: validation.fields,
        correlationId: input.correlationId,
        expectedVersion: input.expectedVersion,
        currentVersion: update.currentVersion,
        occurredAt: input.now ?? new Date().toISOString(),
      });
      return { kind: 'conflict', currentVersion: update.currentVersion };
    }

    await transaction.appendAudit({
      workspaceId: task.workspaceId,
      actorId: input.session.userId,
      action: 'editor_task.update',
      resourceType: 'editor_task',
      resourceId: task.id,
      dataClass: task.dataClass,
      allowed: true,
      reason: decision.reasonCode,
      changedFields: validation.fields,
      correlationId: input.correlationId,
      expectedVersion: input.expectedVersion,
      currentVersion: update.task.version,
      occurredAt: input.now ?? new Date().toISOString(),
    });
    return { ...update, visibleFields: decision.visibleFields };
  });
}
