import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const appPath = join(backendDirectory, 'src', 'app', 'workspace-app.tsx');
const apiPath = (...parts) => join(backendDirectory, 'src', 'app', 'api', ...parts);

function section(source, start, end) {
  const startIndex = source.indexOf(start);
  assert.notEqual(startIndex, -1, `${start} bölümü bulunamadı`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(endIndex, -1, `${start} bölümü ${end} öncesinde kapanmıyor`);
  return source.slice(startIndex, endIndex);
}

function keysFromObjectText(text) {
  return [...text.matchAll(/(?:^|,)\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*(?=[:,]|$)/g)].map((match) => match[1]);
}

function payloadKeys(source, pattern) {
  const match = source.match(pattern);
  assert.ok(match, `payload bulunamadı: ${pattern}`);
  return keysFromObjectText(match[1]);
}

test('İşler, Ekip, Profilim ve Ayarlar frontend sözleşmeleri route sınırlarıyla uyumlu', async () => {
  const [frontend, worksRoute, teamRoute, memberRoute, invitationsRoute, profileRoute, authMeRoute, authLogoutRoute] = await Promise.all([
    readFile(appPath, 'utf8'),
    readFile(apiPath('works', 'route.ts'), 'utf8'),
    readFile(apiPath('team', 'route.ts'), 'utf8'),
    readFile(apiPath('team', 'members', '[memberId]', 'route.ts'), 'utf8'),
    readFile(apiPath('team', 'invitations', 'route.ts'), 'utf8'),
    readFile(apiPath('profile', 'route.ts'), 'utf8'),
    readFile(apiPath('auth', 'me', 'route.ts'), 'utf8'),
    readFile(apiPath('auth', 'logout', 'route.ts'), 'utf8'),
  ]);

  const works = section(frontend, 'function Works', 'function Calendar');
  const team = section(frontend, 'function Team', 'function Profile');
  const profile = section(frontend, 'function Profile', 'function Settings');
  const settings = section(frontend, 'function Settings', 'export default function WorkspaceApp');

  assert.deepEqual(
    payloadKeys(works, /JSON\.stringify\(\{([^}]*)\}\)/).sort(),
    ['authorDisplayName', 'serviceCodes', 'title'],
  );
  assert.match(worksRoute, /body\.title/);
  assert.match(worksRoute, /body\.authorDisplayName/);
  assert.match(worksRoute, /body\.serviceCodes/);
  assert.match(works, /await refresh\(\)/, 'iş oluşturma sonrası workspace state yenilenmiyor');

  assert.deepEqual(
    payloadKeys(team, /JSON\.stringify\(\{([^}]*)\}\)/).sort(),
    ['email', 'role'],
  );
  assert.match(invitationsRoute, /body\.email/);
  assert.match(invitationsRoute, /body\.role/);
  assert.match(invitationsRoute, /requireRole\(context, workspaceId, \['admin'\]\)/);
  assert.match(team, /Detaylar gizli/);
  assert.match(team, /ÜYELİK YÖNETİMİ/);
  assert.match(team, /updateMember/);
  assert.match(team, /removeMember/);
  assert.match(team, /member\.id !== data\.user\.id/);
  assert.match(memberRoute, /export async function PATCH/);
  assert.match(memberRoute, /export async function DELETE/);
  assert.match(memberRoute, /requireRole\(context, workspaceId, \['admin'\]\)/);
  assert.match(memberRoute, /SELF_MEMBER_CHANGE_NOT_ALLOWED/);
  assert.match(memberRoute, /SELF_MEMBER_REMOVE_NOT_ALLOWED/);
  assert.match(memberRoute, /LAST_ADMIN_REQUIRED/);
  assert.match(team, /await refresh\(\)/, 'davet sonrası ekip state yenilenmiyor');

  const profilePayload = payloadKeys(profile, /JSON\.stringify\(\{([^}]*)\}\)/).sort();
  assert.deepEqual(profilePayload, ['availability', 'bio', 'displayName', 'headline', 'timezone', 'version']);
  assert.match(profileRoute, /const PROFILE_FIELDS = new Set\(\['displayName', 'headline', 'bio', 'timezone', 'availability'\]\)/);
  assert.match(profileRoute, /const AVAILABILITY_FIELDS = new Set\(\['id', 'weekday', 'startsLocal', 'endsLocal', 'label', 'isActive'\]\)/);
  assert.match(profileRoute, /ep\.workspace_id = \$1::uuid and ep\.user_id = \$2::uuid/);
  assert.match(profile, /Yalnızca sen düzenleyebilirsin/);
  assert.match(profile, /await refresh\(\)/, 'profil kaydı sonrası workspace state yenilenmiyor');

  assert.match(frontend, /\/api\/auth\/logout/);
  assert.match(authMeRoute, /withAuthenticatedRequest|authenticateRequest/);
  assert.match(authLogoutRoute, /clearSessionCookie|auth_session/);
  assert.match(settings, /Güvenli çıkış/);
});

