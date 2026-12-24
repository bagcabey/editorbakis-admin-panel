import { parseJson, requirePermission, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';
import { assertAllowedFields } from '../workshops/_shared.js';

export const dynamic = 'force-dynamic';

type CatalogRow = {
  id: string;
  code: string;
  canonical_name: string;
  domain: string;
  item_kind: string;
  data_class: string;
  workflow_template_version: number;
};

const serviceCodePattern = /^[a-z0-9]+(?:[._-][a-z0-9]+)+$/;

function normalizeServiceCodes(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 30) return null;
  const codes = value.map((entry) => typeof entry === 'string' ? entry.trim() : '');
  if (codes.some((code) => !serviceCodePattern.test(code))) return null;
  if (new Set(codes).size !== codes.length) return null;
  return codes;
}

function normalizeTimestamp(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

function requiredText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized.length >= 2 && normalized.length <= maxLength ? normalized : null;
}

async function loadCatalog(client: { query: <T>(text: string, values?: unknown[]) => Promise<{ rows: T[] }> }, serviceCodes: string[]): Promise<CatalogRow[]> {
  const result = await client.query<CatalogRow>(
    `select id::text, code, canonical_name, domain, item_kind, data_class::text,
            workflow_template_version
       from service_catalog_item
      where active = true and publicly_selectable = true and code = any($1::text[])`,
    [serviceCodes],
  );
  if (result.rows.length !== serviceCodes.length) throw new Error('SERVICE_NOT_FOUND');
  if (result.rows.some((item) => item.domain !== 'editorial' || item.item_kind !== 'client_service')) throw new Error('SERVICE_NOT_ALLOWED');
  return result.rows;
}

async function createServiceChain(
  client: { query: <T>(text: string, values?: unknown[]) => Promise<{ rows: T[] }> },
  projectId: string,
  ownerId: string,
  item: CatalogRow,
): Promise<void> {
  const service = await client.query<{ id: string }>(
    `insert into project_service
       (project_id, catalog_item_id, catalog_snapshot, owner_id, status)
     values ($1::uuid, $2::uuid, $3::jsonb, $4::uuid, 'accepted')
     returning id::text`,
    [
      projectId,
      item.id,
      JSON.stringify({
        code: item.code,
        name: item.canonical_name,
        dataClass: item.data_class,
        workflowTemplateVersion: item.workflow_template_version,
      }),
      ownerId,
    ],
  );
  const operation = await client.query<{ id: string }>(
    `insert into project_operation (project_service_id, operation_code, assignee_id, status)
     values ($1::uuid, $2, $3::uuid, 'planned')
     returning id::text`,
    [service.rows[0]!.id, item.code, ownerId],
  );
  await client.query(
    `insert into deliverable_definition (project_service_id, code, label, required)
     values ($1::uuid, $2, $3, true)
     on conflict (project_service_id, code) do nothing`,
    [service.rows[0]!.id, `${item.code}.final`, `${item.canonical_name} teslimi`],
  );
  await client.query(
    `insert into editor_task (project_operation_id, title, assignee_id, status)
     values ($1::uuid, $2, $3::uuid, 'planned')`,
    [operation.rows[0]!.id, item.canonical_name, ownerId],
  );
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    await requirePermission(context, workspaceId, 'work.read.summary');
    // Deliberately a safe team projection: operations, task notes, blockers and
    // assignee IDs never cross this endpoint.
    const result = await query(`
      select id, title, "authorDisplayName", status, version, "committedDue",
             "canManage", "primaryEditorName", services
        from eb_security.workspace_work_summary
       order by "committedDue" nulls last`);
    return Response.json({ works: result.rows });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    requireRole(context, workspaceId, ['admin']);
    await requirePermission(context, workspaceId, 'work.create');
    const body = await parseJson(request);
    assertAllowedFields(body, ['title', 'authorDisplayName', 'serviceCodes', 'committedDue']);
    const title = requiredText(body.title, 240);
    const authorDisplayName = requiredText(body.authorDisplayName, 160);
    const serviceCodes = normalizeServiceCodes(body.serviceCodes);
    const committedDue = normalizeTimestamp(body.committedDue);
    const hasDue = Object.hasOwn(body, 'committedDue');
    if (!title || !authorDisplayName || !serviceCodes || (hasDue && body.committedDue !== null && committedDue === null)) {
      return Response.json({ error: 'WORK_INPUT_INVALID' }, { status: 400 });
    }

    const result = await withTransaction(async (client) => {
      const catalog = await loadCatalog(client, serviceCodes);
      const work = await client.query<{ id: string }>(
        `insert into work (workspace_id, title, author_display_name, created_by)
         values ($1::uuid, $2, $3, $4::uuid)
         returning id::text`,
        [workspaceId, title, authorDisplayName, context.userId],
      );
      const workId = work.rows[0]!.id;
      const project = await client.query<{ id: string; version: number }>(
        `insert into project
           (workspace_id, work_id, primary_editor_id, status, committed_due, created_by)
         values ($1::uuid, $2::uuid, $3::uuid, 'planned', $4::timestamptz, $3::uuid)
         returning id::text, version`,
        [workspaceId, workId, context.userId, hasDue ? committedDue : null],
      );
      const itemByCode = new Map(catalog.map((item) => [item.code, item]));
      for (const code of serviceCodes) await createServiceChain(client, project.rows[0]!.id, context.userId, itemByCode.get(code)!);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'work.created', 'work', $3::uuid,
                true, 'WORK_OWNER', $4::text[], $5)`,
        [workspaceId, context.userId, workId, ['title', 'authorDisplayName', 'serviceCodes', 'committedDue'], request.headers.get('x-request-id') || crypto.randomUUID()],
      );
      return { id: workId, title, authorDisplayName, serviceCodes, version: project.rows[0]!.version };
    });
    return Response.json({ work: result }, { status: 201 });
  });
}
