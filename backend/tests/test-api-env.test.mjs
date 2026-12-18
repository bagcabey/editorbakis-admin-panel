import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTestApiEnvironment, resolveTestApplicationDatabaseUrl, resolveTestTrustedDatabaseUrl } from './helpers/test-api-env.mjs';

test('test API env prefixed veya standart application DB URL’sini çözer', () => {
  assert.equal(resolveTestApplicationDatabaseUrl({ EDITORBAKIS_DATABASE_URL: 'prefixed', DATABASE_URL: 'standard' }), 'prefixed');
  assert.equal(resolveTestApplicationDatabaseUrl({ DATABASE_URL: 'standard' }), 'standard');
});

test('test API env explicit trusted URL önceliğini korur', () => {
  const applicationUrl = 'postgresql://app:test@localhost:5432/editorbakis';
  const trustedUrl = 'postgresql://trusted:test@localhost:5432/editorbakis';
  assert.equal(resolveTestTrustedDatabaseUrl(applicationUrl, { EDITORBAKIS_TRUSTED_DATABASE_URL: trustedUrl }), trustedUrl);
});

test('test API env Neon unpooled trusted URL fallbackını kullanır', () => {
  const applicationUrl = 'postgresql://app:test@localhost:5432/editorbakis';
  const trustedUrl = 'postgresql://trusted:test@localhost:5432/editorbakis?sslmode=require';
  assert.equal(resolveTestTrustedDatabaseUrl(applicationUrl, { DATABASE_URL_UNPOOLED: trustedUrl }), trustedUrl);
});

test('tek DB URL ile başlatılan local API için ayrı trusted test bağlantısı üretir', () => {
  const applicationUrl = 'postgresql://postgres@127.0.0.1:55432/editorbakis_release_test?sslmode=disable';
  const env = buildTestApiEnvironment(applicationUrl, { env: {}, dataEncryptionKey: 'test-key', appOrigin: 'http://127.0.0.1:4175' });
  assert.equal(env.EDITORBAKIS_DATABASE_URL, applicationUrl);
  assert.equal(env.DATABASE_URL, applicationUrl);
  assert.notEqual(env.EDITORBAKIS_TRUSTED_DATABASE_URL, applicationUrl);
  assert.match(env.EDITORBAKIS_TRUSTED_DATABASE_URL, /application_name=editorbakis-test-trusted/u);
  assert.equal(env.EDITORBAKIS_DATA_ENCRYPTION_KEY, 'test-key');
  assert.equal(env.EDITORBAKIS_APP_ORIGIN, 'http://127.0.0.1:4175');
  assert.equal(env.EDITORBAKIS_PUBLIC_URL, 'http://127.0.0.1:4175');
});
