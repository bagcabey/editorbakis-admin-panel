import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const read = (relativePath) => readFile(join(process.cwd(), relativePath), 'utf8');

test('authors migration keeps relationship data tenant-scoped and contact data purpose-bound', async () => {
  const migration = await read('022_authors_tasks.sql');
  assert.match(migration, /create table if not exists public\.author/u);
  assert.match(migration, /workspace_id uuid not null references public\.workspace/u);
  assert.match(migration, /work_author_workspace_fk/u);
  assert.match(migration, /create trigger work_sync_author/u);
  assert.match(migration, /alter table public\.author enable row level security/u);
  assert.match(migration, /alter table public\.author force row level security/u);
  assert.match(migration, /author_app_member_read/u);
  assert.match(migration, /author_app_manager_insert/u);
  assert.match(migration, /author_app_manager_update/u);
  assert.match(migration, /author_trusted_owner/u);
  const roleLockMigration = await read('047_role_lock.sql');
  assert.match(roleLockMigration, /author_app_manager_insert[\s\S]*array\['admin'::workspace_role\]/u);
  assert.match(migration, /workspace_author_summary/u);
  assert.match(migration, /case when va\.can_view_private then va\.email else null end/u);
  assert.match(migration, /request_workspace_id\(\)/u);
  assert.match(migration, /is_workspace_member/u);
});

test('authors routes expose a role-gated CRUD surface with optimistic versioning', async () => {
  const [collection, detail, restore] = await Promise.all([
    read('src/app/api/authors/route.ts'),
    read('src/app/api/authors/[authorId]/route.ts'),
    read('src/app/api/authors/[authorId]/restore/route.ts'),
  ]);
  for (const source of [collection, detail, restore]) {
    assert.match(source, /withAuthenticatedRequest/u);
    assert.match(source, /assertAllowedFields/u);
  }
  assert.match(collection, /eb_security\.workspace_author_summary/u);
  assert.match(collection, /email:\s*row\.email/u);
  assert.match(collection, /phone:\s*row\.phone/u);
  assert.doesNotMatch(collection, /privateNotes:\s*row\.private_notes/u);
  assert.doesNotMatch(collection, /select[^`]*private_notes/u);
  assert.match(detail, /email:\s*row\.email/u);
  assert.match(detail, /phone:\s*row\.phone/u);
  assert.doesNotMatch(detail, /privateNotes:\s*row\.private_notes/u);
  assert.doesNotMatch(detail, /select[^`]*private_notes/u);
  assert.match(collection, /requireRole\(context, workspaceId, \['admin'\]\)/u);
  assert.match(collection, /author\.created/u);
  for (const field of ['email', 'phone', 'privateNotes']) {
    assert.ok(collection.includes(`optionalText(body.${field} ?? null,`), `${field} gönderilmeden de yazar eklenebilmeli`);
  }
  assert.match(collection, /privateNotes/u);
  assert.match(detail, /UUID_PATTERN/u);
  assert.match(detail, /workspace_author_work_summary/u);
  assert.match(detail, /requireVersion\(body\.version\)/u);
  assert.match(detail, /VERSION_CONFLICT/u);
  assert.match(detail, /author\.updated/u);
  assert.match(detail, /privateNotes/u);
  assert.match(detail, /export async function DELETE/u);
  assert.match(detail, /author\.archived/u);
  assert.match(detail, /AUTHOR_NOT_ACTIVE/u);
  assert.doesNotMatch(detail, /delete from author/u);
  assert.match(restore, /export async function POST/u);
  assert.match(restore, /author\.restored/u);
  assert.match(restore, /AUTHOR_NOT_ARCHIVED/u);
  assert.match(detail, /AUTHOR_ARCHIVED/u);
  assert.match(collection, /AUTHOR_ALREADY_EXISTS/u);
});

test('team tasks are a shared safe projection and reuse the guarded task mutation route', async () => {
  const [migration, roleLockMigration, listing, alias] = await Promise.all([
    read('022_authors_tasks.sql'),
    read('047_role_lock.sql'),
    read('src/app/api/tasks/route.ts'),
    read('src/app/api/tasks/[taskId]/route.ts'),
  ]);
  assert.match(migration, /create or replace view eb_security\.workspace_task_summary/u);
  assert.match(roleLockMigration, /workspace_task_summary[\s\S]*eb_security\.is_workspace_member\(p\.workspace_id, eb_security\.request_user_id\(\)\)/u);
  const taskSummaryView = roleLockMigration.slice(
    roleLockMigration.indexOf('create or replace view eb_security.workspace_task_summary'),
    roleLockMigration.indexOf('-- The workspace dashboard'),
  );
  assert.doesNotMatch(taskSummaryView, /et\.assignee_id = eb_security\.request_user_id\(\)/u);
  assert.match(roleLockMigration, /editor_task_app_admin_delete/u);
  assert.doesNotMatch(roleLockMigration, /create policy editor_task_app_assignee_/u);
  assert.match(listing, /withAuthenticatedRequest/u);
  assert.match(listing, /taskStatuses/u);
  assert.match(listing, /limit 100/u);
  assert.match(listing, /eb_security\.workspace_task_summary/u);
  assert.match(alias, /export \{ GET, PATCH, POST \} from '..\/\.\.\/editor-tasks\/\[taskId\]\/route\.js'/u);
});

