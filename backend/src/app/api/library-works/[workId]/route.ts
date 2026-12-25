import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import {
  appendBoardAudit,
  assertAllowedFields,
  assertKnownStageCode,
  GENRE_CODES,
  PRIVATE_HEADERS,
  requireUuid,
  requireVersion,
  taskProjection,
  type BoardTaskDbRow,
} from '../../../../board-shared.js';
import type { BoardTask, StageStatus, WorkDetailResponse, WorkRow, WorkStage } from '../../../panel/types.js';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ workId: string }> };
type DetailRow = {
  id: string;
  title: string;
  author: string;
  genre: WorkRow['genre'];
  word_count: number | null;
  status: WorkRow['status'];
  version: number;
  created_at: string;
  brief: string | null;
  file_url: string | null;
  can_read_private: boolean;
  can_message: boolean;
  stages: WorkStage[];
  tasks: BoardTaskDbRow[];
};

const STAGE_STATUSES: StageStatus[] = ['pending', 'active', 'done', 'skipped'];

function detailSql(): string {
  return `with task_rows as (
    select et.id::text,
           w.id::text as work_id,
           w.title as work_title,
           w.author_display_name as author,
           b.genre_code,
           coalesce(ps.catalog_snapshot->>'code', sci.code) as service_code,
           coalesce(ps.catalog_snapshot->>'name', sci.canonical_name) as service_name,
           coalesce(et.assignee_id::text, '') as editor_id,
           coalesce(assignee.display_name, 'Atanmamış') as editor_name,
           et.status::text as status,
           et.due_on::text as due_on,
           coalesce(et.note, '') as note,
           coalesce(et.return_note, '') as return_note,
           et.version,
           to_char(et.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as updated_at
      from public.editor_task et
      join public.project_operation po on po.id = et.project_operation_id
      join public.project_service ps on ps.id = po.project_service_id
      join public.project p on p.id = ps.project_id
      join public.work w on w.id = p.work_id and w.workspace_id = p.workspace_id
      join public.service_catalog_item sci on sci.id = ps.catalog_item_id
      left join eb_security.board_work_summary b on b.work_id = w.id::text
      left join eb_security.board_editor_summary assignee
        on assignee.id = et.assignee_id::text and assignee.workspace_id = p.workspace_id::text
     where p.workspace_id = $1::uuid
       and p.work_id = $2::uuid
  )
  select b.work_id as id,
         b.title,
         b.author,
         b.genre_code as genre,
         b.word_count,
         b.work_status as status,
         b.version,
         to_char(b.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at,
         case when eb_security.board_private_work_access($1::uuid, $2::uuid, eb_security.request_user_id()) then wb.brief else null end as brief,
         case when eb_security.board_private_work_access($1::uuid, $2::uuid, eb_security.request_user_id()) then wb.file_url else null end as file_url,
         eb_security.board_private_work_access($1::uuid, $2::uuid, eb_security.request_user_id()) as can_read_private,
         eb_security.board_message_write_access($1::uuid, $2::uuid, eb_security.request_user_id()) as can_message,
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'code', ws.code, 'status', ws.status, 'completedOn',
             case when ws.completed_on is null then null else ws.completed_on::text end
           ) order by array_position(array['on_degerlendirme','gelisim','yazar_revizyonu','redaksiyon','yazar_onayi','dizgi','son_okuma','baski_oncesi'], ws.code))
             from public.work_stage ws
            where ws.work_id = $2::uuid
         ), '[]'::jsonb) as stages,
         coalesce((
           select jsonb_agg(to_jsonb(tasks) order by tasks.updated_at desc, tasks.id)
             from task_rows tasks
         ), '[]'::jsonb) as tasks
    from eb_security.board_work_summary b
    left join public.work_brief wb on wb.work_id = b.work_id::uuid
   where b.workspace_id = $1::text
     and b.work_id = $2::text`;
}
async function loadDetail(workspaceId: string, workId: string): Promise<DetailRow | null> {
  const result = await query<DetailRow>(detailSql(), [workspaceId, workId]);
  return result.rows[0] ?? null;
}

