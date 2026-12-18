import { createHash } from 'node:crypto';
import { ApiError } from '../../../api-utils.js';
import type { QueryResultRow } from 'pg';

export const allowedFileMimeTypes = new Set([
  'application/pdf',
  'application/msword',
  'application/rtf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

export type EditorialDb = {
  query: <T extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) => Promise<{ rows: T[]; rowCount?: number | null }>;
};

export type WorkAccess = {
  workId: string;
  workspaceId: string;
  projectId: string;
  primaryEditorId: string | null;
};

export type FileAccess = {
  id: string;
  workId: string;
  workspaceId: string;
  originalName: string;
  mimeType: string;
  byteSize: number;
  contentHash: string;
  declaredMimeType: string | null;
  detectedMimeType: string | null;
  magicBytesValid: boolean;
  scanStatus: string;
  storageState: string;
  storageAvailable: boolean;
  scanReason: string | null;
  scannedAt: string | null;
  scanAttestationId: string | null;
  scanWorker: string | null;
  storageGeneration: string | null;
  uploadIdempotencyKey: string | null;
  uploadedBy: string;
  createdAt: string;
  primaryEditorId: string | null;
  actorRelated: boolean;
};

/**
 * Work files are outside the product boundary. Keep this as one explicit
 * server-side gate so a new file class, scanner path, or storage adapter
 * cannot accidentally reopen the work-file surface.
 */
export function rejectWorkFileScope(): never {
  throw new ApiError('WORK_FILE_SCOPE_FORBIDDEN', 403);
}

/**
 * Nested work writes must fail closed once the owning project is archived.
 * Read projections deliberately do not call this helper.
 */
export function assertWorkNotArchived(status: unknown): void {
  if (status === 'archived') throw new ApiError('WORK_ARCHIVED', 409);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function requireUuid(value: unknown, code: string): string {
  if (!isUuid(value)) throw new ApiError(code, 400);
  return value;
}

export function requireVersion(value: unknown): number {
  const version = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isInteger(version) || version < 1) throw new ApiError('VERSION_REQUIRED', 428);
  return version;
}

export function requireBoundedText(value: unknown, code: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new ApiError(code, 400);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) throw new ApiError(code, 400);
  return normalized;
}

export function requireFileName(value: unknown): string {
  const name = requireBoundedText(value, 'FILE_NAME_INVALID', 1, 240);
  if (/[/\\\u0000-\u001f]/u.test(name) || name === '.' || name === '..') throw new ApiError('FILE_NAME_INVALID', 400);
  return name;
}

export function requireMimeType(value: unknown): string {
  const mime = requireBoundedText(value, 'FILE_MIME_INVALID', 1, 160).toLowerCase();
  if (!allowedFileMimeTypes.has(mime)) throw new ApiError('FILE_MIME_NOT_ALLOWED', 415);
  return mime;
}

export function requireByteSize(value: unknown): number {
  const byteSize = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isSafeInteger(byteSize) || byteSize < 1 || byteSize > 50 * 1024 * 1024) throw new ApiError('FILE_SIZE_INVALID', 400);
  return byteSize;
}

export function requireSha256(value: unknown): string {
  const hash = requireBoundedText(value, 'FILE_HASH_INVALID', 64, 64).toLowerCase();
  if (!/^[0-9a-f]{64}$/u.test(hash)) throw new ApiError('FILE_HASH_INVALID', 400);
  return hash;
}

function hasBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

function hasAscii(bytes: Uint8Array, value: string, offset = 0): boolean {
  return [...value].every((character, index) => bytes[offset + index] === character.charCodeAt(0));
}

/**
 * The client-declared MIME type is never trusted on its own.  Upload callers
 * must provide bytes whose leading/container signature agrees with the
 * declared type.  The scanner still owns the final clean decision.
 */
export function validateFileBytes(mimeType: string, bytes: Uint8Array): {
  byteSize: number;
  contentHash: string;
  detectedMimeType: string;
  magicBytesValid: boolean;
} {
  const byteSize = requireByteSize(bytes.byteLength);
  let magicBytesValid = false;
  switch (mimeType) {
    case 'application/pdf':
      magicBytesValid = hasAscii(bytes, '%PDF-');
      break;
    case 'application/msword':
      magicBytesValid = hasBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
      break;
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      magicBytesValid = hasBytes(bytes, [0x50, 0x4b, 0x03, 0x04])
        || hasBytes(bytes, [0x50, 0x4b, 0x05, 0x06])
        || hasBytes(bytes, [0x50, 0x4b, 0x07, 0x08]);
      break;
    case 'application/rtf':
      magicBytesValid = hasAscii(bytes, '{\\rtf');
      break;
    case 'text/plain':
      if (!bytes.includes(0)) {
        try {
          new TextDecoder('utf-8', { fatal: true }).decode(bytes);
          magicBytesValid = true;
        } catch {
          magicBytesValid = false;
        }
      }
      break;
    default:
      throw new ApiError('FILE_MIME_NOT_ALLOWED', 415);
  }
  if (!magicBytesValid) throw new ApiError('FILE_MAGIC_MISMATCH', 415);
  return {
    byteSize,
    contentHash: createHash('sha256').update(bytes).digest('hex'),
    detectedMimeType: mimeType,
    magicBytesValid,
  };
}

