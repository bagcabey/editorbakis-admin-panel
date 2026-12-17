import { ApiError, requireRole } from '../../../api-utils.js';
import { appendAudit } from '../team/_shared.js';
import type { AuthContext } from '../../../auth.js';
import type { PoolClient } from 'pg';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const CATEGORIES = new Set(['general', 'workflow', 'account', 'privacy']);
const THREAD_KINDS = new Set(['direct', 'group']);
const THREAD_STATUSES = new Set(['open', 'archived']);
const ARTICLE_STATUSES = new Set(['draft', 'published', 'archived']);
const REQUEST_STATUSES = new Set(['open', 'in_progress', 'resolved', 'closed']);

export function assertAllowedFields(body: Record<string, unknown>, allowed: readonly string[], code = 'COLLABORATION_FIELDS_INVALID'): void {
  if (Object.keys(body).some((key) => !allowed.includes(key))) throw new ApiError(code, 400);
}

export function requireUuid(value: unknown, code: string): string {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) throw new ApiError(code, 400);
  return value;
}

export function requiredText(value: unknown, code: string, max: number): string {
  if (typeof value !== 'string') throw new ApiError(code, 400);
  const normalized = value.trim();
  if (!normalized || normalized.length > max || /[\u0000\r\n]/u.test(normalized)) throw new ApiError(code, 400);
  return normalized;
}

export function requiredBody(value: unknown, code: string, max: number): string {
  if (typeof value !== 'string') throw new ApiError(code, 400);
  const normalized = value.trim();
  if (!normalized || normalized.length > max || /[\u0000]/u.test(normalized)) throw new ApiError(code, 400);
  return normalized;
}

export function optionalBody(value: unknown, code: string, max: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requiredBody(value, code, max);
}

export function optionalText(value: unknown, code: string, max: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requiredText(value, code, max);
}

export function requireVersion(value: unknown, code = 'COLLABORATION_VERSION_REQUIRED'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new ApiError(code, 428);
  return value;
}

export function optionalTimestamp(value: unknown, code: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) throw new ApiError(code, 400);
  return new Date(value).toISOString();
}

function oneOf(value: unknown, values: Set<string>, code: string): string {
  if (typeof value !== 'string' || !values.has(value)) throw new ApiError(code, 400);
  return value;
}

export function requireCategory(value: unknown): string {
  return oneOf(value, CATEGORIES, 'HELP_CATEGORY_INVALID');
}

export function requireThreadKind(value: unknown): string {
  return oneOf(value, THREAD_KINDS, 'THREAD_KIND_INVALID');
}

export function requireThreadStatus(value: unknown): string {
  return oneOf(value, THREAD_STATUSES, 'THREAD_STATUS_INVALID');
}

export function requireArticleStatus(value: unknown): string {
  return oneOf(value, ARTICLE_STATUSES, 'LIBRARY_STATUS_INVALID');
}

export function requireRequestStatus(value: unknown): string {
  return oneOf(value, REQUEST_STATUSES, 'HELP_REQUEST_STATUS_INVALID');
}

export function limitOf(value: string | null, code = 'COLLABORATION_LIMIT_INVALID'): number {
  if (!value) return 50;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100) throw new ApiError(code, 400);
  return parsed;
}

export function managerOnly(context: AuthContext, workspaceId: string): void {
  requireRole(context, workspaceId, ['admin']);
}

export function isManager(context: AuthContext, workspaceId: string): boolean {
  return context.memberships.some((membership) => membership.workspaceId === workspaceId && membership.role === 'admin');
}

export async function audit(
  client: PoolClient,
  input: Parameters<typeof appendAudit>[1],
): Promise<void> {
  await appendAudit(client, input);
}

export async function enqueueNotification(
  client: PoolClient,
  input: {
    workspaceId: string;
    recipientId: string;
    kind: string;
    resourceType: string;
    resourceId: string;
    payload: Record<string, unknown>;
    idempotencyKey: string;
  },
): Promise<void> {
  await client.query(
    `select eb_security.enqueue_notification(
       $1::uuid, $2::uuid, $3, $4, $5::uuid, $6::jsonb, $7
     )`,
    [
      input.workspaceId,
      input.recipientId,
      input.kind,
      input.resourceType,
      input.resourceId,
      JSON.stringify(input.payload),
      input.idempotencyKey,
    ],
  );
}

export async function notifyMembers(
  client: PoolClient,
  input: {
    workspaceId: string;
    excludedUserId?: string;
    managersOnly?: boolean;
    kind: string;
    resourceType: string;
    resourceId: string;
    payload: Record<string, unknown>;
  },
): Promise<void> {
  const result = await client.query<{ id: string }>(
    input.managersOnly
      ? `select "editorId"::text as id
           from eb_security.workspace_team_summary
          where workspace_id = $1::uuid
            and role = 'admin'
            and "editorId"::text <> coalesce($2::text, '')`
      : `select "editorId"::text as id
           from eb_security.workspace_team_summary
          where workspace_id = $1::uuid
            and "editorId"::text <> coalesce($2::text, '')`,
    [input.workspaceId, input.excludedUserId ?? null],
  );
  for (const row of result.rows) {
    await enqueueNotification(client, {
      workspaceId: input.workspaceId,
      recipientId: row.id,
      kind: input.kind,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      payload: input.payload,
      idempotencyKey: `${input.kind}:${input.resourceId}:${row.id}`,
    });
  }
}
