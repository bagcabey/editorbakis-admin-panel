import { ApiError, parseJson, requirePermission, withAuthenticatedRequest } from '../../../../api-utils.js';
import { hasRole } from '../../../../auth.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields, requestId } from '../../workshops/_shared.js';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ workId: string }> };
type CatalogRow = { id: string; code: string; canonical_name: string; domain: string; item_kind: string; data_class: string; workflow_template_version: number };

const serviceCodePattern = /^[a-z0-9]+(?:[._-][a-z0-9]+)+$/;
const projectStatuses = new Set(['draft', 'awaiting_acceptance', 'planned', 'active', 'waiting_on_client', 'completed', 'archived', 'cancelled', 'blocked']);
const operationStatuses = new Set(['planned', 'ready', 'in_progress', 'internal_review', 'client_review', 'revision', 'approved', 'delivered', 'closed', 'blocked', 'waiting_for_input', 'cancelled']);
const taskStatuses = new Set(['backlog', 'planned', 'in_progress', 'ready_for_review', 'completed', 'blocked', 'waiting_for_input', 'cancelled']);

type OperationUpdate = {
  id: string;
  version: number;
  status?: string;
  taskId?: string;
  taskVersion?: number;
  taskStatus?: string;
  progress?: number;
};

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function serviceCodesFrom(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 30) return null;
  const codes = value.map((entry) => typeof entry === 'string' ? entry.trim() : '');
  if (codes.some((code) => !serviceCodePattern.test(code)) || new Set(codes).size !== codes.length) return null;
  return codes;
}

function operationUpdatesFrom(value: unknown): OperationUpdate[] | undefined | null {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) return null;
  const updates: OperationUpdate[] = [];
  const ids = new Set<string>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    const candidate = entry as Record<string, unknown>;
    try {
      assertAllowedFields(candidate, ['id', 'version', 'status', 'taskId', 'taskVersion', 'taskStatus', 'progress']);
    } catch {
      return null;
    }
    if (typeof candidate.id !== 'string' || !isUuid(candidate.id) || ids.has(candidate.id)) return null;
    const version = Number(candidate.version);
    if (!Number.isInteger(version) || version < 1) return null;
    const status = Object.hasOwn(candidate, 'status') ? candidate.status : undefined;
    if (status !== undefined && (typeof status !== 'string' || !operationStatuses.has(status))) return null;
    const taskId = Object.hasOwn(candidate, 'taskId') ? candidate.taskId : undefined;
    if (taskId !== undefined && (typeof taskId !== 'string' || !isUuid(taskId))) return null;
    const taskVersionValue = Object.hasOwn(candidate, 'taskVersion') ? Number(candidate.taskVersion) : undefined;
    if (taskVersionValue !== undefined && (!Number.isInteger(taskVersionValue) || taskVersionValue < 1)) return null;
    const taskStatus = Object.hasOwn(candidate, 'taskStatus') ? candidate.taskStatus : undefined;
    if (taskStatus !== undefined && (typeof taskStatus !== 'string' || !taskStatuses.has(taskStatus))) return null;
    const progress = Object.hasOwn(candidate, 'progress') ? Number(candidate.progress) : undefined;
    if (progress !== undefined && (!Number.isInteger(progress) || progress < 0 || progress > 100)) return null;
    const hasTaskChanges = taskStatus !== undefined || progress !== undefined;
    if (hasTaskChanges && (taskId === undefined || taskVersionValue === undefined)) return null;
    if (!hasTaskChanges && (taskId !== undefined || taskVersionValue !== undefined)) return null;
    if (status === undefined && !hasTaskChanges) return null;
    ids.add(candidate.id);
    const update: OperationUpdate = { id: candidate.id, version };
    if (status !== undefined) update.status = status;
    if (taskId !== undefined) update.taskId = taskId;
    if (taskVersionValue !== undefined) update.taskVersion = taskVersionValue;
    if (taskStatus !== undefined) update.taskStatus = taskStatus;
    if (progress !== undefined) update.progress = progress;
    updates.push(update);
  }
  return updates;
}

