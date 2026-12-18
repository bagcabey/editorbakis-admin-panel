import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const read = (relativePath) => readFile(join(process.cwd(), relativePath), 'utf8');

test('work-file upload classes are all rejected before parsing, storage, or audit', async () => {
  const [collection, detail, download, scan, helper] = await Promise.all([
    read('src/app/api/works/[workId]/files/route.ts'),
    read('src/app/api/works/[workId]/files/[fileVersionId]/route.ts'),
    read('src/app/api/works/[workId]/files/[fileVersionId]/download/route.ts'),
    read('src/app/api/works/[workId]/files/[fileVersionId]/scan/route.ts'),
    read('src/app/api/works/_editorial.ts'),
  ]);

  assert.match(helper, /export function rejectWorkFileScope\(\): never/u);
  assert.match(helper, /WORK_FILE_SCOPE_FORBIDDEN/u);
  for (const source of [collection, detail, download, scan]) {
    assert.match(source, /withAuthenticatedRequest/u);
    assert.match(source, /rejectWorkFileScope/u);
    assert.doesNotMatch(source, /request\.formData\(\)|insert into file_version|update file_version|file_version\.created|file_version\.scanned/u);
  }

  // No dataClass parser or allow-list remains: internal, manuscript,
  // student_sensitive, private_note, and finance all hit the same 403 gate.
  assert.doesNotMatch(collection, /dataClass|manuscript|internal|student_sensitive|private_note|finance/iu);
  assert.doesNotMatch(scan, /x-editorbakis-scan-attestation|parseScanAttestation|createHmac/u);
  assert.doesNotMatch(download, /storageKey|new URL\(/u);
});

test('personal and institutional documents remain isolated under /api/documents', async () => {
  const [documents, download] = await Promise.all([
    read('src/app/api/documents/route.ts'),
    read('src/app/api/documents/[documentId]/download/route.ts'),
  ]);

  assert.match(documents, /DOCUMENT_KINDS = new Set\(\['personal', 'finance', 'general'\]\)/u);
  assert.match(documents, /insert into public\.private_document/u);
  assert.match(documents, /private_document\.created/u);
  assert.match(documents, /documentKind/u);
  assert.match(download, /from public\.private_document/u);
  assert.match(download, /DOCUMENT_SCAN_REQUIRED|DOCUMENT_STORAGE_UNAVAILABLE/u);
  assert.doesNotMatch(documents, /insert into file_version|works\/\[workId\]\/files/u);
  assert.doesNotMatch(download, /file_version|works\/\[workId\]\/files/u);
});

test('document byte validation remains available without reopening work files', async () => {
  const helper = await read('src/app/api/works/_editorial.ts');
  assert.match(helper, /application\/pdf/u);
  assert.match(helper, /application\/msword/u);
  assert.match(helper, /application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/u);
  assert.match(helper, /FILE_MAGIC_MISMATCH/u);
  assert.match(helper, /createHash\('sha256'\)/u);
});
