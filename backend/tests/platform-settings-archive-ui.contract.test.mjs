import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

const root = process.cwd();
const read = (relativePath) => readFile(join(root, relativePath), 'utf8');

function expectMatch(source, pattern, label) {
  assert.match(source, pattern, `EKSİK: ${label}`);
}

test('yeni panel ayarları bildirim, oturum ve izin API sözleşmelerini sunar', async () => {
  const [ui, preferences, sessions, session, revokeAll, leave] = await Promise.all([
    read('src/app/panel/screens/ayarlar.tsx'),
    read('src/app/api/notifications/preferences/route.ts'),
    read('src/app/api/settings/sessions/route.ts'),
    read('src/app/api/settings/sessions/[sessionId]/route.ts'),
    read('src/app/api/settings/sessions/revoke-all/route.ts'),
    read('src/app/api/leave-requests/route.ts'),
  ]);
  expectMatch(ui, /export\s+default\s+function\s+AyarlarScreen[\s\S]*?PageHead\s+title=['"]Ayarlar['"]/u, 'yeni Ayarlar ekranı');
  expectMatch(ui, /\/api\/notifications\/preferences/u, 'bildirim tercihleri API');
  expectMatch(ui, /['"]PATCH['"]\s*,\s*\{\s*version:\s*value\.version/u, 'bildirim tercihlerinde sürüm gönderimi');
  expectMatch(ui, /\/api\/settings\/sessions/u, 'oturum listesi API');
  expectMatch(ui, /\/api\/settings\/sessions\/revoke-all/u, 'tüm oturumları kapatma API');
  expectMatch(ui, /\/api\/leave-requests\?scope=mine/u, 'kişisel izin listesi API');
  expectMatch(ui, /version:\s*confirm\.request\.version/u, 'izin iptalinde sürüm gönderimi');
  expectMatch(ui, /status:\s*['"]cancelled['"]/u, 'izin iptal durumu');
  expectMatch(ui, /<Loadable\s+loading=\{state\.loading\}\s+error=\{state\.error\}\s+onRetry=\{state\.reload\}/u, 'ayarlar yükleniyor/hata/yenileme durumu');
  expectMatch(ui, /<Dialog\s+title=/u, 'oturum ve izin için ikinci adım penceresi');
  expectMatch(ui, /disabled=\{busy\}/u, 'ayarlar yazma eylemleri çift gönderime kilitleniyor');
  expectMatch(preferences, /export\s+async\s+function\s+PATCH/u, 'bildirim tercihleri PATCH ucu');
  expectMatch(sessions, /export\s+async\s+function\s+GET/u, 'oturum GET ucu');
  expectMatch(session, /export\s+async\s+function\s+DELETE/u, 'tek oturum DELETE ucu');
  expectMatch(revokeAll, /export\s+async\s+function\s+POST/u, 'tüm oturum POST ucu');
  expectMatch(leave, /scope\s*===\s*['"]workspace['"]/u, 'izin workspace kapsamı rol kontrollü');
  expectMatch(leave, /owner_id\s*=\s*\$2::uuid/u, 'izin mine kapsamı kullanıcı sahibine bağlı');
});

test('eser, atölye, yazar ve katalog yaşam döngüleri yeni panel ekranlarıyla eşleşir', async () => {
  const [panel, works, workshops, workRoute, workshopRoute, workshopRestore, authorRoute, authorRestore, catalogRoute] = await Promise.all([
    read('src/app/panel/screens/yonetim.tsx'),
    read('src/app/panel/screens/eserler.tsx'),
    read('src/app/panel/screens/atolyeler.tsx'),
    read('src/app/api/library-works/[workId]/route.ts'),
    read('src/app/api/workshops/[cohortId]/route.ts'),
    read('src/app/api/workshops/[cohortId]/restore/route.ts'),
    read('src/app/api/authors/[authorId]/route.ts'),
    read('src/app/api/authors/[authorId]/restore/route.ts'),
    read('src/app/api/admin/catalog/[catalogId]/route.ts'),
  ]);

  expectMatch(workRoute, /export\s+async\s+function\s+PATCH[\s\S]*?status[\s\S]*?version/u, 'eser yaşam döngüsü PATCH ucu');
  expectMatch(works, /api<WorkDetailResponse>\(path,\s*['"]PATCH['"][\s\S]*?status\s*\}/u, 'eser arşiv durumu yeni API ile değişiyor');
  expectMatch(works, /Arşive kaldır/u, 'eser arşivleme düğmesi');
  expectMatch(works, /Arşivden çıkar/u, 'eser arşivden çıkarma düğmesi');
  expectMatch(works, /version:\s*detail\.work\.version/u, 'eser yaşam döngüsü sürüm gönderiyor');
  expectMatch(workshops, /api\(`\/api\/workshops\/\$\{encodeURIComponent\(id\)\}\?version=/u, 'atölye arşivleme sürüm querysi');
  expectMatch(workshops, /\/restore`\s*,\s*['"]POST['"]/u, 'atölye geri alma rotası');
  expectMatch(workshops, /Atölyeyi arşivle[\s\S]*?Arşivden geri getir/u, 'atölye yaşam döngüsü ikinci adım metinleri');
  expectMatch(workshopRoute, /export\s+async\s+function\s+DELETE/u, 'atölye arşivleme DELETE ucu');
  expectMatch(workshopRestore, /export\s+async\s+function\s+POST[\s\S]*?VERSION_CONFLICT/u, 'atölye geri alma sürüm kontrolü');

  const authors = panel.slice(panel.indexOf('function AuthorsTab()'), panel.indexOf('type AnnouncementDraft'));
  expectMatch(authors, /api\(\s*`\/api\/authors\/\$\{confirm\.id\}`\s*,\s*['"]DELETE['"]\s*,\s*\{\s*version:/u, 'yazar arşivleme panel payloadı');
  expectMatch(authors, /api\(\s*`\/api\/authors\/\$\{author\.id\}\/restore`\s*,\s*['"]POST['"]\s*,\s*\{\s*version:/u, 'yazar geri alma panel payloadı');
  expectMatch(authorRoute, /export\s+async\s+function\s+DELETE[\s\S]*?VERSION_CONFLICT/u, 'yazar arşivleme sürüm kontrolü');
  expectMatch(authorRestore, /export\s+async\s+function\s+POST[\s\S]*?VERSION_CONFLICT/u, 'yazar geri alma sürüm kontrolü');

  const services = panel.slice(panel.indexOf('function EditDialog'), panel.indexOf('function AuthorsTab()'));
  expectMatch(services, /api(?:<[^>]+>)?\(\s*`\/api\/admin\/catalog\/\$\{item\.id\}`\s*,\s*['"]PATCH['"][\s\S]*?version:/u, 'katalog yaşam döngüsü panel payloadı');
  expectMatch(services, /status:\s*active\s*\?\s*['"]active['"]\s*:\s*['"]inactive['"]/u, 'katalog etkinlik durumu panelden değişiyor');
  expectMatch(services, /Arşivde/u, 'katalog arşiv durumu görünür');
  expectMatch(catalogRoute, /export\s+async\s+function\s+PATCH[\s\S]*?catalog\.item\.updated[\s\S]*?VERSION_CONFLICT/u, 'katalog yaşam döngüsü sürüm kontrolü');
});