function detailResponse(row: DetailRow, canEdit: boolean): WorkDetailResponse {
  const work: Record<string, unknown> = {
    id: row.id,
    title: row.title,
    author: row.author,
    genre: row.genre,
    wordCount: row.word_count,
    doneServices: [...new Set(row.tasks.filter((task) => task.status === 'completed').map((task) => task.service_code))],
    stage: row.stages.find((stage) => stage.status === 'active')?.code ?? null,
    createdAt: row.created_at,
    status: row.status,
    version: Number(row.version),
    openTasks: row.tasks.filter((task) => task.status !== 'completed' && task.status !== 'cancelled').map(taskProjection),
  };
  if (row.can_read_private) {
    work.brief = row.brief ?? '';
    work.fileUrl = row.file_url;
  }
  return {
    canEdit,
    canMessage: row.can_message,
    canReadMessages: row.can_read_private,
    work: work as WorkDetailResponse['work'],
    stages: row.stages,
    tasks: row.tasks.map(taskProjection),
  };
}

function workPatchValues(body: Record<string, unknown>): {
  title?: string;
  author?: string;
  genre?: string | null;
  wordCount?: number | null;
  brief?: string;
  fileUrl?: string | null;
  status?: 'active' | 'archived';
  stages?: Array<{ code: string; status: StageStatus }>;
} {
  const result: ReturnType<typeof workPatchValues> = {};
  if (Object.hasOwn(body, 'title')) {
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 240) throw new ApiError('WORK_TITLE_INVALID', 400);
    result.title = body.title.trim();
  }
  if (Object.hasOwn(body, 'author')) {
    if (typeof body.author !== 'string' || !body.author.trim() || body.author.trim().length > 160) throw new ApiError('WORK_AUTHOR_INVALID', 400);
    result.author = body.author.trim();
  }
  if (Object.hasOwn(body, 'genre')) result.genre = body.genre === null ? null : (typeof body.genre === 'string' ? body.genre : (() => { throw new ApiError('WORK_GENRE_INVALID', 400); })());
  if (Object.hasOwn(body, 'wordCount')) {
    if (body.wordCount !== null && (!Number.isInteger(body.wordCount) || (body.wordCount as number) < 0 || (body.wordCount as number) > 10_000_000)) throw new ApiError('WORK_WORD_COUNT_INVALID', 400);
    result.wordCount = body.wordCount as number | null;
  }
  if (Object.hasOwn(body, 'brief')) {
    if (typeof body.brief !== 'string' || body.brief.trim().length > 20_000) throw new ApiError('WORK_BRIEF_INVALID', 400);
    result.brief = body.brief.trim();
  }
  if (Object.hasOwn(body, 'fileUrl')) {
    const value = body.fileUrl;
    if (value !== null && typeof value !== 'string') throw new ApiError('WORK_FILE_URL_INVALID', 400);
    result.fileUrl = value as string | null;
  }
  if (Object.hasOwn(body, 'status')) {
    if (body.status !== 'active' && body.status !== 'archived') throw new ApiError('WORK_STATUS_INVALID', 400);
    result.status = body.status;
  }
  if (Object.hasOwn(body, 'stages')) {
    if (!Array.isArray(body.stages) || body.stages.length === 0) throw new ApiError('WORK_STAGE_INVALID', 400);
    const seen = new Set<string>();
    result.stages = body.stages.map((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new ApiError('WORK_STAGE_INVALID', 400);
      const item = entry as Record<string, unknown>;
      assertAllowedFields(item, ['code', 'status']);
      const code = assertKnownStageCode(item.code);
      if (seen.has(code)) throw new ApiError('WORK_STAGE_INVALID', 400);
      seen.add(code);
      if (typeof item.status !== 'string' || !STAGE_STATUSES.includes(item.status as StageStatus)) throw new ApiError('WORK_STAGE_INVALID', 400);
      return { code, status: item.status as StageStatus };
    });
  }
  return result;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const { workId: rawWorkId } = await context.params;
    const workId = requireUuid(rawWorkId, 'WORK_NOT_FOUND');
    const row = await loadDetail(workspaceId, workId);
    if (!row) throw new ApiError('WORK_NOT_FOUND', 404);
    const canEdit = auth.memberships.some((membership) => membership.workspaceId === workspaceId && membership.role === 'admin');
    return Response.json(detailResponse(row, canEdit), { headers: PRIVATE_HEADERS });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const { workId: rawWorkId } = await context.params;
    const workId = requireUuid(rawWorkId, 'WORK_NOT_FOUND');
    const body = await parseJson(request);
    assertAllowedFields(body, ['version', 'title', 'author', 'genre', 'wordCount', 'brief', 'fileUrl', 'stages', 'status']);
    const version = requireVersion(body.version);
    const patch = workPatchValues(body);
    if (Object.keys(patch).length === 0) throw new ApiError('WORK_UPDATE_EMPTY', 400);
    if (patch.fileUrl !== undefined && patch.fileUrl !== null) {
      try {
        const url = new URL(patch.fileUrl);
        if (url.protocol !== 'https:' || patch.fileUrl.length > 2000 || /\s/u.test(patch.fileUrl)) throw new Error('invalid');
      } catch {
        throw new ApiError('WORK_FILE_URL_INVALID', 400);
      }
    }
    if (patch.genre !== undefined && patch.genre !== null && !GENRE_CODES.includes(patch.genre as never)) throw new ApiError('WORK_GENRE_INVALID', 400);
    const correlation = correlationId(request);

    await withTransaction(async (client) => {
      const current = await client.query<{ project_id: string; title: string; author: string; status: string; current_version: number }>(
        `select p.id::text as project_id, w.title, w.author_display_name as author,
                p.status::text as status, p.version as current_version
           from public.project p
           join public.work w on w.id = p.work_id and w.workspace_id = p.workspace_id
          where p.work_id = $1::uuid and p.workspace_id = $2::uuid
          for update of p`,
        [workId, workspaceId],
      );
      if (!current.rows[0]) throw new ApiError('WORK_NOT_FOUND', 404);
      if (Number(current.rows[0].current_version) !== version) throw new ApiError('VERSION_CONFLICT', 409, { currentVersion: Number(current.rows[0].current_version) });
      if (patch.status === 'archived') {
        const open = await client.query<{ id: string }>(
          `select et.id::text
             from public.editor_task et
             join public.project_operation po on po.id = et.project_operation_id
             join public.project_service ps on ps.id = po.project_service_id
            where ps.project_id = $1::uuid
              and et.status not in ('completed', 'cancelled')
            limit 1`,
          [current.rows[0].project_id],
        );
        if (open.rows[0]) throw new ApiError('WORK_HAS_OPEN_TASKS', 409);
      }
      const nextStatus = patch.status === undefined ? current.rows[0].status : patch.status;
      const updated = await client.query<{ version: number }>(
        `update public.project
            set status = $1::project_status,
                version = version + 1,
                updated_at = now()
          where id = $2::uuid and version = $3
          returning version`,
        [nextStatus, current.rows[0].project_id, version],
      );
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      if (patch.title !== undefined || patch.author !== undefined) {
        const renamed = await client.query(
          `update public.work
              set title = coalesce($1, title),
                  author_display_name = coalesce($2, author_display_name),
                  updated_at = now()
            where id = $3::uuid and workspace_id = $4::uuid`,
          [patch.title ?? null, patch.author ?? null, workId, workspaceId],
        );
        if (renamed.rowCount !== 1) throw new ApiError('WORK_NOT_FOUND', 404);
      }
      if (patch.genre !== undefined || patch.wordCount !== undefined || patch.brief !== undefined || patch.fileUrl !== undefined) {
        await client.query(
          `update public.work_brief
              set genre_code = case when $1::boolean then $2 else genre_code end,
                  word_count = case when $3::boolean then $4::integer else word_count end,
                  brief = case when $5::boolean then $6 else brief end,
                  file_url = case when $7::boolean then $8 else file_url end,
                  version = version + 1,
                  updated_at = now()
            where work_id = $9::uuid`,
          [patch.genre !== undefined, patch.genre ?? null, patch.wordCount !== undefined, patch.wordCount ?? null, patch.brief !== undefined, patch.brief ?? null, patch.fileUrl !== undefined, patch.fileUrl ?? null, workId],
        );
      }
      if (patch.stages) {
        for (const stage of patch.stages) {
          await client.query(
            `update public.work_stage
                set status = $1,
                    completed_on = case when $1 = 'done' then coalesce(completed_on, (now() at time zone 'Europe/Istanbul')::date) else null end,
                    updated_at = now()
              where work_id = $2::uuid and code = $3`,
            [stage.status, workId, stage.code],
          );
        }
      }
      await appendBoardAudit(client, workspaceId, auth.userId, 'work.updated', 'work', workId, Object.keys(patch), correlation, version, Number(updated.rows[0]!.version), 'WORK_UPDATED');
    });

    const row = await loadDetail(workspaceId, workId);
    if (!row) throw new ApiError('WORK_NOT_FOUND', 404);
    return Response.json(detailResponse(row, true), { headers: PRIVATE_HEADERS });
  });
}
