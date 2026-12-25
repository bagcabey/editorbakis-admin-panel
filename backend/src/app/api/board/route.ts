import { withAuthenticatedRequest } from '../../../api-utils.js';
import { query } from '../../../db.js';
import { PRIVATE_HEADERS, taskProjection, type BoardTaskDbRow } from '../../../board-shared.js';
import type { BoardEditor, BoardResponse, BoardWork } from '../../panel/types.js';

export const dynamic = 'force-dynamic';

type BoardQueryRow = {
  editors: BoardEditor[];
  unassigned: BoardWork[];
  tasks: BoardTaskDbRow[];
};

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const result = await query<BoardQueryRow>(
      `with work_rows as (
         select b.work_id as id,
                b.title,
                b.author,
                b.genre_code as genre,
                b.word_count,
                b.work_status,
                b.created_at,
                coalesce((
                  select jsonb_agg(done.service_name order by done.service_name)
                    from (
                      select distinct coalesce(ps.catalog_snapshot->>'name', sci.canonical_name) as service_name
                        from public.editor_task et
                        join public.project_operation po on po.id = et.project_operation_id
                        join public.project_service ps on ps.id = po.project_service_id
                        join public.service_catalog_item sci on sci.id = ps.catalog_item_id
                       where po.project_service_id = ps.id
                         and ps.project_id = (select p.id from public.project p where p.work_id::text = b.work_id and p.workspace_id::text = b.workspace_id)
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
                (
                  select count(*)::int
                    from public.editor_task et
                    join public.project_operation po on po.id = et.project_operation_id
                    join public.project_service ps on ps.id = po.project_service_id
                    join public.project p on p.id = ps.project_id
                   where p.work_id::text = b.work_id
                     and p.workspace_id::text = b.workspace_id
                     and et.status not in ('completed', 'cancelled')
                ) as open_task_count
           from eb_security.board_work_summary b
          where b.workspace_id = $1::text
       ), task_rows as (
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
            and et.status <> 'cancelled'
            and (et.status <> 'completed' or et.updated_at >= now() - interval '30 days')
       )
       select coalesce((
                select jsonb_agg(jsonb_build_object(
                  'id', members.id,
                  'displayName', members.display_name,
                  'role', members.role,
                  'openTaskCount', members.open_task_count,
                  'acceptingWork', members.accepting_work
                ) order by members.display_name, members.id)
                  from eb_security.board_editor_summary members
                 where members.workspace_id = $1::text
              ), '[]'::jsonb) as editors,
              coalesce((
                select jsonb_agg(jsonb_build_object(
                  'id', work.id,
                  'title', work.title,
                  'author', work.author,
                  'genre', work.genre,
                  'wordCount', work.word_count,
                  'doneServices', work.done_services,
                  'stage', work.stage,
                  'createdAt', work.created_at
                ) order by work.created_at desc, work.id)
                  from work_rows work
                 where work.work_status = 'active'
                   and work.open_task_count = 0
              ), '[]'::jsonb) as unassigned,
              coalesce((
                select jsonb_agg(to_jsonb(tasks) order by tasks.updated_at desc, tasks.id)
                  from task_rows tasks
              ), '[]'::jsonb) as tasks`,
      [workspaceId],
    );

    const row = result.rows[0] ?? { editors: [], unassigned: [], tasks: [] };
    const response: BoardResponse = {
      canAssign: auth.memberships.some((membership) => membership.workspaceId === workspaceId && membership.role === 'admin'),
      editors: row.editors ?? [],
      unassigned: row.unassigned ?? [],
      tasks: (row.tasks ?? []).map(taskProjection),
    };
    return Response.json(response, { headers: PRIVATE_HEADERS });
  });
}
