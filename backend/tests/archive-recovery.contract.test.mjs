import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');

const read = (relativePath) => readFile(join(backendDirectory, relativePath), 'utf8');

test('arşiv/kurtarma sözleşmesi: action rotaları, sürüm kilidi, RBAC, audit ve migration zinciri korunur', async () => {
  const [migration, workRoute, workRestore, workshopRoute, workshopRestore, migrate, verifier, postgres, integration] = await Promise.all([
    read('031_archive_recovery.sql'),
    read('src/app/api/works/[workId]/route.ts'),
    read('src/app/api/works/[workId]/restore/route.ts'),
    read('src/app/api/workshops/[cohortId]/route.ts'),
    read('src/app/api/workshops/[cohortId]/restore/route.ts'),
    read('scripts/migrate.mjs'),
    read('scripts/verify-production.mjs'),
    read('tests/postgres.integration.mjs'),
    read('tests/archive-recovery.integration.mjs'),
  ]);

  for (const marker of [
    'archived_from_status',
    'project_archived_from_status_check',
    'cohort_archived_from_status_check',
    'revoke delete on public.work, public.project, public.cohort from eb_app',
    'project_app_admin_recovery_read',
    'cohort_app_admin_recovery_update',
  ]) {
    assert.ok(migration.includes(marker), `migration: ${marker}`);
  }

  for (const [source, markers] of [
    [workRoute, ['WORK_ARCHIVE_USE_ACTION', 'WORK_ARCHIVED', 'work.archived', 'archived_from_status', 'version + 1']],
    [workRestore, ["requireRole(auth, workspaceId, ['admin'])", 'WORK_NOT_ARCHIVED', "if (row.version !== expectedVersion) throw new ApiError('VERSION_CONFLICT', 409)", 'work.restored', 'idempotency-key']],
    [workshopRoute, ['WORKSHOP_ARCHIVE_USE_ACTION', 'WORKSHOP_ARCHIVED', 'workshop.archived', 'archived_from_status', 'version + 1']],
    [workshopRestore, ['hasRole', 'WORKSHOP_OWNER_REQUIRED', 'WORKSHOP_NOT_ARCHIVED', "if (row.version !== expectedVersion) throw new ApiError('VERSION_CONFLICT', 409)", 'workshop.restored', 'idempotency-key']],
  ]) {
    for (const marker of markers) assert.ok(source.includes(marker), `route: ${marker}`);
  }

  for (const manifest of [migrate, verifier, postgres]) assert.match(manifest, /031_archive_recovery\.sql/u);
  assert.doesNotMatch(await read('src/app/api/workshops/route.ts'), /c\.xmin::text as version/u, 'workshop list must use durable cohort.version');
  assert.match(integration, /EDITORBAKIS_DATABASE_URL/u);
  assert.match(integration, /WORK_ARCHIVED/u);
  assert.match(integration, /WORKSHOP_ARCHIVED/u);
});
