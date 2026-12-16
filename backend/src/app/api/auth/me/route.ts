import { activeUserCount, authenticateRequest } from '../../../../auth.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const context = await authenticateRequest(request);
  if (!context) return Response.json({ authenticated: false, bootstrapAvailable: (await activeUserCount()) === 0 }, { status: 401, headers: { 'cache-control': 'no-store' } });
  return Response.json({ authenticated: true, user: context.user }, { headers: { 'cache-control': 'no-store' } });
}

