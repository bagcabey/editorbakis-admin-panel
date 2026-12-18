import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertSameOrigin, CsrfError } from '../dist/security/csrf.js';

const TEST_ORIGIN = 'http://local.test';

test('CSRF konfigürasyonu yoksa state-changing istek fail-closed reddedilir', () => {
  const previousAppOrigin = process.env.EDITORBAKIS_APP_ORIGIN;
  const previousPublicUrl = process.env.EDITORBAKIS_PUBLIC_URL;
  try {
    delete process.env.EDITORBAKIS_APP_ORIGIN;
    delete process.env.EDITORBAKIS_PUBLIC_URL;
    assert.throws(
      () => assertSameOrigin(new Request(`${TEST_ORIGIN}/api/profile`, { method: 'PATCH', headers: { origin: TEST_ORIGIN } })),
      (error) => error instanceof CsrfError && error.code === 'CSRF_ORIGIN_NOT_CONFIGURED',
    );
  } finally {
    if (previousAppOrigin === undefined) delete process.env.EDITORBAKIS_APP_ORIGIN;
    else process.env.EDITORBAKIS_APP_ORIGIN = previousAppOrigin;
    if (previousPublicUrl === undefined) delete process.env.EDITORBAKIS_PUBLIC_URL;
    else process.env.EDITORBAKIS_PUBLIC_URL = previousPublicUrl;
  }
});

test('CSRF doğru origin ile profil/atölye mutation isteğini kabul eder', () => {
  const previousAppOrigin = process.env.EDITORBAKIS_APP_ORIGIN;
  try {
    process.env.EDITORBAKIS_APP_ORIGIN = TEST_ORIGIN;
    assert.doesNotThrow(() => assertSameOrigin(new Request(`${TEST_ORIGIN}/api/workshops`, {
      method: 'POST',
      headers: { origin: TEST_ORIGIN },
    })));
  } finally {
    if (previousAppOrigin === undefined) delete process.env.EDITORBAKIS_APP_ORIGIN;
    else process.env.EDITORBAKIS_APP_ORIGIN = previousAppOrigin;
  }
});
