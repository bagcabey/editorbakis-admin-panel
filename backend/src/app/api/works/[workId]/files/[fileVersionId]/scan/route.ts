import { createHmac, timingSafeEqual } from 'node:crypto';
import { ApiError, correlationId, withAuthenticatedRequest } from '../../../../../../../api-utils.js';
import { withTransaction } from '../../../../../../../db.js';
import { hasRole } from '../../../../../../../auth.js';
import { assertRelated, loadFileAccess, requireBoundedText, requireSha256, requireUuid } from '../../../../_editorial.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ workId: string; fileVersionId: string }> };

type ScanAttestation = {
  version: 1;
  fileVersionId: string;
  workId: string;
  contentHash: string;
  status: 'clean' | 'rejected';
  storageAvailable: boolean;
  storageGeneration: string | null;
  detectedMimeType: string;
  magicBytesValid: boolean;
  reason: string | null;
  worker: string;
  issuedAt: string;
  nonce: string;
};

function equalBytes(left: Buffer, right: Buffer): boolean {
  return left.length === right.length && timingSafeEqual(left, right);
}

function parseScanAttestation(request: Request, workId: string, fileVersionId: string): ScanAttestation {
  const secret = process.env.EDITORBAKIS_SCAN_WORKER_SECRET ?? '';
  const header = request.headers.get('x-editorbakis-scan-attestation') ?? '';
  const [encodedPayload, suppliedSignature, extra] = header.split('.');
  if (!secret || !encodedPayload || !suppliedSignature || extra) throw new ApiError('SCAN_WORKER_NOT_AUTHORIZED', 403);
  let payload: string;
  let parsed: unknown;
  try {
    payload = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    parsed = JSON.parse(payload);
  } catch {
    throw new ApiError('SCAN_ATTESTATION_INVALID', 403);
  }
  const expectedSignature = createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  if (!equalBytes(Buffer.from(expectedSignature), Buffer.from(suppliedSignature))) throw new ApiError('SCAN_ATTESTATION_INVALID', 403);
  if (!parsed || typeof parsed !== 'object') throw new ApiError('SCAN_ATTESTATION_INVALID', 403);
  const value = parsed as Record<string, unknown>;
  if (value.version !== 1 || value.fileVersionId !== fileVersionId || value.workId !== workId) throw new ApiError('SCAN_ATTESTATION_INVALID', 403);
  if (value.status !== 'clean' && value.status !== 'rejected') throw new ApiError('SCAN_ATTESTATION_INVALID', 403);
  if (typeof value.contentHash !== 'string') throw new ApiError('SCAN_ATTESTATION_INVALID', 403);
  const contentHash = requireSha256(value.contentHash);
  if (typeof value.detectedMimeType !== 'string' || typeof value.magicBytesValid !== 'boolean') throw new ApiError('SCAN_ATTESTATION_INVALID', 403);
  if (typeof value.storageAvailable !== 'boolean') throw new ApiError('SCAN_ATTESTATION_INVALID', 403);
  if (value.status === 'clean' && (value.storageAvailable !== true || typeof value.storageGeneration !== 'string' || value.storageGeneration.trim().length < 1)) {
    throw new ApiError('SCAN_ATTESTATION_INVALID', 403);
  }
  if (value.status === 'rejected' && value.storageAvailable !== false) throw new ApiError('SCAN_ATTESTATION_INVALID', 403);
  if (typeof value.issuedAt !== 'string' || !Number.isFinite(Date.parse(value.issuedAt)) || Math.abs(Date.now() - Date.parse(value.issuedAt)) > 5 * 60 * 1000) throw new ApiError('SCAN_ATTESTATION_EXPIRED', 403);
  const worker = requireBoundedText(value.worker, 'SCAN_WORKER_INVALID', 1, 80);
  const nonce = requireBoundedText(value.nonce, 'SCAN_ATTESTATION_NONCE_INVALID', 16, 160);
  const reason = value.reason === undefined || value.reason === null || value.reason === '' ? null : requireBoundedText(value.reason, 'SCAN_REASON_INVALID', 1, 1000);
  return {
    version: 1,
    fileVersionId,
    workId,
    contentHash,
    status: value.status,
    storageAvailable: value.storageAvailable,
    storageGeneration: value.storageGeneration === null || value.storageGeneration === undefined ? null : requireBoundedText(value.storageGeneration, 'SCAN_STORAGE_GENERATION_INVALID', 1, 240),
    detectedMimeType: value.detectedMimeType,
    magicBytesValid: value.magicBytesValid,
    reason,
    worker,
    issuedAt: value.issuedAt,
    nonce,
  };
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    if (!hasRole(auth, workspaceId, ['lead_editor', 'admin'])) throw new ApiError('INSUFFICIENT_ROLE', 403);
    const params = await context.params;
    const workId = requireUuid(params.workId, 'WORK_ID_INVALID');
    const fileVersionId = requireUuid(params.fileVersionId, 'FILE_ID_INVALID');
    const attestation = parseScanAttestation(request, workId, fileVersionId);

    const updated = await withTransaction(async (client) => {
      const file = await loadFileAccess(client, workId, fileVersionId, workspaceId, auth.userId, true);
      assertRelated(file, auth.userId, true);
      if (file.scanStatus !== 'pending' && !(file.scanStatus === attestation.status && file.scanAttestationId === attestation.nonce)) {
        throw new ApiError('FILE_SCAN_ALREADY_FINAL', 409);
      }
      if (file.scanStatus !== 'pending') return file;
      if (file.contentHash !== attestation.contentHash || file.detectedMimeType !== attestation.detectedMimeType || file.magicBytesValid !== attestation.magicBytesValid) throw new ApiError('SCAN_ATTESTATION_MISMATCH', 409);
      if (attestation.status === 'clean' && (!file.magicBytesValid || file.detectedMimeType !== file.mimeType)) throw new ApiError('FILE_MAGIC_MISMATCH', 409);
      const storageState = attestation.status === 'clean' ? 'available' : 'rejected';
      const result = await client.query<{ id: string; scanStatus: string; storageState: string; storageAvailable: boolean; scannedAt: string }>(
        `update file_version
            set scan_status = $1,
                storage_state = $2,
                storage_available = $3,
                scan_reason = $4,
                scanned_at = now(),
                scan_attestation_id = $5,
                scan_worker = $6,
                storage_generation = $7
          where id = $8::uuid and work_id = $9::uuid and workspace_id = $10::uuid and scan_status = 'pending'
          returning id::text as id, scan_status as "scanStatus", storage_state as "storageState",
                    storage_available as "storageAvailable", scanned_at as "scannedAt"`,
        [attestation.status, storageState, attestation.storageAvailable, attestation.reason, attestation.nonce, attestation.worker, attestation.storageGeneration, fileVersionId, workId, workspaceId],
      );
      if (result.rowCount !== 1) {
        throw new ApiError('FILE_SCAN_ALREADY_FINAL', 409);
      }
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'file_version.scanned', 'file_version', $3::uuid,
                true, $4, $5::text[], $6, null, null, $7::jsonb)`,
        [workspaceId, auth.userId, fileVersionId, attestation.status === 'clean' ? 'FILE_SCAN_CLEAN' : 'FILE_SCAN_REJECTED', ['scanStatus', 'storageState', 'storageAvailable', 'scanReason', 'scanAttestationId'], correlationId(request), JSON.stringify({ scanStatus: attestation.status, storageState, storageAvailable: attestation.storageAvailable, worker: attestation.worker })],
      );
      return result.rows[0];
    });
    return Response.json({ file: updated });
  });
}

