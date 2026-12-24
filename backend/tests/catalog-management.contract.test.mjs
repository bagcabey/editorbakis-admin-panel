import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');

function expectMatch(source, pattern, label) {
  assert.match(source, pattern, `EKSİK: ${label}`);
}

test('hizmet kataloğu yeni yönetim panelinde admin CRUD, durum, sürüm ve RLS zincirine bağlıdır', async () => {
  const [migration, listRoute, itemRoute, panel, panelApp, postgres, migrate, verifier] = await Promise.all([
    readFile(join(backendDirectory, '030_catalog_management.sql'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/admin/catalog/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/admin/catalog/[catalogId]/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/panel/screens/yonetim.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/panel/panel-app.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'tests/postgres.integration.mjs'), 'utf8'),
    readFile(join(backendDirectory, 'scripts/migrate.mjs'), 'utf8'),
    readFile(join(backendDirectory, 'scripts/verify-production.mjs'), 'utf8'),
  ]);

  for (const marker of [
    /catalog_status/u, /version/u, /updated_by/u, /archived_at/u, /enable\s+row\s+level\s+security/iu,
    /manager_insert/u, /manager_update/u, /array\s*\[\s*['"]admin['"]::workspace_role\s*,\s*['"]lead_editor['"]::workspace_role/u,
  ]) expectMatch(migration, marker, `katalog migration işaretçisi ${marker}`);
  expectMatch(listRoute, /export\s+async\s+function\s+GET[\s\S]*?export\s+async\s+function\s+POST/u, 'katalog listeleme ve oluşturma uçları');
  expectMatch(listRoute, /requireRole\([\s\S]*?['"]admin['"]/u, 'katalog yazma yetkisi');
  expectMatch(listRoute, /auditSql[\s\S]*?append_event/u, 'katalog audit kaydı');
  expectMatch(itemRoute, /requireVersion[\s\S]*?VERSION_CONFLICT[\s\S]*?status/u, 'katalog sürüm ve durum güncellemesi');
  expectMatch(itemRoute, /catalog\.item\.updated/u, 'katalog güncelleme audit olayı');

  const services = panel.slice(panel.indexOf('function EditDialog'), panel.indexOf('function AuthorsTab()'));
  expectMatch(panelApp, /admin:\s*\[[\s\S]*?view:\s*['"]yonetim['"]/u, 'katalog yönetim menüsü admin rolünde');
  assert.doesNotMatch(panelApp, /lead_editor:\s*\[[\s\S]*?view:\s*['"]yonetim['"]/u);
  assert.doesNotMatch(panelApp, /editor:\s*\[[\s\S]*?view:\s*['"]yonetim['"]/u);
  expectMatch(panel, /me\.role\s*!==\s*['"]admin['"][\s\S]*?Yönetim ekranına erişim yetkin yok/u, 'yönetim ekranı admin dışını reddediyor');
  expectMatch(services, /useApi<\{\s*items:\s*CatalogItem\[\]\s*\}>\(\s*['"]\/api\/admin\/catalog['"]\s*\)/u, 'katalog listesi yeni panel API rotasını kullanıyor');
  expectMatch(services, /api\(\s*['"]\/api\/admin\/catalog['"]\s*,\s*['"]POST['"]\s*,\s*\{[\s\S]*?code[\s\S]*?name[\s\S]*?domain[\s\S]*?description/u, 'yeni hizmet formu yönetici API payloadı');
  expectMatch(services, /api(?:<[^>]+>)?\(\s*`\/api\/admin\/catalog\/\$\{item\.id\}`\s*,\s*['"]PATCH['"]\s*,\s*\{[\s\S]*?version:\s*item\.version[\s\S]*?status:\s*active\s*\?\s*['"]active['"]\s*:\s*['"]inactive['"]/u, 'hizmet durum değişimi sürümle gönderiliyor');
  expectMatch(services, /<SectionState\s+loading=\{state\.loading\}\s+error=\{state\.error\}\s+reload=\{state\.reload\}/u, 'katalog yükleniyor/hata/yenileme durumu');
  expectMatch(services, /state\.data\.items\.length\s*\?\s*state\.data\.items\.map/u, 'katalog dolu ve boş durum ayrımı');
  expectMatch(services, /Henüz hizmet kaydı yok/u, 'katalog boş durumu');
  expectMatch(services, /Yeni hizmet/u, 'yönetici yeni hizmet eylemi');
  expectMatch(services, /Devre dışı|Arşivde/u, 'katalog etkinlik ve arşiv durumu etiketi');
  expectMatch(services, /version:\s*item\.version/u, 'katalog formu güncel sürümü taşıyor');

  for (const manifest of [postgres, migrate, verifier]) expectMatch(manifest, /030_catalog_management\.sql/u, '030 migration zincire bağlı');
});
