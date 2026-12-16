import { clearSessionCookie, logout } from '../../../../auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  await logout(request);
  return clearSessionCookie(Response.json({ ok: true }));
}

