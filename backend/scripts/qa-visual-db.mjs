import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { chromium } from 'playwright';
import { createTemporaryDatabase, dropTemporaryDatabase, runProcess, backendDirectory } from './test-db-runtime.mjs';
import { seedVisualQaDatabase } from './qa-visual-fixture.mjs';
import { routesForRole } from './visual-qa-manifest.mjs';

const workspaceDirectory = join(backendDirectory, '..');
const timestamp = new Date().toISOString().replaceAll(/[-:]/gu, '').replace('T', '-').replace('.000Z', 'Z');
const reportDirectory = join(workspaceDirectory, 'reports', 'visual', timestamp);
const port = Number(process.env.EDITORBAKIS_VISUAL_QA_PORT ?? 4175);
const baseUrl = `http://127.0.0.1:${port}`;
const widths = [1440, 820, 390];
const themes = ['light', 'dark'];

function safeErrorDetail(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/[^A-Z0-9_:/?.=-]/giu, '_').slice(0, 500);
}

function startServer(environment) {
  const nextCli = join(backendDirectory, 'node_modules', 'next', 'dist', 'bin', 'next');
  return spawn(process.execPath, [nextCli, 'start', '-p', String(port), '-H', '127.0.0.1'], {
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

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(1_000) });
      if (response.status < 500) return;
    } catch {
      // The production server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('VISUAL_QA_SERVER_START_TIMEOUT');
}

async function login(page, user) {
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForTimeout(250);
  const email = page.locator('input[type="email"]');
  if (await email.count() === 0) throw new Error(`VISUAL_QA_LOGIN_FORM_MISSING:${user.role}`);
  await email.fill(user.email);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click();
  await page.waitForSelector('.app-shell', { state: 'visible', timeout: 30_000 });
}

