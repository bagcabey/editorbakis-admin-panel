import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const migrationFiles = [
  '001_core.sql',
  '002_calendar_workshop_delivery.sql',
  '003_security_enforcement.sql',
  '004_identity_profiles.sql',
  '005_invitation_delivery.sql',
  '006_calendar_link_integrity.sql',
  '007_incidents.sql',
  '008_profile_avatar.sql',
  '009_security_hardening.sql',
  '010_editorial_chain.sql',
  '011_workshop_lifecycle.sql',
  '012_admin_operations.sql',
  '013_security_followups.sql',
  '014_editorial_storage.sql',
  '015_workshop_followups.sql',
  '016_catalog_admin_operations.sql',
  '017_membership_privacy_hardening.sql',
  '018_editorial_access_hardening.sql',
  '019_student_owner_detail_version.sql',
  '020_student_workshop_safe.sql',
  '021_admin_security_rbac.sql',
  '022_authors_tasks.sql',
  '023_approvals_reports.sql',
  '024_self_service_finance_documents_leave.sql',
  '025_collaboration_notifications.sql',
  '026_announcement_reads.sql',
  '027_workshop_service_catalog.sql',
  '028_safe_audit_projections.sql',
  '029_audit_context_hardening.sql',
  '030_catalog_management.sql',
  '031_archive_recovery.sql',
  '032_role_authority_concurrency.sql',
  '033_team_member_detail_access.sql',
  '034_team_member_visibility.sql',
  '035_team_member_reactivation_visibility.sql',
  '036_custom_roles_permissions.sql',
  '037_calendar_series_updates.sql',
  '038_custom_role_assignments.sql',
  '039_calendar_series_projection.sql',
  '040_custom_role_team_projection.sql',
  '041_custom_role_assignment_policy.sql',
  '042_custom_role_permission_policies.sql',
  '043_custom_role_permission_rls_helper.sql',
  '044_custom_role_announcement_creator_read.sql',
  '045_membership_admin_read_policy.sql',
];

const here = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(here, '..');
const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const trustedDatabaseUrl = process.env.EDITORBAKIS_TRUSTED_DATABASE_URL
  ?? process.env.DATABASE_URL_UNPOOLED
  ?? process.env.POSTGRES_URL_NON_POOLING
  ?? process.env.POSTGRES_URL_UNPOOLED;
const requiredEnvironment = [
  ['DATABASE_URL', process.env.DATABASE_URL],
  ['EDITORBAKIS_DATABASE_URL', databaseUrl],
  ['EDITORBAKIS_OIDC_ISSUER', process.env.EDITORBAKIS_OIDC_ISSUER],
  ['EDITORBAKIS_OIDC_AUDIENCE', process.env.EDITORBAKIS_OIDC_AUDIENCE],
  ['EDITORBAKIS_OIDC_JWKS_URL', process.env.EDITORBAKIS_OIDC_JWKS_URL],
  ['EDITORBAKIS_DATA_ENCRYPTION_KEY', process.env.EDITORBAKIS_DATA_ENCRYPTION_KEY],
  ['trusted database URL (EDITORBAKIS_TRUSTED_DATABASE_URL or Neon unpooled URL)', trustedDatabaseUrl],
  ['EDITORBAKIS_MIGRATOR_DATABASE_URL', process.env.EDITORBAKIS_MIGRATOR_DATABASE_URL],
  ['EDITORBAKIS_APP_ORIGIN', process.env.EDITORBAKIS_APP_ORIGIN],
  ['EDITORBAKIS_SMOKE_URL', process.env.EDITORBAKIS_SMOKE_URL],
  ['EDITORBAKIS_SMOKE_TASK_ID', process.env.EDITORBAKIS_SMOKE_TASK_ID],
  ['EDITORBAKIS_SMTP_HOST', process.env.EDITORBAKIS_SMTP_HOST],
  ['EDITORBAKIS_SMTP_PORT', process.env.EDITORBAKIS_SMTP_PORT],
  ['EDITORBAKIS_SMTP_SECURE', process.env.EDITORBAKIS_SMTP_SECURE],
  ['EDITORBAKIS_SMTP_USER', process.env.EDITORBAKIS_SMTP_USER],
  ['EDITORBAKIS_SMTP_PASSWORD', process.env.EDITORBAKIS_SMTP_PASSWORD],
  ['EDITORBAKIS_EMAIL_FROM', process.env.EDITORBAKIS_EMAIL_FROM],
];