export function requireIdempotencyKey(value: unknown, code = 'IDEMPOTENCY_KEY_REQUIRED'): string {
  const key = requireBoundedText(value, code, 8, 160);
  if (!/^[A-Za-z0-9._:-]+$/u.test(key)) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
  return key;
}

export function safeFileProjection(row: FileAccess, includeInternal: boolean): Record<string, unknown> {
  return {
    id: row.id,
    workId: row.workId,
    originalName: row.originalName,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    contentHash: row.contentHash,
    declaredMimeType: row.declaredMimeType,
    detectedMimeType: row.detectedMimeType,
    magicBytesValid: row.magicBytesValid,
    scanStatus: row.scanStatus,
    storageState: row.storageState,
    storageAvailable: row.storageAvailable,
    ...(includeInternal ? { scanReason: row.scanReason, scannedAt: row.scannedAt } : {}),
    uploadedBy: row.uploadedBy,
    createdAt: row.createdAt,
    download: {
      available: row.scanStatus === 'clean' && row.storageState === 'available' && row.storageAvailable,
      href: `/api/works/${row.workId}/files/${row.id}/download`,
    },
  };
}

export async function loadWork(client: EditorialDb, workId: string, workspaceId: string, lock = false): Promise<WorkAccess> {
  const result = await client.query<WorkAccess>(
    `select w.id::text as "workId", w.workspace_id::text as "workspaceId",
            p.id::text as "projectId", p.primary_editor_id::text as "primaryEditorId"
       from work w
       join project p on p.work_id = w.id and p.workspace_id = w.workspace_id
      where w.id = $1::uuid and w.workspace_id = $2::uuid${lock ? ' for update' : ''}`,
    [workId, workspaceId],
  );
  const work = result.rows[0];
  if (!work) throw new ApiError('WORK_NOT_FOUND', 404);
  return work;
}

export async function loadFileAccess(client: EditorialDb, workId: string, fileId: string, workspaceId: string, userId: string, lock = false): Promise<FileAccess> {
  const result = await client.query<FileAccess>(
    `select fv.id::text as id, fv.work_id::text as "workId", fv.workspace_id::text as "workspaceId",
            fv.original_name as "originalName", fv.mime_type as "mimeType", fv.byte_size as "byteSize",
            fv.content_hash as "contentHash", fv.declared_mime_type as "declaredMimeType",
            fv.detected_mime_type as "detectedMimeType", fv.magic_bytes_valid as "magicBytesValid",
            fv.scan_status as "scanStatus",
            fv.storage_state as "storageState", fv.storage_available as "storageAvailable",
            fv.scan_reason as "scanReason", fv.scanned_at as "scannedAt",
            fv.scan_attestation_id as "scanAttestationId", fv.scan_worker as "scanWorker",
            fv.storage_generation as "storageGeneration",
            fv.upload_idempotency_key as "uploadIdempotencyKey", fv.uploaded_by::text as "uploadedBy",
            fv.created_at as "createdAt", p.primary_editor_id::text as "primaryEditorId",
            (fv.uploaded_by = $4::uuid or p.primary_editor_id = $4::uuid or exists (
              select 1 from project_service related_ps
              left join project_operation related_po on related_po.project_service_id = related_ps.id
               where related_ps.project_id = p.id and related_ps.status <> 'cancelled'
                 and (related_ps.owner_id = $4::uuid or related_po.assignee_id = $4::uuid or related_po.reviewer_id = $4::uuid)
            )) as "actorRelated"
       from file_version fv
       join work w on w.id = fv.work_id and w.workspace_id = fv.workspace_id
       join project p on p.work_id = w.id and p.workspace_id = w.workspace_id
      where fv.id = $1::uuid and w.id = $2::uuid and fv.workspace_id = $3::uuid
      ${lock ? 'for update of fv' : ''}`,
    [fileId, workId, workspaceId, userId],
  );
  const file = result.rows[0];
  if (!file) throw new ApiError('FILE_NOT_FOUND', 404);
  return file;
}

export function assertRelated(file: FileAccess, userId: string, elevated = false): void {
  if (!elevated && !file.actorRelated && file.uploadedBy !== userId) throw new ApiError('FILE_NOT_FOUND', 404);
}

export function assertWorkOwner(work: WorkAccess, userId: string): void {
  if (work.primaryEditorId !== userId) throw new ApiError('WORK_OWNER_REQUIRED', 403);
}

export function assertFileOperator(file: FileAccess, userId: string, elevated = false): void {
  if (!elevated && file.primaryEditorId !== userId && file.uploadedBy !== userId && !file.actorRelated) throw new ApiError('FILE_OWNER_REQUIRED', 403);
}

