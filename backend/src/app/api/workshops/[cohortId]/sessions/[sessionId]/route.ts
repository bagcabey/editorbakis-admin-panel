import { correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../../api-utils.js';
import { withTransaction } from '../../../../../../db.js';
import { assertSessionStatusTransition, assertWorkshopNotArchived } from '../../../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ cohortId: string; sessionId: string }> };

const sessionStatuses = ['planned', 'ready', 'in_progress', 'completed', 'cancelled'] as const;
const consentStates = ['not_recorded', 'recorded_not_shareable', 'recorded_shareable', 'expired_deleted'] as const;

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const { cohortId, sessionId } = await context.params;
    const body = await parseJson(request);
    const version = Number(body.version);
    if (!Number.isInteger(version) || version < 1) return Response.json({ error: 'VERSION_REQUIRED' }, { status: 428 });
    const hasStartsAt = Object.prototype.hasOwnProperty.call(body, 'startsAt');
    const hasEndsAt = Object.prototype.hasOwnProperty.call(body, 'endsAt');
    const startsAt = hasStartsAt && typeof body.startsAt === 'string' ? body.startsAt : null;
    const endsAt = hasEndsAt && typeof body.endsAt === 'string' ? body.endsAt : null;
    const timezone = Object.prototype.hasOwnProperty.call(body, 'timezone') ? (typeof body.timezone === 'string' ? body.timezone : '') : null;
    const status = Object.prototype.hasOwnProperty.call(body, 'status') ? (typeof body.status === 'string' ? body.status : '') : null;
    const recordingConsentState = Object.prototype.hasOwnProperty.call(body, 'recordingConsentState') ? (typeof body.recordingConsentState === 'string' ? body.recordingConsentState : '') : null;
    if (hasStartsAt !== hasEndsAt || (startsAt !== null && endsAt !== null && (!Number.isFinite(new Date(startsAt).getTime()) || !Number.isFinite(new Date(endsAt).getTime()) || new Date(endsAt) <= new Date(startsAt)))) return Response.json({ error: 'SESSION_INPUT_INVALID' }, { status: 400 });
    if (timezone !== null && (timezone.length < 1 || timezone.length > 80)) return Response.json({ error: 'SESSION_INPUT_INVALID' }, { status: 400 });
    if (status !== null && !sessionStatuses.includes(status as (typeof sessionStatuses)[number])) return Response.json({ error: 'SESSION_STATUS_INVALID' }, { status: 400 });
    if (recordingConsentState !== null && !consentStates.includes(recordingConsentState as (typeof consentStates)[number])) return Response.json({ error: 'SESSION_CONSENT_STATE_INVALID' }, { status: 400 });

    const result = await withTransaction(async (client) => {
      const current = await client.query<{ version: number; weekNumber: number; startsAt: string; endsAt: string; timezone: string; status: string; cohortStatus: string; recordingConsentState: string; calendarEntryId: string | null }>(`select ws.version, ws.week_number as "weekNumber", ws.starts_at as "startsAt", ws.ends_at as "endsAt", ws.timezone, ws.status, c.status::text as "cohortStatus", ws.recording_consent_state as "recordingConsentState", ws.calendar_entry_id::text as "calendarEntryId"
        from workshop_session ws join cohort c on c.id = ws.cohort_id
        where ws.id = $1::uuid and ws.cohort_id = $2::uuid and c.workspace_id = $3::uuid and c.owner_id = $4::uuid
        for update`, [sessionId, cohortId, workspaceId, auth.userId]);
      if (!current.rows[0]) throw new Error('WORKSHOP_OWNER_REQUIRED');
      const row = current.rows[0];
      assertWorkshopNotArchived(row.cohortStatus);
      // Önce sürüm: eski kopyayla gelen istek geçiş hatası değil çakışma almalı.
      if (Number(row.version) !== version) throw new Error('VERSION_CONFLICT');
      const effectiveStartsAt = startsAt ?? row.startsAt;
      const effectiveEndsAt = endsAt ?? row.endsAt;
      const effectiveTimezone = timezone ?? row.timezone;
      if (status !== null) assertSessionStatusTransition(row.status, status);
      const updated = await client.query<{ id: string; weekNumber: number; startsAt: string; endsAt: string; timezone: string; status: string; recordingConsentState: string; version: number }>(`update workshop_session
        set starts_at = $1::timestamptz, ends_at = $2::timestamptz, timezone = $3, status = coalesce($4, status), recording_consent_state = coalesce($5, recording_consent_state), version = version + 1
        where id = $6::uuid and cohort_id = $7::uuid and version = $8
        returning id::text, week_number as "weekNumber", starts_at as "startsAt", ends_at as "endsAt", timezone, status, recording_consent_state as "recordingConsentState", version`, [effectiveStartsAt, effectiveEndsAt, effectiveTimezone, status, recordingConsentState, sessionId, cohortId, version]);
      if (updated.rowCount !== 1) throw new Error('VERSION_CONFLICT');
      if (row.calendarEntryId) {
        await client.query(`update calendar_entry set starts_at = $1::timestamptz, ends_at = $2::timestamptz, timezone = $3, version = version + 1, updated_at = now() where id = $4::uuid and owner_id = $5::uuid`, [effectiveStartsAt, effectiveEndsAt, effectiveTimezone, row.calendarEntryId, auth.userId]);
      }
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'workshop.session.updated', 'workshop_session', $3::uuid, true, 'WORKSHOP_OWNER', $4::text[], $5, $6, $7)`, [workspaceId, auth.userId, sessionId, ['startsAt', 'endsAt', 'timezone', 'status', 'recordingConsentState'], correlationId(request), version, version + 1]);
      return updated.rows[0];
    });
    return Response.json({ session: result });
  });
}
