import { randomBytes } from 'node:crypto';
import { errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';
import { sendInvitationEmail } from '../../../../email.js';
import { assertAllowedFields } from '../../workshops/_shared.js';
import { isValidEmail, normalizeEmail } from '../../../../auth.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
    requireRole(context, workspaceId, ['admin', 'coordinator']);
    const body = await parseJson(request);
    assertAllowedFields(body, ['email', 'role']);
    const email = normalizeEmail(body.email);
    const role = body.role === 'lead_editor' || body.role === 'coordinator' || body.role === 'admin' ? body.role : 'editor';
    if (!isValidEmail(email)) return Response.json({ error: 'INVITATION_EMAIL_INVALID' }, { status: 400 });
    const token = randomBytes(32).toString('base64url');
    const publicOrigin = (process.env.EDITORBAKIS_PUBLIC_URL?.trim() || new URL(request.url).origin).replace(/\/+$/u, '');
    const inviteUrl = `${publicOrigin}/?invite=${encodeURIComponent(token)}`;
    const invitation = await withTransaction(async (client) => {
      await client.query(`update workspace_invitation set expires_at = now() where workspace_id = $1::uuid and lower(email) = $2 and accepted_at is null and expires_at > now()`, [workspaceId, email]);
      return client.query<{ id: string }>(
        `insert into workspace_invitation (workspace_id, email, role, token_hash, invited_by, expires_at)
         values ($1::uuid, $2, $3::workspace_role, encode(digest($4, 'sha256'), 'hex'), $5::uuid, now() + interval '7 days')
         returning id::text`,
        [workspaceId, email, role, token, context.userId],
      );
    });
    const invitationId = invitation.rows[0]?.id;
    if (!invitationId) throw new Error('INVITATION_CREATE_FAILED');

    let delivery: { id: string };
    try {
      delivery = await sendInvitationEmail({ email, inviteUrl, role, token });
    } catch (error) {
      await withTransaction(async (client) => {
        await client.query(
          `update workspace_invitation
           set delivery_status = 'failed', delivery_attempts = delivery_attempts + 1,
               last_delivery_attempt_at = now(), last_delivery_error = $2, updated_at = now()
           where id = $1::uuid`,
          [invitationId, error instanceof Error ? error.message : 'INVITATION_EMAIL_SEND_FAILED'],
        );
      }).catch((updateError) => console.error('Invitation delivery failure could not be recorded', updateError));
      throw error;
    }

    await withTransaction(async (client) => {
      await client.query(
        `update workspace_invitation
         set delivery_status = 'sent', delivery_attempts = delivery_attempts + 1,
             last_delivery_attempt_at = now(), provider_message_id = $2,
             sent_at = now(), last_delivery_error = null, updated_at = now()
         where id = $1::uuid`,
        [invitationId, delivery.id],
      );
    });
    return Response.json({ email, role, inviteUrl, emailSent: true, deliveryStatus: 'sent' }, { status: 201 });
    } catch (error) { return errorResponse(error); }
  });
}

