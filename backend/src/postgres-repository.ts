import type { Pool, PoolClient } from 'pg';
import type { EditorTaskRepository, EditorTaskMutation, EditorTaskTransaction, UpdateResult } from './repository.js';
import type { AuditEvent, EditorTaskRecord } from './types.js';

type EditorTaskRow = {
  id: string;
  workspace_id: string;
  project_id: string;
  project_owner_id: string | null;
  assignee_id: string | null;
  reviewer_id: string | null;
  status: EditorTaskRecord['status'];
  progress: number;
  blocker: string | null;
  progress_note: string | null;
  version: number;
  data_class: EditorTaskRecord['dataClass'];
};

function mapTask(row: EditorTaskRow): EditorTaskRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    projectId: row.project_id,
    projectOwnerId: row.project_owner_id,
    assigneeId: row.assignee_id,
    reviewerId: row.reviewer_id,
    status: row.status,
    progress: row.progress,
    blocker: row.blocker,
    progressNote: row.progress_note,
    version: row.version,
    dataClass: row.data_class,
  };
}

function createTransaction(client: PoolClient): EditorTaskTransaction {
  const getTask = async (taskId: string, workspaceIds: string[]): Promise<EditorTaskRecord | null> => {
    const result = await client.query<EditorTaskRow>(
      `
        select
          et.id::text as id,
          p.workspace_id::text as workspace_id,
          p.id::text as project_id,
          p.primary_editor_id::text as project_owner_id,
          et.assignee_id::text as assignee_id,
          po.reviewer_id::text as reviewer_id,
          et.status::text as status,
          et.progress,
          et.blocker,
          et.progress_note,
          et.version,
          sci.data_class::text as data_class
        from editor_task et
        join project_operation po on po.id = et.project_operation_id
        join project_service ps on ps.id = po.project_service_id
        join project p on p.id = ps.project_id
        join service_catalog_item sci on sci.id = ps.catalog_item_id
        where et.id = $1::uuid
          and p.workspace_id = any($2::uuid[])
        limit 1
        for update
      `,
      [taskId, workspaceIds],
    );
    return result.rows[0] ? mapTask(result.rows[0]) : null;
  };

  const updateTask = async (
    taskId: string,
    expectedVersion: number,
    patch: EditorTaskMutation,
    workspaceIds: string[],
  ): Promise<UpdateResult> => {
    const assignments: string[] = [];
    const values: unknown[] = [];

    if ('status' in patch) {
      assignments.push(`status = $${values.length + 1}::task_status`);
      values.push(patch.status);
    }
    if ('progress' in patch) {
      assignments.push(`progress = $${values.length + 1}`);
      values.push(patch.progress);
    }
    if ('progressNote' in patch) {
      assignments.push(`progress_note = $${values.length + 1}`);
      values.push(patch.progressNote);
    }
    if (assignments.length === 0) throw new Error('EDITOR_TASK_MUTATION_EMPTY');

    const expectedParam = values.length + 1;
    const taskParam = values.length + 2;
    const workspaceParam = values.length + 3;
    const result = await client.query<{ version: number }>(
      `
        update editor_task et
        set ${assignments.join(', ')}, version = version + 1, updated_at = now()
        where et.id = $${taskParam}::uuid
          and et.version = $${expectedParam}
          and exists (
            select 1
            from project_operation po
            join project_service ps on ps.id = po.project_service_id
            join project p on p.id = ps.project_id
            where po.id = et.project_operation_id
              and p.workspace_id = any($${workspaceParam}::uuid[])
          )
        returning version
      `,
      [...values, expectedVersion, taskId, workspaceIds],
    );

    if (result.rowCount === 1) {
      const next = await getTask(taskId, workspaceIds);
      if (!next) throw new Error('EDITOR_TASK_DISAPPEARED_AFTER_UPDATE');
      return { kind: 'updated', task: next };
    }

    const current = await client.query<{ version: number }>(
      `
        select et.version
        from editor_task et
        join project_operation po on po.id = et.project_operation_id
        join project_service ps on ps.id = po.project_service_id
        join project p on p.id = ps.project_id
        where et.id = $1::uuid
          and p.workspace_id = any($2::uuid[])
        limit 1
      `,
      [taskId, workspaceIds],
    );
    return { kind: 'conflict', currentVersion: current.rows[0]?.version ?? -1 };
  };

  const appendAudit = async (event: AuditEvent): Promise<void> => {
    await client.query(
      `
        insert into audit_event
          (workspace_id, actor_id, action, resource_type, resource_id, data_class,
           allowed, reason, changed_fields, correlation_id, expected_version,
           current_version)
        values
          ($1::uuid, $2::uuid, $3, $4, $5::uuid, $6::data_class,
           $7, $8, $9, $10, $11, $12)
      `,
      [
        event.workspaceId,
        event.actorId,
        event.action,
        event.resourceType,
        event.resourceId,
        event.dataClass,
        event.allowed,
        event.reason,
        event.changedFields,
        event.correlationId,
        event.expectedVersion,
        event.currentVersion,
      ],
    );
  };

  return { getTask, updateTask, appendAudit };
}

/**
 * Üretim repository’si. Bütün statement’lar aynı checked-out client üzerinde
 * çalışır; mutation ve audit COMMIT öncesi aynı transaction’dadır.
 */
export class PostgresEditorTaskRepository implements EditorTaskRepository {
  constructor(private readonly pool: Pool) {}

  async transaction<T>(callback: (transaction: EditorTaskTransaction) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(createTransaction(client));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
