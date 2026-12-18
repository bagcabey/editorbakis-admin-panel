import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDirectory = join(fileURLToPath(new URL('.', import.meta.url)), '..');

function read(relativePath) {
  return readFile(join(backendDirectory, relativePath), 'utf8');
}

test('028 remains immutable and 029 replaces audit projections with an explicit safe column contract', async () => {
  const [legacySource, hardeningSource] = await Promise.all([
    read('028_safe_audit_projections.sql'),
    read('029_audit_context_hardening.sql'),
  ]);
  const legacy = legacySource.replaceAll(/\s+/gu, ' ').toLowerCase();
  const normalized = hardeningSource.replaceAll(/\s+/gu, ' ').toLowerCase();

  assert.equal((legacy.match(/select ae\.\*/gu) ?? []).length, 2, '028 uygulanmış migration olarak değişmeden kalmalı');
  assert.match(normalized, /create or replace function eb_security\.work_audit_summary/u);
  assert.match(normalized, /create or replace function eb_security\.workshop_audit_summary/u);
  assert.doesNotMatch(normalized, /select ae\.\*/u);
  assert.match(normalized, /select ae\.id, ae\.workspace_id, ae\.actor_id, ae\.action, ae\.resource_type, ae\.resource_id, ae\.allowed, ae\.reason, ae\.changed_fields, ae\.data_class, ae\.occurred_at from public\.audit_event ae/u);
  assert.equal((normalized.match(/select ae\.id,/gu) ?? []).length, 2);
  assert.doesNotMatch(normalized, /select ae\.(?:before_data|after_data|correlation_id)/u);
});

test('029 closes the request-context membership and raw audit-payload boundaries', async () => {
  const migration = await read('029_audit_context_hardening.sql');
  const normalized = migration.replaceAll(/\s+/gu, ' ').toLowerCase();

  assert.match(normalized, /create or replace function eb_security\.set_request_context\( p_user_id uuid, p_workspace_id uuid \)/u);
  assert.match(normalized, /au\.status = 'active'/u);
  assert.match(normalized, /wm\.membership_status = 'active'/u);
  assert.match(normalized, /request_context_membership_required/u);
  assert.match(normalized, /security definer/u);
  assert.match(normalized, /set search_path = pg_catalog, public/u);

  assert.match(normalized, /stored_before jsonb := p_before_data/u);
  assert.match(normalized, /stored_after jsonb := p_after_data/u);
  assert.match(normalized, /current_setting\('role', true\) = 'eb_app'/u);
  assert.match(normalized, /stored_before := null/u);
  assert.match(normalized, /stored_after := null/u);
  assert.match(normalized, /before_data, after_data \)/u);
  assert.match(normalized, /stored_before, stored_after/u);
  assert.doesNotMatch(normalized, /values \([\s\S]*p_before_data[\s\S]*p_after_data/u);
});

test('029 is registered in every migration manifest', async () => {
  const sources = await Promise.all([
    read('scripts/migrate.mjs'),
    read('scripts/verify-production.mjs'),
    read('tests/postgres.integration.mjs'),
    read('tests/release-smoke.mjs'),
  ]);
  for (const source of sources) assert.match(source, /029_audit_context_hardening\.sql/u);
});
