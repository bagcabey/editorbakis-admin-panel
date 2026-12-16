import test from 'node:test';
import assert from 'node:assert/strict';
import {
  closeWeeklyPlan,
  createWorkshopState,
  decideWorkshopStudentRead,
  projectCohort,
  projectConsentSummary,
  projectSession,
  projectWorkshopHome,
  recordAttendance,
  recordFeedback,
  recordHomeworkSubmission,
  rescheduleSession,
} from '../dist/workshop-policy.js';

const workspaceId = 'workspace-1';
const otherWorkspaceId = 'workspace-2';
const zeynep = { userId: 'zeynep', memberships: [{ workspaceId, userId: 'zeynep', role: 'editor' }] };
const ali = { userId: 'ali', memberships: [{ workspaceId, userId: 'ali', role: 'editor' }] };
const lead = { userId: 'lead', memberships: [{ workspaceId, userId: 'lead', role: 'lead_editor' }] };
const admin = { userId: 'admin', memberships: [{ workspaceId, userId: 'admin', role: 'admin' }] };
const otherWorkspaceEditor = { userId: 'other', memberships: [{ workspaceId: otherWorkspaceId, userId: 'other', role: 'editor' }] };

function baseState(overrides = {}) {
  return createWorkshopState({
    cohorts: [{
      id: 'cohort-child-1',
      workspaceId,
      ownerId: 'zeynep',
      title: 'Çarşamba grubu',
      safeLabel: 'Çocuk yazarlık · 8–11',
      programKind: 'child',
      ageBand: '8–11',
      capacity: 5,
      startsOn: '2026-12-01',
      endsOn: '2026-12-31',
      timezone: 'Europe/Istanbul',
      status: 'active',
      version: 1,
    }],
    sessions: [
      {
        id: 'session-4', workspaceId, cohortId: 'cohort-child-1', weekNumber: 4,
        startsAt: '2026-12-16T15:00:00.000Z', endsAt: '2026-12-16T16:30:00.000Z',
        timezone: 'Europe/Istanbul', status: 'ready', recordingConsentState: 'not_recorded', version: 1, seriesId: 'series-1',
      },
      {
        id: 'session-5', workspaceId, cohortId: 'cohort-child-1', weekNumber: 5,
        startsAt: '2026-12-23T15:00:00.000Z', endsAt: '2026-12-23T16:30:00.000Z',
        timezone: 'Europe/Istanbul', status: 'planned', recordingConsentState: 'not_recorded', version: 1, seriesId: 'series-1',
      },
    ],
    students: [
      { id: 'student-1', workspaceId, cohortId: 'cohort-child-1', opaqueRef: 'student-demo-01', displayName: 'Deniz A.', guardianRef: 'guardian-demo-01', status: 'active' },
      { id: 'student-2', workspaceId, cohortId: 'cohort-child-1', opaqueRef: 'student-demo-02', displayName: 'Ela K.', guardianRef: 'guardian-demo-02', status: 'active' },
    ],
    weeklyPlans: [{ id: 'week-4', workspaceId, cohortId: 'cohort-child-1', weekNumber: 4, objective: 'Karakterin isteği', status: 'in_progress', version: 1 }],
    homeworks: [
      { id: 'homework-1', workspaceId, weeklyPlanId: 'week-4', cohortId: 'cohort-child-1', studentId: 'student-1', title: 'Karakter çalışması', status: 'assigned', version: 1 },
      { id: 'homework-2', workspaceId, weeklyPlanId: 'week-4', cohortId: 'cohort-child-1', studentId: 'student-2', title: 'Karakter çalışması', status: 'excused', version: 1 },
    ],
    calendarEvents: [
      { id: 'event-session-4', workspaceId, ownerId: 'zeynep', resourceId: 'session-4', kind: 'workshop', visibility: 'private', safeLabel: 'Atölye', startsAt: '2026-12-16T15:00:00.000Z', endsAt: '2026-12-16T16:30:00.000Z', timezone: 'Europe/Istanbul', status: 'confirmed', version: 1 },
      { id: 'event-session-5', workspaceId, ownerId: 'zeynep', resourceId: 'session-5', kind: 'workshop', visibility: 'private', safeLabel: 'Atölye', startsAt: '2026-12-23T15:00:00.000Z', endsAt: '2026-12-23T16:30:00.000Z', timezone: 'Europe/Istanbul', status: 'planned', version: 1 },
    ],
    ...overrides,
  });
}

