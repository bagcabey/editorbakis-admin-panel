import type { AuditEvent, EditorTaskPatch, EditorTaskRecord, TaskStatus } from './types.js';

export type EditorTaskMutation = EditorTaskPatch | { status: TaskStatus };

export type UpdateResult =
  | { kind: 'updated'; task: EditorTaskRecord }
  | { kind: 'conflict'; currentVersion: number };

export type EditorTaskTransaction = {
  getTask(taskId: string, workspaceIds: string[]): Promise<EditorTaskRecord | null>;
  updateTask(taskId: string, expectedVersion: number, patch: EditorTaskMutation, workspaceIds: string[]): Promise<UpdateResult>;
  appendAudit(event: AuditEvent): Promise<void>;
};

export type EditorTaskRepository = {
  transaction<T>(callback: (transaction: EditorTaskTransaction) => Promise<T>): Promise<T>;
};

/**
 * Yalnız domain testleri içindir. Üretim adaptörü bu portu PostgreSQL transaction
 * ve SELECT ... FOR UPDATE ile uygulamalıdır; bu sınıf canlı veri kaynağı değildir.
 */
export class MemoryEditorTaskRepository implements EditorTaskRepository {
  readonly tasks = new Map<string, EditorTaskRecord>();
  readonly auditEvents: AuditEvent[] = [];
  failAudit = false;

  async transaction<T>(callback: (transaction: EditorTaskTransaction) => Promise<T>): Promise<T> {
    const taskSnapshot = new Map(
      [...this.tasks.entries()].map(([id, task]) => [id, { ...task } as EditorTaskRecord]),
    );
    const auditLength = this.auditEvents.length;
    const transaction: EditorTaskTransaction = {
      getTask: async (taskId, workspaceIds) => {
        const task = this.tasks.get(taskId);
        return task && workspaceIds.includes(task.workspaceId) ? task : null;
      },
      updateTask: async (taskId, expectedVersion, patch, _workspaceIds) => {
        const current = this.tasks.get(taskId);
        if (!current || current.version !== expectedVersion) {
          return { kind: 'conflict', currentVersion: current?.version ?? -1 };
        }

        const next: EditorTaskRecord = {
          ...current,
          ...patch,
          version: current.version + 1,
        };
        this.tasks.set(taskId, next);
        return { kind: 'updated', task: next };
      },
      appendAudit: async (event) => {
        if (this.failAudit) throw new Error('AUDIT_WRITE_FAILED');
        this.auditEvents.push(event);
      },
    };

    try {
      return await callback(transaction);
    } catch (error) {
      this.tasks.clear();
      for (const [id, task] of taskSnapshot) this.tasks.set(id, task);
      this.auditEvents.splice(auditLength);
      throw error;
    }
  }
}
