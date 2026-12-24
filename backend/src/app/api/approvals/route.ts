import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';
import { hasRole } from '../../../auth.js';
import { assertAllowedFields } from '../workshops/_shared.js';
import {
  approvalProjection,
  approvalSelect,
  approvalStatuses,
  requireBoundedText,
  requireIdempotencyKey,
  requireUuid,
  type ApprovalRow,
} from './_shared.js';

export const dynamic = 'force-dynamic';

function safeLimit(value: string | null): number {
  const limit = value === null || value === '' ? 50 : Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError('LIMIT_INVALID', 400);
  return limit;
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const url = new URL(request.url);
    const statusValue = url.searchParams.get('status');
    if (statusValue && !approvalStatuses.has(statusValue)) throw new ApiError('APPROVAL_STATUS_INVALID', 400);
    const result = await query<ApprovalRow>(
      `${approvalSelect}
       where da.workspace_id = $1::uuid
         and ($2::text is null or da.status = $2)
       order by da.requested_at desc, da.id desc
       limit $3`,
      [workspaceId, statusValue, safeLimit(url.searchParams.get('limit'))],
    );
    return Response.json(
      { approvals: result.rows.map(approvalProjection), decisionRole: 'admin' },
      { headers: { 'cache-control': 'no-store' } },
    );
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const body = await parseJson(request);
    assertAllowedFields(body, ['deliveryId', 'requestNote', 'idempotencyKey']);
    const deliveryId = requireUuid(body.deliveryId, 'DELIVERY_ID_INVALID');
    const requestNote = body.requestNote === undefined || body.requestNote === null || body.requestNote === ''
      ? null
      : requireBoundedText(body.requestNote, 'APPROVAL_NOTE_INVALID', 1, 2000);
    const idempotencyKey = requireIdempotencyKey(body.idempotencyKey ?? request.headers.get('idempotency-key'));
    const canRequestAsAdmin = hasRole(auth, workspaceId, ['admin']);

    const result = await withTransaction(async (client) => {
      const delivery = await client.query<{
        id: string;
        status: string;
        serviceOwnerId: string | null;
        primaryEditorId: string | null;
        actorRelated: boolean;
      }>(
        `select de.id::text as id,
                de.status,
                ps.owner_id::text as "serviceOwnerId",
                p.primary_editor_id::text as "primaryEditorId",
                exists (
                  select 1 from project_operation po
                   where po.project_service_id = ps.id
                     and (po.assignee_id = $3::uuid or po.reviewer_id = $3::uuid)
                ) as "actorRelated"
           from delivery_event de
           join project_service ps on ps.id = de.project_service_id
           join project p on p.id = ps.project_id
           join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
          where de.id = $1::uuid and w.workspace_id = $2::uuid
          for update of de`,
        [deliveryId, workspaceId, auth.userId],
      );
      const deliveryRow = delivery.rows[0];
      if (!deliveryRow) throw new ApiError('DELIVERY_NOT_FOUND', 404);
      if (!canRequestAsAdmin
        && !deliveryRow.actorRelated
        && deliveryRow.serviceOwnerId !== auth.userId
        && deliveryRow.primaryEditorId !== auth.userId) {
        throw new ApiError('APPROVAL_REQUESTOR_REQUIRED', 403);
      }
      if (['accepted', 'superseded'].includes(deliveryRow.status)) {
        throw new ApiError('APPROVAL_DELIVERY_STATE_INVALID', 409);
      }

      const existing = await client.query<ApprovalRow & { idempotencyKey: string | null }>(
        `${approvalSelect.replace('select ', 'select da.idempotency_key as "idempotencyKey", ')}
         where da.delivery_event_id = $1::uuid and da.workspace_id = $2::uuid
         for update of da`,
        [deliveryId, workspaceId],
      );
      const previous = existing.rows[0];
      if (previous?.idempotencyKey === idempotencyKey) {
        return { row: previous, idempotent: true };
      }
      if (previous?.status === 'pending') throw new ApiError('APPROVAL_ALREADY_PENDING', 409);
      if (previous?.status === 'approved') throw new ApiError('APPROVAL_ALREADY_DECIDED', 409);

      let approvalId: string;
      if (previous) {
        const updated = await client.query<ApprovalRow>(
          `update delivery_approval
              set requested_by = $1::uuid,
                  status = 'pending',
                  request_note = $2,
                  decision_note = null,
                  reviewed_by = null,
                  reviewed_at = null,
                  idempotency_key = $3,
                  requested_at = now(),
                  version = version + 1,
                  updated_at = now()
            where id = $4::uuid
            returning id::text as id, workspace_id::text as "workspaceId",
                      delivery_event_id::text as "deliveryId", $5::text as "workId",
                      $6::text as "workTitle", $7::text as "deliveryStatus",
                      requested_by::text as "requestedBy", null::text as "requestedByName",
                      status, request_note as "requestNote", decision_note as "decisionNote",
                      reviewed_by::text as "reviewedBy", null::text as "reviewedByName",
                      requested_at as "requestedAt", reviewed_at as "reviewedAt", version`,
          [auth.userId, requestNote, idempotencyKey, previous.id, '', '', deliveryRow.status],
        );
        approvalId = updated.rows[0]!.id;
      } else {
        const inserted = await client.query<ApprovalRow>(
          `insert into delivery_approval
             (workspace_id, delivery_event_id, requested_by, request_note, idempotency_key)
           values ($1::uuid, $2::uuid, $3::uuid, $4, $5)
           returning id::text as id, workspace_id::text as "workspaceId",
                     delivery_event_id::text as "deliveryId", null::text as "workId",
                     null::text as "workTitle", null::text as "deliveryStatus",
                     requested_by::text as "requestedBy", null::text as "requestedByName",
                     status, request_note as "requestNote", decision_note as "decisionNote",
                     reviewed_by::text as "reviewedBy", null::text as "reviewedByName",
                     requested_at as "requestedAt", reviewed_at as "reviewedAt", version`,
          [workspaceId, deliveryId, auth.userId, requestNote, idempotencyKey],
        );
        approvalId = inserted.rows[0]!.id;
      }
      const loaded = await client.query<ApprovalRow>(
        `${approvalSelect}
         where da.id = $1::uuid and da.workspace_id = $2::uuid`,
        [approvalId, workspaceId],
      );
      const row = loaded.rows[0];
      if (!row) throw new ApiError('APPROVAL_NOT_FOUND', 500);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'delivery.approval.requested', 'delivery_approval', $3::uuid, true, 'APPROVAL_REQUESTED', $4::text[], $5)`,
        [workspaceId, auth.userId, row.id, ['deliveryId', 'requestNote', 'status'], correlationId(request)],
      );
      return { row, idempotent: false };
    });
    return Response.json({ approval: approvalProjection(result.row) }, { status: result.idempotent ? 200 : 201 });
  });
}
