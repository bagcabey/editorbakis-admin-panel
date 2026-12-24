import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../../db.js';
import { hasRole } from '../../../../../../../auth.js';
import { assertAllowedFields, optionalDecisionNote, requireDecisionNote, requireUuid, requireVersion } from '../../_shared.js';
import { assertWorkNotArchived } from '../../../../_editorial.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string; reviewId: string }> };

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const workId = requireUuid(params.workId, 'WORK_ID_INVALID');
    const reviewId = requireUuid(params.reviewId, 'REVIEW_ID_INVALID');
    const result = await query(
      `select r.requested_by::text as "requestedBy", r.reviewer_id::text as "reviewerId",
              ps.owner_id::text as "serviceOwnerId", p.primary_editor_id::text as "primaryEditorId",
              po.assignee_id::text as "assigneeId"
         from review r
         join project_operation po on po.id = r.project_operation_id
         join project_service ps on ps.id = po.project_service_id
         join project p on p.id = ps.project_id
         join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
        where r.id = $1::uuid and w.id = $2::uuid and w.workspace_id = $3::uuid`,
      [reviewId, workId, workspaceId],
    );
    const row = result.rows[0] as { requestedBy: string; reviewerId: string; serviceOwnerId: string | null; primaryEditorId: string | null; assigneeId: string | null } | undefined;
    if (!row) throw new ApiError('REVIEW_NOT_FOUND', 404);
    const elevated = hasRole(auth, workspaceId, ['admin']);
    if (!elevated && ![row.requestedBy, row.reviewerId, row.serviceOwnerId, row.primaryEditorId, row.assigneeId].includes(auth.userId)) throw new ApiError('REVIEW_NOT_FOUND', 404);
    const revisions = await query(
      `select rr.id::text as id, rr.round_number as "roundNumber", rr.status, rr.version,
              rr.requested_by::text as "requestedBy", rr.scope_snapshot as "scopeSnapshot",
              rr.resolution_note as "resolutionNote", rr.created_at as "createdAt", rr.updated_at as "updatedAt"
         from revision_round rr
         join project_service ps on ps.id = rr.project_service_id
         join project_operation po on po.project_service_id = ps.id
         join review r on r.project_operation_id = po.id and r.project_operation_id = (
           select project_operation_id from review where id = $1::uuid
         )
         join project p on p.id = ps.project_id
         join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
        where r.id = $1::uuid and w.id = $2::uuid and w.workspace_id = $3::uuid
        order by rr.round_number desc`,
      [reviewId, workId, workspaceId],
    );
    return Response.json({ revisions: revisions.rows });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const params = await context.params;
    const workId = requireUuid(params.workId, 'WORK_ID_INVALID');
    const reviewId = requireUuid(params.reviewId, 'REVIEW_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['revisionId', 'status', 'version', 'resolutionNote']);
    const revisionId = requireUuid(body.revisionId, 'REVISION_ID_INVALID');
    const status = typeof body.status === 'string' ? body.status : '';
    if (!['requested', 'in_progress', 'resolved', 'closed'].includes(status)) throw new ApiError('REVISION_STATUS_INVALID', 400);
    const version = requireVersion(body.version);
    const resolutionNote = status === 'resolved' || status === 'closed'
      ? requireDecisionNote(body.resolutionNote)
      : optionalDecisionNote(body.resolutionNote) ?? null;

    const updated = await withTransaction(async (client) => {
      const currentResult = await client.query<{
        id: string;
        version: number;
        status: string;
        serviceId: string;
        requestedBy: string;
        reviewerId: string;
        serviceOwnerId: string | null;
        primaryEditorId: string | null;
        assigneeId: string | null;
        projectStatus: string;
      }>(
        `select rr.id::text as id, rr.version, rr.status, ps.id::text as "serviceId",
                r.requested_by::text as "requestedBy", r.reviewer_id::text as "reviewerId",
                ps.owner_id::text as "serviceOwnerId", p.primary_editor_id::text as "primaryEditorId",
                po.assignee_id::text as "assigneeId", p.status::text as "projectStatus"
           from revision_round rr
           join project_service ps on ps.id = rr.project_service_id
           join project_operation po on po.project_service_id = ps.id
           join review r on r.project_operation_id = po.id and r.id = $2::uuid
           join project p on p.id = ps.project_id
           join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
          where rr.id = $1::uuid and w.id = $3::uuid and w.workspace_id = $4::uuid
          for update of rr`,
        [revisionId, reviewId, workId, workspaceId],
      );
      const current = currentResult.rows[0];
      if (!current) throw new ApiError('REVISION_NOT_FOUND', 404);
      const elevated = hasRole(auth, workspaceId, ['admin']);
      const related = [current.requestedBy, current.reviewerId, current.serviceOwnerId, current.primaryEditorId, current.assigneeId].includes(auth.userId);
      if (!elevated && !related) throw new ApiError('REVISION_OPERATOR_REQUIRED', 403);
      assertWorkNotArchived(current.projectStatus);
      if (String(current.version) !== version) throw new ApiError('VERSION_CONFLICT', 409);
      const allowed: Record<string, string[]> = {
        requested: ['in_progress', 'resolved'],
        in_progress: ['resolved'],
        resolved: ['closed', 'in_progress'],
        closed: [],
      };
      if (!allowed[current.status]?.includes(status)) throw new ApiError('REVISION_TRANSITION_INVALID', 409);
      const result = await client.query<{ id: string; status: string; version: number; resolutionNote: string | null; updatedAt: string }>(
        `update revision_round
            set status = $1,
                resolution_note = case when $2::text is null then resolution_note else $2 end,
                version = version + 1,
                updated_at = now()
          where id = $3::uuid and version = $4
          returning id::text as id, status, version, resolution_note as "resolutionNote", updated_at as "updatedAt"`,
        [status, resolutionNote, revisionId, version],
      );
      if (result.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'revision.status_changed', 'revision_round', $3::uuid,
                true, 'REVISION_STATUS_CHANGED', $4::text[], $5, $6, $7, $8::jsonb)`,
        [workspaceId, auth.userId, revisionId, ['status', ...(resolutionNote ? ['resolutionNote'] : [])], correlationId(request), version, result.rows[0]!.version, JSON.stringify({ reviewId, status })],
      );
      return result.rows[0];
    });
    return Response.json({ revision: updated });
  });
}
