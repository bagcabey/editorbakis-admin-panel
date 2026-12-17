import { assertSameOrigin } from '../../../../security/csrf.js';
import { authErrorResponse, login, setSessionCookie } from '../../../../auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    let body: { email?: unknown; password?: unknown };
    try {
      body = await request.json() as { email?: unknown; password?: unknown };
    } catch {
      return Response.json({ error: 'INVALID_REQUEST_BODY' }, { status: 400 });
    }
    const result = await login(body.email, body.password, request);
    return setSessionCookie(Response.json({ user: result.context.user }), result.token);
  } catch (error) {
    return authErrorResponse(error, 'INVALID_CREDENTIALS');
  }
}

