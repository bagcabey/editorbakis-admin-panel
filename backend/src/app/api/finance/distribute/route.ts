import { randomUUID } from 'node:crypto';
import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';
import { appendFinanceAudit, loadMovement } from '../../../../finance-service.js';
import { allowedFields, jsonResponse, requiredAmount, requiredDate, requiredIdempotency, requiredUuid, pgFinanceError } from '../../../../finance-validation.js';

export const dynamic = 'force-dynamic';

type PoolRow = { id: string; share_bp: number; code: string; name: string };
type Allocation = PoolRow & { amount: number; remainder: bigint; key: string };

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const body = await parseJson(request);
    allowedFields(body, ['cashNodeId', 'amountKurus', 'occurredOn', 'idempotencyKey']);
    const cashNodeId = requiredUuid(body.cashNodeId, 'FINANCE_CASH_NODE_INVALID');
    const amountKurus = requiredAmount(body.amountKurus, 'FINANCE_AMOUNT_INVALID');
    const occurredOn = requiredDate(body.occurredOn, 'FINANCE_OCCURRED_ON_INVALID');
    const idempotencyKey = requiredIdempotency(body.idempotencyKey);
    try {
      const result = await withTransaction(async (client) => {
        const replay = await client.query(
          `select id::text from finance_movement
            where workspace_id = $1::uuid and (idempotency_key = $2 or idempotency_key like $3)
            order by created_at, id`,
          [workspaceId, idempotencyKey, `${idempotencyKey}:%`],
        );
        if (replay.rows.length) {
          const movements = [];
          for (const row of replay.rows) {
            const movement = await loadMovement(client, workspaceId, row.id);
            if (movement) movements.push(movement);
          }
          return { movements, replay: true };
        }
        const cash = await client.query(
          `select n.id::text as id, n.kind::text as kind, n.active,
                  not exists (select 1 from finance_node child where child.parent_id = n.id) as is_leaf
             from finance_node n where n.id = $1::uuid and n.workspace_id = $2::uuid`,
          [cashNodeId, workspaceId],
        );
        if (!cash.rows[0] || cash.rows[0].kind !== 'cash' || !cash.rows[0].active || !cash.rows[0].is_leaf) {
          throw new ApiError('FINANCE_CASH_NODE_INVALID', 400);
        }
        const pools = await client.query<PoolRow>(
          `select n.id::text as id, n.share_bp, n.code, n.name
             from finance_node n
            where n.workspace_id = $1::uuid and n.kind = 'pool'
              and n.active and n.share_bp is not null
              and not exists (select 1 from finance_node child where child.parent_id = n.id)
            order by n.sort_order, n.id`,
          [workspaceId],
        );
        if (!pools.rows.length) throw new ApiError('SHARES_MISSING', 409);
        const totalShares = pools.rows.reduce((sum, row) => sum + Number(row.share_bp), 0);
        if (totalShares > 10000) throw new ApiError('SHARES_INVALID', 400);
        const amount = BigInt(amountKurus);
        const denominator = 10000n;
        const exactTotal = (amount * BigInt(totalShares)) / denominator;
        const allocations: Allocation[] = pools.rows.map((pool, index) => {
          const numerator = amount * BigInt(Number(pool.share_bp));
          const floor = numerator / denominator;
          return { ...pool, amount: Number(floor), remainder: numerator % denominator, key: index === 0 ? idempotencyKey : `${idempotencyKey}:${pool.id}` };
        });
        let assigned = allocations.reduce((sum, allocation) => sum + BigInt(allocation.amount), 0n);
        let left = exactTotal - assigned;
        allocations.sort((leftAllocation, rightAllocation) => {
          if (leftAllocation.remainder === rightAllocation.remainder) return leftAllocation.id.localeCompare(rightAllocation.id);
          return leftAllocation.remainder > rightAllocation.remainder ? -1 : 1;
        });
        for (const allocation of allocations) {
          if (left <= 0n) break;
          allocation.amount += 1;
          assigned += 1n;
          left -= 1n;
        }
        const movements = [];
        for (const allocation of allocations.filter((item) => item.amount > 0)) {
          const movementId = randomUUID();
          await client.query(
            `insert into finance_movement
              (id, workspace_id, kind, from_node, to_node, amount_kurus, occurred_on, note, idempotency_key, created_by)
             values ($1::uuid, $2::uuid, 'transfer', $3::uuid, $4::uuid, $5, $6::date, $7, $8, $9::uuid)`,
            [movementId, workspaceId, cashNodeId, allocation.id, allocation.amount, occurredOn, `Dağıtım: ${allocation.name}`, allocation.key, auth.userId],
          );
          const movement = await loadMovement(client, workspaceId, movementId);
          if (!movement) throw new ApiError('FINANCE_MOVEMENT_NOT_FOUND', 500);
          movements.push(movement);
          await appendFinanceAudit(client, workspaceId, auth.userId, 'finance.movement.distributed', 'finance_movement', movementId, correlationId(request), ['kind', 'fromNode', 'toNode', 'amountKurus', 'occurredOn'], null, null, { distributionKey: idempotencyKey });
        }
        return { movements, replay: false };
      });
      return jsonResponse({ movements: result.movements }, result.replay ? 200 : 201);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      pgFinanceError(error);
    }
  });
}

