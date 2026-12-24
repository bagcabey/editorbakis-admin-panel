import { errorResponse, withAuthenticatedRequest } from '../../../api-utils.js';
import { query } from '../../../db.js';
import type { Me } from '../../panel/types.js';

export const dynamic = 'force-dynamic';

/** Oturumdaki kişinin adı, rolü ve çalışma alanı; panel menüsü bununla kurulur. */
export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const result = await query<Me>(
        `select u.id::text as id, u.email::text as email, coalesce(p.display_name, u.display_name) as "displayName",
                m.role::text as role, m.workspace_id::text as "workspaceId"
           from app_user u
           join workspace_membership m on m.user_id = u.id and m.workspace_id = $1::uuid
           left join editor_profile p on p.user_id = u.id and p.workspace_id = m.workspace_id
          where u.id = $2::uuid`,
        [workspaceId, context.userId],
      );
      return Response.json({ me: result.rows[0] }, { headers: { 'cache-control': 'private, no-store', vary: 'Cookie' } });
    } catch (error) { return errorResponse(error); }
  });
}
