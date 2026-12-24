import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDirectory = fileURLToPath(new URL('..', import.meta.url));
const panelDirectory = join(backendDirectory, 'src', 'app', 'panel');

async function readPanelSource(file) {
  return readFile(join(panelDirectory, file), 'utf8');
}

test('yeni panel takvim formu native tarih-saat alanlarını ve profil saat dilimini taşır', async () => {
  const source = await readPanelSource('screens/takvim.tsx');
  assert.match(source, /const ZONE\s*=\s*['"]Europe\/Istanbul['"]/);
  assert.match(source, /<input\s+type="date"\s+value=\{form\.day\}\s+onChange=\{\(event\) => update\('day', event\.target\.value\)\}/);
  assert.match(source, /<input\s+type="time"\s+value=\{form\.startsAt\}\s+onChange=\{\(event\) => update\('startsAt', event\.target\.value\)\}/);
  assert.match(source, /<input\s+type="time"\s+value=\{form\.endsAt\}\s+onChange=\{\(event\) => update\('endsAt', event\.target\.value\)\}/);
  assert.match(source, /api\(\s*['"]\/api\/calendar['"]\s*,\s*['"]POST['"]\s*,\s*\{[\s\S]*?timezone:\s*ZONE[\s\S]*?startsAt:\s*isoAt\(value\.day, value\.startsAt\)[\s\S]*?endsAt:\s*isoAt\(value\.day, value\.endsAt\)/);
});

test('takvim gönderimi kontrollü alanların güncel değerlerini gönderir', async () => {
  const source = await readPanelSource('screens/takvim.tsx');
  assert.match(source, /const \[form, setForm\] = useState\(initial\)/);
  assert.match(source, /const update = \(field: keyof typeof form, value: string\) => setForm\(\(current\) => \(\{ \.\.\.current, \[field\]: value \}\)\)/);
  assert.match(source, /onSubmit\(\{ \.\.\.form, title: form\.title\.trim\(\) \}\)/);
  assert.match(source, /onSubmit: \(value: typeof initial\) => Promise<void>/);
});

test('takvim yerel saat serileştirmesini ve zorunlu aralık doğrulamasını korur', async () => {
  const source = await readPanelSource('screens/takvim.tsx');
  assert.match(source, /function isoAt\(day: string, time: string\): string\s*\{\s*return `\$\{day\}T\$\{time\}:00\+03:00`;\s*\}/);
  assert.match(source, /if \(!form\.title\.trim\(\) \|\| !form\.day \|\| !form\.startsAt \|\| !form\.endsAt\)\s*\{\s*setError\('Başlık, gün ve başlangıç-bitiş saatleri gerekli\.'\);\s*return;/);
  assert.match(source, /if \(form\.endsAt <= form\.startsAt\)\s*\{\s*setError\('Bitiş saati başlangıç saatinden sonra olmalı\.'\);\s*return;/);
});
