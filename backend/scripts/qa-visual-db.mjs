import { spawn } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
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

async function sourceEnumValues() {
  const files = [];
  async function collect(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await collect(path);
      else if (/\.(?:ts|tsx|sql)$/u.test(entry.name)) files.push(path);
    }
  }
  await collect(join(backendDirectory, 'src'));
  for (const entry of await readdir(backendDirectory, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.sql')) files.push(join(backendDirectory, entry.name));
  }

  const values = new Set();
  const addQuoted = (fragment) => {
    for (const match of fragment.matchAll(/['"]([a-z][a-z0-9_.-]{1,63})['"]/gu)) values.add(match[1]);
  };
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(/\b(?:new\s+Set\s*\(|const\s+\w+(?:Options|Statuses|Kinds|Labels|Types|Values)?\s*(?::[^=]+)?=)\s*\[([^\]]*)\]/gsu)) addQuoted(match[1]);
    for (const match of source.matchAll(/\btype\s+\w+\s*=\s*((?:['"][a-z][a-z0-9_.-]{1,63}['"]\s*\|\s*)+['"][a-z][a-z0-9_.-]{1,63}['"])/gu)) addQuoted(match[1]);
    for (const match of source.matchAll(/\b(?:status|kind|category|event_kind|item_kind|document_kind|data_class|visibility|state|member_role)\s+in\s*\(([^)]*)\)/gu)) addQuoted(match[1]);
    for (const match of source.matchAll(/\bcreate\s+type\s+\w+\s+as\s+enum\s*\(([^)]*)\)/gu)) addQuoted(match[1]);
    for (const match of source.matchAll(/\b(?:statusLabel|labels|calendarKindLabel|statusText)\s*:[^=]*=\s*\{([^}]*)\}/gsu)) {
      for (const key of match[1].matchAll(/\b([a-z][a-z0-9_.-]{1,63})\s*:/gu)) values.add(key[1]);
    }
  }
  return [...values].filter((value) => value.length > 1).sort();
}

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
  await page.waitForSelector('input[type="email"]', { state: 'visible', timeout: 10_000 });
  const email = page.locator('input[type="email"]');
  if (await email.count() === 0) throw new Error(`VISUAL_QA_LOGIN_FORM_MISSING:${user.role}`);
  await email.fill(user.email);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click();
  await page.waitForSelector('.kabuk', { state: 'visible', timeout: 30_000 });
}

async function runScreen(page, role, account, theme, [screen, label], width, knownEnumValues, recordId = '') {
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
    await page.goto(`${baseUrl}/?view=${encodeURIComponent(screen)}${recordId ? `&id=${encodeURIComponent(recordId)}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForSelector('.kabuk', { state: 'visible', timeout: 15_000 });
    await page.waitForLoadState('networkidle', { timeout: 15_000 });
    await page.waitForFunction(() => !document.querySelector('.yukleniyor, [aria-busy="true"]'), undefined, { timeout: 15_000 });
  } catch (error) {
    navigationError = safeErrorDetail(error);
  }

  await page.keyboard.press('Tab').catch(() => undefined);
  const state = await page.evaluate((enumValues) => {
    const color = (value) => {
      const match = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/iu);
      if (!match) return null;
      return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: match[4] === undefined ? 1 : Number(match[4]) };
    };
    const luminance = (channel) => {
      const normalized = channel / 255;
      return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    };
    const relativeLuminance = (value) => 0.2126 * luminance(value.r) + 0.7152 * luminance(value.g) + 0.0722 * luminance(value.b);
    const contrastRatio = (foreground, background) => {
      const foregroundLuminance = relativeLuminance(foreground);
      const backgroundLuminance = relativeLuminance(background);
      return (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) / (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
    };
    const blend = (foreground, background) => {
      const alpha = foreground.a + background.a * (1 - foreground.a);
      if (!alpha) return { r: 0, g: 0, b: 0, a: 0 };
      return {
        r: (foreground.r * foreground.a + background.r * background.a * (1 - foreground.a)) / alpha,
        g: (foreground.g * foreground.a + background.g * background.a * (1 - foreground.a)) / alpha,
        b: (foreground.b * foreground.a + background.b * background.a * (1 - foreground.a)) / alpha,
        a: alpha,
      };
    };
    const effectiveBackground = (element) => {
      const layers = [];
      let current = element;
      while (current) {
        const background = color(getComputedStyle(current).backgroundColor);
        if (background?.a > 0) layers.push(background);
        current = current.parentElement;
      }
      let result = { r: 0, g: 0, b: 0, a: 0 };
      for (let index = layers.length - 1; index >= 0; index -= 1) result = blend(layers[index], result);
      return result.a >= .99 ? result : blend({ r: 255, g: 255, b: 255, a: 1 }, result);
    };
    const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const textNodes = [...document.querySelectorAll('button, a, h1, h2, h3, h4, p, small, b, label, summary, span, td, th')]
      .filter((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return element.textContent?.trim()
          && style.display !== 'none'
          && style.visibility !== 'hidden'
          && Number(style.opacity) > 0
          && rect.width > 0
          && rect.height > 0
          && rect.right > 0
          && rect.bottom > 0
          && rect.left < window.innerWidth
          && rect.top < Math.max(window.innerHeight, document.documentElement.scrollHeight);
      });
    const directText = (element) => [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent ?? '').join(' ').trim();
    const candidates = textNodes.filter((element) => (directText(element) || ![...element.children].some((child) => child.textContent?.trim())) && !element.querySelector('input, select, textarea') && !element.closest('details:not([open])'));
    const isScroller = (value) => ['auto', 'scroll'].includes(value);
    const clipRect = (element) => {
      let left = 0;
      let top = 0;
      let right = window.innerWidth;
      const pageBottom = Math.max(window.innerHeight, document.documentElement.scrollHeight);
      let bottom = pageBottom;
      let scrollsX = false;
      let scrollsY = false;
      let parent = element.parentElement;
      while (parent && parent !== document.documentElement) {
        const style = getComputedStyle(parent);
        const rect = parent.getBoundingClientRect();
        // Kaydırılabilen eksende içerik kaydırılarak görülür; kesilme yalnız hidden/clip ile olur.
        if (!scrollsX && isScroller(style.overflowX) && parent.scrollWidth > parent.clientWidth + 1) { scrollsX = true; right = Number.POSITIVE_INFINITY; left = Number.NEGATIVE_INFINITY; }
        if (!scrollsY && isScroller(style.overflowY) && parent.scrollHeight > parent.clientHeight + 1) { scrollsY = true; bottom = Number.POSITIVE_INFINITY; top = Number.NEGATIVE_INFINITY; }
        if (!scrollsX && ['hidden', 'clip'].includes(style.overflowX)) { left = Math.max(left, rect.left); right = Math.min(right, rect.right); }
        if (!scrollsY && ['hidden', 'clip'].includes(style.overflowY)) { top = Math.max(top, rect.top); bottom = Math.min(bottom, rect.bottom); }
        parent = parent.parentElement;
      }
      return { left, top, right, bottom };
    };
    const intersects = (rect, clip) => Math.max(0, Math.min(rect.right, clip.right) - Math.max(rect.left, clip.left)) > 0
      && Math.max(0, Math.min(rect.bottom, clip.bottom) - Math.max(rect.top, clip.top)) > 0;
    const describe = (element) => `${element.tagName.toLowerCase()}${element.className ? `.${String(element.className).split(/\s+/u).slice(0, 2).join('.')}` : ''}: ${element.textContent?.trim().replace(/\s+/gu, ' ').slice(0, 120)}`;
    const textLineCount = (element) => {
      // Öğenin kendi metni ölçülür; alt satıra konmuş çocuk bloklar kelime kaydırması değildir.
      const range = document.createRange();
      const ownText = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
      const rects = (ownText.length ? ownText : [element]).flatMap((node) => { range.selectNodeContents(node); return [...range.getClientRects()]; });
      const tops = rects
        .filter((rect) => rect.width > 0 && rect.height > 0)
        .map((rect) => Math.round(rect.top * 10) / 10);
      range.detach();
      const style = getComputedStyle(element);
      const fontSize = Number.parseFloat(style.fontSize) || 16;
      const lineHeight = Number.parseFloat(style.lineHeight) || fontSize * 1.2;
      const height = element.getBoundingClientRect().height;
      const sortedTops = [...new Set(tops)].sort((left, right) => left - right);
      const tolerance = Math.max(2, lineHeight * .9);
      let measuredLines = 0;
      let previousTop = Number.NEGATIVE_INFINITY;
      for (const top of sortedTops) {
        if (top - previousTop > tolerance) measuredLines += 1;
        previousTop = top;
      }
      return measuredLines || (height > lineHeight * 2.5 ? 3 : 1);
    };
    const rowColumn = (element) => {
      const row = element.closest('[role="row"]');
      if (!row) return null;
      return [...row.children].find((child) => child.contains(element)) ?? null;
    };
    const isCompactControl = (element) => element.matches('button, a');
    const clipping = [];
    for (const element of candidates) {
      const rect = element.getBoundingClientRect();
      const clip = clipRect(element);
    if (intersects(rect, clip) && (rect.left < clip.left - 1 || rect.right > clip.right + 1 || rect.top < clip.top - 1 || rect.bottom > clip.bottom + 1)) clipping.push(describe(element));
    }
    // Kaydırma alanının kendisi ekrandan taşıyorsa içindekine ulaşılamaz.
    for (const scroller of [...document.querySelectorAll('body *')]) {
      if (!isScroller(getComputedStyle(scroller).overflowX)) continue;
      const rect = scroller.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && scroller.parentElement && !scroller.parentElement.closest('dialog, [role="dialog"]')
        && clipRect(scroller).right !== Number.POSITIVE_INFINITY && rect.right > window.innerWidth + 1) clipping.push(`${describe(scroller)} [kaydırma alanı ekrandan taşıyor]`);
    }
    const isoPattern = /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{3})?Z?)?\b/u;
    const isoDates = [];
    const enumFindings = [];
    const verticalFlow = [];
    const contrastFindings = [];
    const themeControlFindings = [];
    const headingIdentifiers = [];
    for (const element of candidates) {
      const text = (directText(element) || element.innerText?.trim() || '').replace(/\s+/gu, ' ');
      if (!text) continue;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (isoPattern.test(text)) isoDates.push(`${describe(element)} => ${text.slice(0, 140)}`);
      const enumSegments = text.split(/\s*[·,|]\s*/u).map((segment) => segment.trim()).filter(Boolean);
      const matches = enumValues.filter((value) => enumSegments.some((segment) => segment === value || new RegExp(`^${escapeRegex(value)}\\s*:\\s*[^·,|]+$`, 'u').test(segment)));
      if (matches.length) enumFindings.push(`${describe(element)} => ${matches.slice(0, 5).join(', ')}`);
      const fontSize = Number.parseFloat(style.fontSize);
      const lineHeight = Number.parseFloat(style.lineHeight) || fontSize * 1.2;
      const lineCount = textLineCount(element);
      const words = text.split(/\s+/u).filter(Boolean);
      const column = rowColumn(element);
      const narrowColumn = column && !isCompactControl(column) && column.getBoundingClientRect().width < 72;
      const wordPerLineFlow = words.length > 1 && lineCount >= 3 && lineCount >= Math.ceil(words.length * .6);
      const narrowTextFlow = rect.width < fontSize * 6 && lineCount >= 3;
      const narrowWrappedText = rect.width < 72 && rect.height > lineHeight * 1.5;
      if (text.length > 2 && fontSize >= 9 && !isCompactControl(element) && (wordPerLineFlow || narrowTextFlow || narrowColumn || narrowWrappedText)) {
        verticalFlow.push(`${describe(element)} [lines=${lineCount}, width=${Math.round(rect.width)}, column=${column ? Math.round(column.getBoundingClientRect().width) : 'n/a'}]`);
      }
      if (/^H[1-4]$/u.test(element.tagName) && (/[\w.+-]+@[\w.-]+\.[A-Z]{2,}/iu.test(text) || /\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/iu.test(text))) headingIdentifiers.push(describe(element));
      const foreground = color(style.color);
      const background = effectiveBackground(element);
      if (foreground && background && foreground.a >= .99) {
        const ratio = contrastRatio(foreground, background);
        const large = fontSize >= 24 || (fontSize >= 18.66 && Number.parseInt(style.fontWeight, 10) >= 700);
        const required = large ? 3 : 4.5;
        if (ratio < required) contrastFindings.push(`${describe(element)} => ${ratio.toFixed(2)} < ${required}`);
      }
    }
    for (const row of [...document.querySelectorAll('[role="row"]')]) {
      for (const column of [...row.children]) {
        const style = getComputedStyle(column);
        const rect = column.getBoundingClientRect();
        if (!column.textContent?.trim() || isCompactControl(column) || style.display === 'none' || rect.width >= 72 || column.closest('details:not([open])')) continue;
        verticalFlow.push(`${describe(column)} [kapsayıcı sütun=${Math.round(rect.width)}]`);
      }
    }
    const pageBackground = effectiveBackground(document.body);
    for (const control of [...document.querySelectorAll('input, select, textarea')]) {
      const style = getComputedStyle(control);
      const rect = control.getBoundingClientRect();
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0 || rect.width <= 0 || rect.height <= 0) continue;
      const fontSize = Number.parseFloat(style.fontSize);
      const background = effectiveBackground(control);
      const required = fontSize >= 24 || (fontSize >= 18.66 && Number.parseInt(style.fontWeight, 10) >= 700) ? 3 : 4.5;
      const foreground = color(style.color);
      if (foreground && foreground.a >= .99) {
        const ratio = contrastRatio(foreground, background);
        if (ratio < required) contrastFindings.push(`${describe(control)} kontrol metni => ${ratio.toFixed(2)} < ${required}`);
      }
      const placeholder = color(getComputedStyle(control, '::placeholder').color);
      if (placeholder && placeholder.a >= .99) {
        const ratio = contrastRatio(placeholder, background);
        if (ratio < required) contrastFindings.push(`${describe(control)} placeholder => ${ratio.toFixed(2)} < ${required}`);
      }
      if (document.documentElement.dataset.theme === 'dark' && relativeLuminance(background) - relativeLuminance(pageBackground) > .6) {
        themeControlFindings.push(`${describe(control)} kontrol zemini sayfa zemininden fazla açık`);
      }
    }
    const unique = (items) => [...new Set(items)].slice(0, 8);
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
      appShell: Boolean(document.querySelector('.kabuk')),
      loadingVisible: Boolean(document.querySelector('.yukleniyor, [aria-busy="true"]')),
      emptyVisible: Boolean(document.querySelector('.bos')),
      errorVisible: Boolean(document.querySelector('.uyari[role="alert"]')),
      theme: document.documentElement.dataset.theme ?? '',
      clipping: unique(clipping),
      isoDates: unique(isoDates),
      enumFindings: unique(enumFindings),
      contrastFindings: unique(contrastFindings),
      themeControlFindings: unique(themeControlFindings),
      verticalFlow: unique(verticalFlow),
      headingIdentifiers: unique(headingIdentifiers),
    };
  }, knownEnumValues);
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
    { name: 'kırpılma yok', passed: state.clipping.length === 0, detail: state.clipping },
    { name: 'ham ISO tarih yok', passed: state.isoDates.length === 0, detail: state.isoDates },
    { name: 'çevrilmemiş enum yok', passed: state.enumFindings.length === 0, detail: state.enumFindings },
    { name: 'metin kontrastı WCAG AA', passed: state.contrastFindings.length === 0, detail: state.contrastFindings },
    { name: 'koyu tema dışı form kontrolü yok', passed: state.themeControlFindings.length === 0, detail: state.themeControlFindings },
    { name: 'dikey harf akışı yok', passed: state.verticalFlow.length === 0, detail: state.verticalFlow },
    { name: 'başlıkta e-posta veya UUID yok', passed: state.headingIdentifiers.length === 0, detail: state.headingIdentifiers },
  ];
  return {
    role,
    account,
    theme,
    screen,
    width,
    label,
    passed: !navigationError && checks.every((check) => check.passed),
    state: { emptyVisible: state.emptyVisible, errorVisible: state.errorVisible, visual: { clipping: state.clipping.length, isoDates: state.isoDates.length, enumFindings: state.enumFindings.length, contrastFindings: state.contrastFindings.length, themeControlFindings: state.themeControlFindings.length, verticalFlow: state.verticalFlow.length, headingIdentifiers: state.headingIdentifiers.length } },
    checks: navigationError ? [...checks, { name: 'sayfa navigasyonu', passed: false, detail: navigationError }] : checks,
    screenshot: relative(workspaceDirectory, screenshotPath),
  };
}

