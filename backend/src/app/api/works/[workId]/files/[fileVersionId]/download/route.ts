import { ApiError, withAuthenticatedRequest } from '../../../../../../../api-utils.js';
import { query } from '../../../../../../../db.js';
import { hasRole } from '../../../../../../../auth.js';
import { assertRelated, loadFileAccess, requireUuid } from '../../../../_editorial.js';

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
    if (file.scanStatus !== 'clean') throw new ApiError('FILE_SCAN_REQUIRED', 409);
    if (file.storageState !== 'available' || !file.storageAvailable) throw new ApiError('FILE_STORAGE_UNAVAILABLE', 503);

    // There is intentionally no public object-store adapter in this release.
    // Even a clean record must not turn the private storage key into a URL.
    throw new ApiError('FILE_STORAGE_UNAVAILABLE', 503);
  });
}

