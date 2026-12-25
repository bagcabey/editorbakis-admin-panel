import { randomUUID } from 'node:crypto';
import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';

export const dynamic = 'force-dynamic';

const DATE = /^\d{4}-\d{2}-\d{2}$/u;

function requiredDate(value: unknown, code: string): string {
  if (typeof value !== 'string' || !DATE.test(value)) throw new ApiError(code, 400);
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new ApiError(code, 400);
  return value;
}

function requiredReason(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length < 2 || value.trim().length > 1_000) throw new ApiError('LEAVE_REASON_INVALID', 400);
  return value.trim();
}

function listSql(scope: 'mine' | 'workspace'): string {
  return `
    select lr.id::text as id, lr.owner_id::text as "ownerId", au.display_name as "ownerName",
           lr.starts_on as "startsOn", lr.ends_on as "endsOn", lr.reason, lr.status,
           lr.reviewed_by::text as "reviewedBy", lr.reviewed_at as "reviewedAt",
           lr.reviewer_note as "reviewerNote", lr.version, lr.created_at as "createdAt", lr.updated_at as "updatedAt"
      from public.editor_leave_request lr
      join eb_security.member_directory au on au.id = lr.owner_id
     where lr.workspace_id = $1::uuid
       and (${scope === 'workspace' ? 'true' : 'lr.owner_id = $2::uuid'})
     order by lr.starts_on desc, lr.created_at desc, lr.id desc`;
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const scope = new URL(request.url).searchParams.get('scope') === 'workspace' ? 'workspace' : 'mine';
    if (scope === 'workspace') requireRole(auth, workspaceId, ['admin']);
    const result = await query(listSql(scope), scope === 'workspace' ? [workspaceId] : [workspaceId, auth.userId]);
    return Response.json({ leaveRequests: result.rows, scope }, { headers: { 'cache-control': 'private, no-store', vary: 'Cookie' } });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const body = await parseJson(request);
    const unknown = Object.keys(body).filter((field) => !['startsOn', 'endsOn', 'reason'].includes(field));
    if (unknown.length) throw new ApiError('LEAVE_FIELDS_INVALID', 400, { fields: unknown });
    const startsOn = requiredDate(body.startsOn, 'LEAVE_START_INVALID');
    const endsOn = requiredDate(body.endsOn, 'LEAVE_END_INVALID');
    if (endsOn < startsOn) throw new ApiError('LEAVE_DATE_RANGE_INVALID', 400);
    const reason = requiredReason(body.reason);
    const result = await withTransaction(async (client) => {
      await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`leave:${workspaceId}:${auth.userId}`]);
      const overlap = await client.query(
        `select id::text from public.editor_leave_request
          where workspace_id = $1::uuid and owner_id = $2::uuid
            and status in ('pending', 'approved')
            and starts_on <= $4::date and ends_on >= $3::date
          limit 1`,
        [workspaceId, auth.userId, startsOn, endsOn],
      );
      if (overlap.rows[0]) throw new ApiError('LEAVE_DATE_CONFLICT', 409);
      const id = randomUUID();
      const inserted = await client.query(
        `insert into public.editor_leave_request (id, workspace_id, owner_id, starts_on, ends_on, reason)
         values ($1::uuid, $2::uuid, $3::uuid, $4::date, $5::date, $6)
         returning id::text as id, owner_id::text as "ownerId", starts_on as "startsOn", ends_on as "endsOn",
                   reason, status, reviewed_by::text as "reviewedBy", reviewed_at as "reviewedAt",
                   reviewer_note as "reviewerNote", version, created_at as "createdAt", updated_at as "updatedAt"`,
        [id, workspaceId, auth.userId, startsOn, endsOn, reason],
      );
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'leave.requested', 'editor_leave_request', $3::uuid, true, 'LEAVE_OWNER', $4::text[], $5, null, 1, null, $6::jsonb)`,
        [workspaceId, auth.userId, id, ['startsOn', 'endsOn', 'reason', 'status'], correlationId(request), JSON.stringify({ startsOn, endsOn, status: 'pending' })],
      );
      return inserted.rows[0];
    });
    return Response.json({ leaveRequest: result }, { status: 201 });
  });
}
