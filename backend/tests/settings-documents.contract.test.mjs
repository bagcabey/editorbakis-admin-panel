import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const frontend = await readFile(new URL('../src/app/workspace-app.tsx', import.meta.url), 'utf8');

function section(start, end) {
  const from = frontend.indexOf(start);
  const to = frontend.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `${start} bölümü bulunamadı`);
  return frontend.slice(from, to);
}

test('Ayarlar ekranı kişisel ve yönetici tercihlerini gerçek API sürümleriyle kaydeder', () => {
  const settings = section('function Settings', 'function OperationalModule');
  assert.match(settings, /api<\{ user: UserSettings; workspace: WorkspaceSettings \}>\('\/api\/settings'\)/);
  assert.match(settings, /method: 'PATCH'/);
  assert.match(settings, /userVersion: userSettings\.version/);
  assert.match(settings, /workspaceVersion: workspaceSettings\.version/);
  assert.match(settings, /defaultSection/);
  assert.match(settings, /retentionDays/);
});

test('Belgelerim yalnızca backend download policy izin verirse indirme bağlantısı açar', () => {
  const documents = section('function DocumentsModule', 'function OperationalModule');
  assert.match(documents, /item\.download\.available/);
  assert.match(documents, /href=\{item\.download\.href\}/);
  assert.match(documents, /download=\{item\.originalName\}/);
  assert.match(documents, /Tarama tamamlanınca indirme açılır/);
});
