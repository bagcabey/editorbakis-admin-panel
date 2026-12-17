import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const read = (path) => readFile(join(root, path), 'utf8');

test('collaboration schema is tenant-bound and thread membership is owner/admin controlled', async () => {
  const migration = await read('025_collaboration_notifications.sql');
  assert.match(migration, /create table public\.collaboration_thread/u);
  assert.match(migration, /create table public\.collaboration_thread_member/u);
  assert.match(migration, /create table public\.collaboration_message/u);
  assert.match(migration, /collaboration_thread_member_insert/u);
  assert.match(migration, /t\.created_by = eb_security\.request_user_id\(\)/u);
  assert.doesNotMatch(migration, /or user_id = eb_security\.request_user_id\(\)/u);
  assert.match(migration, /collaboration_message_member_read/u);
  assert.match(migration, /help_article_member_read/u);
  assert.match(migration, /collaboration_announcement_member_read/u);
});

test('collaboration API keeps thread members scoped and messages member-only', async () => {
  const [threads, messages] = await Promise.all([
    read('src/app/api/collaboration/threads/route.ts'),
    read('src/app/api/collaboration/threads/[threadId]/messages/route.ts'),
  ]);
  assert.match(threads, /withAuthenticatedRequest/u);
  assert.match(threads, /THREAD_PARTICIPANT_NOT_MEMBER/u);
  assert.match(threads, /collaboration_thread_member/u);
  assert.match(messages, /assertThreadMember/u);
  assert.match(messages, /MESSAGE_BODY_INVALID/u);
  assert.match(messages, /enqueue_thread_message_notifications/u);
});

test('announcement acknowledgements are tenant-scoped, auditable, and admin-readable', async () => {
  const migration = await read('026_announcement_reads.sql');
  const route = await read('src/app/api/collaboration/announcements/[announcementId]/read/route.ts');
  assert.match(migration, /create table public\.collaboration_announcement_read/u);
  assert.match(migration, /force row level security/u);
  assert.match(migration, /user_id = eb_security\.request_user_id/u);
  assert.match(migration, /has_workspace_role/u);
  assert.match(route, /withAuthenticatedRequest/u);
  assert.match(route, /on conflict \(workspace_id, announcement_id, user_id\)/u);
  assert.match(route, /announcement\.read/u);
});
