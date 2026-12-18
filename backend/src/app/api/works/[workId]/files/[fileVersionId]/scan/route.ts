import { withAuthenticatedRequest } from '../../../../../../../api-utils.js';
import { rejectWorkFileScope } from '../../../../_editorial.js';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ workId: string; fileVersionId: string }> };

/** Eser dosyası tarama/temizleme yaşam döngüsü kapsam dışıdır. */
export async function POST(request: Request, _context: Context) {
  return withAuthenticatedRequest(request, async () => rejectWorkFileScope());
}
