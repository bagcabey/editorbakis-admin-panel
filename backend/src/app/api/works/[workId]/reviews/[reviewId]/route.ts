import { hasRole } from '../../../../../../auth.js';
import { ApiError, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../db.js';
import { assertWorkNotArchived, requireIdempotencyKey } from '../../../_editorial.js';
import {
  assertAllowedFields,
  optionalDecisionNote,
  requestId,
  requireDecisionNote,
  requireUuid,
  requireVersion,
  transitionAllowed,
} from '../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string; reviewId: string }> };

type ReviewDetail = {
  id: string;
  workId: string;
  operationId: string;
  operationCode: string;
  operationStatus: string;
  operationVersion: number;
  requestedBy: string;
  reviewerId: string;
  serviceOwnerId: string | null;
  primaryEditorId: string | null;
  assigneeId: string | null;
  status: string;
  decisionNote: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  projectStatus: string;
};

async function loadReview(reviewId: string, workId: string, workspaceId: string): Promise<ReviewDetail | null> {
  const result = await query<ReviewDetail>(
    `select r.id::text as "id", w.id::text as "workId",
            po.id::text as "operationId", po.operation_code as "operationCode",
            po.status::text as "operationStatus", po.version as "operationVersion",
            r.requested_by::text as "requestedBy", r.reviewer_id::text as "reviewerId",
            ps.owner_id::text as "serviceOwnerId", p.primary_editor_id::text as "primaryEditorId",
            po.assignee_id::text as "assigneeId", r.status::text as "status",
            p.status::text as "projectStatus",
            r.decision_note as "decisionNote", r.version,
            r.created_at as "createdAt", r.updated_at as "updatedAt"
       from review r
       join project_operation po on po.id = r.project_operation_id
       join project_service ps on ps.id = po.project_service_id
       join project p on p.id = ps.project_id
       join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
      where r.id = $1::uuid and w.id = $2::uuid and w.workspace_id = $3::uuid`,
    [reviewId, workId, workspaceId],
  );
  return result.rows[0] ?? null;
}

function canAccess(review: ReviewDetail, userId: string, elevated: boolean): boolean {
  return elevated || review.requestedBy === userId || review.reviewerId === userId || review.serviceOwnerId === userId || review.primaryEditorId === userId || review.assigneeId === userId;
}

async function loadRevisionRows(reviewId: string, workspaceId: string) {
  const result = await query(
    `select rr.id::text as id, rr.round_number as "roundNumber", rr.status,
            rr.requested_by::text as "requestedBy", rr.scope_snapshot as "scopeSnapshot",
            rr.created_at as "createdAt"
       from revision_round rr
       join project_service ps on ps.id = rr.project_service_id
       join project p on p.id = ps.project_id
       join work w on w.id = p.work_id
       join review r on r.project_operation_id in (select po.id from project_operation po where po.project_service_id = ps.id)
      where r.id = $1::uuid and w.workspace_id = $2::uuid
      order by rr.round_number desc`,
    [reviewId, workspaceId],
  );
  return result.rows;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const workId = requireUuid(params.workId, 'WORK_ID_INVALID');
    const reviewId = requireUuid(params.reviewId, 'REVIEW_ID_INVALID');
    const review = await loadReview(reviewId, workId, workspaceId);
    if (!review) throw new ApiError('REVIEW_NOT_FOUND', 404);
    const elevated = hasRole(auth, workspaceId, ['admin']);
    if (!canAccess(review, auth.userId, elevated)) throw new ApiError('REVIEW_NOT_FOUND', 404);
    const revisions = await loadRevisionRows(reviewId, workspaceId);
    return Response.json({ review: { ...review, decisionNote: canAccess(review, auth.userId, elevated) ? review.decisionNote : null }, revisions });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const params = await context.params;
    const workId = requireUuid(params.workId, 'WORK_ID_INVALID');
    const reviewId = requireUuid(params.reviewId, 'REVIEW_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['status', 'decisionNote', 'version', 'operationVersion', 'idempotencyKey']);
    if (typeof body.status !== 'string' || !['assigned', 'in_review', 'changes_requested', 'approved', 'waived'].includes(body.status)) throw new ApiError('REVIEW_STATUS_INVALID', 400);
    const status = body.status;
    const reviewVersion = requireVersion(body.version);
    const operationVersion = requireVersion(body.operationVersion);
    const note = optionalDecisionNote(body.decisionNote);
    const idempotencyKey = status === 'changes_requested'
      ? requireIdempotencyKey(body.idempotencyKey, 'REVIEW_IDEMPOTENCY_KEY_REQUIRED')
      : null;
    const correlation = requestId(request);
    const elevated = hasRole(auth, workspaceId, ['admin']);

    const result = await withTransaction(async (client) => {
      const currentResult = await client.query<ReviewDetail & { serviceId: string; snapshot: unknown; outputFileVersionId: string | null; scanStatus: string | null }>(
        `select r.id::text as "id", w.id::text as "workId", po.id::text as "operationId",
                po.operation_code as "operationCode", po.status::text as "operationStatus",
                po.version as "operationVersion", r.requested_by::text as "requestedBy",
                r.reviewer_id::text as "reviewerId", ps.owner_id::text as "serviceOwnerId",
                p.primary_editor_id::text as "primaryEditorId", po.assignee_id::text as "assigneeId",
                r.status::text as "status", r.decision_note as "decisionNote", r.version,
                r.created_at as "createdAt", r.updated_at as "updatedAt",
                ps.id::text as "serviceId", ps.catalog_snapshot as snapshot,
                po.output_file_version_id::text as "outputFileVersionId", fv.scan_status
                , p.status::text as "projectStatus"
           from review r
           join project_operation po on po.id = r.project_operation_id
           join project_service ps on ps.id = po.project_service_id
           join project p on p.id = ps.project_id
           join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
           left join file_version fv on fv.id = po.output_file_version_id
          where r.id = $1::uuid and w.id = $2::uuid and w.workspace_id = $3::uuid
          for update of r, po, ps`,
        [reviewId, workId, workspaceId],
      );
      const current = currentResult.rows[0];
      if (!current) throw new ApiError('REVIEW_NOT_FOUND', 404);
      if (!canAccess(current, auth.userId, elevated)) throw new ApiError('REVIEW_NOT_FOUND', 404);
      assertWorkNotArchived(current.projectStatus);
      if (status === 'changes_requested' && idempotencyKey) {
        const replay = await client.query<{ id: string; sourceReviewId: string | null }>(
          `select id::text as id, scope_snapshot->>'sourceReviewId' as "sourceReviewId"
             from revision_round
            where project_service_id = $1::uuid and idempotency_key = $2
            for update`,
          [current.serviceId, idempotencyKey],
        );
        if (replay.rows[0] && replay.rows[0].sourceReviewId !== reviewId) throw new ApiError('IDEMPOTENCY_KEY_REUSED', 409);
        if (replay.rows[0]?.sourceReviewId === reviewId) {
          return {
            id: reviewId,
            status: current.status,
            version: current.version,
            operationVersion: current.operationVersion,
            revisionId: replay.rows[0].id,
          };
        }
      }
      if (String(current.version) !== reviewVersion || String(current.operationVersion) !== operationVersion) throw new ApiError('VERSION_CONFLICT', 409);
      if (!transitionAllowed(current.status, status)) throw new ApiError('REVIEW_TRANSITION_INVALID', 409);
      if (!['ready', 'in_progress', 'internal_review', 'client_review', 'revision'].includes(current.operationStatus)) throw new ApiError('REVIEW_OPERATION_STATUS_INVALID', 409);

      const reviewerDecision = ['assigned', 'in_review', 'changes_requested', 'approved'].includes(status) && current.reviewerId === auth.userId;
      const waiveDecision = status === 'waived' && elevated;
      if (!reviewerDecision && !waiveDecision) throw new ApiError('REVIEWER_REQUIRED', 403);
      const decisionNote = status === 'changes_requested' || status === 'waived' ? requireDecisionNote(note) : note;

      if (status === 'approved' || status === 'waived') {
        if (!current.outputFileVersionId || current.scanStatus !== 'clean') throw new ApiError('REVIEW_OUTPUT_NOT_CLEAN', 409);
        const quality = await client.query<{ total: number; blocking: number }>(
          `select count(*)::int as total, count(*) filter (where status in ('pending', 'failed'))::int as blocking from quality_check where project_operation_id = $1::uuid`,
          [current.operationId],
        );
        const qualityRow = quality.rows[0];
        if (!qualityRow || qualityRow.total < 1 || qualityRow.blocking > 0) throw new ApiError('REVIEW_QUALITY_GATE_FAILED', 409);
      }

      let nextOperationVersion = current.operationVersion;
      if (status === 'in_review' && current.operationStatus !== 'internal_review') {
        const operationUpdate = await client.query<{ version: number }>(
          `update project_operation set status = 'internal_review', version = version + 1, updated_at = now()
            where id = $1::uuid and version = $2 returning version`,
          [current.operationId, operationVersion],
        );
        if (operationUpdate.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
        nextOperationVersion = operationUpdate.rows[0]!.version;
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'operation.review_started', 'project_operation', $3::uuid, true, 'REVIEW_STATUS_CHANGED', $4::text[], $5, $6, $7)`,
          [workspaceId, auth.userId, current.operationId, ['status'], correlation, operationVersion, nextOperationVersion],
        );
      }

      let revisionId: string | null = null;
      if (status === 'changes_requested') {
        const snapshot = current.snapshot && typeof current.snapshot === 'object' ? current.snapshot as Record<string, unknown> : {};
        const policy = snapshot.revisionPolicy && typeof snapshot.revisionPolicy === 'object' ? snapshot.revisionPolicy as Record<string, unknown> : null;
        const maxRounds = policy && Number.isInteger(Number(policy.maxRounds)) ? Number(policy.maxRounds) : null;
        if (!maxRounds || maxRounds < 1) throw new ApiError('REVISION_POLICY_REQUIRED', 409);
        const existing = await client.query<{ maxRound: number | null; openRound: boolean }>(
          `select max(round_number)::int as "maxRound",
                  bool_or(status in ('open', 'requested', 'in_progress')) as "openRound"
             from revision_round where project_service_id = $1::uuid`,
          [current.serviceId],
        );
        const maxRound = existing.rows[0]?.maxRound ?? 0;
        if (existing.rows[0]?.openRound) throw new ApiError('REVISION_ALREADY_OPEN', 409);
        if (maxRound >= maxRounds) throw new ApiError('REVISION_LIMIT_REACHED', 409);
        const nextRound = maxRound + 1;
        const revision = await client.query<{ id: string }>(
          `insert into revision_round (project_service_id, round_number, status, requested_by, scope_snapshot, idempotency_key)
           values ($1::uuid, $2, 'requested', $3::uuid, $4::jsonb, $5) returning id::text`,
          [current.serviceId, nextRound, auth.userId, JSON.stringify({ sourceReviewId: reviewId, operationId: current.operationId, operationVersion, decisionNote }), idempotencyKey],
        );
        revisionId = revision.rows[0]!.id;
        const opUpdate = await client.query<{ version: number }>(
          `update project_operation set status = 'revision', version = version + 1, updated_at = now()
            where id = $1::uuid and version = $2 returning version`,
          [current.operationId, operationVersion],
        );
        if (opUpdate.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
        nextOperationVersion = opUpdate.rows[0]!.version;
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'operation.revision_requested', 'project_operation', $3::uuid, true, 'REVIEW_CHANGES_REQUESTED', $4::text[], $5, $6, $7)`,
          [workspaceId, auth.userId, current.operationId, ['status'], correlation, operationVersion, nextOperationVersion],
        );
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'revision.created', 'revision_round', $3::uuid, true, 'REVIEW_CHANGES_REQUESTED', $4::text[], $5, $6, $7)`,
          [workspaceId, auth.userId, revisionId, ['status', 'roundNumber'], correlation, null, null],
        );
      }

      if (status === 'approved' || status === 'waived') {
        const opUpdate = await client.query<{ version: number }>(
          `update project_operation set status = 'approved', version = version + 1, updated_at = now()
            where id = $1::uuid and version = $2 returning version`,
          [current.operationId, operationVersion],
        );
        if (opUpdate.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
        nextOperationVersion = opUpdate.rows[0]!.version;
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'operation.review_approved', 'project_operation', $3::uuid, true, $4, $5::text[], $6, $7, $8)`,
          [workspaceId, auth.userId, current.operationId, status === 'waived' ? 'REVIEW_WAIVED' : 'REVIEW_APPROVED', ['status'], correlation, operationVersion, nextOperationVersion],
        );
      }

      const updated = await client.query<{ version: number; status: string }>(
        `update review set status = $1::review_status,
                          decision_note = case when $2::boolean then $3 else decision_note end,
                          version = version + 1, updated_at = now()
          where id = $4::uuid and version = $5
          returning version, status::text`,
        [status, note !== undefined, decisionNote ?? null, reviewId, reviewVersion],
      );
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'review.status_changed', 'review', $3::uuid, true, $4, $5::text[], $6, $7, $8)`,
        [workspaceId, auth.userId, reviewId, status === 'waived' ? 'REVIEW_WAIVED' : 'REVIEW_DECISION', ['status', ...(note !== undefined ? ['decisionNote'] : [])], correlation, reviewVersion, updated.rows[0]!.version],
      );
      return { id: reviewId, status: updated.rows[0]!.status, version: updated.rows[0]!.version, operationVersion: nextOperationVersion, revisionId };
    });
    return Response.json({ review: result });
  });
}
