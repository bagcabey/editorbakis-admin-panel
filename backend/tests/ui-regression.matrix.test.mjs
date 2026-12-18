import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const sourceDirectory = join(backendDirectory, 'src', 'app');

async function read(relativePath) {
  return readFile(join(backendDirectory, relativePath), 'utf8');
}

function section(source, start, end) {
  const startIndex = source.indexOf(start);
  assert.notEqual(startIndex, -1, `${start} bölümü bulunamadı`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(endIndex, -1, `${start} bölümü ${end} öncesinde kapanmıyor`);
  return source.slice(startIndex, endIndex);
}

test('UI regresyon matrisi: altı ana ekran form, hata ve boş durum sözleşmesini taşıyor', async () => {
  const frontend = await readFile(join(sourceDirectory, 'workspace-app.tsx'), 'utf8');
  const views = {
    calendar: section(frontend, 'function EnhancedCalendar', 'function EnhancedWorkshops'),
    workshops: section(frontend, 'function EnhancedWorkshops', 'export default function WorkspaceApp'),
    works: section(frontend, 'function EnhancedWorks', 'function EnhancedCalendar'),
    team: section(frontend, 'function Team', 'function Profile'),
    catalog: section(frontend, 'function CatalogModule', 'function Team'),
    profile: section(frontend, 'function Profile', 'function Settings'),
    settings: section(frontend, 'function Settings', 'export default function WorkspaceApp'),
  };

  const expectations = [
    ['Takvim formu', views.calendar, /\/api\/calendar/, /role="alert"/, /Bu görünümde etkinlik yok/, /Paylaşılan etkinlik yok/],
    ['Atölyeler formu', views.workshops, /\/api\/workshops/, /canManage|owner/, /Atölye kaydı yok/, /form-error/],
    ['İşler formu', views.works, /\/api\/works/, /ServiceSelector|services/, /Henüz eser yok\./, /form-error/],
    ['Ekip formu', views.team, /\/api\/team\/invitations/, /type="email"/, /form-error/],
    ['Profil formu', views.profile, /\/api\/profile/, /Profil bulunamadı/, /Uygunluk tanımlanmadı\./, /form-success/],
    ['Ayarlar oturum akışı', views.settings, /onLogout/, /Güvenli çıkış/],
    ['Hizmet kataloğu yönetimi', views.catalog, /\/api\/admin\/catalog|\/api\/works\/catalog/, /Yeni katalog kalemi/, /Katalog kalemi yok/, /form-error/],
  ];

  for (const [label, view, ...patterns] of expectations) {
    for (const pattern of patterns) assert.match(view, pattern, `${label}: ${pattern} bulunamadı`);
  }
});

test('UI regresyon matrisi: kaynakta console/debugger riski yok', async () => {
  const frontend = await readFile(join(sourceDirectory, 'workspace-app.tsx'), 'utf8');
  assert.doesNotMatch(frontend, /\bconsole\s*\./, 'workspace UI console çağrısı içeriyor');
  assert.doesNotMatch(frontend, /\bdebugger\b/, 'workspace UI debugger içeriyor');
});

test('UI regresyon matrisi: iş ve atölye arşiv/kurtarma görünümü sahiplik ve sürüm kilidini taşır', async () => {
  const frontend = await readFile(join(sourceDirectory, 'workspace-app.tsx'), 'utf8');
  const works = section(frontend, 'function EnhancedWorks', 'function EnhancedCalendar');
  const workshops = section(frontend, 'function EnhancedWorkshops', 'export default function WorkspaceApp');
  for (const [label, view, actions] of [
    ['İşler', works, ['filter === \'archived\'', 'archiveWork', 'restoreWork', 'Arşivden geri al']],
    ['Atölyeler', workshops, ['filter === \'archived\'', 'archiveWorkshop', 'restoreWorkshop', 'Arşivden geri al']],
  ]) {
    for (const action of actions) assert.match(view, new RegExp(action.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${label}: ${action} bulunamadı`);
    assert.match(view, /version: detail\.(work|workshop)\.version/, `${label}: sürüm kilidi görünür değil`);
  }
});

test('route contract regresyonu: tüm UI mutasyon route\'ları bilinmeyen alanı reddetmeli', async () => {
  const [works, invitations] = await Promise.all([
    read('src/app/api/works/route.ts'),
    read('src/app/api/team/invitations/route.ts'),
  ]);
  const missingAllowLists = [];
  if (!/assertAllowedFields\s*\(body,/.test(works)) missingAllowLists.push('/api/works POST');
  if (!/assertAllowedFields\s*\(body,/.test(invitations)) missingAllowLists.push('/api/team/invitations POST');
  assert.deepEqual(missingAllowLists, [], `UNKNOWN_FIELD allow-list eksik: ${missingAllowLists.join(', ')}`);
});

test('workspace projection regresyonu: redakte ortak alanlar UI tarafından nullable ele alınmalı', async () => {
  const [frontend, workspaceRoute] = await Promise.all([
    readFile(join(sourceDirectory, 'workspace-app.tsx'), 'utf8'),
    read('src/app/api/workspace/route.ts'),
  ]);
  const missingSafeguards = [];
  if (!/authorDisplayName:\s*string\s*\|\s*null/.test(frontend)) missingSafeguards.push('Work.authorDisplayName nullable type');
  if (!/studentCount:\s*number\s*\|\s*null/.test(frontend)) missingSafeguards.push('Workshop.studentCount nullable type');
  if (!/work\.authorDisplayName\s*\?\?/.test(frontend)) missingSafeguards.push('works author fallback');
  if (!/workshop\.studentCount\s*\?\?/.test(frontend)) missingSafeguards.push('workshop student-count fallback');
  assert.match(workspaceRoute, /authorDisplayName:\s*_authorDisplayName|authorDisplayName:\s*null/);
  assert.match(workspaceRoute, /studentCount/);
  assert.deepEqual(missingSafeguards, [], `redakte projection UI koruması eksik: ${missingSafeguards.join(', ')}`);
});
