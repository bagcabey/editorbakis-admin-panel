import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const migrationPath = join(testsDirectory, '..', '005_invitation_delivery.sql');

test('invitation delivery migration is additive and preserves token semantics', async () => {
  const source = await readFile(migrationPath, 'utf8');
  const normalized = source.replaceAll(/\s+/gu, ' ').toLowerCase();

  assert.match(normalized, /alter table public\.workspace_invitation/);
  for (const column of [
    'delivery_status',
    'delivery_attempts',
    'last_delivery_attempt_at',
    'provider_message_id',
    'last_delivery_error',
    'sent_at',
    'delivered_at',
    'updated_at',
  ]) {
    assert.match(normalized, new RegExp(`add column if not exists ${column}\\b`));
  }

  assert.match(normalized, /delivery_status in \('pending', 'sent', 'delivered', 'failed'\)/);
  assert.match(normalized, /delivery_attempts >= 0/);
  assert.match(normalized, /create index if not exists invitation_delivery_status_idx/);
  assert.match(normalized, /create unique index if not exists invitation_provider_message_id_uidx/);

  // The migration must not silently alter the credential-bearing token path.
  assert.doesNotMatch(normalized, /drop table|drop column|drop constraint/);
  assert.doesNotMatch(normalized, /token_hash\s*=|accepted_at\s*=\s*now\(\)|expires_at\s*=\s*now\(\)/);
});

