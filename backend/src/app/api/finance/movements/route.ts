import { randomUUID } from 'node:crypto';
import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { appendFinanceAudit, loadMovement, movementSelectSql } from '../../../../finance-service.js';
import { financeMovement } from '../../../../finance-projections.js';
import { allowedFields, jsonResponse, optionalText, optionalUuid, requiredAmount, requiredDate, requiredIdempotency, requiredUuid, pgFinanceError } from '../../../../finance-validation.js';

export const dynamic = 'force-dynamic';

const KINDS = new Set(['income', 'transfer', 'expense', 'refund']);

function kind(value: unknown): string {
  if (typeof value !== 'string' || !KINDS.has(value)) throw new ApiError('FINANCE_MOVEMENT_KIND_INVALID', 400);
  return value;
}

function decodeCursor(value: string): { createdAt: string; id: string } {
  try {
    const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as { createdAt?: unknown; id?: unknown };
    if (typeof decoded.createdAt !== 'string' || typeof decoded.id !== 'string') throw new Error('invalid');
    return { createdAt: decoded.createdAt, id: requiredUuid(decoded.id, 'FINANCE_CURSOR_INVALID') };
  } catch {
    throw new ApiError('FINANCE_CURSOR_INVALID', 400);
  }
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'lead_editor']);
    const url = new URL(request.url);
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    if (from) requiredDate(from, 'FINANCE_FROM_INVALID');
    if (to) requiredDate(to, 'FINANCE_TO_INVALID');
    if (from && to && from > to) throw new ApiError('FINANCE_RANGE_INVALID', 400);
    const nodeId = url.searchParams.get('nodeId');
    const workId = url.searchParams.get('workId');
    const editorId = url.searchParams.get('editorId');
    if (nodeId) requiredUuid(nodeId, 'FINANCE_NODE_ID_INVALID');
    if (workId) requiredUuid(workId, 'FINANCE_WORK_ID_INVALID');
    if (editorId) requiredUuid(editorId, 'FINANCE_EDITOR_ID_INVALID');
    const cursor = url.searchParams.get('cursor');
    const values: unknown[] = [workspaceId];
    const clauses = ['m.workspace_id = $1::uuid'];
    if (from) { values.push(from); clauses.push(`m.occurred_on >= $${values.length}::date`); }
    if (to) { values.push(to); clauses.push(`m.occurred_on <= $${values.length}::date`); }
    if (nodeId) { values.push(nodeId); clauses.push(`(m.from_node = $${values.length}::uuid or m.to_node = $${values.length}::uuid)`); }
    if (workId) { values.push(workId); clauses.push(`m.work_id = $${values.length}::uuid`); }
    if (editorId) { values.push(editorId); clauses.push(`m.editor_id = $${values.length}::uuid`); }
    if (cursor) {
      const decoded = decodeCursor(cursor);
      values.push(decoded.createdAt, decoded.id);
      clauses.push(`(date_trunc('milliseconds', m.created_at), m.id) < ($${values.length - 1}::timestamptz, $${values.length}::uuid)`);
    }
    values.push(101);
    const result = await query(
      `${movementSelectSql()} where ${clauses.join(' and ')} order by date_trunc('milliseconds', m.created_at) desc, m.id desc limit $${values.length}`,
      values,
    );
    const hasNext = result.rows.length > 100;
    const rows = hasNext ? result.rows.slice(0, 100) : result.rows;
    const nextCursor = hasNext
      ? Buffer.from(JSON.stringify({ createdAt: (rows[rows.length - 1] as { created_at: Date }).created_at.toISOString(), id: (rows[rows.length - 1] as { id: string }).id }), 'utf8').toString('base64url')
      : null;
    return jsonResponse({ movements: rows.map((row) => financeMovement(row as Record<string, unknown>)), nextCursor });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const body = await parseJson(request);
    allowedFields(body, ['kind', 'fromId', 'toId', 'amountKurus', 'occurredOn', 'note', 'workId', 'workshopId', 'editorId', 'installmentId', 'payableId', 'idempotencyKey']);
    const movementKind = kind(body.kind);
    const fromId = requiredUuid(body.fromId, 'FINANCE_FROM_INVALID');
    const toId = requiredUuid(body.toId, 'FINANCE_TO_INVALID');
    const amountKurus = requiredAmount(body.amountKurus, 'FINANCE_AMOUNT_INVALID');
    const occurredOn = requiredDate(body.occurredOn, 'FINANCE_OCCURRED_ON_INVALID');
    const note = optionalText(body.note, 'FINANCE_NOTE_INVALID', 4000);
    const workId = optionalUuid(body.workId, 'FINANCE_WORK_ID_INVALID');
    const workshopId = optionalUuid(body.workshopId, 'FINANCE_WORKSHOP_ID_INVALID');
    const editorId = optionalUuid(body.editorId, 'FINANCE_EDITOR_ID_INVALID');
    const installmentId = optionalUuid(body.installmentId, 'FINANCE_INSTALLMENT_ID_INVALID');
    const payableId = optionalUuid(body.payableId, 'FINANCE_PAYABLE_ID_INVALID');
    const idempotencyKey = requiredIdempotency(body.idempotencyKey);
    const id = randomUUID();
    try {
      const row = await withTransaction(async (client) => {
        const replay = await client.query(`select id::text from finance_movement where workspace_id = $1::uuid and idempotency_key = $2`, [workspaceId, idempotencyKey]);
        if (replay.rows[0]) {
          const existing = await loadMovement(client, workspaceId, replay.rows[0].id);
          if (!existing) throw new ApiError('FINANCE_MOVEMENT_NOT_FOUND', 404);
          return { movement: existing, replay: true };
        }
        await client.query(
          `insert into finance_movement
            (id, workspace_id, kind, from_node, to_node, amount_kurus, occurred_on, work_id, workshop_id, editor_id, installment_id, payable_id, note, idempotency_key, created_by)
           values ($1::uuid, $2::uuid, $3::finance_movement_kind, $4::uuid, $5::uuid, $6, $7::date, $8::uuid, $9::uuid, $10::uuid, $11::uuid, $12::uuid, $13, $14, $15::uuid)`,
          [id, workspaceId, movementKind, fromId, toId, amountKurus, occurredOn, workId, workshopId, editorId, installmentId, payableId, note, idempotencyKey, auth.userId],
        );
        const movement = await loadMovement(client, workspaceId, id);
        if (!movement) throw new ApiError('FINANCE_MOVEMENT_NOT_FOUND', 500);
        await appendFinanceAudit(client, workspaceId, auth.userId, 'finance.movement.created', 'finance_movement', id, correlationId(request), ['kind', 'fromId', 'toId', 'amountKurus', 'occurredOn', 'workId', 'workshopId', 'editorId', 'installmentId', 'payableId', 'note'], null, null, { kind: movementKind, amountKurus });
        return { movement, replay: false };
      });
      return jsonResponse({ movement: row.movement }, row.replay ? 200 : 201);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      pgFinanceError(error);
    }
  });
}

