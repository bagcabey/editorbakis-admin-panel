import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../db.js';
import { hasRole } from '../../../../../../auth.js';
import { assertAllowedFields } from '../../../../workshops/_shared.js';
import { assertWorkNotArchived, requireBoundedText, requireUuid, requireVersion } from '../../../_editorial.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string; deliveryId: string }> };
type DeliveryDetail = {
  id: string;
  serviceId: string;
  deliverableCode: string;
  deliverableLabel: string;
  fileVersionId: string | null;
  revisionRoundId: string | null;
  recipientRef: string | null;
  channel: string;
  status: string;
  version: number;
  sentAt: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
  serviceOwnerId: string | null;
  primaryEditorId: string | null;
  actorRelated: boolean;
  scanStatus: string | null;
  storageState: string | null;
  storageAvailable: boolean | null;
  projectStatus: string;
};

const transitions: Record<string, string[]> = {
  prepared: ['sent', 'superseded'],
  sent: ['acknowledged', 'accepted', 'changes_requested', 'superseded'],
  acknowledged: ['accepted', 'changes_requested', 'superseded'],
  changes_requested: ['superseded'],
  accepted: [],
  superseded: [],
};

function safeDelivery(row: DeliveryDetail, canSeeRecipient: boolean): Record<string, unknown> {
  return {
    id: row.id,
    deliverableCode: row.deliverableCode,
    deliverableLabel: row.deliverableLabel,
    fileVersionId: row.fileVersionId,
    revisionRoundId: row.revisionRoundId,
    recipientRef: canSeeRecipient ? row.recipientRef : null,
    channel: row.channel,
    status: row.status,
    version: row.version,
    sentAt: row.sentAt,
    acknowledgedAt: row.acknowledgedAt,
    createdAt: row.createdAt,
  };
}

