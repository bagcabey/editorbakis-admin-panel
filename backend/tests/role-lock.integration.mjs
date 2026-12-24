import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const integrationOptions = databaseUrl
  ? {}
  : { skip: 'EDITORBAKIS_DATABASE_URL yok; rol kilidi PostgreSQL kanıtı üretilemedi' };

async function requestContext(client, userId, workspaceId) {
  await client.query('set local role eb_app');
  await client.query('select eb_security.set_request_context($1::uuid, $2::uuid)', [userId, workspaceId]);
}

test('üç rolün okuma/yazma matrisi lead editor için salt-okur, editor/admin için yazılabilir', integrationOptions, async () => {
  const pool = new Pool({ connectionString: databaseUrl });
  const ids = { workspace: randomUUID(), admin: randomUUID(), lead: randomUUID(), editor: randomUUID(), author: randomUUID() };
  try {
    await pool.query('begin');
    await pool.query('insert into workspace (id, name) values ($1::uuid, $2)', [ids.workspace, `role-matrix-${ids.workspace}`]);
    await pool.query(
      `insert into app_user (id, external_subject, display_name, email, status)
       values ($1::uuid, 'role-matrix-admin', 'Yönetici', 'role-matrix-admin@example.test', 'active'),
              ($2::uuid, 'role-matrix-lead', 'Baş editör', 'role-matrix-lead@example.test', 'active'),
              ($3::uuid, 'role-matrix-editor', 'Editör', 'role-matrix-editor@example.test', 'active')`,
      [ids.admin, ids.lead, ids.editor],
    );
    await pool.query(
      `insert into workspace_membership (workspace_id, user_id, role, membership_status)
       values ($1::uuid, $2::uuid, 'admin', 'active'),
              ($1::uuid, $3::uuid, 'lead_editor', 'active'),
              ($1::uuid, $4::uuid, 'editor', 'active')`,
      [ids.workspace, ids.admin, ids.lead, ids.editor],
    );
    await pool.query(
      `insert into author (id, workspace_id, display_name, email, phone, created_by)
       values ($1::uuid, $2::uuid, 'Ortak yazar', 'author@example.test', '+905551112233', $3::uuid)`,
      [ids.author, ids.workspace, ids.admin],
    );
    await pool.query('commit');

    for (const [role, userId, canWrite, seesContact] of [
      ['admin', ids.admin, true, true],
      ['lead_editor', ids.lead, false, true],
      ['editor', ids.editor, true, false],
    ]) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        await requestContext(client, userId, ids.workspace);
        const read = await client.query(
          `select display_name, email, phone
             from eb_security.workspace_author_summary
            where id = $1`,
          [ids.author],
        );
        assert.equal(read.rows.length, 1, `${role} ortak yazarı okuyabilmeli`);
        assert.equal(read.rows[0].email, seesContact ? 'author@example.test' : null, `${role} iletişim görünürlüğü`);
        const writeGate = await client.query('select eb_security.can_write_shared($1::uuid, $2::uuid) as allowed', [ids.workspace, userId]);
        assert.equal(writeGate.rows[0].allowed, canWrite, `${role} ortak yazma kapısı`);
        if (canWrite) {
          await client.query(
            `insert into work (workspace_id, title, author_display_name, created_by)
             values ($1::uuid, $2, 'Matriste yazar', $3::uuid)`,
            [ids.workspace, `${role} yazma testi`, userId],
          );
        } else {
          await assert.rejects(
            client.query(
              `insert into work (workspace_id, title, author_display_name, created_by)
               values ($1::uuid, $2, 'Lead yazamaz', $3::uuid)`,
              [ids.workspace, 'lead-editor-write-denied', userId],
            ),
            (error) => error?.code === '42501',
          );
        }
        await client.query('rollback');
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.query('begin').catch(() => undefined);
    await pool.query('delete from workspace_invitation where workspace_id = $1::uuid', [ids.workspace]).catch(() => undefined);
    await pool.query('delete from author where id = $1::uuid', [ids.author]).catch(() => undefined);
    await pool.query('delete from workspace_membership where workspace_id = $1::uuid', [ids.workspace]).catch(() => undefined);
    await pool.query('delete from app_user where id = any($1::uuid[])', [[ids.admin, ids.lead, ids.editor]]).catch(() => undefined);
    await pool.query('delete from workspace where id = $1::uuid', [ids.workspace]).catch(() => undefined);
    await pool.query('commit').catch(() => undefined);
    await pool.end();
  }
});