test('ortak admin görünümü özel iş/takvim/atölye ayrıntılarını projeksiyon seviyesinde sınırlar', async () => {
  const [frontend, workspaceRoute, sql, worksDetailRoute, calendarDetailRoute] = await Promise.all([
    readFile(appPath, 'utf8'),
    readFile(apiPath('workspace', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, '004_identity_profiles.sql'), 'utf8'),
    readFile(apiPath('works', '[workId]', 'route.ts'), 'utf8'),
    readFile(apiPath('calendar', '[eventId]', 'route.ts'), 'utf8'),
  ]);

  const calendar = section(frontend, 'function Calendar', 'function Workshops');
  const workshops = section(frontend, 'function Workshops', 'function Team');
  const team = section(frontend, 'function Team', 'function Profile');

  assert.match(workspaceRoute, /from eb_security\.workspace_work_summary/);
  assert.match(workspaceRoute, /from eb_security\.workspace_calendar_summary/);
  assert.match(workspaceRoute, /from eb_security\.workspace_workshop_summary/);
  assert.match(workspaceRoute, /row\.ownerId === context\.userId/);
  assert.match(workspaceRoute, /work\.canManage/);
  assert.match(worksDetailRoute, /if \(canManage\)/, 'iş operasyonları owner kontrolü olmadan dönüyor');
  assert.match(worksDetailRoute, /WORK_OWNER_REQUIRED/);
  assert.match(calendarDetailRoute, /CALENDAR_OWNER_REQUIRED/);
  assert.match(calendarDetailRoute, /workspace_calendar_projection/);

  assert.match(sql, /case when p\.primary_editor_id = eb_security\.request_user_id\(\) then w\.title else 'Çalışma' end as title/);
  assert.match(sql, /case when p\.primary_editor_id = eb_security\.request_user_id\(\) then w\.author_display_name else null end/);
  assert.match(sql, /case when p\.primary_editor_id = eb_security\.request_user_id\(\) then p\.primary_editor_id::text else null end/);
  assert.match(sql, /case when ce\.owner_id = eb_security\.request_user_id\(\) then ce\.description else null end as description/);
  assert.match(sql, /ce\.owner_id = eb_security\.request_user_id\(\) or ce\.visibility in \('team_summary', 'workspace'\)/);
  assert.match(sql, /case when c\.owner_id = eb_security\.request_user_id\(\) then c\.description else null end as description/);

  assert.match(calendar, /Salt okunur/);
  assert.match(calendar, /event\.description/);
  assert.match(workshops, /Öğrenci ayrıntıları gizlidir/);
  assert.match(workshops, /selected\.ownerId === data\.user\.id/);
  assert.doesNotMatch(team, /member\.email|inviteUrl|clipboard|navigator\.clipboard|password|token|guardianRef|opaqueRef/iu);
  assert.doesNotMatch(workshops, /guardianRef|opaqueRef/);
});

test('dört bölümde hata, boş durum ve refresh kancaları kaybolmaz', async () => {
  const frontend = await readFile(appPath, 'utf8');
  const works = section(frontend, 'function Works', 'function Calendar');
  const team = section(frontend, 'function Team', 'function Profile');
  const profile = section(frontend, 'function Profile', 'function Settings');
  const settings = section(frontend, 'function Settings', 'export default function WorkspaceApp');

  assert.match(works, /Henüz eser yok/);
  assert.match(works, /setError\(/);
  assert.match(team, /Ekip kapasitesi/);
  assert.match(team, /Detaylar gizli/);
  assert.match(profile, /Profil bulunamadı/);
  assert.match(profile, /Uygunluk tanımlanmadı/);
  assert.match(profile, /form-error/);
  assert.match(settings, /VERİ KORUMA/);
  assert.match(frontend, /global-error/);
  assert.match(frontend, /Yeniden dene/);
});
