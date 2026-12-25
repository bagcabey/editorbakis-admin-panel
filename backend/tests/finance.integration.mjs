import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { GET as GET_NODES, POST as POST_NODE } from '../dist/app/api/finance/nodes/route.js';
import { PATCH as PATCH_NODE } from '../dist/app/api/finance/nodes/[nodeId]/route.js';
import { GET as GET_SUMMARY } from '../dist/app/api/finance/summary/route.js';
import { POST as POST_MOVEMENT, GET as GET_MOVEMENTS } from '../dist/app/api/finance/movements/route.js';
import { POST as POST_REVERSE } from '../dist/app/api/finance/movements/[movementId]/reverse/route.js';
import { POST as POST_DISTRIBUTE } from '../dist/app/api/finance/distribute/route.js';
import { GET as GET_DEALS, POST as POST_DEAL } from '../dist/app/api/finance/deals/route.js';
import { GET as GET_DEAL, PATCH as PATCH_DEAL } from '../dist/app/api/finance/deals/[dealId]/route.js';
import { GET as GET_PAYABLES, POST as POST_PAYABLE } from '../dist/app/api/finance/payables/route.js';
import { PATCH as PATCH_PAYABLE } from '../dist/app/api/finance/payables/[payableId]/route.js';
import { GET as GET_MINE } from '../dist/app/api/finance/mine/route.js';
import { runWithRequestDbContext, trustedQuery, withTransaction } from '../dist/db.js';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
const trustedDatabaseUrl = process.env.EDITORBAKIS_TRUSTED_DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl && trustedDatabaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL ve EDITORBAKIS_TRUSTED_DATABASE_URL yok; muhasebe PostgreSQL kanıtı üretilemedi' };

const hash = (value) => createHash('sha256').update(value).digest('hex');
const request = (path, token, init = {}) => new Request(`http://local${path}`, {
  ...init,
  headers: {
    ...sameOriginHeaders(),
    cookie: `eb_session=${token}`,
    ...(init.body ? { 'content-type': 'application/json' } : {}),
    ...(init.headers ?? {}),
  },
});
const json = async (response) => response.json();
const post = (handler, path, token, body) => handler(request(path, token, { method: 'POST', body: JSON.stringify(body) }));

