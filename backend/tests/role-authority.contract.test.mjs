import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const panelDirectory = join(backendDirectory, 'src', 'app', 'panel');

const normalize = (source) => source.replaceAll(/\r\n?/gu, '\n');
const read = (relativePath) => readFile(join(backendDirectory, relativePath), 'utf8').then(normalize);
const readPanel = (relativePath) => readFile(join(panelDirectory, relativePath), 'utf8').then(normalize);

test('Yönetici, baş editör ve editör yeni panelde aynı yetki sınırlarını taşır', async () => {
  const [panel, team, board, works, calendar, workshops, muhasebe, teamRoute, invitations, memberRoute, roleAuthority] = await Promise.all([
    readPanel('panel-app.tsx'),
    readPanel('screens/ekip.tsx'),
    readPanel('screens/pano.tsx'),
    readPanel('screens/eserler.tsx'),
    readPanel('screens/takvim.tsx'),
    readPanel('screens/atolyeler.tsx'),
    readPanel('screens/muhasebe.tsx'),
    read('src/app/api/team/route.ts'),
    read('src/app/api/team/invitations/route.ts'),
    read('src/app/api/team/members/[memberId]/route.ts'),
    read('src/security/workspace-role-authority.ts'),
  ]);

  for (const role of ['editor', 'lead_editor', 'admin']) {
    assert.match(roleAuthority, new RegExp(`['"]${role}['"]`, 'u'));
    assert.match(memberRoute, /isManagedWorkspaceRole\(body\.role\)/u);
  }

  assert.match(panel, /admin:\s*\[BOARD, WORKS, CALENDAR, WORKSHOPS, TEAM, FINANCE, \{ view: 'yonetim'/u);
  assert.match(panel, /lead_editor:\s*\[BOARD, WORKS, CALENDAR, WORKSHOPS, TEAM, FINANCE, INFO\]/u);
  assert.match(panel, /editor:\s*\[\{ view: 'islerim'/u);
  const editorStart = panel.indexOf("editor: [{ view: 'islerim'");
  const editorMenu = panel.slice(editorStart, panel.indexOf('\n  };', editorStart));
  assert.doesNotMatch(editorMenu, /TEAM|FINANCE|yonetim/u);

  // Ortak kayıt daveti ve üyelik durumu yalnız yöneticinin düğmeleridir.
  assert.match(team, /const invitations = useApi<InvitationsResponse>\(me\.role === 'admin' \? ['"]\/api\/team\/invitations\?limit=100['"] : null\)/u);
  assert.match(team, /me\.role === 'admin' \? <button[\s\S]*?>Editör davet et/u);
  assert.match(team, /me\.role === 'admin' && member\.role === 'editor'/u);
  assert.match(team, /team\.data\.leadEditorSlotOpen === true/u);
  assert.doesNotMatch(team, /value="admin"|name="role"|customRoleId|customRoleCode/u);
  assert.match(board, /const canAssign = mode === 'board' && me\.role === 'admin'/u);
  assert.match(works, /const canAssign = detail\.canEdit && me\.role === 'admin'/u);
  assert.match(calendar, /const canCreate = me\.role === 'admin'/u);
  assert.match(calendar, /selectedEvent\?\.ownerId === me\.id && me\.role === 'admin'/u);
  assert.match(workshops, /const canManage = detail\.data\?\.workshop\.canManage === true/u);
  assert.match(muhasebe, /const canEdit = summary\.data\?\.canEdit === true/u);

  assert.match(teamRoute, /withAuthenticatedRequest/u);
  assert.match(teamRoute, /POST as createInvitation/u);
  assert.match(invitations, /requireRole\(context, workspaceId, \['admin'\]\)/u);
  assert.match(memberRoute, /export async function GET/u);
  assert.match(memberRoute, /export async function PATCH/u);
  assert.match(memberRoute, /export async function DELETE/u);
  assert.match(memberRoute, /requireRole\(context, workspaceId, \['admin'\]\)/u);
  assert.match(memberRoute, /SELF_MEMBER_CHANGE_NOT_ALLOWED/u);
  assert.match(memberRoute, /ADMIN_ROLE_LOCKED/u);
  assert.match(memberRoute, /ADMIN_ROLE_REQUIRES_ADMIN/u);
  assert.match(roleAuthority, /actorRole === 'admin' && \(targetRole === 'editor' \|\| targetRole === 'lead_editor'\)/u);
});

test('rol yönetimi yeni panelde normal, boş, loading, hata, yetkisiz ve eşzamanlı durumlarını fail-closed taşır', async () => {
  const [panel, yonetim, team, memberRoute, teamShared, migration, memberDetailMigration, memberVisibilityMigration, reactivationVisibilityMigration, adminSecurity, rbac] = await Promise.all([
    readPanel('panel-app.tsx'),
    readPanel('screens/yonetim.tsx'),
    readPanel('screens/ekip.tsx'),
    read('src/app/api/team/members/[memberId]/route.ts'),
    read('src/app/api/team/_shared.ts'),
    read('032_role_authority_concurrency.sql'),
    read('033_team_member_detail_access.sql'),
    read('034_team_member_visibility.sql'),
    read('035_team_member_reactivation_visibility.sql'),
    read('021_admin_security_rbac.sql'),
    read('src/security/admin-rbac.ts'),
  ]);

  assert.match(yonetim, /Yönetim ekranına erişim yetkin yok/u);
  assert.match(team, /Loadable loading=\{loading\} error=\{error\} onRetry=\{reloadAll\}/u);
  assert.match(team, /Bu süzgece uyan ekip üyesi yok/u);
  assert.match(team, /inviteError \? <p className="uyari" role="alert"/u);
  assert.match(team, /actionError \? <div className="uyari ekip-uyari" role="alert"/u);
  assert.match(team, /disabled=\{memberBusy === member\.id\}/u);
  assert.match(team, /disabled=\{inviteBusy\}/u);
  assert.match(team, /disabled=\{memberBusy === `invite:\$\{invitation\.id\}`\}/u);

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
