import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const migrationName = '005_invitation_delivery.sql';

test('005 davet teslimatı migrationı tüm release kayıtlarına bağlıdır', async () => {
  const [runner, verifier, postgresGate, readme] = await Promise.all([
    readFile(join(backendDirectory, 'scripts', 'migrate.mjs'), 'utf8'),
    readFile(join(backendDirectory, 'scripts', 'verify-production.mjs'), 'utf8'),
    readFile(join(testsDirectory, 'postgres.integration.mjs'), 'utf8'),
    readFile(join(backendDirectory, 'README.md'), 'utf8'),
  ]);

  for (const [label, source] of [
    ['migration runner', runner],
    ['production verifier', verifier],
    ['PostgreSQL release gate', postgresGate],
    ['release documentation', readme],
  ]) {
    assert.match(source, new RegExp(migrationName.replace('.', '\\.'), 'u'), `${label}: ${migrationName} kaydı eksik`);
  }

  assert.match(runner, /004_identity_profiles\.sql',\s+'005_invitation_delivery\.sql'/u);
  assert.match(verifier, /004_identity_profiles\.sql',\s+'005_invitation_delivery\.sql'/u);
  assert.match(postgresGate, /004_identity_profiles\.sql',\s+'005_invitation_delivery\.sql'/u);
});