function commandBase(state, actor = zeynep) {
  return { state, actor, correlationId: 'test-correlation', now: '2026-12-16T12:00:00.000Z' };
}

test('owner receives sensitive cohort projection while every non-owner receives safe summary', () => {
  const state = baseState();
  const owner = projectCohort(zeynep, state, 'cohort-child-1');
  assert.equal(owner.kind, 'owner_detail');
  assert.equal(owner.data.students[0].displayName, 'Deniz A.');

  for (const actor of [ali, lead, admin]) {
    const summary = projectCohort(actor, state, 'cohort-child-1');
    assert.equal(summary.kind, 'team_summary');
    assert.equal('students' in summary.data, false);
    assert.equal(summary.data.safeLabel, 'Çocuk yazarlık · 8–11');
  }
  assert.equal(projectWorkshopHome(otherWorkspaceEditor, state).length, 0);
});

test('student-sensitive projection is owner-only unless an unexpired explicit grant exists', () => {
  const state = baseState();
  assert.equal(decideWorkshopStudentRead(zeynep, state.cohorts[0], state).allowed, true);
  assert.equal(decideWorkshopStudentRead(ali, state.cohorts[0], state).allowed, false);
  assert.equal(decideWorkshopStudentRead(lead, state.cohorts[0], state).allowed, false);
  assert.equal(decideWorkshopStudentRead(admin, state.cohorts[0], state).allowed, false);

  state.grants.push({ id: 'grant-1', workspaceId, subjectUserId: 'lead', cohortId: 'cohort-child-1', actions: ['read_student_sensitive'], expiresAt: '2026-12-17T00:00:00.000Z' });
  assert.equal(decideWorkshopStudentRead(lead, state.cohorts[0], state, '2026-12-16T12:00:00.000Z').allowed, true);
  assert.equal(decideWorkshopStudentRead(lead, state.cohorts[0], state, '2026-12-18T00:00:00.000Z').allowed, false);
});

test('owner can record attendance; non-owner gets safe denial and stale version conflicts', () => {
  const state = baseState();
  const created = recordAttendance({ ...commandBase(state), sessionId: 'session-4', studentId: 'student-1', status: 'present', expectedVersion: 0 });
  assert.equal(created.kind, 'ok');
  assert.equal(state.attendances[0].status, 'present');

  const denied = recordAttendance({ ...commandBase(state, ali), sessionId: 'session-4', studentId: 'student-2', status: 'present', expectedVersion: 0 });
  assert.deepEqual(denied, { kind: 'error', code: 'NOT_FOUND' });
  assert.equal(state.attendances.length, 1);

  const conflict = recordAttendance({ ...commandBase(state), sessionId: 'session-4', studentId: 'student-1', status: 'late', expectedVersion: 0 });
  assert.deepEqual(conflict, { kind: 'error', code: 'VERSION_CONFLICT', currentVersion: 1 });
  assert.equal(state.attendances[0].status, 'present');
});

test('homework and feedback keep student-visible and private visibility separate', () => {
  const state = baseState();
  const homework = recordHomeworkSubmission({ ...commandBase(state), homeworkId: 'homework-1', status: 'submitted', text: 'Bir çalışma', expectedVersion: 1 });
  assert.equal(homework.kind, 'ok');
  assert.equal(homework.data.submissionStatus, 'submitted');

  const privateFeedback = recordFeedback({ ...commandBase(state), homeworkId: 'homework-1', visibility: 'editor_private', body: 'Özel not', expectedVersion: 0 });
  const visibleFeedback = recordFeedback({ ...commandBase(state), homeworkId: 'homework-1', visibility: 'student_visible', body: 'Öğrenciye açık geri bildirim', expectedVersion: 0 });
  assert.equal(privateFeedback.kind, 'ok');
  assert.equal(visibleFeedback.kind, 'ok');
  assert.deepEqual(state.feedback.map((feedback) => feedback.visibility), ['editor_private', 'student_visible']);

  const forbiddenVisibility = recordFeedback({ ...commandBase(state), homeworkId: 'homework-1', visibility: 'guardian_visible', body: 'Veli metni', expectedVersion: 0 });
  assert.deepEqual(forbiddenVisibility, { kind: 'error', code: 'INVALID_COMMAND' });
});

