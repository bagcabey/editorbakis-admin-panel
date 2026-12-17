import { errorResponse, withAuthenticatedRequest } from '../../../../api-utils.js';
import { hashOpaqueToken } from '../../../../auth.js';
import { query } from '../../../../db.js';

export const dynamic = 'force-dynamic';

function sessionToken(request: Request): string | null {
  const raw = request.headers.get('cookie') ?? '';
  for (const part of raw.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === 'eb_session' && rest.join('=')) return rest.join('=');
  }
  return null;
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context) => {
    try {
      const token = sessionToken(request);
      const tokenHash = token ? hashOpaqueToken(token) : null;
      const result = await query<Record<string, unknown>>(
        `select id::text as id, created_at as "createdAt", expires_at as "expiresAt",
                last_seen_at as "lastSeenAt", revoked_at as "revokedAt",
                (token_hash = $2) as current
           from auth_session
          where user_id = $1::uuid and revoked_at is null and expires_at > now()
          order by last_seen_at desc`,
        [context.userId, tokenHash],
      );
      return Response.json({ sessions: result.rows }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
