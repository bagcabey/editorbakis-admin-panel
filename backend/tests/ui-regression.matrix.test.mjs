import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const sourceDirectory = join(backendDirectory, 'src', 'app', 'panel');

async function read(relativePath) {
  return readFile(join(backendDirectory, relativePath), 'utf8');
}

async function readPanel(relativePath) {
  return readFile(join(sourceDirectory, relativePath), 'utf8');
}

async function readPanelSources() {
  const files = (await readdir(sourceDirectory, { recursive: true }))
    .filter((file) => /\.(?:ts|tsx)$/u.test(file));
  return Promise.all(files.map((file) => readFile(join(sourceDirectory, file), 'utf8')));
}

test('UI regresyon matrisi: yeni panel ana ekranları form, hata ve boş durum sözleşmesini taşıyor', async () => {
  const views = {
    calendar: await readPanel('screens/takvim.tsx'),
    workshops: await readPanel('screens/atolyeler.tsx'),
    works: await readPanel('screens/eserler.tsx'),
    team: await readPanel('screens/ekip.tsx'),
    profile: await readPanel('screens/profil.tsx'),
    settings: await readPanel('screens/ayarlar.tsx'),
    management: await readPanel('screens/yonetim.tsx'),
  };

  const expectations = [
    ['Takvim formu', views.calendar, /\/api\/calendar/, /role="alert"/, /Bu ay için kayıt yok\./u, /type="date"/, /type="time"/],
    ['Atölyeler formu', views.workshops, /\/api\/workshops/, /canManage/, /Henüz aktif atölye yok\./u, /at-form-error/],
    ['Eserler formu', views.works, /\/api\/library-works/, /\/api\/assignments|GorevVerDialog|Görevi değiştir/u, /Henüz eser yok\./u, /role="alert"/],
    ['Ekip formu', views.team, /\/api\/team/, /\/api\/expertise/, /type="email"/, /role="alert"/],
    ['Profil formu', views.profile, /\/api\/profile/, /Bu profil bulunamadı\./u, /Profilin henüz boş/u, /role="alert"/],
    ['Ayarlar oturum ve kişisel akışları', views.settings, /\/api\/settings\/sessions/, /\/api\/notifications\/preferences/, /\/api\/leave-requests/, /Tüm oturumları kapat/u, /role="alert"/],
    ['Hizmet kataloğu yönetimi', views.management, /\/api\/admin\/catalog/, /Yeni hizmet/u, /Henüz hizmet kaydı yok\./u, /role="alert"/],
  ];

  for (const [label, view, ...patterns] of expectations) {
    for (const pattern of patterns) assert.match(view, pattern, `${label}: ${pattern} bulunamadı`);
  }
});

test('UI regresyon matrisi: yeni panel kaynaklarında console/debugger riski yok', async () => {
  const source = (await readPanelSources()).join('\n');
  assert.doesNotMatch(source, /\bconsole\s*\./u, 'yeni panel UI console çağrısı içeriyor');
  assert.doesNotMatch(source, /\bdebugger\b/u, 'yeni panel UI debugger içeriyor');
});

test('UI regresyon matrisi: eser ve atölye arşiv/kurtarma görünümü sahiplik ve sürüm kilidini taşır', async () => {
  const [works, workshops] = await Promise.all([
    readPanel('screens/eserler.tsx'),
    readPanel('screens/atolyeler.tsx'),
  ]);

  for (const [label, view, patterns] of [
    ['Eserler', works, [
      /filter === 'archived'/,
      /detail\.work\.status === 'archived'/,
      /version: detail\.work\.version/,
      /Arşivden çıkar/u,
    ]],
    ['Atölyeler', workshops, [
      /filter === 'archived'/,
      /const archive = \(\) =>/,
      /const restore = \(\) =>/,
      /versionValue\(workshop\.version\)/,
      /Arşivden geri getir/u,
    ]],
  ]) {
    for (const pattern of patterns) assert.match(view, pattern, `${label}: ${pattern} bulunamadı`);
  }
  assert.match(works, /assignmentAllowed = me\.role === 'admin' && worksApi\.data\?\.canEdit === true/);
  assert.match(workshops, /const canManage = detail\.data\?\.workshop\.canManage === true/);
});

