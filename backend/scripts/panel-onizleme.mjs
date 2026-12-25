// Kalıcı yerel önizleme: kendi PostgreSQL kümesi ve üretim derlemesiyle yalnız 127.0.0.1'de çalışır.
// Canlı veritabanına bağlanmaz; davet e-postaları dışarı gitmez, yerel posta kutusuna düşer.
// Kullanım: node scripts/panel-onizleme.mjs kur|ac|kapat
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { mailEnvironment } from './yerel-posta.mjs';
import { backendDirectory, createTemporaryDatabase, dropTemporaryDatabase, runProcess } from './test-db-runtime.mjs';

const root = resolve(process.env.EDITORBAKIS_ONIZLEME_DIZIN ?? join(backendDirectory, '..'));
const pgBin = process.env.EDITORBAKIS_PG_BIN ?? 'C:/Program Files/PostgreSQL/17/bin';
const pgData = join(root, 'pgdata');
const settingsFile = join(root, 'ayar.json');
const PG_PORT = '55433';
// 4190 kullanılamaz: tarayıcılar ve fetch bu kapıyı güvensiz sayıp engeller.
const PORT = '4195';
const base = `http://127.0.0.1:${PORT}`;
const mailDirectory = join(root, 'posta');
const SMTP_PORT = '4191';
const MAIL_PORT = '4192';
const mailbox = `http://127.0.0.1:${MAIL_PORT}`;

// Üst kabuktaki bağlantı ve posta ayarları önizlemeye sızmamalı.
for (const key of Object.keys(process.env)) {
  if (/^(?:EDITORBAKIS_(?!ONIZLEME|PG_BIN)|DATABASE_URL|POSTGRES_|PG)/u.test(key)) delete process.env[key];
}
process.env.EDITORBAKIS_TEST_PG_PORT = PG_PORT;

const pgCtl = (...args) => spawnSync(join(pgBin, 'pg_ctl'), ['-D', pgData, ...args], { stdio: 'ignore', windowsHide: true }).status;
const responds = async (address = base) => {
  try { return (await fetch(address, { signal: AbortSignal.timeout(3_000) })).status < 500; } catch { return false; }
};

function startPostgres() {
  if (pgCtl('status') === 0) return;
  if (pgCtl('-o', `-p ${PG_PORT} -c listen_addresses=127.0.0.1`, '-l', join(root, 'pg.log'), '-w', 'start') !== 0) {
    throw new Error(`PostgreSQL açılamadı, ayrıntı: ${join(root, 'pg.log')}`);
  }
}

async function startMail() {
  if (await responds(mailbox)) return null;
  const mail = mailEnvironment(mailDirectory, SMTP_PORT);
  const log = openSync(join(root, 'posta.log'), 'a');
  const server = spawn(process.execPath, ['scripts/yerel-posta.mjs', mailDirectory, SMTP_PORT, MAIL_PORT], {
    cwd: backendDirectory, detached: true, windowsHide: true, stdio: ['ignore', log, log], env: { ...process.env, ...mail },
  });
  server.unref();
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await responds(mailbox)) return server.pid;
    await wait(250);
  }
  stopServer(server.pid);
  throw new Error(`Posta kutusu açılamadı, ayrıntı: ${join(root, 'posta.log')}`);
}

async function startServer(environment) {
  if (await responds()) return null;
  const log = openSync(join(root, 'sunucu.log'), 'a');
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', PORT, '-H', '127.0.0.1'], {
    cwd: backendDirectory, detached: true, windowsHide: true, stdio: ['ignore', log, log],
    env: { ...process.env, ...environment, ...mailEnvironment(mailDirectory, SMTP_PORT), NODE_ENV: 'production', EDITORBAKIS_APP_ORIGIN: base, EDITORBAKIS_PUBLIC_URL: base },
  });
  server.unref();
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (await responds()) return server.pid;
    await wait(250);
  }
  stopServer(server.pid);
  throw new Error(`Panel açılamadı, ayrıntı: ${join(root, 'sunucu.log')}`);
}