function textIfProvided(body: Record<string, unknown>, key: string, maxLength: number): string | null | undefined {
  if (!Object.hasOwn(body, key)) return undefined;
  if (typeof body[key] !== 'string') return null;
  const value = body[key].trim();
  return value.length >= 2 && value.length <= maxLength ? value : null;
}

function timestampIfProvided(body: Record<string, unknown>): { provided: boolean; value: string | null; valid: boolean } {
  if (!Object.hasOwn(body, 'committedDue')) return { provided: false, value: null, valid: true };
  if (body.committedDue === null || body.committedDue === '') return { provided: true, value: null, valid: true };
  if (typeof body.committedDue !== 'string' || Number.isNaN(Date.parse(body.committedDue))) return { provided: true, value: null, valid: false };
  return { provided: true, value: new Date(body.committedDue).toISOString(), valid: true };
}

async function loadCatalog(client: { query: <T>(text: string, values?: unknown[]) => Promise<{ rows: T[] }> }, codes: string[]): Promise<CatalogRow[]> {
  const result = await client.query<CatalogRow>(
    `select id::text, code, canonical_name, domain, item_kind, data_class::text,
            workflow_template_version
       from service_catalog_item
      where active = true and code = any($1::text[])`,
    [codes],
  );
  if (result.rows.length !== codes.length) throw new Error('SERVICE_NOT_FOUND');
  if (result.rows.some((item) => item.domain !== 'editorial' || item.item_kind !== 'client_service')) throw new Error('SERVICE_NOT_ALLOWED');
  return result.rows;
}

async function getWorkOwner(client: { query: <T>(text: string, values?: unknown[]) => Promise<{ rows: T[] }> }, workId: string, workspaceId: string, userId: string) {
  const result = await client.query<{ project_id: string; primary_editor_id: string; version: number; status: string; archived_from_status: string | null }>(
    `select p.id::text as project_id, p.primary_editor_id::text, p.version,
            p.status::text, p.archived_from_status::text
       from work w join project p on p.work_id = w.id and p.workspace_id = w.workspace_id
      where w.id = $1::uuid and w.workspace_id = $2::uuid
      for update`,
    [workId, workspaceId],
  );
  const row = result.rows[0];
  if (!row) throw new Error('WORK_NOT_FOUND');
  if (row.primary_editor_id !== userId) throw new Error('WORK_OWNER_REQUIRED');
  return row;
}

async function requireVisibleWorkOwner(workId: string): Promise<void> {
  const result = await query<{ canManage: boolean }>(
    `select "canManage" from eb_security.workspace_work_summary where id = $1`,
    [workId],
  );
  const row = result.rows[0];
  if (!row) throw new Error('WORK_NOT_FOUND');
  if (!row.canManage) throw new Error('WORK_OWNER_REQUIRED');
}

type SafeWorkRow = {
  id: string;
  title: string;
  authorDisplayName: string | null;
  status: string;
  version: number;
  committedDue: string | null;
  primaryEditorName: string;
  services: unknown[];
};

async function readSafeWork(workId: string): Promise<SafeWorkRow | undefined> {
  const result = await query<SafeWorkRow>(
    `select id, title, "authorDisplayName", status, version, "committedDue",
            "primaryEditorName", services
       from eb_security.workspace_work_summary
      where id = $1`,
    [workId],
  );
  return result.rows[0];
}

function safeWorkResponse(safe: SafeWorkRow): Response {
  return Response.json({
    work: {
      id: safe.id,
      title: safe.title,
      authorDisplayName: safe.authorDisplayName,
      status: safe.status,
      version: safe.version,
      committedDue: safe.committedDue,
      primaryEditorName: safe.primaryEditorName,
      canManage: false,
    },
    services: safe.services,
  });
}

