import { randomUUID } from 'node:crypto';
import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{12}$/iu;
const DATE = /^\d{4}-\d{2}-\d{2}$/u;
const AMOUNT = /^\d{1,10}(?:\.\d{1,2})?$/u;
const STATUSES = new Set(['pending', 'approved', 'paid', 'cancelled']);

function requiredUuid(value: unknown, code: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(code, 400);
  return value;
}

function requiredDate(value: unknown, code: string): string {
  if (typeof value !== 'string' || !DATE.test(value)) throw new ApiError(code, 400);
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(timestamp)) throw new ApiError(code, 400);
  return value;
}

function amount(value: unknown, code: string): string {
  const normalized = typeof value === 'number' && Number.isFinite(value) ? value.toFixed(2) : typeof value === 'string' ? value.trim() : '';
  if (!AMOUNT.test(normalized) || Number(normalized) < 0) throw new ApiError(code, 400);
  return Number(normalized).toFixed(2);
}

function note(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > 2_000) throw new ApiError('EARNING_NOTE_INVALID', 400);
  return value.trim() || null;
}

function status(value: unknown): string {
  if (typeof value !== 'string' || !STATUSES.has(value)) throw new ApiError('EARNING_STATUS_INVALID', 400);
  return value;
}

function allowedFields(body: Record<string, unknown>, fields: string[]): void {
  const unknown = Object.keys(body).filter((field) => !fields.includes(field));
  if (unknown.length) throw new ApiError('EARNING_FIELDS_INVALID', 400, { fields: unknown });
}

function listSql(scope: 'mine' | 'workspace'): string {
  return `
    select er.id::text as id, er.owner_id::text as "ownerId", au.display_name as "ownerName",
           er.period_start as "periodStart", er.period_end as "periodEnd",
           er.gross_amount::text as "grossAmount", er.tax_amount::text as "taxAmount",
           er.net_amount::text as "netAmount", er.currency, er.status, er.note,
           er.version, er.created_at as "createdAt", er.updated_at as "updatedAt"
      from public.earnings_record er
      join eb_security.member_directory au on au.id = er.owner_id
     where er.workspace_id = $1::uuid
       and (${scope === 'workspace' ? 'true' : 'er.owner_id = $2::uuid'})
     order by er.period_end desc, er.created_at desc, er.id desc`;
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const scope = new URL(request.url).searchParams.get('scope') === 'workspace' ? 'workspace' : 'mine';
    if (scope === 'workspace') requireRole(auth, workspaceId, ['admin']);
    const result = await query(listSql(scope), scope === 'workspace' ? [workspaceId] : [workspaceId, auth.userId]);
    return Response.json({ earnings: result.rows, scope }, { headers: { 'cache-control': 'private, no-store', vary: 'Cookie' } });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const body = await parseJson(request);
    allowedFields(body, ['ownerId', 'periodStart', 'periodEnd', 'grossAmount', 'taxAmount', 'currency', 'status', 'note']);
    const ownerId = requiredUuid(body.ownerId, 'EARNING_OWNER_INVALID');
    const periodStart = requiredDate(body.periodStart, 'EARNING_PERIOD_START_INVALID');
    const periodEnd = requiredDate(body.periodEnd, 'EARNING_PERIOD_END_INVALID');
    if (periodEnd < periodStart) throw new ApiError('EARNING_PERIOD_INVALID', 400);
    const grossAmount = amount(body.grossAmount, 'EARNING_GROSS_INVALID');
    const taxAmount = amount(body.taxAmount ?? '0', 'EARNING_TAX_INVALID');
    if (Number(taxAmount) > Number(grossAmount)) throw new ApiError('EARNING_TAX_INVALID', 400);
    const currency = typeof body.currency === 'string' ? body.currency.trim().toUpperCase() : 'TRY';
    if (!/^[A-Z]{3}$/u.test(currency)) throw new ApiError('EARNING_CURRENCY_INVALID', 400);
    const nextStatus = body.status === undefined ? 'pending' : status(body.status);
    const result = await withTransaction(async (client) => {
      const member = await client.query(
        `select 1 from workspace_membership where workspace_id = $1::uuid and user_id = $2::uuid and membership_status = 'active'`,
        [workspaceId, ownerId],
      );
      if (!member.rows[0]) throw new ApiError('EARNING_OWNER_NOT_MEMBER', 400);
      const id = randomUUID();
      const inserted = await client.query(
        `insert into public.earnings_record
          (id, workspace_id, owner_id, period_start, period_end, gross_amount, tax_amount, net_amount, currency, status, note)
         values ($1::uuid, $2::uuid, $3::uuid, $4::date, $5::date, $6::numeric, $7::numeric, $6::numeric - $7::numeric, $8, $9, $10)
         returning id::text as id, owner_id::text as "ownerId", period_start as "periodStart", period_end as "periodEnd",
                   gross_amount::text as "grossAmount", tax_amount::text as "taxAmount", net_amount::text as "netAmount",
                   currency, status, note, version, created_at as "createdAt", updated_at as "updatedAt"`,
        [id, workspaceId, ownerId, periodStart, periodEnd, grossAmount, taxAmount, currency, nextStatus, note(body.note)],
      );
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'earning.created', 'earnings_record', $3::uuid, true, 'WORKSPACE_ADMIN', $4::text[], $5, null, 1, null, $6::jsonb)`,
        [workspaceId, auth.userId, id, ['ownerId', 'periodStart', 'periodEnd', 'grossAmount', 'taxAmount', 'netAmount', 'currency', 'status', 'note'], correlationId(request), JSON.stringify({ ownerId, periodStart, periodEnd, grossAmount, taxAmount, currency, status: nextStatus })],
      );
      return inserted.rows[0];
    });
    return Response.json({ earning: result }, { status: 201 });
  });
}