test('aktif ikinci admin/lead üyeliği ve eşzamanlı iki lead daveti veritabanında reddedilir', integrationOptions, async () => {
  const pool = new Pool({ connectionString: databaseUrl });
  const ids = { workspace: randomUUID(), admin: randomUUID(), lead: randomUUID(), other: randomUUID() };
  const clients = [];
  try {
    await pool.query('begin');
    await pool.query('insert into workspace (id, name) values ($1::uuid, $2)', [ids.workspace, `role-lock-${ids.workspace}`]);
    await pool.query(
      `insert into app_user (id, external_subject, display_name, email, status)
       values ($1::uuid, 'role-lock-admin', 'Yönetici', 'role-lock-admin@example.test', 'active'),
              ($2::uuid, 'role-lock-lead', 'Baş editör', 'role-lock-lead@example.test', 'active'),
              ($3::uuid, 'role-lock-other', 'İkinci', 'role-lock-other@example.test', 'active')`,
      [ids.admin, ids.lead, ids.other],
    );
    await pool.query(
      `insert into workspace_membership (workspace_id, user_id, role, membership_status)
       values ($1::uuid, $2::uuid, 'admin', 'active'), ($1::uuid, $3::uuid, 'lead_editor', 'active')`,
      [ids.workspace, ids.admin, ids.lead],
    );
    await pool.query('commit');

    const adminClient = await pool.connect();
    clients.push(adminClient);
    await adminClient.query('begin');
    await requestContext(adminClient, ids.admin, ids.workspace);
    await assert.rejects(
      adminClient.query('insert into workspace_membership (workspace_id, user_id, role, membership_status) values ($1::uuid, $2::uuid, \'admin\', \'active\')', [ids.workspace, ids.other]),
      (error) => ['23505', '42501'].includes(error?.code),
    );
    await adminClient.query('rollback');
    await adminClient.query('begin');
    await requestContext(adminClient, ids.admin, ids.workspace);
    await assert.rejects(
      adminClient.query('insert into workspace_membership (workspace_id, user_id, role, membership_status) values ($1::uuid, $2::uuid, \'lead_editor\', \'active\')', [ids.workspace, ids.other]),
      (error) => error?.code === '23505' && error?.constraint === 'workspace_membership_one_active_lead_editor',
    );
    await adminClient.query('rollback');
    adminClient.release();
    clients.pop();
    await pool.query('delete from workspace_membership where workspace_id = $1::uuid and user_id = $2::uuid', [ids.workspace, ids.lead]);

    const first = await pool.connect();
    const second = await pool.connect();
    clients.push(first, second);
    await first.query('begin');
    await second.query('begin');
    await requestContext(first, ids.admin, ids.workspace);
    await requestContext(second, ids.admin, ids.workspace);
    const invitationSql = `insert into workspace_invitation
      (workspace_id, email, role, token_hash, invited_by, expires_at)
      values ($1::uuid, $2, 'lead_editor', encode(digest($3, 'sha256'), 'hex'), $4::uuid, now() + interval '1 day')`;
    await first.query(invitationSql, [ids.workspace, 'lead-one@example.test', 'lead-one-token', ids.admin]);
    const secondInsert = second.query(invitationSql, [ids.workspace, 'lead-two@example.test', 'lead-two-token', ids.admin]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await first.query('commit');
    await assert.rejects(secondInsert, (error) => error?.code === '23505' && error?.constraint === 'workspace_invitation_one_pending_lead_editor');
    await second.query('rollback');
  } finally {
    for (const client of clients) {
      await client.query('rollback').catch(() => undefined);
      client.release();
    }
    await pool.query('begin').catch(() => undefined);
    await pool.query('delete from workspace_invitation where workspace_id = $1::uuid', [ids.workspace]).catch(() => undefined);
    await pool.query('delete from workspace_membership where workspace_id = $1::uuid', [ids.workspace]).catch(() => undefined);
    await pool.query('delete from app_user where id = any($1::uuid[])', [[ids.admin, ids.lead, ids.other]]).catch(() => undefined);
    await pool.query('delete from workspace where id = $1::uuid', [ids.workspace]).catch(() => undefined);
    await pool.query('commit').catch(() => undefined);
    await pool.end();
  }
});
