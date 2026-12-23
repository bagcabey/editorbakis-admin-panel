import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

const root = process.cwd();
const read = (relativePath) => readFile(join(root, relativePath), 'utf8');
const section = (source, start, end) => {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `${start} bölümü bulunamadı`);
  return source.slice(from, to);
};

test('platform ayarları tüm gerçek settings ve session uçlarını sunar', async () => {
  const [frontend, settings, sessions, session, revokeAll] = await Promise.all([
    read('src/app/workspace-app.tsx'),
    read('src/app/api/settings/route.ts'),
    read('src/app/api/settings/sessions/route.ts'),
    read('src/app/api/settings/sessions/[sessionId]/route.ts'),
    read('src/app/api/settings/sessions/revoke-all/route.ts'),
  ]);
  const ui = section(frontend, 'function Settings', 'type NotificationRecord');
  assert.match(settings, /export async function GET/u);
  assert.match(settings, /export async function PATCH/u);
  assert.match(settings, /requireRole\(context, workspaceId, \['admin'\]\)/u);
  assert.match(settings, /VERSION_CONFLICT/u);
  assert.match(sessions, /export async function GET/u);
  assert.match(session, /export async function DELETE/u);
  assert.match(revokeAll, /export async function POST/u);
  for (const marker of [
    "'/api/settings'",
    "'/api/settings/sessions'",
    '/api/settings/sessions/${session.id}',
    "'/api/settings/sessions/revoke-all'",
    'userVersion: userSettings.version',
    'workspaceVersion: workspaceSettings.version',
    'Güncel ayarları yenile',
    'Çalışma alanı ayarlarını yalnızca CEO değiştirebilir',
    'aria-busy={Boolean(sessionsBusy)}',
    'Açık oturum yok.',
  ]) assert.ok(ui.includes(marker), `settings UI marker: ${marker}`);
});

test('iş, atölye, yazar ve katalog yaşam döngüleri gerçek route sözleşmeleriyle eşleşir', async () => {
  const [frontend, work, workRestore, workshop, workshopRestore, author, authorRestore, catalog] = await Promise.all([
    read('src/app/workspace-app.tsx'),
    read('src/app/api/works/[workId]/route.ts'),
    read('src/app/api/works/[workId]/restore/route.ts'),
    read('src/app/api/workshops/[cohortId]/route.ts'),
    read('src/app/api/workshops/[cohortId]/restore/route.ts'),
    read('src/app/api/authors/[authorId]/route.ts'),
    read('src/app/api/authors/[authorId]/restore/route.ts'),
    read('src/app/api/admin/catalog/[catalogId]/route.ts'),
  ]);
  for (const [name, source, markers] of [
    ['work archive', work, ['export async function DELETE', 'idempotency-key', "'work.archived'", 'find_replay_resource']],
    ['work restore', workRestore, ['export async function POST', 'idempotency-key', "'work.restored'", 'VERSION_CONFLICT']],
    ['workshop archive', workshop, ['export async function DELETE', 'idempotency-key', "'workshop.archived'", 'find_replay_resource']],
    ['workshop restore', workshopRestore, ['export async function POST', 'idempotency-key', "'workshop.restored'", 'VERSION_CONFLICT']],
    ['author archive', author, ['export async function DELETE', 'idempotency-key', "'author.archived'", 'VERSION_CONFLICT']],
    ['author restore', authorRestore, ['export async function POST', 'idempotency-key', "'author.restored'", 'VERSION_CONFLICT']],
    ['catalog lifecycle', catalog, ['export async function PATCH', "'catalog.item.updated'", 'idempotency-key', 'VERSION_CONFLICT']],
  ]) {
    for (const marker of markers) assert.ok(source.includes(marker), `${name}: ${marker}`);
  }

  const works = section(frontend, 'function EnhancedWorks', 'type CalendarMode');
  const workshops = section(frontend, 'function EnhancedWorkshops', 'export default function WorkspaceApp');
  const catalogUi = section(frontend, 'function CatalogModule', 'function CustomRoleAdminPanel');
  for (const [name, source, markers] of [
    ['works UI', works, ['idempotency-key', 'archiveError', 'aria-busy={archiveBusy ===', 'Güncel kaydı yenile', 'Bu işi arşivleme yetkin yok']],
    ['workshops UI', workshops, ['idempotency-key', 'archiveError', 'aria-busy={archiveBusy ===', 'Güncel kaydı yenile', 'Bu atölyeyi arşivleme yetkin yok']],
    ['catalog UI', catalogUi, ['changeStatus', 'idempotency-key', 'Güncel listeyi yenile', 'Arşivden geri al', 'Katalog yaşam döngüsünü değiştirme yetkin yok']],
  ]) {
    for (const marker of markers) assert.ok(source.includes(marker), `${name}: ${marker}`);
  }
});
