import { withAuthenticatedRequest } from '../../../../../api-utils.js';
import { rejectWorkFileScope } from '../../_editorial.js';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ workId: string }> };

/**
 * Eser dosyaları platform kapsamı dışındadır. Kişisel/kurumsal belgeler için
 * tek izinli dosya yüzeyi /api/documents alanıdır.
 */
export async function GET(request: Request, _context: Context) {
  return withAuthenticatedRequest(request, async () => rejectWorkFileScope());
}

export async function POST(request: Request, _context: Context) {
  return withAuthenticatedRequest(request, async () => rejectWorkFileScope());
}
