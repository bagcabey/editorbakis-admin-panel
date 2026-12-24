import { createHash, randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

export const backendDirectory = fileURLToPath(new URL('..', import.meta.url));
const DEFAULT_PORT = 55432;
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);
const DATABASE_ENV_KEYS = [
  'EDITORBAKIS_TEST_ADMIN_DATABASE_URL',
  'EDITORBAKIS_DATABASE_URL',
  'EDITORBAKIS_TRUSTED_DATABASE_URL',
  'EDITORBAKIS_MIGRATOR_DATABASE_URL',
  'DATABASE_URL',
  'DATABASE_URL_UNPOOLED',
  'POSTGRES_URL_NON_POOLING',
  'POSTGRES_URL_UNPOOLED',
];

function fail(message) {
  throw new Error(message);
}

function parsePort() {
  const raw = process.env.EDITORBAKIS_TEST_PG_PORT?.trim();
  if (!raw) return DEFAULT_PORT;
  if (!/^\d+$/u.test(raw)) fail('EDITORBAKIS_TEST_PG_PORT_INVALID');
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail('EDITORBAKIS_TEST_PG_PORT_INVALID');
  return port;
}

function parseLocalUrl(value, label, expectedPort) {
  let url;
  try {
    url = new URL(value);
  } catch {
    fail(`${label}_INVALID`);
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) fail(`${label}_PROTOCOL_INVALID`);
  const hostname = url.hostname.toLowerCase();
  if (!LOCAL_HOSTS.has(hostname)) fail(`${label}_HOST_NOT_LOCAL`);
  const actualPort = url.port ? Number(url.port) : 5432;
  if (actualPort !== expectedPort) fail(`${label}_PORT_NOT_ALLOWED`);
  return { url, hostname };
}

function quoteIdentifier(identifier) {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function databaseName() {
  const timestamp = new Date().toISOString()
    .replaceAll(/[-:TZ.]/gu, '')
    .slice(0, 14);
  return `editorbakis_t_${timestamp}_${randomBytes(5).toString('hex')}`;
}

function configuredAdminUrl(expectedPort) {
  const configured = DATABASE_ENV_KEYS
    .map((key) => ({ key, value: process.env[key]?.trim() }))
    .find(({ value }) => value);
  const value = configured?.value ?? `postgresql://postgres@127.0.0.1:${expectedPort}/postgres`;
  const parsed = parseLocalUrl(value, configured?.key ?? 'EDITORBAKIS_TEST_ADMIN_DATABASE_URL', expectedPort);
  parsed.url.pathname = '/postgres';
  return { ...parsed, source: configured?.key ?? 'default' };
}

function databaseUrlFrom(baseUrl, name, applicationName) {
  const url = new URL(baseUrl.toString());
  url.pathname = `/${name}`;
  url.searchParams.set('application_name', applicationName);
  return url.toString();
}

function childEnvironment(databaseUrl, trustedUrl, migratorUrl, hostname, encryptionKey) {
  const env = { ...process.env };
  env.EDITORBAKIS_DATABASE_URL = databaseUrl;
  env.DATABASE_URL = databaseUrl;
  env.EDITORBAKIS_TRUSTED_DATABASE_URL = trustedUrl;
  env.DATABASE_URL_UNPOOLED = trustedUrl;
  env.POSTGRES_URL_NON_POOLING = trustedUrl;
  env.POSTGRES_URL_UNPOOLED = trustedUrl;
  env.EDITORBAKIS_MIGRATOR_DATABASE_URL = migratorUrl;
  env.EDITORBAKIS_EXPECTED_DATABASE_HOST = hostname;
  env.EDITORBAKIS_MIGRATION_APPROVED = '1';
  env.EDITORBAKIS_MIGRATION_TARGET = 'production';
  env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION = '1';
  env.EDITORBAKIS_DATA_ENCRYPTION_KEY = encryptionKey;
  env.EDITORBAKIS_TRUSTED_DB_ROLE = 'eb_owner';
  return env;
}

// Hazır şablon: 001-047 uygulanmış boş veritabanı. Adı dosya içeriğinin özetidir; bir satır değişirse
// ad tutmaz ve sıfırdan kurulur. migrate.mjs ayrıca her dosyanın sağlamasını yeniden denetler.
export async function templateName() {
  const files = (await readdir(backendDirectory)).filter((name) => /^0(?:[0-3]\d|4[0-7])_.*\.sql$/u.test(name)).sort();
  const hash = createHash('sha256');
  for (const file of files) hash.update(file).update(await readFile(join(backendDirectory, file)));
  return `editorbakis_tmpl_${hash.digest('hex').slice(0, 20)}`;
}

async function createDatabase(adminUrl, name) {
  const prepared = await templateName();
  const pool = new Pool({ connectionString: adminUrl.toString(), max: 1, connectionTimeoutMillis: 5_000 });
  try {
    const found = await pool.query('select 1 from pg_database where datname = $1 and datistemplate', [prepared]);
    const source = found.rowCount ? prepared : 'template0';
    await pool.query(`create database ${quoteIdentifier(name)} template ${quoteIdentifier(source)}`);
  } finally {
    await pool.end();
  }
}

export async function dropTemporaryDatabase(adminUrl, name) {
  const pool = new Pool({ connectionString: adminUrl.toString(), max: 1, connectionTimeoutMillis: 5_000 });
  try {
    await pool.query(
      `select pg_terminate_backend(pid)
         from pg_stat_activity
        where datname = $1
          and pid <> pg_backend_pid()`,
      [name],
    );
    await pool.query(`drop database if exists ${quoteIdentifier(name)}`);
  } finally {
    await pool.end();
  }
}

export function runProcess(command, args, { cwd = backendDirectory, env = process.env, stdio = 'inherit' } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio, windowsHide: true });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (signal) console.error(`alt süreç sinyalle kapandı: ${signal}`);
      resolve(code === 0 ? 0 : (code ?? 1));
    });
  });
}

export async function createTemporaryDatabase() {
  const expectedPort = parsePort();
  const admin = configuredAdminUrl(expectedPort);
  const name = databaseName();
  await createDatabase(admin.url, name);
  const runtimeUrl = databaseUrlFrom(admin.url, name, 'editorbakis-test-runtime');
  const trustedUrl = databaseUrlFrom(admin.url, name, 'editorbakis-test-trusted');
  const migratorUrl = databaseUrlFrom(admin.url, name, 'editorbakis-test-migrator');
  const environment = childEnvironment(runtimeUrl, trustedUrl, migratorUrl, admin.hostname, randomBytes(32).toString('base64url'));
  return {
    name,
    adminUrl: admin.url,
    adminHost: admin.hostname,
    runtimeUrl,
    trustedUrl,
    migratorUrl,
    environment,
  };
}
