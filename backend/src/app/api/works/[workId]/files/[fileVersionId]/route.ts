import { ApiError, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { query } from '../../../../../../db.js';
import { hasRole } from '../../../../../../auth.js';
import { assertRelated, loadFileAccess, requireUuid, safeFileProjection } from '../../../_editorial.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string; fileVersionId: string }> };

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const workId = requireUuid(params.workId, 'WORK_ID_INVALID');
    const fileVersionId = requireUuid(params.fileVersionId, 'FILE_ID_INVALID');
    const file = await loadFileAccess({ query }, workId, fileVersionId, workspaceId, auth.userId);
    const elevated = hasRole(auth, workspaceId, ['admin']);
    assertRelated(file, auth.userId, elevated);
    return Response.json({
      file: safeFileProjection(file, elevated || file.actorRelated || file.uploadedBy === auth.userId),
      rawStorage: null,
      download: {
        href: `/api/works/${workId}/files/${fileVersionId}/download`,
        available: file.scanStatus === 'clean' && file.storageState === 'available' && file.storageAvailable,
      },
    });
  });
}

export async function DELETE(request: Request, context: Context) {
  // File versions are immutable evidence. Deletion is deliberately not a
  // public mutation; retention/legal-hold work belongs to the controlled job.
  return withAuthenticatedRequest(request, async () => {
    throw new ApiError('FILE_VERSION_IMMUTABLE', 405);
  });
}

