import { assertSameOrigin } from '../../../../security/csrf.js';
import { authErrorResponse, inspectInvitation } from '../../../../auth.js';

export const dynamic = 'force-dynamic';

// POST keeps the one-time token out of URLs and access logs.
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    let body: Record<string, unknown>;
    try {
      body = await request.json() as Record<string, unknown>;
    } catch {
      return Response.json({ error: 'INVALID_REQUEST_BODY' }, { status: 400 });
    }
    const invitation = await inspectInvitation(body?.inviteToken, request);
    return Response.json({ invitation }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) { return authErrorResponse(error, 'INVITATION_LOOKUP_FAILED'); }
}