async function writeServiceSelection(
  client: { query: <T>(text: string, values?: unknown[]) => Promise<{ rows: T[]; rowCount?: number | null }> },
  projectId: string,
  ownerId: string,
  codes: string[],
): Promise<void> {
  const catalog = await loadCatalog(client, codes);
  const current = await client.query<{ id: string; catalog_item_id: string; status: string; owner_id: string }>(
    `select id::text, catalog_item_id::text, status::text, owner_id::text
       from project_service where project_id = $1::uuid`,
    [projectId],
  );
  const desired = new Set(catalog.map((item) => item.id));
  for (const service of current.rows) {
    if (service.status === 'cancelled' || desired.has(service.catalog_item_id)) continue;
    if (service.owner_id !== ownerId) throw new Error('WORK_SERVICE_OWNER_REQUIRED');
    const privateAssignment = await client.query<{ blocked: boolean }>(
      `select exists (
         select 1 from project_operation po
          where po.project_service_id = $1::uuid
            and po.assignee_id is not null and po.assignee_id <> $2::uuid
       ) or exists (
         select 1 from editor_task et
          join project_operation po on po.id = et.project_operation_id
         where po.project_service_id = $1::uuid
           and et.assignee_id is not null and et.assignee_id <> $2::uuid
       ) as blocked`,
      [service.id, ownerId],
    );
    if (privateAssignment.rows[0]?.blocked) throw new Error('WORK_SERVICE_OWNER_REQUIRED');
    await client.query(`update project_service set status = 'cancelled', version = version + 1, updated_at = now() where id = $1::uuid`, [service.id]);
    await client.query(`update project_operation set status = 'cancelled', version = version + 1, updated_at = now() where project_service_id = $1::uuid`, [service.id]);
    await client.query(`update editor_task set status = 'cancelled', version = version + 1, updated_at = now() where project_operation_id in (select id from project_operation where project_service_id = $1::uuid) and (assignee_id is null or assignee_id = $2::uuid)`, [service.id, ownerId]);
  }
  for (const item of catalog) {
    const existing = current.rows.find((service) => service.catalog_item_id === item.id);
    if (!existing) {
      await createServiceChain(client, projectId, ownerId, item);
    } else if (existing.status === 'cancelled') {
      if (existing.owner_id !== ownerId) throw new Error('WORK_SERVICE_OWNER_REQUIRED');
      await client.query(`update project_service set status = 'accepted', owner_id = $2::uuid, version = version + 1, updated_at = now() where id = $1::uuid`, [existing.id, ownerId]);
      const operation = await client.query<{ id: string }>(`insert into project_operation (project_service_id, operation_code, assignee_id, status) values ($1::uuid, $2, $3::uuid, 'planned') returning id::text`, [existing.id, item.code, ownerId]);
      await client.query(`insert into editor_task (project_operation_id, title, assignee_id, status) values ($1::uuid, $2, $3::uuid, 'planned')`, [operation.rows[0]!.id, item.canonical_name, ownerId]);
    }
  }
}

