import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields } from '../../workshops/_shared.js';
import {
  approvalProjection,
  approvalSelect,
  requireApprovalVersion,
  requireBoundedText,
  requireUuid,
  type ApprovalRow,
} from '../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ approvalId: string }> };

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (_auth, workspaceId) => {
    const approvalId = requireUuid((await context.params).approvalId, 'APPROVAL_ID_INVALID');
    const result = await query<ApprovalRow>(
      `${approvalSelect}
       where da.id = $1::uuid and da.workspace_id = $2::uuid`,
      [approvalId, workspaceId],
    );
    if (!result.rows[0]) throw new ApiError('APPROVAL_NOT_FOUND', 404);
    return Response.json({ approval: approvalProjection(result.rows[0]) }, { headers: { 'cache-control': 'no-store' } });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const approvalId = requireUuid((await context.params).approvalId, 'APPROVAL_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['status', 'decisionNote', 'version']);
    const status = typeof body.status === 'string' ? body.status : '';
    if (status !== 'approved' && status !== 'rejected') throw new ApiError('APPROVAL_STATUS_INVALID', 400);
    const version = requireApprovalVersion(body.version);
    const decisionNote = status === 'rejected'
      ? requireBoundedText(body.decisionNote, 'APPROVAL_DECISION_NOTE_REQUIRED', 1, 2000)
      : body.decisionNote === undefined || body.decisionNote === null || body.decisionNote === ''
        ? null
        : requireBoundedText(body.decisionNote, 'APPROVAL_DECISION_NOTE_INVALID', 1, 2000);

    const approval = await withTransaction(async (client) => {
      const current = await client.query<ApprovalRow>(
        `${approvalSelect}
         where da.id = $1::uuid and da.workspace_id = $2::uuid
         for update of da`,
        [approvalId, workspaceId],
      );
      const row = current.rows[0];
      if (!row) throw new ApiError('APPROVAL_NOT_FOUND', 404);
      if (row.status !== 'pending') throw new ApiError('APPROVAL_ALREADY_DECIDED', 409);
      if (row.version !== version) throw new ApiError('VERSION_CONFLICT', 409);
      const updated = await client.query<ApprovalRow>(
        `update delivery_approval
            set status = $1,
                decision_note = $2,
                reviewed_by = $3::uuid,
                reviewed_at = now(),
                version = version + 1,
                updated_at = now()
          where id = $4::uuid and workspace_id = $5::uuid and status = 'pending' and version = $6
          returning id::text as id, workspace_id::text as "workspaceId",
                    delivery_event_id::text as "deliveryId", null::text as "workId",
                    null::text as "workTitle", null::text as "deliveryStatus",
                    requested_by::text as "requestedBy", null::text as "requestedByName",
                    status, request_note as "requestNote", decision_note as "decisionNote",
                    reviewed_by::text as "reviewedBy", null::text as "reviewedByName",
                    requested_at as "requestedAt", reviewed_at as "reviewedAt", version`,
        [status, decisionNote, auth.userId, approvalId, workspaceId, version],
      );
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'delivery.approval.decided', 'delivery_approval', $3::uuid, true, $4, $5::text[], $6, $7, $8)`,
        [workspaceId, auth.userId, approvalId, status === 'approved' ? 'APPROVAL_APPROVED' : 'APPROVAL_REJECTED', ['status', 'decisionNote'], correlationId(request), version, updated.rows[0]!.version],
      );
      return { ...row, ...updated.rows[0]!, workId: row.workId, workTitle: row.workTitle, deliveryStatus: row.deliveryStatus, requestedByName: row.requestedByName, reviewedByName: auth.user.displayName };
    });
    return Response.json({ approval: approvalProjection(approval) });
  });
}