async function runScreen(page, role, account, theme, [screen, label], width) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const badResponses = [];
  page.removeAllListeners('console');
  page.removeAllListeners('pageerror');
  page.removeAllListeners('requestfailed');
  page.removeAllListeners('response');
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 300));
  });
  page.on('pageerror', (error) => pageErrors.push(String(error).slice(0, 300)));
  page.on('requestfailed', (request) => {
    const failure = request.failure()?.errorText ?? 'FAILED';
    // A navigation intentionally cancels in-flight fetches from the previous
    // screen. Chromium reports those as ERR_ABORTED, not as a server/network
    // failure, so they must not turn every subsequent screen red.
    if (failure === 'net::ERR_ABORTED') return;
    failedRequests.push(`${request.method()} ${request.url()} ${failure}`.slice(0, 400));
  });
  page.on('response', (response) => {
    if (response.status() >= 400) badResponses.push(`${response.status()} ${response.request().method()} ${response.url()}`.slice(0, 400));
  });

  let navigationError = '';
  try {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.goto(`${baseUrl}/?view=${encodeURIComponent(screen)}`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForTimeout(1_000);
  } catch (error) {
    navigationError = safeErrorDetail(error);
  }

  await page.keyboard.press('Tab').catch(() => undefined);
  const state = await page.evaluate(() => {
    const focusable = [...document.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')];
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusedStyle = focused ? getComputedStyle(focused) : null;
    const focusedRect = focused?.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      focusedHidden: focusable.filter((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return document.activeElement === element && (
          style.display === 'none'
          || style.visibility === 'hidden'
          || style.opacity === '0'
          || rect.width === 0
          || rect.height === 0
        );
      }).map((element) => element.outerHTML.slice(0, 160)),
      focusRingVisible: !focused || !focusedRect || (
        focusedRect.width > 0
        && focusedRect.height > 0
        && focusedStyle?.visibility !== 'hidden'
        && focusedStyle?.display !== 'none'
        && focusedStyle?.opacity !== '0'
        && (focused.matches(':focus-visible') || focusedStyle?.outlineStyle !== 'none' || focusedStyle?.boxShadow !== 'none')
      ),
      blankButtons: [...document.querySelectorAll('button')].filter((button) => {
      const labelledBy = button.getAttribute('aria-labelledby');
      const labelledText = labelledBy ? labelledBy.split(/\s+/u).map((id) => document.getElementById(id)?.textContent ?? '').join(' ') : '';
      return !button.textContent?.trim()
        && !button.getAttribute('aria-label')?.trim()
        && !button.getAttribute('title')?.trim()
        && !labelledText.trim();
      }).length,
      appShell: Boolean(document.querySelector('.app-shell')),
      loadingVisible: Boolean(document.querySelector('.loading-screen, [aria-busy="true"]')),
      emptyVisible: Boolean(document.querySelector('.empty')),
      errorVisible: Boolean(document.querySelector('[role="alert"].resource-state-error, [role="alert"].form-error')),
      theme: document.documentElement.dataset.theme ?? '',
    };
  });
  const screenshotName = `${account}-${theme}-${screen}-${width}.png`;
  const screenshotPath = join(reportDirectory, screenshotName);
  await page.screenshot({ path: screenshotPath, fullPage: true });
  const checks = [
    { name: 'uygulama kabuğu yüklendi', passed: state.appShell },
    { name: 'yatay taşma yok', passed: !state.overflow },
    { name: 'görünür olmayan odak yok', passed: state.focusedHidden.length === 0, detail: state.focusedHidden.slice(0, 3) },
    { name: 'odak göstergesi görünür', passed: state.focusRingVisible },
    { name: 'console error yok', passed: consoleErrors.length === 0, detail: consoleErrors.slice(0, 3) },
    { name: 'sayfa hatası yok', passed: pageErrors.length === 0, detail: pageErrors.slice(0, 3) },
    { name: 'başarısız ağ isteği yok', passed: failedRequests.length === 0 && badResponses.length === 0, detail: [...failedRequests, ...badResponses].slice(0, 3) },
    { name: 'boş metinli düğme yok', passed: state.blankButtons === 0, detail: state.blankButtons ? String(state.blankButtons) : undefined },
    { name: 'yükleme durumu tamamlandı', passed: !state.loadingVisible },
    { name: 'tema uygulandı', passed: state.theme === theme, detail: state.theme },
  ];
  return {
    role,
    account,
    theme,
    screen,
    width,
    label,
    passed: !navigationError && checks.every((check) => check.passed),
    state: { emptyVisible: state.emptyVisible, errorVisible: state.errorVisible },
    checks: navigationError ? [...checks, { name: 'sayfa navigasyonu', passed: false, detail: navigationError }] : checks,
    screenshot: relative(workspaceDirectory, screenshotPath),
  };
}

async function writeReport(results, status = 'TESTED') {
  const failures = results.filter((result) => !result.passed);
  const lines = [
    '# Yerel görsel QA — EB-006',
    '',
    `- Durum: ${status}`,
    `- Tarih: ${new Date().toISOString()}`,
    '- Uygulama: taze geçici PostgreSQL + migration 001–046 + Next.js production build + next start',
    '- Roller: 1 CEO, 1 baş editör, 2 editör; her rol gerçek giriş formuyla doğrulandı',
    '- Ekran genişlikleri: 1440, 820, 390 CSS px',
    '- Temalar: açık, koyu',
    `- Sonuç: ${results.length - failures.length} PASS / ${failures.length} FAIL`,
    '',
    '| Hesap | Rol | Tema | Ekran | Genişlik | Durum | Kontroller | Screenshot |',
    '|---|---|---|---|---:|---|---|---|',
    ...results.map((result) => `| ${result.account} | ${result.role} | ${result.theme} | ${result.label} (${result.screen}) | ${result.width} | ${result.passed ? 'PASS' : 'FAIL'} | ${result.checks.map((check) => `${check.passed ? 'PASS' : 'FAIL'} ${check.name}${check.detail ? ` — ${String(check.detail).replaceAll('|', '\\|')}` : ''}`).join('<br>')} | ${result.screenshot} |`),
    '',
    '## Durum gözlemleri',
    '',
    `- Boş durum gösteren koşular: ${results.filter((result) => result.state.emptyVisible).length}`,
    `- Hata durumu gösteren koşular: ${results.filter((result) => result.state.errorVisible).length}`,
    `- Beklenmedik bulgu sayısı: ${failures.length}`,
  ];
  await mkdir(reportDirectory, { recursive: true });
  await writeFile(join(reportDirectory, 'summary.md'), `${lines.join('\n')}\n`, 'utf8');
  await writeFile(join(reportDirectory, 'results.json'), JSON.stringify({ status, generatedAt: new Date().toISOString(), results }, null, 2), 'utf8');
}

