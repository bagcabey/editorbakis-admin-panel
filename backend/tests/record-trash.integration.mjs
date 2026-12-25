import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { GET as previewRecord, DELETE as deleteRecord } from '../dist/app/api/admin/records/[kind]/[recordId]/route.js';
import { GET as listTrash } from '../dist/app/api/admin/trash/route.js';
import { GET as listCatalog } from '../dist/app/api/admin/catalog/route.js';
import { GET as listTeam } from '../dist/app/api/team/route.js';
import { POST as restoreTrash, DELETE as purgeTrash } from '../dist/app/api/admin/trash/[trashId]/route.js';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
const options = databaseUrl || process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1'
  ? {} : { skip: 'EDITORBAKIS_DATABASE_URL yok; silme ve geri alma gerçek PostgreSQL ile denenemedi' };
const hash = (token) => createHash('sha256').update(token).digest('hex');

test('yönetici her kayıt türünü siler, geri alır, kalıcı siler', options, async (t) => {
  const pool = new Pool({ connectionString: databaseUrl });
  const db = await pool.connect();
  const ids = {};
  const ws = randomUUID();
  const otherWs = randomUUID();
  const people = { admin: randomUUID(), lead: randomUUID(), editor: randomUUID(), outsider: randomUUID() };
  const tokens = Object.fromEntries(Object.keys(people).map((k) => [k, `trash-${k}-${randomUUID()}`]));
  const add = async (name, table, row) => {
    const id = randomUUID();
    const keys = ['id', ...Object.keys(row)];
    await db.query(`insert into public.${table} (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, [id, ...Object.values(row)]);
    ids[name] = id;
    return id;
  };
  const call = async (handler, who, params, method = 'GET') => {
    const response = await handler(new Request('http://local/api/admin/x', {
      method, headers: { ...sameOriginHeaders(), cookie: `eb_session=${tokens[who]}` },
    }), { params: Promise.resolve(params) });
    return { status: response.status, body: await response.json() };
  };
  const tables = (await db.query(`select tablename from pg_tables where schemaname = 'public'
    and tablename not in ('record_trash', 'audit_event', 'auth_session') order by 1`)).rows.map((r) => r.tablename);
  // Geri alınan bakiye kayıtları yeniden hesaplanır; sürüm ve zaman damgası bu yüzden karşılaştırılmaz.
  // Öbür testler aynı veritabanına aynı anda yazar; yalnız bu testin kimliklerini taşıyan satırlar karşılaştırılır.
  const snapshot = async () => {
    const all = {};
    const own = [ws, otherWs, ...Object.values(people), ...Object.values(ids)].join('|');
    for (const table of tables) {
      const rows = (await db.query(`select (to_jsonb(x) - 'updated_at' - 'version')::text as r from public.${table} x where to_jsonb(x)::text ~ $1 order by 1`, [own])).rows;
      all[table] = rows.map((r) => r.r);
    }
    return all;
  };
  const exists = async (table, name) => (await db.query(`select 1 from public.${table} where id = $1`, [ids[name]])).rowCount === 1;

  try {
    await db.query('begin');
    await db.query('set local session_replication_role = replica');
    await db.query(`insert into workspace (id, name) values ($1, 'silme'), ($2, 'öbür alan')`, [ws, otherWs]);
    for (const [name, id] of Object.entries(people)) {
      await db.query(`insert into app_user (id, external_subject, display_name, email, status) values ($1, $2, $3, $4, 'active')`, [id, `trash:${id}`, name, `${id}@example.test`]);
      await db.query(`insert into workspace_membership (workspace_id, user_id, role, membership_status, member_status) values ($1, $2, $3, 'active', 'active')`,
        [name === 'outsider' ? otherWs : ws, id, { admin: 'admin', lead: 'lead_editor', editor: 'editor', outsider: 'admin' }[name]]);
      await db.query(`insert into auth_session (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')`, [id, hash(tokens[name])]);
    }
    const [domain] = (await db.query('select code from service_catalog_domain limit 1')).rows;
    const [itemKind] = (await db.query('select item_kind from service_catalog_item limit 1')).rows;
    const w = { workspace_id: ws };
    const own = { ...w, created_by: people.admin };
    await add('service', 'service_catalog_item', { code: `test.unused.${ws.slice(0, 8)}`, canonical_name: 'Kullanılmayan hizmet', domain: domain.code, item_kind: itemKind.item_kind });
    await add('usedService', 'service_catalog_item', { code: `test.used.${ws.slice(0, 8)}`, canonical_name: 'Kullanılan hizmet', domain: domain.code, item_kind: itemKind.item_kind });
    await add('author', 'author', { ...own, display_name: 'Yazar' });
    await add('work', 'work', { ...own, title: 'Eser', author_display_name: 'Yazar', author_id: ids.author });
    await add('project', 'project', { ...own, work_id: ids.work, primary_editor_id: people.editor, status: 'active' });
    await add('projectService', 'project_service', { project_id: ids.project, catalog_item_id: ids.usedService, catalog_snapshot: '{}', owner_id: people.editor, status: 'accepted' });
    for (const n of ['', '2']) {
      await add(`operation${n}`, 'project_operation', { project_service_id: ids.projectService, operation_code: `op${n}`, assignee_id: people.editor, status: 'in_progress' });
      await add(`task${n}`, 'editor_task', { project_operation_id: ids[`operation${n}`], title: `Görev${n}`, assignee_id: people.editor, status: 'in_progress', fee_kurus: 5000 });
    }
    await add('file', 'file_version', { ...w, work_id: ids.work, uploaded_by: people.admin, storage_key: `k/${ws}`, original_name: 'dosya.docx', mime_type: 'text/plain', declared_mime_type: 'text/plain', byte_size: 1, content_hash: hash(ws), scan_status: 'pending' });
    await db.query('update project_operation set input_file_version_id = $1 where id = $2', [ids.file, ids.operation]);
    await add('message', 'work_message', { work_id: ids.work, author_id: people.admin, body: 'Not' });
    await add('announcement', 'collaboration_announcement', { ...own, title: 'Duyuru', body: 'Metin' });
    await db.query('insert into collaboration_announcement_read (workspace_id, announcement_id, user_id) values ($1, $2, $3)', [ws, ids.announcement, people.editor]);
    await add('article', 'help_article', { ...own, category: 'general', title: 'Yazı', body: 'Metin' });
    await add('help', 'help_request', { ...w, requester_id: people.editor, category: 'general', title: 'Soru', body: 'Metin' });
    await add('leave', 'editor_leave_request', { ...w, owner_id: people.editor, starts_on: '2032-01-01', ends_on: '2032-01-03', reason: 'Tatil' });
    await add('invitation', 'workspace_invitation', { ...w, email: `d-${ws}@example.test`, role: 'editor', token_hash: hash(`i${ws}`), invited_by: people.admin, expires_at: '2032-01-01' });
    await add('template', 'program_template', { ...w, title: 'Şablon', kind: 'adult', timezone: 'Europe/Istanbul' });
    await add('workshop', 'cohort', { ...w, program_template_id: ids.template, owner_id: people.editor, title: 'Atölye', capacity: 5, starts_on: '2032-01-01', timezone: 'Europe/Istanbul' });
    const slot = { starts_at: '2032-01-05T10:00:00+03:00', ends_at: '2032-01-05T11:00:00+03:00', timezone: 'Europe/Istanbul' };
    await add('session', 'workshop_session', { cohort_id: ids.workshop, week_number: 1, ...slot });
    await add('calendar', 'calendar_entry', { ...w, owner_id: people.editor, event_kind: 'workshop', visibility: 'team_summary', title: 'Atölye saati', ...slot, workshop_session_id: ids.session });
    await db.query('update workshop_session set calendar_entry_id = $1 where id = $2', [ids.calendar, ids.session]);
    await add('student', 'student_record', { cohort_id: ids.workshop, opaque_ref: `s-${ws}`, display_name_ciphertext: Buffer.from('x') });
    await db.query(`insert into attendance (session_id, student_id, status, recorded_by) values ($1, $2, 'present', $3)`, [ids.session, ids.student, people.admin]);
    await add('plan', 'weekly_plan', { cohort_id: ids.workshop, week_number: 1, objective: 'Hedef' });
    await add('homework', 'homework_assignment', { weekly_plan_id: ids.plan, student_id: ids.student, title: 'Ödev', created_by: people.admin });
    await add('submission', 'homework_submission', { homework_assignment_id: ids.homework, file_version_id: ids.file });
    await db.query('commit');

    // Para kayıtları tetikleyiciler açıkken yazılır.
    await db.query('begin');
    await db.query('set local session_replication_role = replica');
    for (const kind of ['source', 'cash', 'pool', 'sink']) await add(`${kind}Root`, 'finance_node', { ...w, kind, code: `${kind}.root`, name: kind });
    await add('income', 'finance_node', { ...w, kind: 'source', code: 'income.t', name: 'Gelir', parent_id: ids.sourceRoot });
    await add('bank', 'finance_node', { ...w, kind: 'cash', code: 'bank.t', name: 'Banka', parent_id: ids.cashRoot });
    await add('payout', 'finance_node', { ...w, kind: 'sink', code: 'payout.t', name: 'Ödeme', parent_id: ids.sinkRoot });
    await add('node', 'finance_node', { ...w, kind: 'pool', code: 'pool.a', name: 'Üst kutu', parent_id: ids.poolRoot });
    await add('childNode', 'finance_node', { ...w, kind: 'pool', code: 'pool.b', name: 'Alt kutu', parent_id: ids.node });
    await add('deal', 'finance_deal', { ...own, client_name: 'Müşteri', total_kurus: 10000, agreed_on: '2026-12-01', work_id: ids.work });
    await add('installment', 'finance_installment', { ...w, deal_id: ids.deal, due_on: '2026-12-10', amount_kurus: 10000 });
    await add('payable', 'finance_payable', { ...own, editor_id: people.editor, description: 'Bekleyen hak ediş', amount_kurus: 5000, work_id: ids.work, task_id: ids.task, status: 'planned' });
    await add('paidPayable', 'finance_payable', { ...own, editor_id: people.editor, description: 'Ödenmiş hak ediş', amount_kurus: 5000, work_id: ids.work, task_id: ids.task2, status: 'paid' });
    const move = (name, kind, from, to, amount, extra = {}) => add(name, 'finance_movement', { ...own, kind, from_node: from, to_node: to, amount_kurus: amount, occurred_on: '2026-12-05', idempotency_key: `t-${name}-${ws}`, ...extra });
    await move('incomeMove', 'income', ids.income, ids.bank, 10000, { deal_id: ids.deal, installment_id: ids.installment, work_id: ids.work });
    await move('poolMove', 'transfer', ids.bank, ids.childNode, 700);
    await move('payment', 'expense', ids.bank, ids.payout, 5000, { payable_id: ids.paidPayable });
    await move('movement', 'expense', ids.bank, ids.payout, 300);
    await move('reversal', 'expense', ids.payout, ids.bank, 300, { reverses_id: ids.movement });
    await db.query('commit');

    const before = await snapshot();
    const gone = {
      service: ['service_catalog_item', 'service'], author: ['author', 'author'], announcement: ['collaboration_announcement', 'announcement'],
      article: ['help_article', 'article'], help: ['help_request', 'help'], leave: ['editor_leave_request', 'leave'],
      invitation: ['workspace_invitation', 'invitation'], node: ['finance_node', 'childNode'], deal: ['finance_installment', 'installment'],
      movement: ['finance_movement', 'reversal'], payable: ['finance_payable', 'payable'], workshop: ['homework_submission', 'submission'],
      session: ['calendar_entry', 'calendar'], plan: ['homework_assignment', 'homework'], homework: ['homework_submission', 'submission'],
      student: ['student_record', 'student'], calendar: ['workshop_session', 'session'], work: ['editor_task', 'task'],
      file: ['file_version', 'file'], message: ['work_message', 'message'], task: ['project_operation', 'operation'],
    };
    for (const [kind, [table, name]] of Object.entries(gone)) {
      await t.test(`${kind}: sil ve geri al`, async () => {
        const target = { kind, recordId: ids[kind] };
        const preview = await call(previewRecord, 'admin', target);
        assert.equal(preview.status, 200, JSON.stringify(preview.body));
        assert.equal(preview.body.mode, 'delete');
        const deleted = await call(deleteRecord, 'admin', target, 'DELETE');
        assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
        assert.deepEqual(deleted.body.counts, preview.body.counts);
        assert.equal(await exists(table, name), false);
        assert.equal((await call(deleteRecord, 'admin', target, 'DELETE')).status, 404);
        const restored = await call(restoreTrash, 'admin', { trashId: deleted.body.trashId }, 'POST');
        assert.equal(restored.status, 200, JSON.stringify(restored.body));
        const after = await snapshot();
        for (const tableName of tables) assert.deepEqual(after[tableName], before[tableName], `${kind} → ${tableName}`);
        assert.equal((await call(restoreTrash, 'admin', { trashId: deleted.body.trashId }, 'POST')).status, 409);
      });
    }

    await t.test('ödenmiş hak ediş görevle birlikte silinmez; ödemesi silinince borç geri açılır', async () => {
      const task = await call(deleteRecord, 'admin', { kind: 'task', recordId: ids.task2 }, 'DELETE');
      assert.equal(task.status, 200, JSON.stringify(task.body));
      assert.equal(await exists('finance_payable', 'paidPayable'), true);
      assert.equal((await call(restoreTrash, 'admin', { trashId: task.body.trashId }, 'POST')).status, 200);
      const payment = await call(deleteRecord, 'admin', { kind: 'movement', recordId: ids.payment }, 'DELETE');
      assert.equal(payment.status, 200, JSON.stringify(payment.body));
      const status = async () => (await db.query('select status from finance_payable where id = $1', [ids.paidPayable])).rows[0].status;
      assert.notEqual(await status(), 'paid');
      assert.equal((await call(restoreTrash, 'admin', { trashId: payment.body.trashId }, 'POST')).status, 200);
      assert.equal(await status(), 'paid');
    });

    await t.test('kullanılan hizmet ve üye gizlenir, geri gelir', async () => {
      const listed = async (kind, recordId) => {
        const { status, body } = await call(kind === 'service' ? listCatalog : listTeam, 'admin', {});
        assert.equal(status, 200, JSON.stringify(body));
        return (body.items ?? body.members).some((row) => row.id === recordId);
      };
      for (const [kind, recordId] of [['service', ids.usedService], ['member', people.editor]]) {
        assert.equal(await listed(kind, recordId), true, kind);
        const removed = await call(deleteRecord, 'admin', { kind, recordId }, 'DELETE');
        assert.equal(removed.status, 200, JSON.stringify(removed.body));
        assert.equal(removed.body.mode, 'hide');
        assert.equal(await listed(kind, recordId), false, kind);
        assert.equal((await call(deleteRecord, 'admin', { kind, recordId }, 'DELETE')).status, 404);
        if (kind === 'member') assert.equal((await call(listTrash, 'editor', {})).status, 401);
        assert.equal((await call(restoreTrash, 'admin', { trashId: removed.body.trashId }, 'POST')).status, 200);
        assert.equal(await listed(kind, recordId), true, kind);
      }
      const after = await snapshot();
      for (const tableName of tables) assert.deepEqual(after[tableName], before[tableName], tableName);
    });

    await t.test('korunan kayıtlar ve yetki', async () => {
      assert.equal((await call(deleteRecord, 'admin', { kind: 'node', recordId: ids.poolRoot }, 'DELETE')).body.error, 'FINANCE_ROOT_IMMUTABLE');
      assert.equal((await call(deleteRecord, 'admin', { kind: 'member', recordId: people.admin }, 'DELETE')).status, 403);
      assert.equal((await call(deleteRecord, 'admin', { kind: 'audit_event', recordId: ids.work }, 'DELETE')).status, 400);
      await db.query(`update auth_session set revoked_at = null where user_id = $1`, [people.editor]);
      for (const who of ['lead', 'editor']) {
        assert.equal((await call(previewRecord, who, { kind: 'work', recordId: ids.work })).status, 403);
        assert.equal((await call(deleteRecord, who, { kind: 'work', recordId: ids.work }, 'DELETE')).status, 403);
        assert.equal((await call(listTrash, who, {})).status, 403);
      }
      assert.equal((await call(deleteRecord, 'outsider', { kind: 'work', recordId: ids.work }, 'DELETE')).status, 404);
      const disabled = await db.query(`select tgrelid::regclass::text from pg_trigger where not tgisinternal and tgenabled = 'D'`);
      assert.equal(disabled.rowCount, 0);
    });

    await t.test('üst kayıt yokken geri alma açık hata verir; kalıcı silme kapatır', async () => {
      const homework = await call(deleteRecord, 'admin', { kind: 'homework', recordId: ids.homework }, 'DELETE');
      const plan = await call(deleteRecord, 'admin', { kind: 'plan', recordId: ids.plan }, 'DELETE');
      const blocked = await call(restoreTrash, 'admin', { trashId: homework.body.trashId }, 'POST');
      assert.equal(blocked.status, 409);
      assert.equal(blocked.body.error, 'RECORD_RESTORE_PARENT_MISSING');
      const list = await call(listTrash, 'admin', {});
      assert.equal(list.status, 200);
      assert.equal((await call(purgeTrash, 'outsider', { trashId: plan.body.trashId }, 'DELETE')).status, 404);
      assert.equal((await call(purgeTrash, 'admin', { trashId: plan.body.trashId }, 'DELETE')).status, 200);
      assert.equal((await call(restoreTrash, 'admin', { trashId: plan.body.trashId }, 'POST')).status, 409);
      const row = await db.query('select deleted_rows, patched_rows from record_trash where id = $1', [plan.body.trashId]);
      assert.deepEqual(row.rows[0], { deleted_rows: null, patched_rows: null });
      assert.equal((await db.query(`select count(*)::int as n from audit_event where workspace_id = $1 and action = 'record.purged'`, [ws])).rows[0].n, 1);
    });
  } finally {
    await db.query('rollback').catch(() => {});
    db.release();
    await pool.end();
  }
});
