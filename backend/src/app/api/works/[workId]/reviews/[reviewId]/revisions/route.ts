import { ApiError, withAuthenticatedRequest } from '../../../../../../../api-utils.js';
import { query } from '../../../../../../../db.js';
import { hasRole } from '../../../../../../../auth.js';
import { requireUuid } from '../../_shared.js';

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
    const elevated = hasRole(auth, workspaceId, ['lead_editor', 'coordinator', 'admin']);
    if (!elevated && ![row.requestedBy, row.reviewerId, row.serviceOwnerId, row.primaryEditorId, row.assigneeId].includes(auth.userId)) throw new ApiError('REVIEW_NOT_FOUND', 404);
    const revisions = await query(
      `select rr.id::text as id, rr.round_number as "roundNumber", rr.status,
              rr.requested_by::text as "requestedBy", rr.scope_snapshot as "scopeSnapshot", rr.created_at as "createdAt"
         from revision_round rr
         join project_service ps on ps.id = rr.project_service_id
         join project_operation po on po.project_service_id = ps.id
         join review r on r.project_operation_id = po.id
         join project p on p.id = ps.project_id
         join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
        where r.id = $1::uuid and w.id = $2::uuid and w.workspace_id = $3::uuid
        order by rr.round_number desc`,
      [reviewId, workId, workspaceId],
    );
    return Response.json({ revisions: revisions.rows });
  });
}
