import { hasRole } from '../../../../../auth.js';
import { ApiError, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertWorkNotArchived } from '../../_editorial.js';
import {
  assertAllowedFields,
  requireUuid,
  requireVersion,
  requestId,
} from './_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string }> };

type ReviewRow = {
  id: string;
  operationId: string;
  operationCode: string;
  operationStatus: string;
  operationVersion: number;
  requestedBy: string;
  requesterName: string;
  reviewerId: string;
  reviewerName: string;
  serviceOwnerId: string | null;
  primaryEditorId: string | null;
  assigneeId: string | null;
  status: string;
  decisionNote: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
};

function canSeeDecision(row: ReviewRow, userId: string, elevated: boolean): boolean {
  return elevated || row.requestedBy === userId || row.reviewerId === userId || row.serviceOwnerId === userId || row.primaryEditorId === userId || row.assigneeId === userId;
}

function publicReview(row: ReviewRow, userId: string, elevated: boolean) {
  const detailed = canSeeDecision(row, userId, elevated);
  return {
    id: row.id,
    operationId: row.operationId,
    operationCode: row.operationCode,
    operationStatus: row.operationStatus,
    operationVersion: row.operationVersion,
    requestedBy: row.requestedBy,
    requesterName: row.requesterName,
    reviewerId: row.reviewerId,
    reviewerName: row.reviewerName,
    status: row.status,
    decisionNote: detailed ? row.decisionNote : null,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    canManage: detailed,
  };
}

