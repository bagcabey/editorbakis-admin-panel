import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const migrationPath = join(backendDirectory, '006_calendar_link_integrity.sql');
const calendarRoutePath = join(backendDirectory, 'src', 'app', 'api', 'calendar', 'route.ts');
const calendarEventRoutePath = join(backendDirectory, 'src', 'app', 'api', 'calendar', '[eventId]', 'route.ts');
const ownershipIntegrationPath = join(testsDirectory, 'calendar.ownership.integration.mjs');
const linkIntegrationPath = join(testsDirectory, 'calendar.link-integrity.integration.mjs');
const migrationRunnerPath = join(backendDirectory, 'scripts', 'migrate.mjs');
const productionVerifierPath = join(backendDirectory, 'scripts', 'verify-production.mjs');
const postgresGatePath = join(testsDirectory, 'postgres.integration.mjs');

test('C9-RLS-01 contract is fail-closed across SQL, POST, PATCH, and the real-DB gate', async () => {
  const [migration, calendarRoute, eventRoute, ownershipIntegration, linkIntegration, migrationRunner, productionVerifier, postgresGate] = await Promise.all([
    readFile(migrationPath, 'utf8'),
    readFile(calendarRoutePath, 'utf8'),
    readFile(calendarEventRoutePath, 'utf8'),
    readFile(ownershipIntegrationPath, 'utf8'),
    readFile(linkIntegrationPath, 'utf8'),
    readFile(migrationRunnerPath, 'utf8'),
    readFile(productionVerifierPath, 'utf8'),
    readFile(postgresGatePath, 'utf8'),
  ]);

  assert.match(migration, /create or replace function eb_security\.calendar_context_valid/u);
  assert.match(migration, /p\.created_by/u);
  assert.match(migration, /p\.primary_editor_id/u);
  assert.match(migration, /po\.assignee_id/u);
  assert.match(migration, /'calendar_link'/u);
  assert.match(migration, /ag\.revoked_at is null/u);
  assert.match(migration, /ag\.expires_at > now\(\)/u);
  assert.match(migration, /ag\.data_class = p_data_class/u);
  assert.match(migration, /p\.workspace_id = p_workspace_id/u);
  assert.doesNotMatch(migration, /^\s*(?:begin|commit|rollback)\s*;\s*$/imu);

  assert.match(calendarRoute, /projectOperationId/u);
  assert.match(calendarRoute, /workshopSessionId/u);
  assert.match(calendarRoute, /eb_security\.calendar_context_valid/u);
  assert.match(eventRoute, /projectOperationId/u);
  assert.match(eventRoute, /workshopSessionId/u);
  assert.match(eventRoute, /eb_security\.calendar_context_valid/u);

  assert.match(ownershipIntegration, /CALENDAR_LINK_NOT_ALLOWED/u);
  assert.match(linkIntegration, /EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION/u);
  assert.match(linkIntegration, /C9-RLS-01 gerçek PostgreSQL kanıtı üretilemedi/u);
  assert.match(linkIntegration, /skip: false/u);
  assert.match(linkIntegration, /rollback to savepoint/u);
  assert.match(linkIntegration, /row-level security policy/u);
  assert.match(linkIntegration, /client\.query\('rollback'\)\.catch\(\(\) => undefined\)/u);
  assert.match(linkIntegration, /values \(\$1::uuid, \$2::uuid, \$3::uuid, \$4::uuid, \$5::text, 'team_summary'::text, \$6::text, \$7::timestamptz, \$8::timestamptz, 'Europe\/Istanbul'::text\)/u);
  assert.doesNotMatch(linkIntegration, /test\.todo/u);
  for (const releaseSource of [migrationRunner, productionVerifier, postgresGate]) {
    assert.match(releaseSource, /'006_calendar_link_integrity\.sql'/u);
    assert.match(releaseSource, /'005_invitation_delivery\.sql'/u);
  }
});
