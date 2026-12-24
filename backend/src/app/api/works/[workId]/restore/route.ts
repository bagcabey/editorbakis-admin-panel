import { ApiError, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { hasRole } from '../../../../../auth.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields, requestId, requireUuid } from '../../../workshops/_shared.js';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ workId: string }> };

const restoreStatuses = new Set([
  'draft',
  'awaiting_acceptance',
  'planned',
  'active',
  'waiting_on_client',
  'completed',
  'blocked',
]);

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['version', 'status']);
    const expectedVersion = Number(body.version);
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) throw new ApiError('VERSION_REQUIRED', 428);
    const requestedStatus = body.status === undefined ? undefined : typeof body.status === 'string' ? body.status : null;
    if (requestedStatus === null || (requestedStatus !== undefined && !restoreStatuses.has(requestedStatus))) {
      throw new ApiError('WORK_RESTORE_STATUS_INVALID', 400);
    }
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ?? requestId(request);

    const result = await withTransaction(async (client) => {
      const current = await client.query<{
        id: string;
        status: string;
        version: number;
        archivedFromStatus: string | null;
        primaryEditorId: string | null;
      }>(
        `select p.work_id::text as id, p.status::text, p.version,
                p.archived_from_status::text as "archivedFromStatus",
                p.primary_editor_id::text as "primaryEditorId"
           from project p
          where p.work_id = $1::uuid and p.workspace_id = $2::uuid
          for update`,
        [workId, workspaceId],
      );
      const row = current.rows[0];
      if (!row) throw new ApiError('WORK_NOT_FOUND', 404);
      const admin = hasRole(auth, workspaceId, ['admin']);
      if (row.primaryEditorId !== auth.userId && !admin) throw new ApiError('WORK_OWNER_REQUIRED', 403);
      const reason = admin ? 'WORKSPACE_ADMIN' : 'WORK_OWNER';

      const replay = await client.query<{ resourceId: string | null }>(
        `select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'work.restored', $4::uuid)::text as "resourceId"`,
        [workspaceId, auth.userId, correlation, workId],
      );
      if (replay.rows[0]?.resourceId) return { ...row, replayed: true };

      const targetStatus = requestedStatus
        ?? (row.archivedFromStatus && restoreStatuses.has(row.archivedFromStatus) ? row.archivedFromStatus : 'planned');
      if (row.status !== 'archived') {
        if (row.version !== expectedVersion) throw new ApiError('VERSION_CONFLICT', 409);
        throw new ApiError('WORK_NOT_ARCHIVED', 409);
      }
      if (row.version !== expectedVersion) throw new ApiError('VERSION_CONFLICT', 409);

      const restored = await client.query<{ id: string; status: string; version: number }>(
        `update project
            set status = $1::project_status,
                archived_from_status = null,
                version = version + 1,
                updated_at = now()
          where work_id = $2::uuid
            and workspace_id = $3::uuid
            and status = 'archived'
            and version = $4
          returning work_id::text as id, status::text, version`,
        [targetStatus, workId, workspaceId, expectedVersion],
      );
      if (restored.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      const next = restored.rows[0]!;
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'work.restored', 'work', $3::uuid,
                true, $4, $5::text[], $6, $7, $8)`,
        [workspaceId, auth.userId, workId, reason, ['status', 'archivedFromStatus'], correlation, expectedVersion, next.version],
      );
      return { ...next, replayed: false };
    });

    return Response.json(
      { work: result },
      result.replayed ? { headers: { 'idempotent-replay': 'true' } } : undefined,
    );
  });
}
