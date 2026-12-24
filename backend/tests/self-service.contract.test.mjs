import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { validateFileBytes } from '../dist/app/api/works/_editorial.js';

const backendDirectory = join(fileURLToPath(new URL('.', import.meta.url)), '..');

async function source(relativePath) {
  return readFile(join(backendDirectory, relativePath), 'utf8');
}

function expectMatch(sourceText, pattern, label) {
  assert.match(sourceText, pattern, `EKSİK: ${label}`);
}

test('self-service migration disjoint, private and quarantine-first kalır', async () => {
  const migration = await source('024_self_service_finance_documents_leave.sql');
  for (const marker of [
    /create\s+table\s+if\s+not\s+exists\s+public\.earnings_record/iu,
    /create\s+table\s+if\s+not\s+exists\s+public\.private_document/iu,
    /create\s+table\s+if\s+not\s+exists\s+public\.editor_leave_request/iu,
    /earnings_record_app_private_read/u, /private_document_app_private_read/u, /editor_leave_request_app_private_read/u,
    /array\s*\[\s*['"]admin['"]::workspace_role\s*\]/u, /scan_status\s*=\s*['"]pending['"]/u,
    /storage_state\s*=\s*['"]quarantined['"]/u, /upload_idempotency_key/u, /check\s*\(\s*net_amount\s*=\s*gross_amount\s*-\s*tax_amount\s*\)/u,
  ]) expectMatch(migration, marker, `migration işaretçisi ${marker}`);
  assert.doesNotMatch(migration, /document_data|public_url|signed_url/iu);
});

test('document route mevcut byte/mime doğrulamasını kullanır ve private storageı aşmaz', async () => {
  const route = await source('src/app/api/documents/route.ts');
  const download = await source('src/app/api/documents/[documentId]/download/route.ts');
  expectMatch(route, /validateFileBytes/u, 'document byte/mime doğrulaması');
  expectMatch(route, /requireIdempotencyKey/u, 'document upload idempotency anahtarı');
  expectMatch(route, /upload\.idempotencyKey/u, 'upload idempotency kaydı');
  expectMatch(route, /AWAITING_TRUSTED_SCAN/u, 'tarama tamamlanmadan indirme kapalı');
  expectMatch(route, /private_document/u, 'private document kaydı');
  expectMatch(download, /hasRole\(auth, workspaceId,\s*\[['"]admin['"]\]\)/u, 'document download yönetici/sahiplik rolü');
  expectMatch(download, /DOCUMENT_SCAN_REQUIRED/u, 'tarama şartı');
  expectMatch(download, /DOCUMENT_STORAGE_UNAVAILABLE/u, 'private storage hata durumu');
  assert.doesNotMatch(download, /storage_key|public_url|signed_url/iu);
});

test('self-service rotaları owner/admin scope ve optimistic concurrency sözleşmesini korur', async () => {
  const earnings = await source('src/app/api/earnings/route.ts');
  const earningPatch = await source('src/app/api/earnings/[earningId]/route.ts');
  const leave = await source('src/app/api/leave-requests/route.ts');
  const leavePatch = await source('src/app/api/leave-requests/[requestId]/route.ts');
  for (const route of [earnings, earningPatch, leave, leavePatch]) {
    expectMatch(route, /withAuthenticatedRequest/u, 'authenticated self-service route');
    expectMatch(route, /workspace_id\s*=\s*\$[0-9]+::uuid/u, 'workspace scope');
    expectMatch(route, /version/u, 'optimistic concurrency version alanı');
  }
  expectMatch(earnings, /requireRole\(auth, workspaceId,\s*\[['"]admin['"]\]\)/u, 'kazanç yönetici kapsamı');
  expectMatch(leavePatch, /LEAVE_OWNER_CANCEL_ONLY/u, 'izin sahibi iptal kuralı');
  expectMatch(leavePatch, /LEAVE_REVIEW_STATUS_INVALID/u, 'izin inceleme durum kuralı');
  expectMatch(leave, /LEAVE_DATE_CONFLICT/u, 'izin tarih çakışması');
});

test('yeni panel kazanç, profil ve izin modüllerini bağlar; dosya yükleme sunmaz', async () => {
  const panelApp = await source('src/app/panel/panel-app.tsx');
  const earnings = await source('src/app/panel/screens/kazanc.tsx');
  const settings = await source('src/app/panel/screens/ayarlar.tsx');
  const profile = await source('src/app/panel/screens/profil.tsx');
  expectMatch(panelApp, /import\s+KazancScreen\s+from\s+['"]\.\/screens\/kazanc\.js['"]/u, 'kazanç ekranı importu');
  expectMatch(panelApp, /import\s+AyarlarScreen\s+from\s+['"]\.\/screens\/ayarlar\.js['"]/u, 'ayarlar ekranı importu');
  expectMatch(panelApp, /import\s+ProfilScreen\s+from\s+['"]\.\/screens\/profil\.js['"]/u, 'profil ekranı importu');
  expectMatch(panelApp, /view\s*===\s*['"]kazanc['"][\s\S]*?<KazancScreen\s*\/>/u, 'kazanç rota bağlantısı');
  expectMatch(earnings, /useApi<MyFinance>\(\s*['"]\/api\/finance\/mine['"]\s*\)/u, 'kazanç kişisel finance APIsi');
  expectMatch(earnings, /Kazancım[\s\S]*?Henüz hak ediş kaydı yok/u, 'kazanç ekranı boş durumu');
  expectMatch(settings, /\/api\/leave-requests\?scope=mine/u, 'izin kişisel APIsi');
  expectMatch(profile, /\/api\/profile/u, 'profil kişisel APIsi');
  assert.doesNotMatch(panelApp, /SelfServicePanel/u);

  const screenFiles = await readdir(join(backendDirectory, 'src/app/panel/screens'));
  // Dosya yükleme kapalı kuruldu: panel yalnız bağlantı tutar, belge ekranı da yükleme alanı da yoktur.
  assert.deepEqual(screenFiles.filter((name) => /^(?:belge|document)/iu.test(name)), []);
  for (const name of screenFiles.filter((file) => file.endsWith('.tsx'))) {
    const screen = await source(`src/app/panel/screens/${name}`);
    assert.doesNotMatch(screen, /\/api\/documents/u, name);
    // Tek dosya alanı profil fotoğrafıdır ve yalnız görsel kabul eder.
    const fileInputs = [...screen.matchAll(/<input[^>]*type=['"]file['"][^>]*>/gu)].map((match) => match[0]);
    assert.equal(fileInputs.length, name === 'profil.tsx' ? 1 : 0, name);
    for (const input of fileInputs) assert.match(input, /accept="image\/jpeg,image\/png,image\/webp"/u, name);
  }
});

test('document upload geçerli PDF imzasını kabul eder, gövde uyuşmazlığını reddeder', () => {
  const valid = new TextEncoder().encode('%PDF-1.7\n');
  const result = validateFileBytes('application/pdf', valid);
  assert.equal(result.detectedMimeType, 'application/pdf');
  assert.throws(() => validateFileBytes('application/pdf', new TextEncoder().encode('not a pdf')), /FILE_MAGIC_MISMATCH/u);
});
