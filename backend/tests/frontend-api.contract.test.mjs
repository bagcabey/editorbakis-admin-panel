import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const workspaceAppPath = join(backendDirectory, 'src', 'app', 'workspace-app.tsx');

function quotedFields(source, pattern) {
  const match = source.match(pattern);
  assert.ok(match, `alan sözleşmesi bulunamadı: ${pattern}`);
  return [...match[1].matchAll(/['"]([A-Za-z][A-Za-z0-9_]*)['"]/g)].map((item) => item[1]);
}

function objectKeys(source, pattern) {
  const match = source.match(pattern);
  assert.ok(match, `frontend payload bulunamadı: ${pattern}`);
  return keysFromObjectText(match[1]);
}

function keysFromObjectText(text) {
  return [...text.matchAll(/(?:^|,)\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*(?=[:,]|$)/g)].map((item) => item[1]);
}

function section(source, start, end) {
  const startIndex = source.indexOf(start);
  assert.notEqual(startIndex, -1, `${start} bölümü bulunamadı`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(endIndex, -1, `${start} bölümü ${end} öncesinde kapanmıyor`);
  return source.slice(startIndex, endIndex);
}

function assertSubset(actual, allowed, label) {
  const unknown = actual.filter((field) => !allowed.includes(field));
  assert.deepEqual(unknown, [], `${label} UNKNOWN_FIELD: ${unknown.join(', ')}`);
}

test('workspace form payloads stay inside their API field contracts', async () => {
  const [frontend, workshopsRoute, workshopStudentsRoute, workshopPlansRoute, calendarRoute, profileRoute, worksRoute, invitationsRoute] = await Promise.all([
    readFile(workspaceAppPath, 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'students', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'workshops', '[cohortId]', 'plans', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'calendar', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'profile', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'works', 'route.ts'), 'utf8'),
    readFile(join(backendDirectory, 'src', 'app', 'api', 'team', 'invitations', 'route.ts'), 'utf8'),
  ]);

  const workshops = section(frontend, 'function EnhancedWorkshops', 'export default function WorkspaceApp');
  const calendar = section(frontend, 'function EnhancedCalendar', 'function EnhancedWorkshops');
  const works = section(frontend, 'function EnhancedWorks', 'function EnhancedCalendar');
  const profile = section(frontend, 'function Profile', 'function Settings');
  const team = section(frontend, 'function TeamBase', 'function Profile');

  const workshopAllowed = quotedFields(workshopsRoute, /assertAllowedFields\(body, \[([^\]]+)\]\)/);
  const workshopPayload = objectKeys(workshops, /const payload: Record<string, unknown> = \{([^}]*)\}/);
  const workshopConditionalPayload = [...workshops.matchAll(/payload\.([A-Za-z][A-Za-z0-9_]*)\s*=/g)].map((match) => match[1]);
  assertSubset([...new Set([...workshopPayload, ...workshopConditionalPayload])], workshopAllowed, 'atölye oluşturma');
  assert.deepEqual(
    [...new Set([...workshopPayload, ...workshopConditionalPayload])].sort(),
    ['ageBand', 'capacity', 'description', 'firstSessionAt', 'kind', 'location', 'serviceCodes', 'startsOn', 'timezone', 'title', 'weeks'].sort(),
  );
  assert.match(workshops, /if \(first\) \{[\s\S]*payload\.weeks = Number\(weeks\)/);

  const studentAllowed = quotedFields(workshopStudentsRoute, /assertAllowedFields\(body, \[([^\]]+)\]\)/);
  const inlineWorkshopPayloads = [...workshops.matchAll(/JSON\.stringify\(\{([^}]*)\}\)/g)].map((match) => match[1]);
  const studentPayload = keysFromObjectText(inlineWorkshopPayloads.find((payload) => payload.includes('displayName')) ?? '');
  assertSubset(studentPayload, studentAllowed, 'öğrenci ekleme');

  const planAllowed = quotedFields(workshopPlansRoute, /assertAllowedFields\(body, \[([^\]]+)\]\)/);
  const planPayload = keysFromObjectText(inlineWorkshopPayloads.find((payload) => payload.includes('weekNumber')) ?? '');
  assertSubset(planPayload, planAllowed, 'haftalık plan');

  const calendarAllowed = quotedFields(calendarRoute, /allowedFields\(body, \[([^\]]+)\]\)/);
  const calendarPayload = objectKeys(calendar, /api\('\/api\/calendar',[\s\S]*?body: JSON\.stringify\(\{([^}]*)\}\)/);
  assertSubset(calendarPayload, calendarAllowed, 'takvim');
  assert.deepEqual(calendarPayload.sort(), [
    'description', 'endsAt', 'eventKind', 'startsAt', 'title', 'timezone', 'visibility',
  ].sort());

  const profileAllowed = quotedFields(profileRoute, /const PROFILE_FIELDS = new Set\(\[([^\]]+)\]\)/);
  const profilePayload = objectKeys(profile, /JSON\.stringify\(\{([^}]*)\}\)/);
  assertSubset(profilePayload.filter((field) => field !== 'version'), profileAllowed, 'profil');
  assert.deepEqual(profilePayload.sort(), ['availability', 'bio', 'displayName', 'headline', 'timezone', 'version']);

  const workPayload = objectKeys(works, /api\('\/api\/works',\s*\{[\s\S]*?body: JSON\.stringify\(\{([^}]*)\}\)/);
  const workAcceptedFields = ['title', 'authorDisplayName', 'serviceCodes', 'committedDue'];
  const workAllowed = quotedFields(worksRoute, /assertAllowedFields\(body, \[([^\]]+)\]\)/);
  assert.deepEqual(workAllowed.sort(), workAcceptedFields.sort());
  assertSubset(workPayload, workAcceptedFields, 'eser/iş');
  assert.deepEqual(workPayload.sort(), ['authorDisplayName', 'serviceCodes', 'title']);
  assert.match(worksRoute, /body\.title/);
  assert.match(worksRoute, /body\.authorDisplayName/);
  assert.match(worksRoute, /body\.serviceCodes/);

  const teamAllowed = quotedFields(invitationsRoute, /assertAllowedFields\(body, \[([^\]]+)\]\)/);
  assert.deepEqual(teamAllowed.sort(), ['customRoleCode', 'customRoleId', 'email', 'role']);
  assert.match(team, /JSON\.stringify\(\{ email, role, \.\.\.\(customRoleId/u);
  assert.match(team, /customRoleId/);
  assert.match(invitationsRoute, /body\.email/);
  assert.match(invitationsRoute, /body\.role/);
});
