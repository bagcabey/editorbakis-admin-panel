import { assertSameOrigin } from '../../../../security/csrf.js';
import { authErrorResponse, login, registerWithInvitation, setSessionCookie } from '../../../../auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    let body: Record<string, unknown>;
    try {
      body = await request.json() as Record<string, unknown>;
    } catch {
      return Response.json({ error: 'REGISTRATION_INPUT_INVALID' }, { status: 400 });
    }
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    await registerWithInvitation({
      inviteToken: body.inviteToken,
      email,
      password,
      displayName: body.displayName,
    });
    const result = await login(email, password, request);
    return setSessionCookie(Response.json({ user: result.context.user }), result.token);
  } catch (error) { return authErrorResponse(error, 'REGISTRATION_FAILED'); }
}

