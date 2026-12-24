import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../../db.js';
import { assertAllowedFields, requestId, requireUuid, requireVersion } from '../../../../_shared.js';
import { audit, grantProjection, ownerProjection, optionalIsoDate, requireWorkshopOwner, requireWorkshopSensitive, readsWorkshopDetail } from '../../../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string; studentId: string; purpose: string }> };

const purposes = new Set(['education', 'guardian_contact', 'observation_report', 'recording_share', 'image_audio']);
const writableStates = new Set(['valid', 'missing', 'expired']);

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

const selectConsent = `select cr.id::text, cr.student_id::text as "studentId", sr.opaque_ref as "studentOpaqueRef",
  cr.purpose, cr.state, cr.retain_until as "retainUntil", cr.policy_version as "policyVersion",
  cr.recorded_at as "recordedAt", cr.recorded_by::text as "recordedBy", cr.revoked_at as "revokedAt",
  cr.revoked_by::text as "revokedBy", cr.version::text as version, cr.updated_at as "updatedAt"
from consent_record cr join eb_security.student_workshop_safe sr on sr.id = cr.student_id join cohort c on c.id = sr.cohort_id
where cr.student_id = $1::uuid and cr.purpose = $2 and c.id = $3::uuid and c.workspace_id = $4::uuid`;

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
    ? ownerProjection({ id: row.id, studentId: row.studentId, ...base, recordedBy: row.recordedBy, revokedAt: row.revokedAt, revokedBy: row.revokedBy, version: row.version, updatedAt: row.updatedAt })
    : grantProjection(base);
}

async function load(requestContext: { cohortId: string; studentId: string; purpose: string }, workspaceId: string): Promise<ConsentRow | null> {
  const result = await query<ConsentRow>(selectConsent, [requestContext.studentId, requestContext.purpose, requestContext.cohortId, workspaceId]);
  return result.rows[0] ?? null;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const studentId = requireUuid(params.studentId, 'STUDENT_ID_INVALID');
    const purpose = decodeURIComponent(params.purpose);
    if (!purposes.has(purpose)) throw new ApiError('CONSENT_PURPOSE_INVALID', 400);
    const access = await requireWorkshopSensitive(query, cohortId, workspaceId, auth.userId);
    const row = await load({ cohortId, studentId, purpose }, workspaceId);
    if (!row) throw new ApiError('CONSENT_NOT_FOUND', 404);
    return Response.json({ consent: project(row, readsWorkshopDetail(access)) });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const studentId = requireUuid(params.studentId, 'STUDENT_ID_INVALID');
    const purpose = decodeURIComponent(params.purpose);
    if (!purposes.has(purpose)) throw new ApiError('CONSENT_PURPOSE_INVALID', 400);
    await requireWorkshopOwner(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['state', 'retainUntil', 'policyVersion', 'version']);
    const version = requireVersion(body.version);
    const state = typeof body.state === 'string' ? body.state : null;
    if (state !== null && !writableStates.has(state)) throw new ApiError('CONSENT_STATE_INVALID', 400);
    const policyVersion = body.policyVersion === undefined ? null : typeof body.policyVersion === 'string' ? body.policyVersion.trim() : '';
    if (policyVersion !== null && (policyVersion.length < 1 || policyVersion.length > 80)) throw new ApiError('CONSENT_POLICY_VERSION_INVALID', 400);
    const retainUntil = body.retainUntil === undefined ? null : optionalIsoDate(body.retainUntil, 'retainUntil');
    const result = await withTransaction(async (client) => {
      const current = await client.query<ConsentRow>(`${selectConsent} for update`, [studentId, purpose, cohortId, workspaceId]);
      if (!current.rows[0]) throw new ApiError('CONSENT_NOT_FOUND', 404);
      const updated = await client.query(
        `update consent_record
            set state = coalesce($1, state),
                retain_until = case when $2::boolean then $3::timestamptz else retain_until end,
                policy_version = coalesce($4, policy_version),
                version = version + 1,
                updated_at = now(),
                revoked_at = null,
                revoked_by = null
          where id = $5::uuid and version::text = $6
          returning id::text`,
        [state, body.retainUntil !== undefined, retainUntil, policyVersion, current.rows[0]!.id, version],
      );
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await audit(client, workspaceId, auth.userId, 'workshop.consent.updated', 'consent_record', current.rows[0]!.id, ['state', 'retainUntil', 'policyVersion'], requestId(request));
      const loaded = await client.query<ConsentRow>(selectConsent, [studentId, purpose, cohortId, workspaceId]);
      return loaded.rows[0]!;
    });
    return Response.json({ consent: project(result, true) });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const studentId = requireUuid(params.studentId, 'STUDENT_ID_INVALID');
    const purpose = decodeURIComponent(params.purpose);
    if (!purposes.has(purpose)) throw new ApiError('CONSENT_PURPOSE_INVALID', 400);
    await requireWorkshopOwner(query, cohortId, workspaceId, auth.userId);
    const version = requireVersion(new URL(request.url).searchParams.get('version') ?? request.headers.get('if-match')?.replace(/^W\/?"|"$/g, ''));
    const result = await withTransaction(async (client) => {
      const current = await client.query<ConsentRow>(`${selectConsent} for update`, [studentId, purpose, cohortId, workspaceId]);
      if (!current.rows[0]) throw new ApiError('CONSENT_NOT_FOUND', 404);
      const updated = await client.query(
        `update consent_record
            set state = 'withdrawn', revoked_at = now(), revoked_by = $1::uuid,
                version = version + 1, updated_at = now()
          where id = $2::uuid and version::text = $3
          returning id::text`,
        [auth.userId, current.rows[0]!.id, version],
      );
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await audit(client, workspaceId, auth.userId, 'workshop.consent.revoked', 'consent_record', current.rows[0]!.id, ['state', 'revokedAt', 'revokedBy'], requestId(request));
      const loaded = await client.query<ConsentRow>(selectConsent, [studentId, purpose, cohortId, workspaceId]);
      return loaded.rows[0]!;
    });
    return Response.json({ consent: project(result, true) });
  });
}