async function writeOperationUpdates(
  client: { query: <T>(text: string, values?: unknown[]) => Promise<{ rows: T[]; rowCount?: number | null }> },
  projectId: string,
  ownerId: string,
  updates: OperationUpdate[],
): Promise<void> {
  for (const update of updates) {
    const current = await client.query<{
      id: string;
      version: number;
    }>(
      `select po.id::text, po.version
         from project_operation po
         join project_service ps on ps.id = po.project_service_id
                                  and ps.status <> 'cancelled'
        where po.id = $1::uuid
          and ps.project_id = $2::uuid
          and (po.assignee_id = $3::uuid or po.assignee_id is null)
        for update of po, ps`,
      [update.id, projectId, ownerId],
    );
    const row = current.rows[0];
    if (!row) throw new Error('WORK_OPERATION_NOT_FOUND');
    if (row.version !== update.version) throw new Error('VERSION_CONFLICT');

    if (update.status !== undefined) {
      const operationUpdated = await client.query(
        `update project_operation
            set status = $1::operation_status,
                assignee_id = coalesce(assignee_id, $3::uuid),
                version = version + 1,
                updated_at = now()
          where id = $2::uuid and version = $4`,
        [update.status, update.id, ownerId, update.version],
      );
      if (operationUpdated.rowCount !== 1) throw new Error('VERSION_CONFLICT');
    }

    const hasTaskChanges = update.taskStatus !== undefined || update.progress !== undefined;
    if (!hasTaskChanges) continue;
    const taskCurrent = await client.query<{
      id: string;
      version: number;
    }>(
      `select et.id::text, et.version
         from editor_task et
         join project_operation po on po.id = et.project_operation_id
         join project_service ps on ps.id = po.project_service_id
        where et.id = $1::uuid
          and et.project_operation_id = $2::uuid
          and ps.project_id = $3::uuid
          and ps.status <> 'cancelled'
          and (et.assignee_id = $4::uuid or et.assignee_id is null)
        for update of et`,
      [update.taskId, update.id, projectId, ownerId],
    );
    const task = taskCurrent.rows[0];
    if (!task) throw new Error('WORK_OPERATION_TASK_NOT_FOUND');
    if (task.version !== update.taskVersion) throw new Error('VERSION_CONFLICT');
    const taskUpdated = await client.query(
      `update editor_task
          set status = case when $1::boolean then $2::task_status else status end,
              progress = case when $3::boolean then $4::smallint else progress end,
              assignee_id = coalesce(assignee_id, $7::uuid),
              version = version + 1,
              updated_at = now()
        where id = $5::uuid
          and project_operation_id = $6::uuid
          and version = $8
          and (assignee_id = $7::uuid or assignee_id is null)`,
      [update.taskStatus !== undefined, update.taskStatus ?? null, update.progress !== undefined, update.progress ?? null, update.taskId, update.id, ownerId, update.taskVersion],
    );
    if (taskUpdated.rowCount !== 1) throw new Error('VERSION_CONFLICT');
  }
}

