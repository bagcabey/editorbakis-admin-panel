import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields, requestId, requireUuid } from '../../_shared.js';
import { audit, grantProjection, ownerProjection, optionalIsoDate, requireWorkshopOwner, requireWorkshopSensitive, readsWorkshopDetail } from '../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

const purposes = new Set(['education', 'guardian_contact', 'observation_report', 'recording_share', 'image_audio']);
const writableStates = new Set(['valid', 'missing']);

type ConsentRow = {
  id: string;
  studentId: string;
  studentOpaqueRef: string;
  purpose: string;
  state: string;
  retainUntil: string | null;
  policyVersion: string;
  recordedAt: string;
  recordedBy: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  version: string;
  updatedAt: string;
};

function project(row: ConsentRow, detailed: boolean) {
  const base = {
    studentOpaqueRef: row.studentOpaqueRef,
    purpose: row.purpose,
    state: row.state,
    retainUntil: row.retainUntil,
    policyVersion: row.policyVersion,
    recordedAt: row.recordedAt,
  };
  return detailed
    ? ownerProjection({
        id: row.id,
        studentId: row.studentId,
        ...base,
        recordedBy: row.recordedBy,
        revokedAt: row.revokedAt,
        revokedBy: row.revokedBy,
        version: row.version,
        updatedAt: row.updatedAt,
      })
    : grantProjection(base);
}

function consentSelect(): string {
  return `select cr.id::text, cr.student_id::text as "studentId", sr.opaque_ref as "studentOpaqueRef",
                 cr.purpose, cr.state, cr.retain_until as "retainUntil", cr.policy_version as "policyVersion",
                 cr.recorded_at as "recordedAt", cr.recorded_by::text as "recordedBy",
                 cr.revoked_at as "revokedAt", cr.revoked_by::text as "revokedBy",
                 cr.version::text as version, cr.updated_at as "updatedAt"
            from consent_record cr
            join eb_security.student_workshop_safe sr on sr.id = cr.student_id
            join cohort c on c.id = sr.cohort_id
           where c.id = $1::uuid and c.workspace_id = $2::uuid
             and ($3::uuid is null or sr.id = $3::uuid)
           order by sr.created_at, cr.purpose`;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const access = await requireWorkshopSensitive(query, cohortId, workspaceId, auth.userId);
    const studentValue = new URL(request.url).searchParams.get('studentId');
    const studentId = studentValue ? requireUuid(studentValue, 'STUDENT_ID_INVALID') : null;
    const result = await query<ConsentRow>(consentSelect(), [cohortId, workspaceId, studentId]);
    return Response.json({
      consents: result.rows.map((row) => project(row, readsWorkshopDetail(access))),
      projection: readsWorkshopDetail(access) ? 'owner_detail' : 'grant_summary',
    });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    await requireWorkshopOwner(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['id', 'studentId', 'purpose', 'state', 'retainUntil', 'policyVersion']);
    const studentId = requireUuid(body.studentId, 'STUDENT_ID_INVALID');
    const purpose = typeof body.purpose === 'string' ? body.purpose : '';
    if (!purposes.has(purpose)) throw new ApiError('CONSENT_PURPOSE_INVALID', 400);
    const state = body.state === undefined ? 'valid' : typeof body.state === 'string' ? body.state : '';
    if (!writableStates.has(state)) throw new ApiError('CONSENT_STATE_INVALID', 400);
    const policyVersion = typeof body.policyVersion === 'string' ? body.policyVersion.trim() : '';
    if (policyVersion.length < 1 || policyVersion.length > 80) throw new ApiError('CONSENT_POLICY_VERSION_INVALID', 400);
    const retainUntil = optionalIsoDate(body.retainUntil, 'retainUntil');
    const consentId = body.id === undefined ? crypto.randomUUID() : requireUuid(body.id, 'CONSENT_ID_INVALID');
    const correlation = requestId(request);

    const result = await withTransaction(async (client) => {
      const student = await client.query<{ id: string }>(
        `select sr.id::text
           from eb_security.student_workshop_safe sr
           join cohort c on c.id = sr.cohort_id
          where sr.id = $1::uuid and c.id = $2::uuid and c.workspace_id = $3::uuid
            and c.owner_id = $4::uuid and sr.status <> 'withdrawn'`,
        [studentId, cohortId, workspaceId, auth.userId],
      );
      if (!student.rows[0]) throw new ApiError('STUDENT_NOT_FOUND', 404);
      const existing = await client.query<{ id: string }>(
        `select id::text from consent_record where student_id = $1::uuid and purpose = $2`,
        [studentId, purpose],
      );
      if (existing.rows[0]) throw new ApiError('CONSENT_ALREADY_EXISTS', 409);
      const inserted = await client.query<{ id: string }>(
        `insert into consent_record
           (id, student_id, purpose, state, retain_until, policy_version, recorded_by)
         values ($1::uuid, $2::uuid, $3, $4, $5::timestamptz, $6, $7::uuid)
         returning id::text`,
        [consentId, studentId, purpose, state, retainUntil, policyVersion, auth.userId],
      );
      await audit(client, workspaceId, auth.userId, 'workshop.consent.created', 'consent_record', inserted.rows[0]!.id, ['studentId', 'purpose', 'state', 'policyVersion', 'retainUntil'], correlation);
      const loaded = await client.query<ConsentRow>(consentSelect().replace('and ($3::uuid is null or sr.id = $3::uuid)', 'and sr.id = $3::uuid'), [cohortId, workspaceId, studentId]);
      if (!loaded.rows[0]) throw new ApiError('CONSENT_NOT_FOUND', 500);
      return loaded.rows[0];
    });
    return Response.json({ consent: project(result, true) }, { status: 201 });
  });
}
