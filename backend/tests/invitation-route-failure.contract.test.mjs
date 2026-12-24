import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const normalize = (source) => source.replaceAll(/\r\n?/gu, '\n');
const read = (relativePath) => readFile(join(backendDirectory, relativePath), 'utf8').then(normalize);

test('davet release sırası eksikse ham SQL yerine güvenli migration hatası döner', async () => {
  const [utils, frontend] = await Promise.all([
    read('src/api-utils.ts'),
    read('src/app/panel/api.ts'),
  ]);
  assert.match(utils, /DATABASE_MIGRATION_REQUIRED/u);
  assert.match(utils, /42703/u);
  assert.match(utils, /42P01/u);
  assert.match(utils, /42704/u);
  assert.match(frontend, /DATABASE_MIGRATION_REQUIRED/u);
  assert.match(frontend, /Bu bölüm veritabanı güncellenince açılacak\./u);
});
