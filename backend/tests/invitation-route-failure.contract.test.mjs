import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');

test('davet release sırası eksikse ham SQL yerine güvenli migration hatası döner', async () => {
  const [utils, frontend] = await Promise.all([
    readFile(join(backendDirectory, 'src', 'api-utils.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'workspace-app.tsx'), 'utf8'),
  ]);
  assert.match(utils, /DATABASE_MIGRATION_REQUIRED/u);
  assert.match(utils, /42703/u);
  assert.match(utils, /42P01/u);
  assert.match(utils, /42704/u);
  assert.match(frontend, /DATABASE_MIGRATION_REQUIRED/u);
});
