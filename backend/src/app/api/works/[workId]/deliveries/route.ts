import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { hasRole } from '../../../../../auth.js';
import { assertAllowedFields } from '../../../workshops/_shared.js';
import { assertWorkNotArchived, requireBoundedText, requireIdempotencyKey, requireUuid } from '../../_editorial.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string }> };
type DeliveryRow = {
  id: string;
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
};

const channels = new Set(['internal', 'email', 'portal', 'other']);

function safeDelivery(row: DeliveryRow, canSeeRecipient: boolean): Record<string, unknown> {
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

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const result = await query<DeliveryRow>(
      `select de.id::text as id, dd.code as "deliverableCode", dd.label as "deliverableLabel",
              de.file_version_id::text as "fileVersionId", de.revision_round_id::text as "revisionRoundId",
              de.recipient_ref as "recipientRef", de.channel, de.status, de.version,
              de.sent_at as "sentAt", de.acknowledged_at as "acknowledgedAt", de.created_at as "createdAt",
              ps.owner_id::text as "serviceOwnerId", p.primary_editor_id::text as "primaryEditorId",
              exists (select 1 from project_operation po
                       where po.project_service_id = ps.id
                         and (po.assignee_id = $3::uuid or po.reviewer_id = $3::uuid)) as "actorRelated"
         from delivery_event de
         join deliverable_definition dd on dd.id = de.deliverable_definition_id
         join project_service ps on ps.id = de.project_service_id
         join project p on p.id = ps.project_id
         join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
        where w.id = $1::uuid and w.workspace_id = $2::uuid and ps.status <> 'cancelled'
        order by de.created_at desc, de.id desc`,
      [workId, workspaceId, auth.userId],
    );
    if (!result.rows.length) {
      const work = await query('select 1 from work where id = $1::uuid and workspace_id = $2::uuid', [workId, workspaceId]);
      if (!work.rows[0]) throw new ApiError('WORK_NOT_FOUND', 404);
    }
    const elevated = hasRole(auth, workspaceId, ['admin']);
    const deliveries = result.rows.map((row) => safeDelivery(row, elevated || row.actorRelated || row.serviceOwnerId === auth.userId || row.primaryEditorId === auth.userId));
    return Response.json({ deliveries, mutation: { enabled: true, requiresCleanPrivateFile: true, externalTransport: 'caller_or_provider' } });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['serviceId', 'deliverableDefinitionId', 'fileVersionId', 'revisionRoundId', 'recipientRef', 'channel', 'idempotencyKey']);
    const serviceId = requireUuid(body.serviceId, 'SERVICE_ID_INVALID');
    const deliverableDefinitionId = requireUuid(body.deliverableDefinitionId, 'DELIVERABLE_ID_INVALID');
    const fileVersionId = requireUuid(body.fileVersionId, 'FILE_ID_INVALID');
    const revisionRoundId = body.revisionRoundId === undefined || body.revisionRoundId === null || body.revisionRoundId === '' ? null : requireUuid(body.revisionRoundId, 'REVISION_ID_INVALID');
    const recipientRef = requireBoundedText(body.recipientRef, 'DELIVERY_RECIPIENT_INVALID', 1, 320);
    const channel = requireBoundedText(body.channel, 'DELIVERY_CHANNEL_INVALID', 1, 16).toLowerCase();
    if (!channels.has(channel)) throw new ApiError('DELIVERY_CHANNEL_INVALID', 400);
    const idempotencyKey = requireIdempotencyKey(body.idempotencyKey);

    const created = await withTransaction(async (client) => {
      const serviceResult = await client.query<{
        id: string;
        ownerId: string | null;
        primaryEditorId: string | null;
        actorRelated: boolean;
        projectStatus: string;
      }>(
        `select ps.id::text as id, ps.owner_id::text as "ownerId", p.primary_editor_id::text as "primaryEditorId",
                p.status::text as "projectStatus",
                exists (select 1 from project_operation po where po.project_service_id = ps.id
                        and (po.assignee_id = $4::uuid or po.reviewer_id = $4::uuid)) as "actorRelated"
           from project_service ps
           join project p on p.id = ps.project_id
           join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
          where ps.id = $1::uuid and w.id = $2::uuid and w.workspace_id = $3::uuid and ps.status <> 'cancelled'
          for update of ps`,
        [serviceId, workId, workspaceId, auth.userId],
      );
      const service = serviceResult.rows[0];
      if (!service) throw new ApiError('SERVICE_NOT_FOUND', 404);
      const elevated = hasRole(auth, workspaceId, ['admin']);
      if (!elevated && !service.actorRelated && service.ownerId !== auth.userId && service.primaryEditorId !== auth.userId) throw new ApiError('DELIVERY_OPERATOR_REQUIRED', 403);
      assertWorkNotArchived(service.projectStatus);

      const existing = await client.query<DeliveryRow & { idempotencyKey: string }>(
        `select de.id::text as id, dd.code as "deliverableCode", dd.label as "deliverableLabel",
                de.file_version_id::text as "fileVersionId", de.revision_round_id::text as "revisionRoundId",
                de.recipient_ref as "recipientRef", de.channel, de.status, de.version,
                de.sent_at as "sentAt", de.acknowledged_at as "acknowledgedAt", de.created_at as "createdAt",
                ps.owner_id::text as "serviceOwnerId", p.primary_editor_id::text as "primaryEditorId",
                true as "actorRelated", de.idempotency_key as "idempotencyKey"
           from delivery_event de
           join deliverable_definition dd on dd.id = de.deliverable_definition_id
           join project_service ps on ps.id = de.project_service_id
           join project p on p.id = ps.project_id
          where de.project_service_id = $1::uuid and de.idempotency_key = $2
          for update`,
        [serviceId, idempotencyKey],
      );
      if (existing.rows[0]) {
        const previous = existing.rows[0];
        if (previous.fileVersionId !== fileVersionId || previous.channel !== channel || previous.recipientRef !== recipientRef || previous.revisionRoundId !== revisionRoundId || previous.deliverableCode !== (await client.query<{ code: string }>('select code from deliverable_definition where id = $1::uuid', [deliverableDefinitionId])).rows[0]?.code) {
          throw new ApiError('IDEMPOTENCY_KEY_REUSED', 409);
        }
        return { delivery: safeDelivery(previous, true), idempotent: true };
      }

      const definition = await client.query<{ code: string; label: string }>(
        `select code, label from deliverable_definition where id = $1::uuid and project_service_id = $2::uuid`,
        [deliverableDefinitionId, serviceId],
      );
      if (!definition.rows[0]) throw new ApiError('DELIVERABLE_NOT_FOUND', 404);

      const file = await client.query<{ scanStatus: string; storageState: string; storageAvailable: boolean }>(
        `select scan_status as "scanStatus", storage_state as "storageState", storage_available as "storageAvailable"
           from file_version where id = $1::uuid and work_id = $2::uuid and workspace_id = $3::uuid`,
        [fileVersionId, workId, workspaceId],
      );
      const fileRow = file.rows[0];
      if (!fileRow) throw new ApiError('FILE_NOT_FOUND', 404);
      if (fileRow.scanStatus !== 'clean' || fileRow.storageState !== 'available' || !fileRow.storageAvailable) throw new ApiError('DELIVERY_FILE_NOT_READY', 409);

      if (revisionRoundId) {
        const revision = await client.query('select 1 from revision_round where id = $1::uuid and project_service_id = $2::uuid', [revisionRoundId, serviceId]);
        if (!revision.rows[0]) throw new ApiError('REVISION_NOT_FOUND', 404);
      }

      const quality = await client.query<{ operationCount: number; missing: number; blocking: number }>(
        `select count(*)::int as "operationCount",
                count(*) filter (where not exists (select 1 from quality_check qc where qc.project_operation_id = po.id))::int as missing,
                count(*) filter (where exists (select 1 from quality_check qc where qc.project_operation_id = po.id and qc.status in ('pending', 'failed')))::int as blocking
           from project_operation po
          where po.project_service_id = $1::uuid and po.status <> 'cancelled'`,
        [serviceId],
      );
      const qualityRow = quality.rows[0];
      if (!qualityRow || qualityRow.operationCount < 1 || qualityRow.missing > 0 || qualityRow.blocking > 0) throw new ApiError('DELIVERY_QUALITY_GATE_FAILED', 409);

      const reviews = await client.query<{ operationCount: number; missing: number; blocking: number }>(
        `select count(*)::int as "operationCount",
                count(*) filter (where not exists (select 1 from review r where r.project_operation_id = po.id and r.status in ('approved', 'waived')))::int as missing,
                count(*) filter (where exists (select 1 from review r where r.project_operation_id = po.id and r.status in ('requested', 'assigned', 'in_review', 'changes_requested')))::int as blocking
           from project_operation po
          where po.project_service_id = $1::uuid and po.status <> 'cancelled'`,
        [serviceId],
      );
      const reviewRow = reviews.rows[0];
      if (!reviewRow || reviewRow.operationCount < 1 || reviewRow.missing > 0 || reviewRow.blocking > 0) throw new ApiError('DELIVERY_REVIEW_GATE_FAILED', 409);

      const inserted = await client.query<DeliveryRow>(
        `insert into delivery_event
           (project_service_id, deliverable_definition_id, file_version_id, revision_round_id,
            recipient_ref, channel, status, idempotency_key, version)
         values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, 'prepared', $7, 1)
         returning id::text as id, null::text as "deliverableCode", null::text as "deliverableLabel",
                   file_version_id::text as "fileVersionId", revision_round_id::text as "revisionRoundId",
                   recipient_ref as "recipientRef", channel, status, version,
                   sent_at as "sentAt", acknowledged_at as "acknowledgedAt", created_at as "createdAt",
                   null::text as "serviceOwnerId", null::text as "primaryEditorId", true as "actorRelated"`,
        [serviceId, deliverableDefinitionId, fileVersionId, revisionRoundId, recipientRef, channel, idempotencyKey],
      );
      const row = { ...inserted.rows[0]!, deliverableCode: definition.rows[0]!.code, deliverableLabel: definition.rows[0]!.label, serviceOwnerId: service.ownerId, primaryEditorId: service.primaryEditorId };
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'delivery.created', 'delivery_event', $3::uuid,
                true, 'DELIVERY_PREPARED', $4::text[], $5, null, 1, $6::jsonb)`,
        [workspaceId, auth.userId, row.id, ['fileVersionId', 'revisionRoundId', 'recipientRef', 'channel', 'status'], correlationId(request), JSON.stringify({ serviceId, deliverableDefinitionId, fileVersionId, status: 'prepared' })],
      );
      return { delivery: safeDelivery(row, true), idempotent: false };
    });
    return Response.json(created, { status: created.idempotent ? 200 : 201 });
  });
}

