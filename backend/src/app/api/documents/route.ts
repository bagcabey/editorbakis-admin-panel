import { randomUUID } from 'node:crypto';
import { ApiError, correlationId, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';
import {
  requireFileName,
  requireIdempotencyKey,
  requireMimeType,
  validateFileBytes,
} from '../works/_editorial.js';

export const dynamic = 'force-dynamic';

const DOCUMENT_KINDS = new Set(['personal', 'finance', 'general']);
const MAX_MULTIPART_OVERHEAD = 2 * 1024 * 1024;

function formText(form: FormData, key: string, required = false): string | null {
  const value = form.get(key);
  if (value === null) {
    if (required) throw new ApiError(`${key.toUpperCase()}_REQUIRED`, 400);
    return null;
  }
  if (typeof value !== 'string') throw new ApiError(`${key.toUpperCase()}_INVALID`, 400);
  return value;
}

function allowedFields(form: FormData): void {
  const keys: string[] = [];
  (form as unknown as { forEach: (callback: (value: FormDataEntryValue, key: string) => void) => void }).forEach((_value, key) => keys.push(key));
  const unknown = [...new Set(keys.filter((key) => !['file', 'documentKind', 'idempotencyKey'].includes(key)))];
  if (unknown.length) throw new ApiError('DOCUMENT_FIELDS_INVALID', 400, { fields: unknown });
}

async function parseUpload(request: Request): Promise<{
  originalName: string;
  mimeType: string;
  byteSize: number;
  contentHash: string;
  detectedMimeType: string;
  magicBytesValid: boolean;
  documentKind: string;
  idempotencyKey: string;
}> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null && Number.isFinite(Number(contentLength)) && Number(contentLength) > 50 * 1024 * 1024 + MAX_MULTIPART_OVERHEAD) {
    throw new ApiError('DOCUMENT_SIZE_INVALID', 413);
  }
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) {
    throw new ApiError('DOCUMENT_MULTIPART_REQUIRED', 415);
  }
  const form = await request.formData();
  allowedFields(form);
  const part = form.get('file');
  if (!part || typeof part !== 'object' || typeof (part as { arrayBuffer?: unknown }).arrayBuffer !== 'function') {
    throw new ApiError('DOCUMENT_BYTES_REQUIRED', 400);
  }
  const file = part as File;
  const originalName = requireFileName(file.name);
  const mimeType = requireMimeType(file.type);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > 50 * 1024 * 1024) throw new ApiError('DOCUMENT_SIZE_INVALID', 413);
  const validation = validateFileBytes(mimeType, bytes);
  const documentKind = formText(form, 'documentKind', true);
  if (!documentKind || !DOCUMENT_KINDS.has(documentKind)) throw new ApiError('DOCUMENT_KIND_INVALID', 400);
  const idempotencyKey = requireIdempotencyKey(formText(form, 'idempotencyKey', true));
  return { originalName, mimeType, ...validation, documentKind, idempotencyKey };
}

function projectionSql(scope: 'mine' | 'workspace'): string {
  return `
    select pd.id::text as id, pd.owner_id::text as "ownerId", au.display_name as "ownerName",
           pd.document_kind as "documentKind", pd.original_name as "originalName",
           pd.declared_mime_type as "declaredMimeType", pd.detected_mime_type as "detectedMimeType",
           pd.magic_bytes_valid as "magicBytesValid", pd.byte_size as "byteSize", pd.content_hash as "contentHash",
           pd.scan_status as "scanStatus", pd.storage_state as "storageState",
           pd.storage_available as "storageAvailable", pd.scan_reason as "scanReason",
           pd.scanned_at as "scannedAt", pd.version, pd.created_at as "createdAt", pd.updated_at as "updatedAt"
      from public.private_document pd
      join eb_security.member_directory au on au.id = pd.owner_id
     where pd.workspace_id = $1::uuid
       and (${scope === 'workspace' ? 'true' : 'pd.owner_id = $2::uuid'})
     order by pd.created_at desc, pd.id desc`;
}

