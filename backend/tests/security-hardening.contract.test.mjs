import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');

async function read(relativePath) {
  return readFile(join(backendDirectory, relativePath), 'utf8');
}

test('Slice A migration is registered, tenant-bound, and append-only', async () => {
  const [migration, runner, verifier, postgresGate, db] = await Promise.all([
    read('009_security_hardening.sql'),
    read('scripts/migrate.mjs'),
    read('scripts/verify-production.mjs'),
    read('tests/postgres.integration.mjs'),
    read('src/db.ts'),
  ]);
  const normalized = migration.replaceAll(/\s+/gu, ' ').toLowerCase();

  for (const policy of ['project_service_app_owner', 'project_operation_app_assignee', 'editor_task_app_assignee']) {
    assert.match(normalized, new RegExp(`create policy ${policy}`, 'u'));
  }
  assert.match(normalized, /request_workspace_id\(\)/u);
  assert.match(normalized, /revoke select on public\.student_record from eb_app/u);
  assert.match(normalized, /student_owner_detail/u);
  assert.match(normalized, /deny_incident_append_only/u);
  assert.match(normalized, /incident_history_append_only/u);
  assert.match(normalized, /before update or delete/u);
  assert.match(normalized, /before truncate/u);
  assert.match(normalized, /break_glass_grant_valid/u);
  assert.match(normalized, /consume_rate_limit/u);

  for (const source of [runner, verifier, postgresGate]) {
    assert.match(source, /009_security_hardening\.sql/u, '009 release manifestte bulunmalı');
  }
  assert.match(runner, /EDITORBAKIS_MIGRATOR_DATABASE_URL/u);
  assert.match(runner, /MIGRATOR_DATABASE_URL_MUST_DIFFER/u);
  assert.match(verifier, /EDITORBAKIS_TRUSTED_DATABASE_URL/u);
  assert.match(verifier, /EDITORBAKIS_APP_ORIGIN/u);
  assert.match(verifier, /applicationTables/u);
  assert.match(verifier, /APPLICATION_RLS_OR_OWNER_INVALID/u);

  assert.match(db, /EDITORBAKIS_TRUSTED_DATABASE_URL/u);
  assert.match(db, /DATABASE_URL_UNPOOLED/u);
  assert.match(db, /TRUSTED_DATABASE_URL_MUST_DIFFER/u);
  assert.match(db, /TRUSTED_DB_ROLE_NOT_ALLOWED/u);
  assert.match(db, /trusted \? getTrustedPool\(\) : getPool\(\)/u);
});

test('Slice A helpers default to safe redaction and fail-closed controls', async () => {
  const [csrf, guardian, breakGlass, rateLimit] = await Promise.all([
    read('src/security/csrf.ts'),
    read('src/security/guardian.ts'),
    read('src/security/break-glass.ts'),
    read('src/rate-limit.ts'),
  ]);
  assert.match(csrf, /CSRF_ORIGIN_NOT_CONFIGURED/u);
  assert.match(csrf, /CSRF_PROVENANCE_REQUIRED/u);
  assert.match(guardian, /access: GuardianAccess = 'none'/u);
  assert.match(guardian, /if \(access !== 'none'/u);
  assert.match(breakGlass, /BREAK_GLASS_SECOND_APPROVAL_REQUIRED/u);
  assert.match(breakGlass, /MFA_MAX_AGE_MS/u);
  assert.match(rateLimit, /createHash\('sha256'\)/u);
  assert.match(rateLimit, /eb_security\.consume_rate_limit/u);
});
