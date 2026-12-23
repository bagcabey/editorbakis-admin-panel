import { Pool } from 'pg';

const DEFAULT_PORT = 55432;
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);
const DATABASE_PREFIX = 'editorbakis_';
const EXCLUDED_DATABASE = 'editorbakis_test';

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

function parseLocalUrl(value, expectedPort) {
  let url;
  try {
    url = new URL(value);
  } catch {
    fail('EDITORBAKIS_TEST_ADMIN_DATABASE_URL_INVALID');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) fail('EDITORBAKIS_TEST_ADMIN_DATABASE_URL_PROTOCOL_INVALID');
  if (!LOCAL_HOSTS.has(url.hostname.toLowerCase())) fail('EDITORBAKIS_TEST_ADMIN_DATABASE_URL_HOST_NOT_LOCAL');
  const actualPort = url.port ? Number(url.port) : 5432;
  if (actualPort !== expectedPort) fail('EDITORBAKIS_TEST_ADMIN_DATABASE_URL_PORT_NOT_ALLOWED');
  url.pathname = '/postgres';
  return url;
}

function quoteIdentifier(identifier) {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function adminUrl() {
  const port = parsePort();
  const value = process.env.EDITORBAKIS_TEST_ADMIN_DATABASE_URL?.trim()
    ?? process.env.EDITORBAKIS_DATABASE_URL?.trim()
    ?? process.env.DATABASE_URL?.trim()
    ?? `postgresql://postgres@127.0.0.1:${port}/postgres`;
  return parseLocalUrl(value, port);
}

const remove = process.argv.slice(2);
if (remove.some((arg) => arg !== '--evet')) fail(`Bilinmeyen seçenek: ${remove.join(', ')}`);
const shouldDrop = remove.includes('--evet');

let pool;
try {
  pool = new Pool({ connectionString: adminUrl().toString(), max: 1, connectionTimeoutMillis: 5000 });
  const result = await pool.query(
    `select datname
       from pg_database
      where datname like $1
        and datname <> $2
      order by datname`,
    [`${DATABASE_PREFIX}%`, EXCLUDED_DATABASE],
  );
  const names = result.rows.map((row) => row.datname);
  if (!names.length) {
    console.log('temizlenecek artık test veritabanı yok');
  } else {
    console.log('artık yerel test veritabanları:');
    for (const name of names) console.log(`- ${name}`);
  }

  if (shouldDrop) {
    for (const name of names) {
      await pool.query(
        `select pg_terminate_backend(pid)
           from pg_stat_activity
          where datname = $1
            and pid <> pg_backend_pid()`,
        [name],
      );
      await pool.query(`drop database if exists ${quoteIdentifier(name)}`);
      console.log(`düşürüldü: ${name}`);
    }
  } else if (names.length) {
    console.log('silmek için aynı komutu --evet ile yeniden çalıştır.');
  }
} catch (error) {
  console.error(`test-db:temizle başarısız: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
