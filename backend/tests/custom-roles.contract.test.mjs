import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const read = (relativePath) => readFile(join(backendDirectory, relativePath), 'utf8');

test('036 özel rol ve izin migrationı tenant-scoped, RLS zorunlu ve hassas izinlerde fail-closed', async () => {
  const [migration, assignmentMigration, listRoute, roleRoute, permissionRoute, runner, verifier] = await Promise.all([
    read('036_custom_roles_permissions.sql'),
    read('038_custom_role_assignments.sql'),
    read('src/app/api/admin/roles/route.ts'),
    read('src/app/api/admin/roles/[roleId]/route.ts'),
    read('src/app/api/admin/roles/[roleId]/permissions/route.ts'),
    read('scripts/migrate.mjs'),
    read('scripts/verify-production.mjs'),
  ]);
  const normalized = migration.replaceAll(/\s+/gu, ' ').toLowerCase();
  for (const marker of [
    'create table if not exists public.workspace_permission',
    'create table if not exists public.workspace_custom_role',
    'create table if not exists public.workspace_custom_role_permission',
    'workspace_id uuid not null',
    'version integer not null default 1',
    'enable row level security',
    'force row level security',
    'workspace_custom_role_admin_insert',
    'workspace_custom_role_admin_update',
    'workspace_custom_role_permission_admin_insert',
    'workspace_custom_role_permission_admin_delete',
    'enabled_for_custom_roles',
    'finance.read',
    'student.read_sensitive',
    'document.read_private',
    "array['admin'::workspace_role]",
  ]) assert.ok(normalized.includes(marker), marker);
  assert.match(listRoute, /requireRole\(context, workspaceId, \['admin'\]\)/u);
  assert.match(listRoute, /appendAudit/u);
  assert.match(roleRoute, /requireVersion/u);
  assert.match(roleRoute, /VERSION_CONFLICT/u);
  assert.match(permissionRoute, /PERMISSION_NOT_ALLOWED/u);
  assert.match(permissionRoute, /custom_role\.permissions_replaced/u);
  assert.match(permissionRoute, /version = version \+ 1/u);
  for (const source of [runner, verifier]) assert.match(source, /036_custom_roles_permissions\.sql/u);
});

test('038 özel rol ataması üyelik ve davet kabul zincirine admin-only, tenant-scoped ve aktif rol şartıyla bağlanır', async () => {
  const [migration, memberRoute, invitationRoute, teamRoute, auth, assignment, permissions, runner, verifier, postgresGate, smoke] = await Promise.all([
    read('038_custom_role_assignments.sql'),
    read('src/app/api/team/members/[memberId]/route.ts'),
    read('src/app/api/team/invitations/route.ts'),
    read('src/app/api/team/route.ts'),
    read('src/auth.ts'),
    read('src/security/custom-role-assignment.ts'),
    read('src/security/workspace-permissions.ts'),
    read('scripts/migrate.mjs'),
    read('scripts/verify-production.mjs'),
    read('tests/postgres.integration.mjs'),
    read('tests/release-smoke.mjs'),
  ]);
  const normalized = migration.replaceAll(/\s+/gu, ' ').toLowerCase();
  for (const marker of [
    'add column if not exists custom_role_id uuid',
    'foreign key (custom_role_id, workspace_id)',
    'references public.workspace_custom_role(id, workspace_id)',
    'workspace_membership_app_manager',
    'workspace_invitation_app_manager_insert',
    'custom_role_id is null',
    'and r.active',
    'grant update (custom_role_id) on public.workspace_membership',
  ]) assert.ok(normalized.includes(marker), marker);
  assert.match(memberRoute, /parseCustomRoleReference/u);
  assert.match(memberRoute, /resolveActiveCustomRole/u);
  assert.match(memberRoute, /custom_role_id = \$5::uuid/u);
  assert.match(invitationRoute, /parseCustomRoleReference/u);
  assert.match(invitationRoute, /insert into workspace_invitation[\s\S]*custom_role_id/u);
  assert.match(teamRoute, /customRoleCode/u);
  assert.match(auth, /wi\.custom_role_id/u);
  assert.match(auth, /INVITATION_CUSTOM_ROLE_UNAVAILABLE/u);
  assert.match(assignment, /CUSTOM_ROLE_REFERENCE_CONFLICT/u);
  assert.match(assignment, /CUSTOM_ROLE_NOT_FOUND/u);
  assert.match(permissions, /p\.enabled_for_custom_roles/u);
  assert.doesNotMatch(permissions, /finance\.read['"]/u);
  for (const source of [runner, verifier, postgresGate, smoke]) assert.match(source, /038_custom_role_assignments\.sql/u);
});

test('041 arşivli özel rol atamasını korur ve announcement.create merkezi permission sınırından geçer', async () => {
  const [migration, announcementRoute, permissionRoute, runner, verifier, postgresGate, smoke] = await Promise.all([
    read('041_custom_role_assignment_policy.sql'),
    read('src/app/api/collaboration/announcements/route.ts'),
    read('src/app/api/admin/roles/[roleId]/permissions/route.ts'),
    read('scripts/migrate.mjs'),
    read('scripts/verify-production.mjs'),
    read('tests/postgres.integration.mjs'),
    read('tests/release-smoke.mjs'),
  ]);
  const normalized = migration.replaceAll(/\s+/gu, ' ').toLowerCase();
  for (const marker of [
    'create or replace function eb_security.custom_role_assignment_update_allowed',
    'security definer',
    'workspace_membership_app_manager',
    'workspace_membership_app_manager_insert',
    'workspace_membership_app_manager_delete',
    'custom_role_assignment_update_allowed(workspace_id, user_id, custom_role_id)',
    'r.active',
  ]) assert.ok(normalized.includes(marker), marker);
  assert.match(announcementRoute, /requirePermission\(context, workspaceId, 'announcement\.create'\)/u);
  assert.match(permissionRoute, /order by code/u);
  for (const source of [runner, verifier, postgresGate, smoke]) assert.match(source, /041_custom_role_assignment_policy\.sql/u);
});

test('temel çalışma yüzeyleri özel rol izinlerini gerçek mutasyon ve okuma kapısında uygular', async () => {
  const sources = await Promise.all([
    read('src/app/api/works/route.ts'),
    read('src/app/api/works/[workId]/route.ts'),
    read('src/app/api/calendar/route.ts'),
    read('src/app/api/calendar/[eventId]/route.ts'),
    read('src/app/api/workshops/route.ts'),
    read('src/app/api/workshops/[cohortId]/route.ts'),
  ]);
  const [works, workDetail, calendar, calendarDetail, workshops, workshopDetail] = sources;
  assert.match(works, /requirePermission\(context, workspaceId, 'work\.read\.summary'\)/u);
  assert.match(works, /requirePermission\(context, workspaceId, 'work\.create'\)/u);
  assert.match(workDetail, /requirePermission\(auth, workspaceId, 'work\.update\.own'\)/u);
  assert.match(calendar, /requirePermission\(auth, workspaceId, 'calendar\.read\.team_summary'\)/u);
  assert.match(calendar, /requirePermission\(auth, workspaceId, 'calendar\.manage\.own'\)/u);
  assert.match(calendarDetail, /requirePermission\(auth, workspaceId, 'calendar\.manage\.own'\)/u);
  assert.match(workshops, /requirePermission\(context, workspaceId, 'workshop\.read\.summary'\)/u);
  assert.match(workshops, /requirePermission\(context, workspaceId, 'workshop\.manage\.own'\)/u);
  assert.match(workshopDetail, /requirePermission\(auth, workspaceId, 'workshop\.manage\.own'\)/u);
});