test('weekly plan cannot close until attendance, homework and visible feedback prerequisites are complete', () => {
  const state = baseState();
  const blocked = closeWeeklyPlan({ ...commandBase(state), weeklyPlanId: 'week-4', expectedVersion: 1 });
  assert.deepEqual(blocked, { kind: 'error', code: 'WEEK_CLOSE_PREREQUISITE_MISSING' });

  for (const studentId of ['student-1', 'student-2']) {
    const attendance = recordAttendance({ ...commandBase(state), sessionId: 'session-4', studentId, status: 'present', expectedVersion: 0 });
    assert.equal(attendance.kind, 'ok');
  }
  const homework = recordHomeworkSubmission({ ...commandBase(state), homeworkId: 'homework-1', status: 'submitted', expectedVersion: 1 });
  assert.equal(homework.kind, 'ok');
  const feedback = recordFeedback({ ...commandBase(state), homeworkId: 'homework-1', visibility: 'student_visible', body: 'Geri bildirim', expectedVersion: 0 });
  assert.equal(feedback.kind, 'ok');

  const closed = closeWeeklyPlan({ ...commandBase(state), weeklyPlanId: 'week-4', expectedVersion: 1 });
  assert.equal(closed.kind, 'ok');
  assert.equal(closed.data.status, 'closed');
  assert.equal(closed.data.closedBy, 'zeynep');
});

test('reschedule uses half-open overlap: adjacency is allowed and a private meeting conflicts', () => {
  const adjacentState = baseState({
    calendarEvents: [
      { id: 'event-session-4', workspaceId, ownerId: 'zeynep', resourceId: 'session-4', kind: 'workshop', visibility: 'private', safeLabel: 'Atölye', startsAt: '2026-12-16T15:00:00.000Z', endsAt: '2026-12-16T16:30:00.000Z', timezone: 'Europe/Istanbul', status: 'confirmed', version: 1 },
      { id: 'adjacent', workspaceId, ownerId: 'zeynep', kind: 'meeting', visibility: 'private', safeLabel: 'Meşgul', startsAt: '2026-12-16T14:30:00.000Z', endsAt: '2026-12-16T15:00:00.000Z', timezone: 'Europe/Istanbul', status: 'confirmed', version: 1 },
    ],
  });
  const adjacent = rescheduleSession({ ...commandBase(adjacentState), sessionId: 'session-4', startsAt: '2026-12-16T14:00:00.000Z', endsAt: '2026-12-16T14:30:00.000Z', timezone: 'Europe/Istanbul', scope: 'only_this_session', expectedVersion: 1 });
  assert.equal(adjacent.kind, 'ok');

  const conflictState = baseState({
    calendarEvents: [
      ...baseState().calendarEvents,
      { id: 'private-meeting', workspaceId, ownerId: 'zeynep', kind: 'meeting', visibility: 'private', safeLabel: 'Meşgul', startsAt: '2026-12-16T17:00:00.000Z', endsAt: '2026-12-16T18:00:00.000Z', timezone: 'Europe/Istanbul', status: 'confirmed', version: 1 },
    ],
  });
  const conflict = rescheduleSession({ ...commandBase(conflictState), sessionId: 'session-4', startsAt: '2026-12-16T17:30:00.000Z', endsAt: '2026-12-16T19:00:00.000Z', timezone: 'Europe/Istanbul', scope: 'only_this_session', expectedVersion: 1 });
  assert.deepEqual(conflict, { kind: 'error', code: 'CALENDAR_CONFLICT' });
  assert.equal(conflictState.sessions.find((session) => session.id === 'session-4').startsAt, '2026-12-16T15:00:00.000Z');
});

