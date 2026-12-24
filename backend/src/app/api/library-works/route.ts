import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';
import {
  appendBoardAudit,
  assertAllowedFields,
  GENRE_CODES,
  PRIVATE_HEADERS,
  optionalFileUrl,
  optionalGenre,
  optionalWordCount,
  STAGE_CODES,
  taskProjection,
  type BoardTaskDbRow,
} from '../../../board-shared.js';
import type { BoardTask, BoardWork, GenreCode, WorkRow, WorksResponse } from '../../panel/types.js';

export const dynamic = 'force-dynamic';

type RawWorkRow = BoardWork & {
  status: 'active' | 'archived';
  version: number;
  openTasks: BoardTaskDbRow[];
};

function workProjection(row: RawWorkRow): WorkRow {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    genre: row.genre,
    wordCount: row.wordCount,
    doneServices: row.doneServices,
    stage: row.stage,
    createdAt: row.createdAt,
    status: row.status,
    version: Number(row.version),
    openTasks: (row.openTasks ?? []).map(taskProjection),
  };
}
function projectListSql(): string {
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
       and et.status not in ('completed', 'cancelled')
  ), work_rows as (
    select b.work_id as id,
           b.title,
           b.author,
           b.genre_code as genre,
           b.word_count,
           b.work_status as status,
           b.version,
           b.created_at,
           coalesce((
             select jsonb_agg(done.service_name order by done.service_name)
               from (
                 select distinct coalesce(ps.catalog_snapshot->>'name', sci.canonical_name) as service_name
                   from public.editor_task et
                   join public.project_operation po on po.id = et.project_operation_id
                   join public.project_service ps on ps.id = po.project_service_id
                   join public.service_catalog_item sci on sci.id = ps.catalog_item_id
                   join public.project p on p.id = ps.project_id
                  where p.work_id::text = b.work_id
                    and p.workspace_id::text = b.workspace_id
                    and et.status = 'completed'
               ) done
           ), '[]'::jsonb) as done_services,
           (
             select ws.code
               from public.work_stage ws
              where ws.work_id::text = b.work_id
                and ws.status = 'active'
              order by array_position(array['on_degerlendirme','gelisim','yazar_revizyonu','redaksiyon','yazar_onayi','dizgi','son_okuma','baski_oncesi'], ws.code)
              limit 1
           ) as stage,
           coalesce((
             select jsonb_agg(to_jsonb(tasks) order by tasks.updated_at desc, tasks.id)
               from task_rows tasks
              where tasks.work_id = b.work_id
           ), '[]'::jsonb) as open_tasks
      from eb_security.board_work_summary b
     where b.workspace_id = $1::text
  )
  select id, title, author, genre, word_count as "wordCount", status,
         version, created_at as "createdAt", done_services as "doneServices",
         stage, open_tasks as "openTasks"
    from work_rows
   order by created_at desc, id`;
}

async function loadWorks(workspaceId: string): Promise<WorkRow[]> {
  const result = await query<RawWorkRow>(projectListSql(), [workspaceId]);
  return result.rows.map(workProjection);
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const works = await loadWorks(workspaceId);
    const response: WorksResponse = {
      canEdit: auth.memberships.some((membership) => membership.workspaceId === workspaceId && membership.role === 'admin'),
      works,
    };
    return Response.json(response, { headers: PRIVATE_HEADERS });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const body = await parseJson(request);
    assertAllowedFields(body, ['title', 'author', 'genre', 'wordCount', 'brief', 'fileUrl']);
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const author = typeof body.author === 'string' ? body.author.trim() : '';
    if (!title || title.length > 240) throw new ApiError('WORK_TITLE_INVALID', 400);
    if (!author || author.length > 160) throw new ApiError('WORK_AUTHOR_INVALID', 400);
    const genre = optionalGenre(body.genre) as GenreCode | null;
    const wordCount = optionalWordCount(body.wordCount);
    if (typeof body.brief !== 'string' || body.brief.trim().length > 20_000) throw new ApiError('WORK_BRIEF_INVALID', 400);
    const brief = body.brief.trim();
    const fileUrl = optionalFileUrl(body.fileUrl);
    const correlation = correlationId(request);

    const work = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: string; created_at: Date }>(
        `insert into public.work (workspace_id, title, author_display_name, created_by)
         values ($1::uuid, $2, $3, $4::uuid)
         returning id::text, created_at`,
        [workspaceId, title, author, auth.userId],
      );
      const workId = inserted.rows[0]!.id;
      const project = await client.query<{ version: number }>(
        `insert into public.project (workspace_id, work_id, status, created_by)
         values ($1::uuid, $2::uuid, 'planned', $3::uuid)
         returning version`,
        [workspaceId, workId, auth.userId],
      );
      await client.query(
        `insert into public.work_stage (work_id, code, status)
         select $1::uuid, stage.code, case when stage.ordinal = 1 then 'active' else 'pending' end
           from unnest($2::text[]) with ordinality as stage(code, ordinal)`,
        [workId, [...STAGE_CODES]],
      );
      await client.query(
        `insert into public.work_brief (work_id, genre_code, word_count, brief, file_url)
         values ($1::uuid, $2, $3::integer, $4, $5)`,
        [workId, genre, wordCount, brief, fileUrl],
      );
      await appendBoardAudit(client, workspaceId, auth.userId, 'work.created', 'work', workId, ['title', 'author', 'genre', 'wordCount', 'brief', 'fileUrl'], correlation, null, project.rows[0]!.version, 'WORK_CREATED');
      return {
        id: workId,
        title,
        author,
        genre,
        wordCount,
        doneServices: [],
        stage: 'on_degerlendirme' as const,
        createdAt: inserted.rows[0]!.created_at.toISOString(),
        status: 'active' as const,
        version: Number(project.rows[0]!.version),
        openTasks: [],
      } satisfies RawWorkRow;
    });

    return Response.json({ work: workProjection(work) }, { status: 201, headers: PRIVATE_HEADERS });
  });
}
