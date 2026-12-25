import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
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
  '046_collaboration_thread_rls_fix.sql',
  '047_role_lock.sql',
  '048_expertise.sql',
  '049_board.sql',
  '050_finance.sql',
  '051_workshop_readers.sql',
  '052_audit_readers.sql',
  '053_homework_submission_read.sql',
  '054_member_directory.sql',
  '055_record_trash.sql',
];
const securityTables = [
  'workspace_membership',
  'work',
  'project',
  'project_service',
  'file_version',
  'project_operation',
  'editor_task',
  'review',
  'quality_check',
  'operation_dependency',
  'revision_round',
  'deliverable_definition',
  'delivery_event',
  'calendar_entry',
  'notification',
  'access_grant',
  'program_template',
  'cohort',
  'cohort_service',
  'student_record',
  'workshop_session',
  'weekly_plan',
  'homework_assignment',
  'homework_submission',
  'feedback_entry',
  'attendance',
  'consent_record',
  'retention_record',
  'auth_session',
  'editor_profile',
  'editor_availability',
  'workspace_invitation',
  'audit_event',
  'incident',
  'incident_resource_link',
  'incident_timeline',
  'incident_evidence',
  'security_rate_limit_bucket',
];

async function migrationChecksums() {
  return Promise.all(migrationFiles.map(async (filename) => {
    const source = await readFile(join(backendDirectory, filename), 'utf8');
    return { filename, checksum: createHash('sha256').update(source).digest('hex') };
  }));
}

