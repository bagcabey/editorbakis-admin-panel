import { randomBytes, randomUUID } from 'node:crypto';
import { correlationId, errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { InvitationEmailError, isInvitationRole, sendInvitationEmail } from '../../../../email.js';
import { assertAllowedFields } from '../../workshops/_shared.js';
import { isValidEmail, normalizeEmail } from '../../../../auth.js';
import type { AuthContext } from '../../../../auth.js';
import { appendAudit, safeInvitation, safeLimit } from '../_shared.js';
import { parseCustomRoleReference, resolveActiveCustomRole } from '../../../../security/custom-role-assignment.js';

export const dynamic = 'force-dynamic';

export function assertInvitationRoleAllowed(context: AuthContext, workspaceId: string, role: 'editor' | 'lead_editor'): void {
  requireRole(context, workspaceId, ['admin']);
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
  if (error && typeof error === 'object' && (error as { code?: unknown }).code === '23505') {
    const constraint = String((error as { constraint?: unknown }).constraint ?? '');
    if (constraint === 'workspace_invitation_one_pending_lead_editor') {
      return Response.json({ error: 'LEAD_EDITOR_SLOT_UNAVAILABLE' }, { status: 409 });
    }
  }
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
    requireRole(context, workspaceId, ['admin']);
    const body = await parseJson(request);
    assertAllowedFields(body, ['email', 'role', 'customRoleId', 'customRoleCode']);
    const customRoleReference = parseCustomRoleReference(body);
    const email = normalizeEmail(body.email);
    if (!isInvitationRole(body.role)) return Response.json({ error: 'INVITATION_ROLE_INVALID' }, { status: 400 });
    const role = body.role;
    assertInvitationRoleAllowed(context, workspaceId, role);
    if (!isValidEmail(email)) return Response.json({ error: 'INVITATION_EMAIL_INVALID' }, { status: 400 });
    const token = randomBytes(32).toString('base64url');
    const invitationId = randomUUID();
    const publicOrigin = (process.env.EDITORBAKIS_PUBLIC_URL?.trim() || new URL(request.url).origin).replace(/\/+$/u, '');
    const inviteUrl = `${publicOrigin}/?invite=${encodeURIComponent(token)}`;
    const assignedCustomRole = await withTransaction(async (client) => {
      await client.query(`update workspace_invitation set expires_at = now() where workspace_id = $1::uuid and lower(email) = $2 and accepted_at is null and expires_at > now()`, [workspaceId, email]);
      const customRole = await resolveActiveCustomRole(client, workspaceId, customRoleReference);
      await client.query(
        `insert into workspace_invitation (id, workspace_id, email, role, custom_role_id, token_hash, invited_by, expires_at)
         values ($1::uuid, $2::uuid, $3, $4::workspace_role, $5::uuid, encode(digest($6, 'sha256'), 'hex'), $7::uuid, now() + interval '7 days')`,
        [invitationId, workspaceId, email, role, customRole?.id ?? null, token, context.userId],
      );
      await appendAudit(client, {
        workspaceId,
        actorId: context.userId,
        action: 'team.invitation.created',
        resourceType: 'workspace_invitation',
        resourceId: invitationId,
        reason: 'INVITATION_CREATED',
        changedFields: ['email', 'role', ...(customRole ? ['custom_role_id'] : []), 'expires_at'],
        correlationId: correlationId(request),
        afterData: { email, role, customRoleId: customRole?.id ?? null, customRoleCode: customRole?.code ?? null },
      });
      return customRole ? { id: customRole.id, code: customRole.code } : null;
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
               last_delivery_attempt_at = now(), last_delivery_error = $2,
               expires_at = least(expires_at, now()), updated_at = now()
           where id = $1::uuid`,
          [invitationId, deliveryError],
        );
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'team.invitation.delivery_failed', 'workspace_invitation', $3::uuid, false, $4, ARRAY['delivery_status','expires_at']::text[], $5)`,
          [workspaceId, context.userId, invitationId, deliveryError, correlationId(request)],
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
      await appendAudit(client, {
        workspaceId,
        actorId: context.userId,
        action: 'team.invitation.sent',
        resourceType: 'workspace_invitation',
        resourceId: invitationId,
        reason: 'INVITATION_EMAIL_SENT',
        changedFields: ['delivery_status', 'delivery_attempts', 'sent_at'],
        correlationId: correlationId(request),
      });
    });
    return Response.json({ email, role, customRoleId: assignedCustomRole?.id ?? null, customRoleCode: assignedCustomRole?.code ?? null, emailSent: true, deliveryStatus: 'sent' }, { status: 201 });
    } catch (error) { return invitationErrorResponse(error); }
  });
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const url = new URL(request.url);
      const limit = safeLimit(url.searchParams.get('limit'));
      const status = url.searchParams.get('status');
      const allowedStatuses = new Set(['pending', 'accepted', 'cancelled', 'expired', 'failed', 'sent']);
      if (status && !allowedStatuses.has(status)) return Response.json({ error: 'INVITATION_STATUS_INVALID' }, { status: 400 });
      const [result, slot] = await Promise.all([
        query<Record<string, unknown>>(
        `select wi.id::text as id, wi.email, wi.role::text as role,
                wi.custom_role_id::text as "customRoleId", cr.code as "customRoleCode", cr.label as "customRoleLabel",
                wi.invited_by::text as "invitedBy", inviter.display_name as "inviterName",
                wi.created_at as "createdAt", wi.expires_at as "expiresAt", wi.accepted_at as "acceptedAt",
                wi.cancelled_at as "cancelledAt", wi.delivery_status as "deliveryStatus",
                wi.delivery_attempts as "deliveryAttempts", wi.last_delivery_attempt_at as "lastDeliveryAttemptAt",
                wi.last_delivery_error as "lastDeliveryError", wi.sent_at as "sentAt", wi.resend_count as "resendCount"
           from workspace_invitation wi
           join app_user inviter on inviter.id = wi.invited_by
           left join workspace_custom_role cr
             on cr.id = wi.custom_role_id and cr.workspace_id = wi.workspace_id
          where wi.workspace_id = $1::uuid
            and ($2::text is null
              or ($2 = 'accepted' and wi.accepted_at is not null)
              or ($2 = 'cancelled' and wi.cancelled_at is not null)
              or ($2 = 'expired' and wi.accepted_at is null and wi.cancelled_at is null and wi.expires_at <= now())
              or ($2 = 'pending' and wi.accepted_at is null and wi.cancelled_at is null
                  and wi.expires_at > now() and coalesce(wi.delivery_status, 'pending') = 'pending')
              or ($2 = 'failed' and wi.accepted_at is null and wi.cancelled_at is null
                  and wi.delivery_status = 'failed')
              or ($2 = 'sent' and wi.accepted_at is null and wi.cancelled_at is null
                  and wi.expires_at > now() and wi.delivery_status in ('sent', 'delivered')))
          order by wi.created_at desc
          limit $3`,
        [workspaceId, status, limit],
        ),
        query<{ occupied: boolean }>(
          `select exists (
             select 1
               from workspace_membership wm
              where wm.workspace_id = $1::uuid
                and wm.role = 'lead_editor'::workspace_role
                and wm.membership_status = 'active'
           )
           or exists (
             select 1
               from workspace_invitation wi
              where wi.workspace_id = $1::uuid
                and wi.role = 'lead_editor'::workspace_role
                and wi.accepted_at is null
                and wi.cancelled_at is null
                and wi.expires_at > now()
           ) as occupied`,
          [workspaceId],
        ),
      ]);
      return Response.json(
        { invitations: result.rows.map(safeInvitation), leadEditorSlotOpen: slot.rows[0]?.occupied !== true },
        { headers: { 'cache-control': 'no-store', vary: 'Cookie' } },
      );
    } catch (error) {
      return invitationErrorResponse(error);
    }
  });
}

