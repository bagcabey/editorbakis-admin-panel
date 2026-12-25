import { correlationId, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';
import { appendAudit, requireUuid } from '../../../team/_shared.js';
import { recordErrorResponse, recordHeaders } from '../../records/_shared.js';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ trashId: string }> };
type Closed = { kind: string; recordId: string; title: string };

function closeTrash(request: Request, params: Params['params'], operation: 'restore' | 'purge') {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const id = requireUuid((await params).trashId, 'RECORD_TRASH_ID_INVALID');
      const record = await withTransaction(async (client) => {
        const result = await client.query<{ record: Closed }>(`select eb_security.record_${operation}($1::uuid) as record`, [id]);
        const row = result.rows[0]!.record;
        await appendAudit(client, {
          workspaceId, actorId: context.userId, action: operation === 'restore' ? 'record.restored' : 'record.purged',
          resourceType: row.kind, resourceId: row.recordId, reason: operation === 'restore' ? 'ADMIN_RESTORE' : 'ADMIN_PURGE',
          changedFields: ['deleted'], correlationId: correlationId(request), afterData: { trashId: id },
        });
        return row;
      });
      return Response.json(record, { headers: recordHeaders });
    } catch (error) {
      return recordErrorResponse(error);
    }
  });
}

/** Silinen kaydı bağlı kayıtlarıyla geri getirir. */
export async function POST(request: Request, { params }: Params) {
  return closeTrash(request, params, 'restore');
}

/** Saklanan içeriği yok eder; bundan sonra geri alınamaz. */
export async function DELETE(request: Request, { params }: Params) {
  return closeTrash(request, params, 'purge');
}
