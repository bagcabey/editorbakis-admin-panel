import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { assertSameOrigin, CsrfError } from '../dist/security/csrf.js';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const apiDirectory = join(backendDirectory, 'src', 'app', 'api');
const appPath = join(backendDirectory, 'src', 'app', 'workspace-app.tsx');
const expectedOrigin = 'https://admin.example.test';

function request(path, method, headers = {}) {
  return new Request(`${expectedOrigin}${path}`, { method, headers });
}

function expectCsrfCode(input, code) {
  assert.throws(
    () => assertSameOrigin(input, expectedOrigin),
    (error) => error instanceof CsrfError && error.code === code,
  );
}

async function routeFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const entryPath = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await routeFiles(entryPath));
    else if (entry.name === 'route.ts') files.push(entryPath);
  }
  return files;
}

test('QA CSRF matrisi: origin, referer, cross-site ve safe method sınırları fail-closed', () => {
  assert.doesNotThrow(() => assertSameOrigin(request('/api/works', 'POST', { origin: expectedOrigin }), expectedOrigin));
  assert.doesNotThrow(() => assertSameOrigin(request('/api/works', 'PATCH', { referer: `${expectedOrigin}/workspace` }), expectedOrigin));

  expectCsrfCode(request('/api/works', 'POST'), 'CSRF_PROVENANCE_REQUIRED');
  expectCsrfCode(request('/api/works', 'POST', { origin: 'https://attacker.example' }), 'CSRF_ORIGIN_MISMATCH');
  expectCsrfCode(request('/api/works', 'POST', { origin: 'not a url' }), 'CSRF_ORIGIN_INVALID');
  expectCsrfCode(request('/api/works', 'POST', { referer: 'https://attacker.example/workspace' }), 'CSRF_PROVENANCE_REQUIRED');
  expectCsrfCode(request('/api/works', 'POST', { referer: 'not a url' }), 'CSRF_REFERER_INVALID');
  expectCsrfCode(request('/api/works', 'POST', {
    origin: expectedOrigin,
    'sec-fetch-site': 'cross-site',
  }), 'CSRF_CROSS_SITE');
  expectCsrfCode(request('/api/works', 'POST', {
    origin: 'https://attacker.example',
    referer: `${expectedOrigin}/workspace`,
  }), 'CSRF_ORIGIN_MISMATCH');

  for (const method of ['GET', 'HEAD', 'OPTIONS']) {
    assert.doesNotThrow(() => assertSameOrigin(request('/api/workspace', method), expectedOrigin), method);
  }
});

test('QA route matrisi: korumalı mutation route\'ları ortak auth/CSRF sınırını atlayamaz', async () => {
  const files = await routeFiles(apiDirectory);
  const missingBoundary = [];
  const authBoundary = [];
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    const mutates = /export\s+async\s+function\s+(?:POST|PATCH|PUT|DELETE)\s*\(/u.test(source);
    if (!mutates) continue;
    const relativeRoute = relative(apiDirectory, file).replaceAll('\\', '/');
    if (relativeRoute.startsWith('auth/')) {
      if (!/assertSameOrigin\s*\(/u.test(source)) authBoundary.push(relativeRoute);
      continue;
    }
    if (!/withAuthenticatedRequest\s*\(/u.test(source)) missingBoundary.push(relativeRoute);
  }

  assert.deepEqual(missingBoundary, [], `korumalı mutation route ortak auth/CSRF sınırını atlıyor: ${missingBoundary.join(', ')}`);
  assert.deepEqual(authBoundary, [], `auth mutation route açık CSRF sınırı taşımıyor: ${authBoundary.join(', ')}`);

  const [apiUtils, auth] = await Promise.all([
    readFile(join(backendDirectory, 'src', 'api-utils.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'auth.ts'), 'utf8'),
  ]);
  assert.match(apiUtils, /withAuthenticatedRequest[\s\S]*authenticateRequest\(request\)/u);
  assert.match(auth, /export async function authenticateRequest[\s\S]*assertSameOrigin\(request\)/u);
});

test('QA UI durum matrisi: global yükleme, hata/yenileme ve ana modüllerin boş durumları korunmalı', async () => {
  const frontend = await readFile(appPath, 'utf8');
  const requiredMarkers = [
    ['global yükleme', /loading-screen" role="status" aria-live="polite" aria-busy="true"/u],
    ['global hata', /if \(!data\) return <main className="loading-screen" role="alert"/u],
    ['global retry', /Çalışma alanı yüklenemedi[\s\S]*Yeniden dene/u],
    ['global refresh stale temizliği', /setData\(null\); setError\(caught instanceof Error/u],
    ['ResourceState loading', /function ResourceState[\s\S]*loading/u],
    ['ResourceState error', /function ResourceState[\s\S]*error/u],
    ['ResourceState retry', /Yeniden dene[\s\S]*window\.location\.reload\(\)/u],
    ['iş boş', /Henüz eser yok\./u],
    ['atölye boş', /Atölye kaydı yok/u],
    ['takvim boş', /Bu görünümde etkinlik yok/u],
    ['ekip state', /Ekip kapasitesi/u],
    ['katalog boş', /Katalog kalemi yok/u],
  ];
  for (const [label, pattern] of requiredMarkers) assert.match(frontend, pattern, `${label} sözleşmesi eksik`);
});

test('QA kritik integration matrisi: yetkisiz, sürüm yarışı ve CSRF kanıtı izlenebilir', async () => {
  const checks = [
    ['works', 'tests/works.services.integration.mjs', [/WORK_OWNER_REQUIRED/u, /status, 409/u, /sameOriginHeaders/u]],
    ['calendar', 'tests/calendar.ownership.integration.mjs', [/CALENDAR_OWNER_REQUIRED/u, /Promise\.all/u, /sameOriginHeaders|origin:/u]],
    ['workshop', 'tests/workshops.ownership.integration.mjs', [/WORKSHOP_OWNER_REQUIRED/u, /Promise\.all/u, /origin|referer/u]],
    ['archive', 'tests/archive-recovery.integration.mjs', [/WORK_ARCHIVED/u, /WORKSHOP_ARCHIVED/u, /status, 409/u, /sameOriginHeaders/u]],
    ['profile', 'tests/profile-availability.integration.mjs', [/VERSION_CONFLICT/u, /sameOriginHeaders/u]],
  ];
  for (const [label, file, patterns] of checks) {
    const source = await readFile(join(backendDirectory, file), 'utf8');
    for (const pattern of patterns) assert.match(source, pattern, `${label}: ${pattern} kanıtı eksik`);
  }
});
