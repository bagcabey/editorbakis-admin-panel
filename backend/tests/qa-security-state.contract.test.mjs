import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { assertSameOrigin, CsrfError } from '../dist/security/csrf.js';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const apiDirectory = join(backendDirectory, 'src', 'app', 'api');
const panelDirectory = join(backendDirectory, 'src', 'app', 'panel');
const expectedOrigin = 'https://admin.example.test';

async function panelSource(relativePath) {
  const source = await readFile(join(panelDirectory, relativePath), 'utf8');
  return source.replaceAll(/\r\n?/gu, '\n');
}

async function source(relativePath) {
  const sourceText = await readFile(join(backendDirectory, relativePath), 'utf8');
  return sourceText.replaceAll(/\r\n?/gu, '\n');
}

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
    const routeSource = await source(relative(backendDirectory, file));
    const mutates = /export\s+async\s+function\s+(?:POST|PATCH|PUT|DELETE)\s*\(/u.test(routeSource);
    if (!mutates) continue;
    const relativeRoute = relative(apiDirectory, file).replaceAll('\\', '/');
    if (relativeRoute.startsWith('auth/')) {
      if (!/assertSameOrigin\s*\(/u.test(routeSource)) authBoundary.push(relativeRoute);
      continue;
    }
    if (!/withAuthenticatedRequest\s*\(/u.test(routeSource)) missingBoundary.push(relativeRoute);
  }

  assert.deepEqual(missingBoundary, [], `korumalı mutation route ortak auth/CSRF sınırını atlıyor: ${missingBoundary.join(', ')}`);
  assert.deepEqual(authBoundary, [], `auth mutation route açık CSRF sınırı taşımıyor: ${authBoundary.join(', ')}`);

  const [apiUtils, auth] = await Promise.all([
    source('src/api-utils.ts'),
    source('src/auth.ts'),
  ]);
  assert.match(apiUtils, /withAuthenticatedRequest[\s\S]*authenticateRequest\(request\)/u);
  assert.match(auth, /export async function authenticateRequest[\s\S]*assertSameOrigin\(request\)/u);
});

test('QA UI durum matrisi: global yükleme, hata/yenileme ve ana modüllerin boş durumları korunmalı', async () => {
  const sources = await Promise.all([
    panelSource('panel-app.tsx'),
    panelSource('ui.tsx'),
    panelSource('screens/eserler.tsx'),
    panelSource('screens/ekip.tsx'),
    panelSource('screens/atolyeler.tsx'),
    panelSource('screens/takvim.tsx'),
    panelSource('screens/yonetim.tsx'),
  ]);
  const frontend = sources.join('\n');
  const requiredMarkers = [
    ['global yükleme', /session\.status === 'loading'[\s\S]*role="status"/u],
    ['global hata', /session\.status === 'failed'[\s\S]*Panele ulaşılamadı/u],
    ['global retry', /session\.status === 'failed'[\s\S]*Yeniden dene/u],
    ['ortak loading', /export function useApi<T>[\s\S]*loading:[\s\S]*reload/u],
    ['ortak hata', /export function Loadable[\s\S]*role="alert"/u],
    ['ortak retry', /export function Loadable[\s\S]*Yeniden dene[\s\S]*onRetry/u],
    ['iş boş', /Henüz eser yok\.[\s\S]*Eser ekle/u],
    ['atölye boş', /Henüz aktif atölye yok/u],
    ['takvim boş', /Bu ay için kayıt yok/u],
    ['ekip state', /Bu süzgece uyan ekip üyesi yok/u],
    ['katalog boş', /Henüz hizmet kaydı yok/u],
  ];
  for (const [label, pattern] of requiredMarkers) assert.match(frontend, pattern, `${label} sözleşmesi eksik`);
});

test('QA kritik integration matrisi: yetkisiz, sürüm yarışı ve CSRF kanıtı izlenebilir', async () => {
  const checks = [
    ['works', 'tests/works.services.integration.mjs', [/forbiddenOperationPatch/u, /stalePatch\.status, 409/u, /sameOriginHeaders/u]],
    ['calendar', 'tests/calendar.ownership.integration.mjs', [/CALENDAR_OWNER_REQUIRED/u, /Promise\.all/u, /sameOriginHeaders|origin:/u]],
    ['workshop', 'tests/workshops.ownership.integration.mjs', [/WORKSHOP_OWNER_REQUIRED/u, /Promise\.all/u, /origin|referer/u]],
    ['archive', 'tests/archive-recovery.integration.mjs', [/WORK_ARCHIVED/u, /WORKSHOP_ARCHIVED/u, /status, 409/u, /sameOriginHeaders/u]],
    ['profile', 'tests/profile-availability.integration.mjs', [/VERSION_CONFLICT/u, /sameOriginHeaders/u]],
  ];
  for (const [label, file, patterns] of checks) {
    const sourceText = await source(file);
    for (const pattern of patterns) assert.match(sourceText, pattern, `${label}: ${pattern} kanıtı eksik`);
  }
});
