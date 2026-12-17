import { ApiError, correlationId, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { requireUuid } from '../../_shared.js';
import { requireWorkshopSensitive, requireWorkshopWrite } from '../../_lifecycle.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string }> };

const attendanceStatuses = new Set(['present', 'absent', 'late', 'excused', 'pending']);

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    const sessionId = requireUuid(new URL(request.url).searchParams.get('sessionId'), 'SESSION_ID_INVALID');
    await requireWorkshopSensitive(query, cohortId, workspaceId, auth.userId);
    const access = await query<{ sessionStatus: string }>(
      `select ws.status as "sessionStatus"
         from cohort c
         join workshop_session ws on ws.cohort_id = c.id
        where c.id = $1::uuid and c.workspace_id = $2::uuid and ws.id = $3::uuid`,
      [cohortId, workspaceId, sessionId],
    );
    const target = access.rows[0];
    if (!target) throw new ApiError('SESSION_NOT_FOUND', 404);
    if (target.sessionStatus === 'cancelled') throw new ApiError('SESSION_CANCELLED', 409);
    const result = await query(`
      select a.id::text, a.session_id::text as "sessionId", a.student_id::text as "studentId",
             a.status, a.corrected_reason as "correctedReason", a.version, a.updated_at as "updatedAt"
        from attendance a
        join eb_security.student_workshop_safe sr on sr.id = a.student_id
       where a.session_id = $1::uuid and sr.cohort_id = $2::uuid and sr.status <> 'withdrawn'
       order by a.student_id
    `, [sessionId, cohortId]);
    return Response.json({ attendance: result.rows });
  });
}

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const cohortId = requireUuid((await context.params).cohortId, 'COHORT_ID_INVALID');
    await requireWorkshopWrite(query, cohortId, workspaceId, auth.userId);
    const body = await parseJson(request);
    const sessionId = requireUuid(body.sessionId, 'SESSION_ID_INVALID');
    const studentId = requireUuid(body.studentId, 'STUDENT_ID_INVALID');
    const status = typeof body.status === 'string' ? body.status : '';
    const correctedReason = body.correctedReason === undefined || body.correctedReason === null
      ? null
      : typeof body.correctedReason === 'string' ? body.correctedReason.trim() : '';
    const expectedVersion = body.version === undefined ? NaN : Number(body.version);
    if (!sessionId || !studentId || !attendanceStatuses.has(status) || (correctedReason !== null && (!correctedReason || correctedReason.length > 2000))) {
      return Response.json({ error: 'ATTENDANCE_INPUT_INVALID' }, { status: 400 });
    }
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) return Response.json({ error: 'VERSION_REQUIRED' }, { status: 428 });

    const result = await withTransaction(async (client) => {
      const access = await client.query<{ sessionStatus: string; studentStatus: string }>(
        `select ws.status as "sessionStatus"
                , sr.status as "studentStatus"
         from cohort c
         join workshop_session ws on ws.cohort_id = c.id
         join eb_security.student_workshop_safe sr on sr.cohort_id = c.id
         where c.id = $1::uuid and c.workspace_id = $2::uuid
           and ws.id = $3::uuid and sr.id = $4::uuid`,
        [cohortId, workspaceId, sessionId, studentId],
      );
      if (!access.rows[0]) throw new ApiError('ATTENDANCE_TARGET_NOT_FOUND', 404);
      if (access.rows[0].sessionStatus === 'cancelled') throw new ApiError('SESSION_CANCELLED', 409);
      if (access.rows[0].studentStatus === 'withdrawn') throw new ApiError('STUDENT_WITHDRAWN', 409);

      const current = await client.query<{ id: string; version: number }>(
        `select id::text, version
         from attendance
         where session_id = $1::uuid and student_id = $2::uuid`,
        [sessionId, studentId],
      );
      const currentAttendance = current.rows[0];
      if (currentAttendance && Number(currentAttendance.version) !== expectedVersion) {
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.attendance.conflict', 'attendance', $3::uuid, false, 'VERSION_CONFLICT', $4::text[], $5)`,
          [workspaceId, auth.userId, currentAttendance.id, ['status', 'correctedReason'], correlationId(request)],
        );
        return { kind: 'conflict' as const, currentVersion: Number(currentAttendance.version) };
      }
      if (!currentAttendance && expectedVersion !== 0) {
        await client.query(
          `select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.attendance.conflict', 'workshop_session', $3::uuid, false, 'VERSION_CONFLICT', $4::text[], $5)`,
          [workspaceId, auth.userId, sessionId, ['status', 'correctedReason'], correlationId(request)],
        );
        return { kind: 'conflict' as const, currentVersion: 0 };
      }

      const written = currentAttendance
        ? await client.query(
            `update attendance
             set status = $1, corrected_reason = $2, recorded_by = $3::uuid,
                 version = version + 1, updated_at = now()
             where id = $4::uuid and version = $5
             returning id::text, session_id::text as "sessionId", student_id::text as "studentId",
                       status, corrected_reason as "correctedReason", version, updated_at as "updatedAt"`,
            [status, correctedReason, auth.userId, currentAttendance.id, expectedVersion],
          )
        : await client.query(
            `insert into attendance (session_id, student_id, status, corrected_reason, recorded_by)
             values ($1::uuid, $2::uuid, $3, $4, $5::uuid)
             on conflict (session_id, student_id) do nothing
             returning id::text, session_id::text as "sessionId", student_id::text as "studentId",
                       status, corrected_reason as "correctedReason", version, updated_at as "updatedAt"`,
            [sessionId, studentId, status, correctedReason, auth.userId],
          );
      if (written.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.attendance.recorded', 'attendance', $3::uuid, true, 'WORKSHOP_OWNER_OR_GRANT', $4::text[], $5)`,
        [workspaceId, auth.userId, written.rows[0]!.id, ['status', 'correctedReason'], correlationId(request)],
      );
      return { kind: 'success' as const, attendance: written.rows[0], created: !currentAttendance };
    });
    if (result.kind === 'conflict') return Response.json({ error: 'VERSION_CONFLICT', currentVersion: result.currentVersion }, { status: 409 });
    return Response.json({ attendance: result.attendance }, { status: result.created ? 201 : 200 });
  });
}
