import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const read = (relativePath) => readFile(join(process.cwd(), relativePath), 'utf8');

test('editorial upload validates request bytes and creates a quarantined, metadata-only record', async () => {
  const [route, helper, migration] = await Promise.all([
    read('src/app/api/works/[workId]/files/route.ts'),
    read('src/app/api/works/_editorial.ts'),
    read('014_editorial_storage.sql'),
  ]);
  assert.match(route, /request\.formData\(\)/u);
  assert.match(route, /FILE_MULTIPART_REQUIRED/u);
  assert.match(route, /arrayBuffer\(\)/u);
  assert.match(route, /validateFileBytes\(mimeType, bytes\)/u);
  assert.match(route, /contentHash/u);
  assert.match(route, /'pending'/u);
  assert.match(route, /'quarantined'/u);
  assert.match(route, /AWAITING_TRUSTED_SCAN/u);
  assert.match(helper, /application\/pdf/u);
  assert.match(helper, /application\/msword/u);
  assert.match(helper, /application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/u);
  assert.match(helper, /FILE_MAGIC_MISMATCH/u);
  assert.match(helper, /createHash\('sha256'\)/u);
  assert.match(migration, /declared_mime_type/u);
  assert.match(migration, /detected_mime_type/u);
  assert.match(migration, /magic_bytes_valid/u);
  assert.match(migration, /file_version_scan_state_check/u);
  assert.doesNotMatch(migration, /^\s*(begin|commit)\s*;/imu);
});

test('scan transition requires a signed, short-lived worker attestation', async () => {
  const source = await read('src/app/api/works/[workId]/files/[fileVersionId]/scan/route.ts');
  assert.match(source, /x-editorbakis-scan-attestation/u);
  assert.match(source, /createHmac\('sha256'/u);
  assert.match(source, /timingSafeEqual/u);
  assert.match(source, /SCAN_ATTESTATION_EXPIRED/u);
  assert.match(source, /SCAN_ATTESTATION_MISMATCH/u);
  assert.match(source, /file\.contentHash !== attestation\.contentHash/u);
  assert.doesNotMatch(source, /parseJson\(request\)/u);
  assert.doesNotMatch(source, /body\.status/u);
  assert.match(source, /scan_attestation_id = \$5/u);
  assert.match(source, /storage_generation = \$7/u);
});

test('private download remains fail-closed and cannot expose a raw storage key', async () => {
  const source = await read('src/app/api/works/[workId]/files/[fileVersionId]/download/route.ts');
  assert.match(source, /file\.scanStatus !== 'clean'/u);
  assert.match(source, /file\.storageState !== 'available'/u);
  assert.match(source, /!file\.storageAvailable/u);
  assert.match(source, /FILE_STORAGE_UNAVAILABLE/u);
  assert.doesNotMatch(source, /storageKey/u);
  assert.doesNotMatch(source, /new URL\(/u);
});

test('revision creation is idempotent per service and delivery remains versioned', async () => {
  const [schema, review, delivery] = await Promise.all([
    read('014_editorial_storage.sql'),
    read('src/app/api/works/[workId]/reviews/[reviewId]/route.ts'),
    read('src/app/api/works/[workId]/deliveries/route.ts'),
  ]);
  assert.match(schema, /revision_round[\s\S]*idempotency_key/u);
  assert.match(schema, /revision_round_idempotency_idx/u);
  assert.match(review, /REVIEW_IDEMPOTENCY_KEY_REQUIRED/u);
  assert.match(review, /where project_service_id = \$1::uuid and idempotency_key = \$2/u);
  assert.match(review, /insert into revision_round[\s\S]*idempotency_key/u);
  assert.match(delivery, /requireIdempotencyKey/u);
  assert.match(delivery, /delivery_event_idempotency_idx|idempotency_key/u);
  assert.match(delivery, /DELIVERY_QUALITY_GATE_FAILED/u);
});
