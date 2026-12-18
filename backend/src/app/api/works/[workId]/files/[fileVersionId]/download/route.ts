import { withAuthenticatedRequest } from '../../../../../../../api-utils.js';
import { rejectWorkFileScope } from '../../../../_editorial.js';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ workId: string; fileVersionId: string }> };

/** Eser dosyası indirme rotası kapsam dışıdır; storage anahtarı açılmaz. */
export async function GET(request: Request, _context: Context) {
  return withAuthenticatedRequest(request, async () => rejectWorkFileScope());
}
