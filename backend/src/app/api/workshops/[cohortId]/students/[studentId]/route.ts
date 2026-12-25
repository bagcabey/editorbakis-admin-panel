import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../db.js';
import { decryptText, encryptText } from '../../../../../../data-crypto.js';
import { assertAllowedFields, assertWorkshopNotArchived, requestId, requireUuid, requireVersion } from '../../../_shared.js';
import { requireWorkshopWrite } from '../../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string; studentId: string }> };

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const studentId = requireUuid(params.studentId, 'STUDENT_ID_INVALID');
    const visibleCohort = await query<{ id: string }>(
      `select id from eb_security.workspace_workshop_summary where id = $1::text`,
      [cohortId],
    );
    const result = await query<{ id: string; opaque_ref: string; display_name_ciphertext: Buffer; guardian_ref: string | null; status: string; version: string }>(`select id::text, opaque_ref, display_name_ciphertext, guardian_ref, status, version from eb_security.student_owner_detail where id = $1::uuid and cohort_id = $2::uuid`, [studentId, cohortId]);
    const student = result.rows[0];
    if (!student) {
      if (visibleCohort.rows[0]) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      throw new ApiError('STUDENT_NOT_FOUND', 404);
    }
    return Response.json({ student: { id: student.id, opaqueRef: student.opaque_ref, displayName: decryptText(student.display_name_ciphertext), guardianRef: student.guardian_ref, status: student.status, version: student.version } });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const studentId = requireUuid(params.studentId, 'STUDENT_ID_INVALID');
    await requireWorkshopWrite(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['displayName', 'guardianRef', 'status', 'version']);
    const version = requireVersion(body.version);
    if (body.status !== undefined && !['active', 'paused', 'withdrawn', 'completed'].includes(String(body.status))) throw new ApiError('STUDENT_STATUS_INVALID', 400);
    const result = await withTransaction(async (client) => {
      const owner = await client.query<{ owner_id: string; status: string }>('select c.owner_id::text, c.status::text as status from eb_security.student_workshop_safe sr join cohort c on c.id = sr.cohort_id where sr.id = $1::uuid and sr.cohort_id = $2::uuid and c.workspace_id = $3::uuid', [studentId, cohortId, workspaceId]);
      if (!owner.rows[0]) throw new ApiError('STUDENT_NOT_FOUND', 404);
      if (owner.rows[0].owner_id !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      assertWorkshopNotArchived(owner.rows[0].status);
      const displayName = typeof body.displayName === 'string' && body.displayName.trim() ? encryptText(body.displayName.trim()) : null;
      // Veli bilgisi temel tablodan okunamaz; bu yüzden yalnız gönderilen sütunlar yazılır.
      const values: unknown[] = [studentId, cohortId, version];
      const assignments: string[] = [];
      const changedFields: string[] = [];
      const assign = (column: string, field: string, value: unknown) => {
        values.push(value);
        assignments.push(`${column} = $${values.length}`);
        changedFields.push(field);
      };
      if (displayName) assign('display_name_ciphertext', 'displayName', displayName);
      if (body.guardianRef !== undefined) assign('guardian_ref', 'guardianRef', typeof body.guardianRef === 'string' ? body.guardianRef.trim() || null : null);
      if (typeof body.status === 'string') assign('status', 'status', body.status);
      if (assignments.length === 0) throw new ApiError('NO_CHANGES', 400);
      const updated = await client.query(`update student_record set ${assignments.join(', ')} where id = $1::uuid and cohort_id = $2::uuid and xmin::text = $3 returning id::text, opaque_ref, status, xmin::text as version`, values);
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'student.updated', 'student_record', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, studentId, changedFields, requestId(request)]);
      return updated.rows[0];
    });
    return Response.json({ student: result });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const studentId = requireUuid(params.studentId, 'STUDENT_ID_INVALID');
    await requireWorkshopWrite(query, cohortId, workspaceId, auth.userId);
    const version = requireVersion(new URL(request.url).searchParams.get('version') ?? request.headers.get('if-match')?.replace(/^W\/?"|"$/g, ''));
    const updated = await withTransaction(async (client) => {
      const owner = await client.query<{ owner_id: string; status: string }>('select c.owner_id::text, c.status::text as status from eb_security.student_workshop_safe sr join cohort c on c.id = sr.cohort_id where sr.id = $1::uuid and sr.cohort_id = $2::uuid and c.workspace_id = $3::uuid', [studentId, cohortId, workspaceId]);
      if (!owner.rows[0]) throw new ApiError('STUDENT_NOT_FOUND_OR_VERSION_CONFLICT', 409);
      if (owner.rows[0].owner_id !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      assertWorkshopNotArchived(owner.rows[0].status);
      const result = await client.query(`update student_record sr set status = 'withdrawn' from cohort c where sr.id = $1::uuid and sr.cohort_id = $2::uuid and c.id = sr.cohort_id and c.workspace_id = $3::uuid and c.owner_id = $4::uuid and sr.xmin::text = $5 returning sr.id::text, sr.status, sr.xmin::text as version`, [studentId, cohortId, workspaceId, auth.userId, version]);
      if (result.rowCount !== 1) throw new ApiError('STUDENT_NOT_FOUND_OR_VERSION_CONFLICT', 409);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'student.withdrawn', 'student_record', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, studentId, ['status'], requestId(request)]);
      return result.rows[0];
    });
    return Response.json({ student: updated });
  });
}