test('migration runner fails closed on unknown, reordered, or changed migrations', async () => {
  const source = await readFile(join(backendDirectory, 'scripts', 'migrate.mjs'), 'utf8');
  assert.match(source, /pg_advisory_lock\(1986325075, 1\)/);
  assert.match(source, /pg_advisory_unlock\(1986325075, 1\)/);
  assert.match(source, /MIGRATION_UNKNOWN_FILENAME/);
  assert.match(source, /MIGRATION_ORDER_GAP/);
  assert.match(source, /MIGRATION_CHECKSUM_MISMATCH/);
  assert.match(source, /create extension if not exists pgcrypto/);
  assert.match(source, /bootstrapMigrations/);
  assert.match(source, /set role \"eb_owner\"/);
  assert.match(source, /set role \"eb_migrator\"/);
  const normalizedSource = source.replaceAll('\\', '');
  assert.match(normalizedSource, /set_config\('lock_timeout'/);
});

test('registered migrations leave the transaction boundary to the migration runner', async () => {
  const runner = await readFile(join(backendDirectory, 'scripts', 'migrate.mjs'), 'utf8');
  assert.match(runner, /await client\.query\('begin'\)/u);
  assert.match(runner, /await client\.query\(source\)/u);
  assert.match(runner, /await client\.query\('commit'\)/u);
  assert.match(runner, /await client\.query\('rollback'\)/u);

  for (const filename of migrationFiles) {
    const source = await readFile(join(backendDirectory, filename), 'utf8');
    assert.doesNotMatch(
      source,
      /^\s*(?:begin|commit|rollback)\s*;\s*$/imu,
      `${filename} migration runner'ın transaction wrapper'ını tekrarlamamalı`,
    );
  }
});

const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; gerçek PostgreSQL kanıtı üretilemedi' };

test('PostgreSQL release gate proves RLS, trusted audit boundary, ownership, and migration integrity', integrationOptions, async () => {
  assert.ok(databaseUrl, 'EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 iken EDITORBAKIS_DATABASE_URL zorunludur');

  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const expectedMigrations = await migrationChecksums();
    const migration = await pool.query(
      `select filename, checksum
       from schema_migration
       order by applied_at asc, filename asc`,
    );
    assert.deepEqual(migration.rows, expectedMigrations);

    const invitationDeliveryColumns = await pool.query(
      `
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
      `,
    );
    assert.deepEqual(invitationDeliveryColumns.rows.map((row) => row.column_name), [
      'delivered_at',
      'delivery_attempts',
      'delivery_status',
      'last_delivery_attempt_at',
      'last_delivery_error',
      'provider_message_id',
      'sent_at',
      'updated_at',
    ], '005 davet teslimatı kolonları production şemasında eksik veya yarım');

    const incidentFunction = await pool.query(
      `select to_regprocedure('eb_security.incident_resource_context_valid(uuid,text,uuid)') is not null as present`,
    );
    assert.equal(incidentFunction.rows[0]?.present, true, '007 incident kaynak bağlamı doğrulama fonksiyonu eksik');

    const avatarColumns = await pool.query(
      `
        select table_name, column_name, data_type
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'editor_profile'
          and column_name in ('avatar_data', 'avatar_content_type', 'avatar_bytes', 'avatar_sha256', 'avatar_updated_at')
        order by table_name, column_name
      `,
    );
    assert.deepEqual(avatarColumns.rows.map((row) => [row.table_name, row.column_name, row.data_type]), [
      ['editor_profile', 'avatar_bytes', 'integer'],
      ['editor_profile', 'avatar_content_type', 'text'],
      ['editor_profile', 'avatar_data', 'bytea'],
      ['editor_profile', 'avatar_sha256', 'text'],
      ['editor_profile', 'avatar_updated_at', 'timestamp with time zone'],
    ], '008 profil avatar kolonları production şemasında eksik veya yanlış tipte');

    const avatarConstraint = await pool.query(
      `
        select 1
        from information_schema.table_constraints
        where table_schema = 'public'
          and table_name = 'editor_profile'
          and constraint_name = 'editor_profile_avatar_metadata_check'
          and constraint_type = 'CHECK'
      `,
    );
    assert.equal(avatarConstraint.rowCount, 1, '008 profil avatar metadata check constraint eksik');

    const guardianPrivilege = await pool.query(
      `select has_column_privilege('eb_app', 'public.student_record', 'guardian_ref', 'SELECT') as guardian_select`,
    );
    assert.equal(guardianPrivilege.rows[0]?.guardian_select, false, 'guardian_ref eb_app için doğrudan okunabilir olmamalı');

    const unsafeRoleMembership = await pool.query(
      `select 1
         from pg_auth_members m
         join pg_roles member_role on member_role.oid = m.member
         join pg_roles granted_role on granted_role.oid = m.roleid
        where member_role.rolname = 'eb_app'
          and granted_role.rolname in ('eb_owner', 'eb_migrator')`,
    );
    assert.equal(unsafeRoleMembership.rowCount, 0, 'eb_app trusted/migrator role üyesi olamaz');

    const columns = await pool.query(
      `
        select column_name
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'audit_event'
          and column_name in ('changed_fields', 'correlation_id', 'expected_version', 'current_version')
        order by column_name
      `,
    );
    assert.deepEqual(columns.rows.map((row) => row.column_name), [
      'changed_fields',
      'correlation_id',
      'current_version',
      'expected_version',
    ]);

    const roles = await pool.query(
      `
        select
          rolname,
          rolsuper,
          rolcreaterole,
          rolcreatedb,
          rolcanlogin,
          rolinherit,
          rolbypassrls
        from pg_roles
        where rolname = any($1::text[])
        order by rolname
      `,
      [['eb_app', 'eb_audit_writer', 'eb_migrator', 'eb_owner', 'eb_retention']],
    );
    assert.deepEqual(roles.rows, [
      { rolname: 'eb_app', rolsuper: false, rolcreaterole: false, rolcreatedb: false, rolcanlogin: false, rolinherit: false, rolbypassrls: false },
      { rolname: 'eb_audit_writer', rolsuper: false, rolcreaterole: false, rolcreatedb: false, rolcanlogin: false, rolinherit: false, rolbypassrls: false },
      { rolname: 'eb_migrator', rolsuper: false, rolcreaterole: false, rolcreatedb: false, rolcanlogin: false, rolinherit: false, rolbypassrls: false },
      { rolname: 'eb_owner', rolsuper: false, rolcreaterole: false, rolcreatedb: false, rolcanlogin: false, rolinherit: false, rolbypassrls: false },
      { rolname: 'eb_retention', rolsuper: false, rolcreaterole: false, rolcreatedb: false, rolcanlogin: false, rolinherit: false, rolbypassrls: false },
    ]);

    const runtimeRoleMemberships = await pool.query(
      `select granted_role.rolname as role_name
         from pg_auth_members m
         join pg_roles member_role on member_role.oid = m.member
         join pg_roles granted_role on granted_role.oid = m.roleid
        where member_role.rolname = current_user
          and granted_role.rolname = any($1::text[])
        order by granted_role.rolname`,
      [['eb_app', 'eb_owner']],
    );
    assert.deepEqual(runtimeRoleMemberships.rows.map((row) => row.role_name), ['eb_app', 'eb_owner']);

    const schemaPrivileges = await pool.query(
      `
        select exists (
          select 1
          from aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) acl
          where acl.grantee = 0
            and acl.privilege_type = 'CREATE'
        ) as public_create
        from pg_namespace n
        where n.nspname = 'public'
      `,
    );
    assert.equal(schemaPrivileges.rows[0].public_create, false);

    const rls = await pool.query(
      `
        select c.relname, c.relrowsecurity, c.relforcerowsecurity, count(p.policyname)::int as policy_count
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        left join pg_policies p on p.schemaname = n.nspname and p.tablename = c.relname
        where n.nspname = 'public'
          and c.relkind = 'r'
          and c.relname = any($1::text[])
        group by c.relname, c.relrowsecurity, c.relforcerowsecurity
        order by c.relname
      `,
      [securityTables],
    );
    assert.equal(rls.rows.length, securityTables.length);
    for (const row of rls.rows) {
      assert.equal(row.relrowsecurity, true, `RLS eksik: ${row.relname}`);
      assert.equal(row.relforcerowsecurity, true, `FORCE RLS eksik: ${row.relname}`);
      assert.ok(row.policy_count > 0, `RLS policy eksik: ${row.relname}`);
    }

    const triggers = await pool.query(
      `
        select tgname
        from pg_trigger
        where tgrelid = 'public.audit_event'::regclass
          and not tgisinternal
        order by tgname
      `,
    );
    assert.deepEqual(triggers.rows.map((row) => row.tgname), [
      'audit_event_append_only',
      'audit_event_no_truncate',
    ]);

    const incidentTriggers = await pool.query(
      `select tgrelid::regclass::text as table_name, tgname
         from pg_trigger
        where tgrelid in ('public.incident_timeline'::regclass, 'public.incident_evidence'::regclass)
          and not tgisinternal
        order by table_name, tgname`,
    );
    assert.deepEqual(incidentTriggers.rows, [
      { table_name: 'incident_evidence', tgname: 'incident_evidence_append_only' },
      { table_name: 'incident_evidence', tgname: 'incident_evidence_no_truncate' },
      { table_name: 'incident_timeline', tgname: 'incident_timeline_append_only' },
      { table_name: 'incident_timeline', tgname: 'incident_timeline_no_truncate' },
    ]);

    const privileges = await pool.query(
      `
        select
          has_table_privilege('eb_app', 'public.audit_event', 'INSERT') as app_insert,
          has_table_privilege('eb_app', 'public.audit_event', 'SELECT') as app_select,
          has_table_privilege('eb_app', 'public.audit_event', 'UPDATE') as app_update,
          has_table_privilege('eb_app', 'public.audit_event', 'DELETE') as app_delete,
          has_table_privilege('eb_app', 'public.audit_event', 'TRUNCATE') as app_truncate,
          has_table_privilege('eb_audit_writer', 'public.audit_event', 'INSERT') as writer_insert,
          has_table_privilege('eb_audit_writer', 'public.audit_event', 'SELECT') as writer_select
      `,
    );
    assert.deepEqual(privileges.rows[0], {
      app_insert: false,
      app_select: false,
      app_update: false,
      app_delete: false,
      app_truncate: false,
      writer_insert: false,
      writer_select: false,
    });

    const functions = await pool.query(
      `
        select
          n.nspname as schema_name,
          p.proname,
          p.prosecdef,
          has_function_privilege('eb_app', p.oid, 'EXECUTE') as app_execute
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where (n.nspname, p.proname) in (('eb_security', 'set_request_context'), ('eb_audit', 'append_event'))
        order by n.nspname, p.proname
      `,
    );
    assert.deepEqual(functions.rows, [
      { schema_name: 'eb_audit', proname: 'append_event', prosecdef: true, app_execute: true },
      { schema_name: 'eb_security', proname: 'set_request_context', prosecdef: true, app_execute: true },
    ]);

    const appendSignature = await pool.query(
      `select to_regprocedure('eb_audit.append_event(uuid,uuid,text,text,uuid,boolean,text,text[],text,integer,integer,jsonb,jsonb)')::text as signature`,
    );
    assert.equal(
      appendSignature.rows[0]?.signature,
      'eb_audit.append_event(uuid,uuid,text,text,uuid,boolean,text,text[],text,integer,integer,jsonb,jsonb)',
      'append_event imzası mevcut route çağrılarıyla uyumlu kalmalı',
    );

    const auditFunctionSources = await pool.query(
      `select p.proname,
              position('select ae.*' in pg_get_functiondef(p.oid))::int as legacy_star,
              position('select ae.id' in pg_get_functiondef(p.oid))::int as explicit_columns,
              position('stored_before := null' in pg_get_functiondef(p.oid))::int as payload_redaction,
              position('wm.membership_status = ''active''' in pg_get_functiondef(p.oid))::int as active_membership_guard
         from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where (n.nspname, p.proname) in (
          ('eb_security', 'work_audit_summary'),
          ('eb_security', 'workshop_audit_summary'),
          ('eb_security', 'set_request_context'),
          ('eb_audit', 'append_event')
        )
        order by n.nspname, p.proname`,
    );
    const sourceByName = new Map(auditFunctionSources.rows.map((row) => [row.proname, row]));
    for (const name of ['work_audit_summary', 'workshop_audit_summary']) {
      assert.equal(sourceByName.get(name)?.legacy_star, 0, `${name} ae.* kullanmamalı`);
      assert.ok(sourceByName.get(name)?.explicit_columns > 0, `${name} explicit kolon projeksiyonu taşımıyor`);
    }
    assert.ok(sourceByName.get('append_event')?.payload_redaction > 0, 'append_event uygulama payload redaction sınırı eksik');
    assert.ok(sourceByName.get('set_request_context')?.active_membership_guard > 0, 'set_request_context aktif üyelik kontrolü eksik');

    const ownership = await pool.query(
      `
        select c.relname, r.rolname as owner
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        join pg_roles r on r.oid = c.relowner
        where n.nspname = 'public'
          and c.relkind = 'r'
          and c.relname = any($1::text[])
        order by c.relname
      `,
      [securityTables],
    );
    assert.equal(ownership.rows.length, securityTables.length);
    for (const row of ownership.rows) {
      assert.equal(row.owner, 'eb_owner', `güvenlik tablosu eb_owner dışında: ${row.relname}`);
    }
  } finally {
    await pool.end();
  }
});
