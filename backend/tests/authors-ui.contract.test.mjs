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

function expectMatch(source, pattern, label) {
  assert.match(source, pattern, `EKSİK: ${label}`);
}

test('yazar yaşam döngüsü yeni yönetim panelinde admin sınırı, sürüm ve güvenli durumlarla bağlıdır', async () => {
  const [panel, panelApp, collection, detail, restore] = await Promise.all([
    readFile(join(backendDirectory, 'src', 'app', 'panel', 'screens', 'yonetim.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'panel', 'panel-app.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'authors', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'authors', '[authorId]', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'authors', '[authorId]', 'restore', 'route.ts'), 'utf8'),
  ]);
  const authors = section(panel, 'function AuthorDialog', 'type AnnouncementDraft');

  expectMatch(panelApp, /admin:\s*\[[\s\S]*?view:\s*['"]yonetim['"]/u, 'Yönetim menüsü yalnız admin rolünde tanımlı');
  expectMatch(panelApp, /lead_editor:\s*\[[\s\S]*?INFO/u, 'baş editör menüsü yeni salt-okur düzeninde');
  assert.doesNotMatch(panelApp, /lead_editor:\s*\[[\s\S]*?view:\s*['"]yonetim['"]/u);
  assert.doesNotMatch(panelApp, /editor:\s*\[[\s\S]*?view:\s*['"]yonetim['"]/u);
  expectMatch(panel, /me\.role\s*!==\s*['"]admin['"][\s\S]*?Yönetim ekranına erişim yetkin yok/u, 'Yönetim ekranı admin dışı rolü reddediyor');

  expectMatch(authors, /useApi<\{\s*authors:\s*Author\[\]\s*\}>\(\s*['"]\/api\/authors['"]\s*\)/u, 'yazar listesi yeni panel API rotasını kullanıyor');
  expectMatch(authors, /api(?:<[^>]+>)?\(\s*`\/api\/authors\/\$\{author\.id\}`\s*,\s*['"]PATCH['"]\s*,\s*\{[\s\S]*?version:\s*author\.version[\s\S]*?displayName[\s\S]*?email[\s\S]*?phone/u, 'yazar düzenleme payloadı sürüm ve izinli alanlarla sınırlı');
  expectMatch(authors, /api\(\s*`\/api\/authors\/\$\{confirm\.id\}`\s*,\s*['"]DELETE['"]\s*,\s*\{\s*version:\s*confirm\.version\s*\}\s*\)/u, 'yazar arşivleme sürüm gönderiyor');
  expectMatch(authors, /api\(\s*`\/api\/authors\/\$\{author\.id\}\/restore`\s*,\s*['"]POST['"]\s*,\s*\{\s*version:\s*author\.version\s*\}\s*\)/u, 'yazar geri alma sürüm gönderiyor');
  expectMatch(authors, /<Dialog\s+title=['"]Yazarı arşivle['"]/u, 'arşivleme ikinci adım penceresiyle korunuyor');
  assert.doesNotMatch(authors, /\b(?:prompt|alert)\s*\(/u, 'native prompt/alert kullanılmıyor');
  assert.doesNotMatch(authors, /window\.confirm\s*\(/u, 'native confirm kullanılmıyor');
  expectMatch(authors, /<SectionState\s+loading=\{state\.loading\}\s+error=\{state\.error\}\s+reload=\{state\.reload\}/u, 'yazar listesinde yükleniyor/hata/yenileme durumu var');
  expectMatch(authors, /state\.data\.authors\.length\s*\?\s*state\.data\.authors\.map/u, 'dolu ve boş yazar listesi ayrımı var');
  expectMatch(authors, /Henüz yazar kaydı yok/u, 'yazar boş durumu eylem bağlamıyla gösteriliyor');
  expectMatch(authors, /errorText\(caught\)/u, 'yazma hatası kullanıcıya aktarılıyor');
  expectMatch(authors, /disabled=\{busy\}/u, 'yazar yaşam döngüsü eylemleri çift gönderime kilitleniyor');

  expectMatch(collection, /assertAllowedFields\(body,\s*\[['"]displayName['"],\s*['"]email['"],\s*['"]phone['"],\s*['"]privateNotes['"]\]\)/u, 'yazar oluşturma alan allow-listi');
  expectMatch(detail, /assertAllowedFields\(body,\s*\[['"]version['"],\s*['"]displayName['"],\s*['"]email['"],\s*['"]phone['"],\s*['"]privateNotes['"]\]\)/u, 'yazar güncelleme alan allow-listi');
  expectMatch(detail, /export\s+async\s+function\s+DELETE[\s\S]*?requireVersion\(body\.version\)[\s\S]*?VERSION_CONFLICT/u, 'yazar arşivleme optimistic concurrency');
  expectMatch(restore, /export\s+async\s+function\s+POST[\s\S]*?requireVersion\(body\.version\)[\s\S]*?VERSION_CONFLICT/u, 'yazar geri alma optimistic concurrency');
});
