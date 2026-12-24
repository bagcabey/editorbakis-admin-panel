import { randomUUID } from 'node:crypto';
import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { encryptText, decryptText } from '../../../../../data-crypto.js';
import { assertAllowedFields, assertWorkshopNotArchived, requestId, requireUuid } from '../../_shared.js';
import { requireWorkshopWrite, loadWorkshopAccess, readsWorkshopDetail } from '../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

async function cohortOwner(cohortId: string, workspaceId: string) {
  const result = await query<{ owner_id: string; title: string; kind: string; age_band: string | null; status: string }>('select c.owner_id::text, c.title, pt.kind, c.age_band, c.status::text as status from cohort c join program_template pt on pt.id = c.program_template_id where c.id = $1::uuid and c.workspace_id = $2::uuid', [cohortId, workspaceId]);
  return result.rows[0] ?? null;
}

async function throwWorkshopAccessError(cohortId: string): Promise<never> {
  const visibleCohort = await query<{ id: string }>(
    'select id from eb_security.workspace_workshop_summary where id = $1::text',
    [cohortId],
  );
  if (visibleCohort.rows[0]) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
  throw new ApiError('WORKSHOP_NOT_FOUND', 404);
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    if (!await cohortOwner(cohortId, workspaceId)) await throwWorkshopAccessError(cohortId);
    const access = await loadWorkshopAccess(query, cohortId, workspaceId, auth.userId);
    if (!access || !readsWorkshopDetail(access)) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
    const result = await query<{ id: string; opaque_ref: string; display_name_ciphertext: Buffer; guardian_ref: string | null; status: string; version: string; student_count: number }>('select id::text, opaque_ref, display_name_ciphertext, guardian_ref, status, version, count(*) filter (where status <> \'withdrawn\') over ()::int as student_count from eb_security.student_owner_detail where cohort_id = $1::uuid order by created_at', [cohortId]);
    return Response.json({
      students: result.rows.map((student) => ({ id: student.id, opaqueRef: student.opaque_ref, displayName: decryptText(student.display_name_ciphertext), guardianRef: student.guardian_ref, status: student.status, version: student.version })),
      studentCount: result.rows[0]?.student_count ?? 0,
    });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    await requireWorkshopWrite(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['id', 'displayName', 'guardianRef']);
    const cohort = await cohortOwner(cohortId, workspaceId) ?? await throwWorkshopAccessError(cohortId);
    if (cohort.owner_id !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
    assertWorkshopNotArchived(cohort.status);
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (displayName.length < 2 || displayName.length > 160) throw new ApiError('STUDENT_NAME_INVALID', 400);
    const guardianRef = typeof body.guardianRef === 'string' ? body.guardianRef.trim() : '';
    if (cohort.kind === 'child' && guardianRef.length < 1) throw new ApiError('CHILD_STUDENT_GUARDIAN_REQUIRED', 400);
    const studentId = body.id === undefined ? randomUUID() : requireUuid(body.id, 'STUDENT_ID_INVALID');
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ? `student:${cohortId}:${idempotency}` : requestId(request);
    const result = await withTransaction(async (client) => {
      if (idempotency) await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [idempotency]);
      const replay = await client.query<{ resource_id: string | null }>(`select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'student.created')::text as resource_id`, [workspaceId, auth.userId, correlation]);
      if (replay.rows[0]?.resource_id) {
        const sameCohortStudent = await client.query(
          'select id::text from eb_security.student_workshop_safe where id = $1::uuid and cohort_id = $2::uuid',
          [replay.rows[0].resource_id, cohortId],
        );
        if (sameCohortStudent.rows[0]) return { id: replay.rows[0].resource_id, replayed: true };
      }
      const existing = await client.query('select id::text from eb_security.student_workshop_safe where id = $1::uuid and cohort_id = $2::uuid', [studentId, cohortId]);
      if (existing.rows[0]) return { id: studentId, replayed: true };
      const student = await client.query<{ id: string; opaque_ref: string; status: string }>('insert into student_record (id, cohort_id, opaque_ref, display_name_ciphertext, guardian_ref) values ($1::uuid, $2::uuid, $3, $4, $5) returning id::text, opaque_ref, status', [studentId, cohortId, randomUUID(), encryptText(displayName), guardianRef || null]);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'student.created', 'student_record', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, studentId, ['displayName', 'guardianRef'], correlation]);
      return { id: student.rows[0]!.id, opaqueRef: student.rows[0]!.opaque_ref, displayName, status: student.rows[0]!.status, replayed: false };
    });
    return Response.json({ student: result }, { status: result.replayed ? 200 : 201, ...(result.replayed ? { headers: { 'idempotent-replay': 'true' } } : {}) });
  });
}
