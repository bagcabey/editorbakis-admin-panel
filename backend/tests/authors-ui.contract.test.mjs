import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const backendDirectory = process.cwd();

function section(source, start, end) {
  const startIndex = source.indexOf(start);
  assert.notEqual(startIndex, -1, `${start} bölümü bulunamadı`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(endIndex, -1, `${start} bölümü ${end} öncesinde kapanmıyor`);
  return source.slice(startIndex, endIndex);
}

test('yazar UI yaşam döngüsü API kontratına, URL filtresine ve güvenli durumlara bağlıdır', async () => {
  const [frontend, collection, detail, restore] = await Promise.all([
    readFile(join(backendDirectory, 'src', 'app', 'workspace-app.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'authors', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'authors', '[authorId]', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'authors', '[authorId]', 'restore', 'route.ts'), 'utf8'),
  ]);
  const authors = section(frontend, 'function AuthorsModule', 'function MessagesModule');

  assert.match(authors, /\/api\/authors/u);
  assert.match(authors, /method: 'PATCH'/u);
  assert.match(authors, /body: JSON\.stringify\(\{ version: selected\.version, displayName: editDisplayName, email: editEmail \|\| null, phone: editPhone \|\| null \}\)/u);
  assert.match(authors, /method: 'DELETE'/u);
  assert.match(authors, /\/restore`/u);
  assert.match(authors, /headers: \{ 'idempotency-key': crypto\.randomUUID\(\) \}/u);
  assert.match(authors, /prompt\(\{ title: 'Yazarı arşivle'/u);
  assert.match(authors, /required: true/u);

  assert.match(authors, /authorFilter/u);
  assert.match(authors, /Aktif/u);
  assert.match(authors, /Arşiv/u);
  assert.match(authors, /Tümü/u);
  assert.match(authors, /setFilter\(filterFromLocation\(\)\)/u);
  assert.match(authors, /filter === 'all' \|\| author\.status === filter/u);

  assert.match(authors, /Bu kayıt başka biri tarafından değişti\. Güncel kaydı yenile/u);
  assert.match(authors, /Güncel kaydı yenile/u);
  assert.match(authors, /status === 403/u);
  assert.match(authors, /sunucu tarafından reddedildi/u);
  assert.match(authors, /createBusyRef/u);
  assert.match(authors, /saveBusyRef/u);
  assert.match(authors, /aria-busy=\{saving\}/u);
  assert.match(authors, /aria-busy=\{Boolean\(archiveBusy\)\}/u);
  assert.match(authors, /useDialogAccessibility\(Boolean\(selected\)/u);
  assert.match(authors, /onRetry=\{\(\) => \{ void load\(\); \}\}/u);

  assert.match(collection, /assertAllowedFields\(body, \['displayName', 'email', 'phone', 'privateNotes'\]\)/u);
  assert.match(detail, /assertAllowedFields\(body, \['version', 'displayName', 'email', 'phone', 'privateNotes'\]\)/u);
  assert.match(detail, /export async function DELETE/u);
  assert.match(detail, /requireVersion\(body\.version\)/u);
  assert.match(detail, /VERSION_CONFLICT/u);
  assert.match(restore, /export async function POST/u);
  assert.match(restore, /requireVersion\(body\.version\)/u);
  assert.match(restore, /VERSION_CONFLICT/u);
});
