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
  assert.match(migration, /array\['lead_editor'::workspace_role, 'admin'::workspace_role\]/u);
  assert.match(migration, /workspace_author_summary/u);
  assert.match(migration, /case when va\.can_view_private then va\.email else null end/u);
  assert.match(migration, /request_workspace_id\(\)/u);
  assert.match(migration, /is_workspace_member/u);
});

test('authors routes expose a role-gated CRUD surface with optimistic versioning', async () => {
  const [collection, detail] = await Promise.all([
    read('src/app/api/authors/route.ts'),
    read('src/app/api/authors/[authorId]/route.ts'),
  ]);
  for (const source of [collection, detail]) {
    assert.match(source, /withAuthenticatedRequest/u);
    assert.match(source, /eb_security\.workspace_author_summary/u);
    assert.match(source, /assertAllowedFields/u);
    assert.match(source, /email:\s*row\.email/u);
    assert.match(source, /phone:\s*row\.phone/u);
    assert.doesNotMatch(source, /privateNotes:\s*row\.private_notes/u);
    assert.doesNotMatch(source, /select[^`]*private_notes/u);
  }
  assert.match(collection, /requireRole\(context, workspaceId, \['admin', 'lead_editor'\]\)/u);
  assert.match(collection, /author\.created/u);
  assert.match(collection, /privateNotes/u);
  assert.match(detail, /UUID_PATTERN/u);
  assert.match(detail, /workspace_author_work_summary/u);
  assert.match(detail, /VERSION_REQUIRED/u);
  assert.match(detail, /VERSION_CONFLICT/u);
  assert.match(detail, /author\.updated/u);
  assert.match(detail, /privateNotes/u);
});

test('my tasks is a disjoint assignee projection and reuses the guarded task mutation route', async () => {
  const [migration, listing, alias] = await Promise.all([
    read('022_authors_tasks.sql'),
    read('src/app/api/tasks/route.ts'),
    read('src/app/api/tasks/[taskId]/route.ts'),
  ]);
  assert.match(migration, /create or replace view eb_security\.workspace_task_summary/u);
  assert.match(migration, /et\.assignee_id = eb_security\.request_user_id\(\)/u);
  assert.match(migration, /p\.workspace_id = eb_security\.request_workspace_id\(\)/u);
  assert.match(listing, /withAuthenticatedRequest/u);
  assert.match(listing, /taskStatuses/u);
  assert.match(listing, /limit 100/u);
  assert.match(listing, /eb_security\.workspace_task_summary/u);
  assert.match(alias, /export \{ GET, PATCH, POST \} from '..\/\.\.\/editor-tasks\/\[taskId\]\/route\.js'/u);
});

