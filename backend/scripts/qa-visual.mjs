import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { chromium } from 'playwright';

const backendDirectory = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const workspaceDirectory = join(backendDirectory, '..');
const timestamp = new Date().toISOString().replaceAll(/[-:]/gu, '').replace('T', '-').replace('.000Z', 'Z');
const reportDirectory = join(workspaceDirectory, 'reports', 'visual', timestamp);
const port = 4175;
const baseUrl = `http://127.0.0.1:${port}`;
const screenNames = (process.env.EDITORBAKIS_VISUAL_QA_SCREENS ?? 'home,works,tasks,calendar,workshops,team,authors,earnings,documents,settings')
  .split(',')
  .map((screen) => screen.trim())
  .filter(Boolean);
const viewLabels = {
  home: 'Çalışma masası',
  works: 'Tüm işler',
  tasks: 'Görevler',
  calendar: 'Takvimim',
  workshops: 'Atölyeler',
  team: 'Editörler',
  authors: 'Yazarlar',
  earnings: 'Kazançlarım',
  documents: 'Belgelerim',
  settings: 'Ayarlar',
};

function applicationDatabaseUrl() {
  return process.env.EDITORBAKIS_DATABASE_URL?.trim()
    ?? process.env.DATABASE_URL?.trim()
    ?? process.env.EDITORBAKIS_VISUAL_QA_DATABASE_URL?.trim()
    ?? '';
}

function trustedDatabaseUrl(applicationUrl) {
  const configured = process.env.EDITORBAKIS_TRUSTED_DATABASE_URL?.trim()
    ?? process.env.DATABASE_URL_UNPOOLED?.trim()
    ?? process.env.POSTGRES_URL_NON_POOLING?.trim()
    ?? process.env.POSTGRES_URL_UNPOOLED?.trim();
  if (configured && configured !== applicationUrl) return configured;
  try {
    const url = new URL(applicationUrl);
    url.searchParams.set('application_name', 'editorbakis-visual-qa-trusted');
    return url.toString();
  } catch {
    const separator = applicationUrl.includes('?') ? '&' : '?';
    return `${applicationUrl}${separator}application_name=editorbakis-visual-qa-trusted`;
  }
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function isUnavailableDatabaseError(error) {
  return ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'EHOSTUNREACH', '28P01', '3D000'].includes(error?.code);
}

function safeErrorDetail(error) {
  const message = error instanceof Error ? error.message : 'RUNNER_FAILED';
  return message.replace(/[^A-Z0-9_:-]/giu, '_');
}

async function seedDatabase(pool) {
  const ids = { workspace: randomUUID(), user: randomUUID(), profile: randomUUID() };
  const token = `visual-qa-${randomUUID()}-${randomUUID()}`;
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local role eb_owner');
    await client.query('insert into workspace (id, name) values ($1, $2)', [ids.workspace, 'Editör Bakış görsel QA']);
    await client.query(
      `insert into app_user (id, external_subject, display_name, email, status)
       values ($1, $2, $3, $4, 'active')`,
      [ids.user, `visual-qa:${ids.user}`, 'Yerel QA Kullanıcısı', `visual-qa-${ids.user}@example.test`],
    );
    await client.query(
      `insert into workspace_membership (workspace_id, user_id, role)
       values ($1, $2, 'admin')`,
      [ids.workspace, ids.user],
    );
    const profile = await client.query(
      `insert into editor_profile (id, workspace_id, user_id, display_name, timezone)
       values ($1, $2, $3, $4, 'Europe/Istanbul')`,
      [ids.profile, ids.workspace, ids.user, 'Yerel QA Kullanıcısı'],
    );
    if (profile.rowCount !== 1) throw new Error('VISUAL_QA_PROFILE_SEED_FAILED');
    await client.query(
      `insert into auth_session (user_id, token_hash, expires_at)
       values ($1, $2, now() + interval '30 minutes')`,
      [ids.user, tokenHash(token)],
    );
    await client.query('commit');
    return { ids, token };
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function cleanupDatabase(pool, ids) {
  if (!ids) return;
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local role eb_owner');
    await client.query('delete from auth_session where user_id = $1::uuid', [ids.user]);
    await client.query('delete from editor_profile where id = $1::uuid', [ids.profile]);
    await client.query('delete from workspace_membership where workspace_id = $1::uuid', [ids.workspace]);
    await client.query('delete from app_user where id = $1::uuid', [ids.user]);
    await client.query('delete from workspace where id = $1::uuid', [ids.workspace]);
    await client.query('commit');
  } catch {
    await client.query('rollback').catch(() => undefined);
  } finally {
    client.release();
  }
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: backendDirectory, stdio: 'inherit', env: process.env, windowsHide: true });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`COMMAND_FAILED_${code ?? signal ?? 'UNKNOWN'}`));
    });
  });
}

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(1_000) });
      if (response.status < 500) return;
    } catch {
      // The server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('VISUAL_QA_SERVER_START_TIMEOUT');
}

