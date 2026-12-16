import { ApiError, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { query } from '../../../../../../db.js';
import { hasRole } from '../../../../../../auth.js';
import { requireUuid } from '../../reviews/_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string; deliveryId: string }> };

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const workId = requireUuid(params.workId, 'WORK_ID_INVALID');
    const deliveryId = requireUuid(params.deliveryId, 'DELIVERY_ID_INVALID');
    const result = await query(
      `select de.id::text as id, dd.code as "deliverableCode", dd.label as "deliverableLabel",
              de.file_version_id::text as "fileVersionId", de.revision_round_id::text as "revisionRoundId",
              de.recipient_ref as "recipientRef", de.channel, de.status,
              de.sent_at as "sentAt", de.acknowledged_at as "acknowledgedAt", de.created_at as "createdAt",
              ps.owner_id::text as "serviceOwnerId", p.primary_editor_id::text as "primaryEditorId",
              exists (select 1 from project_operation po
                       where po.project_service_id = ps.id
                         and (po.assignee_id = $4::uuid or po.reviewer_id = $4::uuid)) as "actorRelated"
         from delivery_event de
         join deliverable_definition dd on dd.id = de.deliverable_definition_id
         join project_service ps on ps.id = de.project_service_id
         join project p on p.id = ps.project_id
         join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
        where de.id = $1::uuid and w.id = $2::uuid and w.workspace_id = $3::uuid`,
      [deliveryId, workId, workspaceId, auth.userId],
    );
    const row = result.rows[0];
    if (!row) throw new ApiError('DELIVERY_NOT_FOUND', 404);
    const elevated = hasRole(auth, workspaceId, ['lead_editor', 'coordinator', 'admin']);
    const canSeeRecipient = elevated || row.actorRelated || row.serviceOwnerId === auth.userId || row.primaryEditorId === auth.userId;
    return Response.json({ delivery: { ...row, recipientRef: canSeeRecipient ? row.recipientRef : null }, mutation: { enabled: false, reason: 'DELIVERY_SCHEMA_VERSION_AND_IDEMPOTENCY_REQUIRED' } });
  });
}
