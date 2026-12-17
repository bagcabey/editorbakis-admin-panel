import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { validateFileBytes } from '../dist/app/api/works/_editorial.js';

const backendDirectory = join(fileURLToPath(new URL('.', import.meta.url)), '..');

async function source(relativePath) {
  return readFile(join(backendDirectory, relativePath), 'utf8');
}

test('self-service migration is disjoint, private, and quarantine-first', async () => {
  const migration = await source('024_self_service_finance_documents_leave.sql');
  for (const marker of [
    'create table if not exists public.earnings_record',
    'create table if not exists public.private_document',
    'create table if not exists public.editor_leave_request',
    'earnings_record_app_private_read',
    'private_document_app_private_read',
    'editor_leave_request_app_private_read',
    "array['admin'::workspace_role]",
    "scan_status = 'pending'",
    "storage_state = 'quarantined'",
    'upload_idempotency_key',
  ]) assert.match(migration, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'u'), `migration marker missing: ${marker}`);
  assert.doesNotMatch(migration, /document_data|public_url|signed_url/iu);
  assert.match(migration, /check \(net_amount = gross_amount - tax_amount\)/u);
});

test('document route uses the existing byte/mime validation and never bypasses private storage', async () => {
  const route = await source('src/app/api/documents/route.ts');
  const download = await source('src/app/api/documents/[documentId]/download/route.ts');
  assert.match(route, /validateFileBytes/u);
  assert.match(route, /requireIdempotencyKey/u);
  assert.match(route, /upload\.idempotencyKey/u);
  assert.match(route, /AWAITING_TRUSTED_SCAN/u);
  assert.match(route, /private_document/u);
  assert.match(download, /hasRole\(auth, workspaceId, \['admin'\]\)/u);
  assert.match(download, /DOCUMENT_SCAN_REQUIRED/u);
  assert.match(download, /DOCUMENT_STORAGE_UNAVAILABLE/u);
  assert.doesNotMatch(download, /storage_key|public_url|signed_url/iu);
});

test('self-service routes keep owner/admin scope and optimistic concurrency contracts', async () => {
  const earnings = await source('src/app/api/earnings/route.ts');
  const earningPatch = await source('src/app/api/earnings/[earningId]/route.ts');
  const leave = await source('src/app/api/leave-requests/route.ts');
  const leavePatch = await source('src/app/api/leave-requests/[requestId]/route.ts');
  for (const route of [earnings, earningPatch, leave, leavePatch]) {
    assert.match(route, /withAuthenticatedRequest/u);
    assert.match(route, /workspace_id = \$[0-9]+::uuid/u);
    assert.match(route, /version/u);
  }
  assert.match(earnings, /requireRole\(auth, workspaceId, \['admin'\]\)/u);
  assert.match(leavePatch, /LEAVE_OWNER_CANCEL_ONLY/u);
  assert.match(leavePatch, /LEAVE_REVIEW_STATUS_INVALID/u);
  assert.match(leave, /LEAVE_DATE_CONFLICT/u);
});

test('isolated UI exposes the three modules without changing the workspace shell', async () => {
  const page = await source('src/app/self-service/page.tsx');
  const ui = await source('src/app/self-service-panel.tsx');
  assert.match(page, /SelfServicePanel/u);
  for (const marker of ['/api/earnings', '/api/documents', '/api/leave-requests', '/api/profile', 'Hak edişlerim', 'Belgelerim', 'İzin & müsaitlik']) {
    assert.match(ui, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'u'), `UI marker missing: ${marker}`);
  }
  const shell = await source('src/app/workspace-app.tsx');
  assert.doesNotMatch(shell, /SelfServicePanel/u);
});

test('document upload accepts a valid PDF signature and rejects a mismatched body', async () => {
  const valid = new TextEncoder().encode('%PDF-1.7\n');
  const result = validateFileBytes('application/pdf', valid);
  assert.equal(result.detectedMimeType, 'application/pdf');
  assert.throws(() => validateFileBytes('application/pdf', new TextEncoder().encode('not a pdf')), /FILE_MAGIC_MISMATCH/u);
});
