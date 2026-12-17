import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ requestId: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{12}$/iu;

function requiredUuid(value: unknown, code: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(code, 400);
  return value;
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const requestId = requiredUuid((await context.params).requestId, 'LEAVE_ID_INVALID');
    const body = await parseJson(request);
    const version = Number(body.version);
    if (!Number.isInteger(version) || version < 1) throw new ApiError('VERSION_REQUIRED', 428);
    const actorIsAdmin = auth.memberships.some((membership) => membership.workspaceId === workspaceId && membership.role === 'admin');
    const unknown = Object.keys(body).filter((field) => !['version', 'status', 'reviewerNote'].includes(field));
    if (unknown.length) throw new ApiError('LEAVE_FIELDS_INVALID', 400, { fields: unknown });
    if (body.reviewerNote !== undefined && body.reviewerNote !== null && (typeof body.reviewerNote !== 'string' || body.reviewerNote.trim().length > 2_000)) throw new ApiError('LEAVE_REVIEWER_NOTE_INVALID', 400);

    if (!actorIsAdmin) {
      if (body.status !== 'cancelled' || body.reviewerNote !== undefined) throw new ApiError('LEAVE_OWNER_CANCEL_ONLY', 403);
    } else {
      requireRole(auth, workspaceId, ['admin']);
      if (body.status !== 'approved' && body.status !== 'rejected') throw new ApiError('LEAVE_REVIEW_STATUS_INVALID', 400);
    }

    const result = await withTransaction(async (client) => {
      const current = await client.query<{ ownerId: string; status: string; version: number }>(
        `select owner_id::text as "ownerId", status, version from public.editor_leave_request
          where id = $1::uuid and workspace_id = $2::uuid`,
        [requestId, workspaceId],
      );
      const row = current.rows[0];
      if (!row) throw new ApiError('LEAVE_NOT_FOUND', 404);
      if (!actorIsAdmin && row.ownerId !== auth.userId) throw new ApiError('LEAVE_OWNER_REQUIRED', 403);
      if (row.version !== version) throw new ApiError('VERSION_CONFLICT', 409);
      if (actorIsAdmin && row.status !== 'pending') throw new ApiError('LEAVE_REVIEW_NOT_PENDING', 409);
      if (!actorIsAdmin && row.status !== 'pending') throw new ApiError('LEAVE_CANCEL_NOT_PENDING', 409);

      const nextStatus = body.status as string;
      const updated = await client.query(
        `update public.editor_leave_request
            set status = $1,
                reviewed_by = case when $2::boolean then $3::uuid else null end,
                reviewed_at = case when $2::boolean then now() else null end,
                reviewer_note = case when $2::boolean then $4 else null end,
                version = version + 1,
                updated_at = now()
          where id = $5::uuid and workspace_id = $6::uuid and version = $7
          returning id::text as id, owner_id::text as "ownerId", starts_on as "startsOn", ends_on as "endsOn",
                    reason, status, reviewed_by::text as "reviewedBy", reviewed_at as "reviewedAt",
                    reviewer_note as "reviewerNote", version, created_at as "createdAt", updated_at as "updatedAt"`,
        [nextStatus, actorIsAdmin, auth.userId, typeof body.reviewerNote === 'string' ? body.reviewerNote.trim() || null : null, requestId, workspaceId, version],
      );
      if (!updated.rows[0]) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, $3, 'editor_leave_request', $4::uuid, true, $5, $6::text[], $7, $8, $9, null, $10::jsonb)`,
        [workspaceId, auth.userId, actorIsAdmin ? 'leave.reviewed' : 'leave.cancelled', requestId, actorIsAdmin ? 'WORKSPACE_ADMIN' : 'LEAVE_OWNER', ['status', ...(actorIsAdmin ? ['reviewerNote'] : [])], correlationId(request), version, version + 1, JSON.stringify({ status: nextStatus })],
      );
      return updated.rows[0];
    });
    return Response.json({ leaveRequest: result });
  });
}
