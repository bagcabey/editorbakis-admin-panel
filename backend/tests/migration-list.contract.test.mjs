import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

const onDisk = (await readdir(process.cwd())).filter((name) => /^\d{3}_.+\.sql$/u.test(name)).sort();

for (const path of ['scripts/migrate.mjs', 'scripts/verify-production.mjs', 'tests/postgres.integration.mjs', 'tests/release-smoke.mjs']) {
  test(`${path} klasördeki her migration dosyasını bilir`, async () => {
    const source = await readFile(join(process.cwd(), path), 'utf8');
    const missing = onDisk.filter((name) => !source.includes(`'${name}'`));
    assert.deepEqual(missing, [], 'Listede olmayan migration hiç uygulanmaz');
  });
}