function withDownloadPolicy(row: Record<string, unknown>): Record<string, unknown> {
  const available = row.scanStatus === 'clean' && row.storageState === 'available' && row.storageAvailable === true;
  return { ...row, download: { available, href: `/api/documents/${String(row.id)}/download` } };
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const scope = new URL(request.url).searchParams.get('scope') === 'workspace' ? 'workspace' : 'mine';
    if (scope === 'workspace') requireRole(auth, workspaceId, ['admin']);
    const result = await query(projectionSql(scope), scope === 'workspace' ? [workspaceId] : [workspaceId, auth.userId]);
    return Response.json({ documents: result.rows.map((row) => withDownloadPolicy(row as Record<string, unknown>)), scope, downloadPolicy: 'only_clean_scanned_files_with_private_storage_are_downloadable' }, { headers: { 'cache-control': 'private, no-store', vary: 'Cookie' } });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const upload = await parseUpload(request);
    const result = await withTransaction(async (client) => {
      const existing = await client.query<Record<string, unknown>>(
        `select id::text as id, owner_id::text as "ownerId", document_kind as "documentKind", original_name as "originalName",
                declared_mime_type as "declaredMimeType", byte_size as "byteSize", content_hash as "contentHash",
                scan_status as "scanStatus", storage_state as "storageState", storage_available as "storageAvailable",
                magic_bytes_valid as "magicBytesValid", version, created_at as "createdAt", updated_at as "updatedAt"
           from public.private_document
          where workspace_id = $1::uuid and owner_id = $2::uuid and upload_idempotency_key = $3
          for update`,
        [workspaceId, auth.userId, upload.idempotencyKey],
      );
      if (existing.rows[0]) {
        const previous = existing.rows[0];
        if (previous.originalName !== upload.originalName || previous.declaredMimeType !== upload.mimeType || Number(previous.byteSize) !== upload.byteSize || previous.contentHash !== upload.contentHash || previous.documentKind !== upload.documentKind) {
          throw new ApiError('IDEMPOTENCY_KEY_REUSED', 409);
        }
        return { document: withDownloadPolicy(previous), idempotent: true };
      }

      const id = randomUUID();
      const storageKey = `quarantine/${workspaceId}/${id}`;
      const inserted = await client.query<Record<string, unknown>>(
        `insert into public.private_document
          (id, workspace_id, owner_id, document_kind, original_name, storage_key, upload_idempotency_key, declared_mime_type,
           detected_mime_type, magic_bytes_valid, byte_size, content_hash, scan_status, storage_state,
           storage_available, scan_reason)
         values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'pending', 'quarantined', false, 'AWAITING_TRUSTED_SCAN')
         returning id::text as id, owner_id::text as "ownerId", document_kind as "documentKind", original_name as "originalName",
                   declared_mime_type as "declaredMimeType", detected_mime_type as "detectedMimeType", magic_bytes_valid as "magicBytesValid",
                   byte_size as "byteSize", content_hash as "contentHash", scan_status as "scanStatus", storage_state as "storageState",
                   storage_available as "storageAvailable", scan_reason as "scanReason", version, created_at as "createdAt", updated_at as "updatedAt"`,
        [id, workspaceId, auth.userId, upload.documentKind, upload.originalName, storageKey, upload.idempotencyKey, upload.mimeType, upload.detectedMimeType, upload.magicBytesValid, upload.byteSize, upload.contentHash],
      );
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'private_document.created', 'private_document', $3::uuid, true, 'OWNER_UPLOAD_QUARANTINED', $4::text[], $5, null, 1, null, $6::jsonb)`,
        [workspaceId, auth.userId, id, ['documentKind', 'originalName', 'declaredMimeType', 'detectedMimeType', 'magicBytesValid', 'byteSize', 'contentHash', 'scanStatus', 'storageState'], correlationId(request), JSON.stringify({ documentKind: upload.documentKind, originalName: upload.originalName, declaredMimeType: upload.mimeType, detectedMimeType: upload.detectedMimeType, magicBytesValid: upload.magicBytesValid, byteSize: upload.byteSize, contentHash: upload.contentHash, scanStatus: 'pending', storageState: 'quarantined' })],
      );
      return { document: withDownloadPolicy(inserted.rows[0]!), idempotent: false };
    });
    return Response.json(result, { status: result.idempotent ? 200 : 201 });
  });
}
