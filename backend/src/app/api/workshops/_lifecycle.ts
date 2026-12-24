import { ApiError } from '../../../api-utils.js';
import { decryptText, encryptText } from '../../../data-crypto.js';
import { requireUuid } from './_shared.js';
import type { QueryResultRow } from 'pg';
import type * as Database from '../../../db.js';

type QueryRunner = typeof Database.query;
export type WorkshopDb = QueryRunner | { query: QueryRunner };

function runQuery<T extends QueryResultRow = QueryResultRow>(db: WorkshopDb, text: string, values?: unknown[]) {
  return typeof db === 'function' ? db<T>(text, values) : db.query<T>(text, values);
}

export type WorkshopAccess = {
  cohortId: string;
  ownerId: string;
  status: string;
  isOwner: boolean;
  /** Yönetici ya da baş editör: her şeyi okur, sahibi değilse yazamaz. */
  isSupervisor: boolean;
  grantRead: boolean;
  grantSensitive: boolean;
  grantWrite: boolean;
};

type AccessRow = {
  cohortId: string;
  ownerId: string;
  status: string;
  isOwner: boolean;
  /** Yönetici ya da baş editör: her şeyi okur, sahibi değilse yazamaz. */
  isSupervisor: boolean;
  grantRead: boolean;
  grantSensitive: boolean;
  grantWrite: boolean;
};

export async function loadWorkshopAccess(
  db: WorkshopDb,
  cohortId: string,
  workspaceId: string,
  userId: string,
): Promise<WorkshopAccess | null> {
  const result = await runQuery<AccessRow>(db,
    `select c.id::text as "cohortId",
            c.owner_id::text as "ownerId",
            c.status::text as status,
            c.owner_id = $3::uuid as "isOwner",
            eb_security.has_workspace_role($2::uuid, $3::uuid, array['admin', 'lead_editor']::workspace_role[]) as "isSupervisor",
            eb_security.workshop_access_valid($2::uuid, c.id, 'read_workshop') as "grantRead",
            eb_security.workshop_access_valid($2::uuid, c.id, 'read_student_sensitive') as "grantSensitive",
            eb_security.workshop_access_valid($2::uuid, c.id, 'write_workshop') as "grantWrite"
       from cohort c
      where c.id = $1::uuid
        and c.workspace_id = $2::uuid`,
    [cohortId, workspaceId, userId],
  );
  const row = result.rows[0];
  return row
    ? {
        cohortId: row.cohortId,
        ownerId: row.ownerId,
        status: row.status,
        isOwner: Boolean(row.isOwner),
        isSupervisor: Boolean(row.isSupervisor),
        grantRead: Boolean(row.grantRead),
        grantSensitive: Boolean(row.grantSensitive),
        grantWrite: Boolean(row.grantWrite),
      }
    : null;
}

/** Ayrıntılı (kısıtlanmamış) görünümü kimler okur: atölye sahibi, yönetici, baş editör. */
export function readsWorkshopDetail(access: WorkshopAccess): boolean {
  return access.isOwner || access.isSupervisor;
}

export async function requireWorkshopRead(
  db: WorkshopDb,
  cohortId: string,
  workspaceId: string,
  userId: string,
): Promise<WorkshopAccess> {
  const access = await loadWorkshopAccess(db, cohortId, workspaceId, userId);
  if (!access) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
  if (!access.isOwner && !access.grantRead) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
  return access;
}

export async function requireWorkshopOwner(
  db: WorkshopDb,
  cohortId: string,
  workspaceId: string,
  userId: string,
): Promise<WorkshopAccess> {
  const writer = await runQuery<{ allowed: boolean }>(db,
    `select eb_security.can_write_shared($1::uuid, $2::uuid) as allowed`,
    [workspaceId, userId],
  );
  if (writer.rows[0]?.allowed !== true) throw new ApiError('INSUFFICIENT_ROLE', 403);
  const access = await loadWorkshopAccess(db, cohortId, workspaceId, userId);
  if (!access) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
  if (!access.isOwner) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
  if (access.status === 'archived') throw new ApiError('WORKSHOP_ARCHIVED', 409);
  return access;
}

export async function requireWorkshopSensitive(
  db: WorkshopDb,
  cohortId: string,
  workspaceId: string,
  userId: string,
): Promise<WorkshopAccess> {
  const access = await loadWorkshopAccess(db, cohortId, workspaceId, userId);
  if (!access) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
  if (!access.isOwner && !access.grantSensitive) throw new ApiError('WORKSHOP_GRANT_REQUIRED', 403);
  return access;
}

export async function requireWorkshopWrite(
  db: WorkshopDb,
  cohortId: string,
  workspaceId: string,
  userId: string,
): Promise<WorkshopAccess> {
  const writer = await runQuery<{ allowed: boolean }>(db,
    `select eb_security.can_write_shared($1::uuid, $2::uuid) as allowed`,
    [workspaceId, userId],
  );
  if (writer.rows[0]?.allowed !== true) throw new ApiError('INSUFFICIENT_ROLE', 403);
  const access = await loadWorkshopAccess(db, cohortId, workspaceId, userId);
  if (!access) throw new ApiError('WORKSHOP_NOT_FOUND', 404);
  if (!access.isOwner && !access.grantWrite) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
  if (access.status === 'archived') throw new ApiError('WORKSHOP_ARCHIVED', 409);
  return access;
}

export async function requireSubmissionFileReady(
  db: WorkshopDb,
  fileVersionId: string,
  workspaceId: string,
): Promise<void> {
  const result = await runQuery<{ id: string }>(db,
    `select fv.id::text
       from file_version fv
      where fv.id = $1::uuid
        and fv.workspace_id = $2::uuid
        and fv.scan_status = 'clean'
        and fv.storage_state = 'available'
        and fv.storage_available = true`,
    [fileVersionId, workspaceId],
  );
  if (!result.rows[0]) throw new ApiError('FILE_VERSION_NOT_READY', 409);
}

export function routeUuid(value: unknown, code: string): string {
  return requireUuid(value, code);
}

export function boundedText(value: unknown, field: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new ApiError(`${field.toUpperCase()}_INVALID`, 400);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) throw new ApiError(`${field.toUpperCase()}_INVALID`, 400);
  return normalized;
}

export function optionalBoundedText(value: unknown, field: string, max: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  return boundedText(value, field, 1, max);
}

export function optionalIsoDate(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw new ApiError(`${field.toUpperCase()}_INVALID`, 400);
  return value;
}

export function encryptedValue(value: unknown, field: string, max: number): Buffer | null {
  const text = optionalBoundedText(value, field, max);
  return text === null ? null : encryptText(text);
}

export function decryptedValue(value: Buffer | null): string | null {
  return value === null ? null : decryptText(value);
}

export function ownerProjection<T extends Record<string, unknown>>(row: T): T & { projection: 'owner_detail' } {
  return { ...row, projection: 'owner_detail' };
}

export function grantProjection<T extends Record<string, unknown>>(row: T): T & { projection: 'grant_summary' } {
  return { ...row, projection: 'grant_summary' };
}

export async function audit(
  db: WorkshopDb,
  workspaceId: string,
  userId: string,
  eventType: string,
  resourceType: string,
  resourceId: string,
  fields: string[],
  correlation: string,
): Promise<void> {
  await runQuery(
    db,
    `select eb_audit.append_event($1::uuid, $2::uuid, $3, $4, $5::uuid, true, 'WORKSHOP_OWNER_OR_GRANT', $6::text[], $7)`,
    [workspaceId, userId, eventType, resourceType, resourceId, fields, correlation],
  );
}

