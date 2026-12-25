import { correlationId, requireRole, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../db.js';
import { appendAudit, requireUuid } from '../../../../team/_shared.js';
import { recordErrorResponse, recordHeaders } from '../../_shared.js';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ kind: string; recordId: string }> };
type Deleted = { trashId: string; title: string; mode: 'delete' | 'hide'; counts: Record<string, number> };

/** Silmeden önce: kayıtla birlikte nelerin gideceği. */
export async function GET(request: Request, { params }: Params) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const { kind, recordId } = await params;
      const result = await query<{ preview: unknown }>(
        'select eb_security.record_preview($1, $2::uuid) as preview', [kind, requireUuid(recordId, 'RECORD_ID_INVALID')]);
      return Response.json(result.rows[0]!.preview, { headers: recordHeaders });
    } catch (error) {
      return recordErrorResponse(error);
    }
  });
}

export async function DELETE(request: Request, { params }: Params) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const { kind, recordId } = await params;
      const id = requireUuid(recordId, 'RECORD_ID_INVALID');
      const deleted = await withTransaction(async (client) => {
        const result = await client.query<{ deleted: Deleted }>('select eb_security.record_delete($1, $2::uuid) as deleted', [kind, id]);
        const row = result.rows[0]!.deleted;
        await appendAudit(client, {
          workspaceId, actorId: context.userId, action: 'record.deleted', resourceType: kind, resourceId: id,
          reason: 'ADMIN_DELETE', changedFields: ['deleted'], correlationId: correlationId(request),
          afterData: { trashId: row.trashId, mode: row.mode, counts: row.counts },
        });
        return row;
      });
      return Response.json(deleted, { headers: recordHeaders });
    } catch (error) {
      return recordErrorResponse(error);
    }
  });
}
