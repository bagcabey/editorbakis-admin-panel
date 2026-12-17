import { errorResponse, withAuthenticatedRequest } from '../../../api-utils.js';
import { query } from '../../../db.js';

export const dynamic = 'force-dynamic';

const statuses = new Set(['pending', 'sent', 'read', 'failed']);

function limitOf(value: string | null): number {
  if (!value) return 50;
  const limit = Number(value);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('NOTIFICATION_LIMIT_INVALID');
  return limit;
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const url = new URL(request.url);
      const status = url.searchParams.get('status');
      if (status && !statuses.has(status)) return Response.json({ error: 'NOTIFICATION_STATUS_INVALID' }, { status: 400 });
      const result = await query<Record<string, unknown>>(
        `select id::text as id, kind, resource_type as "resourceType", resource_id::text as "resourceId",
                redacted_payload as "redactedPayload", status, attempts,
                created_at as "createdAt", sent_at as "sentAt", read_at as "readAt",
                failed_at as "failedAt", last_error as "lastError"
           from notification
          where workspace_id = $1::uuid and recipient_id = $2::uuid
            and ($3::text is null or status = $3)
          order by created_at desc
          limit $4`,
        [workspaceId, context.userId, status, limitOf(url.searchParams.get('limit'))],
      );
      return Response.json({ notifications: result.rows }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
