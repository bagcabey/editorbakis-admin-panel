import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const backendDirectory = process.cwd();
const read = (relativePath) => readFile(join(backendDirectory, relativePath), 'utf8');

test('approvals/reports migration is disjoint from the editorial work chain and is RLS-bound', async () => {
  const migration = await read('023_approvals_reports.sql');
  assert.match(migration, /create table delivery_approval/u);
  assert.match(migration, /create table editor_report/u);
  assert.match(migration, /alter table delivery_approval enable row level security/u);
  assert.match(migration, /alter table editor_report force row level security/u);
  assert.match(migration, /request_workspace_id/u);
  assert.match(migration, /request_user_id/u);
  assert.match(migration, /array\['admin'::workspace_role\]/u);
  assert.match(migration, /ps\.owner_id = eb_security\.request_user_id\(\)/u);
  assert.match(migration, /po\.assignee_id = eb_security\.request_user_id\(\)/u);
  assert.doesNotMatch(migration, /alter table (work|project|project_service|project_operation|delivery_event|review)\b/u);
  assert.match(migration, /delivery_event_id uuid not null references delivery_event\(id\)/u);
});

test('super-admin approval is separate from delivery status and uses optimistic decisions', async () => {
  const [collection, detail] = await Promise.all([
    read('src/app/api/approvals/route.ts'),
    read('src/app/api/approvals/[approvalId]/route.ts'),
  ]);
  assert.match(collection, /requireRole\(auth, workspaceId, \['admin'\]\)/u);
  assert.match(collection, /delivery_approval/u);
  assert.match(collection, /delivery\.approval\.requested/u);
  assert.match(detail, /requireRole\(auth, workspaceId, \['admin'\]\)/u);
  assert.match(detail, /VERSION_CONFLICT/u);
  assert.match(detail, /delivery\.approval\.decided/u);
  assert.doesNotMatch(detail, /update delivery_event/u);
});

test('editor reports are self-scoped and metrics are server-computed', async () => {
  const [root, me, detail] = await Promise.all([
    read('src/app/api/reports/route.ts'),
    read('src/app/api/reports/me/route.ts'),
    read('src/app/api/reports/me/[reportId]/route.ts'),
  ]);
  assert.match(root, /requireRole\(auth, workspaceId, \['admin'\]\)/u);
  assert.match(me, /editor_id = \$2::uuid/u);
  assert.match(me, /auth\.userId/u);
  assert.match(me, /computeReportMetrics/u);
  assert.doesNotMatch(me, /assertAllowedFields\(body, \[[^\]]*editorId/u);
  assert.match(detail, /editor_id = \$3::uuid/u);
  assert.match(detail, /VERSION_CONFLICT/u);
  assert.match(detail, /computeReportMetrics/u);
});
