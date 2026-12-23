import { withAuthenticatedRequest } from '../../../api-utils.js';
import { query } from '../../../db.js';

export const dynamic = 'force-dynamic';

const taskStatuses = new Set(['backlog', 'planned', 'in_progress', 'ready_for_review', 'completed', 'blocked', 'waiting_for_input', 'cancelled']);

type TaskRow = {
  id: string;
  project_id: string;
  work_id: string;
  work_title: string;
  author_display_name: string;
  service_name: string;
  operation_code: string;
  title: string;
  status: string;
  progress: number;
  progress_note: string | null;
  blocker: string | null;
  version: number;
  committed_due: string | null;
  updated_at: string;
};

function projectTask(row: TaskRow) {
  return {
    id: row.id,
    projectId: row.project_id,
    workId: row.work_id,
    workTitle: row.work_title,
    authorDisplayName: row.author_display_name,
    serviceName: row.service_name,
    operationCode: row.operation_code,
    title: row.title,
    status: row.status,
    progress: row.progress,
    progressNote: row.progress_note,
    blocker: row.blocker,
    version: row.version,
    committedDue: row.committed_due,
    updatedAt: row.updated_at,
  };
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async () => {
    const params = new URL(request.url).searchParams;
    const rawStatus = params.get('status')?.trim() || null;
    const search = params.get('q')?.trim().slice(0, 120) || null;
    if (rawStatus && !taskStatuses.has(rawStatus)) return Response.json({ error: 'TASK_STATUS_INVALID' }, { status: 400 });
    const result = await query<TaskRow>(
      `select id, project_id, work_id, work_title, author_display_name,
              service_name, operation_code, title, status, progress,
              progress_note, blocker, version, committed_due, updated_at
         from eb_security.workspace_task_summary
        where ($1::text is null or status = ($1::task_status)::text)
          and ($2::text is null or concat_ws(' ', title, work_title, service_name, operation_code) ilike '%' || $2 || '%')
        order by committed_due nulls last, updated_at desc, id asc
        limit 100`,
      [rawStatus, search],
    );
    return Response.json({ tasks: result.rows.map(projectTask) });
  });
}

