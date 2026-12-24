import { randomUUID } from 'node:crypto';
import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { withTransaction } from '../../../../../../db.js';
import { appendFinanceAudit, loadMovement } from '../../../../../../finance-service.js';
import { allowedFields, jsonResponse, optionalText, requiredIdempotency, requiredUuid, pgFinanceError } from '../../../../../../finance-validation.js';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ movementId: string }> };

export async function POST(request: Request, routeContext: RouteContext) {
  const { movementId } = await routeContext.params;
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const originalId = requiredUuid(movementId, 'FINANCE_MOVEMENT_ID_INVALID');
    const body = await parseJson(request);
    allowedFields(body, ['note', 'idempotencyKey']);
    const note = optionalText(body.note, 'FINANCE_NOTE_INVALID', 4000);
    const idempotencyKey = body.idempotencyKey === undefined ? `reverse:${originalId}` : requiredIdempotency(body.idempotencyKey);
    const id = randomUUID();
    try {
      const result = await withTransaction(async (client) => {
        await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`finance-reverse:${workspaceId}:${originalId}`]);
        const originalResult = await client.query(
          `select * from finance_movement where id = $1::uuid and workspace_id = $2::uuid`,
          [originalId, workspaceId],
        );
        const original = originalResult.rows[0] as Record<string, unknown> | undefined;
        if (!original) throw new ApiError('FINANCE_MOVEMENT_NOT_FOUND', 404);
        const existing = await client.query(`select id::text from finance_movement where workspace_id = $1::uuid and (reverses_id = $2::uuid or idempotency_key = $3)`, [workspaceId, originalId, idempotencyKey]);
        if (existing.rows[0]) {
          const movement = await loadMovement(client, workspaceId, existing.rows[0].id);
          if (!movement) throw new ApiError('FINANCE_MOVEMENT_NOT_FOUND', 404);
          return { movement, replay: true };
        }
        const reverseNote = note || `Ters kayıt: ${String(original.note ?? '')}`.slice(0, 4000);
        await client.query(
          `insert into finance_movement
            (id, workspace_id, kind, from_node, to_node, amount_kurus, occurred_on, work_id, workshop_id, editor_id, deal_id, installment_id, payable_id, note, reverses_id, idempotency_key, created_by)
           values ($1::uuid, $2::uuid, $3::finance_movement_kind, $4::uuid, $5::uuid, $6, $7::date, $8::uuid, $9::uuid, $10::uuid, $11::uuid, $12::uuid, $13::uuid, $14, $15::uuid, $16, $17::uuid)`,
          [id, workspaceId, original.kind, original.to_node, original.from_node, original.amount_kurus, original.occurred_on, original.work_id, original.workshop_id, original.editor_id, original.deal_id, original.installment_id, original.payable_id, reverseNote, original.id, idempotencyKey, auth.userId],
        );
        const movement = await loadMovement(client, workspaceId, id);
        if (!movement) throw new ApiError('FINANCE_MOVEMENT_NOT_FOUND', 500);
        await appendFinanceAudit(client, workspaceId, auth.userId, 'finance.movement.reversed', 'finance_movement', id, correlationId(request), ['reversesId', 'note'], null, null, { reversesId: originalId });
        return { movement, replay: false };
      });
      return jsonResponse({ movement: result.movement }, result.replay ? 200 : 201);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      pgFinanceError(error);
    }
  });
}

