import { ApiError, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query } from '../../../../../db.js';
import { hasRole } from '../../../../../auth.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ documentId: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{12}$/iu;

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const documentId = (await context.params).documentId;
    if (!UUID.test(documentId)) throw new ApiError('DOCUMENT_ID_INVALID', 400);
    const result = await query<{
      id: string;
      ownerId: string;
      originalName: string;
      declaredMimeType: string;
      scanStatus: string;
      storageState: string;
      storageAvailable: boolean;
    }>(
      `select id::text as id, owner_id::text as "ownerId", original_name as "originalName",
              declared_mime_type as "declaredMimeType", scan_status as "scanStatus",
              storage_state as "storageState", storage_available as "storageAvailable"
         from public.private_document
        where id = $1::uuid and workspace_id = $2::uuid
          and (owner_id = $3::uuid or $4::boolean)`,
      [documentId, workspaceId, auth.userId, hasRole(auth, workspaceId, ['admin'])],
    );
    const document = result.rows[0];
    if (!document) throw new ApiError('DOCUMENT_NOT_FOUND', 404);
    if (document.scanStatus !== 'clean') throw new ApiError('DOCUMENT_SCAN_REQUIRED', 409);
    if (document.storageState !== 'available' || !document.storageAvailable) throw new ApiError('DOCUMENT_STORAGE_UNAVAILABLE', 503);
    // No object-store adapter is bound in this release. Never expose a storage
    // key or claim a private document is downloadable without that adapter.
    throw new ApiError('DOCUMENT_STORAGE_UNAVAILABLE', 503);
  });
}
