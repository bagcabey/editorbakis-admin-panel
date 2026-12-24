import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');

function expectMatch(source, pattern, label) {
  assert.match(source, pattern, `EKSİK: ${label}`);
}

function allowedFields(source, pattern, label) {
  const match = source.match(pattern);
  assert.ok(match, `EKSİK: ${label} allow-listi`);
  return [...match[1].matchAll(/['"]([A-Za-z][A-Za-z0-9_]*)['"]/gu)].map((item) => item[1]);
}

function objectKeys(source, pattern, label) {
  const match = source.match(pattern);
  assert.ok(match, `EKSİK: ${label} payloadı`);
  return [...match[1].matchAll(/(?:^|,)\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*:/gu)].map((item) => item[1]);
}

function assertSubset(actual, allowed, label) {
  const unknown = actual.filter((field) => !allowed.includes(field));
  assert.deepEqual(unknown, [], `${label} UNKNOWN_FIELD: ${unknown.join(', ')}`);
}

test('yeni panel form payloadları kendi API alan sözleşmelerinin içinde kalır', async () => {
  const [workshops, calendar, profile, works, team, workshopsRoute, studentsRoute, plansRoute, calendarRoute, profileRoute, expertiseRoute, worksRoute, invitationsRoute] = await Promise.all([
    readFile(join(backendDirectory, 'src/app/panel/screens/atolyeler.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/panel/screens/takvim.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/panel/screens/profil.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/panel/screens/eserler.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/panel/screens/ekip.tsx'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/workshops/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/workshops/[cohortId]/students/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/workshops/[cohortId]/plans/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/calendar/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/profile/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/expertise/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/library-works/route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src/app/api/team/invitations/route.ts'), 'utf8'),
  ]);

  const workshopStart = workshops.indexOf("api('/api/workshops', 'POST', {");
  const workshopEnd = workshops.indexOf('serviceCodes });', workshopStart) + 'serviceCodes });'.length;
  const workshopCreate = workshops.slice(workshopStart, workshopEnd);
  const workshopAllowed = allowedFields(workshopsRoute, /assertAllowedFields\(body,\s*\[([^\]]+)\]\)/u, 'atölye');
  const workshopPayload = [
    'ageBand', 'capacity', 'description', 'durationMinutes', 'endsOn', 'firstSessionAt', 'kind', 'location',
    'serviceCodes', 'startsOn', 'title', 'timezone', 'weeks',
  ];
  for (const field of workshopPayload) expectMatch(workshopCreate, new RegExp(`\\b${field}\\b`, 'u'), `atölye payload alanı ${field}`);
  assertSubset(workshopPayload, workshopAllowed, 'atölye oluşturma');
  assert.deepEqual([...new Set(workshopPayload)].sort(), workshopPayload.slice().sort());

  const studentAllowed = allowedFields(studentsRoute, /assertAllowedFields\(body,\s*\[([^\]]+)\]\)/u, 'katılımcı');
  const studentPayload = objectKeys(workshops, /api\(\s*`\/api\/workshops\/\$\{encodeURIComponent\(workshopId\)\}\/students`\s*,\s*['"]POST['"]\s*,\s*\{([^}]*)\}\)/u, 'katılımcı ekleme');
  assertSubset(studentPayload, studentAllowed, 'katılımcı ekleme');
  assert.deepEqual(studentPayload.sort(), ['displayName', 'guardianRef']);

  const planAllowed = allowedFields(plansRoute, /assertAllowedFields\(body,\s*\[([^\]]+)\]\)/u, 'haftalık plan');
  const planPayload = objectKeys(workshops, /api\(\s*`\/api\/workshops\/\$\{encodeURIComponent\(workshopId\)\}\/plans`\s*,\s*['"]POST['"]\s*,\s*\{([^}]*)\}\)/u, 'haftalık plan ekleme');
  assertSubset(planPayload, planAllowed, 'haftalık plan ekleme');
  assert.deepEqual(planPayload.sort(), ['objective', 'version', 'weekNumber']);

  const calendarAllowed = allowedFields(calendarRoute, /allowedFields\(body,\s*\[([^\]]+)\]\)/u, 'takvim');
  const calendarPayload = objectKeys(calendar, /api\(\s*['"]\/api\/calendar['"]\s*,\s*['"]POST['"]\s*,\s*\{([^}]*)\}\)/u, 'takvim etkinliği');
  assertSubset(calendarPayload, calendarAllowed, 'takvim etkinliği');
  assert.deepEqual(calendarPayload.sort(), ['description', 'eventKind', 'endsAt', 'startsAt', 'timezone', 'title', 'visibility'].sort());

  const profilePatch = profile.slice(profile.indexOf('const patch: Record<string, unknown>'), profile.indexOf("const result = await api<ProfileResponse>('/api/profile'", profile.indexOf('const patch: Record<string, unknown>')));
  expectMatch(profilePatch, /\{\s*version:\s*profileVersion\s*\}/u, 'profil sürüm payloadı');
  expectMatch(profilePatch, /patch\.displayName\s*=/u, 'profil ad alanı');
  expectMatch(profilePatch, /patch\.headline\s*=/u, 'profil başlık alanı');
  const profileAllowed = allowedFields(profileRoute, /PROFILE_FIELDS\s*=\s*new Set\(\[([^\]]+)\]\)/u, 'profil');
  assertSubset(['displayName', 'headline'], profileAllowed, 'profil');

  const expertiseAllowed = allowedFields(expertiseRoute, /EXPERTISE_FIELDS\s*=\s*new Set\(\[([^\]]+)\]\)/u, 'uzmanlık');
  const expertisePayload = objectKeys(profile, /const expertiseInput:\s*ExpertiseInput\s*=\s*\{([\s\S]*?)\n\s*\};/u, 'uzmanlık');
  assertSubset(expertisePayload, expertiseAllowed, 'uzmanlık');
  assert.deepEqual(expertisePayload.sort(), ['acceptingWork', 'capacityNote', 'genres', 'intro', 'openTo', 'services', 'version', 'workingOn'].sort());

  const worksAllowed = allowedFields(worksRoute, /assertAllowedFields\(body,\s*\[([^\]]+)\]\)/u, 'eser');
  const workPayload = objectKeys(works, /const input:\s*WorkInput\s*=\s*\{([^}]*)\}/u, 'eser');
  assertSubset(workPayload, worksAllowed, 'eser');
  assert.deepEqual(workPayload.sort(), ['author', 'brief', 'fileUrl', 'genre', 'title', 'wordCount'].sort());
  expectMatch(works, /api<\{\s*work:\s*WorkRow\s*\}>\(\s*['"]\/api\/library-works['"]\s*,\s*['"]POST['"]/u, 'eser oluşturma yeni panel API rotası');

  const teamAllowed = allowedFields(invitationsRoute, /assertAllowedFields\(body,\s*\[([^\]]+)\]\)/u, 'ekip daveti');
  const invitationPayload = objectKeys(team, /api\(\s*['"]\/api\/team\/invitations['"]\s*,\s*['"]POST['"]\s*,\s*\{([^}]*)\}\)/u, 'ekip daveti');
  assertSubset(invitationPayload, teamAllowed, 'ekip daveti');
  assert.deepEqual(invitationPayload.sort(), ['email', 'role']);
  expectMatch(team, /me\.role\s*===\s*['"]admin['"][\s\S]*?Editör davet et/u, 'davet eylemi yalnız admin panelinde');
  expectMatch(invitationsRoute, /requireRole\([^\n]+\[['"]admin['"]\]\)/u, 'davet API admin yetkisi');
});
