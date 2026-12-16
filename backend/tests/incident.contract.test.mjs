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

test('incident çekirdeği tenant/RLS/audit ve release sözleşmesini korur', async () => {
  const [migration, shared, collection, detail, timeline, evidence, runner, verifier, postgresGate] = await Promise.all([
    read('007_incidents.sql'),
    read('src/app/api/incidents/_shared.ts'),
    read('src/app/api/incidents/route.ts'),
    read('src/app/api/incidents/[incidentId]/route.ts'),
    read('src/app/api/incidents/[incidentId]/timeline/route.ts'),
    read('src/app/api/incidents/[incidentId]/evidence/route.ts'),
    read('scripts/migrate.mjs'),
    read('scripts/verify-production.mjs'),
    read('tests/postgres.integration.mjs'),
  ]);

  for (const table of ['incident', 'incident_resource_link', 'incident_timeline', 'incident_evidence']) {
    assert.match(migration, new RegExp(`create table ${table}\\b`, 'u'));
    assert.match(migration, new RegExp(`alter table public\\.%I owner to eb_owner`, 'u'));
    assert.match(migration, new RegExp(`grant select, insert, update, delete on public\\.${table}`, 'u'));
  }
  assert.match(migration, /force row level security/u);
  assert.match(migration, /incident_resource_context_valid/u);
  assert.match(migration, /workspace_invitation/u);
  assert.match(migration, /audit_event/u);
  assert.match(migration, /access_grant/u);
  assert.match(migration, /array\['admin'::workspace_role\]/u);
  assert.match(migration, /incident_app_owner_admin/u);

  for (const route of [collection, detail, timeline, evidence]) {
    assert.match(route, /withAuthenticatedRequest/u);
    assert.match(route, /incident/u);
    assert.doesNotMatch(route, /student_record|guardian_ref|display_name_ciphertext|studentName|student_name/iu);
  }
  assert.match(shared, /INCIDENT_RESOURCE_TYPES/u);
  assert.match(shared, /INCIDENT_EVIDENCE_FIELDS_INVALID/u);
  assert.match(collection, /incident\.created/u);
  assert.match(detail, /incident\.updated/u);
  assert.match(timeline, /incident\.timeline\.added/u);
  assert.match(evidence, /incident\.evidence\.added/u);
  assert.match(collection, /links|timeline|evidence/u);

  for (const releaseSource of [runner, verifier, postgresGate]) {
    assert.match(releaseSource, /'007_incidents\.sql'/u);
  }
  assert.match(postgresGate, /'incident'/u);
  assert.match(postgresGate, /'incident_resource_link'/u);
  assert.match(postgresGate, /'incident_timeline'/u);
  assert.match(postgresGate, /'incident_evidence'/u);
});
