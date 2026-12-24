import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

const source = (path) => readFile(join(process.cwd(), path), 'utf8');

test('Ayarlar kişisel tercihleri ve izin isteklerini kayıt sürümüyle kaydeder', async () => {
  const settings = await source('src/app/panel/screens/ayarlar.tsx');
  assert.match(settings, /\/api\/notifications\/preferences/u);
  assert.match(settings, /version: value\.version/u);
  assert.match(settings, /'PATCH', \{ version: confirm\.request\.version/u);
});

test('belge rotası indirme iznini her kayıt için sunucuda hesaplar', async () => {
  const documents = await source('src/app/api/documents/route.ts');
  assert.match(documents, /withDownloadPolicy\(row/u);
  assert.match(documents, /download: \{ available, href: `\/api\/documents\/\$\{String\(row\.id\)\}\/download` \}/u);
});
