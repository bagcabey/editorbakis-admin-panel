import { login, setSessionCookie } from '../../../../auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json() as { email?: unknown; password?: unknown };
    const result = await login(body.email, body.password, request);
    return setSessionCookie(Response.json({ user: result.context.user }), result.token);
  } catch (error) {
    const code = error instanceof Error ? error.message : 'INVALID_CREDENTIALS';
    const status = code === 'ACCOUNT_TEMPORARILY_LOCKED' ? 423 : 401;
    return Response.json({ error: code }, { status });
  }
}

