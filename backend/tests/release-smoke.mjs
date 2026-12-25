import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const baseValue = process.env.EDITORBAKIS_SMOKE_URL?.trim();
const taskId = process.env.EDITORBAKIS_SMOKE_TASK_ID?.trim();
const bearerToken = process.env.EDITORBAKIS_SMOKE_BEARER_TOKEN;
const requireAuthenticatedSmoke = process.env.EDITORBAKIS_REQUIRE_AUTH_SMOKE === '1';
const backendDirectory = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const sensitiveResponseKeys = [
  'workspaceId',
  'assigneeId',
  'finance',
  'private_note',
  'student_sensitive',
];
const migrationFiles = [
  '001_core.sql',
  '002_calendar_workshop_delivery.sql',
  '003_security_enforcement.sql',
  '004_identity_profiles.sql',
  '005_invitation_delivery.sql',
  '006_calendar_link_integrity.sql',
  '007_incidents.sql',
  '008_profile_avatar.sql',
  '009_security_hardening.sql',
  '010_editorial_chain.sql',
  '011_workshop_lifecycle.sql',
  '012_admin_operations.sql',
  '013_security_followups.sql',
  '014_editorial_storage.sql',
  '015_workshop_followups.sql',
  '016_catalog_admin_operations.sql',
  '017_membership_privacy_hardening.sql',
  '018_editorial_access_hardening.sql',
  '019_student_owner_detail_version.sql',
  '020_student_workshop_safe.sql',
  '021_admin_security_rbac.sql',
  '022_authors_tasks.sql',
  '023_approvals_reports.sql',
  '024_self_service_finance_documents_leave.sql',
  '025_collaboration_notifications.sql',
  '026_announcement_reads.sql',
  '027_workshop_service_catalog.sql',
  '028_safe_audit_projections.sql',
  '029_audit_context_hardening.sql',
  '030_catalog_management.sql',
  '031_archive_recovery.sql',
  '032_role_authority_concurrency.sql',
  '033_team_member_detail_access.sql',
  '034_team_member_visibility.sql',
  '035_team_member_reactivation_visibility.sql',
  '036_custom_roles_permissions.sql',
  '037_calendar_series_updates.sql',
  '038_custom_role_assignments.sql',
  '039_calendar_series_projection.sql',
  '040_custom_role_team_projection.sql',
  '041_custom_role_assignment_policy.sql',
  '042_custom_role_permission_policies.sql',
  '043_custom_role_permission_rls_helper.sql',
  '044_custom_role_announcement_creator_read.sql',
  '045_membership_admin_read_policy.sql',
  '046_collaboration_thread_rls_fix.sql',
  '047_role_lock.sql',
  '048_expertise.sql',
  '049_board.sql',
  '050_finance.sql',
  '051_workshop_readers.sql',
  '052_audit_readers.sql',
  '053_homework_submission_read.sql',
  '054_member_directory.sql',
  '055_record_trash.sql',
];

function assertSafeAuthenticatedBody(body) {
  assert.ok(body && typeof body === 'object' && !Array.isArray(body) && 'data' in body, 'AUTHENTICATED_SMOKE_RESPONSE_INVALID');
  assert.ok(body.data && typeof body.data === 'object' && !Array.isArray(body.data), 'AUTHENTICATED_SMOKE_DATA_INVALID');
  for (const key of sensitiveResponseKeys) {
    assert.equal(Object.hasOwn(body, key), false, `AUTHENTICATED_SMOKE_SENSITIVE_FIELD_${key}`);
    assert.equal(Object.hasOwn(body.data, key), false, `AUTHENTICATED_SMOKE_SENSITIVE_FIELD_${key}`);
  }
}

test('authenticated smoke contract rejects sensitive response fields', () => {
  assert.doesNotThrow(() => assertSafeAuthenticatedBody({ data: { id: 'synthetic-task' } }));
  for (const key of sensitiveResponseKeys) {
    assert.throws(() => assertSafeAuthenticatedBody({ [key]: 'leak', data: {} }), /AUTHENTICATED_SMOKE_SENSITIVE_FIELD/u);
    assert.throws(() => assertSafeAuthenticatedBody({ data: { [key]: 'leak' } }), /AUTHENTICATED_SMOKE_SENSITIVE_FIELD/u);
  }
});

test('Vercel build is migration-free and migration guard is fail-closed', async () => {
  const packageJson = JSON.parse(await readFile(join(backendDirectory, 'package.json'), 'utf8'));
  assert.equal(packageJson.scripts?.['vercel-build'], 'npm run next:build');
  const migrationSource = await readFile(join(backendDirectory, 'scripts', 'migrate.mjs'), 'utf8');
  assert.match(migrationSource, /MIGRATION_FORBIDDEN_IN_VERCEL_BUILD/);
  assert.match(migrationSource, /MIGRATION_EXPLICIT_APPROVAL_REQUIRED/);
  assert.match(migrationSource, /MIGRATION_TARGET_MUST_BE_PRODUCTION/);
  assert.match(migrationSource, /MIGRATION_DATABASE_HOST_MISMATCH/);
});