function startServer(environment) {
  const nextCli = join(backendDirectory, 'node_modules', 'next', 'dist', 'bin', 'next');
  return spawn(process.execPath, [nextCli, 'start', '-p', String(port)], {
    cwd: backendDirectory,
    stdio: 'inherit',
    env: { ...environment, NODE_ENV: 'production' },
    windowsHide: true,
  });
}

async function stopServer(server) {
  if (!server || server.exitCode !== null) return;
  server.kill('SIGTERM');
  await new Promise((resolve) => {
    const timeout = setTimeout(() => {
      if (server.exitCode === null) server.kill('SIGKILL');
      resolve();
    }, 5_000);
    server.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

async function runScreen(page, screen, width) {
  const errors = [];
  const badResponses = [];
  page.removeAllListeners('console');
  page.removeAllListeners('pageerror');
  page.removeAllListeners('response');
  page.on('console', (message) => { if (message.type() === 'error') errors.push('console-error'); });
  page.on('pageerror', () => errors.push('page-error'));
  page.on('response', (response) => { if (response.status() >= 400) badResponses.push(`HTTP_${response.status()}`); });

  let navigationError = '';
  try {
    await page.goto(`${baseUrl}/?view=${encodeURIComponent(screen)}`, { waitUntil: 'networkidle', timeout: 30_000 });
    await page.waitForTimeout(350);
  } catch {
    navigationError = 'NAVIGATION_FAILED';
  }

  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    focusedHidden: [...document.querySelectorAll('button,a,input,select,textarea,[tabindex]:not([tabindex="-1"])')].some((element) => {
      element.focus({ preventScroll: true });
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return document.activeElement === element && (
        style.display === 'none'
        || style.visibility === 'hidden'
        || style.opacity === '0'
        || rect.width === 0
        || rect.height === 0
      );
    }),
    blankButtons: [...document.querySelectorAll('button')].filter((button) => {
      const labelledBy = button.getAttribute('aria-labelledby');
      const labelledText = labelledBy ? labelledBy.split(/\s+/u).map((id) => document.getElementById(id)?.textContent ?? '').join(' ') : '';
      return !button.textContent?.trim()
        && !button.getAttribute('aria-label')?.trim()
        && !button.getAttribute('title')?.trim()
        && !labelledText.trim();
    }).length,
  }));

  const screenshotPath = join(reportDirectory, `${screen}-${width}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: true });
  const checks = [
    { name: 'yatay taşma yok', passed: !layout.overflow },
    { name: 'görünür olmayan odak yok', passed: !layout.focusedHidden },
    { name: 'console error yok', passed: errors.length === 0 },
    { name: '4xx/5xx ağ isteği yok', passed: badResponses.length === 0 },
    { name: 'boş metinli düğme yok', passed: layout.blankButtons === 0 },
  ];
  if (navigationError) checks.push({ name: 'sayfa navigasyonu', passed: false, detail: navigationError });
  return {
    screen,
    width,
    label: viewLabels[screen] ?? screen,
    passed: checks.every((check) => check.passed),
    checks,
    screenshot: screenshotPath,
  };
}

async function writeReport(results, status = 'TESTED') {
  const lines = [
    '# Yerel görsel QA',
    '',
    `- Durum: ${status}`,
    `- Tarih: ${new Date().toISOString()}`,
    '- Uygulama: Next.js production build + next start',
    '- Ekran genişlikleri: 1440, 820, 390 CSS px',
    '',
    '| Ekran | Genişlik | Durum | Kontroller |',
    '|---|---:|---|---|',
    ...results.map((result) => `| ${result.label} (${result.screen}) | ${result.width} | ${result.passed ? 'PASS' : 'FAIL'} | ${result.checks.map((check) => `${check.passed ? 'PASS' : 'FAIL'} ${check.name}`).join('<br>')} |`),
    '',
  ];
  await mkdir(reportDirectory, { recursive: true });
  await writeFile(join(reportDirectory, 'summary.md'), `${lines.join('\n')}\n`, 'utf8');
  await writeFile(join(reportDirectory, 'results.json'), JSON.stringify({ status, generatedAt: new Date().toISOString(), results }, null, 2), 'utf8');
}

async function writeSkipped(reason) {
  await mkdir(reportDirectory, { recursive: true });
  await writeFile(join(reportDirectory, 'summary.md'), `# Yerel görsel QA\n\n- Durum: SKIPPED/UNVERIFIED\n- Neden: ${reason}\n- Screenshot üretilmedi.\n`, 'utf8');
  await writeFile(join(reportDirectory, 'results.json'), JSON.stringify({ status: 'SKIPPED/UNVERIFIED', reason, results: [] }, null, 2), 'utf8');
  console.log(`SKIPPED/UNVERIFIED visual QA: ${reason}`);
}

async function main() {
  await mkdir(reportDirectory, { recursive: true });
  const applicationUrl = applicationDatabaseUrl();
  if (!applicationUrl) {
    await writeSkipped('Yerel PostgreSQL bağlantısı yok (EDITORBAKIS_DATABASE_URL/DATABASE_URL).');
    return;
  }

  const dbPool = new Pool({ connectionString: trustedDatabaseUrl(applicationUrl), max: 1, connectionTimeoutMillis: 5_000 });
  let fixture;
  let server;
  let browser;
  try {
    try {
      await dbPool.query('select 1');
      fixture = await seedDatabase(dbPool);
    } catch (error) {
      if (isUnavailableDatabaseError(error)) {
        await writeSkipped('Yerel PostgreSQL erişilemiyor.');
        return;
      }
      throw error;
    }

    const trustedUrl = trustedDatabaseUrl(applicationUrl);
    const qaEnvironment = {
      ...process.env,
      EDITORBAKIS_DATABASE_URL: applicationUrl,
      DATABASE_URL: applicationUrl,
      EDITORBAKIS_TRUSTED_DATABASE_URL: trustedUrl,
      EDITORBAKIS_APP_ORIGIN: baseUrl,
      EDITORBAKIS_PUBLIC_URL: baseUrl,
    };
    await runCommand(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'next:build']);
    server = startServer(qaEnvironment);
    await waitForServer();
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: 'eb_session', value: fixture.token, url: baseUrl, httpOnly: true, sameSite: 'Lax' }]);
    const page = await context.newPage();
    const results = [];
    for (const width of [1440, 820, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      for (const screen of screenNames) results.push(await runScreen(page, screen, width));
    }
    await writeReport(results);
    const failed = results.filter((result) => !result.passed).length;
    console.log(`Visual QA summary: PASS=${results.length - failed} FAIL=${failed}`);
    if (failed) process.exitCode = 1;
  } catch (error) {
    const detail = safeErrorDetail(error);
    await writeReport([{ screen: 'runner', width: 0, label: 'QA runner', passed: false, checks: [{ name: 'runner', passed: false, detail }] }], 'FAILED');
    console.error(`Visual QA failed: ${detail}`);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    await stopServer(server);
    await cleanupDatabase(dbPool, fixture?.ids);
    await dbPool.end().catch(() => undefined);
  }
}

await main();
