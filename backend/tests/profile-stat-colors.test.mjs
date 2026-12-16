import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');

test('Profilim istatistikleri kontrollü Editör Bakış vurgu renklerini korur', () => {
  assert.match(css, /\.profile-stat-grid>div:nth-child\(1\)\{[^}]*background:var\(--yellow-soft\)/);
  assert.match(css, /\.profile-stat-grid>div:nth-child\(2\)\{[^}]*background:var\(--plum-soft\)/);
  assert.match(css, /\.profile-stat-grid>div:nth-child\(3\)\{[^}]*background:var\(--sage-soft\)/);
  assert.match(css, /\.profile-stat-grid>div:nth-child\(1\)\{[^}]*color:var\(--ink\)/);
  assert.match(css, /\.profile-stat-grid>div:nth-child\(2\)\{[^}]*color:var\(--plum\)/);
  assert.match(css, /\.profile-stat-grid>div:nth-child\(3\)\{[^}]*color:#31583b/);
  assert.match(css, /\.profile-stat-grid>div small\{color:inherit\}/);
});
