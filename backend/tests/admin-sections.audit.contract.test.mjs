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

test('Eserler, Ekip, Profilim ve Ayarlar yeni panel sözleşmeleri kendi route sınırlarıyla uyumlu', async () => {
  const [panel, works, team, profile, settings, worksRoute, teamRoute, memberRoute, invitationsRoute, profileRoute, expertiseRoute, authMeRoute, authLogoutRoute] = await Promise.all([
    readPanel('panel-app.tsx'),
    readPanel('screens/eserler.tsx'),
    readPanel('screens/ekip.tsx'),
    readPanel('screens/profil.tsx'),
    readPanel('screens/ayarlar.tsx'),
    read('src/app/api/library-works/route.ts'),
    read('src/app/api/team/route.ts'),
    read('src/app/api/team/members/[memberId]/route.ts'),
    read('src/app/api/team/invitations/route.ts'),
    read('src/app/api/profile/route.ts'),
    read('src/app/api/expertise/route.ts'),
    read('src/app/api/auth/me/route.ts'),
    read('src/app/api/auth/logout/route.ts'),
  ]);

  assert.match(panel, /import EserlerScreen from ['"]\.\/screens\/eserler\.js['"]/u);
  assert.match(panel, /import EkipScreen from ['"]\.\/screens\/ekip\.js['"]/u);
  assert.match(panel, /import ProfilScreen from ['"]\.\/screens\/profil\.js['"]/u);
  assert.match(panel, /import AyarlarScreen from ['"]\.\/screens\/ayarlar\.js['"]/u);

  assert.match(works, /const input:\s*WorkInput\s*=\s*\{\s*title:\s*cleanTitle,\s*author:\s*cleanAuthor,\s*genre:\s*genre \|\| null,\s*wordCount:\s*count,\s*brief:\s*brief\.trim\(\),\s*fileUrl:\s*fileUrl\.trim\(\) \|\| null\s*\}/u);
  assert.match(works, /api<\{ work: WorkRow \}>\(['"]\/api\/library-works['"],\s*['"]POST['"],\s*input\)/u);
  assert.match(worksRoute, /export async function POST\s*\(request: Request\)[\s\S]*requireRole\(auth, workspaceId, \['admin'\]\)/u);
  assert.match(works, /if \(busy\) return/u);
  assert.match(works, /worksApi\.reload\(\);\s*notify\(`\$\{work\.title\} eklendi`\);\s*go\('eser', work\.id\)/u);

  assert.match(team, /const invitations = useApi<InvitationsResponse>\(me\.role === 'admin' \? ['"]\/api\/team\/invitations\?limit=100['"] : null\)/u);
  assert.match(team, /me\.role === 'admin' \? <button[\s\S]*?>Editör davet et/u);
  assert.match(team, /api\(['"]\/api\/team\/invitations['"],\s*['"]POST['"],\s*\{ email: inviteEmail\.trim\(\), role: inviteRole \}\)/u);
  assert.match(team, /invitations\.reload\(\)/u);
  assert.match(teamRoute, /export async function POST\s*\(request: Request\)[\s\S]*requireRole\(context, workspaceId, \['admin'\]\)/u);
  assert.match(teamRoute, /POST as createInvitation/u);
  assert.match(invitationsRoute, /requireRole\(context, workspaceId, \['admin'\]\)/u);
  assert.match(team, /me\.role === 'admin' && member\.role === 'editor'/u);
  assert.match(memberRoute, /export async function PATCH/u);
  assert.match(memberRoute, /export async function DELETE/u);
  assert.match(memberRoute, /SELF_MEMBER_CHANGE_NOT_ALLOWED/u);
  assert.match(memberRoute, /SELF_MEMBER_REMOVE_NOT_ALLOWED/u);
  assert.match(memberRoute, /ADMIN_ROLE_LOCKED/u);
  assert.doesNotMatch(team, /member\.email|inviteUrl|navigator\.clipboard|password|token|guardianRef|opaqueRef/iu);

  assert.match(profile, /if \(!isOwn \|\| saving \|\| !editor \|\| expertiseVersion === null\) return/u);
  assert.match(profile, /const patch: Record<string, unknown> = \{ version: profileVersion \}/u);
  assert.match(profile, /api<ProfileResponse>\(['"]\/api\/profile['"],\s*['"]PATCH['"],\s*patch\)/u);
  assert.match(profile, /api\(['"]\/api\/expertise['"],\s*['"]PUT['"],\s*expertiseInput\)/u);
  assert.match(profile, /expertiseState\.reload\(\);[\s\S]*profileState\.reload\(\)/u);
  assert.match(profileRoute, /export async function PATCH\s*\(request: Request\)[\s\S]*VERSION_CONFLICT/u);
  assert.match(expertiseRoute, /assertAllowedFields\(body\)[\s\S]*version/u);
  assert.match(profile, /\{isOwn \? <form className="profil-layout"/u);
  assert.match(profile, /<button type="submit" className="dg ana" disabled=\{!dirty \|\| saving\}/u);

  assert.match(settings, /useApi<\{ preferences: Preference \}>\(['"]\/api\/notifications\/preferences['"]\)/u);
  assert.match(settings, /useApi<\{ sessions: Session\[\] \}>\(['"]\/api\/settings\/sessions['"]\)/u);
  assert.match(settings, /useApi<\{ leaveRequests: LeaveRequest\[\] \}>\(['"]\/api\/leave-requests\?scope=mine['"]\)/u);
  assert.match(settings, /<Loadable loading=\{state\.loading\} error=\{state\.error\} onRetry=\{state\.reload\}/u);
  assert.match(panel, /api\(['"]\/api\/auth\/logout['"],\s*['"]POST['"],\s*\{\}\)/u);
  assert.match(authMeRoute, /authenticateRequest\(request\)[\s\S]*cache-control['"]:\s*['"]no-store/u);
  assert.match(authLogoutRoute, /clearSessionCookie\(/u);
});

test('ortak görünüm yeni panelde özel kayıt ayrıntılarını ve yazma sınırlarını projeksiyon seviyesinde sınırlar', async () => {
  const [panel, works, board, calendar, workshops, team, workspaceRoute, sql, roleLockMigration, worksDetailRoute, calendarDetailRoute] = await Promise.all([
    readPanel('panel-app.tsx'),
    readPanel('screens/eserler.tsx'),
    readPanel('screens/pano.tsx'),
    readPanel('screens/takvim.tsx'),
    readPanel('screens/atolyeler.tsx'),
    readPanel('screens/ekip.tsx'),
    read('src/app/api/workspace/route.ts'),
    read('004_identity_profiles.sql'),
    read('047_role_lock.sql'),
    read('src/app/api/works/[workId]/route.ts'),
    read('src/app/api/calendar/[eventId]/route.ts'),
  ]);

  assert.match(panel, /admin:\s*\[BOARD, WORKS, CALENDAR, WORKSHOPS, TEAM, FINANCE, \{ view: 'yonetim'/u);
  assert.match(panel, /lead_editor:\s*\[BOARD, WORKS, CALENDAR, WORKSHOPS, TEAM, FINANCE, INFO\]/u);
  assert.match(panel, /editor:\s*\[\{ view: 'islerim'/u);
  const editorStart = panel.indexOf("editor: [{ view: 'islerim'");
  const editorMenu = panel.slice(editorStart, panel.indexOf('\n  };', editorStart));
  assert.doesNotMatch(editorMenu, /TEAM|FINANCE|yonetim/u);

  assert.match(works, /const canAssign = detail\.canEdit && me\.role === 'admin'/u);
  assert.match(works, /detail\.canEdit \? <form[\s\S]*Aşamaları kaydet/u);
  assert.match(board, /const canAssign = mode === 'board' && me\.role === 'admin' && board\.data\?\.canAssign === true/u);
  assert.match(board, /const mine = board\.data\.tasks\.filter\(\(task\) => task\.editorId === me\.id/u);
  assert.match(board, /api<\{ task: BoardTask \}>\(`\/api\/board\/\$\{encodeURIComponent\(task\.id\)\}`, 'PATCH'/u);

  assert.match(calendar, /const canCreate = me\.role === 'admin'/u);
  assert.match(calendar, /const detailCanManage = selectedEvent\?\.ownerId === me\.id && me\.role === 'admin'/u);
  assert.match(calendar, /function EventReadDialog\(\{ event, canManage/u);
  assert.match(calendar, /\{canManage \|\| me\.role === 'admin' \? <div className="pa">/u);
  assert.match(calendar, /\{canManage \? <button type="button" className="dg ana" onClick=\{onEdit\}>/u);

  assert.match(workshops, /const canManage = detail\.data\?\.workshop\.canManage === true/u);
  assert.match(workshops, /const students = useApi<StudentsResponse>\(canView \?/u);
  assert.match(workshops, /const canEdit = canManage && workshop\.status !== 'archived'/u);
  assert.match(workshops, /Katılımcı bilgilerini yalnız eğitmen, yönetici, baş editör ve izin verilen kişiler görür/u);
  assert.match(workshops, /Bu atölyenin katılımcı listesi senin hesabına açık değil/u);
  assert.match(team, /type TeamMember = \{[\s\S]*displayName: string;[\s\S]*role: Role;/u);
  assert.doesNotMatch(team, /member\.email|member\.phone|guardianRef|opaqueRef|navigator\.clipboard/u);

  assert.match(workspaceRoute, /from eb_security\.workspace_work_summary/u);
  assert.match(workspaceRoute, /from eb_security\.workspace_calendar_summary/u);
  assert.match(workspaceRoute, /from eb_security\.workspace_workshop_summary/u);
  assert.match(workspaceRoute, /row\.ownerId === context\.userId/u);
  assert.match(workspaceRoute, /"authorDisplayName"/u);
  assert.match(workspaceRoute, /"canManage"/u);
  assert.match(worksDetailRoute, /if \(canManage\)/u);
  assert.match(worksDetailRoute, /WORK_SERVICE_OWNER_REQUIRED/u);
  assert.match(calendarDetailRoute, /CALENDAR_OWNER_REQUIRED/u);
  assert.match(calendarDetailRoute, /workspace_calendar_projection/u);

  assert.match(sql, /case when p\.primary_editor_id = eb_security\.request_user_id\(\) then w\.title else 'Çalışma' end as title/u);
  assert.match(roleLockMigration, /w\.author_display_name as "authorDisplayName"/u);
  assert.match(sql, /case when p\.primary_editor_id = eb_security\.request_user_id\(\) then p\.primary_editor_id::text else null end/u);
  assert.match(sql, /case when ce\.owner_id = eb_security\.request_user_id\(\) then ce\.description else null end as description/u);
  assert.match(sql, /ce\.owner_id = eb_security\.request_user_id\(\) or ce\.visibility in \('team_summary', 'workspace'\)/u);
  assert.match(sql, /case when c\.owner_id = eb_security\.request_user_id\(\) then c\.description else null end as description/u);
});

test('yeni panel ekranları hata, boş durum ve yenileme kancalarını korur', async () => {
  const [panel, ui, works, team, profile, settings, workshops, calendar, management] = await Promise.all([
    readPanel('panel-app.tsx'),
    readPanel('ui.tsx'),
    readPanel('screens/eserler.tsx'),
    readPanel('screens/ekip.tsx'),
    readPanel('screens/profil.tsx'),
    readPanel('screens/ayarlar.tsx'),
    readPanel('screens/atolyeler.tsx'),
    readPanel('screens/takvim.tsx'),
    readPanel('screens/yonetim.tsx'),
  ]);

  assert.match(panel, /session\.status === 'loading'[\s\S]*role="status"/u);
  assert.match(panel, /session\.status === 'failed'[\s\S]*Panele ulaşılamadı[\s\S]*Yeniden dene/u);
  assert.match(ui, /export function useApi<T>\(path: string \| null\)[\s\S]*loading:[\s\S]*reload/u);
  assert.match(ui, /export function Loadable[\s\S]*role="alert"[\s\S]*Yeniden dene/u);

  assert.match(works, /Henüz eser yok\.[\s\S]*Eser ekle/u);
  assert.match(works, /Loadable loading=\{worksApi\.loading\} error=\{worksApi\.error\} onRetry=\{worksApi\.reload\}/u);
  assert.match(team, /Bu süzgece uyan ekip üyesi yok/u);
  assert.match(team, /Loadable loading=\{loading\} error=\{error\} onRetry=\{reloadAll\}/u);
  assert.match(profile, /Bu profil bulunamadı/u);
  assert.match(profile, /profileError[\s\S]*onRetry=\{retryProfile\}/u);
  assert.match(profile, /saveError \? <p className="uyari profil-save-error" role="alert"/u);
  assert.match(settings, /Açık oturum bulunamadı/u);
  assert.match(settings, /Henüz izin isteği yok/u);
  assert.match(workshops, /Henüz aktif atölye yok/u);
  assert.match(workshops, /Loadable loading error=\{list\.error\} onRetry=\{reload\}/u);
  assert.match(calendar, /Bu ay için kayıt yok/u);
  assert.match(calendar, /Loadable loading error=\{calendar\.error \|\|/u);
  assert.match(management, /Henüz hizmet kaydı yok/u);
  assert.match(management, /SectionState loading=\{state\.loading\} error=\{state\.error\} reload=\{state\.reload\}/u);
});

test('iş ve atölye denetim geçmişi güvenli projeksiyon üzerinden bağlıdır', async () => {
  const [worksScreen, workshopsScreen, workRoute, workshopRoute, migration, runner, productionVerifier] = await Promise.all([
    readPanel('screens/eserler.tsx'),
    readPanel('screens/atolyeler.tsx'),
    read('src/app/api/works/[workId]/audit/route.ts'),
    read('src/app/api/workshops/[cohortId]/audit/route.ts'),
    read('028_safe_audit_projections.sql'),
    read('scripts/migrate.mjs'),
    read('scripts/verify-production.mjs'),
  ]);

  assert.match(workRoute, /withAuthenticatedRequest/u);
  assert.match(workRoute, /work_audit_summary/u);
  assert.match(workRoute, /changedFields/u);
  assert.match(workRoute, /cache-control['"]:\s*['"]no-store/u);
  assert.match(workRoute, /vary:\s*['"]cookie/u);
  assert.match(workshopRoute, /withAuthenticatedRequest/u);
  assert.match(workshopRoute, /workshop_audit_summary/u);
  assert.match(workshopRoute, /cache-control['"]:\s*['"]no-store/u);
  assert.match(workshopRoute, /vary:\s*['"]cookie/u);
  assert.match(migration, /security definer/iu);
  assert.match(migration, /grant execute on function eb_security\.work_audit_summary/iu);
  assert.match(migration, /grant execute on function eb_security\.workshop_audit_summary/iu);
  assert.doesNotMatch(migration, /select\s+ae\.before_data|select\s+ae\.after_data/iu);
  assert.match(runner, /028_safe_audit_projections\.sql/u);
  assert.match(productionVerifier, /028_safe_audit_projections\.sql/u);

  // Eser ve atölye ayrıntısından audit projeksiyonuna ulaşmak yeni panelde de korunmalı.
  assert.match(worksScreen, /\/api\/(?:library-works|works)\/\$\{[^}]+\}\/audit/u);
  assert.match(workshopsScreen, /\/api\/workshops\/\$\{[^}]+\}\/audit/u);
});
