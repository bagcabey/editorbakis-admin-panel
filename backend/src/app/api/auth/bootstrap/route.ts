import { assertSameOrigin } from '../../../../security/csrf.js';
import { authErrorResponse, bootstrapUser, login, setSessionCookie } from '../../../../auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    let body: { setupKey?: unknown; email?: unknown; password?: unknown; displayName?: unknown };
    try {
      body = await request.json() as { setupKey?: unknown; email?: unknown; password?: unknown; displayName?: unknown };
    } catch {
      return Response.json({ error: 'INVALID_REQUEST_BODY' }, { status: 400 });
    }
    await bootstrapUser({ setupKey: body.setupKey, email: body.email, password: body.password, displayName: body.displayName });
    const result = await login(body.email, body.password, request);
    return setSessionCookie(Response.json({ user: result.context.user }), result.token);
  } catch (error) {
    return authErrorResponse(error, 'BOOTSTRAP_FAILED');
  }
}