test('release migration manifest includes the complete numbered runner and PostgreSQL chain', async () => {
  const [runner, postgresGate, incident, profileAvatar, identityProfiles] = await Promise.all([
    readFile(join(backendDirectory, 'scripts', 'migrate.mjs'), 'utf8'),
    readFile(join(backendDirectory, 'tests', 'postgres.integration.mjs'), 'utf8'),
    readFile(join(backendDirectory, '007_incidents.sql'), 'utf8'),
    readFile(join(backendDirectory, '008_profile_avatar.sql'), 'utf8'),
    readFile(join(backendDirectory, '004_identity_profiles.sql'), 'utf8'),
  ]);

  for (const filename of migrationFiles) {
    for (const [label, source] of [['migration runner', runner], ['PostgreSQL gate', postgresGate]]) {
      assert.match(source, new RegExp(filename.replace('.', '\\.'), 'u'), `${label}: ${filename} kaydı eksik`);
    }
  }

  assert.match(runner, /await client\.query\('begin'\)/u);
  assert.match(runner, /await client\.query\(source\)/u);
  assert.match(runner, /await client\.query\('commit'\)/u);
  assert.match(runner, /await client\.query\('rollback'\)/u);

  const incidentSource = incident.replaceAll(/\s+/gu, ' ').toLowerCase();
  for (const marker of ['create table incident', 'create table incident_resource_link', 'create table incident_timeline', 'create table incident_evidence', 'enable row level security', 'force row level security', 'create policy', 'incident_resource_context_valid']) {
    assert.match(incidentSource, new RegExp(marker.replaceAll(' ', '\\s+'), 'u'), `007 incident kapısı eksik: ${marker}`);
  }

  const profileAvatarSource = profileAvatar.replaceAll(/\s+/gu, ' ').toLowerCase();
  for (const marker of ['alter table public.editor_profile', 'add column if not exists avatar_data', 'add column if not exists avatar_content_type', 'add column if not exists avatar_bytes', 'add column if not exists avatar_sha256', 'add column if not exists avatar_updated_at', 'editor_profile_avatar_metadata_check', 'image/jpeg', 'image/png', 'image/webp', '2097152']) {
    assert.match(profileAvatarSource, new RegExp(marker.replaceAll(' ', '\\s+'), 'u'), `008 profil avatar kapısı eksik: ${marker}`);
  }
  assert.doesNotMatch(profileAvatarSource, /image\/svg/u, '008 SVG avatar kabul etmemeli');

  const identitySource = identityProfiles.replaceAll(/\s+/gu, ' ').toLowerCase();
  for (const marker of ['editor_profile', 'enable row level security', 'force row level security', 'create policy editor_profile']) {
    assert.match(identitySource, new RegExp(marker.replaceAll(' ', '\\s+'), 'u'), `profil avatar RLS taban kapısı eksik: ${marker}`);
  }
});

function getSmokeUrl() {
  assert.ok(baseValue, 'EDITORBAKIS_SMOKE_URL gerekli');
  const url = new URL(baseValue);
  if (url.protocol !== 'https:' && process.env.EDITORBAKIS_ALLOW_HTTP_SMOKE !== '1') {
    assert.fail('Smoke URL HTTPS olmalı');
  }
  assert.ok(taskId, 'EDITORBAKIS_SMOKE_TASK_ID gerekli');
  return new URL(`/api/editor-tasks/${encodeURIComponent(taskId)}`, url);
}

async function call(url, authorization) {
  const headers = {
    accept: 'application/json',
    'x-request-id': `release-smoke-test-${Date.now()}`,
  };
  if (authorization) headers.authorization = `Bearer ${authorization}`;
  return fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
}

test('deployed route keeps the unauthenticated boundary closed', { skip: baseValue ? false : 'EDITORBAKIS_SMOKE_URL yok; deploy smoke bilinçli olarak atlandı' }, async () => {
  const response = await call(getSmokeUrl());
  assert.equal(response.status, 401);
  assert.match(response.headers.get('content-type') ?? '', /^application\/json/);
  const body = await response.json();
  if (!body || typeof body !== 'object' || body.error !== 'UNAUTHENTICATED') {
    assert.fail('UNAUTHENTICATED_RESPONSE_INVALID');
  }
});

test('deployed route returns a safe authenticated projection', {
  skip: baseValue && requireAuthenticatedSmoke ? false : 'EDITORBAKIS_REQUIRE_AUTH_SMOKE=1 değil; authenticated smoke atlandı',
}, async () => {
  assert.ok(bearerToken, 'EDITORBAKIS_SMOKE_BEARER_TOKEN gerekli');
  const response = await call(getSmokeUrl(), bearerToken);
  assert.equal(response.status, 200);
  const body = await response.json();
  assertSafeAuthenticatedBody(body);
});
