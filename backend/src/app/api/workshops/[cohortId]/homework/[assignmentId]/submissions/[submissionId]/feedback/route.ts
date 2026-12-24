import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../../../../db.js';
import { assertAllowedFields, requestId, requireUuid } from '../../../../../../_shared.js';
import { audit, decryptedValue, encryptedValue, grantProjection, ownerProjection, requireWorkshopOwner, requireWorkshopRead, readsWorkshopDetail } from '../../../../../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string; assignmentId: string; submissionId: string }> };

type FeedbackRow = {
  id: string;
  submissionId: string;
  authorId: string;
  visibility: 'student_visible' | 'editor_private';
  bodyCiphertext: Buffer;
  createdAt: string;
  version: string;
  updatedAt: string;
};

const feedbackSelect = `select fe.id::text, fe.homework_submission_id::text as "submissionId", fe.author_id::text as "authorId",
  fe.visibility, fe.body_ciphertext as "bodyCiphertext", fe.created_at as "createdAt",
  fe.version::text as version, fe.updated_at as "updatedAt"
from feedback_entry fe
join homework_submission hs on hs.id = fe.homework_submission_id
join homework_assignment ha on ha.id = hs.homework_assignment_id
join weekly_plan wp on wp.id = ha.weekly_plan_id
where hs.id = $1::uuid and ha.id = $2::uuid and wp.cohort_id = $3::uuid`;

function project(row: FeedbackRow, detailed: boolean) {
  if (!detailed) return grantProjection({ id: row.id, submissionId: row.submissionId, visibility: row.visibility, createdAt: row.createdAt });
  return ownerProjection({ id: row.id, submissionId: row.submissionId, authorId: row.authorId, visibility: row.visibility, body: decryptedValue(row.bodyCiphertext), createdAt: row.createdAt, version: row.version, updatedAt: row.updatedAt });
}

async function assertSubmissionInCohort(assignmentId: string, submissionId: string, cohortId: string, workspaceId: string, userId: string) {
  const result = await query<{ planStatus: string; ownerId: string }>(
    `select wp.status as "planStatus", c.owner_id::text as "ownerId"
       from homework_submission hs join homework_assignment ha on ha.id = hs.homework_assignment_id join weekly_plan wp on wp.id = ha.weekly_plan_id join cohort c on c.id = wp.cohort_id
      where hs.id = $1::uuid and ha.id = $2::uuid and wp.cohort_id = $3::uuid and c.workspace_id = $4::uuid`,
    [submissionId, assignmentId, cohortId, workspaceId],
  );
  const row = result.rows[0];
  if (!row) throw new ApiError('SUBMISSION_NOT_FOUND', 404);
  if (row.ownerId !== userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
  if (row.planStatus === 'closed') throw new ApiError('WEEKLY_PLAN_CLOSED', 409);
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const assignmentId = requireUuid(params.assignmentId, 'HOMEWORK_ID_INVALID');
    const submissionId = requireUuid(params.submissionId, 'SUBMISSION_ID_INVALID');
    const access = await requireWorkshopRead(query, cohortId, workspaceId, auth.userId);
    const result = await query<FeedbackRow>(
      `${feedbackSelect} and ($4::boolean or fe.visibility = 'student_visible') order by fe.created_at, fe.id`,
      [submissionId, assignmentId, cohortId, readsWorkshopDetail(access)],
    );
    if (!result.rows.length) {
      const submission = await query<{ id: string }>(
        `select hs.id::text from homework_submission hs join homework_assignment ha on ha.id = hs.homework_assignment_id join weekly_plan wp on wp.id = ha.weekly_plan_id where hs.id = $1::uuid and ha.id = $2::uuid and wp.cohort_id = $3::uuid`,
        [submissionId, assignmentId, cohortId],
      );
      if (!submission.rows[0]) throw new ApiError('SUBMISSION_NOT_FOUND', 404);
    }
    return Response.json({ feedback: result.rows.map((row) => project(row, readsWorkshopDetail(access))) });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const assignmentId = requireUuid(params.assignmentId, 'HOMEWORK_ID_INVALID');
    const submissionId = requireUuid(params.submissionId, 'SUBMISSION_ID_INVALID');
    await requireWorkshopOwner(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['id', 'body', 'visibility']);
    const feedbackId = body.id === undefined ? crypto.randomUUID() : requireUuid(body.id, 'FEEDBACK_ID_INVALID');
    const text = encryptedValue(body.body, 'feedback', 20_000);
    if (!text) throw new ApiError('FEEDBACK_BODY_INVALID', 400);
    const visibility = body.visibility === 'student_visible' || body.visibility === 'editor_private' ? body.visibility : null;
    if (!visibility) throw new ApiError('FEEDBACK_VISIBILITY_INVALID', 400);
    await assertSubmissionInCohort(assignmentId, submissionId, cohortId, workspaceId, auth.userId);
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ? `feedback:${submissionId}:${idempotency}` : requestId(request);
    const result = await withTransaction(async (client) => {
      if (idempotency) await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [idempotency]);
      const replay = await client.query<{ resource_id: string | null }>(
        `select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'workshop.homework.feedback.created')::text as resource_id`,
        [workspaceId, auth.userId, correlation],
      );
      const replayId = replay.rows[0]?.resource_id;
      if (replayId) {
        const replayed = await client.query<FeedbackRow>(feedbackSelect, [submissionId, assignmentId, cohortId]);
        const row = replayed.rows.find((item) => item.id === replayId);
        if (row) return { row, replayed: true };
      }
      const inserted = await client.query<{ id: string }>(
        `insert into feedback_entry (id, homework_submission_id, author_id, visibility, body_ciphertext)
         values ($1::uuid, $2::uuid, $3::uuid, $4, $5) returning id::text`,
        [feedbackId, submissionId, auth.userId, visibility, text],
      );
      await audit(client, workspaceId, auth.userId, 'workshop.homework.feedback.created', 'feedback_entry', inserted.rows[0]!.id, ['submissionId', 'visibility'], correlation);
      const loaded = await client.query<FeedbackRow>(feedbackSelect, [submissionId, assignmentId, cohortId]);
      const row = loaded.rows.find((item) => item.id === inserted.rows[0]!.id);
      if (!row) throw new ApiError('FEEDBACK_NOT_FOUND', 500);
      return { row, replayed: false };
    });
    return Response.json({ feedback: project(result.row, true) }, { status: result.replayed ? 200 : 201, ...(result.replayed ? { headers: { 'idempotent-replay': 'true' } } : {}) });
  });
}

