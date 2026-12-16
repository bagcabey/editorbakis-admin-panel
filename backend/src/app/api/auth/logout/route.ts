import { authErrorResponse, clearSessionCookie, logout } from '../../../../auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    await logout(request);
    return clearSessionCookie(Response.json({ ok: true }));
  } catch (error) {
    return clearSessionCookie(authErrorResponse(error, 'LOGOUT_FAILED'));
  }
}

