import { withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { rejectWorkFileScope } from '../../../_editorial.js';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ workId: string; fileVersionId: string }> };

/** Eser dosyası metadata ve yaşam döngüsü rotası kapsam dışıdır. */
export async function GET(request: Request, _context: Context) {
  return withAuthenticatedRequest(request, async () => rejectWorkFileScope());
}

export async function DELETE(request: Request, _context: Context) {
  return withAuthenticatedRequest(request, async () => rejectWorkFileScope());
}
