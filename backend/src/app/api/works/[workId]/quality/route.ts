import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { hasRole } from '../../../../../auth.js';
import { assertAllowedFields } from '../../../workshops/_shared.js';
import { assertWorkNotArchived, requireBoundedText, requireUuid, requireVersion } from '../../_editorial.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string }> };
const qualityStatuses = new Set(['pending', 'passed', 'failed', 'not_applicable']);

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const result = await query(
      `select qc.id::text as id, po.id::text as "operationId", po.operation_code as "operationCode",
              qc.code, qc.label, qc.status::text as status, qc.version,
              qc.checked_by::text as "checkedBy", qc.checked_at as "checkedAt", qc.decision_note as "decisionNote",
              po.assignee_id::text as "assigneeId", ps.owner_id::text as "serviceOwnerId",
              p.primary_editor_id::text as "primaryEditorId"
         from quality_check qc
         join project_operation po on po.id = qc.project_operation_id
         join project_service ps on ps.id = po.project_service_id
         join project p on p.id = ps.project_id
         join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
        where w.id = $1::uuid and w.workspace_id = $2::uuid and ps.status <> 'cancelled'
        order by po.created_at, qc.code`,
      [workId, workspaceId],
    );
    if (!result.rows.length) {
      const work = await query('select 1 from work where id = $1::uuid and workspace_id = $2::uuid', [workId, workspaceId]);
      if (!work.rows[0]) throw new ApiError('WORK_NOT_FOUND', 404);
    }
    const elevated = hasRole(auth, workspaceId, ['admin']);
    const checks = result.rows.map((row) => {
      const record = row as { primaryEditorId: string | null; serviceOwnerId: string | null; assigneeId: string | null; decisionNote: string | null };
      const canManage = elevated || record.primaryEditorId === auth.userId || record.serviceOwnerId === auth.userId || record.assigneeId === auth.userId;
      return { ...row, decisionNote: canManage ? record.decisionNote : null, canManage };
    });
    return Response.json({ quality: checks });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['operationId', 'checkId', 'status', 'version', 'decisionNote']);
    const operationId = requireUuid(body.operationId, 'OPERATION_ID_INVALID');
    const checkId = requireUuid(body.checkId, 'QUALITY_CHECK_ID_INVALID');
    const status = requireBoundedText(body.status, 'QUALITY_STATUS_INVALID', 1, 32);
    if (!qualityStatuses.has(status)) throw new ApiError('QUALITY_STATUS_INVALID', 400);
    const version = requireVersion(body.version);
    const decisionNote = body.decisionNote === undefined || body.decisionNote === null || body.decisionNote === ''
      ? null
      : requireBoundedText(body.decisionNote, 'QUALITY_NOTE_INVALID', 1, 2000);

    const updated = await withTransaction(async (client) => {
      const operationResult = await client.query<{
        id: string;
        operationVersion: number;
        assigneeId: string | null;
        serviceOwnerId: string | null;
        primaryEditorId: string | null;
        projectStatus: string;
      }>(
        `select po.id::text as id, po.version as "operationVersion", po.assignee_id::text as "assigneeId",
                ps.owner_id::text as "serviceOwnerId", p.primary_editor_id::text as "primaryEditorId",
                p.status::text as "projectStatus"
           from project_operation po
           join project_service ps on ps.id = po.project_service_id
           join project p on p.id = ps.project_id
           join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
          where po.id = $1::uuid and w.id = $2::uuid and w.workspace_id = $3::uuid
          for update of po`,
        [operationId, workId, workspaceId],
      );
      const operation = operationResult.rows[0];
      if (!operation) throw new ApiError('OPERATION_NOT_FOUND', 404);
    const elevated = hasRole(auth, workspaceId, ['admin']);
      if (!elevated && ![operation.primaryEditorId, operation.serviceOwnerId, operation.assigneeId].includes(auth.userId)) throw new ApiError('QUALITY_OPERATOR_REQUIRED', 403);
      assertWorkNotArchived(operation.projectStatus);

      const checkResult = await client.query<{ id: string; version: number }>(
        `select qc.id::text as id, qc.version
           from quality_check qc
          where qc.id = $1::uuid and qc.project_operation_id = $2::uuid
          for update`,
        [checkId, operationId],
      );
      const check = checkResult.rows[0];
      if (!check) throw new ApiError('QUALITY_CHECK_NOT_FOUND', 404);
      if (check.version !== version) throw new ApiError('VERSION_CONFLICT', 409);
      const result = await client.query<{ id: string; status: string; version: number; checkedBy: string; checkedAt: string | null; decisionNote: string | null }>(
        `update quality_check
            set status = $1::quality_status,
                checked_by = $2::uuid,
                checked_at = case when $1 in ('passed', 'failed', 'not_applicable') then now() else null end,
                decision_note = $3,
                version = version + 1,
                updated_at = now()
          where id = $4::uuid and project_operation_id = $5::uuid and version = $6
          returning id::text as id, status::text as status, version, checked_by::text as "checkedBy",
                    checked_at as "checkedAt", decision_note as "decisionNote"`,
        [status, auth.userId, decisionNote, checkId, operationId, version],
      );
      if (result.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'quality_check.updated', 'quality_check', $3::uuid,
                true, 'QUALITY_STATUS_CHANGED', $4::text[], $5, $6, $7, $8::jsonb)`,
        [workspaceId, auth.userId, checkId, ['status', 'checkedBy', 'checkedAt', 'decisionNote'], correlationId(request), version, result.rows[0]!.version, JSON.stringify({ operationId, status })],
      );
      return result.rows[0];
    });
    return Response.json({ qualityCheck: updated });
  });
}

