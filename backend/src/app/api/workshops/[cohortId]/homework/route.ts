import { ApiError, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields, requestId, requireUuid } from '../../_shared.js';
import { audit, decryptedValue, encryptedValue, grantProjection, ownerProjection, optionalIsoDate, requireWorkshopOwner, requireWorkshopRead, readsWorkshopDetail } from '../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

type HomeworkRow = {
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

function selectHomework(): string {
  return `select ha.id::text,
                 ha.weekly_plan_id::text as "weeklyPlanId",
                 wp.week_number as "weekNumber",
                 ha.student_id::text as "studentId",
                 sr.opaque_ref as "studentOpaqueRef",
                 ha.title,
                 ha.instructions_ciphertext as "instructionsCiphertext",
                 ha.due_at as "dueAt",
                 ha.status,
                 (select count(*)::int from homework_submission hs where hs.homework_assignment_id = ha.id) as "submissionCount",
                 (select hs.status from homework_submission hs where hs.homework_assignment_id = ha.id order by hs.attempt_number desc, hs.submitted_at desc limit 1) as "latestSubmissionStatus",
                 exists (select 1 from homework_submission hs join feedback_entry fe on fe.homework_submission_id = hs.id where hs.homework_assignment_id = ha.id and fe.visibility = 'student_visible') as "feedbackReady",
                 ha.version::text as version,
                 ha.created_at as "createdAt",
                 ha.updated_at as "updatedAt"
            from homework_assignment ha
            join weekly_plan wp on wp.id = ha.weekly_plan_id
            join eb_security.student_workshop_safe sr on sr.id = ha.student_id
           where wp.cohort_id = $1::uuid
             and ($2::uuid is null or ha.weekly_plan_id = $2::uuid)
           order by wp.week_number, ha.created_at, ha.id`;
}

function project(row: HomeworkRow, detailed: boolean) {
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

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const access = await requireWorkshopRead(query, cohortId, workspaceId, auth.userId);
    const planIdValue = new URL(request.url).searchParams.get('planId');
    const planId = planIdValue ? requireUuid(planIdValue, 'PLAN_ID_INVALID') : null;
    const result = await query<HomeworkRow>(selectHomework(), [cohortId, planId]);
    return Response.json({ homework: result.rows.map((row) => project(row, readsWorkshopDetail(access))) });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    await requireWorkshopOwner(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    assertAllowedFields(body, ['id', 'weeklyPlanId', 'studentId', 'title', 'instructions', 'dueAt']);
    const planId = requireUuid(body.weeklyPlanId, 'PLAN_ID_INVALID');
    const studentId = requireUuid(body.studentId, 'STUDENT_ID_INVALID');
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 1 || title.length > 240) throw new ApiError('HOMEWORK_TITLE_INVALID', 400);
    const instructions = encryptedValue(body.instructions, 'instructions', 20_000);
    const dueAt = optionalIsoDate(body.dueAt, 'dueAt');
    const assignmentId = body.id === undefined ? crypto.randomUUID() : requireUuid(body.id, 'HOMEWORK_ID_INVALID');
    const idempotency = request.headers.get('idempotency-key')?.trim() || null;
    if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
    const correlation = idempotency ? `homework:${cohortId}:${idempotency}` : requestId(request);

    const result = await withTransaction(async (client) => {
      const plan = await client.query<{ id: string; status: string }>(
        `select wp.id::text, wp.status
           from weekly_plan wp
           join cohort c on c.id = wp.cohort_id
          where wp.id = $1::uuid and wp.cohort_id = $2::uuid
            and c.workspace_id = $3::uuid and c.owner_id = $4::uuid`,
        [planId, cohortId, workspaceId, auth.userId],
      );
      if (!plan.rows[0]) throw new ApiError('PLAN_NOT_FOUND', 404);
      if (plan.rows[0].status === 'closed') throw new ApiError('WEEKLY_PLAN_CLOSED', 409);
      const student = await client.query<{ id: string }>(
        `select sr.id::text
           from eb_security.student_workshop_safe sr
           join cohort c on c.id = sr.cohort_id
          where sr.id = $1::uuid and sr.cohort_id = $2::uuid
            and sr.status <> 'withdrawn' and c.workspace_id = $3::uuid and c.owner_id = $4::uuid`,
        [studentId, cohortId, workspaceId, auth.userId],
      );
      if (!student.rows[0]) throw new ApiError('STUDENT_NOT_FOUND', 404);
      if (idempotency) await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [idempotency]);
      const replay = await client.query<{ resource_id: string | null }>(
        `select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'workshop.homework.created')::text as resource_id`,
        [workspaceId, auth.userId, correlation],
      );
      const replayId = replay.rows[0]?.resource_id;
      if (replayId) {
        const replayed = await client.query<HomeworkRow>(
          selectHomework().replace('where wp.cohort_id = $1::uuid', 'where wp.cohort_id = $1::uuid and ha.id = $3::uuid'),
          [cohortId, planId, replayId],
        );
        if (replayed.rows[0]) return { row: replayed.rows[0], replayed: true };
      }
      const inserted = await client.query<{ id: string }>(
        `insert into homework_assignment
          (id, weekly_plan_id, student_id, title, instructions_ciphertext, due_at, created_by)
         values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::timestamptz, $7::uuid)
         returning id::text`,
        [assignmentId, planId, studentId, title, instructions, dueAt, auth.userId],
      );
      await audit(client, workspaceId, auth.userId, 'workshop.homework.created', 'homework_assignment', inserted.rows[0]!.id, ['weeklyPlanId', 'studentId', 'title', 'dueAt'], correlation);
      const loaded = await client.query<HomeworkRow>(`${selectHomework().replace('where wp.cohort_id = $1::uuid', 'where wp.cohort_id = $1::uuid and ha.id = $3::uuid')}`, [cohortId, planId, inserted.rows[0]!.id]);
      return { row: loaded.rows[0]!, replayed: false };
    });
    return Response.json({ homework: project(result.row, true) }, { status: result.replayed ? 200 : 201, ...(result.replayed ? { headers: { 'idempotent-replay': 'true' } } : {}) });
  });
}

