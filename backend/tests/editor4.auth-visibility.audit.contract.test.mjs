import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertInvitationRoleAllowed } from '../dist/app/api/team/invitations/route.js';
import { assertAllowedFields } from '../dist/app/api/workshops/_shared.js';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');

async function source(relativePath) {
  const text = await readFile(join(backendDirectory, relativePath), 'utf8');
  return text.replaceAll(/\r\n?/gu, '\n');
}

test('Editör 4 auth and visibility flow has owner and redacted-summary gates', async () => {
  const [auth, apiUtils, profile, workspace, team, sql, email] = await Promise.all([
    source('src/auth.ts'),
    source('src/api-utils.ts'),
    source('src/app/api/profile/route.ts'),
    source('src/app/api/workspace/route.ts'),
    source('src/app/api/team/route.ts'),
    source('004_identity_profiles.sql'),
    source('src/email.ts'),
  ]);

  assert.match(auth, /HttpOnly; SameSite=Lax/u);
  assert.match(auth, /cache-control', 'no-store'/u);
  assert.match(auth, /token_hash = \$1/u);
  assert.match(auth, /lower\(email\) = \$[12]/u);
  assert.match(apiUtils, /runWithRequestDbContext/u);
  assert.match(apiUtils, /WORKSPACE_SELECTION_REQUIRED/u);

  assert.match(profile, /withAuthenticatedRequest/u);
  assert.match(profile, /ep\.user_id = \$2::uuid/u);
  assert.match(profile, /PROFILE_FIELDS = new Set\(\['displayName', 'headline', 'bio', 'timezone', 'availability'\]\)/u);
  assert.match(profile, /VERSION_CONFLICT/u);

  assert.match(workspace, /from eb_security\.workspace_team_summary/u);
  assert.match(workspace, /from eb_security\.team_load_summary/u);
  assert.match(workspace, /description !== null && description !== undefined/u);
  assert.match(workspace, /projectWorkshop\(row, context\.userId\)/u);
  assert.match(team, /from eb_security\.workspace_team_summary/u);

  assert.match(sql, /create or replace view eb_security\.workspace_team_summary/u);
  assert.match(sql, /create or replace view eb_security\.workspace_calendar_summary/u);
  assert.match(sql, /create or replace view eb_security\.workspace_workshop_summary/u);
  assert.match(sql, /where ep\.workspace_id = eb_security\.current_workspace_id\(\)/u);
  assert.match(sql, /and ep\.status <> 'archived'/u);
  assert.match(email, /tls: \{ minVersion: 'TLSv1\.2', rejectUnauthorized: true \}/u);
  assert.match(email, /EMAIL_PROVIDER_NOT_CONFIGURED/u);

  // Shared team projections must not become a second private-profile API.
  const teamSummary = sql.slice(sql.indexOf('create or replace view eb_security.workspace_team_summary'));
  assert.doesNotMatch(teamSummary.slice(0, teamSummary.indexOf('create or replace view eb_security.workspace_work_summary')), /email|bio|headline|availability|student/iu);
});
test('Editör 4 invitation registration binds token to normalized invite email and is single-use', async () => {
  const auth = await source('src/auth.ts');
  const registerRoute = await source('src/app/api/auth/register/route.ts');
  const invitationRoute = await source('src/app/api/team/invitations/route.ts');

  assert.match(registerRoute, /registerWithInvitation\(/u);
  assert.match(auth, /token_hash = \$1[\s\S]*lower\(wi\.email\) = \$2/u);
  assert.match(auth, /accepted_at is null[\s\S]*expires_at > now\(\)/u);
  assert.match(auth, /set accepted_at = now\(\)/u);
  assert.match(invitationRoute, /assertAllowedFields\(body, \['email', 'role', 'customRoleId', 'customRoleCode'\]\)/u);
  assert.match(invitationRoute, /randomBytes\(32\)/u);
  assert.match(invitationRoute, /encode\(digest\(\$[56], 'sha256'\), 'hex'\)/u);
});

test('negative contract: only an administrator may start an editor invitation and legacy POST delegates to invitation flow', async () => {
  const invitationRoute = await source('src/app/api/team/invitations/route.ts');
  const legacyRoute = await source('src/app/api/team/route.ts');

  assert.doesNotMatch(invitationRoute, /role === 'admin'/u);
  assert.match(invitationRoute, /if \(!isInvitationRole\(body\.role\)/u);
  assert.doesNotMatch(legacyRoute, /hashPassword|insert into app_user|insert into workspace_membership|insert into editor_profile/iu);
  assert.match(legacyRoute, /POST as createInvitation.*invitations\/route\.js/u);
  assert.match(legacyRoute, /account fields must fail closed instead of being silently discarded/u);
  assert.match(legacyRoute, /assertAllowedFields\(body, \['email', 'role', 'customRoleId', 'customRoleCode'\]\)/u);
  assert.throws(
    () => assertAllowedFields({ email: 'editor@example.test', role: 'editor', customRoleId: null, customRoleCode: null, displayName: 'Legacy', password: 'secret' }, ['email', 'role', 'customRoleId', 'customRoleCode']),
    (error) => error?.message === 'UNKNOWN_FIELD'
      && error?.status === 400
      && error?.details?.fields?.includes('displayName')
      && error?.details?.fields?.includes('password'),
  );
});

test('negative runtime contract: baş editör cannot start an editor invitation', () => {
  const workspaceId = 'workspace-c9-auth-01';
  const leadEditor = { memberships: [{ workspaceId, role: 'lead_editor' }] };
  const admin = { memberships: [{ workspaceId, role: 'admin' }] };

  assert.throws(
    () => assertInvitationRoleAllowed(leadEditor, workspaceId, 'editor'),
    (error) => error?.message === 'INSUFFICIENT_ROLE',
  );
  assert.doesNotThrow(() => assertInvitationRoleAllowed(admin, workspaceId, 'editor'));
});

test('negative contract: raw invite URL is not returned, rendered, or copied by the UI', async () => {
  const invitationRoute = await source('src/app/api/team/invitations/route.ts');
  const frontend = await source('src/app/panel/screens/ekip.tsx');
  const responseLine = invitationRoute.split('\n').find((line) => line.includes('return Response.json')) ?? '';

  assert.doesNotMatch(responseLine, /inviteUrl|token/u);
  assert.doesNotMatch(frontend, /inviteUrl|clipboard|navigator\.clipboard/u);
  assert.match(frontend, /notify\(inviteRole === 'lead_editor' \? 'Baş editör daveti gönderildi\.' : 'Editör daveti gönderildi\.'\)/u);
  assert.match(frontend, /tek kullanımlık hesap açma bağlantısı gönderilir/u);
});

test('Calendar integrity: linked resources require owner, primary editor, assignee, or explicit active grant', async () => {
  const migration = await source('006_calendar_link_integrity.sql');
  const calendarRoute = await source('src/app/api/calendar/route.ts');
  const eventRoute = await source('src/app/api/calendar/[eventId]/route.ts');

  assert.match(migration, /p\.created_by/u);
  assert.match(migration, /p\.primary_editor_id/u);
  assert.match(migration, /po\.assignee_id/u);
  assert.match(migration, /'calendar_link'/u);
  assert.match(migration, /ag\.revoked_at is null/u);
  assert.match(migration, /ag\.expires_at > now\(\)/u);
  assert.match(migration, /ag\.data_class = p_data_class/u);
  assert.match(calendarRoute, /projectOperationId/u);
  assert.match(calendarRoute, /workshopSessionId/u);
  assert.match(calendarRoute, /eb_security\.calendar_context_valid/u);
  assert.match(eventRoute, /projectOperationId/u);
  assert.match(eventRoute, /workshopSessionId/u);
  assert.match(eventRoute, /eb_security\.calendar_context_valid/u);
});