test('reschedule requires timezone, scope and current version, and can move only this or following sessions', () => {
  const state = baseState();
  const invalid = rescheduleSession({ ...commandBase(state), sessionId: 'session-4', startsAt: '2026-12-16T18:00:00.000Z', endsAt: '2026-12-16T19:30:00.000Z', timezone: 'Not/AZone', scope: 'only_this_session', expectedVersion: 1 });
  assert.deepEqual(invalid, { kind: 'error', code: 'INVALID_TIMEZONE' });
  const offsetOnly = rescheduleSession({ ...commandBase(state), sessionId: 'session-4', startsAt: '2026-12-16T18:00:00.000Z', endsAt: '2026-12-16T19:30:00.000Z', timezone: '+03:00', scope: 'only_this_session', expectedVersion: 1 });
  assert.deepEqual(offsetOnly, { kind: 'error', code: 'INVALID_TIMEZONE' });

  const missingScope = rescheduleSession({ ...commandBase(state), sessionId: 'session-4', startsAt: '2026-12-16T18:00:00.000Z', endsAt: '2026-12-16T19:30:00.000Z', timezone: 'Europe/Istanbul', scope: undefined, expectedVersion: 1 });
  assert.deepEqual(missingScope, { kind: 'error', code: 'RESCHEDULE_SCOPE_REQUIRED' });

  const stale = rescheduleSession({ ...commandBase(state), sessionId: 'session-4', startsAt: '2026-12-16T18:00:00.000Z', endsAt: '2026-12-16T19:30:00.000Z', timezone: 'Europe/Istanbul', scope: 'only_this_session', expectedVersion: 2 });
  assert.deepEqual(stale, { kind: 'error', code: 'VERSION_CONFLICT', currentVersion: 1 });

  const only = rescheduleSession({ ...commandBase(state), sessionId: 'session-4', startsAt: '2026-12-16T16:00:00.000Z', endsAt: '2026-12-16T17:30:00.000Z', timezone: 'Europe/Istanbul', scope: 'only_this_session', expectedVersion: 1 });
  assert.equal(only.kind, 'ok');
  assert.equal(only.data.sessionIds.length, 1);
  assert.equal(state.sessions.find((session) => session.id === 'session-5').startsAt, '2026-12-23T15:00:00.000Z');

  const followingState = baseState();
  const following = rescheduleSession({ ...commandBase(followingState), sessionId: 'session-4', startsAt: '2026-12-16T16:00:00.000Z', endsAt: '2026-12-16T17:30:00.000Z', timezone: 'Europe/Istanbul', scope: 'this_and_following', expectedVersion: 1 });
  assert.equal(following.kind, 'ok');
  assert.deepEqual(following.data.sessionIds, ['session-4', 'session-5']);
  assert.equal(followingState.sessions.find((session) => session.id === 'session-5').startsAt, '2026-12-23T16:00:00.000Z');
});

test('ordinary editor cannot mutate another cohort and cross-workspace resources remain denied', () => {
  const state = baseState();
  const denied = recordHomeworkSubmission({ ...commandBase(state, ali), homeworkId: 'homework-1', status: 'submitted', expectedVersion: 1 });
  assert.deepEqual(denied, { kind: 'error', code: 'NOT_FOUND' });

  const crossWorkspace = projectCohort(otherWorkspaceEditor, state, 'cohort-child-1');
  assert.deepEqual(crossWorkspace, { kind: 'denied', code: 'WORKSPACE_MEMBERSHIP_REQUIRED' });
});

