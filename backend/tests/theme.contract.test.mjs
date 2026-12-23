import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const css = await readFile(new URL('../src/app/globals.css', import.meta.url), 'utf8');
const layout = await readFile(new URL('../src/app/layout.tsx', import.meta.url), 'utf8');
const theme = await readFile(new URL('../src/app/theme.tsx', import.meta.url), 'utf8');
const workspace = await readFile(new URL('../src/app/workspace-app.tsx', import.meta.url), 'utf8');

function blockAfter(source, marker) {
  const markerIndex = source.indexOf(marker);
  assert.notEqual(markerIndex, -1, `tema bloğu bulunamadı: ${marker}`);
  const open = source.indexOf('{', markerIndex);
  const close = source.indexOf('}', open);
  assert.ok(open > markerIndex && close > open, `tema bloğu kapanmıyor: ${marker}`);
  return source.slice(open + 1, close);
}

function tokenNames(block) {
  return [...block.matchAll(/--([a-z0-9-]+)\s*:/g)].map((match) => match[1]);
}

function tokenValue(block, name) {
  const value = block.match(new RegExp(`--${name}\\s*:\\s*(#[0-9a-f]{3,8})`, 'i'))?.[1];
  assert.ok(value, `kontrast testi için hex token bulunamadı: ${name}`);
  return value;
}

function relativeLuminance(hex) {
  const channels = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset + 1, offset + 3), 16) / 255);
  const linear = channels.map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return (0.2126 * linear[0]) + (0.7152 * linear[1]) + (0.0722 * linear[2]);
}

function contrastRatio(foreground, background) {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  return (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
}

const light = blockAfter(css, '/* Theme contract');
const dark = blockAfter(css, ":root[data-theme='dark']");

test('açık ve koyu tema token kümeleri eksiksiz eşleşir', () => {
  const lightTokens = tokenNames(light);
  const darkTokens = tokenNames(dark);
  assert.ok(lightTokens.length > 0, 'açık tema token kümesi boş');
  assert.deepEqual([...new Set(darkTokens)].sort(), [...new Set(lightTokens)].sort());
});

test('koyu temanın temel metin ve durum çiftleri WCAG AA kontrastını korur', () => {
  const pairs = [
    ['ink', 'paper'],
    ['soft', 'surface'],
    ['faint', 'surface'],
    ['on-plum', 'plum'],
    ['on-error', 'color-error'],
    ['color-error-text', 'color-error-soft'],
    ['warning-text', 'yellow-soft'],
    ['success-text', 'sage-soft'],
  ];
  for (const [foreground, background] of pairs) {
    assert.ok(contrastRatio(tokenValue(dark, foreground), tokenValue(dark, background)) >= 4.5, `${foreground}/${background} koyu tema kontrastı AA altında`);
  }
});

test('tema seçicisi cihaz tercihini ve SSR erken uygulamasını taşır', () => {
  assert.match(theme, /export function ThemeSelector/);
  assert.match(theme, /localStorage\.getItem\(THEME_STORAGE_KEY\)/);
  assert.match(theme, /localStorage\.setItem\(THEME_STORAGE_KEY, next\)/);
  assert.match(theme, /document\.documentElement\.dataset\.theme/);
  assert.match(workspace, /<ThemeSelector\s*\/>/);
  assert.match(layout, /id="theme-init"/);
  assert.match(layout, /localStorage\.getItem\('editorbakis-theme'\)/);
  assert.match(layout, /document\.documentElement\.dataset\.theme = theme/);
  assert.match(layout, /suppressHydrationWarning/);
});
