import { randomUUID } from 'node:crypto';
import { ApiError } from '../../../api-utils.js';
import type { PoolClient } from 'pg';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export function requireUuid(value: unknown, code = 'TEAM_ID_INVALID'): string {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) throw new ApiError(code, 400);
  return value;
}

export function optionalUuid(value: unknown, code = 'TEAM_ID_INVALID'): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requireUuid(value, code);
}

export function requiredText(value: unknown, code: string, max: number): string {
  if (typeof value !== 'string') throw new ApiError(code, 400);
  const text = value.trim();
  if (!text || text.length > max || /[\u0000\r\n]/u.test(text)) throw new ApiError(code, 400);
  return text;
}

export function safeLimit(value: string | null, fallback = 50): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100) throw new ApiError('TEAM_LIMIT_INVALID', 400);
  return parsed;
}

export async function appendAudit(
  client: PoolClient,
  input: {
    workspaceId: string;
    actorId: string;
    action: string;
    resourceType: string;
    resourceId?: string;
    allowed?: boolean;
    reason: string;
    changedFields?: string[];
    correlationId?: string;
    expectedVersion?: number | null;
    currentVersion?: number | null;
    beforeData?: unknown;
    afterData?: unknown;
  },
): Promise<void> {
  await client.query(
    `select eb_audit.append_event(
       $1::uuid, $2::uuid, $3, $4, $5::uuid, $6, $7, $8::text[], $9,
       $10::integer, $11::integer, $12::jsonb, $13::jsonb
     )`,
    [
      input.workspaceId,
      input.actorId,
      input.action,
      input.resourceType,
      input.resourceId ?? input.actorId,
      input.allowed ?? true,
      input.reason,
      input.changedFields ?? [],
      input.correlationId ?? randomUUID(),
      input.expectedVersion ?? null,
      input.currentVersion ?? null,
      input.beforeData === undefined ? null : JSON.stringify(input.beforeData),
      input.afterData === undefined ? null : JSON.stringify(input.afterData),
    ],
  );
}

export function isTeamPersistenceError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === '42P01' || code === '42703' || code === '42704' || code === '42501';
}

export function safeInvitation(row: Record<string, unknown>): Record<string, unknown> {
  const deliveryStatus = String(row.deliveryStatus ?? 'pending');
  const expiresAt = new Date(String(row.expiresAt)).getTime();
  const status = row.cancelledAt
    ? 'cancelled'
    : row.acceptedAt
      ? 'accepted'
      : deliveryStatus === 'failed'
        ? 'failed'
        : Number.isFinite(expiresAt) && expiresAt <= Date.now()
          ? 'expired'
          : deliveryStatus === 'sent' || deliveryStatus === 'delivered'
            ? 'sent'
            : 'pending';
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    customRoleId: row.customRoleId ?? null,
    customRoleCode: row.customRoleCode ?? null,
    customRoleLabel: row.customRoleLabel ?? null,
    invitedBy: row.invitedBy,
    inviterName: row.inviterName,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    acceptedAt: row.acceptedAt,
    cancelledAt: row.cancelledAt,
    deliveryStatus: row.deliveryStatus,
    deliveryAttempts: row.deliveryAttempts,
    lastDeliveryAttemptAt: row.lastDeliveryAttemptAt,
    lastDeliveryError: row.lastDeliveryError,
    sentAt: row.sentAt,
    resendCount: row.resendCount,
    status,
  };
}
