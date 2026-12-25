import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../../db.js';
import { assertAllowedFields, requestId, requireUuid } from '../../../../_shared.js';
import { audit, decryptedValue, encryptedValue, grantProjection, ownerProjection, requireSubmissionFileReady, requireWorkshopOwner, requireWorkshopRead, readsWorkshopDetail } from '../../../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string; assignmentId: string }> };

type SubmissionRow = {
  id: string;
  assignmentId: string;
  attemptNumber: number;
  submittedAt: string;
  fileVersionId: string | null;
  textCiphertext: Buffer | null;
  status: string;
  version: string;
  updatedAt: string;
};

const submissionSelect = `select hs.id::text,
  hs.homework_assignment_id::text as "assignmentId", hs.attempt_number as "attemptNumber",
  hs.submitted_at as "submittedAt", hs.file_version_id::text as "fileVersionId",
  hs.text_ciphertext as "textCiphertext", hs.status, hs.version::text as version,
  hs.updated_at as "updatedAt"
from homework_submission hs
join homework_assignment ha on ha.id = hs.homework_assignment_id
join weekly_plan wp on wp.id = ha.weekly_plan_id
where hs.id = $1::uuid and ha.id = $2::uuid and wp.cohort_id = $3::uuid`;

function project(row: SubmissionRow, detailed: boolean) {
  if (!detailed) {
    return grantProjection({
      id: row.id,
      assignmentId: row.assignmentId,
      attemptNumber: row.attemptNumber,
      submittedAt: row.submittedAt,
      status: row.status,
      updatedAt: row.updatedAt,
    });
  }
  return ownerProjection({
    id: row.id,
    assignmentId: row.assignmentId,
    attemptNumber: row.attemptNumber,
    submittedAt: row.submittedAt,
    fileVersionId: row.fileVersionId,
    text: decryptedValue(row.textCiphertext),
    status: row.status,
    version: row.version,
    updatedAt: row.updatedAt,
  });
}

async function loadSubmission(cohortId: string, assignmentId: string, submissionId: string): Promise<SubmissionRow | null> {
  const result = await query<SubmissionRow>(submissionSelect, [submissionId, assignmentId, cohortId]);
  return result.rows[0] ?? null;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const assignmentId = requireUuid(params.assignmentId, 'HOMEWORK_ID_INVALID');
    const access = await requireWorkshopRead(query, cohortId, workspaceId, auth.userId);
    const assignment = await query<{ id: string }>(
      `select ha.id::text from homework_assignment ha join weekly_plan wp on wp.id = ha.weekly_plan_id where ha.id = $1::uuid and wp.cohort_id = $2::uuid`,
      [assignmentId, cohortId],
    );
    if (!assignment.rows[0]) throw new ApiError('HOMEWORK_NOT_FOUND', 404);
    const result = await query<SubmissionRow>(
      `${submissionSelect.replace('where hs.id = $1::uuid and ha.id = $2::uuid and wp.cohort_id = $3::uuid', 'where ha.id = $1::uuid and wp.cohort_id = $2::uuid')} order by hs.attempt_number desc, hs.submitted_at desc`,
      [assignmentId, cohortId],
    );
    return Response.json({ submissions: result.rows.map((row) => project(row, readsWorkshopDetail(access))) });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const assignmentId = requireUuid(params.assignmentId, 'HOMEWORK_ID_INVALID');
    await requireWorkshopOwner(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['id', 'text', 'fileVersionId']);
    const text = encryptedValue(body.text, 'text', 100_000);
    const fileVersionId = body.fileVersionId === undefined || body.fileVersionId === null || body.fileVersionId === ''
      ? null
      : requireUuid(body.fileVersionId, 'FILE_VERSION_ID_INVALID');
    if (!text && !fileVersionId) throw new ApiError('SUBMISSION_CONTENT_REQUIRED', 400);
    const submissionId = body.id === undefined ? crypto.randomUUID() : requireUuid(body.id, 'SUBMISSION_ID_INVALID');
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ? `submission:${assignmentId}:${idempotency}` : requestId(request);

    const result = await withTransaction(async (client) => {
      const assignment = await client.query<{ id: string; planStatus: string; ownerId: string }>(
        `select ha.id::text, wp.status as "planStatus", c.owner_id::text as "ownerId"
           from homework_assignment ha join weekly_plan wp on wp.id = ha.weekly_plan_id join cohort c on c.id = wp.cohort_id
          where ha.id = $1::uuid and wp.cohort_id = $2::uuid and c.workspace_id = $3::uuid`,
        [assignmentId, cohortId, workspaceId],
      );
      if (!assignment.rows[0]) throw new ApiError('HOMEWORK_NOT_FOUND', 404);
      if (assignment.rows[0].ownerId !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      if (assignment.rows[0].planStatus === 'closed') throw new ApiError('WEEKLY_PLAN_CLOSED', 409);
      if (fileVersionId) await requireSubmissionFileReady(client, fileVersionId, workspaceId);
      if (idempotency) await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [idempotency]);
      const replay = await client.query<{ resource_id: string | null }>(
        `select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'workshop.homework.submission.created')::text as resource_id`,
        [workspaceId, auth.userId, correlation],
      );
      const replayId = replay.rows[0]?.resource_id;
      if (replayId) {
        const replayed = await client.query<SubmissionRow>(submissionSelect, [replayId, assignmentId, cohortId]);
        if (replayed.rows[0]) return { row: replayed.rows[0], replayed: true };
      }
      const attempt = await client.query<{ nextAttempt: number }>(
        `select coalesce(max(attempt_number), 0) + 1 as "nextAttempt" from homework_submission where homework_assignment_id = $1::uuid`,
        [assignmentId],
      );
      const inserted = await client.query<{ id: string }>(
        `insert into homework_submission (id, homework_assignment_id, attempt_number, file_version_id, text_ciphertext, status)
         values ($1::uuid, $2::uuid, $3, $4::uuid, $5, 'submitted') returning id::text`,
        [submissionId, assignmentId, attempt.rows[0]!.nextAttempt, fileVersionId, text],
      );
      await audit(client, workspaceId, auth.userId, 'workshop.homework.submission.created', 'homework_submission', inserted.rows[0]!.id, ['assignmentId', 'attemptNumber', 'fileVersionId'], correlation);
      const loaded = await client.query<SubmissionRow>(submissionSelect, [inserted.rows[0]!.id, assignmentId, cohortId]);
      return { row: loaded.rows[0]!, replayed: false };
    });
    return Response.json({ submission: project(result.row, true) }, { status: result.replayed ? 200 : 201, ...(result.replayed ? { headers: { 'idempotent-replay': 'true' } } : {}) });
  });
}

