import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { withTransaction } from '../../../db.js';
import { createPlannedPayable } from '../../../board-finance.js';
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
  taskProjection,
} from '../../../board-shared.js';

export const dynamic = 'force-dynamic';

const MAX_KURUS = Number.MAX_SAFE_INTEGER;

function optionalFee(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > MAX_KURUS) {
    throw new ApiError('FEE_INVALID', 400);
  }
  return value as number;
}
export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const body = await parseJson(request);
    assertAllowedFields(body, ['workId', 'serviceCode', 'editorId', 'dueOn', 'note', 'feeKurus']);
    const workId = requireUuid(body.workId, 'WORK_NOT_FOUND');
    const serviceCode = requireText(body.serviceCode, 'SERVICE_CODE_INVALID', 160);
    const editorId = requireUuid(body.editorId, 'EDITOR_ID_INVALID');
    const dueOn = requireDate(body.dueOn, 'DUE_ON_INVALID');
    if (isPastDate(dueOn)) throw new ApiError('DUE_ON_PAST', 400);
    const note = requireText(body.note, 'TASK_NOTE_INVALID', 4000, 0);
    const feeKurus = optionalFee(body.feeKurus);
    const correlation = correlationId(request);

    const task = await withTransaction(async (client) => {
      const work = await client.query<{
        id: string;
        title: string;
        project_id: string;
        project_version: number;
      }>(
        `select w.id::text, w.title, p.id::text as project_id, p.version as project_version
           from public.work w
           join public.project p on p.work_id = w.id and p.workspace_id = w.workspace_id
          where w.id = $1::uuid
            and w.workspace_id = $2::uuid
            and p.status <> 'archived'
          for update of p`,
        [workId, workspaceId],
      );
      if (!work.rows[0]) throw new ApiError('WORK_NOT_FOUND', 404);

      const member = await client.query<{ display_name: string; role: string }>(
        `select au.display_name, wm.role::text as role
           from public.workspace_membership wm
           join public.app_user au on au.id = wm.user_id
          where wm.workspace_id = $1::uuid
            and wm.user_id = $2::uuid
            and wm.membership_status = 'active'
            and au.status = 'active'
            and wm.role in ('admin', 'lead_editor', 'editor')`,
        [workspaceId, editorId],
      );
      if (!member.rows[0]) throw new ApiError('EDITOR_NOT_ACTIVE', 400);

      const catalog = await client.query<{ id: string; code: string; canonical_name: string }>(
        `select id::text, code, canonical_name
           from public.service_catalog_item
          where code = $1
            and domain = 'editorial'
            and active
          limit 1`,
        [serviceCode],
      );
      if (!catalog.rows[0]) throw new ApiError('SERVICE_NOT_FOUND', 404);

      const existingService = await client.query<{ id: string; status: string; version: number }>(
        `select ps.id::text, ps.status::text, ps.version
           from public.project_service ps
          where ps.project_id = $1::uuid
            and ps.catalog_item_id = $2::uuid
          for update`,
        [work.rows[0].project_id, catalog.rows[0].id],
      );
      const existingServiceRow = existingService.rows[0];
      const serviceId = existingServiceRow?.id ?? crypto.randomUUID();
      if (existingServiceRow) {
        const open = await client.query<{ id: string }>(
          `select et.id::text
             from public.editor_task et
             join public.project_operation po on po.id = et.project_operation_id
            where po.project_service_id = $1::uuid
              and et.status not in ('completed', 'cancelled')
            limit 1`,
          [serviceId],
        );
        if (open.rows[0]) throw new ApiError('TASK_ALREADY_OPEN', 409);
        await client.query(
          `update public.project_service
              set owner_id = $2::uuid,
                  status = 'accepted',
                  version = version + 1,
                  updated_at = now()
            where id = $1::uuid`,
          [serviceId, editorId],
        );
      } else {
        await client.query(
          `insert into public.project_service
             (id, project_id, catalog_item_id, catalog_snapshot, owner_id, status)
           values ($1::uuid, $2::uuid, $3::uuid, $4::jsonb, $5::uuid, 'accepted')`,
          [serviceId, work.rows[0].project_id, catalog.rows[0].id, JSON.stringify({ code: serviceCode, name: catalog.rows[0].canonical_name }), editorId],
        );
      }

      const operation = await client.query<{ id: string }>(
        `insert into public.project_operation
           (project_service_id, operation_code, assignee_id, status)
         values ($1::uuid, $2, $3::uuid, 'planned')
         returning id::text`,
        [serviceId, serviceCode, editorId],
      );
      const taskId = crypto.randomUUID();
      await client.query(
        `insert into public.editor_task
           (id, project_operation_id, title, assignee_id, status, due_on, note)
         values ($1::uuid, $2::uuid, $3, $4::uuid, 'planned', $5::date, $6)`,
        [taskId, operation.rows[0]!.id, catalog.rows[0].canonical_name, editorId, dueOn, note],
      );

      const actor = await client.query<{ display_name: string }>(
        `select display_name from public.app_user where id = $1::uuid`,
        [auth.userId],
      );
      const actorName = actor.rows[0]?.display_name ?? 'Yönetici';
      await enqueueBoardNotification(
        client,
        workspaceId,
        editorId,
        'task.assigned',
        'editor_task',
        taskId,
        { workId, workTitle: work.rows[0].title, serviceName: catalog.rows[0].canonical_name, actorName, editorName: member.rows[0].display_name },
        `task.assigned:${taskId}:${editorId}`,
      );
      if (feeKurus !== null) {
        await createPlannedPayable(client, {
          workspaceId,
          editorId,
          workId,
          taskId,
          description: `${work.rows[0].title} · ${catalog.rows[0].canonical_name}`,
          amountKurus: feeKurus,
          dueOn,
          createdBy: auth.userId,
        });
      }
      await appendBoardAudit(client, workspaceId, auth.userId, 'task.assigned', 'editor_task', taskId, ['editorId', 'serviceCode', 'dueOn', 'note', ...(feeKurus === null ? [] : ['feeKurus'])], correlation, null, 1, 'TASK_ASSIGNED');
      const loaded = await loadBoardTask(client, workspaceId, taskId);
      if (!loaded) throw new Error('TASK_DISAPPEARED_AFTER_ASSIGNMENT');
      return taskProjection(loaded);
    });

    return Response.json({ task }, { status: 201, headers: PRIVATE_HEADERS });
  });
}
