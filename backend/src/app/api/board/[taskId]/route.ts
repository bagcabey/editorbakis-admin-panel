import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';
import {
  appendBoardAudit,
  assertAllowedFields,
  enqueueBoardNotification,
  isPastDate,
  loadBoardTask,
  PRIVATE_HEADERS,
  requireDate,
  requireText,
  requireUuid,
  requireVersion,
  taskProjection,
} from '../../../../board-shared.js';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ taskId: string }> };
type Action = 'start' | 'submit' | 'accept' | 'return' | 'update' | 'cancel';

function actionOf(value: unknown): Action {
  if (value === 'start' || value === 'submit' || value === 'accept' || value === 'return' || value === 'update' || value === 'cancel') return value;
  throw new ApiError('TASK_ACTION_INVALID', 400);
}
function actorNameQuery() {
  return `select display_name from public.app_user where id = $1::uuid`;
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const { taskId: rawTaskId } = await context.params;
    const taskId = requireUuid(rawTaskId, 'TASK_NOT_FOUND');
    const body = await parseJson(request);
    const action = actionOf(body.action);
    const allowed = action === 'return'
      ? ['action', 'version', 'returnNote']
      : action === 'update'
        ? ['action', 'version', 'editorId', 'dueOn', 'note']
        : ['action', 'version'];
    assertAllowedFields(body, allowed);
    const version = requireVersion(body.version);
    const correlation = correlationId(request);
    const isAdmin = auth.memberships.some((membership) => membership.workspaceId === workspaceId && membership.role === 'admin');

    const updated = await withTransaction(async (client) => {
      const current = await loadBoardTask(client, workspaceId, taskId, true);
      if (!current) throw new ApiError('TASK_NOT_FOUND', 404);
      if (Number(current.version) !== version) throw new ApiError('VERSION_CONFLICT', 409, { currentVersion: Number(current.version) });

      if (action === 'start' || action === 'submit') {
        if (!isAdmin && current.editor_id !== auth.userId) throw new ApiError('TASK_ASSIGNEE_REQUIRED', 403);
      } else {
        requireRole(auth, workspaceId, ['admin']);
      }

      let nextStatus: string | null = null;
      let operationStatus: string | null = null;
      let serviceStatus: string | null = null;
      let returnNote: string | null = null;
      let editorId: string | null = null;
      let editorName: string | null = null;
      let dueOn: string | null = null;
      let note: string | null = null;
      if (action === 'start') {
        if (current.status !== 'planned') throw new ApiError('TASK_TRANSITION_INVALID', 409);
        nextStatus = 'in_progress'; operationStatus = 'in_progress'; serviceStatus = 'in_progress';
      } else if (action === 'submit') {
        if (current.status !== 'in_progress') throw new ApiError('TASK_TRANSITION_INVALID', 409);
        nextStatus = 'ready_for_review'; operationStatus = 'internal_review'; serviceStatus = 'internal_review';
      } else if (action === 'accept') {
        if (current.status !== 'ready_for_review') throw new ApiError('TASK_TRANSITION_INVALID', 409);
        nextStatus = 'completed'; operationStatus = 'approved'; serviceStatus = 'approved';
      } else if (action === 'return') {
        if (current.status !== 'ready_for_review') throw new ApiError('TASK_TRANSITION_INVALID', 409);
        returnNote = requireText(body.returnNote, 'RETURN_NOTE_REQUIRED', 4000);
        nextStatus = 'in_progress'; operationStatus = 'in_progress'; serviceStatus = 'in_progress';
      } else if (action === 'cancel') {
        if (current.status === 'completed' || current.status === 'cancelled') throw new ApiError('TASK_TRANSITION_INVALID', 409);
        nextStatus = 'cancelled'; operationStatus = 'cancelled'; serviceStatus = 'cancelled';
      } else {
        if (current.status === 'completed' || current.status === 'cancelled') throw new ApiError('TASK_TRANSITION_INVALID', 409);
        editorId = requireUuid(body.editorId, 'EDITOR_ID_INVALID');
        dueOn = requireDate(body.dueOn, 'DUE_ON_INVALID');
        if (dueOn !== current.due_on && isPastDate(dueOn)) throw new ApiError('DUE_ON_PAST', 400);
        note = requireText(body.note, 'TASK_NOTE_INVALID', 4000, 0);
        const member = await client.query<{ display_name: string }>(
          `select au.display_name from public.workspace_membership wm
             join public.app_user au on au.id = wm.user_id
            where wm.workspace_id = $1::uuid and wm.user_id = $2::uuid
              and wm.membership_status = 'active' and au.status = 'active'
              and wm.role in ('admin', 'lead_editor', 'editor')`,
          [workspaceId, editorId],
        );
        if (!member.rows[0]) throw new ApiError('EDITOR_NOT_ACTIVE', 400);
        editorName = member.rows[0].display_name;
      }

      const taskUpdate = await client.query<{ version: number }>(
        `update public.editor_task
            set status = case when $1::boolean then $2::task_status else status end,
                return_note = case when $3::boolean then $4 else return_note end,
                assignee_id = case when $5::boolean then $6::uuid else assignee_id end,
                due_on = case when $7::boolean then $8::date else due_on end,
                note = case when $9::boolean then $10 else note end,
                version = version + 1,
                updated_at = now()
          where id = $11::uuid and version = $12
          returning version`,
        [nextStatus !== null, nextStatus, returnNote !== null, returnNote, editorId !== null, editorId, dueOn !== null, dueOn, note !== null, note, taskId, version],
      );
      if (taskUpdate.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);

      if (editorId !== null) {
        await client.query(
          `update public.project_operation po
              set assignee_id = $1::uuid, version = version + 1, updated_at = now()
            where po.id = (select project_operation_id from public.editor_task where id = $2::uuid)`,
          [editorId, taskId],
        );
        await client.query(
          `update public.project_service ps
              set owner_id = $1::uuid, version = version + 1, updated_at = now()
            where ps.id = (
              select po.project_service_id
                from public.project_operation po
                join public.editor_task et on et.project_operation_id = po.id
               where et.id = $2::uuid
            )`,
          [editorId, taskId],
        );
      }
      if (operationStatus !== null && serviceStatus !== null) {
        await client.query(
          `update public.project_operation
              set status = $1::operation_status, version = version + 1, updated_at = now()
            where id = (select project_operation_id from public.editor_task where id = $2::uuid)`,
          [operationStatus, taskId],
        );
        await client.query(
          `update public.project_service
              set status = $1::project_service_status, version = version + 1, updated_at = now()
            where id = (
              select po.project_service_id
                from public.project_operation po
                join public.editor_task et on et.project_operation_id = po.id
               where et.id = $2::uuid
            )`,
          [serviceStatus, taskId],
        );
      }

      const actor = await client.query<{ display_name: string }>(actorNameQuery(), [auth.userId]);
      const actorName = actor.rows[0]?.display_name ?? 'Ekip üyesi';
      const taskActionKind = action === 'submit' ? 'task.submitted'
        : action === 'return' ? 'task.returned'
          : action === 'accept' ? 'task.accepted'
            : null;
      if (taskActionKind) {
        if (action === 'submit') {
          const recipients = await client.query<{ user_id: string }>(
            `select user_id::text from eb_security.board_manager_recipients($1::uuid, $2::uuid)`,
            [workspaceId, auth.userId],
          );
          for (const recipient of recipients.rows) {
            await enqueueBoardNotification(client, workspaceId, recipient.user_id, taskActionKind, 'editor_task', taskId, { workId: current.work_id, workTitle: current.work_title, actorName, editorName: current.editor_name }, `${taskActionKind}:${taskId}:${recipient.user_id}:${Number(taskUpdate.rows[0]!.version)}`);
          }
        } else if (current.editor_id) {
          await enqueueBoardNotification(client, workspaceId, current.editor_id, taskActionKind, 'editor_task', taskId, { workId: current.work_id, workTitle: current.work_title, actorName, editorName: current.editor_name }, `${taskActionKind}:${taskId}:${current.editor_id}:${Number(taskUpdate.rows[0]!.version)}`);
        }
      }
      const changedFields = action === 'update'
        ? ['editorId', 'dueOn', 'note']
        : ['status', ...(returnNote === null ? [] : ['returnNote'])];
      await appendBoardAudit(client, workspaceId, auth.userId, `task.${action}`, 'editor_task', taskId, changedFields, correlation, version, Number(taskUpdate.rows[0]!.version), `TASK_${action.toUpperCase()}`);
      if (editorId !== null && editorId !== current.editor_id) {
        await enqueueBoardNotification(client, workspaceId, editorId, 'task.assigned', 'editor_task', taskId, { workId: current.work_id, workTitle: current.work_title, actorName, editorName: editorName ?? current.editor_name }, `task.assigned:${taskId}:${editorId}:${Number(taskUpdate.rows[0]!.version)}`);
      }
      const loaded = await loadBoardTask(client, workspaceId, taskId);
      if (!loaded) throw new Error('TASK_DISAPPEARED_AFTER_UPDATE');
      return taskProjection(loaded);
    });

    return Response.json({ task: updated }, { headers: PRIVATE_HEADERS });
  });
}
