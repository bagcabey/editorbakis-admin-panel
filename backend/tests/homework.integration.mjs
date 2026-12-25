import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const integrationOptions = databaseUrl
  ? {}
  : { skip: 'EDITORBAKIS_DATABASE_URL yok; ödev politikası PostgreSQL kanıtı üretilemedi' };

test('ödev teslimi: atölye sahibi okur ve yazar, izni olmayan editör göremez ve yazamaz', integrationOptions, async () => {
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  const ids = Object.fromEntries(
    ['workspace', 'admin', 'owner', 'other', 'template', 'cohort', 'plan', 'student', 'homework', 'submission'].map((key) => [key, randomUUID()]),
  );
  const as = async (userId, work) => {
    await client.query('savepoint kisi');
    try {
      await client.query('set local role eb_app');
      await client.query('select eb_security.set_request_context($1::uuid, $2::uuid)', [userId, ids.workspace]);
      return await work();
    } finally {
      await client.query('rollback to savepoint kisi');
    }
  };
  const insertSubmission = (id, attempt = 1) => client.query(
    'insert into homework_submission (id, homework_assignment_id, text_ciphertext, attempt_number) values ($1::uuid, $2::uuid, $3, $4)',
    [id, ids.homework, Buffer.from('x'), attempt],
  );
  try {
    await client.query('begin');
    await client.query('insert into workspace (id, name) values ($1::uuid, $2)', [ids.workspace, `homework-${ids.workspace}`]);
    for (const [id, role] of [[ids.admin, 'admin'], [ids.owner, 'editor'], [ids.other, 'editor']]) {
      await client.query(
        `insert into app_user (id, external_subject, display_name, email, status) values ($1::uuid, $2, 'Örnek kişi', $3, 'active')`,
        [id, `homework-${id}`, `${id}@example.test`],
      );
      await client.query(
        `insert into workspace_membership (workspace_id, user_id, role, membership_status) values ($1::uuid, $2::uuid, $3, 'active')`,
        [ids.workspace, id, role],
      );
    }
    await client.query(
      `insert into program_template (id, workspace_id, title, kind, timezone) values ($1::uuid, $2::uuid, 'Örnek program', 'adult', 'Europe/Istanbul')`,
      [ids.template, ids.workspace],
    );
    await client.query(
      `insert into cohort (id, workspace_id, program_template_id, owner_id, title, capacity, starts_on, timezone)
       values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'Örnek atölye', 5, '2030-01-07', 'Europe/Istanbul')`,
      [ids.cohort, ids.workspace, ids.template, ids.owner],
    );
    await client.query(`insert into weekly_plan (id, cohort_id, week_number, objective) values ($1::uuid, $2::uuid, 1, 'Giriş')`, [ids.plan, ids.cohort]);
    await client.query(
      `insert into student_record (id, cohort_id, opaque_ref, display_name_ciphertext) values ($1::uuid, $2::uuid, $3, $4)`,
      [ids.student, ids.cohort, `ogrenci-${ids.student}`, Buffer.from('x')],
    );
    await client.query(
      `insert into homework_assignment (id, weekly_plan_id, student_id, title, created_by) values ($1::uuid, $2::uuid, $3::uuid, 'İlk ödev', $4::uuid)`,
      [ids.homework, ids.plan, ids.student, ids.owner],
    );
    await insertSubmission(ids.submission);

    const read = () => client.query('select id::text from homework_submission where id = $1::uuid', [ids.submission]);
    assert.equal((await as(ids.owner, read)).rows.length, 1, 'sahip teslimi okur');
    assert.equal((await as(ids.other, read)).rows.length, 0, 'izinsiz editör teslimi görmez');

    assert.equal((await as(ids.owner, () => insertSubmission(randomUUID(), 2))).rowCount, 1, 'sahip teslim ekler');
    await assert.rejects(as(ids.other, () => insertSubmission(randomUUID(), 3)), (error) => error?.code === '42501');
  } finally {
    await client.query('rollback').catch(() => undefined);
    client.release();
    await pool.end();
  }
});