async function loadDelivery(client: { query: <T extends Record<string, unknown>>(text: string, values?: unknown[]) => Promise<{ rows: T[]; rowCount?: number | null }> }, workId: string, deliveryId: string, workspaceId: string, userId: string, lock = false): Promise<DeliveryDetail> {
  const result = await client.query<DeliveryDetail>(
    `select de.id::text as id, ps.id::text as "serviceId", dd.code as "deliverableCode", dd.label as "deliverableLabel",
            de.file_version_id::text as "fileVersionId", de.revision_round_id::text as "revisionRoundId",
            de.recipient_ref as "recipientRef", de.channel, de.status, de.version,
            de.sent_at as "sentAt", de.acknowledged_at as "acknowledgedAt", de.created_at as "createdAt",
            ps.owner_id::text as "serviceOwnerId", p.primary_editor_id::text as "primaryEditorId",
            p.status::text as "projectStatus",
            exists (select 1 from project_operation po where po.project_service_id = ps.id
                    and (po.assignee_id = $4::uuid or po.reviewer_id = $4::uuid)) as "actorRelated",
            fv.scan_status as "scanStatus", fv.storage_state as "storageState", fv.storage_available as "storageAvailable"
       from delivery_event de
       join deliverable_definition dd on dd.id = de.deliverable_definition_id
       join project_service ps on ps.id = de.project_service_id
       join project p on p.id = ps.project_id
       join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
       left join file_version fv on fv.id = de.file_version_id
      where de.id = $1::uuid and w.id = $2::uuid and w.workspace_id = $3::uuid${lock ? ' for update of de' : ''}`,
    [deliveryId, workId, workspaceId, userId],
  );
  const row = result.rows[0];
  if (!row) throw new ApiError('DELIVERY_NOT_FOUND', 404);
  return row;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const workId = requireUuid(params.workId, 'WORK_ID_INVALID');
    const deliveryId = requireUuid(params.deliveryId, 'DELIVERY_ID_INVALID');
    const row = await loadDelivery({ query }, workId, deliveryId, workspaceId, auth.userId);
    const elevated = hasRole(auth, workspaceId, ['admin']);
    const canSeeRecipient = elevated || row.actorRelated || row.serviceOwnerId === auth.userId || row.primaryEditorId === auth.userId;
    return Response.json({ delivery: safeDelivery(row, canSeeRecipient), mutation: { enabled: canSeeRecipient } });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const params = await context.params;
    const workId = requireUuid(params.workId, 'WORK_ID_INVALID');
    const deliveryId = requireUuid(params.deliveryId, 'DELIVERY_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['version', 'status', 'revisionRoundId', 'note']);
    const version = requireVersion(body.version);
    const status = requireBoundedText(body.status, 'DELIVERY_STATUS_INVALID', 1, 32);
    const revisionRoundId = body.revisionRoundId === undefined || body.revisionRoundId === null || body.revisionRoundId === '' ? null : requireUuid(body.revisionRoundId, 'REVISION_ID_INVALID');
    const note = body.note === undefined || body.note === null || body.note === '' ? null : requireBoundedText(body.note, 'DELIVERY_NOTE_INVALID', 1, 2000);

    const updated = await withTransaction(async (client) => {
      const current = await loadDelivery(client, workId, deliveryId, workspaceId, auth.userId, true);
      const elevated = hasRole(auth, workspaceId, ['admin']);
      if (!elevated && !current.actorRelated && current.serviceOwnerId !== auth.userId && current.primaryEditorId !== auth.userId) throw new ApiError('DELIVERY_OPERATOR_REQUIRED', 403);
      assertWorkNotArchived(current.projectStatus);
      if (current.version !== version) throw new ApiError('VERSION_CONFLICT', 409);
      if (!transitions[current.status]?.includes(status)) throw new ApiError('DELIVERY_TRANSITION_INVALID', 409);
      if (status === 'changes_requested' && !revisionRoundId) throw new ApiError('REVISION_ID_REQUIRED', 400);
      if (revisionRoundId) {
        const revision = await client.query('select 1 from revision_round where id = $1::uuid and project_service_id = $2::uuid', [revisionRoundId, current.serviceId]);
        if (!revision.rows[0]) throw new ApiError('REVISION_NOT_FOUND', 404);
      }
      if (['sent', 'acknowledged', 'accepted'].includes(status)) {
        const approval = await client.query<{ status: string }>(
          `select status
             from delivery_approval
            where delivery_event_id = $1::uuid and workspace_id = $2::uuid
            for update`,
          [deliveryId, workspaceId],
        );
        if (approval.rows[0]?.status !== 'approved') throw new ApiError('DELIVERY_APPROVAL_REQUIRED', 409);
      }
      if (['sent', 'acknowledged', 'accepted'].includes(status) && (current.scanStatus !== 'clean' || current.storageState !== 'available' || current.storageAvailable !== true)) throw new ApiError('DELIVERY_FILE_NOT_READY', 409);

      const result = await client.query<DeliveryDetail>(
        `update delivery_event
            set status = $1,
                revision_round_id = coalesce($2::uuid, revision_round_id),
                sent_at = case when $1 = 'sent' and sent_at is null then now() else sent_at end,
                acknowledged_at = case when $1 in ('acknowledged', 'accepted') and acknowledged_at is null then now() else acknowledged_at end,
                version = version + 1,
                updated_at = now()
          where id = $3::uuid and version = $4
          returning id::text as id, $5::text as "serviceId", null::text as "deliverableCode", null::text as "deliverableLabel",
                    file_version_id::text as "fileVersionId", revision_round_id::text as "revisionRoundId",
                    recipient_ref as "recipientRef", channel, status, version,
                    sent_at as "sentAt", acknowledged_at as "acknowledgedAt", created_at as "createdAt",
                    null::text as "serviceOwnerId", null::text as "primaryEditorId", true as "actorRelated",
                    null::text as "scanStatus", null::text as "storageState", null::boolean as "storageAvailable"`,
        [status, revisionRoundId, deliveryId, version, current.serviceId],
      );
      if (result.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'delivery.status_changed', 'delivery_event', $3::uuid,
                true, 'DELIVERY_STATUS_CHANGED', $4::text[], $5, $6, $7, $8::jsonb)`,
        [workspaceId, auth.userId, deliveryId, ['status', 'revisionRoundId', ...(note ? ['note'] : [])], correlationId(request), version, result.rows[0]!.version, JSON.stringify({ status, revisionRoundId, note })],
      );
      return { ...current, ...result.rows[0]!, deliverableCode: current.deliverableCode, deliverableLabel: current.deliverableLabel, serviceOwnerId: current.serviceOwnerId, primaryEditorId: current.primaryEditorId, actorRelated: current.actorRelated };
    });
    return Response.json({ delivery: safeDelivery(updated, true) });
  });
}

