import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../../../db.js';
import { assertAllowedFields, requestId, requireUuid, requireVersion } from '../../../../../_shared.js';
import { audit, decryptedValue, encryptedValue, grantProjection, ownerProjection, requireSubmissionFileReady, requireWorkshopOwner, requireWorkshopRead, readsWorkshopDetail } from '../../../../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string; assignmentId: string; submissionId: string }> };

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

const selectSubmission = `select hs.id::text,
  hs.homework_assignment_id::text as "assignmentId", hs.attempt_number as "attemptNumber",
  hs.submitted_at as "submittedAt", hs.file_version_id::text as "fileVersionId",
  hs.text_ciphertext as "textCiphertext", hs.status, hs.version::text as version,
  hs.updated_at as "updatedAt"
from homework_submission hs join homework_assignment ha on ha.id = hs.homework_assignment_id
join weekly_plan wp on wp.id = ha.weekly_plan_id
where hs.id = $1::uuid and ha.id = $2::uuid and wp.cohort_id = $3::uuid`;

function project(row: SubmissionRow, detailed: boolean) {
  if (!detailed) {
    return grantProjection({ id: row.id, assignmentId: row.assignmentId, attemptNumber: row.attemptNumber, submittedAt: row.submittedAt, status: row.status, updatedAt: row.updatedAt });
  }
  return ownerProjection({ id: row.id, assignmentId: row.assignmentId, attemptNumber: row.attemptNumber, submittedAt: row.submittedAt, fileVersionId: row.fileVersionId, text: decryptedValue(row.textCiphertext), status: row.status, version: row.version, updatedAt: row.updatedAt });
}

async function loadSubmission(cohortId: string, assignmentId: string, submissionId: string): Promise<SubmissionRow | null> {
  const result = await query<SubmissionRow>(selectSubmission, [submissionId, assignmentId, cohortId]);
  return result.rows[0] ?? null;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const assignmentId = requireUuid(params.assignmentId, 'HOMEWORK_ID_INVALID');
    const submissionId = requireUuid(params.submissionId, 'SUBMISSION_ID_INVALID');
    const access = await requireWorkshopRead(query, cohortId, workspaceId, auth.userId);
    const submission = await loadSubmission(cohortId, assignmentId, submissionId);
    if (!submission) throw new ApiError('SUBMISSION_NOT_FOUND', 404);
    return Response.json({ submission: project(submission, readsWorkshopDetail(access)) });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const assignmentId = requireUuid(params.assignmentId, 'HOMEWORK_ID_INVALID');
    const submissionId = requireUuid(params.submissionId, 'SUBMISSION_ID_INVALID');
    await requireWorkshopOwner(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['text', 'fileVersionId', 'status', 'version']);
    const version = requireVersion(body.version);
    const hasText = Object.prototype.hasOwnProperty.call(body, 'text');
    const hasFile = Object.prototype.hasOwnProperty.call(body, 'fileVersionId');
    const text = hasText ? encryptedValue(body.text, 'text', 100_000) : null;
    const fileVersionId = hasFile
      ? (body.fileVersionId === null || body.fileVersionId === '' ? null : requireUuid(body.fileVersionId, 'FILE_VERSION_ID_INVALID'))
      : null;
    const status = body.status === undefined ? null : typeof body.status === 'string' ? body.status : '';
    if (status !== null && !['submitted', 'in_review', 'feedback_ready', 'returned'].includes(status)) throw new ApiError('SUBMISSION_STATUS_INVALID', 400);
    const result = await withTransaction(async (client) => {
      const current = await client.query<{ planStatus: string; ownerId: string; textPresent: boolean; fileVersionId: string | null }>(
        `select wp.status as "planStatus", c.owner_id::text as "ownerId", hs.text_ciphertext is not null as "textPresent", hs.file_version_id::text as "fileVersionId"
           from homework_submission hs join homework_assignment ha on ha.id = hs.homework_assignment_id join weekly_plan wp on wp.id = ha.weekly_plan_id join cohort c on c.id = wp.cohort_id
          where hs.id = $1::uuid and ha.id = $2::uuid and wp.cohort_id = $3::uuid and c.workspace_id = $4::uuid`,
        [submissionId, assignmentId, cohortId, workspaceId],
      );
      if (!current.rows[0]) throw new ApiError('SUBMISSION_NOT_FOUND', 404);
      if (current.rows[0].ownerId !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      if (current.rows[0].planStatus === 'closed') throw new ApiError('WEEKLY_PLAN_CLOSED', 409);
      if (hasFile && fileVersionId) await requireSubmissionFileReady(client, fileVersionId, workspaceId);
      if (hasText && !text && !hasFile && !current.rows[0].fileVersionId) throw new ApiError('SUBMISSION_CONTENT_REQUIRED', 400);
      if (hasFile && !fileVersionId && !hasText && !current.rows[0].textPresent) throw new ApiError('SUBMISSION_CONTENT_REQUIRED', 400);
      const updated = await client.query(
        `update homework_submission set
           text_ciphertext = case when $1::boolean then $2 else text_ciphertext end,
           file_version_id = case when $3::boolean then $4::uuid else file_version_id end,
           status = coalesce($5, status), version = version + 1, updated_at = now()
         where id = $6::uuid and homework_assignment_id = $7::uuid and version::text = $8
         returning id::text`,
        [hasText, text, hasFile, fileVersionId, status, submissionId, assignmentId, version],
      );
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await audit(client, workspaceId, auth.userId, 'workshop.homework.submission.updated', 'homework_submission', submissionId, ['text', 'fileVersionId', 'status'], requestId(request));
      return updated.rows[0]!.id as string;
    });
    const submission = await loadSubmission(cohortId, assignmentId, result);
    if (!submission) throw new ApiError('SUBMISSION_NOT_FOUND', 404);
    return Response.json({ submission: project(submission, true) });
  });
}

