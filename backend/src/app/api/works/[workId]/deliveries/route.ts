import { ApiError, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query } from '../../../../../db.js';
import { hasRole } from '../../../../../auth.js';
import { requireUuid } from '../reviews/_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string }> };
type DeliveryRow = {
  serviceOwnerId: string | null;
  primaryEditorId: string | null;
  actorRelated: boolean;
  recipientRef: string;
  [key: string]: unknown;
};

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const result = await query<DeliveryRow>(
      `select de.id::text as id, dd.code as "deliverableCode", dd.label as "deliverableLabel",
              de.file_version_id::text as "fileVersionId", de.revision_round_id::text as "revisionRoundId",
              de.recipient_ref as "recipientRef", de.channel, de.status,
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
    const elevated = hasRole(auth, workspaceId, ['lead_editor', 'coordinator', 'admin']);
    const deliveries = result.rows.map((row: DeliveryRow) => {
      const canSeeRecipient = elevated || row.actorRelated || row.serviceOwnerId === auth.userId || row.primaryEditorId === auth.userId;
      return { ...row, recipientRef: canSeeRecipient ? row.recipientRef : null };
    });
    return Response.json({ deliveries, mutation: { enabled: false, reason: 'DELIVERY_SCHEMA_VERSION_AND_IDEMPOTENCY_REQUIRED' } });
  });
}
