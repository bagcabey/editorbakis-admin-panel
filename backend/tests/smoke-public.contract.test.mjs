import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSmokeUrl, protectedSmokeRoutes, safeUnauthenticatedBody, sensitiveResponseKeys } from '../scripts/smoke-common.mjs';

const backendDirectory = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const apiDirectory = join(backendDirectory, 'src', 'app', 'api');

async function routeFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await routeFiles(path));
    else if (entry.isFile() && entry.name === 'route.ts') files.push(path);
  }
  return files;
}

function smokeRootFromRoute(file) {
  const routeDirectory = dirname(relative(apiDirectory, file)).split(sep).filter(Boolean);
  if (routeDirectory[0] === 'admin' && routeDirectory[1]) return `/api/admin/${routeDirectory[1]}`;
  if (routeDirectory.length > 0) return `/api/${routeDirectory[0]}`;
  return null;
}

test('public smoke uç manifesti gerçek korumalı route kökleriyle eşleşmeli', async () => {
  const files = await routeFiles(apiDirectory);
  const actual = [...new Set(files.map(smokeRootFromRoute).filter((route) => route && (
    protectedSmokeRoutes.includes(route)
    || route.startsWith('/api/admin/')
  )))].sort();
  // Yalnız alt adresi olan uçlar örnek kimlikle denenir; karşılaştırma köke indirgenir.
  const declared = protectedSmokeRoutes.map((route) => /^\/api\/admin\/[^/]+/u.exec(route)?.[0] ?? route).sort();
  assert.deepEqual(declared, actual, 'Yeni veya kaldırılan korumalı API kökü smoke manifestine yansıtılmalı');
});

test('public smoke güvenli anahtar listesi release verifier ile ortak modülden okunmalı', async () => {
  const verifier = await readFile(join(backendDirectory, 'scripts', 'verify-production.mjs'), 'utf8');
  assert.match(verifier, /smoke-common\.mjs/u);
  assert.match(verifier, /sensitiveResponseKeys/u);
  assert.equal(sensitiveResponseKeys.length, 5);
});

test('public smoke URL doğrulaması HTTPS zorunluluğunu ve URL gizliliğini korumalı', async () => {
  const smoke = await readFile(join(backendDirectory, 'scripts', 'smoke-public.mjs'), 'utf8');
  assert.match(smoke, /getSmokeUrl\(\)/u);
  assert.doesNotMatch(smoke, /console\.(?:log|error)\([^)]*url/iu);
  assert.doesNotMatch(smoke, /EDITORBAKIS_SMOKE_BEARER_TOKEN/u);
});

test('yerel görsel QA kapısı production server, Playwright ve üç viewport sözleşmesini taşımalı', async () => {
  const packageJson = JSON.parse(await readFile(join(backendDirectory, 'package.json'), 'utf8'));
  const visual = await readFile(join(backendDirectory, 'scripts', 'qa-visual-db.mjs'), 'utf8');
  assert.equal(packageJson.scripts?.['qa:visual'], 'node scripts/qa-visual-db.mjs');
  assert.match(packageJson.devDependencies?.playwright ?? '', /1\.56\.1/u);
  assert.match(visual, /next:build/u);
  assert.match(visual, /'start',\s*'-p'/u);
  assert.match(visual, /chromium\.launch/u);
  assert.match(visual, /page\.screenshot/u);
  for (const width of [1440, 820, 390]) assert.match(visual, new RegExp(String(width), 'u'));
  for (const marker of ['scrollWidth', 'focusedHidden', 'consoleErrors', 'badResponses', 'recordIds']) {
    assert.match(visual, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'u'));
  }
});

test('Next production response header sözleşmesi smoke gereksinimlerini taşır', async () => {
  const config = await readFile(join(backendDirectory, 'next.config.mjs'), 'utf8');
  for (const marker of ['Content-Security-Policy', 'frame-ancestors', 'Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', "source: '/api/:path*'", "value: 'no-store'"]) {
    assert.match(config, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'u'));
  }
});

test('shared smoke doğrulayıcıları HTTPS ve güvenli 401 gövdesini fail-closed tutar', () => {
  assert.equal(getSmokeUrl({ EDITORBAKIS_SMOKE_URL: 'https://example.test' }).protocol, 'https:');
  assert.throws(() => getSmokeUrl({ EDITORBAKIS_SMOKE_URL: 'http://example.test' }), /MUST_USE_HTTPS/u);
  assert.equal(safeUnauthenticatedBody({ error: 'UNAUTHENTICATED' }), true);
  assert.equal(safeUnauthenticatedBody({ error: 'UNAUTHENTICATED', details: 'leak' }), false);
});