async function main() {
  await mkdir(reportDirectory, { recursive: true });
  let temporary;
  let pool;
  let fixture;
  let server;
  let browser;
  try {
    temporary = await createTemporaryDatabase();
    console.log(`yerel görsel QA veritabanı oluşturuldu: ${temporary.name}`);
    const migrationCode = await runProcess(process.execPath, ['scripts/migrate.mjs'], { env: temporary.environment });
    if (migrationCode !== 0) throw new Error(`MIGRATION_FAILED:${migrationCode}`);
    pool = new Pool({ connectionString: temporary.trustedUrl, max: 2, connectionTimeoutMillis: 5_000 });
    fixture = await seedVisualQaDatabase(pool);
    const npmCommand = process.platform === 'win32' ? (process.env.ComSpec ?? 'cmd.exe') : 'npm';
    const npmArgs = process.platform === 'win32' ? ['/d', '/s', '/c', 'npm run next:build'] : ['run', 'next:build'];
    const buildCode = await runProcess(npmCommand, npmArgs, { env: temporary.environment });
    if (buildCode !== 0) throw new Error(`NEXT_BUILD_FAILED:${buildCode}`);
    server = startServer({
      ...temporary.environment,
      EDITORBAKIS_APP_ORIGIN: baseUrl,
      EDITORBAKIS_PUBLIC_URL: baseUrl,
    });
    await waitForServer();
    browser = await chromium.launch({ headless: true });
    const results = [];
    for (const [userIndex, user] of fixture.users.entries()) {
      const account = `${user.role}-${userIndex + 1}`;
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const page = await context.newPage();
      await login(page, user);
      for (const theme of themes) {
        await page.evaluate((nextTheme) => window.localStorage.setItem('editorbakis-theme', nextTheme), theme);
        for (const route of routesForRole(user.role)) {
          for (const width of widths) results.push(await runScreen(page, user.role, account, theme, route, width));
        }
      }
      await context.close();
    }
    await writeReport(results);
    const failed = results.filter((result) => !result.passed).length;
    console.log(`Visual QA DB summary: PASS=${results.length - failed} FAIL=${failed}`);
    if (failed) process.exitCode = 1;
  } catch (error) {
    const detail = safeErrorDetail(error);
    await writeReport([{ role: 'runner', account: 'runner', theme: 'n/a', screen: 'runner', width: 0, label: 'QA runner', passed: false, state: { emptyVisible: false, errorVisible: false }, checks: [{ name: 'runner', passed: false, detail }] }], 'FAILED');
    console.error(`Visual QA DB failed: ${detail}`);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    await stopServer(server);
    await pool?.end().catch(() => undefined);
    if (temporary) {
      await dropTemporaryDatabase(temporary.adminUrl, temporary.name).catch((error) => {
        console.error(`geçici görsel QA veritabanı düşürülemedi (${temporary.name}): ${safeErrorDetail(error)}`);
        process.exitCode = 1;
      });
      console.log(`geçici görsel QA veritabanı düşürüldü: ${temporary.name}`);
    }
  }
}

await main();