async function loadReviews(workId: string, workspaceId: string): Promise<ReviewRow[]> {
  const result = await query<ReviewRow>(
    `select r.id::text as "id",
            r.project_operation_id::text as "operationId",
            po.operation_code as "operationCode",
            po.status::text as "operationStatus",
            po.version as "operationVersion",
            r.requested_by::text as "requestedBy",
            requester.display_name as "requesterName",
            r.reviewer_id::text as "reviewerId",
            reviewer.display_name as "reviewerName",
            ps.owner_id::text as "serviceOwnerId",
            p.primary_editor_id::text as "primaryEditorId",
            po.assignee_id::text as "assigneeId",
            r.status::text as "status",
            r.decision_note as "decisionNote",
            r.version,
            r.created_at as "createdAt",
            r.updated_at as "updatedAt"
       from review r
       join project_operation po on po.id = r.project_operation_id
       join project_service ps on ps.id = po.project_service_id
       join project p on p.id = ps.project_id
       join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
       join eb_security.member_directory requester on requester.id = r.requested_by
       join eb_security.member_directory reviewer on reviewer.id = r.reviewer_id
      where w.id = $1::uuid
        and w.workspace_id = $2::uuid
        and ps.status <> 'cancelled'
      order by r.created_at desc, r.id desc`,
    [workId, workspaceId],
  );
  return result.rows;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const work = await query('select 1 from work where id = $1::uuid and workspace_id = $2::uuid', [workId, workspaceId]);
    if (!work.rows[0]) throw new ApiError('WORK_NOT_FOUND', 404);
    const elevated = hasRole(auth, workspaceId, ['admin']);
    const reviews = await loadReviews(workId, workspaceId);
    return Response.json({ reviews: reviews.map((row) => publicReview(row, auth.userId, elevated)) });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['operationId', 'reviewerId', 'operationVersion']);
    const operationId = requireUuid(body.operationId, 'OPERATION_ID_INVALID');
    const reviewerId = requireUuid(body.reviewerId, 'REVIEWER_ID_INVALID');
    const operationVersion = requireVersion(body.operationVersion);
    const elevated = hasRole(auth, workspaceId, ['admin']);
    const correlation = requestId(request);

    const created = await withTransaction(async (client) => {
      const operationResult = await client.query<{
        operationId: string;
        operationCode: string;
        operationStatus: string;
        operationVersion: number;
        assigneeId: string | null;
        outputFileVersionId: string | null;
        serviceId: string;
        serviceOwnerId: string | null;
        primaryEditorId: string | null;
        projectStatus: string;
        snapshot: unknown;
        scanStatus: string | null;
      }>(
        `select po.id::text as "operationId", po.operation_code as "operationCode",
                po.status::text as "operationStatus", po.version as "operationVersion",
                po.assignee_id::text as "assigneeId",
                po.output_file_version_id::text as "outputFileVersionId",
                ps.id::text as "serviceId", ps.owner_id::text as "serviceOwnerId",
                p.primary_editor_id::text as "primaryEditorId",
                p.status::text as "projectStatus",
                ps.catalog_snapshot as snapshot,
                fv.scan_status
           from project_operation po
           join project_service ps on ps.id = po.project_service_id
           join project p on p.id = ps.project_id
           join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
           left join file_version fv on fv.id = po.output_file_version_id
          where po.id = $1::uuid
            and w.id = $2::uuid
            and w.workspace_id = $3::uuid
            and ps.status <> 'cancelled'
          for update of po, ps`,
        [operationId, workId, workspaceId],
      );
      const operation = operationResult.rows[0];
      if (!operation) throw new ApiError('OPERATION_NOT_FOUND', 404);
      if (String(operation.operationVersion) !== operationVersion) throw new ApiError('VERSION_CONFLICT', 409);
      const canRequest = elevated || operation.assigneeId === auth.userId || operation.serviceOwnerId === auth.userId || operation.primaryEditorId === auth.userId;
      if (!canRequest) throw new ApiError('REVIEW_REQUEST_OWNER_REQUIRED', 403);
      assertWorkNotArchived(operation.projectStatus);
      if (!['ready', 'in_progress', 'internal_review', 'client_review', 'revision'].includes(operation.operationStatus)) {
        throw new ApiError('REVIEW_OPERATION_STATUS_INVALID', 409);
      }
      if (!operation.outputFileVersionId || operation.scanStatus !== 'clean') throw new ApiError('REVIEW_OUTPUT_NOT_CLEAN', 409);

      const quality = await client.query<{ total: number; blocking: number }>(
        `select count(*)::int as total,
                count(*) filter (where status in ('pending', 'failed'))::int as blocking
           from quality_check
          where project_operation_id = $1::uuid`,
        [operationId],
      );
      const qualityRow = quality.rows[0];
      if (!qualityRow || qualityRow.total < 1 || qualityRow.blocking > 0) throw new ApiError('REVIEW_QUALITY_GATE_FAILED', 409);

      const reviewer = await client.query<{ id: string }>(
        `select au.id::text
           from app_user au
           join workspace_membership wm on wm.user_id = au.id and wm.workspace_id = $2::uuid
          where au.id = $1::uuid and au.status = 'active'`,
        [reviewerId, workspaceId],
      );
      if (!reviewer.rows[0]) throw new ApiError('REVIEWER_NOT_ACTIVE_IN_WORKSPACE', 409);
      if (reviewerId === auth.userId || reviewerId === operation.assigneeId || reviewerId === operation.serviceOwnerId) {
        throw new ApiError('REVIEWER_MUST_BE_INDEPENDENT', 409);
      }
      const openReview = await client.query(
        `select 1 from review where project_operation_id = $1::uuid and status in ('requested', 'assigned', 'in_review') limit 1`,
        [operationId],
      );
      if (openReview.rows[0]) throw new ApiError('REVIEW_ALREADY_OPEN', 409);

      let nextOperationVersion = operation.operationVersion;
      if (operation.operationStatus !== 'internal_review') {
        const operationUpdate = await client.query<{ version: number }>(
          `update project_operation
              set status = 'internal_review', version = version + 1, updated_at = now()
            where id = $1::uuid and version = $2
            returning version`,
          [operationId, operationVersion],
        );
        if (operationUpdate.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
        nextOperationVersion = operationUpdate.rows[0]!.version;
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'operation.review_requested', 'project_operation', $3::uuid, true, 'REVIEW_REQUEST', $4::text[], $5, $6, $7)`,
          [workspaceId, auth.userId, operationId, ['status'], correlation, operation.operationVersion, nextOperationVersion],
        );
      }

      const inserted = await client.query<{ id: string; version: number; status: string }>(
        `insert into review (project_operation_id, requested_by, reviewer_id, status)
         values ($1::uuid, $2::uuid, $3::uuid, 'requested')
         returning id::text, version, status::text`,
        [operationId, auth.userId, reviewerId],
      );
      const review = inserted.rows[0]!;
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'review.created', 'review', $3::uuid, true, 'REVIEW_REQUEST', $4::text[], $5, $6, $7, $8::jsonb)`,
        [workspaceId, auth.userId, review.id, ['status', 'reviewerId'], correlation, review.version, review.version, JSON.stringify({ operationId, operationVersion: nextOperationVersion })],
      );
      return { id: review.id, status: review.status, version: review.version, operationVersion: nextOperationVersion };
    });
    return Response.json({ review: created }, { status: 201 });
  });
}
