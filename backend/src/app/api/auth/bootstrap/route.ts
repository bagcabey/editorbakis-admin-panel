import { bootstrapUser, login, setSessionCookie } from '../../../../auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json() as { setupKey?: unknown; email?: unknown; password?: unknown; displayName?: unknown };
    await bootstrapUser({ setupKey: body.setupKey, email: body.email, password: body.password, displayName: body.displayName });
    const result = await login(body.email, body.password, request);
    return setSessionCookie(Response.json({ user: result.context.user }), result.token);
  } catch (error) {
    const code = error instanceof Error ? error.message : 'BOOTSTRAP_FAILED';
    const status = code === 'BOOTSTRAP_ALREADY_COMPLETE' ? 409 : code === 'BOOTSTRAP_NOT_ALLOWED' ? 403 : 400;
    return Response.json({ error: code }, { status });
  }
}

