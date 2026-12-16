import { decideEditorTaskRead } from './policy.js';
import { safeTaskProjection } from './projection.js';
import type { EditorTaskRepository } from './repository.js';
import type { Session } from './types.js';

export type ReadEditorTaskResult =
  | { kind: 'found'; data: Record<string, unknown>; version: number }
  | { kind: 'not_found' };

export async function readEditorTask(input: {
  repository: EditorTaskRepository;
  session: Session;
  taskId: string;
  correlationId: string;
  now?: string;
}): Promise<ReadEditorTaskResult> {
  return input.repository.transaction(async (transaction) => {
    const workspaceIds = input.session.memberships
      .filter((membership) => membership.userId === input.session.userId)
      .map((membership) => membership.workspaceId);
    const task = await transaction.getTask(input.taskId, workspaceIds);
    if (!task) return { kind: 'not_found' };

    const decision = decideEditorTaskRead(input.session, task);
    if (!decision.allowed) {
      await transaction.appendAudit({
        workspaceId: task.workspaceId,
        actorId: input.session.userId,
        action: 'editor_task.read.denied',
        resourceType: 'editor_task',
        resourceId: task.id,
        dataClass: task.dataClass,
        allowed: false,
        reason: decision.reasonCode,
        changedFields: [],
        correlationId: input.correlationId,
        expectedVersion: null,
        currentVersion: task.version,
        occurredAt: input.now ?? new Date().toISOString(),
      });
      return { kind: 'not_found' };
    }

    return {
      kind: 'found',
      data: safeTaskProjection(task, decision.visibleFields),
      version: task.version,
    };
  });
}
