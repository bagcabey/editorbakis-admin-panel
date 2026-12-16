import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const migrationFiles = [
  '001_core.sql',
  '002_calendar_workshop_delivery.sql',
  '003_security_enforcement.sql',
  '004_identity_profiles.sql',
  '005_invitation_delivery.sql',
  '006_calendar_link_integrity.sql',
];

const here = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(here, '..');
const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
const requiredEnvironment = [
  ['DATABASE_URL', process.env.DATABASE_URL],
  ['EDITORBAKIS_DATABASE_URL', databaseUrl],
  ['EDITORBAKIS_OIDC_ISSUER', process.env.EDITORBAKIS_OIDC_ISSUER],
  ['EDITORBAKIS_OIDC_AUDIENCE', process.env.EDITORBAKIS_OIDC_AUDIENCE],
  ['EDITORBAKIS_OIDC_JWKS_URL', process.env.EDITORBAKIS_OIDC_JWKS_URL],
  ['EDITORBAKIS_DATA_ENCRYPTION_KEY', process.env.EDITORBAKIS_DATA_ENCRYPTION_KEY],
  ['EDITORBAKIS_SMOKE_URL', process.env.EDITORBAKIS_SMOKE_URL],
  ['EDITORBAKIS_SMOKE_TASK_ID', process.env.EDITORBAKIS_SMOKE_TASK_ID],
];

function fail(message) {
  throw new Error(message);
}

function checksum(source) {
  return createHash('sha256').update(source).digest('hex');
}

function smokeUrl() {
  const value = process.env.EDITORBAKIS_SMOKE_URL?.trim();
  if (!value) fail('EDITORBAKIS_SMOKE_URL_REQUIRED');
  let url;
  try {
    url = new URL(value);
  } catch {
    fail('EDITORBAKIS_SMOKE_URL_INVALID');
  }
  if (url.protocol !== 'https:' && process.env.EDITORBAKIS_ALLOW_HTTP_SMOKE !== '1') {
    fail('EDITORBAKIS_SMOKE_URL_MUST_USE_HTTPS');
  }
  return url;
}

async function expectedMigrations() {
  return Promise.all(migrationFiles.map(async (filename) => {
    const source = await readFile(join(backendDirectory, filename), 'utf8');
    return { filename, checksum: checksum(source) };
  }));
}

async function verifyDeploymentContract() {
  const packageJson = JSON.parse(await readFile(join(backendDirectory, 'package.json'), 'utf8'));
  if (packageJson.scripts?.['vercel-build'] !== 'npm run next:build') {
    fail('VERCEL_BUILD_MUST_NOT_RUN_MIGRATIONS');
  }
  const migrationSource = await readFile(join(backendDirectory, 'scripts', 'migrate.mjs'), 'utf8');
  for (const guard of [
    'MIGRATION_FORBIDDEN_IN_VERCEL_BUILD',
    'MIGRATION_EXPLICIT_APPROVAL_REQUIRED',
    'MIGRATION_TARGET_MUST_BE_PRODUCTION',
    'MIGRATION_DATABASE_HOST_MISMATCH',
  ]) {
    if (!migrationSource.includes(guard)) fail(`MIGRATION_GUARD_MISSING:${guard}`);
  }
}

async function verifyDatabase() {
  const pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 10_000 });
  try {
    const result = await pool.query(
      'select filename, checksum from schema_migration order by applied_at asc, filename asc',
    );
    const expected = await expectedMigrations();
    if (JSON.stringify(result.rows) !== JSON.stringify(expected)) {
      fail('MIGRATION_CHECKSUM_OR_ORDER_MISMATCH');
    }
  } finally {
    await pool.end();
  }
}

async function requestSmoke(url, headers = {}) {
  const endpoint = new URL(`/api/editor-tasks/${encodeURIComponent(process.env.EDITORBAKIS_SMOKE_TASK_ID)}`, url);
  return fetch(endpoint, {
    headers: { accept: 'application/json', 'x-request-id': `release-smoke-${Date.now()}`, ...headers },
    signal: AbortSignal.timeout(10_000),
  });
}

async function verifyHttp() {
  const url = smokeUrl();
  const unauthenticated = await requestSmoke(url);
  if (unauthenticated.status !== 401) fail(`UNAUTHENTICATED_SMOKE_STATUS_${unauthenticated.status}`);

  if (process.env.EDITORBAKIS_REQUIRE_AUTH_SMOKE === '1') {
    const token = process.env.EDITORBAKIS_SMOKE_BEARER_TOKEN;
    if (!token) fail('EDITORBAKIS_SMOKE_BEARER_TOKEN_REQUIRED');
    const authenticated = await requestSmoke(url, { authorization: `Bearer ${token}` });
    if (authenticated.status !== 200) fail(`AUTHENTICATED_SMOKE_STATUS_${authenticated.status}`);
    const body = await authenticated.json();
    if (!body || typeof body !== 'object' || !('data' in body)) fail('AUTHENTICATED_SMOKE_RESPONSE_INVALID');
  }
}

for (const [name, value] of requiredEnvironment) {
  if (!value?.trim()) fail(`${name}_REQUIRED`);
}

try {
  await verifyDeploymentContract();
  await verifyDatabase();
  await verifyHttp();
  console.log('production verification passed: migration checksums and HTTP auth boundary are healthy');
} catch (error) {
  // Do not print database URLs, bearer tokens, provider metadata, or raw client errors.
  const message = error instanceof Error ? error.message : 'UNKNOWN_PRODUCTION_VERIFICATION_ERROR';
  console.error(`production verification failed: ${message.replace(/[^A-Z0-9_:-]/gi, '_')}`);
  process.exitCode = 1;
}
