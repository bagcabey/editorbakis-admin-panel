import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../../db.js';
import { assertAllowedFields, requestId, requireUuid, requireVersion } from '../../../_shared.js';
import { audit, decryptedValue, encryptedValue, grantProjection, ownerProjection, optionalIsoDate, requireWorkshopOwner, requireWorkshopRead, readsWorkshopDetail } from '../../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string; assignmentId: string }> };

type AssignmentRow = {
  id: string;
  weeklyPlanId: string;
  weekNumber: number;
  studentId: string;
  studentOpaqueRef: string;
  title: string;
  instructionsCiphertext: Buffer | null;
  dueAt: string | null;
  status: string;
  submissionCount: number;
  latestSubmissionStatus: string | null;
  feedbackReady: boolean;
  version: string;
  createdAt: string;
  updatedAt: string;
};

const assignmentSelect = `select ha.id::text,
  ha.weekly_plan_id::text as "weeklyPlanId", wp.week_number as "weekNumber",
  ha.student_id::text as "studentId", sr.opaque_ref as "studentOpaqueRef",
  ha.title, ha.instructions_ciphertext as "instructionsCiphertext", ha.due_at as "dueAt", ha.status,
  (select count(*)::int from homework_submission hs where hs.homework_assignment_id = ha.id) as "submissionCount",
  (select hs.status from homework_submission hs where hs.homework_assignment_id = ha.id order by hs.attempt_number desc, hs.submitted_at desc limit 1) as "latestSubmissionStatus",
  exists (select 1 from homework_submission hs join feedback_entry fe on fe.homework_submission_id = hs.id where hs.homework_assignment_id = ha.id and fe.visibility = 'student_visible') as "feedbackReady",
  ha.version::text as version, ha.created_at as "createdAt", ha.updated_at as "updatedAt"
from homework_assignment ha join weekly_plan wp on wp.id = ha.weekly_plan_id join eb_security.student_workshop_safe sr on sr.id = ha.student_id
where ha.id = $1::uuid and wp.cohort_id = $2::uuid`;

