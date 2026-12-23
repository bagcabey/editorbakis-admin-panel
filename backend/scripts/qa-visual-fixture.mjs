import { createHash, randomBytes, randomUUID, scrypt as nodeScrypt } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(nodeScrypt);

function randomCredential() {
  return `Qa-${randomBytes(18).toString('base64url')}!`;
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64, { N: 16_384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64url')}$${Buffer.from(derived).toString('base64url')}`;
}

function contentHash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function credentialEmail(role) {
  return `visual-${role}-${randomUUID()}@example.test`;
}

export async function seedVisualQaDatabase(pool) {
  const workspaceId = randomUUID();
  const roleDefinitions = [
    { role: 'admin', label: 'CEO', slug: 'ceo' },
    { role: 'lead_editor', label: 'Baş editör', slug: 'bas-editor' },
    { role: 'editor', label: 'Editör 1', slug: 'editor-1' },
    { role: 'editor', label: 'Editör 2', slug: 'editor-2' },
  ];
  const client = await pool.connect();
  const users = [];

  try {
    await client.query('begin');
    await client.query('set local role eb_owner');
    await client.query(
      'insert into workspace (id, name) values ($1::uuid, $2)',
      [workspaceId, 'Editör Bakış görsel QA çalışma alanı'],
    );

    const serviceResult = await client.query(
      `select id::text, code, canonical_name as name, domain, item_kind as kind
         from service_catalog_item
        where code in ('editorial.first_read', 'education.one_to_one')`,
    );
    const services = new Map(serviceResult.rows.map((row) => [row.code, row]));
    if (!services.has('editorial.first_read') || !services.has('education.one_to_one')) {
      throw new Error('VISUAL_QA_SERVICE_FIXTURE_MISSING');
    }

    for (let index = 0; index < roleDefinitions.length; index += 1) {
      const definition = roleDefinitions[index];
      const userId = randomUUID();
      const profileId = randomUUID();
      const authorId = randomUUID();
      const workId = randomUUID();
      const projectId = randomUUID();
      const projectServiceId = randomUUID();
      const operationId = randomUUID();
      const taskId = randomUUID();
      const calendarId = randomUUID();
      const templateId = randomUUID();
      const cohortId = randomUUID();
      const studentId = randomUUID();
      const sessionId = randomUUID();
      const workshopCalendarId = randomUUID();
      const documentId = randomUUID();
      const notificationId = randomUUID();
      const email = credentialEmail(definition.slug);
      const password = randomCredential();
      const displayName = `QA ${definition.label}`;
      const passwordHash = await hashPassword(password);
      const authorName = `QA ${definition.label} Yazarı`;
      const startsAt = new Date(Date.now() + (index + 1) * 86_400_000);
      const endsAt = new Date(startsAt.getTime() + 90 * 60_000);
      const workshopStartsAt = new Date(startsAt.getTime() + 3 * 60 * 60_000);
      const workshopEndsAt = new Date(workshopStartsAt.getTime() + 60 * 60_000);

      await client.query(
        `insert into app_user (id, external_subject, display_name, email, status, password_hash, password_updated_at)
         values ($1::uuid, $2, $3, $4, 'active', $5, now())`,
        [userId, `password:${email}`, displayName, email, passwordHash],
      );
      await client.query(
        `insert into workspace_membership (workspace_id, user_id, role, membership_status, version)
         values ($1::uuid, $2::uuid, $3::workspace_role, 'active', 1)`,
        [workspaceId, userId, definition.role],
      );
      await client.query(
        `insert into editor_profile (id, workspace_id, user_id, display_name, headline, bio, timezone)
         values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, 'Europe/Istanbul')`,
        [profileId, workspaceId, userId, displayName, `${definition.label} görsel QA profili`, 'Yerel tarayıcı doğrulaması için üretilen örnek profil.'],
      );
      await client.query(
        `insert into editor_availability (profile_id, weekday, starts_local, ends_local, label)
         values ($1::uuid, $2, '09:00', '17:00', 'QA çalışma saatleri')`,
        [profileId, (index % 5) + 1],
      );
      await client.query(
        `insert into user_setting (workspace_id, user_id, timezone, default_section, compact_mode)
         values ($1::uuid, $2::uuid, 'Europe/Istanbul', 'home', false)`,
        [workspaceId, userId],
      );
      await client.query(
        `insert into notification_preference (workspace_id, user_id)
         values ($1::uuid, $2::uuid)`,
        [workspaceId, userId],
      );

      await client.query(
        `insert into author (id, workspace_id, display_name, email, phone, private_notes, created_by)
         values ($1::uuid, $2::uuid, $3, $4, $5, $6, $7::uuid)`,
        [authorId, workspaceId, authorName, `author-${randomUUID()}@example.test`, '+90 555 000 0000', 'Görsel QA için örnek yazar kaydı.', userId],
      );
      await client.query(
        `insert into work (id, workspace_id, title, author_display_name, author_id, data_class, created_by)
         values ($1::uuid, $2::uuid, $3, $4, $5::uuid, 'manuscript', $6::uuid)`,
        [workId, workspaceId, `QA ${definition.label} · Editoryal çalışma`, authorName, authorId, userId],
      );
      await client.query(
        `insert into project (id, workspace_id, work_id, primary_editor_id, status, committed_due, created_by)
         values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'active', $5::timestamptz, $4::uuid)`,
        [projectId, workspaceId, workId, userId, startsAt],
      );
      await client.query(
        `insert into project_service (id, project_id, catalog_item_id, catalog_snapshot, owner_id, status)
         values ($1::uuid, $2::uuid, $3::uuid, $4::jsonb, $5::uuid, 'accepted')`,
        [projectServiceId, projectId, services.get('editorial.first_read').id, JSON.stringify({ code: 'editorial.first_read', name: services.get('editorial.first_read').name }), userId],
      );
      await client.query(
        `insert into project_operation (id, project_service_id, operation_code, status, assignee_id)
         values ($1::uuid, $2::uuid, 'first_read', 'in_progress', $3::uuid)`,
        [operationId, projectServiceId, userId],
      );
      await client.query(
        `insert into editor_task (id, project_operation_id, title, assignee_id, status, progress, progress_note)
         values ($1::uuid, $2::uuid, 'QA örnek görevi', $3::uuid, 'in_progress', 45, 'Gerçek tarayıcı doğrulaması için hazır.')`,
        [taskId, operationId, userId],
      );
      await client.query(
        `insert into calendar_entry
          (id, workspace_id, owner_id, project_id, project_operation_id, event_kind, visibility, title, starts_at, ends_at, timezone, status, description)
         values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'work', 'private', $6, $7::timestamptz, $8::timestamptz, 'Europe/Istanbul', 'confirmed', $9)`,
        [calendarId, workspaceId, userId, projectId, operationId, `QA çalışma zamanı · ${definition.label}`, startsAt, endsAt, 'Her rol için kişisel takvim örneği.'],
      );

      await client.query(
        `insert into program_template (id, workspace_id, title, kind, timezone)
         values ($1::uuid, $2::uuid, $3, 'adult', 'Europe/Istanbul')`,
        [templateId, workspaceId, `QA ${definition.label} yazarlık atölyesi`],
      );
      await client.query(
        `insert into cohort
          (id, workspace_id, program_template_id, owner_id, title, age_band, capacity, starts_on, ends_on, timezone, status, description, location)
         values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, '18+', 12, current_date, current_date + 28, 'Europe/Istanbul', 'active', $6, 'QA çevrim içi oda')`,
        [cohortId, workspaceId, templateId, userId, `QA ${definition.label} atölyesi`, 'Her rol için gerçek ekran örneği.'],
      );
      await client.query(
        `insert into cohort_service (cohort_id, catalog_item_id, catalog_snapshot)
         values ($1::uuid, $2::uuid, $3::jsonb)`,
        [cohortId, services.get('education.one_to_one').id, JSON.stringify({ code: 'education.one_to_one', name: services.get('education.one_to_one').name })],
      );
      await client.query(
        `insert into student_record (id, cohort_id, opaque_ref, display_name_ciphertext, guardian_ref)
         values ($1::uuid, $2::uuid, $3, $4, $5)`,
        [studentId, cohortId, `qa-student-${randomUUID()}`, Buffer.from(`QA öğrenci ${index + 1}`), `qa-guardian-${index + 1}`],
      );
      await client.query(
        `insert into workshop_session (id, cohort_id, week_number, starts_at, ends_at, timezone)
         values ($1::uuid, $2::uuid, 1, $3::timestamptz, $4::timestamptz, 'Europe/Istanbul')`,
        [sessionId, cohortId, workshopStartsAt, workshopEndsAt],
      );
      await client.query(
        `insert into calendar_entry
          (id, workspace_id, owner_id, workshop_session_id, event_kind, visibility, title, starts_at, ends_at, timezone, status, description)
         values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'workshop', 'team_summary', $5, $6::timestamptz, $7::timestamptz, 'Europe/Istanbul', 'planned', $8)`,
        [workshopCalendarId, workspaceId, userId, sessionId, `QA atölye oturumu · ${definition.label}`, workshopStartsAt, workshopEndsAt, 'Atölye takvim örneği.'],
      );
      await client.query(
        'update workshop_session set calendar_entry_id = $1::uuid where id = $2::uuid',
        [workshopCalendarId, sessionId],
      );

      await client.query(
        `insert into private_document
          (id, workspace_id, owner_id, document_kind, original_name, storage_key, upload_idempotency_key,
           declared_mime_type, byte_size, content_hash, scan_status, storage_state, storage_available, scan_reason)
         values ($1::uuid, $2::uuid, $3::uuid, 'personal', $4, $5, $6, 'application/pdf', 4, $7,
                 'pending', 'quarantined', false, 'AWAITING_TRUSTED_SCAN')`,
        [documentId, workspaceId, userId, `qa-belge-${definition.slug}.pdf`, `quarantine/${workspaceId}/${documentId}`, `visual-qa-document-${documentId}`, contentHash(documentId),],
      );
      await client.query(
        `insert into notification
          (id, workspace_id, recipient_id, kind, resource_type, resource_id, redacted_payload, status, idempotency_key)
         values ($1::uuid, $2::uuid, $3::uuid, 'qa.visual.fixture', 'work', $4::uuid, $5::jsonb, 'pending', $6)`,
        [notificationId, workspaceId, userId, workId, JSON.stringify({ title: `QA bildirimi · ${definition.label}`, summary: 'Yerel görsel QA örnek kaydı' }), `visual-qa-notification-${notificationId}`],
      );
      await client.query(
        `insert into earnings_record
          (workspace_id, owner_id, period_start, period_end, gross_amount, tax_amount, net_amount, status, note)
         values ($1::uuid, $2::uuid, current_date - 30, current_date, 1000, 200, 800, 'pending', 'Görsel QA örnek hak edişi')`,
        [workspaceId, userId],
      );
      await client.query(
        `insert into editor_leave_request (workspace_id, owner_id, starts_on, ends_on, reason)
         values ($1::uuid, $2::uuid, current_date + 35, current_date + 36, 'Görsel QA örnek izin kaydı')`,
        [workspaceId, userId],
      );
      await client.query(
        `insert into editor_report (workspace_id, editor_id, period_start, period_end, summary, metrics)
         values ($1::uuid, $2::uuid, current_date - 30, current_date, $3, $4::jsonb)`,
        [workspaceId, userId, `QA ${definition.label} dönem özeti`, JSON.stringify({ completed: 1, active: 1 })],
      );

      users.push({ role: definition.role, label: definition.label, email, password, userId });
    }

    const threadId = randomUUID();
    await client.query(
      `insert into collaboration_thread (id, workspace_id, kind, subject, created_by)
       values ($1::uuid, $2::uuid, 'group', 'Görsel QA çalışma akışı', $3::uuid)`,
      [threadId, workspaceId, users[0].userId],
    );
    for (const [index, user] of users.entries()) {
      await client.query(
        `insert into collaboration_thread_member (workspace_id, thread_id, user_id, member_role)
         values ($1::uuid, $2::uuid, $3::uuid, $4)`,
        [workspaceId, threadId, user.userId, index === 0 ? 'owner' : 'member'],
      );
    }
    await client.query(
      `insert into collaboration_message (workspace_id, thread_id, author_id, body)
       values ($1::uuid, $2::uuid, $3::uuid, $4)`,
      [workspaceId, threadId, users[0].userId, 'Görsel QA örnek mesajı.'],
    );
    const publishedAt = new Date();
    await client.query(
      `insert into help_article (workspace_id, category, title, body, status, created_by, published_by, published_at)
       values ($1::uuid, 'workflow', 'QA çalışma akışı', 'Bu içerik yalnızca yerel görsel QA koşusunda görünür.', 'published', $2::uuid, $2::uuid, $3::timestamptz)`,
      [workspaceId, users[0].userId, publishedAt],
    );
    await client.query(
      `insert into help_request (workspace_id, requester_id, category, title, body, assigned_to)
       values ($1::uuid, $2::uuid, 'general', 'QA örnek yardım talebi', 'Yerel görsel QA yardım talebi.', $3::uuid)`,
      [workspaceId, users[2].userId, users[0].userId],
    );
    await client.query(
      `insert into collaboration_announcement (workspace_id, title, body, status, created_by, published_at)
       values ($1::uuid, 'Görsel QA duyurusu', 'Yerel tarayıcı doğrulaması için örnek duyuru.', 'published', $2::uuid, $3::timestamptz)`,
      [workspaceId, users[0].userId, publishedAt],
    );
    await client.query(
      `insert into workspace_setting (workspace_id, updated_by)
       values ($1::uuid, $2::uuid)`,
      [workspaceId, users[0].userId],
    );
    await client.query('commit');
    return { workspaceId, users };
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