function stopServer(pid) {
  if (!pid) return;
  try { process.kill(pid); } catch { /* süreç zaten kapalı */ }
}

async function install() {
  if (existsSync(settingsFile)) throw new Error('Önizleme zaten kurulu.');
  if (!existsSync(pgData)) {
    const created = spawnSync(join(pgBin, 'initdb'), ['-D', pgData, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C'], { stdio: 'inherit', windowsHide: true });
    if (created.status !== 0) throw new Error('INITDB');
  }
  startPostgres();
  const { Pool } = await import('pg');
  const { runScenario, seedTeam } = await import('./panel-scenario.mjs');
  const { DEMO_TEAM, runDemo } = await import('./panel-demo.mjs');
  const password = () => `Panel-${randomBytes(6).toString('hex')}!7`;
  const named = {
    admin: { name: 'Ömer', email: 'omer@onizleme.test' },
    lead: { name: 'Meliha Hemedan', email: 'meliha@onizleme.test' },
    e1: { email: 'editor@onizleme.test' },
  };
  const db = await createTemporaryDatabase();
  let pid = null;
  let mailPid = null;
  let pool;
  try {
    if (await runProcess(process.execPath, ['scripts/migrate.mjs'], { env: db.environment })) throw new Error('MIGRATE');
    pool = new Pool({ connectionString: db.trustedUrl, max: 2 });
    const { people } = await seedTeam(pool, DEMO_TEAM.map((person) => ({ ...person, ...named[person.key], password: password() })));
    mailPid = await startMail();
    pid = await startServer(db.environment);
    if (!pid) throw new Error(`${PORT} kapısı başka bir programda.`);
    const scenario = await runScenario(base, people);
    const failed = scenario.results.filter((result) => !result.passed);
    const problems = await runDemo(base, people, scenario);
    if (failed.length || problems.length) throw new Error(`Örnek veri eksik: ${JSON.stringify([...failed, ...problems]).slice(0, 800)}`);
    const environment = Object.fromEntries(Object.entries(db.environment).filter(([key]) => /^(?:EDITORBAKIS_|DATABASE_URL|POSTGRES_)/u.test(key)));
    writeFileSync(settingsFile, JSON.stringify({ database: db.name, pid, mailPid, environment, people }, null, 2));
  } catch (error) {
    stopServer(pid);
    stopServer(mailPid);
    await pool?.end();
    pool = undefined;
    await dropTemporaryDatabase(db.adminUrl, db.name);
    throw error;
  } finally {
    await pool?.end();
  }
  console.log(`Kuruldu ve açık: ${base} , posta kutusu: ${mailbox}`);
}

async function open() {
  const settings = JSON.parse(readFileSync(settingsFile, 'utf8'));
  startPostgres();
  const mailPid = await startMail() ?? settings.mailPid;
  const pid = await startServer(settings.environment) ?? settings.pid;
  writeFileSync(settingsFile, JSON.stringify({ ...settings, pid, mailPid }, null, 2));
  console.log(`Panel açık: ${base} , posta kutusu: ${mailbox}`);
}

async function close() {
  const settings = JSON.parse(readFileSync(settingsFile, 'utf8'));
  // Bilgisayar yeniden başladıysa eski süreç numarası başka bir programa ait olabilir.
  if (await responds()) stopServer(settings.pid);
  if (await responds(mailbox)) stopServer(settings.mailPid);
  writeFileSync(settingsFile, JSON.stringify({ ...settings, pid: null, mailPid: null }, null, 2));
  pgCtl('-m', 'fast', '-w', 'stop');
  console.log('Panel kapandı. Veriler duruyor.');
}

const command = { kur: install, ac: open, kapat: close }[process.argv[2]];
if (!command) throw new Error('Kullanım: node scripts/panel-onizleme.mjs kur|ac|kapat');
await command();
