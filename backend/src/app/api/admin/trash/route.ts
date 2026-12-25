import { requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query } from '../../../../db.js';
import { recordErrorResponse, recordHeaders } from '../records/_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const result = await query('select * from eb_security.record_trash_list order by "deletedAt" desc, id limit 500');
      return Response.json({ items: result.rows }, { headers: recordHeaders });
    } catch (error) {
      return recordErrorResponse(error);
    }
  });
}
