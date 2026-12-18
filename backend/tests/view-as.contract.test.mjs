import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');

async function source(relativePath) {
  return readFile(join(backendDirectory, relativePath), 'utf8');
}

test('admin view-as güvenli, süreli, salt-okunur ve PII kapalıdır', async () => {
  const [shared, collection, detail] = await Promise.all([
    source('src/app/api/admin/view-as/_shared.ts'),
    source('src/app/api/admin/view-as/route.ts'),
    source('src/app/api/admin/view-as/[grantId]/route.ts'),
  ]);

  for (const route of [collection, detail]) {
    assert.match(route, /withAuthenticatedRequest/u);
    assert.match(route, /assertAdmin/u);
    assert.match(route, /cache-control['"]:\s*['"]no-store/u);
    assert.doesNotMatch(route, /set-cookie|setSessionCookie|clearSessionCookie|jwt|impersonat/iu);
  }
  assert.match(collection, /createViewAsGrant/u);
  assert.match(collection, /readSafeProjection/u);
  assert.match(detail, /readSafeProjection/u);
  assert.match(detail, /revokeViewAsGrant/u);
  assert.match(detail, /auditViewAsRead/u);

  assert.match(shared, /access_grant/u);
  assert.match(shared, /expires_at/u);
  assert.match(shared, /revoked_at/u);
  assert.match(shared, /'view_as'/u);
  assert.match(shared, /'admin\.view_as\.started'/u);
  assert.match(shared, /'admin\.view_as\.read'/u);
  assert.match(shared, /'admin\.view_as\.revoked'/u);
  assert.match(shared, /withTrustedTransaction/u);
  assert.match(shared, /query</u);
  assert.match(shared, /wm\.membership_status = 'active'/u);
  assert.match(shared, /au\.status = 'active'/u);
  assert.match(shared, /subjectMembershipStatus/u);
  assert.match(shared, /VIEW_AS_SUBJECT_INACTIVE/u);
  assert.match(shared, /VIEW_AS_SUBJECT_ROLE_CHANGED/u);
  assert.match(shared, /ag\.resource_id = ag\.subject_user_id/u);
  assert.match(shared, /ag\.data_class = 'internal'::data_class/u);
  assert.match(shared, /ag\.actions = array\[\$5::text\]::text\[\]/u);
  assert.match(shared, /readOnly:\s*true/u);
  assert.match(shared, /pii:\s*false/u);
  for (const privateField of ['email', 'privateBio', 'availabilityTimes', 'studentIdentity', 'guardianDetails', 'privateNotes']) {
    assert.match(shared, new RegExp(`['"]${privateField}['"]`, 'u'));
  }
  assert.doesNotMatch(shared, /student_record|guardian_ref|display_name_ciphertext|password_hash|author_display_name/iu);
  assert.match(shared, /team_calendar_summary/u);
  assert.match(shared, /team_workshop_summary/u);
  assert.match(shared, /editor_availability_team_summary/u);
});

test('view-as hedefi admin olamaz ve süre sınırı tanımlıdır', async () => {
  const shared = await source('src/app/api/admin/view-as/_shared.ts');
  assert.match(shared, /wm\.role <> 'admin'::workspace_role/u);
  assert.match(shared, /VIEW_AS_SELF_NOT_ALLOWED/u);
  assert.match(shared, /MIN_DURATION_SECONDS = 60/u);
  assert.match(shared, /MAX_DURATION_SECONDS = 900/u);
  assert.match(shared, /ag\.granted_by = \$3::uuid/u);
});
