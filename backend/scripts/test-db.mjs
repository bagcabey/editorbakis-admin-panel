import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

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
  const random = randomBytes(5).toString('hex');
  return `editorbakis_t_${timestamp}_${random}`;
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

async function createDatabase(adminUrl, name) {
  const pool = new Pool({ connectionString: adminUrl.toString(), max: 1, connectionTimeoutMillis: 5000 });
  try {
    await pool.query(`create database ${quoteIdentifier(name)} template template0`);
  } finally {
    await pool.end();
  }
}

async function dropDatabase(adminUrl, name) {
  const pool = new Pool({ connectionString: adminUrl.toString(), max: 1, connectionTimeoutMillis: 5000 });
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

function run(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env,
      stdio: 'inherit',
      windowsHide: true,
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      resolve(code === 0 ? 0 : (code ?? 1));
      if (signal) console.error(`alt süreç sinyalle kapandı: ${signal}`);
    });
  });
}

function hasKeepFlag() {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== '--keep');
  if (unknown.length) fail(`Bilinmeyen seçenek: ${unknown.join(', ')}`);
  return args.includes('--keep');
}

const keep = hasKeepFlag();
let admin;
let temporaryName;
let exitCode = 1;

try {
  const expectedPort = parsePort();
  admin = configuredAdminUrl(expectedPort);
  temporaryName = databaseName();
  await createDatabase(admin.url, temporaryName);

  const runtimeUrl = databaseUrlFrom(admin.url, temporaryName, 'editorbakis-test-runtime');
  const trustedUrl = databaseUrlFrom(admin.url, temporaryName, 'editorbakis-test-trusted');
  const migratorUrl = databaseUrlFrom(admin.url, temporaryName, 'editorbakis-test-migrator');
  const encryptionKey = randomBytes(32).toString('base64url');
  const env = childEnvironment(runtimeUrl, trustedUrl, migratorUrl, admin.hostname, encryptionKey);

  console.log(`yerel test veritabanı oluşturuldu: ${temporaryName}`);
  const migrateCode = await run(process.execPath, ['scripts/migrate.mjs'], env);
  if (migrateCode !== 0) fail(`MIGRATION_FAILED:${migrateCode}`);

  const npmCommand = process.platform === 'win32' ? (process.env.ComSpec ?? 'cmd.exe') : 'npm';
  const npmArgs = process.platform === 'win32' ? ['/d', '/s', '/c', 'npm test'] : ['test'];
  exitCode = await run(npmCommand, npmArgs, env);
} catch (error) {
  console.error(`test:db başarısız: ${error instanceof Error ? error.message : String(error)}`);
  exitCode = 1;
} finally {
  if (temporaryName && admin && !keep) {
    try {
      await dropDatabase(admin.url, temporaryName);
      console.log(`geçici test veritabanı düşürüldü: ${temporaryName}`);
    } catch (error) {
      console.error(`geçici test veritabanı düşürülemedi (${temporaryName}): ${error instanceof Error ? error.message : String(error)}`);
      exitCode = 1;
    }
  } else if (temporaryName && keep) {
    console.log(`test veritabanı korundu (--keep): ${temporaryName}`);
  }
}

process.exitCode = exitCode;
