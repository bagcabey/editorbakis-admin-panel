import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

if (process.env.VERCEL === '1' || process.env.VERCEL_ENV) {
  throw new Error('MIGRATION_FORBIDDEN_IN_VERCEL_BUILD');
}
if (process.env.EDITORBAKIS_MIGRATION_APPROVED !== '1') {
  throw new Error('MIGRATION_EXPLICIT_APPROVAL_REQUIRED');
}
if (process.env.EDITORBAKIS_MIGRATION_TARGET !== 'production') {
  throw new Error('MIGRATION_TARGET_MUST_BE_PRODUCTION');
}

const databaseUrl = process.env.EDITORBAKIS_MIGRATOR_DATABASE_URL;
if (!databaseUrl) {
  throw new Error('EDITORBAKIS_MIGRATOR_DATABASE_URL_REQUIRED');
}
const runtimeDatabaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
if (runtimeDatabaseUrl && databaseUrl.trim() === runtimeDatabaseUrl.trim()) {
  throw new Error('MIGRATOR_DATABASE_URL_MUST_DIFFER');
}
const expectedDatabaseHost = process.env.EDITORBAKIS_EXPECTED_DATABASE_HOST?.trim();
if (!expectedDatabaseHost) {
  throw new Error('EDITORBAKIS_EXPECTED_DATABASE_HOST_REQUIRED');
}
let databaseHost;
try {
  databaseHost = new URL(databaseUrl).hostname;
} catch {
  throw new Error('DATABASE_URL_INVALID');
}
if (databaseHost !== expectedDatabaseHost) {
  throw new Error('MIGRATION_DATABASE_HOST_MISMATCH');
}

const here = fileURLToPath(new URL('.', import.meta.url));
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
const bootstrapMigrations = new Set([
  '001_core.sql',
  '002_calendar_workshop_delivery.sql',
  '003_security_enforcement.sql',
]);
// PostgreSQL'in belgelenmiş iki-int advisory lock imzası; hash fonksiyonuna bağlı değildir.
const migrationLock = 'select pg_advisory_lock(1986325075, 1)';
const migrationUnlock = 'select pg_advisory_unlock(1986325075, 1)';
const lockTimeoutMs = Number.parseInt(process.env.EDITORBAKIS_MIGRATION_LOCK_TIMEOUT_MS ?? '30000', 10);
if (!Number.isInteger(lockTimeoutMs) || lockTimeoutMs < 1000 || lockTimeoutMs > 300000) {
  throw new Error('EDITORBAKIS_MIGRATION_LOCK_TIMEOUT_MS_INVALID');
}
const pool = new Pool({ connectionString: databaseUrl });

function checksum(source) {
  return createHash('sha256').update(source).digest('hex');
}

const migrationSources = new Map();
for (const filename of migrationFiles) {
  let source;
  try {
    source = await readFile(join(here, '..', filename), 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new Error(`MIGRATION_FILE_MISSING:${filename}`);
    }
    throw error;
  }
  migrationSources.set(filename, { source, digest: checksum(source) });
}

let client = null;
let migrationLockAcquired = false;
try {
  client = await pool.connect();
  await client.query('select set_config(\'lock_timeout\', $1, false)', [`${lockTimeoutMs}ms`]);
  await client.query(migrationLock);
  migrationLockAcquired = true;
  console.log('migration lock acquired');

  await client.query(`
    create table if not exists schema_migration (
      filename text primary key,
      checksum text not null,
      applied_at timestamptz not null default now()
    )
  `);
  // pgcrypto is required by 001_core.sql.  The migration transaction later
  // runs as eb_owner, which intentionally has no database-level CREATE
  // privilege.  Install the trusted extension before switching roles so a
  // clean production database does not fail on the first migration.
  await client.query('create extension if not exists pgcrypto');
  // 001–003 bootstrap the trusted roles themselves.  The migration table may
  // already be owned by eb_migrator on an existing installation, so use its
  // owner only for the initial manifest read; a brand-new database remains on
  // the trusted login role until 003 has created the role graph.
  const migrationOwner = await client.query(
    `select pg_get_userbyid(c.relowner) as owner
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'schema_migration'`,
  );
  const existingMigrationOwner = migrationOwner.rows[0]?.owner;
  if (existingMigrationOwner === 'eb_migrator' || existingMigrationOwner === 'eb_owner') {
    await client.query(`set role "${existingMigrationOwner}"`);
  } else {
    await client.query('set role none');
  }

  const appliedRows = await client.query(
    'select filename, checksum from schema_migration order by applied_at asc, filename asc',
  );
  const knownMigrations = new Set(migrationFiles);
  for (const row of appliedRows.rows) {
    if (!knownMigrations.has(row.filename)) {
      throw new Error(`MIGRATION_UNKNOWN_FILENAME:${row.filename}`);
    }
    const expected = migrationSources.get(row.filename).digest;
    if (row.checksum !== expected) {
      throw new Error(`MIGRATION_CHECKSUM_MISMATCH:${row.filename}`);
    }
  }

  const appliedNames = new Set(appliedRows.rows.map((row) => row.filename));
  for (let index = 0; index < migrationFiles.length; index += 1) {
    if (appliedNames.has(migrationFiles[index])) continue;
    const laterApplied = migrationFiles.slice(index + 1).find((filename) => appliedNames.has(filename));
    if (laterApplied) {
      throw new Error(`MIGRATION_ORDER_GAP:${migrationFiles[index]}:${laterApplied}`);
    }
  }

  for (const filename of migrationFiles) {
    const { source, digest } = migrationSources.get(filename);
    if (appliedNames.has(filename)) {
      console.log(`skip ${filename}`);
      continue;
    }

    const isBootstrap = bootstrapMigrations.has(filename);
    if (isBootstrap) await client.query('set role none');
    else await client.query('set role "eb_migrator"');
    const applied = await client.query(
      'select checksum from schema_migration where filename = $1',
      [filename],
    );
    const existing = applied.rows[0]?.checksum;
    if (existing) {
      if (existing !== digest) throw new Error(`MIGRATION_CHECKSUM_MISMATCH:${filename}`);
      console.log(`skip ${filename}`);
      continue;
    }

    let transactionStarted = false;
    try {
      if (!isBootstrap) await client.query('set role "eb_owner"');
      await client.query('begin');
      transactionStarted = true;
      await client.query(source);
      await client.query('commit');
      transactionStarted = false;
      // 003 transfers schema_migration to eb_migrator.  All later migration
      // records are therefore written by that role, while application DDL
      // itself runs as eb_owner.  001/002 must still record under the trusted
      // login because the role graph does not exist yet.
      if (filename === '003_security_enforcement.sql' || !isBootstrap) {
        await client.query('set role "eb_migrator"');
      }
      await client.query(
        'insert into schema_migration (filename, checksum) values ($1, $2)',
        [filename, digest],
      );
      console.log(`applied ${filename}`);
    } catch (error) {
      if (transactionStarted) {
        try {
          await client.query('rollback');
        } catch (rollbackError) {
          console.error('migration rollback failed', rollbackError);
        }
      }
      throw error;
    }
  }
} finally {
  if (migrationLockAcquired && client) {
    try {
      await client.query(migrationUnlock);
      console.log('migration lock released');
    } catch (unlockError) {
      console.error('migration lock release failed', unlockError);
    }
  }
  client?.release();
  await pool.end();
}