test('muhasebe: yönler, RLS, ters kayıt, dağıtım, taksit/hak ediş, yarış ve sorunlar', integrationOptions, async () => {
  assert.ok(databaseUrl);
  assert.ok(trustedDatabaseUrl);
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  const ids = { workspace: randomUUID(), admin: randomUUID(), lead: randomUUID(), editor: randomUUID(), other: randomUUID() };
  const tokens = Object.fromEntries(['admin', 'lead', 'editor', 'other'].map((role) => [role, `finance-${role}-${randomUUID()}`]));
  let incomeId;
  let bankId;
  let cashCashId;
  let sinkId;
  let poolIds;
  let dealId;
  let installmentId;
  let payableId;
  try {
    await client.query('begin');
    await client.query('insert into workspace (id, name) values ($1::uuid, $2)', [ids.workspace, 'Muhasebe entegrasyon alanı']);
    await client.query(`insert into app_user (id, external_subject, display_name, email, status)
      values ($1::uuid, $2, 'Muhasebe CEO', $3, 'active'), ($4::uuid, $5, 'Muhasebe Baş Editör', $6, 'active'),
             ($7::uuid, $8, 'Muhasebe Editör', $9, 'active'), ($10::uuid, $11, 'Diğer Editör', $12, 'active')`, [
      ids.admin, `finance:${ids.admin}`, `${ids.admin}@example.test`, ids.lead, `finance:${ids.lead}`, `${ids.lead}@example.test`,
      ids.editor, `finance:${ids.editor}`, `${ids.editor}@example.test`, ids.other, `finance:${ids.other}`, `${ids.other}@example.test`,
    ]);
    await client.query(`insert into workspace_membership (workspace_id, user_id, role) values
      ($1::uuid, $2::uuid, 'admin'), ($1::uuid, $3::uuid, 'lead_editor'), ($1::uuid, $4::uuid, 'editor'), ($1::uuid, $5::uuid, 'editor')`, [ids.workspace, ids.admin, ids.lead, ids.editor, ids.other]);
    await client.query(`insert into auth_session (user_id, token_hash, expires_at) values
      ($1::uuid, $2, now() + interval '1 hour'), ($3::uuid, $4, now() + interval '1 hour'),
      ($5::uuid, $6, now() + interval '1 hour'), ($7::uuid, $8, now() + interval '1 hour')`, [
      ids.admin, hash(tokens.admin), ids.lead, hash(tokens.lead), ids.editor, hash(tokens.editor), ids.other, hash(tokens.other),
    ]);
    await client.query('commit');

    const nodesResponse = await GET_NODES(request('/api/finance/nodes', tokens.admin));
    assert.equal(nodesResponse.status, 200);
    const nodesBody = await json(nodesResponse);
    assert.equal(nodesBody.nodes.filter((node) => node.parentId === null).length, 4);
    assert.ok(nodesBody.nodes.some((node) => node.code === 'editorial.first_read'));
    incomeId = nodesBody.nodes.find((node) => node.code === 'editorial.first_read').id;
    bankId = nodesBody.nodes.find((node) => node.code === 'cash.bank').id;
    cashCashId = nodesBody.nodes.find((node) => node.code === 'cash.cash').id;
    sinkId = nodesBody.nodes.find((node) => node.code === 'expense.other').id;
    poolIds = nodesBody.nodes.filter((node) => node.code.startsWith('pool.') && node.parentId !== null).map((node) => node.id);
    assert.equal((await GET_NODES(request('/api/finance/nodes', tokens.lead))).status, 200);
    assert.equal((await GET_NODES(request('/api/finance/nodes', tokens.editor))).status, 403);
    const rootPatch = await PATCH_NODE(request(`/api/finance/nodes/${nodesBody.nodes.find((node) => node.code === 'cash').id}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ version: 1, name: 'Kasa değişmez' }) }), { params: Promise.resolve({ nodeId: nodesBody.nodes.find((node) => node.code === 'cash').id }) });
    assert.equal(rootPatch.status, 400);

    const createdNode = await POST_NODE(request('/api/finance/nodes', tokens.admin, { method: 'POST', body: JSON.stringify({ parentId: nodesBody.nodes.find((node) => node.code === 'sink').id, name: 'Planlı gider', monthlyPlanKurus: 1 }) }));
    assert.equal(createdNode.status, 201);
    const createdNodeBody = await json(createdNode);
    const planNodeId = createdNodeBody.node.id;
    const patchedNode = await PATCH_NODE(request(`/api/finance/nodes/${planNodeId}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ version: 1, monthlyPlanKurus: 1 }) }), { params: Promise.resolve({ nodeId: planNodeId }) });
    assert.equal(patchedNode.status, 200);

    const dealResponse = await post(POST_DEAL, '/api/finance/deals', tokens.admin, {
      workId: null, workshopId: null, clientName: 'Muhasebe müşterisi', serviceCode: 'editorial.first_read', description: 'İlk anlaşma', totalKurus: 10000,
      agreedOn: '2026-12-01', installments: [{ dueOn: '2020-01-01', amountKurus: 6000 }, { dueOn: '2030-01-01', amountKurus: 4000 }],
    });
    assert.equal(dealResponse.status, 201);
    const dealBody = await json(dealResponse);
    dealId = dealBody.deal.id;
    installmentId = dealBody.deal.installments[0].id;
    assert.equal(dealBody.deal.installments[0].paidKurus, 0);

    const incomeBody = { kind: 'income', fromId: incomeId, toId: bankId, amountKurus: 6000, occurredOn: '2026-12-01', installmentId, idempotencyKey: `income-${randomUUID()}` };
    const incomeResponse = await post(POST_MOVEMENT, '/api/finance/movements', tokens.admin, incomeBody);
    assert.equal(incomeResponse.status, 201);
    const income = await json(incomeResponse);
    const replay = await post(POST_MOVEMENT, '/api/finance/movements', tokens.admin, incomeBody);
    assert.equal(replay.status, 200);
    assert.equal((await json(replay)).movement.id, income.movement.id);
    const overpay = await post(POST_MOVEMENT, '/api/finance/movements', tokens.admin, { ...incomeBody, amountKurus: 1, installmentId, idempotencyKey: `over-${randomUUID()}` });
    assert.equal(overpay.status, 409);
    const paidDealGet = await GET_DEAL(request(`/api/finance/deals/${dealId}`, tokens.admin), { params: Promise.resolve({ dealId }) });
    const paidDeal = await json(paidDealGet);
    const paidPatch = await PATCH_DEAL(request(`/api/finance/deals/${dealId}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ version: paidDeal.deal.version, installments: paidDeal.deal.installments.map((item, index) => ({ id: item.id, dueOn: item.dueOn, amountKurus: index === 0 ? 5000 : item.amountKurus })) }) }), { params: Promise.resolve({ dealId }) });
    assert.equal(paidPatch.status, 409);
    assert.equal((await json(overpay)).error, 'AMOUNT_EXCEEDS_DUE');

    const reverseResponse = await POST_REVERSE(request(`/api/finance/movements/${income.movement.id}/reverse`, tokens.admin, { method: 'POST', body: JSON.stringify({ note: 'Yanlış kayıt' }) }), { params: Promise.resolve({ movementId: income.movement.id }) });
    const reverse = await json(reverseResponse);
    assert.equal(reverseResponse.status, 201, JSON.stringify(reverse));
    const reverseOfReverse = await POST_REVERSE(request(`/api/finance/movements/${reverse.movement.id}/reverse`, tokens.admin, { method: 'POST', body: JSON.stringify({ note: 'İkinci ters' }) }), { params: Promise.resolve({ movementId: reverse.movement.id }) });
    assert.equal(reverseOfReverse.status, 400);
    await assert.rejects(trustedQuery('update finance_movement set note = $1 where id = $2::uuid', ['değişmemeli', income.movement.id]), /FINANCE_MOVEMENT_APPEND_ONLY/u);
    await assert.rejects(trustedQuery('delete from finance_movement where id = $1::uuid', [income.movement.id]), /FINANCE_MOVEMENT_APPEND_ONLY/u);

    const payableResponse = await post(POST_PAYABLE, '/api/finance/payables', tokens.admin, { editorId: ids.editor, workId: null, description: 'Editör hak edişi', amountKurus: 5000, dueOn: '2020-01-01' });
    assert.equal(payableResponse.status, 201);
    payableId = (await json(payableResponse)).payable.id;
    const expenseBody = { kind: 'expense', fromId: bankId, toId: sinkId, amountKurus: 2000, occurredOn: '2026-12-02', editorId: ids.editor, payableId, idempotencyKey: `expense-${randomUUID()}` };
    const expenseResponse = await post(POST_MOVEMENT, '/api/finance/movements', tokens.admin, expenseBody);
    assert.equal(expenseResponse.status, 201);
    const editorMine = await GET_MINE(request('/api/finance/mine', tokens.editor));
    assert.equal(editorMine.status, 200);
    const mineBody = await json(editorMine);
    assert.equal(mineBody.payables.length, 1);
    assert.equal(mineBody.payments.length, 1);
    assert.equal(mineBody.payments[0].amountKurus, 2000);
    assert.equal((await GET_PAYABLES(request('/api/finance/payables', tokens.editor))).status, 403);
    assert.equal((await GET_DEALS(request('/api/finance/deals', tokens.editor))).status, 403);

    const concurrent = await Promise.all([1, 2].map((index) => post(POST_MOVEMENT, '/api/finance/movements', tokens.admin, {
      kind: 'expense', fromId: bankId, toId: sinkId, amountKurus: 2000, occurredOn: '2026-12-03', editorId: ids.editor, payableId,
      idempotencyKey: `race-${index}-${randomUUID()}`,
    })));
    assert.deepEqual(concurrent.map((response) => response.status).sort(), [201, 409]);

    const shares = [5000, 3000, 2000, 0, 0];
    for (let index = 0; index < poolIds.length; index += 1) {
      const response = await PATCH_NODE(request(`/api/finance/nodes/${poolIds[index]}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ version: 1, shareBp: shares[index] }) }), { params: Promise.resolve({ nodeId: poolIds[index] }) });
      assert.equal(response.status, 200);
    }
    const directionCases = [
      ['transfer', bankId, cashCashId],
      ['transfer', cashCashId, bankId],
      ['transfer', bankId, poolIds[0]],
      ['transfer', poolIds[0], poolIds[1]],
      ['transfer', poolIds[1], bankId],
      ['refund', bankId, incomeId],
    ];
    for (const [index, [kind, fromId, toId]] of directionCases.entries()) {
      const response = await post(POST_MOVEMENT, '/api/finance/movements', tokens.admin, {
        kind, fromId, toId, amountKurus: 1, occurredOn: '2026-12-03', idempotencyKey: `direction-${index}-${randomUUID()}`,
      });
      assert.equal(response.status, 201, `${kind}: ${await response.text()}`);
    }
    const distribution = await post(POST_DISTRIBUTE, '/api/finance/distribute', tokens.admin, { cashNodeId: bankId, amountKurus: 101, occurredOn: '2026-12-04', idempotencyKey: `distribution-${randomUUID()}` });
    assert.equal(distribution.status, 201);
    const distributionBody = await json(distribution);
    assert.equal(distributionBody.movements.reduce((sum, movement) => sum + movement.amountKurus, 0), 101);
    const distributionKey = `distribution-${randomUUID()}`;
    const secondDistribution = await post(POST_DISTRIBUTE, '/api/finance/distribute', tokens.admin, { cashNodeId: bankId, amountKurus: 101, occurredOn: '2026-12-04', idempotencyKey: distributionKey });
    assert.equal(secondDistribution.status, 201);
    const distributionReplay = await post(POST_DISTRIBUTE, '/api/finance/distribute', tokens.admin, { cashNodeId: bankId, amountKurus: 101, occurredOn: '2026-12-04', idempotencyKey: distributionKey });
    assert.equal(distributionReplay.status, 200);

    const invalidDirection = await post(POST_MOVEMENT, '/api/finance/movements', tokens.admin, { kind: 'expense', fromId: incomeId, toId: bankId, amountKurus: 1, occurredOn: '2026-12-05', idempotencyKey: `invalid-${randomUUID()}` });
    assert.equal(invalidDirection.status, 400);
    const wrongRole = await post(POST_MOVEMENT, '/api/finance/movements', tokens.editor, { ...expenseBody, idempotencyKey: `editor-${randomUUID()}` });
    assert.equal(wrongRole.status, 403);

    const directEditorRows = await runWithRequestDbContext({ userId: ids.editor, workspaceId: ids.workspace }, () => withTransaction(async (db) => {
      const deals = await db.query('select id from finance_deal');
      const payables = await db.query('select id from finance_payable');
      const movements = await db.query("select id from finance_movement where kind = 'expense'");
      return { deals: deals.rowCount, payables: payables.rowCount, movements: movements.rowCount };
    }));
    assert.equal(directEditorRows.deals, 0);
    assert.equal(directEditorRows.payables, 1);
    assert.equal(directEditorRows.movements, 2);

    const workId = randomUUID();
    const projectId = randomUUID();
    const serviceId = randomUUID();
    const operationId = randomUUID();
    const taskId = randomUUID();
    await client.query('begin');
    const catalog = await client.query('select id from service_catalog_item order by id limit 1');
    await client.query(`insert into work (id, workspace_id, title, author_display_name, created_by) values ($1::uuid, $2::uuid, 'Zarar eden eser', 'Test yazarı', $3::uuid)`, [workId, ids.workspace, ids.admin]);
    await client.query(`insert into project (id, workspace_id, work_id, primary_editor_id, status, created_by) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'active', $4::uuid)`, [projectId, ids.workspace, workId, ids.editor]);
    await client.query(`insert into project_service (id, project_id, catalog_item_id, catalog_snapshot, owner_id, status) values ($1::uuid, $2::uuid, $3::uuid, '{}'::jsonb, $4::uuid, 'accepted')`, [serviceId, projectId, catalog.rows[0].id, ids.editor]);
    await client.query(`insert into project_operation (id, project_service_id, operation_code, assignee_id, status) values ($1::uuid, $2::uuid, 'test', $3::uuid, 'in_progress')`, [operationId, serviceId, ids.editor]);
    await client.query(`insert into editor_task (id, project_operation_id, title, assignee_id, status, fee_kurus) values ($1::uuid, $2::uuid, 'Tamamlanmış görev', $3::uuid, 'completed', 3000)`, [taskId, operationId, ids.editor]);
    await client.query('commit');
    const triggeredPayable = await client.query('select id::text, status from finance_payable where task_id = $1::uuid', [taskId]);
    assert.equal(triggeredPayable.rowCount, 1);
    assert.equal(triggeredPayable.rows[0].status, 'earned');
    const workExpense = await post(POST_MOVEMENT, '/api/finance/movements', tokens.admin, { kind: 'expense', fromId: bankId, toId: planNodeId, amountKurus: 100, occurredOn: '2026-12-06', workId, idempotencyKey: `work-expense-${randomUUID()}` });
    assert.equal(workExpense.status, 201);

    const summaryResponse = await GET_SUMMARY(request('/api/finance/summary?from=2020-01-01&to=2030-12-31', tokens.admin));
    assert.equal(summaryResponse.status, 200);
    const summary = await json(summaryResponse);
    assert.ok(summary.monthly.some((month) => month.month === '2026-12'));
    assert.ok(summary.monthly.some((month) => month.month === '2021-01' && month.incomeKurus === 0));
    assert.ok(summary.problems.some((item) => item.code === 'installment_overdue'));
    assert.ok(summary.problems.some((item) => item.code === 'payable_overdue'));
    assert.ok(summary.problems.some((item) => item.code === 'negative_balance'));
    assert.ok(summary.problems.some((item) => item.code === 'work_loss'));
    assert.ok(summary.problems.some((item) => item.code === 'pool_short'));
    assert.ok(summary.problems.some((item) => item.code === 'over_plan'));
    assert.ok(summary.problems.some((item) => item.code === 'work_without_deal'), JSON.stringify(summary.problems));
    assert.equal(summary.totals.cashKurus + summary.totals.poolKurus, summary.totals.incomeKurus - summary.totals.expenseKurus);
    assert.equal((await GET_SUMMARY(request('/api/finance/summary?from=2020-01-01&to=2030-12-31', tokens.lead))).status, 200);
    assert.equal((await GET_SUMMARY(request('/api/finance/summary?from=2020-01-01&to=2030-12-31', tokens.editor))).status, 403);

    const payableGet = await GET_PAYABLES(request('/api/finance/payables', tokens.admin));
    assert.equal(payableGet.status, 200);
    const payableVersion = (await json(payableGet)).payables.find((row) => row.id === payableId).version;
    const cancelled = await PATCH_PAYABLE(request(`/api/finance/payables/${payableId}`, tokens.admin, { method: 'PATCH', body: JSON.stringify({ version: payableVersion, status: 'cancelled' }) }), { params: Promise.resolve({ payableId }) });
    assert.equal(cancelled.status, 409);
    assert.equal((await GET_MOVEMENTS(request('/api/finance/movements?from=2026-12-01&to=2026-12-31', tokens.lead))).status, 200);
    // Görev ücreti hak edişi doğurur ve izler.
    const feeTask = randomUUID();
    const payableOf = async () => (await client.query('select id::text, status, editor_id::text as editor, amount_kurus::int as amount, due_on::text as due, description, (select title from work where id = work_id) as work from finance_payable where task_id = $1::uuid', [feeTask])).rows[0];
    await client.query(`insert into editor_task (id, project_operation_id, title, assignee_id, status) values ($1::uuid, $2::uuid, 'Son okuma', $3::uuid, 'planned')`, [feeTask, operationId, ids.editor]);
    assert.equal(await payableOf(), undefined);
    await client.query("update editor_task set fee_kurus = 4000, due_on = '2027-01-10' where id = $1::uuid", [feeTask]);
    let fee = await payableOf();
    assert.deepEqual([fee.status, fee.amount, fee.due, fee.description, fee.work], ['planned', 4000, '2027-01-10', 'Son okuma', 'Zarar eden eser']);
    await client.query('update editor_task set fee_kurus = 4500, assignee_id = $2::uuid where id = $1::uuid', [feeTask, ids.other]);
    fee = await payableOf();
    assert.deepEqual([fee.amount, fee.editor], [4500, ids.other]);
    await client.query("update editor_task set status = 'cancelled' where id = $1::uuid", [feeTask]);
    assert.equal((await payableOf()).status, 'cancelled');
    const payFee = (amountKurus) => post(POST_MOVEMENT, '/api/finance/movements', tokens.admin, { kind: 'expense', fromId: bankId, toId: sinkId, amountKurus, occurredOn: '2026-12-07', payableId: fee.id, idempotencyKey: `fee-${randomUUID()}` });
    assert.equal((await payFee(1)).status, 409);
    await client.query("update editor_task set status = 'planned' where id = $1::uuid", [feeTask]);
    assert.equal((await payableOf()).status, 'planned');
    const partial = await payFee(1500);
    assert.equal(partial.status, 201);
    const partialId = (await json(partial)).movement.id;
    await assert.rejects(client.query('update editor_task set assignee_id = $2::uuid where id = $1::uuid', [feeTask, ids.editor]), /FINANCE_PAYABLE_HAS_PAYMENT/u);
    await assert.rejects(client.query('update editor_task set fee_kurus = 1000 where id = $1::uuid', [feeTask]), /FINANCE_PAYABLE_HAS_PAYMENT/u);
    await client.query("update editor_task set status = 'completed' where id = $1::uuid", [feeTask]);
    assert.equal((await payableOf()).status, 'earned');
    assert.equal((await payFee(3000)).status, 201);
    assert.equal((await payableOf()).status, 'paid');
    const undone = await POST_REVERSE(request(`/api/finance/movements/${partialId}/reverse`, tokens.admin, { method: 'POST', body: JSON.stringify({ note: 'Yanlış kişi' }) }), { params: Promise.resolve({ movementId: partialId }) });
    assert.equal(undone.status, 201);
    assert.equal((await payableOf()).status, 'earned');
    const otherMine = await json(await GET_MINE(request('/api/finance/mine', tokens.other)));
    assert.deepEqual([otherMine.earnedKurus, otherMine.paidKurus, otherMine.dueKurus], [4500, 3000, 1500]);
  } finally {
    await client.query('rollback').catch(() => undefined);
    client.release();
    await pool.end();
  }
});

