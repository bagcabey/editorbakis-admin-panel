import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const css = await readFile(new URL('../src/app/panel/panel.css', import.meta.url), 'utf8');
const layout = await readFile(new URL('../src/app/layout.tsx', import.meta.url), 'utf8');
const app = await readFile(new URL('../src/app/panel/panel-app.tsx', import.meta.url), 'utf8');
const ui = await readFile(new URL('../src/app/panel/ui.tsx', import.meta.url), 'utf8');
const settings = await readFile(new URL('../src/app/panel/screens/ayarlar.tsx', import.meta.url), 'utf8');

function tokenPattern(name, value) {
  return new RegExp(name + '\\s*:\\s*' + value, 'u');
}

test('yeni panel tasarım token sözleşmesi semantik paleti ve tipografiyi tanımlar', () => {
  for (const [name, value] of [
    ['--masa', '#dfe6eb'],
    ['--sutun', '#ccd6dd'],
    ['--kagit', '#fff'],
    ['--murekkep', '#132630'],
    ['--kursun', '#4a5b65'],
    ['--mavi', '#1b55a8'],
    ['--kirmizi', '#bd2b27'],
    ['--yesil', '#1d6a47'],
    ['--sari', '#6e4c00'],
  ]) {
    assert.match(css, tokenPattern(name, value), 'Eksik tasarım tokenı: ' + name);
  }
  assert.match(layout, /variable\s*:\s*['"]--font-govde['"]/u);
  assert.match(layout, /variable\s*:\s*['"]--font-kitap['"]/u);
  assert.match(css, /font:[^;]*var\(--font-govde\)/u);
  assert.match(css, /font:[^;]*var\(--font-kitap\)/u);
});
test('etkileşim durumları klavye odağı, disabled ve hata sözleşmesini taşır', () => {
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--mavi\)/u);
  assert.match(css, /\.dg:disabled\s*\{[^}]*cursor:\s*not-allowed/u);
  assert.match(settings, /disabled=\{/u);
  assert.match(css, /\.uyari\s*\{/u);
  assert.match(ui, /role="alert"/u);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/u);
});

test('taşma ve responsive panel/form kuralları tanımlıdır', () => {
  assert.match(css, /\.kabuk\s*\{[^}]*grid-template-columns:\s*232px\s+minmax\(0,\s*1fr\)/u);
  assert.match(css, /main\s*\{[^}]*min-width:\s*0/u);
  assert.match(css, /\.pg\s*\{[^}]*display:\s*grid/u);
  assert.match(css, /\.arac\s*\{[^}]*flex-wrap:\s*wrap/u);
  assert.match(css, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.kabuk\s*\{\s*display:\s*block/u);
  assert.match(css, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.menu\s*\{[^}]*position:\s*fixed/u);
});

test('erişilebilirlik katmanı menü, klavye, durumlar ve düşük hareket tercihlerini kapsar', () => {
  assert.match(app, /<nav\s+className="menu genis-menu"\s+aria-label="Ana menü">/u);
  assert.match(css, /\.yan\s*\{[^}]*height:\s*100dvh/u);
  assert.match(css, /:focus-visible/u);
  assert.match(css, /\.gizli-etiket\s*\{[^}]*clip-path:\s*inset\(50%\)/u);
  assert.match(ui, /className="yukleniyor"\s+role="status"/u);
  assert.match(ui, /className="bos"/u);
  assert.match(css, /\.bos\s*\{/u);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?scroll-behavior:\s*auto/u);
});

test('mobil menü ve panel düğmeleri erişilebilir dokunma hedeflerini korur', () => {
  assert.match(css, /\.menu\s+a\s*\{[^}]*min-height:\s*50px/u);
  assert.match(css, /\.altmenu\s+button\s*,\s*\.altmenu\s+a\s*\{[^}]*min-height:\s*46px/u);
  assert.match(css, /\.dg\s*\{[^}]*min-height:\s*46px/u);
  assert.match(css, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.menu\s+a\s*\{[^}]*min-height:\s*56px/u);
});

test('tek çizgi ikon APIsi metinle birlikte dekoratif SVG kullanır', () => {
  assert.match(ui, /export const Icon\s*=\s*\(\{\s*name\s*\}:\s*\{\s*name:\s*string\s*\}\)/u);
  assert.match(ui, /<svg\s+className="ik"\s+viewBox="0 0 24 24"\s+aria-hidden="true">/u);
  assert.match(css, /\.ik\s*\{[^}]*stroke:\s*currentColor[^}]*stroke-linecap:\s*round/u);
  assert.match(app, /<Icon\s+name=\{[^}]+\}\s*\/>(?:\{text\}|\{item\.label\}|\{item\.short\})/u);
  assert.doesNotMatch(ui + '\n' + app, /[\u{1F300}-\u{1FAFF}]/u, 'panel ikon kaynağında emoji bulunmamalı');
});
