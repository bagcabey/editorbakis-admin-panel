import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const layoutPath = join(testsDirectory, '..', 'src', 'app', 'layout.tsx');

test('root layout SSR metadata içerir', async () => {
  const source = await readFile(layoutPath, 'utf8');

  assert.match(source, /import type \{ Metadata \} from 'next';/);
  assert.match(source, /export const metadata: Metadata = \{[\s\S]*title: 'Editör Bakış Admin Paneli',[\s\S]*description: 'Editör Bakış ekibinin atölye, işler ve ortak çalışma süreçlerini yönettiği çalışma alanı\.',[\s\S]*\};/);
  assert.match(source, /<html lang="tr"[^>]*>/);
});
