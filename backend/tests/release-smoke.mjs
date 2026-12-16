import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const baseValue = process.env.EDITORBAKIS_SMOKE_URL?.trim();
const taskId = process.env.EDITORBAKIS_SMOKE_TASK_ID?.trim();
const bearerToken = process.env.EDITORBAKIS_SMOKE_BEARER_TOKEN;
const requireAuthenticatedSmoke = process.env.EDITORBAKIS_REQUIRE_AUTH_SMOKE === '1';
const backendDirectory = join(fileURLToPath(new URL('.', import.meta.url)), '..');

test('Vercel build is migration-free and migration guard is fail-closed', async () => {
  const packageJson = JSON.parse(await readFile(join(backendDirectory, 'package.json'), 'utf8'));
  assert.equal(packageJson.scripts?.['vercel-build'], 'npm run next:build');
  const migrationSource = await readFile(join(backendDirectory, 'scripts', 'migrate.mjs'), 'utf8');
  assert.match(migrationSource, /MIGRATION_FORBIDDEN_IN_VERCEL_BUILD/);
  assert.match(migrationSource, /MIGRATION_EXPLICIT_APPROVAL_REQUIRED/);
  assert.match(migrationSource, /MIGRATION_TARGET_MUST_BE_PRODUCTION/);
  assert.match(migrationSource, /MIGRATION_DATABASE_HOST_MISMATCH/);
});

function getSmokeUrl() {
  assert.ok(baseValue, 'EDITORBAKIS_SMOKE_URL gerekli');
  const url = new URL(baseValue);
  if (url.protocol !== 'https:' && process.env.EDITORBAKIS_ALLOW_HTTP_SMOKE !== '1') {
    assert.fail('Smoke URL HTTPS olmalı');
  }
  assert.ok(taskId, 'EDITORBAKIS_SMOKE_TASK_ID gerekli');
  return new URL(`/api/editor-tasks/${encodeURIComponent(taskId)}`, url);
}

async function call(url, authorization) {
  const headers = {
    accept: 'application/json',
    'x-request-id': `release-smoke-test-${Date.now()}`,
  };
  if (authorization) headers.authorization = `Bearer ${authorization}`;
  return fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
}

test('deployed route keeps the unauthenticated boundary closed', { skip: baseValue ? false : 'EDITORBAKIS_SMOKE_URL yok; deploy smoke bilinçli olarak atlandı' }, async () => {
  const response = await call(getSmokeUrl());
  assert.equal(response.status, 401);
  assert.match(response.headers.get('content-type') ?? '', /^application\/json/);
  const body = await response.json();
  if (!body || typeof body !== 'object' || body.error !== 'UNAUTHENTICATED') {
    assert.fail('UNAUTHENTICATED_RESPONSE_INVALID');
  }
});

test('deployed route returns a safe authenticated projection', {
  skip: baseValue && requireAuthenticatedSmoke ? false : 'EDITORBAKIS_REQUIRE_AUTH_SMOKE=1 değil; authenticated smoke atlandı',
}, async () => {
  assert.ok(bearerToken, 'EDITORBAKIS_SMOKE_BEARER_TOKEN gerekli');
  const response = await call(getSmokeUrl(), bearerToken);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.ok(body && typeof body === 'object' && body.data);
  assert.equal(Object.hasOwn(body.data, 'workspaceId'), false);
  assert.equal(Object.hasOwn(body.data, 'assigneeId'), false);
});