function project(row: AssignmentRow, detailed: boolean) {
  if (!detailed) {
    return grantProjection({
      id: row.id,
      weeklyPlanId: row.weeklyPlanId,
      weekNumber: row.weekNumber,
      title: row.title,
      dueAt: row.dueAt,
      status: row.status,
      submissionCount: row.submissionCount,
      latestSubmissionStatus: row.latestSubmissionStatus,
      feedbackReady: row.feedbackReady,
    });
  }
  return ownerProjection({
    id: row.id,
    weeklyPlanId: row.weeklyPlanId,
    weekNumber: row.weekNumber,
    studentId: row.studentId,
    studentOpaqueRef: row.studentOpaqueRef,
    title: row.title,
    instructions: decryptedValue(row.instructionsCiphertext),
    dueAt: row.dueAt,
    status: row.status,
    submissionCount: row.submissionCount,
    latestSubmissionStatus: row.latestSubmissionStatus,
    feedbackReady: row.feedbackReady,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

async function loadAssignment(cohortId: string, assignmentId: string): Promise<AssignmentRow | null> {
  const result = await query<AssignmentRow>(assignmentSelect, [assignmentId, cohortId]);
  return result.rows[0] ?? null;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const assignmentId = requireUuid(params.assignmentId, 'HOMEWORK_ID_INVALID');
    const access = await requireWorkshopRead(query, cohortId, workspaceId, auth.userId);
    const assignment = await loadAssignment(cohortId, assignmentId);
    if (!assignment) throw new ApiError('HOMEWORK_NOT_FOUND', 404);
    return Response.json({ homework: project(assignment, readsWorkshopDetail(access)) });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const assignmentId = requireUuid(params.assignmentId, 'HOMEWORK_ID_INVALID');
    await requireWorkshopOwner(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['title', 'instructions', 'dueAt', 'status', 'version']);
    const version = requireVersion(body.version);
    const hasTitle = Object.prototype.hasOwnProperty.call(body, 'title');
    const hasInstructions = Object.prototype.hasOwnProperty.call(body, 'instructions');
    const hasDueAt = Object.prototype.hasOwnProperty.call(body, 'dueAt');
    const title = hasTitle ? (typeof body.title === 'string' ? body.title.trim() : '') : null;
    if (hasTitle && (!title || title.length > 240)) throw new ApiError('HOMEWORK_TITLE_INVALID', 400);
    const instructions = hasInstructions ? encryptedValue(body.instructions, 'instructions', 20_000) : null;
    const dueAt = hasDueAt ? optionalIsoDate(body.dueAt, 'dueAt') : null;
    const status = body.status === undefined ? null : typeof body.status === 'string' ? body.status : '';
    if (status !== null && !['assigned', 'submitted', 'reviewed', 'excused'].includes(status)) throw new ApiError('HOMEWORK_STATUS_INVALID', 400);
    const result = await withTransaction(async (client) => {
      const current = await client.query<{ id: string; planStatus: string; ownerId: string }>(
        `select ha.id::text, wp.status as "planStatus", c.owner_id::text as "ownerId"
           from homework_assignment ha join weekly_plan wp on wp.id = ha.weekly_plan_id join cohort c on c.id = wp.cohort_id
          where ha.id = $1::uuid and wp.cohort_id = $2::uuid and c.workspace_id = $3::uuid`,
        [assignmentId, cohortId, workspaceId],
      );
      if (!current.rows[0]) throw new ApiError('HOMEWORK_NOT_FOUND', 404);
      if (current.rows[0].ownerId !== auth.userId) throw new ApiError('WORKSHOP_OWNER_REQUIRED', 403);
      if (current.rows[0].planStatus === 'closed') throw new ApiError('WEEKLY_PLAN_CLOSED', 409);
      const updated = await client.query(
        `update homework_assignment
            set title = case when $1::boolean then $2 else title end,
                instructions_ciphertext = case when $3::boolean then $4 else instructions_ciphertext end,
                due_at = case when $5::boolean then $6::timestamptz else due_at end,
                status = coalesce($7, status), version = version + 1, updated_at = now()
          where id = $8::uuid and weekly_plan_id in (select id from weekly_plan where cohort_id = $9::uuid)
            and version::text = $10
         returning id::text`,
        [hasTitle, title, hasInstructions, instructions, hasDueAt, dueAt, status, assignmentId, cohortId, version],
      );
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await audit(client, workspaceId, auth.userId, 'workshop.homework.updated', 'homework_assignment', assignmentId, ['title', 'instructions', 'dueAt', 'status'], requestId(request));
      return updated.rows[0]!.id as string;
    });
    const assignment = await loadAssignment(cohortId, result);
    if (!assignment) throw new ApiError('HOMEWORK_NOT_FOUND', 404);
    return Response.json({ homework: project(assignment, true) });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const params = await context.params;
    const cohortId = requireUuid(params.cohortId, 'COHORT_ID_INVALID');
    const assignmentId = requireUuid(params.assignmentId, 'HOMEWORK_ID_INVALID');
    await requireWorkshopOwner(query, cohortId, workspaceId, auth.userId);
    const version = requireVersion(new URL(request.url).searchParams.get('version') ?? request.headers.get('if-match')?.replace(/^W\/?"|"$/g, ''));
    const result = await withTransaction(async (client) => {
      const updated = await client.query(
        `update homework_assignment ha set status = 'excused', version = version + 1, updated_at = now()
          where ha.id = $1::uuid and ha.weekly_plan_id in (select wp.id from weekly_plan wp join cohort c on c.id = wp.cohort_id where c.id = $2::uuid and c.workspace_id = $3::uuid and c.owner_id = $4::uuid)
            and ha.version::text = $5 returning ha.id::text`,
        [assignmentId, cohortId, workspaceId, auth.userId, version],
      );
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await audit(client, workspaceId, auth.userId, 'workshop.homework.excused', 'homework_assignment', assignmentId, ['status'], requestId(request));
      return updated.rows[0]!.id as string;
    });
    const assignment = await loadAssignment(cohortId, result);
    if (!assignment) throw new ApiError('HOMEWORK_NOT_FOUND', 404);
    return Response.json({ homework: project(assignment, true) });
  });
}

