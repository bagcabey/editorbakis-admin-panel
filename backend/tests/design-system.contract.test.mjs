import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const css = await readFile(new URL('../src/app/globals.css', import.meta.url), 'utf8');
const icons = await readFile(new URL('../src/app/icons.tsx', import.meta.url), 'utf8');

test('tasarım token sözleşmesi semantik paleti ve tipografiyi tanımlar', () => {
  for (const token of [
    '--color-plum: #653c60',
    '--color-plum-deep: #432d45',
    '--color-yellow: #f2d35c',
    '--color-sage: #b9d6b0',
    '--color-sky: #b7d7db',
    '--color-error: #b44d46',
    '--focus-ring:',
    '--font-display:',
    '--font-ui:',
    '--font-data:',
  ]) {
    assert.ok(css.includes(token), `Eksik tasarım token'ı: ${token}`);
  }
});

test('etkileşim durumları klavye odağı, disabled ve hata sözleşmesini taşır', () => {
  assert.match(css, /:focus-visible/);
  assert.match(css, /button:disabled/);
  assert.match(css, /input:disabled/);
  assert.match(css, /\.form-error/);
  assert.match(css, /\.global-error/);
  assert.match(css, /prefers-reduced-motion/);
});

test('taşma ve responsive drawer/form kuralları tanımlıdır', () => {
  assert.match(css, /overflow-wrap:\s*anywhere/);
  assert.match(css, /\.panel,\s*\.panel > \*,\s*\.workshop-card/);
  assert.match(css, /\.drawer\s*\{[^}]*overscroll-behavior:\s*contain/s);
  assert.match(css, /\.inline-form\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(css, /@media \(max-width: 800px\)[\s\S]*\.drawer\s*\{[^}]*width:\s*100%/);
  assert.match(css, /@media \(max-width: 520px\)[\s\S]*\.inline-form\s*\{[^}]*display:\s*grid/s);
});

test('erişilebilirlik katmanı uzun menü, klavye, durumlar ve kontrast modlarını kapsar', () => {
  assert.match(css, /\.sidebar\s*\{[^}]*overflow-y:\s*auto/s);
  assert.match(css, /scrollbar-gutter:\s*stable/);
  assert.match(css, /\.sidebar nav button:focus-visible[\s\S]*outline:\s*3px solid var\(--yellow\)/);
  assert.match(css, /\.sr-only,\s*\.visually-hidden/);
  assert.match(css, /\.loading-screen\[aria-busy="true"\]/);
  assert.match(css, /\.empty,\s*\.table-empty\s*\{[^}]*border:\s*1px dashed/s);
  assert.match(css, /@media \(prefers-contrast: more\)/);
  assert.match(css, /@media \(forced-colors: active\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*transform:\s*none/s);
});

test('erişilebilirlik katmanı mobilde taşan içerik ve dokunma hedeflerini korur', () => {
  assert.match(css, /\.sidebar nav button,\s*\.user-chip,\s*\.logout,\s*\.icon-button,\s*\.button,\s*\.link-button,\s*\.text-button,\s*\.remove-button\s*\{[^}]*min-height:\s*44px/s);
  assert.match(css, /@media \(max-width: 800px\)[\s\S]*\.sidebar nav\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(css, /@media \(max-width: 800px\)[\s\S]*\.table-row\s*\{[^}]*minmax\(0, 1fr\)/s);
  assert.match(css, /input:user-invalid[\s\S]*border-color:\s*var\(--color-error\)/s);
});

test('tek çizgi ikon API’si erişilebilir isimlendirmeyi destekler', () => {
  assert.match(icons, /export type IconName/);
  assert.match(icons, /export function Icon/);
  assert.match(icons, /stroke="currentColor"/);
  assert.match(icons, /strokeLinecap="round"/);
  assert.match(icons, /focusable="false"/);
  assert.match(icons, /aria-label': title/);
  assert.match(icons, /'aria-hidden': true/);
  assert.match(icons, /export function LogoMark/);
  assert.match(icons, /src="\/brand\/editor-bakis-logo\.svg"/);
  assert.doesNotMatch(icons, /[\u{1F300}-\u{1FAFF}]/u, 'İkon kaynağında emoji bulunmamalı');
});
