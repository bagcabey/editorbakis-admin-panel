import { randomBytes } from 'node:crypto';
import { errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query } from '../../../../db.js';
import { assertAllowedFields } from '../../workshops/_shared.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
    requireRole(context, workspaceId, ['admin', 'coordinator']);
    const body = await parseJson(request);
    assertAllowedFields(body, ['email', 'role']);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const role = body.role === 'lead_editor' || body.role === 'coordinator' || body.role === 'admin' ? body.role : 'editor';
    if (!email || !email.includes('@')) return Response.json({ error: 'INVITATION_EMAIL_INVALID' }, { status: 400 });
    const token = randomBytes(32).toString('base64url');
    await query(`insert into workspace_invitation (workspace_id, email, role, token_hash, invited_by, expires_at) values ($1::uuid, $2, $3::workspace_role, encode(digest($4, 'sha256'), 'hex'), $5::uuid, now() + interval '7 days')`, [workspaceId, email, role, token, context.userId]);
    return Response.json({ email, role, inviteToken: token, inviteUrl: `${new URL(request.url).origin}/?invite=${encodeURIComponent(token)}` }, { status: 201 });
    } catch (error) { return errorResponse(error); }
  });
}

