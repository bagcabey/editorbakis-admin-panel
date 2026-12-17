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

test('Slice 5 platform RBAC migration is additive, trusted-only, and safe to register', async () => {
  const [migration, runner, postgresGate, releaseSmoke] = await Promise.all([
    read('021_admin_security_rbac.sql'),
    read('scripts/migrate.mjs'),
    read('tests/postgres.integration.mjs'),
    read('tests/release-smoke.mjs'),
  ]);
  const normalized = migration.replaceAll(/\s+/gu, ' ').toLowerCase();

  for (const table of ['platform_role', 'platform_permission', 'platform_role_permission', 'platform_user_role']) {
    assert.match(normalized, new RegExp(`create table if not exists public\\.${table}`, 'u'));
  }
  assert.match(normalized, /array\[ 'platform_role', 'platform_permission', 'platform_role_permission', 'platform_user_role' \]/u);
  assert.match(normalized, /execute format\('alter table public\.%i enable row level security'/u);
  assert.match(normalized, /execute format\('alter table public\.%i force row level security'/u);
  assert.match(normalized, /is_platform_super_admin/u);
  assert.match(normalized, /has_platform_permission/u);
  assert.match(normalized, /admin_audit_summary/u);
  const auditViewStart = normalized.indexOf('create or replace view eb_security.admin_audit_summary');
  const auditViewEnd = normalized.indexOf('alter view eb_security.admin_audit_summary', auditViewStart);
  const auditView = normalized.slice(auditViewStart, auditViewEnd);
  assert.doesNotMatch(auditView, /before_data|after_data/u);
  assert.match(normalized, /revoke all on public\.%i from public, eb_app/u);
  assert.doesNotMatch(normalized, /grant (?:select|insert|update|delete|all).*on (?:public\.)?platform_user_role.*to eb_app/u);
  assert.match(normalized, /super_admin/u);
  assert.match(normalized, /admin\.audit\.read/u);

  for (const source of [runner, postgresGate, releaseSmoke]) {
    assert.match(source, /021_admin_security_rbac\.sql/u);
  }
});

test('Slice 5 security API keeps workspace admin compatibility and platform scope narrow', async () => {
  const [route, shared, rbac] = await Promise.all([
    read('src/app/api/admin/security/route.ts'),
    read('src/app/api/admin/security/_shared.ts'),
    read('src/security/admin-rbac.ts'),
  ]);

  assert.match(route, /withAuthenticatedRequest/u);
  assert.match(route, /parseAdminSecurityScope/u);
  assert.match(route, /parseAdminSecurityLimit/u);
  assert.match(shared, /wm\.role = 'admin'::workspace_role/u);
  assert.match(shared, /is_platform_super_admin/u);
  assert.match(shared, /has_platform_permission/u);
  assert.match(shared, /scope === 'platform' && !access\.isPlatformSuperAdmin/u);
  assert.match(shared, /admin\.security\.read/u);
  assert.match(shared, /eb_security\.admin_audit_summary/u);
  assert.match(shared, /admin\.security\.read/u);
  assert.doesNotMatch(shared, /password_hash|token_hash|before_data|after_data/u);
  assert.match(shared, /admin\.security\.read/u);
  assert.match(rbac, /ADMIN_SECURITY_ROLES/u);
  assert.match(rbac, /ADMIN_SECURITY_PERMISSIONS/u);
  assert.match(rbac, /ADMIN_SECURITY_SCOPE_INVALID/u);
});
