import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const css = await readFile(new URL('../src/app/panel/profil.css', import.meta.url), 'utf8');
const screen = await readFile(new URL('../src/app/panel/screens/profil.tsx', import.meta.url), 'utf8');

test('Profilim vurguları yeni panelin kontrollü semantik renklerini korur', () => {
  assert.match(screen, /className="kutu profil-purpose"/u);
  assert.match(css, /\.profil-interest-option:hover\s*,\s*\.profil-interest-option\[aria-pressed=true\]\s*\{[^}]*border-color:\s*var\(--mavi\)[^}]*background:\s*var\(--mavi-acik\)[^}]*color:\s*var\(--murekkep\)/u);
  assert.match(css, /\.profil-dirty\s*\{[^}]*background:\s*var\(--sari-acik\)[^}]*color:\s*var\(--sari\)/u);
  assert.match(css, /\.profil-link-danger\s*\{[^}]*color:\s*var\(--kirmizi-yazi\)/u);
  assert.match(css, /\.profil-summary-list\s+li\s*\{[^}]*border-bottom:\s*1px solid var\(--masa\)/u);
});