function fail(message) {
  throw new Error(message);
}

const sensitiveResponseKeys = [
  'workspaceId',
  'assigneeId',
  'finance',
  'private_note',
  'student_sensitive',
];

function assertSafeAuthenticatedBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !('data' in body)) {
    fail('AUTHENTICATED_SMOKE_RESPONSE_INVALID');
  }
  const data = body.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    fail('AUTHENTICATED_SMOKE_DATA_INVALID');
  }
  for (const key of sensitiveResponseKeys) {
    if (Object.hasOwn(body, key) || Object.hasOwn(data, key)) {
      fail(`AUTHENTICATED_SMOKE_SENSITIVE_FIELD_${key}`);
    }
  }
}

function checksum(source) {
  return createHash('sha256').update(source).digest('hex');
}

async function readMigrationSource(filename) {
  try {
    return await readFile(join(backendDirectory, filename), 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') fail(`MIGRATION_FILE_MISSING:${filename}`);
    throw error;
  }
}

function smokeUrl() {
  const value = process.env.EDITORBAKIS_SMOKE_URL?.trim();
  if (!value) fail('EDITORBAKIS_SMOKE_URL_REQUIRED');
  let url;
  try {
    url = new URL(value);
  } catch {
    fail('EDITORBAKIS_SMOKE_URL_INVALID');
  }
  if (url.protocol !== 'https:' && process.env.EDITORBAKIS_ALLOW_HTTP_SMOKE !== '1') {
    fail('EDITORBAKIS_SMOKE_URL_MUST_USE_HTTPS');
  }
  return url;
}

async function expectedMigrations() {
  return Promise.all(migrationFiles.map(async (filename) => {
    const source = await readMigrationSource(filename);
    return { filename, checksum: checksum(source) };
  }));
}

async function verifyMigrationSourceContracts() {
  const incident = (await readMigrationSource('007_incidents.sql')).replaceAll(/\s+/gu, ' ').toLowerCase();
  for (const marker of [
    'create table incident',
    'create table incident_resource_link',
    'create table incident_timeline',
    'create table incident_evidence',
    'enable row level security',
    'force row level security',
    'create policy',
    'incident_resource_context_valid',
  ]) {
    if (!incident.includes(marker)) fail(`INCIDENT_MIGRATION_CONTRACT_MISSING:${marker.replaceAll(' ', '_')}`);
  }

  const profileAvatar = (await readMigrationSource('008_profile_avatar.sql')).replaceAll(/\s+/gu, ' ').toLowerCase();
  for (const marker of [
    'alter table public.editor_profile',
    'add column if not exists avatar_data',
    'add column if not exists avatar_content_type',
    'add column if not exists avatar_bytes',
    'add column if not exists avatar_sha256',
    'add column if not exists avatar_updated_at',
    'editor_profile_avatar_metadata_check',
    'image/jpeg',
    'image/png',
    'image/webp',
    '2097152',
  ]) {
    if (!profileAvatar.includes(marker)) fail(`PROFILE_AVATAR_MIGRATION_CONTRACT_MISSING:${marker.replaceAll(' ', '_')}`);
  }
  if (profileAvatar.includes('image/svg')) fail('PROFILE_AVATAR_SVG_MUST_BE_REJECTED');

  const security = (await readMigrationSource('009_security_hardening.sql')).replaceAll(/\s+/gu, ' ').toLowerCase();
  for (const marker of [
    'create policy project_service_app_owner',
    'request_workspace_id()',
    'revoke select on public.student_record from eb_app',
    'student_owner_detail',
    'deny_incident_append_only',
    'incident_history_append_only',
    'break_glass_grant_valid',
    'consume_rate_limit',
  ]) {
    if (!security.includes(marker)) fail(`SECURITY_MIGRATION_CONTRACT_MISSING:${marker.replaceAll(' ', '_')}`);
  }

  const identityProfiles = (await readMigrationSource('004_identity_profiles.sql')).replaceAll(/\s+/gu, ' ').toLowerCase();
  for (const marker of ['editor_profile', 'enable row level security', 'force row level security', 'create policy editor_profile']) {
    if (!identityProfiles.includes(marker)) fail(`PROFILE_AVATAR_RLS_BASE_CONTRACT_MISSING:${marker.replaceAll(' ', '_')}`);
  }
}

async function verifyDeploymentContract() {
  const packageJson = JSON.parse(await readFile(join(backendDirectory, 'package.json'), 'utf8'));
  if (packageJson.scripts?.['vercel-build'] !== 'npm run next:build') {
    fail('VERCEL_BUILD_MUST_NOT_RUN_MIGRATIONS');
  }
  const migrationSource = await readFile(join(backendDirectory, 'scripts', 'migrate.mjs'), 'utf8');
  for (const guard of [
    'MIGRATION_FORBIDDEN_IN_VERCEL_BUILD',
    'MIGRATION_EXPLICIT_APPROVAL_REQUIRED',
    'MIGRATION_TARGET_MUST_BE_PRODUCTION',
    'MIGRATION_DATABASE_HOST_MISMATCH',
  ]) {
    if (!migrationSource.includes(guard)) fail(`MIGRATION_GUARD_MISSING:${guard}`);
  }
}

async function verifyDatabase() {
  const pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 10_000 });
  try {
    const result = await pool.query(
      'select filename, checksum from schema_migration order by applied_at asc, filename asc',
    );
    const expected = await expectedMigrations();
    if (JSON.stringify(result.rows) !== JSON.stringify(expected)) {
      fail('MIGRATION_CHECKSUM_OR_ORDER_MISMATCH');
    }

    // Production release gate: every application table must remain behind RLS
    // and owned by the trusted migration role. Checking only incident/profile
    // tables would allow a newly added sensitive table to bypass the gate.
    const applicationTables = await pool.query(`
      select c.relname,
             pg_get_userbyid(c.relowner) as owner_name,
             c.relrowsecurity,
             c.relforcerowsecurity,
             count(p.policyname)::int as policy_count
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        left join pg_policies p
          on p.schemaname = n.nspname
         and p.tablename = c.relname
       where n.nspname = 'public'
         and c.relkind = 'r'
         and c.relname <> 'schema_migration'
       group by c.relname, c.relowner, c.relrowsecurity, c.relforcerowsecurity
       order by c.relname
    `);
    if (!applicationTables.rows.length) fail('APPLICATION_TABLES_MISSING');
    const unsafeTable = applicationTables.rows.find((row) => row.owner_name !== 'eb_owner' || !row.relrowsecurity || !row.relforcerowsecurity || row.policy_count < 1);
    if (unsafeTable) fail(`APPLICATION_RLS_OR_OWNER_INVALID:${unsafeTable.relname}`);

    const invitationDeliveryColumns = await pool.query(`
      select column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'workspace_invitation'
        and column_name in (
          'delivery_status', 'delivery_attempts', 'last_delivery_attempt_at',
          'provider_message_id', 'last_delivery_error', 'sent_at',
          'delivered_at', 'updated_at'
        )
      order by column_name
    `);
    const expectedInvitationDeliveryColumns = [
      'delivered_at',
      'delivery_attempts',
      'delivery_status',
      'last_delivery_attempt_at',
      'last_delivery_error',
      'provider_message_id',
      'sent_at',
      'updated_at',
    ];
    if (JSON.stringify(invitationDeliveryColumns.rows.map((row) => row.column_name)) !== JSON.stringify(expectedInvitationDeliveryColumns)) {
      fail('INVITATION_DELIVERY_SCHEMA_MISSING');
    }

    const incidentTables = await pool.query(`
      select table_name
      from information_schema.tables
      where table_schema = 'public'
        and table_name in ('incident', 'incident_resource_link', 'incident_timeline', 'incident_evidence')
      order by table_name
    `);
    const expectedIncidentTables = ['incident', 'incident_evidence', 'incident_resource_link', 'incident_timeline'];
    if (JSON.stringify(incidentTables.rows.map((row) => row.table_name)) !== JSON.stringify(expectedIncidentTables)) {
      fail('INCIDENT_SCHEMA_MISSING');
    }

    const incidentRls = await pool.query(`
      select c.relname, c.relrowsecurity, c.relforcerowsecurity, count(p.policyname)::int as policy_count
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      left join pg_policies p on p.schemaname = n.nspname and p.tablename = c.relname
      where n.nspname = 'public'
        and c.relkind = 'r'
        and c.relname in ('incident', 'incident_resource_link', 'incident_timeline', 'incident_evidence')
      group by c.relname, c.relrowsecurity, c.relforcerowsecurity
      order by c.relname
    `);
    if (incidentRls.rows.length !== expectedIncidentTables.length || incidentRls.rows.some((row) => !row.relrowsecurity || !row.relforcerowsecurity || row.policy_count < 1)) {
      fail('INCIDENT_RLS_SCHEMA_MISSING');
    }

    const incidentFunction = await pool.query(`
      select to_regprocedure('eb_security.incident_resource_context_valid(uuid,text,uuid)') is not null as present
    `);
    if (incidentFunction.rows[0]?.present !== true) fail('INCIDENT_CONTEXT_FUNCTION_MISSING');

    const avatarColumns = await pool.query(`
      select table_name, column_name, data_type
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'editor_profile'
        and column_name in ('avatar_data', 'avatar_content_type', 'avatar_bytes', 'avatar_sha256', 'avatar_updated_at')
      order by table_name, column_name
    `);
    const expectedAvatarColumns = [
      ['editor_profile', 'avatar_bytes', 'integer'],
      ['editor_profile', 'avatar_content_type', 'text'],
      ['editor_profile', 'avatar_data', 'bytea'],
      ['editor_profile', 'avatar_sha256', 'text'],
      ['editor_profile', 'avatar_updated_at', 'timestamp with time zone'],
    ];
    if (JSON.stringify(avatarColumns.rows.map((row) => [row.table_name, row.column_name, row.data_type])) !== JSON.stringify(expectedAvatarColumns)) {
      fail('PROFILE_AVATAR_SCHEMA_MISSING');
    }

    const avatarConstraint = await pool.query(`
      select 1
      from information_schema.table_constraints
      where table_schema = 'public'
        and table_name = 'editor_profile'
        and constraint_name = 'editor_profile_avatar_metadata_check'
        and constraint_type = 'CHECK'
    `);
    if (avatarConstraint.rowCount !== 1) fail('PROFILE_AVATAR_METADATA_CONSTRAINT_MISSING');

    const profileRls = await pool.query(`
      select c.relrowsecurity, c.relforcerowsecurity, count(p.policyname)::int as policy_count
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      left join pg_policies p on p.schemaname = n.nspname and p.tablename = c.relname
      where n.nspname = 'public' and c.relname = 'editor_profile'
      group by c.relrowsecurity, c.relforcerowsecurity
    `);
    if (profileRls.rows.length !== 1 || !profileRls.rows[0].relrowsecurity || !profileRls.rows[0].relforcerowsecurity || profileRls.rows[0].policy_count < 1) {
      fail('PROFILE_AVATAR_RLS_MISSING');
    }
  } finally {
    await pool.end();
  }
}

