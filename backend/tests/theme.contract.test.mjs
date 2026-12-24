import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const css = await readFile(new URL('../src/app/panel/panel.css', import.meta.url), 'utf8');
const layout = await readFile(new URL('../src/app/layout.tsx', import.meta.url), 'utf8');
const theme = await readFile(new URL('../src/app/theme.tsx', import.meta.url), 'utf8');
const settings = await readFile(new URL('../src/app/panel/screens/ayarlar.tsx', import.meta.url), 'utf8');

function blockAfter(source, selector) {
  const marker = source.match(new RegExp(selector + '\\s*\\{', 'u'));
  assert.ok(marker, 'tema bloğu bulunamadı: ' + selector);
  const start = marker.index + marker[0].length;
  const close = source.indexOf('}', start);
  assert.ok(close > start, 'tema bloğu kapanmıyor: ' + selector);
  return source.slice(start, close);
}

function tokenNames(block) {
  return [...block.matchAll(/--([a-z0-9-]+)\s*:/giu)].map((match) => match[1]);
}

function tokenValue(block, name) {
  const value = block.match(new RegExp('--' + name + '\\s*:\\s*(#[0-9a-f]{3,8})', 'iu'))?.[1];
  assert.ok(value, 'kontrast testi için hex token bulunamadı: ' + name);
  return value;
}

function relativeLuminance(hex) {
  const normalized = hex.length === 4
    ? '#' + [...hex.slice(1)].map((channel) => channel + channel).join('')
    : hex;
  const channels = [0, 2, 4].map((offset) => Number.parseInt(normalized.slice(offset + 1, offset + 3), 16) / 255);
  const linear = channels.map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return (0.2126 * linear[0]) + (0.7152 * linear[1]) + (0.0722 * linear[2]);
}

function contrastRatio(foreground, background) {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  return (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
}

const light = blockAfter(css, ':root');
const dark = blockAfter(css, ':root\\[data-theme=[\'"]dark[\'"]\\]');

test('açık ve koyu tema token kümeleri eksiksiz eşleşir', () => {
  const lightTokens = tokenNames(light);
  const darkTokens = tokenNames(dark);
  assert.ok(lightTokens.length > 0, 'açık tema token kümesi boş');
  assert.deepEqual([...new Set(darkTokens)].sort(), [...new Set(lightTokens)].sort());
});
test('koyu temanın temel metin ve durum çiftleri WCAG AA kontrastını korur', () => {
  const pairs = [
    ['murekkep', 'kagit'],
    ['kursun', 'kagit'],
    ['ince', 'kagit'],
    ['ters-yazi', 'ters'],
    ['kirmizi-yazi', 'kirmizi-acik'],
    ['sari', 'sari-acik'],
    ['yesil-yazi', 'yesil-acik'],
  ];
  for (const [foreground, background] of pairs) {
    assert.ok(contrastRatio(tokenValue(dark, foreground), tokenValue(dark, background)) >= 4.5, foreground + '/' + background + ' koyu tema kontrastı AA altında');
  }
});

test('tema seçicisi cihaz tercihini ve SSR erken uygulamasını taşır', () => {
  assert.match(theme, /export function ThemeSelector\s*\(/u);
  assert.match(theme, /localStorage\.getItem\(THEME_STORAGE_KEY\)/u);
  assert.match(theme, /localStorage\.setItem\(THEME_STORAGE_KEY,\s*next\)/u);
  assert.match(theme, /document\.documentElement\.dataset\.theme\s*=\s*resolved/u);
  assert.match(settings, /<ThemeSelector\s*\/>/u);
  assert.match(layout, /id="theme-init"/u);
  assert.match(layout, /localStorage\.getItem\('editorbakis-theme'\)/u);
  assert.match(layout, /document\.documentElement\.dataset\.theme\s*=\s*theme/u);
  assert.match(layout, /suppressHydrationWarning/u);
});