async function createServiceChain(
  client: { query: <T>(text: string, values?: unknown[]) => Promise<{ rows: T[] }> },
  projectId: string,
  ownerId: string,
  item: CatalogRow,
): Promise<void> {
  const service = await client.query<{ id: string }>(
    `insert into project_service (project_id, catalog_item_id, catalog_snapshot, owner_id, status)
     values ($1::uuid, $2::uuid, $3::jsonb, $4::uuid, 'accepted') returning id::text`,
    [projectId, item.id, JSON.stringify({ code: item.code, name: item.canonical_name, dataClass: item.data_class, workflowTemplateVersion: item.workflow_template_version }), ownerId],
  );
  const operation = await client.query<{ id: string }>(
    `insert into project_operation (project_service_id, operation_code, assignee_id, status)
     values ($1::uuid, $2, $3::uuid, 'planned') returning id::text`,
    [service.rows[0]!.id, item.code, ownerId],
  );
  await client.query(`insert into editor_task (project_operation_id, title, assignee_id, status) values ($1::uuid, $2, $3::uuid, 'planned')`, [operation.rows[0]!.id, item.canonical_name, ownerId]);
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'work.read.summary');
    const { workId } = await context.params;
    if (!isUuid(workId)) return Response.json({ error: 'WORK_NOT_FOUND' }, { status: 404 });
    const workResult = await query<{ id: string; title: string; authorDisplayName: string; status: string; version: number; committedDue: string | null; primaryEditorId: string; primaryEditorName: string }>(
      `select w.id::text, w.title, w.author_display_name as "authorDisplayName", p.status, p.version,
              p.committed_due as "committedDue", p.primary_editor_id::text as "primaryEditorId",
              au.display_name as "primaryEditorName"
         from work w join project p on p.work_id = w.id and p.workspace_id = w.workspace_id
         left join app_user au on au.id = p.primary_editor_id
        where w.id = $1::uuid and w.workspace_id = $2::uuid`,
      [workId, workspaceId],
    );
    const work = workResult.rows[0];
    if (!work) {
      const safe = await readSafeWork(workId);
      if (!safe) return Response.json({ error: 'WORK_NOT_FOUND' }, { status: 404 });
      return safeWorkResponse(safe);
    }
    if (work.primaryEditorId !== auth.userId) {
      const safe = await readSafeWork(workId);
      if (!safe) return Response.json({ error: 'WORK_NOT_FOUND' }, { status: 404 });
      return safeWorkResponse(safe);
    }
    const services = await query(`
      select ps.id::text, sci.code, sci.canonical_name as name, ps.status
        from project_service ps join service_catalog_item sci on sci.id = ps.catalog_item_id
       where ps.project_id = (select id from project where work_id = $1::uuid and workspace_id = $2::uuid)
         and ps.status <> 'cancelled'
       order by sci.canonical_name`, [workId, workspaceId]);
    const canManage = work.primaryEditorId === auth.userId;
    const response: { work: Record<string, unknown>; services: unknown[]; operations?: unknown[] } = {
      work: { id: work.id, title: work.title, authorDisplayName: work.authorDisplayName, status: work.status, version: work.version, committedDue: work.committedDue, primaryEditorName: work.primaryEditorName, canManage },
      services: services.rows,
    };
    if (canManage) {
      const operations = await query(`
        select po.id::text, po.operation_code as code, po.status, po.version,
               et.id::text as "taskId", et.version as "taskVersion", et.status as "taskStatus", et.progress
          from project_operation po
          join project_service ps on ps.id = po.project_service_id and ps.status <> 'cancelled'
          left join editor_task et on et.project_operation_id = po.id and et.assignee_id = $2::uuid
         where ps.project_id = (select id from project where work_id = $1::uuid and workspace_id = $3::uuid)
           and (po.assignee_id = $2::uuid or po.assignee_id is null)
         order by po.created_at`, [workId, auth.userId, workspaceId]);
      response.operations = operations.rows;
    }
    return Response.json(response);
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'work.update.own');
    const { workId } = await context.params;
    if (!isUuid(workId)) return Response.json({ error: 'WORK_NOT_FOUND' }, { status: 404 });
    await requireVisibleWorkOwner(workId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['version', 'title', 'authorDisplayName', 'committedDue', 'serviceCodes', 'status', 'operations']);
    const version = Number(body.version);
    if (!Number.isInteger(version) || version < 1) return Response.json({ error: 'VERSION_REQUIRED' }, { status: 428 });
    const title = textIfProvided(body, 'title', 240);
    const authorDisplayName = textIfProvided(body, 'authorDisplayName', 160);
    const due = timestampIfProvided(body);
    const serviceCodes = Object.hasOwn(body, 'serviceCodes') ? serviceCodesFrom(body.serviceCodes) : undefined;
    const status = Object.hasOwn(body, 'status') ? body.status : undefined;
    const operations = operationUpdatesFrom(body.operations);
    if (serviceCodes === null) return Response.json({ error: 'WORK_UPDATE_INVALID' }, { status: 400 });
    if (operations === null) return Response.json({ error: 'WORK_UPDATE_INVALID' }, { status: 400 });
    if ((title === null && Object.hasOwn(body, 'title')) || (authorDisplayName === null && Object.hasOwn(body, 'authorDisplayName')) || !due.valid || (Object.hasOwn(body, 'serviceCodes') && !serviceCodes) || (status !== undefined && (typeof status !== 'string' || !projectStatuses.has(status)))) {
      return Response.json({ error: 'WORK_UPDATE_INVALID' }, { status: 400 });
    }
    if (status === 'archived') throw new ApiError('WORK_ARCHIVE_USE_ACTION', 409);
    if (title === undefined && authorDisplayName === undefined && !due.provided && serviceCodes === undefined && status === undefined && operations === undefined) {
      return Response.json({ error: 'WORK_UPDATE_EMPTY' }, { status: 400 });
    }

    const result = await withTransaction(async (client) => {
      const owner = await getWorkOwner(client, workId, workspaceId, auth.userId);
      if (owner.status === 'archived') throw new ApiError('WORK_ARCHIVED', 409);
      const updated = await client.query<{ id: string; version: number }>(
        `update project set
           status = case when $1::boolean then $2::project_status else status end,
           committed_due = case when $3::boolean then $4::timestamptz else committed_due end,
           version = version + 1, updated_at = now()
         where id = $5::uuid and version = $6
         returning id::text, version`,
        [status !== undefined, status ?? null, due.provided, due.value, owner.project_id, version],
      );
      if (updated.rowCount !== 1) throw new Error('VERSION_CONFLICT');
      await client.query(
        `update work set
           title = case when $1::boolean then $2 else title end,
           author_display_name = case when $3::boolean then $4 else author_display_name end,
           updated_at = now()
         where id = $5::uuid and workspace_id = $6::uuid`,
        [title !== undefined, title ?? null, authorDisplayName !== undefined, authorDisplayName ?? null, workId, workspaceId],
      );
      if (serviceCodes !== undefined) await writeServiceSelection(client, owner.project_id, auth.userId, serviceCodes);
      if (operations !== undefined) await writeOperationUpdates(client, owner.project_id, auth.userId, operations);
      const changedFields = [
        ...(title !== undefined ? ['title'] : []),
        ...(authorDisplayName !== undefined ? ['authorDisplayName'] : []),
        ...(status !== undefined ? ['status'] : []),
        ...(due.provided ? ['committedDue'] : []),
        ...(serviceCodes !== undefined ? ['serviceCodes'] : []),
        ...(operations !== undefined ? ['operations'] : []),
      ];
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'work.updated', 'work', $3::uuid,
                true, 'WORK_OWNER', $4::text[], $5, $6, $7)`,
        [workspaceId, auth.userId, workId, changedFields, request.headers.get('x-request-id') || crypto.randomUUID(), version, version + 1],
      );
      return { id: workId, version: updated.rows[0]!.version };
    });
    return Response.json({ work: result });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    await requirePermission(auth, workspaceId, 'work.update.own');
    const { workId } = await context.params;
    if (!isUuid(workId)) return Response.json({ error: 'WORK_NOT_FOUND' }, { status: 404 });
    const body = await parseJson(request);
    assertAllowedFields(body, ['version']);
    const version = Number(body.version);
    if (!Number.isInteger(version) || version < 1) return Response.json({ error: 'VERSION_REQUIRED' }, { status: 428 });
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ?? requestId(request);
    await requireVisibleWorkOwner(workId);
    const result = await withTransaction(async (client) => {
      const owner = await getWorkOwner(client, workId, workspaceId, auth.userId);
      const replay = await client.query<{ resourceId: string | null }>(
        `select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'work.archived', $4::uuid)::text as "resourceId"`,
        [workspaceId, auth.userId, correlation, workId],
      );
      if (replay.rows[0]?.resourceId) return { id: workId, status: 'archived', version: owner.version, replayed: true };
      const archived = await client.query<{ id: string; version: number }>(
        `update project set archived_from_status = status, status = 'archived', version = version + 1, updated_at = now()
          where id = $1::uuid and version = $2 and status <> 'archived' returning id::text, version`,
        [owner.project_id, version],
      );
      if (archived.rowCount !== 1) throw new Error('VERSION_CONFLICT');
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'work.archived', 'work', $3::uuid,
                true, 'WORK_OWNER', $4::text[], $5, $6, $7)`,
        [workspaceId, auth.userId, workId, ['status', 'archivedFromStatus'], correlation, version, version + 1],
      );
      return { id: workId, status: 'archived', version: archived.rows[0]!.version, replayed: false };
    });
    return Response.json({ work: result }, result.replayed ? { headers: { 'idempotent-replay': 'true' } } : undefined);
  });
}