async function requestSmoke(url, headers = {}) {
  const endpoint = new URL(`/api/editor-tasks/${encodeURIComponent(process.env.EDITORBAKIS_SMOKE_TASK_ID)}`, url);
  return fetch(endpoint, {
    headers: { accept: 'application/json', 'x-request-id': `release-smoke-${Date.now()}`, ...headers },
    signal: AbortSignal.timeout(10_000),
  });
}

async function verifyHttp() {
  const url = smokeUrl();
  const unauthenticated = await requestSmoke(url);
  if (unauthenticated.status !== 401) fail(`UNAUTHENTICATED_SMOKE_STATUS_${unauthenticated.status}`);

  if (process.env.EDITORBAKIS_REQUIRE_AUTH_SMOKE === '1') {
    const token = process.env.EDITORBAKIS_SMOKE_BEARER_TOKEN;
    if (!token) fail('EDITORBAKIS_SMOKE_BEARER_TOKEN_REQUIRED');
    const authenticated = await requestSmoke(url, { authorization: `Bearer ${token}` });
    if (authenticated.status !== 200) fail(`AUTHENTICATED_SMOKE_STATUS_${authenticated.status}`);
    const body = await authenticated.json();
    assertSafeAuthenticatedBody(body);
  }
}

for (const [name, value] of requiredEnvironment) {
  if (!value?.trim()) fail(`${name}_REQUIRED`);
}

try {
  await verifyDeploymentContract();
  await verifyMigrationSourceContracts();
  await verifyDatabase();
  await verifyHttp();
  console.log('production verification passed: migration checksums and HTTP auth boundary are healthy');
} catch (error) {
  // Do not print database URLs, bearer tokens, provider metadata, or raw client errors.
  const message = error instanceof Error ? error.message : 'UNKNOWN_PRODUCTION_VERIFICATION_ERROR';
  console.error(`production verification failed: ${message.replace(/[^A-Z0-9_:-]/gi, '_')}`);
  process.exitCode = 1;
}