test('route contract regresyonu: yeni panel mutasyon route\'ları bilinmeyen alanı reddetmeli', async () => {
  const routes = [
    ['POST /api/library-works', 'src/app/api/library-works/route.ts'],
    ['PATCH /api/library-works/[workId]', 'src/app/api/library-works/[workId]/route.ts'],
    ['POST /api/assignments', 'src/app/api/assignments/route.ts'],
    ['PATCH /api/board/[taskId]', 'src/app/api/board/[taskId]/route.ts'],
    ['POST /api/team/invitations', 'src/app/api/team/invitations/route.ts'],
  ];

  for (const [label, path] of routes) {
    const source = await read(path);
    assert.match(source, /assertAllowedFields\s*\(\s*body\s*,/u, `${label}: UNKNOWN_FIELD allow-list eksik`);
  }
});

test('yeni panel projection regresyonu: yazar adı ortak görünür, gizli katılımcı sayısı sızmaz', async () => {
  const [types, works, board, workshops, workshopRoute] = await Promise.all([
    readPanel('types.ts'),
    readPanel('screens/eserler.tsx'),
    read('src/app/api/board/route.ts'),
    readPanel('screens/atolyeler.tsx'),
    read('src/app/api/workshops/route.ts'),
  ]);

  assert.match(types, /author:\s*string;/u, 'BoardWork yazar adı zorunlu değil');
  assert.match(works, /<p className="silik">\{work\.author\}<\/p>/u, 'Eser listesi yazar adını göstermiyor');
  assert.match(board, /'author',\s*work\.author/u, 'İş panosu yazar adını projectiona taşımıyor');
  assert.match(workshops, /studentCount\?:\s*number\s*\|\s*null/u, 'Atölye katılımcı sayısı nullable tanımlı değil');
  assert.match(workshops, /const knownStudents = workshop\.studentCount !== null && workshop\.studentCount !== undefined/u);
  assert.match(workshops, /knownStudents \? count : workshop\.capacity/u, 'Gizli katılımcı sayısı kapasite yerine sızıyor');

  const directory = await read('054_member_directory.sql');
  const directoryView = directory.match(/create or replace view eb_security\.workshop_directory as[\s\S]*?;/u)?.[0] ?? '';
  assert.notEqual(directoryView, '', 'Atölye dizini görünümü bulunamadı');
  assert.doesNotMatch(directoryView, /student|guardian/u, 'Atölye dizini görünümünde öğrenci verisi var');
  const teamSummary = workshopRoute.match(/from eb_security\.workshop_directory[\s\S]*?projection: 'team_summary'/u)?.[0] ?? '';
  assert.notEqual(teamSummary, '', 'Atölye ekip özeti projectionı bulunamadı');
  assert.doesNotMatch(teamSummary, /studentCount/u, 'Atölye ekip özetinde gizli katılımcı sayısı sızıyor');
});

test('yeni panel rol sözleşmesi: görevi yalnız yönetici verir, editör kendi işini ilerletir, baş editör salt okur', async () => {
  const [app, board, works, workshops, team] = await Promise.all([
    readPanel('panel-app.tsx'),
    readPanel('screens/pano.tsx'),
    readPanel('screens/eserler.tsx'),
    readPanel('screens/atolyeler.tsx'),
    readPanel('screens/ekip.tsx'),
  ]);

  assert.match(app, /lead_editor:\s*\[BOARD, WORKS, CALENDAR, WORKSHOPS, TEAM, FINANCE, INFO\]/u);
  assert.match(app, /editor:\s*\[\{ view: 'islerim'/u);
  assert.match(board, /const canAssign = mode === 'board' && me\.role === 'admin'/u);
  assert.match(works, /const assignmentAllowed = me\.role === 'admin' && worksApi\.data\?\.canEdit === true/u);
  assert.match(workshops, /me\.role === 'admin'\s*\?\s*<button[\s\S]*?>Atölye aç<\/button>\s*:\s*null/u);
  assert.match(team, /leadEditorSlotOpen === true \? <section[\s\S]*?Baş editör daveti/u, 'Baş editör daveti yalnız yer boşken görünmeli');
});
