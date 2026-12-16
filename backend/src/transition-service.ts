import { decideEditorTaskUpdate } from './policy.js';
import type { EditorTaskRepository } from './repository.js';
import type { EditorTaskRecord, Session, TaskStatus } from './types.js';

export const allowedTaskTransitions: Record<TaskStatus, TaskStatus[]> = {
  backlog: ['planned', 'blocked', 'cancelled'],
  planned: ['in_progress', 'blocked', 'cancelled'],
  in_progress: ['ready_for_review', 'blocked', 'waiting_for_input', 'cancelled'],
  ready_for_review: ['completed', 'in_progress', 'blocked'],
  completed: [],
  blocked: ['planned', 'in_progress', 'cancelled'],
  waiting_for_input: ['planned', 'in_progress', 'cancelled'],
  cancelled: [],
};

export type TransitionTaskResult =
  | { kind: 'updated'; task: EditorTaskRecord; visibleFields: string[] }
  | { kind: 'not_found' }
  | { kind: 'forbidden'; reasonCode: string }
  | { kind: 'invalid'; reason: string }
  | { kind: 'precondition_required' }
  | { kind: 'conflict'; currentVersion: number };

export async function transitionEditorTask(input: {
  repository: EditorTaskRepository;
  session: Session;
  taskId: string;
  to: unknown;
  reason?: unknown;
  expectedVersion: number | null;
  correlationId: string;
  now?: string;
}): Promise<TransitionTaskResult> {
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
        action: 'editor_task.transition.denied',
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
    if (typeof input.to !== 'string' || !Object.prototype.hasOwnProperty.call(allowedTaskTransitions, input.to)) {
      return { kind: 'invalid', reason: 'INVALID_STATUS' };
    }

    const to = input.to as TaskStatus;
    if (to === task.status || !allowedTaskTransitions[task.status].includes(to)) {
      return { kind: 'invalid', reason: 'STATUS_TRANSITION_NOT_ALLOWED' };
    }
    if (typeof input.reason !== 'undefined' && typeof input.reason !== 'string') {
      return { kind: 'invalid', reason: 'TRANSITION_REASON_INVALID' };
    }

    if (to === 'blocked') {
      return { kind: 'invalid', reason: 'BLOCKER_RECORD_REQUIRED' };
    }
    if (to === 'waiting_for_input') {
      return { kind: 'invalid', reason: 'INPUT_REQUEST_REQUIRED' };
    }

    // Review çıktısı ve DoD bağlanana kadar bu kapı güvenli biçimde kapalıdır.
    if (task.status === 'in_progress' && to === 'ready_for_review') {
      return { kind: 'invalid', reason: 'OUTPUT_AND_DOD_REQUIRED' };
    }

    const update = await transaction.updateTask(task.id, input.expectedVersion, { status: to }, workspaceIds);
    if (update.kind === 'conflict') {
      await transaction.appendAudit({
        workspaceId: task.workspaceId,
        actorId: input.session.userId,
        action: 'editor_task.transition.conflict',
        resourceType: 'editor_task',
        resourceId: task.id,
        dataClass: task.dataClass,
        allowed: false,
        reason: 'VERSION_CONFLICT',
        changedFields: ['status'],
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
      action: 'editor_task.transition',
      resourceType: 'editor_task',
      resourceId: task.id,
      dataClass: task.dataClass,
      allowed: true,
      reason: typeof input.reason === 'string' && input.reason.length > 0 ? input.reason : 'TASK_TRANSITION',
      changedFields: ['status'],
      correlationId: input.correlationId,
      expectedVersion: input.expectedVersion,
      currentVersion: update.task.version,
      occurredAt: input.now ?? new Date().toISOString(),
    });
    return { ...update, visibleFields: decision.visibleFields };
  });
}
