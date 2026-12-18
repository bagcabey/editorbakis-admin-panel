import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');

test('hizmet kataloğu yönetim sözleşmesi: yönetici CRUD, yaşam döngüsü, sürüm ve RLS zinciri mevcut', async () => {
  const [migration, listRoute, itemRoute, frontend, postgres, migrate, verifier] = await Promise.all([
    readFile(join(backendDirectory, '030_catalog_management.sql'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/admin/catalog/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/admin/catalog/[catalogId]/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/workspace-app.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'tests/postgres.integration.mjs'), 'utf8'),
    readFile(join(backendDirectory, 'scripts/migrate.mjs'), 'utf8'),
    readFile(join(backendDirectory, 'scripts/verify-production.mjs'), 'utf8'),
  ]);
  for (const marker of ['catalog_status', 'version', 'updated_by', 'archived_at', 'enable row level security', 'manager_insert', 'manager_update', "array['admin'::workspace_role, 'lead_editor'::workspace_role]"]) {
    assert.match(migration, new RegExp(marker.replace(/[()[\].]/gu, '\\$&'), 'u'), `migration: ${marker}`);
  }
  assert.match(listRoute, /export async function GET/u);
  assert.match(listRoute, /export async function POST/u);
  assert.match(listRoute, /CATALOG_MANAGER/u);
  assert.match(listRoute, /append_event/u);
  assert.match(itemRoute, /requireVersion/u);
  assert.match(itemRoute, /VERSION_CONFLICT/u);
  assert.match(itemRoute, /status/u);
  assert.match(itemRoute, /catalog.item.updated/u);
  assert.match(frontend, /Hizmet kataloğu/u);
  assert.match(frontend, /viewFromLocation[\s\S]*'catalog'/u, 'catalog URL view whitelist');
  assert.match(frontend, /isCatalogManager[\s\S]*manager && showForm/u, 'mutation form must be manager-only');
  assert.match(frontend, /Salt okunur görünüm/u, 'editor read-only state');
  assert.match(frontend, /ResourceState loading=\{loading\} error=\{error\}/u, 'loading/error state');
  assert.match(frontend, /<Empty title="Katalog kalemi yok"/u, 'empty state');
  assert.match(frontend, /Yeni katalog kalemi/u);
  assert.match(frontend, /Pasifleştir/u);
  assert.match(frontend, /Arşivle/u);
  assert.match(frontend, /Sürüm/u);
  for (const manifest of [postgres, migrate, verifier]) assert.match(manifest, /030_catalog_management\.sql/u);
});
