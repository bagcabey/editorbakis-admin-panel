import { ApiError } from '../../../api-utils.js';
import { requireUuid, requireBoundedText, requireIdempotencyKey } from '../works/_editorial.js';

export { requireUuid, requireBoundedText, requireIdempotencyKey };

export const approvalStatuses = new Set(['pending', 'approved', 'rejected']);

export type ApprovalRow = {
  id: string;
  workspaceId: string;
  deliveryId: string;
  workId: string;
  workTitle: string;
  deliveryStatus: string;
  requestedBy: string;
  requestedByName: string;
  status: string;
  requestNote: string | null;
  decisionNote: string | null;
  reviewedBy: string | null;
  reviewedByName: string | null;
  requestedAt: string;
  reviewedAt: string | null;
  version: number;
};

export const approvalSelect = `
  select da.id::text as id,
         da.workspace_id::text as "workspaceId",
         da.delivery_event_id::text as "deliveryId",
         w.id::text as "workId",
         w.title as "workTitle",
         de.status as "deliveryStatus",
         da.requested_by::text as "requestedBy",
         requester.display_name as "requestedByName",
         da.status,
         da.request_note as "requestNote",
         da.decision_note as "decisionNote",
         da.reviewed_by::text as "reviewedBy",
         reviewer.display_name as "reviewedByName",
         da.requested_at as "requestedAt",
         da.reviewed_at as "reviewedAt",
         da.version
    from delivery_approval da
    join delivery_event de on de.id = da.delivery_event_id
    join project_service ps on ps.id = de.project_service_id
    join project p on p.id = ps.project_id
    join work w on w.id = p.work_id and w.workspace_id = p.workspace_id
    join eb_security.member_directory requester on requester.id = da.requested_by
    left join eb_security.member_directory reviewer on reviewer.id = da.reviewed_by`;

export function approvalProjection(row: ApprovalRow): Record<string, unknown> {
  return {
    id: row.id,
    deliveryId: row.deliveryId,
    workId: row.workId,
    workTitle: row.workTitle,
    deliveryStatus: row.deliveryStatus,
    requestedBy: row.requestedBy,
    requestedByName: row.requestedByName,
    status: row.status,
    requestNote: row.requestNote,
    decisionNote: row.decisionNote,
    reviewedBy: row.reviewedBy,
    reviewedByName: row.reviewedByName,
    requestedAt: row.requestedAt,
    reviewedAt: row.reviewedAt,
    version: row.version,
  };
}

export function requireApprovalVersion(value: unknown): number {
  const version = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isInteger(version) || version < 1) throw new ApiError('VERSION_REQUIRED', 428);
  return version;
}
