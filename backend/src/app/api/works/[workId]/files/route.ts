import { randomUUID } from 'node:crypto';
import { ApiError, correlationId, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import {
  assertWorkOwner,
  loadFileAccess,
  loadWork,
  requireBoundedText,
  requireByteSize,
  requireFileName,
  requireIdempotencyKey,
  requireMimeType,
  requireUuid,
  safeFileProjection,
  validateFileBytes,
} from '../../_editorial.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string }> };

const dataClasses = new Set(['internal', 'manuscript']);
const MAX_MULTIPART_OVERHEAD = 2 * 1024 * 1024;

type UploadPart = {
  name?: unknown;
  type?: unknown;
  arrayBuffer?: () => Promise<ArrayBuffer>;
};

function formText(form: FormData, key: string, required = false): string | null {
  const value = form.get(key);
  if (value === null) {
    if (required) throw new ApiError(`${key.toUpperCase()}_REQUIRED`, 400);
    return null;
  }
  if (typeof value !== 'string') throw new ApiError(`${key.toUpperCase()}_INVALID`, 400);
  return value;
}

async function parseUpload(request: Request): Promise<{
  originalName: string;
  mimeType: string;
  byteSize: number;
  contentHash: string;
  detectedMimeType: string;
  magicBytesValid: boolean;
  idempotencyKey: string;
  operationId: string | null;
  slot: string | null;
  dataClass: string;
}> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null && Number.isFinite(Number(contentLength)) && Number(contentLength) > 50 * 1024 * 1024 + MAX_MULTIPART_OVERHEAD) {
    throw new ApiError('FILE_SIZE_INVALID', 413);
  }
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) {
    throw new ApiError('FILE_MULTIPART_REQUIRED', 415);
  }
  const form = await request.formData();
  const allowedFields = new Set(['file', 'mimeType', 'idempotencyKey', 'operationId', 'slot', 'dataClass']);
  const formKeys: string[] = [];
  (form as unknown as { forEach: (callback: (value: FormDataEntryValue, key: string) => void) => void }).forEach((_value, key) => formKeys.push(key));
  const unknown = [...new Set(formKeys.filter((key) => !allowedFields.has(key)))];
  if (unknown.length) throw new ApiError('UNKNOWN_FIELD', 400, { fields: unknown });
  const part = form.get('file') as UploadPart | null;
  if (!part || typeof part.arrayBuffer !== 'function') throw new ApiError('FILE_BYTES_REQUIRED', 400);
  const originalName = requireFileName(part.name);
  const fileMime = typeof part.type === 'string' && part.type.trim() ? part.type : formText(form, 'mimeType', true);
  const mimeType = requireMimeType(fileMime);
  const bytes = new Uint8Array(await part.arrayBuffer());
  const validation = validateFileBytes(mimeType, bytes);
  const idempotencyKey = requireIdempotencyKey(formText(form, 'idempotencyKey', true));
  const operationValue = formText(form, 'operationId');
  const operationId = operationValue === null ? null : requireUuid(operationValue, 'OPERATION_ID_INVALID');
  const slot = formText(form, 'slot');
  if (slot !== null && slot !== 'input' && slot !== 'output') throw new ApiError('FILE_SLOT_INVALID', 400);
  if ((operationId === null) !== (slot === null)) throw new ApiError('FILE_OPERATION_SLOT_REQUIRED', 400);
  const dataClass = formText(form, 'dataClass') ?? 'manuscript';
  if (!dataClasses.has(dataClass)) throw new ApiError('FILE_DATA_CLASS_INVALID', 400);
  return { originalName, mimeType, ...validation, idempotencyKey, operationId, slot, dataClass };
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const work = await loadWork({ query }, workId, workspaceId);
    const files = await query(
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
              (fv.uploaded_by = $3::uuid or p.primary_editor_id = $3::uuid or
               coalesce(bool_or(ps.owner_id = $3::uuid or po.assignee_id = $3::uuid or po.reviewer_id = $3::uuid), false)) as "actorRelated"
         from file_version fv
         join project p on p.work_id = fv.work_id and p.workspace_id = fv.workspace_id
         left join project_service ps on ps.project_id = p.id and ps.status <> 'cancelled'
         left join project_operation po on po.project_service_id = ps.id
        where fv.work_id = $1::uuid and fv.workspace_id = $2::uuid
        group by fv.id, p.primary_editor_id
        order by fv.created_at desc, fv.id desc`,
      [workId, workspaceId, auth.userId],
    );
    const elevated = work.primaryEditorId === auth.userId;
    return Response.json({
      files: files.rows.map((row) => safeFileProjection(row as never, elevated || Boolean((row as { actorRelated?: boolean }).actorRelated))),
      downloadPolicy: 'only_clean_scanned_files_with_private_storage_are_downloadable',
    });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const workId = requireUuid((await context.params).workId, 'WORK_ID_INVALID');
    const upload = await parseUpload(request);
    const { originalName, mimeType, byteSize, contentHash, detectedMimeType, magicBytesValid, idempotencyKey, operationId, slot, dataClass } = upload;

    const result = await withTransaction(async (client) => {
      const work = await loadWork(client, workId, workspaceId, true);
      assertWorkOwner(work, auth.userId);

      const existing = await client.query<Record<string, unknown>>(
        `select id::text as id, work_id::text as "workId", workspace_id::text as "workspaceId",
                original_name as "originalName", mime_type as "mimeType", byte_size as "byteSize",
            content_hash as "contentHash", declared_mime_type as "declaredMimeType",
            detected_mime_type as "detectedMimeType", magic_bytes_valid as "magicBytesValid",
            scan_status as "scanStatus", storage_state as "storageState",
                storage_available as "storageAvailable", scan_reason as "scanReason", scanned_at as "scannedAt",
            scan_attestation_id as "scanAttestationId", scan_worker as "scanWorker", storage_generation as "storageGeneration",
                upload_idempotency_key as "uploadIdempotencyKey", uploaded_by::text as "uploadedBy",
                created_at as "createdAt", $3::uuid as "primaryEditorId", true as "actorRelated"
           from file_version
          where workspace_id = $1::uuid and upload_idempotency_key = $2
          for update`,
        [workspaceId, idempotencyKey, auth.userId],
      );
      if (existing.rows[0]) {
        const previous = existing.rows[0] as { workId: string; uploadedBy: string; mimeType: string; byteSize: number; contentHash: string };
        if (previous.workId !== workId || previous.uploadedBy !== auth.userId || previous.mimeType !== mimeType || Number(previous.byteSize) !== byteSize || previous.contentHash !== contentHash) {
          throw new ApiError('IDEMPOTENCY_KEY_REUSED', 409);
        }
        return { file: safeFileProjection(existing.rows[0] as never, true), idempotent: true };
      }

      if (operationId) {
        const operation = await client.query<{ id: string; inputFileVersionId: string | null; outputFileVersionId: string | null }>(
          `select po.id::text as id, po.input_file_version_id::text as "inputFileVersionId",
                  po.output_file_version_id::text as "outputFileVersionId"
             from project_operation po
             join project_service ps on ps.id = po.project_service_id
             join project p on p.id = ps.project_id
            where po.id = $1::uuid and p.id = $2::uuid and p.workspace_id = $3::uuid
            for update of po`,
          [operationId, work.projectId, workspaceId],
        );
        const operationRow = operation.rows[0];
        if (!operationRow) throw new ApiError('OPERATION_NOT_FOUND', 404);
        const currentFile = slot === 'input' ? operationRow.inputFileVersionId : operationRow.outputFileVersionId;
        if (currentFile) throw new ApiError('FILE_SLOT_ALREADY_ASSIGNED', 409);
      }

      const fileId = randomUUID();
      const storageKey = `quarantine/${workspaceId}/${fileId}`;
      const inserted = await client.query<Record<string, unknown>>(
        `insert into file_version
           (id, workspace_id, work_id, uploaded_by, storage_key, original_name, mime_type, byte_size,
            content_hash, declared_mime_type, detected_mime_type, magic_bytes_valid, scan_status, data_class,
            storage_state, storage_available, scan_reason, upload_idempotency_key)
         values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $7, $10, $11, 'pending', $12::data_class,
                 'quarantined', false, 'AWAITING_TRUSTED_SCAN', $13)
         returning id::text as id, work_id::text as "workId", workspace_id::text as "workspaceId",
                   original_name as "originalName", mime_type as "mimeType", byte_size as "byteSize",
                   content_hash as "contentHash", declared_mime_type as "declaredMimeType",
                   detected_mime_type as "detectedMimeType", magic_bytes_valid as "magicBytesValid",
                   scan_status as "scanStatus", storage_state as "storageState",
                   storage_available as "storageAvailable", scan_reason as "scanReason", scanned_at as "scannedAt",
                   scan_attestation_id as "scanAttestationId", scan_worker as "scanWorker", storage_generation as "storageGeneration",
                   upload_idempotency_key as "uploadIdempotencyKey", uploaded_by::text as "uploadedBy",
                   created_at as "createdAt", $4::uuid as "primaryEditorId", true as "actorRelated"`,
        [fileId, workspaceId, workId, auth.userId, storageKey, originalName, mimeType, byteSize, contentHash, detectedMimeType, magicBytesValid, dataClass, idempotencyKey],
      );
      const file = inserted.rows[0]!;
      if (operationId) {
        const column = slot === 'input' ? 'input_file_version_id' : 'output_file_version_id';
        await client.query(
          `update project_operation set ${column} = $1::uuid, version = version + 1, updated_at = now()
             where id = $2::uuid and ${column} is null`,
          [fileId, operationId],
        );
      }
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'file_version.created', 'file_version', $3::uuid,
                true, 'FILE_UPLOADED_TO_QUARANTINE', $4::text[], $5, null, 1, $6::jsonb)`,
        [workspaceId, auth.userId, fileId, ['originalName', 'mimeType', 'byteSize', 'contentHash', 'detectedMimeType', 'magicBytesValid', 'scanStatus', 'storageState'], correlationId(request), JSON.stringify({ workId, operationId, slot, scanStatus: 'pending', storageState: 'quarantined', detectedMimeType, magicBytesValid })],
      );
      return { file: safeFileProjection(file as never, true), idempotent: false };
    });
    return Response.json(result, { status: result.idempotent ? 200 : 201 });
  });
}

