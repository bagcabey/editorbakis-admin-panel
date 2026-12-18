import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const read = (relativePath) => readFile(join(backendDirectory, relativePath), 'utf8');

test('022 collaboration migration is tenant-scoped and has no editorial asset relationship', async () => {
  const migration = await read('025_collaboration_notifications.sql');
  for (const table of [
    'collaboration_thread',
    'collaboration_thread_member',
    'collaboration_message',
    'help_article',
    'help_request',
    'collaboration_announcement',
  ]) {
    assert.match(migration, new RegExp(`create table public\\.${table}\\b`, 'u'));
    assert.match(migration, new RegExp(`alter table public\\.%I`, 'u'), 'owner/RLS loop must remain present');
  }
  assert.match(migration, /enable row level security/u);
  assert.match(migration, /force row level security/u);
  assert.match(migration, /eb_security\.request_workspace_id/u);
  assert.match(migration, /eb_security\.has_workspace_role/u);
  assert.match(migration, /eb_security\.enqueue_notification/u);
  assert.doesNotMatch(migration, /(?:work_id|file_id|file_version_id|storage_key|attachment)/iu);
});

test('collaboration routes expose authenticated GET/POST/PATCH contracts with audit boundaries', async () => {
  const routes = {
    threads: [
      'src/app/api/collaboration/threads/route.ts',
      'src/app/api/collaboration/threads/[threadId]/route.ts',
      'src/app/api/collaboration/threads/[threadId]/messages/route.ts',
    ],
    library: [
      'src/app/api/collaboration/library/route.ts',
      'src/app/api/collaboration/library/[articleId]/route.ts',
    ],
    help: [
      'src/app/api/collaboration/help-requests/route.ts',
      'src/app/api/collaboration/help-requests/[requestId]/route.ts',
    ],
    announcements: [
      'src/app/api/collaboration/announcements/route.ts',
      'src/app/api/collaboration/announcements/[announcementId]/route.ts',
    ],
  };
  for (const [surface, paths] of Object.entries(routes)) {
    for (const path of paths) {
      const source = await read(path);
      assert.match(source, /withAuthenticatedRequest/u, `${surface} route must authenticate`);
      assert.match(source, /workspaceId/u, `${surface} route must select a workspace`);
      assert.match(source, /audit\(/u, `${surface} mutation must audit`);
    }
  }
  const [thread, messages, library, help, announcementCreate, announcementUpdate] = await Promise.all([
    read(routes.threads[0]),
    read(routes.threads[2]),
    read(routes.library[1]),
    read(routes.help[1]),
    read(routes.announcements[0]),
    read(routes.announcements[1]),
  ]);
  assert.match(thread, /export async function GET/u);
  assert.match(thread, /export async function POST/u);
  assert.match(thread, /assertAllowedFields\(body, \['kind', 'subject', 'participantIds'\]/u);
  assert.match(messages, /export async function GET/u);
  assert.match(messages, /export async function POST/u);
  assert.match(messages, /assertAllowedFields\(body, \['body'\]/u);
  assert.match(library, /managerOnly\(context, workspaceId\)/u);
  assert.match(library, /export async function PATCH/u);
  assert.match(help, /managerOnly\(context, workspaceId\)/u);
  assert.match(help, /requireVersion\(body\.version\)/u);
  assert.match(announcementCreate, /requirePermission\(context, workspaceId, 'announcement\.create'\)/u);
  assert.match(announcementUpdate, /managerOnly\(context, workspaceId\)/u);
  assert.match(announcementUpdate, /requireVersion\(body\.version\)/u);
});

test('collaboration contracts reject file/work attachment shapes', async () => {
  const paths = [
    'src/app/api/collaboration/_shared.ts',
    'src/app/api/collaboration/threads/route.ts',
    'src/app/api/collaboration/threads/[threadId]/route.ts',
    'src/app/api/collaboration/threads/[threadId]/messages/route.ts',
    'src/app/api/collaboration/library/route.ts',
    'src/app/api/collaboration/library/[articleId]/route.ts',
    'src/app/api/collaboration/help-requests/route.ts',
    'src/app/api/collaboration/help-requests/[requestId]/route.ts',
    'src/app/api/collaboration/announcements/route.ts',
    'src/app/api/collaboration/announcements/[announcementId]/route.ts',
  ];
  const sources = await Promise.all(paths.map(read));
  for (const source of sources) {
    assert.doesNotMatch(source, /(?:fileId|fileVersionId|workId|attachment|storageKey)/u);
  }
});
