import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ earningId: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{12}$/iu;
const STATUSES = new Set(['pending', 'approved', 'paid', 'cancelled']);

function requiredUuid(value: unknown, code: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(code, 400);
  return value;
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const earningId = requiredUuid((await context.params).earningId, 'EARNING_ID_INVALID');
    const body = await parseJson(request);
    const unknown = Object.keys(body).filter((field) => !['version', 'status', 'note'].includes(field));
    if (unknown.length) throw new ApiError('EARNING_FIELDS_INVALID', 400, { fields: unknown });
    const version = Number(body.version);
    if (!Number.isInteger(version) || version < 1) throw new ApiError('VERSION_REQUIRED', 428);
    if (typeof body.status !== 'string' || !STATUSES.has(body.status)) throw new ApiError('EARNING_STATUS_INVALID', 400);
    if (body.note !== undefined && body.note !== null && (typeof body.note !== 'string' || body.note.trim().length > 2_000)) throw new ApiError('EARNING_NOTE_INVALID', 400);
    const result = await withTransaction(async (client) => {
      const updated = await client.query(
        `update public.earnings_record
            set status = $1, note = $2, version = version + 1, updated_at = now()
          where id = $3::uuid and workspace_id = $4::uuid and version = $5
          returning id::text as id, owner_id::text as "ownerId", period_start as "periodStart", period_end as "periodEnd",
                    gross_amount::text as "grossAmount", tax_amount::text as "taxAmount", net_amount::text as "netAmount",
                    currency, status, note, version, created_at as "createdAt", updated_at as "updatedAt"`,
        [body.status, typeof body.note === 'string' ? body.note.trim() || null : null, earningId, workspaceId, version],
      );
      if (!updated.rows[0]) {
        const existing = await client.query(`select version from public.earnings_record where id = $1::uuid and workspace_id = $2::uuid`, [earningId, workspaceId]);
        if (!existing.rows[0]) throw new ApiError('EARNING_NOT_FOUND', 404);
        throw new ApiError('VERSION_CONFLICT', 409);
      }
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'earning.updated', 'earnings_record', $3::uuid, true, 'WORKSPACE_ADMIN', $4::text[], $5, $6, $7, null, $8::jsonb)`,
        [workspaceId, auth.userId, earningId, ['status', 'note'], correlationId(request), version, version + 1, JSON.stringify({ status: body.status })],
      );
      return updated.rows[0];
    });
    return Response.json({ earning: result });
  });
}
