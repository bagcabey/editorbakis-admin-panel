import { randomUUID } from 'node:crypto';
import { errorResponse, parseJson, requireAuth, workspaceIdOf } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { encryptText, decryptText } from '../../../../../data-crypto.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

async function ownerCheck(cohortId: string, userId: string, workspaceId: string): Promise<void> {
  const result = await query('select 1 from cohort where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid', [cohortId, workspaceId, userId]);
  if (!result.rows[0]) throw new Error('WORKSHOP_OWNER_REQUIRED');
}

export async function GET(request: Request, context: Context) {
  try {
    const auth = await requireAuth(request);
    const workspaceId = workspaceIdOf(auth);
    const { cohortId } = await context.params;
    await ownerCheck(cohortId, auth.userId, workspaceId);
    const result = await query<{ id: string; opaque_ref: string; display_name_ciphertext: Buffer; guardian_ref: string | null; status: string }>('select id::text, opaque_ref, display_name_ciphertext, guardian_ref, status from student_record where cohort_id = $1::uuid order by created_at', [cohortId]);
    return Response.json({ students: result.rows.map((student) => ({ id: student.id, opaqueRef: student.opaque_ref, displayName: decryptText(student.display_name_ciphertext), guardianRef: student.guardian_ref, status: student.status })) });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    const auth = await requireAuth(request);
    const workspaceId = workspaceIdOf(auth);
    const { cohortId } = await context.params;
    await ownerCheck(cohortId, auth.userId, workspaceId);
    const body = await parseJson(request);
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (displayName.length < 2 || displayName.length > 160) return Response.json({ error: 'STUDENT_NAME_INVALID' }, { status: 400 });
    const result = await withTransaction(async (client) => {
      const student = await client.query<{ id: string; opaque_ref: string; status: string }>('insert into student_record (cohort_id, opaque_ref, display_name_ciphertext, guardian_ref) values ($1::uuid, $2, $3, $4) returning id::text, opaque_ref, status', [cohortId, randomUUID(), encryptText(displayName), typeof body.guardianRef === 'string' ? body.guardianRef.trim() : null]);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'student.created', 'student_record', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5)`, [workspaceId, auth.userId, student.rows[0]!.id, ['displayName', 'guardianRef'], request.headers.get('x-request-id') || crypto.randomUUID()]);
      return { id: student.rows[0]!.id, opaqueRef: student.rows[0]!.opaque_ref, displayName, status: student.rows[0]!.status };
    });
    return Response.json({ student: result }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

