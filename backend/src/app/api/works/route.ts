import { errorResponse, parseJson, requireAuth, workspaceIdOf } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const context = await requireAuth(request);
    const workspaceId = workspaceIdOf(context);
    const result = await query(`select w.id::text, w.title, w.author_display_name as "authorDisplayName", p.status, p.version, p.committed_due as "committedDue", p.primary_editor_id::text as "primaryEditorId", au.display_name as "primaryEditorName", coalesce(json_agg(json_build_object('id', ps.id::text, 'code', sci.code, 'name', sci.canonical_name, 'status', ps.status, 'ownerId', ps.owner_id::text)) filter (where ps.id is not null), '[]') as services from work w join project p on p.work_id = w.id left join app_user au on au.id = p.primary_editor_id left join project_service ps on ps.project_id = p.id left join service_catalog_item sci on sci.id = ps.catalog_item_id where w.workspace_id = $1::uuid group by w.id, p.id, au.display_name order by w.updated_at desc`, [workspaceId]);
    return Response.json({ works: result.rows });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const context = await requireAuth(request);
    const workspaceId = workspaceIdOf(context);
    const body = await parseJson(request);
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const authorDisplayName = typeof body.authorDisplayName === 'string' ? body.authorDisplayName.trim() : '';
    const serviceCodes = Array.isArray(body.serviceCodes) ? body.serviceCodes.filter((value): value is string => typeof value === 'string') : [];
    if (title.length < 2 || authorDisplayName.length < 2 || serviceCodes.length === 0 || serviceCodes.some((code) => !code.startsWith('editorial.'))) return Response.json({ error: 'WORK_INPUT_INVALID' }, { status: 400 });
    const due = typeof body.committedDue === 'string' && body.committedDue ? body.committedDue : null;
    const result = await withTransaction(async (client) => {
      const catalog = await client.query<{ id: string; code: string; canonical_name: string; data_class: string }>('select id::text, code, canonical_name, data_class::text from service_catalog_item where active = true and code = any($1::text[])', [serviceCodes]);
      if (catalog.rows.length !== new Set(serviceCodes).size) throw new Error('SERVICE_NOT_FOUND');
      const work = await client.query<{ id: string }>('insert into work (workspace_id, title, author_display_name, created_by) values ($1::uuid, $2, $3, $4::uuid) returning id::text', [workspaceId, title, authorDisplayName, context.userId]);
      const workId = work.rows[0]!.id;
      const project = await client.query<{ id: string }>('insert into project (workspace_id, work_id, primary_editor_id, status, committed_due, created_by) values ($1::uuid, $2::uuid, $3::uuid, \'planned\', $4::timestamptz, $3::uuid) returning id::text', [workspaceId, workId, context.userId, due]);
      for (const item of catalog.rows) {
        const service = await client.query<{ id: string }>('insert into project_service (project_id, catalog_item_id, catalog_snapshot, owner_id, status) values ($1::uuid, $2::uuid, $3::jsonb, $4::uuid, \'accepted\') returning id::text', [project.rows[0]!.id, item.id, JSON.stringify({ code: item.code, name: item.canonical_name, dataClass: item.data_class }), context.userId]);
        const operation = await client.query<{ id: string }>('insert into project_operation (project_service_id, operation_code, assignee_id, status) values ($1::uuid, $2, $3::uuid, \'planned\') returning id::text', [service.rows[0]!.id, item.code, context.userId]);
        await client.query('insert into editor_task (project_operation_id, title, assignee_id, status) values ($1::uuid, $2, $3::uuid, \'planned\')', [operation.rows[0]!.id, item.canonical_name, context.userId]);
      }
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'work.created', 'work', $3::uuid, true, 'WORK_OWNER', $4::text[], $5)`, [workspaceId, context.userId, workId, ['title', 'authorDisplayName', 'serviceCodes', 'committedDue'], request.headers.get('x-request-id') || crypto.randomUUID()]);
      return { id: workId, title, authorDisplayName, serviceCodes };
    });
    return Response.json({ work: result }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