// Oturum açılmadan görülen ekranlar: içerik ekrana sığmalı, telefonda tek sütun olmalı.
async function runEntryScreen(browser, theme, width) {
  const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 1000 } });
  await context.addInitScript((value) => window.localStorage.setItem('editorbakis-theme', value), theme);
  const page = await context.newPage();
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForSelector('#giris-email', { state: 'visible', timeout: 10_000 });
  const state = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.giris-ic, .giris-ic input, .giris-ic button')].map((element) => element.getBoundingClientRect());
    return {
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      outside: boxes.filter((box) => box.left < 0 || box.right > innerWidth + 1).length,
      columns: getComputedStyle(document.querySelector('.giris-kabugu')).gridTemplateColumns.split(' ').length,
      formWidth: Math.round(boxes[0].width),
    };
  });
  const screenshotPath = join(reportDirectory, `giris-${theme}-${width}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: true });
  await context.close();
  const checks = [
    { name: 'yatay taşma yok', passed: !state.overflow },
    { name: 'form ekranın içinde', passed: state.outside === 0, detail: String(state.outside) },
    { name: 'telefonda tek sütun', passed: width > 760 || state.columns === 1, detail: String(state.columns) },
    { name: 'form okunur genişlikte', passed: state.formWidth >= 340, detail: String(state.formWidth) },
  ];
  return {
    role: 'ziyaretçi', account: 'oturumsuz', theme, screen: 'giris', width, label: 'Giriş', passed: checks.every((check) => check.passed),
    state: { emptyVisible: false, errorVisible: false }, checks, screenshot: relative(workspaceDirectory, screenshotPath),
  };
}

async function writeReport(results, status = 'TESTED') {
  const failures = results.filter((result) => !result.passed);
  const lines = [
    '# Yerel görsel QA — EB-006',
    '',
    `- Durum: ${status}`,
    `- Tarih: ${new Date().toISOString()}`,
    '- Uygulama: taze geçici PostgreSQL + tüm migration dosyaları + Next.js production build + next start',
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
    const knownEnumValues = await sourceEnumValues();
    console.log(`görsel QA enum sözlüğü kaynak koddan çıkarıldı: ${knownEnumValues.length} değer`);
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
    for (const theme of themes) for (const width of widths) results.push(await runEntryScreen(browser, theme, width));
    for (const [userIndex, user] of fixture.users.entries()) {
      const account = `${user.role}-${userIndex + 1}`;
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const page = await context.newPage();
      await login(page, user);
      const works = await page.evaluate(async () => (await fetch('/api/library-works')).json());
      const recordIds = { eser: Object.values(works).find(Array.isArray)?.[0]?.id ?? '', kisi: fixture.users.find((candidate) => candidate.role === 'editor')?.userId ?? '' };
      if (!recordIds.eser) throw new Error(`VISUAL_QA_WORK_MISSING:${account}`);
      for (const theme of themes) {
        await page.evaluate((nextTheme) => window.localStorage.setItem('editorbakis-theme', nextTheme), theme);
        for (const route of routesForRole(user.role)) {
          for (const width of widths) results.push(await runScreen(page, user.role, account, theme, route, width, knownEnumValues, recordIds[route[0]]));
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