test('session and consent projections keep sensitive fields behind owner/grant policy', () => {
  const state = baseState({
    consents: [{ id: 'consent-1', workspaceId, studentId: 'student-1', purpose: 'recording_share', state: 'missing', retainUntil: '2027-06-16T00:00:00.000Z', policyVersion: 'child-v1', version: 1 }],
  });
  const ownerSession = projectSession(zeynep, state, 'session-4');
  assert.equal(ownerSession.kind, 'owner_detail');
  assert.equal(ownerSession.data.recordingConsentState, 'not_recorded');
  assert.equal('displayName' in ownerSession.data, false);

  const teamSession = projectSession(ali, state, 'session-4');
  assert.equal(teamSession.kind, 'team_summary');
  assert.equal('attendance' in teamSession.data, false);

  const deniedConsent = projectConsentSummary(ali, state, 'cohort-child-1');
  assert.deepEqual(deniedConsent, { kind: 'denied', code: 'WORKSHOP_GRANT_REQUIRED' });
  state.grants.push({ id: 'consent-grant', workspaceId, subjectUserId: 'ali', cohortId: 'cohort-child-1', actions: ['read_student_sensitive'], expiresAt: '2026-12-17T00:00:00.000Z' });
  const grantedConsent = projectConsentSummary(ali, state, 'cohort-child-1');
  assert.equal(grantedConsent.kind, 'owner_detail');
  assert.equal(grantedConsent.data[0].studentOpaqueRef, 'student-demo-01');
  assert.equal('guardianRef' in grantedConsent.data[0], false);
  const ownerConsent = projectConsentSummary(zeynep, state, 'cohort-child-1');
  assert.equal(ownerConsent.kind, 'owner_detail');
  assert.deepEqual(ownerConsent.data[0], {
    studentOpaqueRef: 'student-demo-01',
    purpose: 'recording_share',
    state: 'missing',
    retainUntil: '2027-06-16T00:00:00.000Z',
    policyVersion: 'child-v1',
  });
});

test('lead can mutate only with an unexpired explicit write/reschedule grant', () => {
  const state = baseState({
    grants: [{ id: 'grant-1', workspaceId, subjectUserId: 'lead', cohortId: 'cohort-child-1', actions: ['write_workshop', 'reschedule'], expiresAt: '2026-12-17T00:00:00.000Z' }],
  });
  const attendance = recordAttendance({ ...commandBase(state, lead), sessionId: 'session-4', studentId: 'student-1', status: 'present', expectedVersion: 0 });
  assert.equal(attendance.kind, 'ok');
  const rescheduled = rescheduleSession({ ...commandBase(state, lead), sessionId: 'session-4', startsAt: '2026-12-16T16:00:00.000Z', endsAt: '2026-12-16T17:30:00.000Z', timezone: 'Europe/Istanbul', scope: 'only_this_session', expectedVersion: 1 });
  assert.equal(rescheduled.kind, 'ok');
});

test('audit failure rolls back workshop attendance and reschedule mutations atomically', () => {
  const attendanceState = baseState({ failAudit: true });
  assert.throws(
    () => recordAttendance({ ...commandBase(attendanceState), sessionId: 'session-4', studentId: 'student-1', status: 'present', expectedVersion: 0 }),
    /AUDIT_WRITE_FAILED/,
  );
  assert.equal(attendanceState.attendances.length, 0);
  assert.equal(attendanceState.auditEvents.length, 0);
  assert.equal(attendanceState.nextId, 1);

  const rescheduleState = baseState({ failAudit: true });
  const originalSession = { ...rescheduleState.sessions.find((session) => session.id === 'session-4') };
  const originalEvent = { ...rescheduleState.calendarEvents.find((event) => event.id === 'event-session-4') };
  assert.throws(
    () => rescheduleSession({ ...commandBase(rescheduleState), sessionId: 'session-4', startsAt: '2026-12-16T16:00:00.000Z', endsAt: '2026-12-16T17:30:00.000Z', timezone: 'Europe/Istanbul', scope: 'only_this_session', expectedVersion: 1 }),
    /AUDIT_WRITE_FAILED/,
  );
  assert.deepEqual(rescheduleState.sessions.find((session) => session.id === 'session-4'), originalSession);
  assert.deepEqual(rescheduleState.calendarEvents.find((event) => event.id === 'event-session-4'), originalEvent);
  assert.equal(rescheduleState.auditEvents.length, 0);
});

