import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDirectory = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const source = (...parts) => readFile(join(backendDirectory, ...parts), 'utf8');

test('workshop follow-up migration makes attendance version durable and consent revocable', async () => {
  const migration = await source('015_workshop_followups.sql');
  assert.match(migration, /attendance[\s\S]*add column if not exists version integer not null default 1/);
  assert.match(migration, /attendance[\s\S]*add column if not exists updated_at timestamptz not null default now/);
  assert.match(migration, /consent_record[\s\S]*add column if not exists revoked_at timestamptz/);
  assert.match(migration, /add column if not exists revoked_by uuid references public\.app_user/);
  assert.doesNotMatch(migration, /begin\s*;/i);
});

test('attendance writes use explicit optimistic version and never xmin', async () => {
  const route = await source('src', 'app', 'api', 'workshops', '[cohortId]', 'attendance', 'route.ts');
  assert.match(route, /requireWorkshopSensitive\(query, cohortId, workspaceId, auth\.userId\)/);
  assert.match(route, /requireWorkshopWrite\(query, cohortId, workspaceId, auth\.userId\)/);
  assert.doesNotMatch(route, /ownerId !== auth\.userId/);
  assert.match(route, /select id::text, version/);
  assert.match(route, /version = version \+ 1/);
  assert.match(route, /updated_at = now/);
  assert.match(route, /where id = \$4::uuid and version = \$5/);
  assert.doesNotMatch(route, /xmin/);
});

test('submission file references are workspace-scoped and require clean private storage', async () => {
  const lifecycle = await source('src', 'app', 'api', 'workshops', '_lifecycle.ts');
  const create = await source('src', 'app', 'api', 'workshops', '[cohortId]', 'homework', '[assignmentId]', 'submissions', 'route.ts');
  const update = await source('src', 'app', 'api', 'workshops', '[cohortId]', 'homework', '[assignmentId]', 'submissions', '[submissionId]', 'route.ts');
  assert.match(lifecycle, /fv\.workspace_id = \$2::uuid/);
  assert.match(lifecycle, /fv\.scan_status = 'clean'/);
  assert.match(lifecycle, /fv\.storage_state = 'available'/);
  assert.match(lifecycle, /fv\.storage_available = true/);
  assert.match(create, /requireSubmissionFileReady\(client, fileVersionId, workspaceId\)/);
  assert.match(update, /requireSubmissionFileReady\(client, fileVersionId, workspaceId\)/);
  assert.doesNotMatch(create, /storageAvailable/);
  assert.doesNotMatch(update, /storageAvailable/);
});

test('consent CRUD keeps purpose/policy/revoke/audit contract and redacts guardian data', async () => {
  const collection = await source('src', 'app', 'api', 'workshops', '[cohortId]', 'consents', 'route.ts');
  const detail = await source('src', 'app', 'api', 'workshops', '[cohortId]', 'consents', '[studentId]', '[purpose]', 'route.ts');
  assert.match(collection, /purpose.*guardian_contact/);
  assert.match(collection, /policyVersion/);
  assert.match(collection, /requireWorkshopSensitive/);
  assert.match(collection, /workshop\.consent\.created/);
  assert.match(detail, /export async function PATCH/);
  assert.match(detail, /export async function DELETE/);
  assert.match(detail, /state = 'withdrawn'/);
  assert.match(detail, /revoked_at = now/);
  assert.match(detail, /workshop\.consent\.updated/);
  assert.match(detail, /workshop\.consent\.revoked/);
  assert.doesNotMatch(collection, /guardianRef/);
  assert.doesNotMatch(detail, /guardianRef/);
});

test('session reads allow safe workspace summaries and owner detail only', async () => {
  const list = await source('src', 'app', 'api', 'workshops', '[cohortId]', 'sessions', 'route.ts');
  const detail = await source('src', 'app', 'api', 'workshops', 'sessions', '[sessionId]', 'route.ts');
  assert.match(list, /loadWorkshopAccess/);
  assert.match(list, /projection: 'team_summary'/);
  assert.match(detail, /loadWorkshopAccess/);
  assert.match(detail, /projection: 'team_summary'/);
  assert.doesNotMatch(list, /requireWorkshopRead\(query/);
  const safeDetail = detail.split("if (!access.isOwner)")[1]?.split('return Response.json({ session: row })')[0] ?? '';
  assert.doesNotMatch(safeDetail, /title|ownerId|recordingConsentState|recurrence/);
});

test('workshop generation preserves local wall time across weekly timezone transitions', async () => {
  const route = await source('src', 'app', 'api', 'workshops', 'route.ts');
  assert.match(route, /localWeekWindow/);
  assert.match(route, /at time zone \$2/);
  assert.doesNotMatch(route, /7 \* 86_400_000/);
});
