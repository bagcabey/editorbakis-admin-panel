import { randomBytes, randomUUID } from 'node:crypto';
import { errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';
import { InvitationEmailError, sendInvitationEmail } from '../../../../email.js';
import { assertAllowedFields } from '../../workshops/_shared.js';
import { isValidEmail, normalizeEmail } from '../../../../auth.js';
import type { AuthContext } from '../../../../auth.js';
import type { WorkspaceRole } from '../../../../types.js';

export const dynamic = 'force-dynamic';

export function assertInvitationRoleAllowed(context: AuthContext, workspaceId: string, role: WorkspaceRole): void {
  if (role === 'admin') requireRole(context, workspaceId, ['admin']);
}

/**
 * A missing/partial 005 schema or a broken runtime role is an unavailable
 * invitation dependency, not an opaque application crash.  Keep the raw
 * PostgreSQL error out of the response while making the release failure
 * observable and retryable by the caller.
 */
export function isInvitationDeliveryPersistenceError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === '42P01' || code === '42703' || code === '42704' || code === '42501';
}

function invitationErrorResponse(error: unknown): Response {
  if (isInvitationDeliveryPersistenceError(error)) {
    const code = (error as { code?: unknown }).code;
    console.error('Invitation delivery dependency unavailable', { code });
    return Response.json({ error: 'INVITATION_DELIVERY_UNAVAILABLE' }, { status: 503 });
  }
  return errorResponse(error);
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
    requireRole(context, workspaceId, ['admin', 'coordinator']);
    const body = await parseJson(request);
    assertAllowedFields(body, ['email', 'role']);
    const email = normalizeEmail(body.email);
    const role = body.role === 'lead_editor' || body.role === 'coordinator' || body.role === 'admin' ? body.role : 'editor';
    assertInvitationRoleAllowed(context, workspaceId, role);
    if (!isValidEmail(email)) return Response.json({ error: 'INVITATION_EMAIL_INVALID' }, { status: 400 });
    const token = randomBytes(32).toString('base64url');
    const invitationId = randomUUID();
    const publicOrigin = (process.env.EDITORBAKIS_PUBLIC_URL?.trim() || new URL(request.url).origin).replace(/\/+$/u, '');
    const inviteUrl = `${publicOrigin}/?invite=${encodeURIComponent(token)}`;
    await withTransaction(async (client) => {
      await client.query(`update workspace_invitation set expires_at = now() where workspace_id = $1::uuid and lower(email) = $2 and accepted_at is null and expires_at > now()`, [workspaceId, email]);
      await client.query(
        `insert into workspace_invitation (id, workspace_id, email, role, token_hash, invited_by, expires_at)
         values ($1::uuid, $2::uuid, $3, $4::workspace_role, encode(digest($5, 'sha256'), 'hex'), $6::uuid, now() + interval '7 days')`,
        [invitationId, workspaceId, email, role, token, context.userId],
      );
    });

    let delivery: { id: string };
    try {
      delivery = await sendInvitationEmail({ email, inviteUrl, role, token });
    } catch (error) {
      const deliveryError = error instanceof InvitationEmailError ? error.code : 'INVITATION_EMAIL_SEND_FAILED';
      await withTransaction(async (client) => {
        await client.query(
          `update workspace_invitation
           set delivery_status = 'failed', delivery_attempts = delivery_attempts + 1,
               last_delivery_attempt_at = now(), last_delivery_error = $2, updated_at = now()
           where id = $1::uuid`,
          [invitationId, deliveryError],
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
    return Response.json({ email, role, emailSent: true, deliveryStatus: 'sent' }, { status: 201 });
    } catch (error) { return invitationErrorResponse(error); }
  });
}

