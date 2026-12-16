import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isInvitationDeliveryPersistenceError } from '../dist/app/api/team/invitations/route.js';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');

test('davet teslimatı şema/rol arızası INTERNAL_ERROR yerine sınıflandırılmış 503 olur', async () => {
  const [route, migration, verifier] = await Promise.all([
    readFile(join(backendDirectory, 'src', 'app', 'api', 'team', 'invitations', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, '005_invitation_delivery.sql'), 'utf8'),
    readFile(join(backendDirectory, 'scripts', 'verify-production.mjs'), 'utf8'),
  ]);

  for (const code of ['42P01', '42703', '42704', '42501']) {
    assert.equal(isInvitationDeliveryPersistenceError({ code }), true, `${code} dependency failure olarak sınıflandırılmalı`);
  }
  assert.equal(isInvitationDeliveryPersistenceError({ code: '23505' }), false);
  assert.equal(isInvitationDeliveryPersistenceError(new Error('SMTP EAUTH')), false);

  assert.match(route, /INVITATION_DELIVERY_UNAVAILABLE/u);
  assert.match(route, /status: 503/u);
  assert.match(route, /delivery_status = 'failed'/u);
  assert.match(route, /delivery_status = 'sent'/u);
  assert.match(migration, /delivery_status/u);
  assert.match(migration, /delivery_attempts/u);
  assert.match(migration, /provider_message_id/u);
  assert.match(migration, /updated_at/u);
  assert.match(verifier, /INVITATION_DELIVERY_SCHEMA_MISSING/u);

  const insertPosition = route.indexOf('insert into workspace_invitation');
  const sendPosition = route.indexOf('delivery = await sendInvitationEmail');
  const sentUpdatePosition = route.indexOf("delivery_status = 'sent'");
  assert.ok(insertPosition >= 0 && insertPosition < sendPosition && sendPosition < sentUpdatePosition, 'SMTP DB transactionının dışında çalışmalı');
});
