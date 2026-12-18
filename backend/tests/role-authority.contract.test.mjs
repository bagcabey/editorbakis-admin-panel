import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');

const read = (relativePath) => readFile(join(backendDirectory, relativePath), 'utf8');

function section(source, start, end) {
  const startIndex = source.indexOf(start);
  assert.notEqual(startIndex, -1, `${start} bölümü bulunamadı`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(endIndex, -1, `${start} bölümü ${end} öncesinde kapanmıyor`);
  return source.slice(startIndex, endIndex);
}

test('CEO, baş editör ve editör rol yüzeyi UI ile API arasında aynı sınırları taşır', async () => {
  const [frontend, teamRoute, invitations, memberRoute, roleAuthority] = await Promise.all([
    read('src/app/workspace-app.tsx'),
    read('src/app/api/team/route.ts'),
    read('src/app/api/team/invitations/route.ts'),
    read('src/app/api/team/members/[memberId]/route.ts'),
    read('src/security/workspace-role-authority.ts'),
  ]);
  const team = section(frontend, 'function TeamBase', 'function Profile');

  for (const role of ['editor', 'lead_editor', 'admin']) {
    assert.match(roleAuthority, new RegExp(`'${role}'`, 'u'));
    assert.match(memberRoute, new RegExp(`isManagedWorkspaceRole\\(body\\.role\\)`, 'u'));
  }
  assert.match(team, /Ekip & yetki/u);
  assert.match(team, /value="editor">Editör/u);
  assert.match(team, /value="lead_editor">Baş editör/u);
  assert.match(team, /value="admin">CEO/u);
  assert.match(team, /const canInvite = activeRole === 'admin'/u);
  assert.match(team, /const canGrantAdmin = activeRole === 'admin'/u);
  assert.ok(team.includes('/api/team/invitations'));
  assert.ok(team.includes('/api/team/members/${member.id}'));

  assert.match(teamRoute, /withAuthenticatedRequest/u);
  assert.match(teamRoute, /POST as createInvitation/u);
  assert.match(invitations, /requireRole\(context, workspaceId, \['admin'\]\)/u);
  assert.match(memberRoute, /export async function GET/u);
  assert.match(memberRoute, /export async function PATCH/u);
  assert.match(memberRoute, /export async function DELETE/u);
  assert.match(memberRoute, /requireRole\(context, workspaceId, \['admin'\]\)/u);
  assert.match(memberRoute, /SELF_MEMBER_CHANGE_NOT_ALLOWED/u);
  assert.match(memberRoute, /LAST_ADMIN_REQUIRED/u);
  assert.match(memberRoute, /ADMIN_ROLE_REQUIRES_ADMIN/u);
});

test('rol yönetimi normal, boş, loading, hata, yetkisiz ve eşzamanlı durumlarını fail-closed taşır', async () => {
  const [frontend, memberRoute, teamShared, migration, memberDetailMigration, memberVisibilityMigration, reactivationVisibilityMigration, adminSecurity, rbac] = await Promise.all([
    read('src/app/workspace-app.tsx'),
    read('src/app/api/team/members/[memberId]/route.ts'),
    read('src/app/api/team/_shared.ts'),
    read('032_role_authority_concurrency.sql'),
    read('033_team_member_detail_access.sql'),
    read('034_team_member_visibility.sql'),
    read('035_team_member_reactivation_visibility.sql'),
    read('021_admin_security_rbac.sql'),
    read('src/security/admin-rbac.ts'),
  ]);
  const team = section(frontend, 'function TeamBase', 'function Profile');

  assert.match(team, /Davetler yükleniyor…/u);
  assert.match(team, /Henüz davet yok\./u);
  assert.match(team, /form-error.*role="alert"/su);
  assert.match(team, /disabled=\{memberBusyNow\}/u);
  assert.match(team, /disabled=\{busy\}/u);

  assert.match(memberRoute, /withAuthenticatedRequest/u);
  assert.match(memberRoute, /assertAllowedFields\(body, \['role', 'status', 'version', 'customRoleId', 'customRoleCode'\]\)/u);
  assert.match(memberRoute, /MEMBER_VERSION_INVALID/u);
  assert.match(memberRoute, /MEMBER_VERSION_CONFLICT/u);
  assert.match(memberRoute, /for update of wm, au/u);
  assert.match(memberRoute, /version = version \+ 1/u);
  assert.match(teamShared, /expectedVersion\?: number \| null/u);
  assert.match(teamShared, /currentVersion\?: number \| null/u);
  assert.match(memberRoute, /SELF_MEMBER_CHANGE_NOT_ALLOWED/u);

  const normalizedMigration = migration.replaceAll(/\s+/gu, ' ').toLowerCase();
  assert.match(normalizedMigration, /add column if not exists version integer not null default 1/u);
  assert.match(normalizedMigration, /drop policy if exists workspace_membership_app_manager/u);
  assert.match(normalizedMigration, /array\['admin'::workspace_role\]/u);
  assert.doesNotMatch(normalizedMigration, /array\['admin'::workspace_role, 'coordinator'::workspace_role\]/u);
  assert.match(normalizedMigration, /workspace_membership_version_check/u);
  assert.match(normalizedMigration, /grant update \(role, membership_status, version\)/u);
  assert.match(memberDetailMigration, /grant select \(last_login_at\) on public\.app_user to eb_app/u);
  assert.match(memberVisibilityMigration, /membership_status <> 'deactivated'/u);
  assert.match(reactivationVisibilityMigration, /from public\.workspace_membership wm/u);

  assert.match(adminSecurity, /execute format\('revoke all on public\.%i from public, eb_app/iu);
  assert.doesNotMatch(adminSecurity, /grant (?:select|insert|update|delete|all).*platform_user_role.*to eb_app/u);
  assert.match(rbac, /ADMIN_SECURITY_PERMISSIONS/u);
});

test('role authority migration release zinciri ve RLS kanıtı tüm kapılara kayıtlıdır', async () => {
  const [runner, verifier, postgresGate, smoke] = await Promise.all([
    read('scripts/migrate.mjs'),
    read('scripts/verify-production.mjs'),
    read('tests/postgres.integration.mjs'),
    read('tests/release-smoke.mjs'),
  ]);
  for (const source of [runner, verifier, postgresGate, smoke]) {
    assert.match(source, /032_role_authority_concurrency\.sql/u);
    assert.match(source, /033_team_member_detail_access\.sql/u);
    assert.match(source, /034_team_member_visibility\.sql/u);
    assert.match(source, /035_team_member_reactivation_visibility\.sql/u);
  }
});
