import { randomBytes } from 'node:crypto';
import { correlationId, errorResponse, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { InvitationEmailError, sendInvitationEmail } from '../../../../../email.js';
import { appendAudit, isTeamPersistenceError, requireUuid } from '../../_shared.js';

export const dynamic = 'force-dynamic';

function persistenceResponse(error: unknown): Response {
  if (isTeamPersistenceError(error)) return Response.json({ error: 'TEAM_OPERATIONS_UNAVAILABLE' }, { status: 503 });
  return errorResponse(error);
}

export async function DELETE(request: Request, routeContext: { params: Promise<{ invitationId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const invitationId = requireUuid((await routeContext.params).invitationId, 'INVITATION_ID_INVALID');
      const result = await withTransaction(async (client) => {
        const updated = await client.query<Record<string, unknown>>(
          `update workspace_invitation
              set cancelled_at = coalesce(cancelled_at, now()),
                  cancelled_by = $3::uuid,
                  expires_at = least(expires_at, now()),
                  updated_at = now()
            where id = $1::uuid and workspace_id = $2::uuid and accepted_at is null
            returning id::text as id, cancelled_at as "cancelledAt", accepted_at as "acceptedAt"`,
          [invitationId, workspaceId, context.userId],
        );
        if (updated.rowCount !== 1) {
          const existing = await client.query<{ acceptedAt: Date | null; cancelledAt: Date | null }>(
            `select accepted_at as "acceptedAt", cancelled_at as "cancelledAt"
               from workspace_invitation where id = $1::uuid and workspace_id = $2::uuid`,
            [invitationId, workspaceId],
          );
          if (!existing.rows[0]) return { kind: 'missing' as const };
          if (existing.rows[0].acceptedAt) return { kind: 'accepted' as const };
          return { kind: 'cancelled' as const, cancelledAt: existing.rows[0].cancelledAt };
        }
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'team.invitation.cancelled',
          resourceType: 'workspace_invitation',
          resourceId: invitationId,
          reason: 'INVITATION_CANCELLED',
          changedFields: ['cancelled_at', 'expires_at'],
          correlationId: correlationId(request),
        });
        const cancelledRow = updated.rows[0];
        if (!cancelledRow) return { kind: 'missing' as const };
        return { kind: 'cancelled' as const, cancelledAt: cancelledRow.cancelledAt };
      });
      if (result.kind === 'missing') return Response.json({ error: 'INVITATION_NOT_FOUND' }, { status: 404 });
      if (result.kind === 'accepted') return Response.json({ error: 'INVITATION_ALREADY_ACCEPTED' }, { status: 409 });
      return Response.json({ invitation: { id: invitationId, status: 'cancelled', cancelledAt: result.cancelledAt } });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}

export async function POST(request: Request, routeContext: { params: Promise<{ invitationId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const invitationId = requireUuid((await routeContext.params).invitationId, 'INVITATION_ID_INVALID');
      const token = randomBytes(32).toString('base64url');
      const publicOrigin = (process.env.EDITORBAKIS_PUBLIC_URL?.trim() || new URL(request.url).origin).replace(/\/+$/u, '');
      const invitation = await withTransaction(async (client) => {
        const updated = await client.query<{ id: string; email: string; role: string }>(
          `update workspace_invitation
              set token_hash = encode(digest($3, 'sha256'), 'hex'),
                  expires_at = now() + interval '7 days',
                  delivery_status = 'pending',
                  delivery_attempts = 0,
                  last_delivery_attempt_at = null,
                  last_delivery_error = null,
                  sent_at = null,
                  delivered_at = null,
                  cancelled_at = null,
                  cancelled_by = null,
                  resend_count = resend_count + 1,
                  updated_at = now()
            where id = $1::uuid and workspace_id = $2::uuid and accepted_at is null and cancelled_at is null
            returning id::text, email, role::text`,
          [invitationId, workspaceId, token],
        );
        if (updated.rowCount !== 1) {
          const existing = await client.query<{ accepted: boolean; cancelled: boolean }>(
            `select accepted_at is not null as accepted, cancelled_at is not null as cancelled
               from workspace_invitation where id = $1::uuid and workspace_id = $2::uuid`,
            [invitationId, workspaceId],
          );
          if (!existing.rows[0]) throw new Error('INVITATION_NOT_FOUND');
          if (existing.rows[0].accepted) throw new Error('INVITATION_ALREADY_ACCEPTED');
          throw new Error(existing.rows[0].cancelled ? 'INVITATION_CANCELLED' : 'INVITATION_RESEND_NOT_ALLOWED');
        }
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'team.invitation.resend_requested',
          resourceType: 'workspace_invitation',
          resourceId: invitationId,
          reason: 'INVITATION_RESEND_REQUESTED',
          changedFields: ['token_hash', 'expires_at', 'delivery_status', 'resend_count'],
          correlationId: correlationId(request),
        });
        return updated.rows[0]!;
      });

      const inviteUrl = `${publicOrigin}/?invite=${encodeURIComponent(token)}`;
      let delivery: { id: string };
      try {
        delivery = await sendInvitationEmail({ email: invitation.email, inviteUrl, role: invitation.role, token });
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
          await appendAudit(client, {
            workspaceId,
            actorId: context.userId,
            action: 'team.invitation.delivery_failed',
            resourceType: 'workspace_invitation',
            resourceId: invitationId,
            allowed: false,
            reason: deliveryError,
            changedFields: ['delivery_status', 'expires_at'],
            correlationId: correlationId(request),
          });
        });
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
      return Response.json({ invitation: { id: invitationId, email: invitation.email, role: invitation.role, deliveryStatus: 'sent' } });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}
