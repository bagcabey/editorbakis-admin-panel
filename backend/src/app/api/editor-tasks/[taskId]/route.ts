import type { PoolClient } from 'pg';
import { withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';
import { handleGetEditorTask, handlePatchEditorTask, handleTransitionEditorTask } from '../../../../http.js';
import type { EditorTaskRepository, EditorTaskTransaction, EditorTaskMutation, UpdateResult } from '../../../../repository.js';
import type { AuditEvent, EditorTaskRecord } from '../../../../types.js';

type RouteContext = { params: Promise<{ taskId: string }> };
type TaskRow = {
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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function mapTask(row: TaskRow): EditorTaskRecord {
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

/**
 * The task domain service is shared with the non-HTTP contract tests. This
 * adapter deliberately uses the request-scoped `withTransaction` boundary so
 * every SELECT/UPDATE runs as eb_app with the authenticated workspace context.
 * It replaces the old OIDC + unscoped Pool path.
 */
function createRequestScopedTransaction(client: PoolClient): EditorTaskTransaction {
  const getTask = async (taskId: string, workspaceIds: string[]): Promise<EditorTaskRecord | null> => {
    const result = await client.query<TaskRow>(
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
    if (!assignments.length) throw new Error('EDITOR_TASK_MUTATION_EMPTY');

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
      `select eb_audit.append_event(
        $1::uuid, $2::uuid, $3, $4, $5::uuid, $6, $7, $8::text[], $9,
        $10, $11, null, null
      )`,
      [
        event.workspaceId,
        event.actorId,
        event.action,
        event.resourceType,
        event.resourceId,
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

const requestScopedRepository: EditorTaskRepository = {
  transaction<T>(callback: (transaction: EditorTaskTransaction) => Promise<T>): Promise<T> {
    return withTransaction((client) => callback(createRequestScopedTransaction(client)));
  },
};

function invalidTaskId(taskId: string): Response | null {
  return UUID_PATTERN.test(taskId) ? null : Response.json({ error: 'TASK_ID_INVALID' }, { status: 400 });
}

async function runTaskRequest(
  request: Request,
  taskId: string,
  handler: (request: Request, taskId: string, dependencies: {
    repository: EditorTaskRepository;
    authenticate: () => Promise<{ userId: string; memberships: Array<{ userId: string; workspaceId: string; role: 'editor' | 'lead_editor' | 'admin'; customRoleId: string | null }> }>;
  }) => Promise<Response>,
): Promise<Response> {
  const invalid = invalidTaskId(taskId);
  if (invalid) return invalid;

  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    // Keep the domain session bound to the selected workspace. Passing every
    // membership to the service would reintroduce cross-workspace ANY queries.
    const session = {
      userId: context.userId,
      memberships: context.memberships.filter((membership) => membership.workspaceId === workspaceId),
    };
    return handler(request, taskId, {
      repository: requestScopedRepository,
      authenticate: async () => session,
    });
  });
}

export async function GET(request: Request, routeContext: RouteContext) {
  const { taskId } = await routeContext.params;
  return runTaskRequest(request, taskId, handleGetEditorTask);
}

export async function PATCH(request: Request, routeContext: RouteContext) {
  const { taskId } = await routeContext.params;
  return runTaskRequest(request, taskId, handlePatchEditorTask);
}

export async function POST(request: Request, routeContext: RouteContext) {
  const { taskId } = await routeContext.params;
  return runTaskRequest(request, taskId, handleTransitionEditorTask);
}
