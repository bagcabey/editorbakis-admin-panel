import type { Session, WorkspaceRole } from './types.js';

export type WorkshopKind = 'child' | 'adult' | 'one_to_one';
export type CohortStatus = 'planned' | 'active' | 'completed' | 'archived';
export type WorkshopSessionStatus = 'planned' | 'ready' | 'in_progress' | 'completed' | 'cancelled';
export type RecordingConsentState = 'not_recorded' | 'recorded_not_shareable' | 'recorded_shareable' | 'expired_deleted';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused' | 'pending';
export type HomeworkStatus = 'assigned' | 'submitted' | 'reviewed' | 'excused';
export type SubmissionStatus = 'submitted' | 'in_review' | 'feedback_ready' | 'returned';
export type FeedbackVisibility = 'student_visible' | 'editor_private';
export type ConsentPurpose = 'education' | 'guardian_contact' | 'observation_report' | 'recording_share' | 'image_audio';
export type ConsentState = 'valid' | 'missing' | 'withdrawn' | 'expired';
export type CalendarEventKind = 'work' | 'workshop' | 'meeting' | 'delivery' | 'blocked';
export type CalendarVisibility = 'private' | 'team_summary' | 'workspace';
export type RescheduleScope = 'only_this_session' | 'this_and_following';
export type WorkshopAction = 'read_student_sensitive' | 'write_workshop' | 'reschedule';
export type WorkshopRedaction = 'none' | 'team_summary' | 'safe_denial';

export type WorkshopReasonCode =
  | 'WORKSHOP_OWNER'
  | 'WORKSHOP_TEAM_SUMMARY'
  | 'WORKSHOP_STUDENT_ACCESS'
  | 'WORKSPACE_MEMBERSHIP_REQUIRED'
  | 'WORKSHOP_OWNER_REQUIRED'
  | 'WORKSHOP_GRANT_REQUIRED'
  | 'WORKSHOP_GRANT_EXPIRED'
  | 'NOT_FOUND'
  | 'SESSION_NOT_FOUND'
  | 'COHORT_NOT_FOUND'
  | 'STUDENT_NOT_FOUND'
  | 'WEEKLY_PLAN_NOT_FOUND'
  | 'HOMEWORK_NOT_FOUND'
  | 'WORKSHOP_STATE_INVALID'
  | 'INVALID_COMMAND'
  | 'INVALID_TIME_RANGE'
  | 'INVALID_TIMEZONE'
  | 'CALENDAR_CONFLICT'
  | 'RESCHEDULE_SCOPE_REQUIRED'
  | 'VERSION_CONFLICT'
  | 'WEEK_CLOSE_PREREQUISITE_MISSING'
  | 'CONSENT_GATE_BLOCKED'
  | 'EDITORIAL_SCOPE_DENIED';

export type WorkshopMembership = {
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
};

export type WorkshopActor = Session & { active?: boolean };

export type CohortRecord = {
  id: string;
  workspaceId: string;
  ownerId: string;
  title: string;
  safeLabel: string;
  programKind: WorkshopKind;
  ageBand?: string;
  capacity: number;
  startsOn: string;
  endsOn?: string;
  timezone: string;
  status: CohortStatus;
  version: number;
};

export type WorkshopSessionRecord = {
  id: string;
  workspaceId: string;
  cohortId: string;
  weekNumber: number;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: WorkshopSessionStatus;
  recordingConsentState: RecordingConsentState;
  version: number;
  seriesId?: string;
};

export type StudentRecord = {
  id: string;
  workspaceId: string;
  cohortId: string;
  opaqueRef: string;
  displayName: string;
  guardianRef?: string;
  status: 'active' | 'paused' | 'withdrawn' | 'completed';
};

export type WeeklyPlanRecord = {
  id: string;
  workspaceId: string;
  cohortId: string;
  weekNumber: number;
  objective: string;
  status: 'planned' | 'in_progress' | 'closed';
  version: number;
  closedBy?: string;
  closedAt?: string;
};

export type HomeworkRecord = {
  id: string;
  workspaceId: string;
  weeklyPlanId: string;
  cohortId: string;
  studentId: string;
  title: string;
  status: HomeworkStatus;
  submissionStatus?: SubmissionStatus;
  submittedAt?: string;
  text?: string;
  fileVersionId?: string;
  version: number;
};

export type FeedbackRecord = {
  id: string;
  workspaceId: string;
  homeworkId: string;
  studentId: string;
  authorId: string;
  visibility: FeedbackVisibility;
  body: string;
  version: number;
};

export type AttendanceRecord = {
  id: string;
  workspaceId: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  correctedReason?: string;
  version: number;
};

export type ConsentRecord = {
  id: string;
  workspaceId: string;
  studentId: string;
  purpose: ConsentPurpose;
  state: ConsentState;
  retainUntil?: string;
  policyVersion: string;
  version: number;
};

export type CalendarEventRecord = {
  id: string;
  workspaceId: string;
  ownerId: string;
  resourceId?: string;
  kind: CalendarEventKind;
  visibility: CalendarVisibility;
  safeLabel: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: 'planned' | 'confirmed' | 'completed' | 'cancelled';
  version: number;
};

export type WorkshopGrant = {
  id: string;
  workspaceId: string;
  subjectUserId: string;
  cohortId: string;
  actions: WorkshopAction[];
  expiresAt: string;
  revokedAt?: string;
};

export type WorkshopAuditEvent = {
  id: string;
  workspaceId: string;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  allowed: boolean;
  reason: string;
  changedFields: string[];
  correlationId: string;
  expectedVersion: number | null;
  currentVersion: number | null;
  occurredAt: string;
};

export type WorkshopDomainState = {
  cohorts: CohortRecord[];
  sessions: WorkshopSessionRecord[];
  students: StudentRecord[];
  weeklyPlans: WeeklyPlanRecord[];
  homeworks: HomeworkRecord[];
  feedback: FeedbackRecord[];
  attendances: AttendanceRecord[];
  consents: ConsentRecord[];
  calendarEvents: CalendarEventRecord[];
  grants: WorkshopGrant[];
  auditEvents: WorkshopAuditEvent[];
  nextId: number;
  failAudit?: boolean;
};

export type WorkshopPolicyDecision = {
  allowed: boolean;
  reasonCode: WorkshopReasonCode;
  visibleFields: string[];
  redaction: WorkshopRedaction;
  auditRequired: boolean;
};

export type WorkshopCommandResult<T> =
  | { kind: 'ok'; data: T; auditEventId: string }
  | { kind: 'error'; code: WorkshopReasonCode; currentVersion?: number };

export type CohortTeamProjection = {
  id: string;
  safeLabel: string;
  programKind: WorkshopKind;
  capacity: number;
  scheduledTime: { startsAt: string; endsAt: string; timezone: string } | null;
  status: CohortStatus;
  busyState: 'busy' | 'available' | 'cancelled';
};

export type StudentSensitiveProjection = {
  id: string;
  opaqueRef: string;
  displayName: string;
  status: StudentRecord['status'];
  cohortId: string;
  attendance: { present: number; absent: number; late: number; excused: number; pending: number };
  homework: { assigned: number; submitted: number; reviewed: number; excused: number };
};

export type OwnerCohortProjection = {
  id: string;
  title: string;
  safeLabel: string;
  programKind: WorkshopKind;
  ageBand?: string;
  ownerId: string;
  timezone: string;
  capacity: number;
  status: CohortStatus;
  sessions: Array<Pick<WorkshopSessionRecord, 'id' | 'weekNumber' | 'startsAt' | 'endsAt' | 'timezone' | 'status' | 'recordingConsentState'>>;
  students: StudentSensitiveProjection[];
};

export type WorkshopProjectionResult<T> =
  | { kind: 'owner_detail'; data: T }
  | { kind: 'team_summary'; data: CohortTeamProjection }
  | { kind: 'denied'; code: WorkshopReasonCode };

export type SessionOwnerProjection = {
  id: string;
  cohortId: string;
  weekNumber: number;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: WorkshopSessionStatus;
  recordingConsentState: RecordingConsentState;
  attendance: Array<{ studentId: string; status: AttendanceStatus }>;
};

export type ConsentSummaryProjection = {
  studentOpaqueRef: string;
  purpose: ConsentPurpose;
  state: ConsentState;
  retainUntil?: string;
  policyVersion: string;
};

export function createWorkshopState(overrides: Partial<WorkshopDomainState> = {}): WorkshopDomainState {
  return {
    cohorts: [],
    sessions: [],
    students: [],
    weeklyPlans: [],
    homeworks: [],
    feedback: [],
    attendances: [],
    consents: [],
    calendarEvents: [],
    grants: [],
    auditEvents: [],
    nextId: 1,
    ...overrides,
  };
}

function membershipFor(actor: WorkshopActor, workspaceId: string) {
  if (actor.active === false) return undefined;
  return actor.memberships.find(
    (membership: WorkshopMembership) => membership.workspaceId === workspaceId && membership.userId === actor.userId,
  );
}

function roleFor(actor: WorkshopActor, workspaceId: string): WorkspaceRole | undefined {
  return membershipFor(actor, workspaceId)?.role;
}

function isOwner(actor: WorkshopActor, cohort: CohortRecord): boolean {
  return cohort.ownerId === actor.userId;
}

function hasActiveGrant(
  actor: WorkshopActor,
  cohort: CohortRecord,
  action: WorkshopAction,
  state: WorkshopDomainState,
  now: string,
): WorkshopGrant | undefined {
  const nowMs = Date.parse(now);
  return state.grants.find((grant) =>
    grant.workspaceId === cohort.workspaceId
      && grant.cohortId === cohort.id
      && grant.subjectUserId === actor.userId
      && grant.actions.includes(action)
      && !grant.revokedAt
      && Date.parse(grant.expiresAt) > nowMs,
  );
}

function hasMatchingGrant(
  actor: WorkshopActor,
  cohort: CohortRecord,
  action: WorkshopAction,
  state: WorkshopDomainState,
): boolean {
  return state.grants.some((grant) =>
    grant.workspaceId === cohort.workspaceId
      && grant.cohortId === cohort.id
      && grant.subjectUserId === actor.userId
      && grant.actions.includes(action),
  );
}

function baseDecision(
  allowed: boolean,
  reasonCode: WorkshopReasonCode,
  redaction: WorkshopRedaction,
  visibleFields: string[] = [],
): WorkshopPolicyDecision {
  return { allowed, reasonCode, visibleFields, redaction, auditRequired: !allowed };
}

export function decideWorkshopCohortRead(actor: WorkshopActor, cohort: CohortRecord): WorkshopPolicyDecision {
  if (!membershipFor(actor, cohort.workspaceId)) {
    return baseDecision(false, 'WORKSPACE_MEMBERSHIP_REQUIRED', 'safe_denial');
  }
  if (isOwner(actor, cohort)) {
    return baseDecision(true, 'WORKSHOP_OWNER', 'none', [
      'id', 'title', 'safeLabel', 'programKind', 'ageBand', 'ownerId', 'timezone', 'capacity', 'status', 'sessions', 'students',
    ]);
  }
  return baseDecision(true, 'WORKSHOP_TEAM_SUMMARY', 'team_summary', [
    'id', 'safeLabel', 'programKind', 'capacity', 'scheduledTime', 'status', 'busyState',
  ]);
}

export function decideWorkshopStudentRead(
  actor: WorkshopActor,
  cohort: CohortRecord,
  state: WorkshopDomainState,
  now = new Date().toISOString(),
): WorkshopPolicyDecision {
  if (!membershipFor(actor, cohort.workspaceId)) {
    return baseDecision(false, 'WORKSPACE_MEMBERSHIP_REQUIRED', 'safe_denial');
  }
  if (isOwner(actor, cohort)) {
    return baseDecision(true, 'WORKSHOP_STUDENT_ACCESS', 'none', [
      'id', 'opaqueRef', 'displayName', 'status', 'cohortId', 'attendance', 'homework',
    ]);
  }
  const grant = hasActiveGrant(actor, cohort, 'read_student_sensitive', state, now);
  if (grant) {
    return baseDecision(true, 'WORKSHOP_STUDENT_ACCESS', 'none', [
      'id', 'opaqueRef', 'displayName', 'status', 'cohortId', 'attendance', 'homework',
    ]);
  }
  if (hasMatchingGrant(actor, cohort, 'read_student_sensitive', state)) {
    return baseDecision(false, 'WORKSHOP_GRANT_EXPIRED', 'safe_denial');
  }
  return baseDecision(false, 'WORKSHOP_GRANT_REQUIRED', 'safe_denial');
}

function decideWorkshopMutation(
  actor: WorkshopActor,
  cohort: CohortRecord,
  state: WorkshopDomainState,
  action: WorkshopAction,
  now: string,
): WorkshopPolicyDecision {
  if (!membershipFor(actor, cohort.workspaceId)) {
    return baseDecision(false, 'WORKSPACE_MEMBERSHIP_REQUIRED', 'safe_denial');
  }
  if (isOwner(actor, cohort)) {
    return baseDecision(true, 'WORKSHOP_OWNER', 'none');
  }
  const grant = hasActiveGrant(actor, cohort, action, state, now);
  if (grant) return baseDecision(true, 'WORKSHOP_GRANT_REQUIRED', 'none');
  if (hasMatchingGrant(actor, cohort, action, state)) {
    return baseDecision(false, 'WORKSHOP_GRANT_EXPIRED', 'safe_denial');
  }
  return baseDecision(false, 'WORKSHOP_OWNER_REQUIRED', 'safe_denial');
}

export function projectWorkshopHome(
  actor: WorkshopActor,
  state: WorkshopDomainState,
): Array<WorkshopProjectionResult<OwnerCohortProjection>> {
  return state.cohorts
    .filter((cohort) => membershipFor(actor, cohort.workspaceId))
    .map((cohort) => projectCohort(actor, state, cohort.id));
}

export function projectCohort(
  actor: WorkshopActor,
  state: WorkshopDomainState,
  cohortId: string,
): WorkshopProjectionResult<OwnerCohortProjection> {
  const cohort = state.cohorts.find((candidate) => candidate.id === cohortId);
  if (!cohort) return { kind: 'denied', code: 'COHORT_NOT_FOUND' };
  const decision = decideWorkshopCohortRead(actor, cohort);
  if (!decision.allowed) return { kind: 'denied', code: decision.reasonCode };

  const sessions = state.sessions
    .filter((session) => session.cohortId === cohort.id && session.workspaceId === cohort.workspaceId)
    .sort((a, b) => a.weekNumber - b.weekNumber)
    .map((session) => ({
      id: session.id,
      weekNumber: session.weekNumber,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      timezone: session.timezone,
      status: session.status,
      recordingConsentState: session.recordingConsentState,
    }));

  if (decision.redaction === 'team_summary') {
    const firstSession = sessions[0];
    const team: CohortTeamProjection = {
      id: cohort.id,
      safeLabel: cohort.safeLabel,
      programKind: cohort.programKind,
      capacity: cohort.capacity,
      scheduledTime: firstSession
        ? { startsAt: firstSession.startsAt, endsAt: firstSession.endsAt, timezone: firstSession.timezone }
        : null,
      status: cohort.status,
      busyState: cohort.status === 'archived' || cohort.status === 'completed' ? 'cancelled' : sessions.length > 0 ? 'busy' : 'available',
    };
    return { kind: 'team_summary', data: team };
  }

  return {
    kind: 'owner_detail',
    data: {
      id: cohort.id,
      title: cohort.title,
      safeLabel: cohort.safeLabel,
      programKind: cohort.programKind,
      ...(cohort.ageBand ? { ageBand: cohort.ageBand } : {}),
      ownerId: cohort.ownerId,
      timezone: cohort.timezone,
      capacity: cohort.capacity,
      status: cohort.status,
      sessions,
      students: state.students
        .filter((student) => student.cohortId === cohort.id && student.workspaceId === cohort.workspaceId)
        .map((student) => projectStudentSensitive(student, state)),
    },
  };
}

export function projectStudentSensitive(student: StudentRecord, state: WorkshopDomainState): StudentSensitiveProjection {
  const attendance = { present: 0, absent: 0, late: 0, excused: 0, pending: 0 };
  for (const record of state.attendances.filter((candidate) =>
    candidate.studentId === student.id
      && candidate.workspaceId === student.workspaceId
      && state.sessions.some((session) =>
        session.id === candidate.sessionId
          && session.workspaceId === student.workspaceId
          && session.cohortId === student.cohortId,
      ),
  )) {
    attendance[record.status] += 1;
  }
  const homework = { assigned: 0, submitted: 0, reviewed: 0, excused: 0 };
  for (const record of state.homeworks.filter((candidate) =>
    candidate.studentId === student.id
      && candidate.workspaceId === student.workspaceId
      && candidate.cohortId === student.cohortId,
  )) {
    homework[record.status] += 1;
  }
  return {
    id: student.id,
    opaqueRef: student.opaqueRef,
    displayName: student.displayName,
    status: student.status,
    cohortId: student.cohortId,
    attendance,
    homework,
  };
}

export function projectSession(
  actor: WorkshopActor,
  state: WorkshopDomainState,
  sessionId: string,
  now = new Date().toISOString(),
): WorkshopProjectionResult<SessionOwnerProjection> {
  const session = state.sessions.find((candidate) => candidate.id === sessionId);
  const cohort = session ? state.cohorts.find((candidate) => candidate.id === session.cohortId) : undefined;
  if (!session || !cohort || session.workspaceId !== cohort.workspaceId) return { kind: 'denied', code: 'SESSION_NOT_FOUND' };
  if (!membershipFor(actor, cohort.workspaceId)) return { kind: 'denied', code: 'WORKSPACE_MEMBERSHIP_REQUIRED' };

  const studentDecision = decideWorkshopStudentRead(actor, cohort, state, now);
  if (studentDecision.allowed) {
    return {
      kind: 'owner_detail',
      data: {
        id: session.id,
        cohortId: session.cohortId,
        weekNumber: session.weekNumber,
        startsAt: session.startsAt,
        endsAt: session.endsAt,
        timezone: session.timezone,
        status: session.status,
        recordingConsentState: session.recordingConsentState,
        attendance: state.attendances
          .filter((record) => record.sessionId === session.id
            && record.workspaceId === cohort.workspaceId
            && state.students.some((student) =>
              student.id === record.studentId
                && student.workspaceId === cohort.workspaceId
                && student.cohortId === cohort.id,
            ))
          .map((record) => ({ studentId: record.studentId, status: record.status })),
      },
    };
  }

  const cohortDecision = decideWorkshopCohortRead(actor, cohort);
  if (!cohortDecision.allowed) return { kind: 'denied', code: cohortDecision.reasonCode };
  return {
    kind: 'team_summary',
    data: {
      id: session.id,
      safeLabel: cohort.safeLabel,
      programKind: cohort.programKind,
      capacity: cohort.capacity,
      scheduledTime: { startsAt: session.startsAt, endsAt: session.endsAt, timezone: session.timezone },
      status: cohort.status,
      busyState: session.status === 'cancelled' ? 'cancelled' : 'busy',
    },
  };
}

export function projectConsentSummary(
  actor: WorkshopActor,
  state: WorkshopDomainState,
  cohortId: string,
  now = new Date().toISOString(),
): { kind: 'owner_detail'; data: ConsentSummaryProjection[] } | { kind: 'denied'; code: WorkshopReasonCode } {
  const cohort = state.cohorts.find((candidate) => candidate.id === cohortId);
  if (!cohort) return { kind: 'denied', code: 'COHORT_NOT_FOUND' };
  if (!membershipFor(actor, cohort.workspaceId)) return { kind: 'denied', code: 'WORKSPACE_MEMBERSHIP_REQUIRED' };
  if (!isOwner(actor, cohort)) {
    const decision = decideWorkshopStudentRead(actor, cohort, state, now);
    if (!decision.allowed) return { kind: 'denied', code: decision.reasonCode };
  }
  return {
    kind: 'owner_detail',
    data: state.consents
      .filter((consent) => consent.workspaceId === cohort.workspaceId
        && state.students.some((student) =>
          student.id === consent.studentId
            && student.workspaceId === cohort.workspaceId
            && student.cohortId === cohort.id,
        ))
      .map((consent) => {
        const student = state.students.find((candidate) => candidate.id === consent.studentId);
        return {
          studentOpaqueRef: student?.opaqueRef ?? 'unknown',
          purpose: consent.purpose,
          state: consent.state,
          ...(consent.retainUntil ? { retainUntil: consent.retainUntil } : {}),
          policyVersion: consent.policyVersion,
        };
      }),
  };
}

function findSession(state: WorkshopDomainState, sessionId: string) {
  return state.sessions.find((session) => session.id === sessionId);
}

function findCohortForSession(state: WorkshopDomainState, sessionId: string) {
  const session = findSession(state, sessionId);
  return session
    ? state.cohorts.find((cohort) => cohort.id === session.cohortId && cohort.workspaceId === session.workspaceId)
    : undefined;
}

function findStudent(state: WorkshopDomainState, studentId: string) {
  return state.students.find((student) => student.id === studentId);
}

function auditId(state: WorkshopDomainState) {
  const id = `workshop-audit-${state.nextId}`;
  state.nextId += 1;
  return id;
}

function resourceId(state: WorkshopDomainState, prefix: string) {
  const id = `${prefix}-${state.nextId}`;
  state.nextId += 1;
  return id;
}

function appendAudit(
  state: WorkshopDomainState,
  event: Omit<WorkshopAuditEvent, 'id'>,
): string {
  if (state.failAudit === true) throw new Error('AUDIT_WRITE_FAILED');
  const id = auditId(state);
  state.auditEvents.push({ id, ...event });
  return id;
}

function restoreState(target: WorkshopDomainState, snapshot: WorkshopDomainState) {
  target.cohorts = snapshot.cohorts;
  target.sessions = snapshot.sessions;
  target.students = snapshot.students;
  target.weeklyPlans = snapshot.weeklyPlans;
  target.homeworks = snapshot.homeworks;
  target.feedback = snapshot.feedback;
  target.attendances = snapshot.attendances;
  target.consents = snapshot.consents;
  target.calendarEvents = snapshot.calendarEvents;
  target.grants = snapshot.grants;
  target.auditEvents = snapshot.auditEvents;
  target.nextId = snapshot.nextId;
  if (snapshot.failAudit === undefined) delete target.failAudit;
  else target.failAudit = snapshot.failAudit;
}

function atomic<T>(state: WorkshopDomainState, callback: () => T): T {
  const snapshot = structuredClone(state);
  try {
    return callback();
  } catch (error) {
    restoreState(state, snapshot);
    throw error;
  }
}

function failure(code: WorkshopReasonCode, currentVersion?: number): WorkshopCommandResult<never> {
  return currentVersion === undefined ? { kind: 'error', code } : { kind: 'error', code, currentVersion };
}

function auditDenied(
  state: WorkshopDomainState,
  actor: WorkshopActor,
  cohort: CohortRecord,
  action: string,
  resourceType: string,
  resourceIdValue: string,
  reason: string,
  correlationId: string,
  now: string,
  expectedVersion: number | null,
  currentVersion: number | null,
) {
  return appendAudit(state, {
    workspaceId: cohort.workspaceId,
    actorId: actor.userId,
    action,
    resourceType,
    resourceId: resourceIdValue,
    allowed: false,
    reason,
    changedFields: [],
    correlationId,
    expectedVersion,
    currentVersion,
    occurredAt: now,
  });
}

function validExpectedVersion(version: number): boolean {
  return Number.isInteger(version) && version >= 0;
}

function validAttendanceStatus(value: unknown): value is AttendanceStatus {
  return value === 'present' || value === 'absent' || value === 'late' || value === 'excused' || value === 'pending';
}

function validSubmissionStatus(value: unknown): value is SubmissionStatus {
  return value === 'submitted' || value === 'in_review' || value === 'feedback_ready' || value === 'returned';
}

function validFeedbackVisibility(value: unknown): value is FeedbackVisibility {
  return value === 'student_visible' || value === 'editor_private';
}

export function recordAttendance(input: {
  state: WorkshopDomainState;
  actor: WorkshopActor;
  sessionId: string;
  studentId: string;
  status: unknown;
  correctedReason?: string;
  expectedVersion: number;
  correlationId: string;
  now?: string;
}): WorkshopCommandResult<AttendanceRecord> {
  return atomic(input.state, () => {
    const now = input.now ?? new Date().toISOString();
    const session = findSession(input.state, input.sessionId);
    const cohort = findCohortForSession(input.state, input.sessionId);
    const student = findStudent(input.state, input.studentId);
    if (!session || !cohort) return failure('SESSION_NOT_FOUND');
    if (!student || student.cohortId !== cohort.id || student.workspaceId !== cohort.workspaceId) return failure('STUDENT_NOT_FOUND');
    if (!validAttendanceStatus(input.status)
      || !validExpectedVersion(input.expectedVersion)
      || (input.correctedReason !== undefined && (typeof input.correctedReason !== 'string' || input.correctedReason.trim().length === 0))) {
      return failure('INVALID_COMMAND');
    }
    if (session.status === 'cancelled' || session.status === 'completed') return failure('WORKSHOP_STATE_INVALID');

    const decision = decideWorkshopMutation(input.actor, cohort, input.state, 'write_workshop', now);
    if (!decision.allowed) {
      auditDenied(input.state, input.actor, cohort, 'attendance.record.denied', 'attendance', `${session.id}:${student.id}`, decision.reasonCode, input.correlationId, now, input.expectedVersion, null);
      return failure('NOT_FOUND');
    }

    const current = input.state.attendances.find((record) =>
      record.workspaceId === cohort.workspaceId && record.sessionId === session.id && record.studentId === student.id,
    );
    const currentVersion = current?.version ?? 0;
    if (input.expectedVersion !== currentVersion) {
      appendAudit(input.state, {
        workspaceId: cohort.workspaceId,
        actorId: input.actor.userId,
        action: 'attendance.record.conflict',
        resourceType: 'attendance',
        resourceId: `${session.id}:${student.id}`,
        allowed: false,
        reason: 'VERSION_CONFLICT',
        changedFields: ['status', 'correctedReason'],
        correlationId: input.correlationId,
        expectedVersion: input.expectedVersion,
        currentVersion,
        occurredAt: now,
      });
      return failure('VERSION_CONFLICT', currentVersion);
    }

    const next: AttendanceRecord = current
      ? { ...current, status: input.status, ...(input.correctedReason !== undefined ? { correctedReason: input.correctedReason } : {}), version: current.version + 1 }
      : {
          id: resourceId(input.state, 'attendance'),
          workspaceId: cohort.workspaceId,
          sessionId: session.id,
          studentId: student.id,
          status: input.status,
          ...(input.correctedReason !== undefined ? { correctedReason: input.correctedReason } : {}),
          version: 1,
        };
    if (current) {
      const index = input.state.attendances.findIndex((record) => record.id === current.id);
      input.state.attendances[index] = next;
    } else {
      input.state.attendances.push(next);
    }
    const eventId = appendAudit(input.state, {
      workspaceId: cohort.workspaceId,
      actorId: input.actor.userId,
      action: current ? 'attendance.corrected' : 'attendance.recorded',
      resourceType: 'attendance',
      resourceId: next.id,
      allowed: true,
      reason: decision.reasonCode,
      changedFields: input.correctedReason !== undefined ? ['status', 'correctedReason'] : ['status'],
      correlationId: input.correlationId,
      expectedVersion: input.expectedVersion,
      currentVersion: next.version,
      occurredAt: now,
    });
    return { kind: 'ok', data: next, auditEventId: eventId };
  });
}

export function recordHomeworkSubmission(input: {
  state: WorkshopDomainState;
  actor: WorkshopActor;
  homeworkId: string;
  status: unknown;
  text?: string;
  fileVersionId?: string;
  expectedVersion: number;
  correlationId: string;
  now?: string;
}): WorkshopCommandResult<HomeworkRecord> {
  return atomic(input.state, () => {
    const now = input.now ?? new Date().toISOString();
    const homework = input.state.homeworks.find((record) => record.id === input.homeworkId);
    const cohort = homework ? input.state.cohorts.find((candidate) => candidate.id === homework.cohortId) : undefined;
    if (!homework || !cohort || homework.workspaceId !== cohort.workspaceId) return failure('HOMEWORK_NOT_FOUND');
    if (!validSubmissionStatus(input.status)
      || !validExpectedVersion(input.expectedVersion)
      || (input.text !== undefined && typeof input.text !== 'string')
      || (input.fileVersionId !== undefined && typeof input.fileVersionId !== 'string')) return failure('INVALID_COMMAND');
    const student = findStudent(input.state, homework.studentId);
    if (!student || student.cohortId !== cohort.id || student.workspaceId !== cohort.workspaceId) return failure('STUDENT_NOT_FOUND');
    const decision = decideWorkshopMutation(input.actor, cohort, input.state, 'write_workshop', now);
    if (!decision.allowed) {
      auditDenied(input.state, input.actor, cohort, 'homework.submit.denied', 'homework', homework.id, decision.reasonCode, input.correlationId, now, input.expectedVersion, homework.version);
      return failure('NOT_FOUND');
    }
    if (input.expectedVersion !== homework.version) {
      appendAudit(input.state, {
        workspaceId: cohort.workspaceId,
        actorId: input.actor.userId,
        action: 'homework.submit.conflict',
        resourceType: 'homework',
        resourceId: homework.id,
        allowed: false,
        reason: 'VERSION_CONFLICT',
        changedFields: ['status', 'submissionStatus', 'text', 'fileVersionId'],
        correlationId: input.correlationId,
        expectedVersion: input.expectedVersion,
        currentVersion: homework.version,
        occurredAt: now,
      });
      return failure('VERSION_CONFLICT', homework.version);
    }

    const previousSubmissionStatus = homework.submissionStatus;
    const allowedSubmissionTransition = previousSubmissionStatus === undefined
      ? input.status === 'submitted'
      : input.status === previousSubmissionStatus
        || (previousSubmissionStatus === 'submitted' && (input.status === 'in_review' || input.status === 'returned'))
        || (previousSubmissionStatus === 'in_review' && (input.status === 'feedback_ready' || input.status === 'returned'))
        || (previousSubmissionStatus === 'feedback_ready' && input.status === 'returned')
        || (previousSubmissionStatus === 'returned' && input.status === 'submitted');
    if (!allowedSubmissionTransition) return failure('WORKSHOP_STATE_INVALID');

    const next: HomeworkRecord = {
      ...homework,
      status: input.status === 'feedback_ready' ? 'reviewed' : 'submitted',
      submissionStatus: input.status,
      ...(input.status === 'submitted' && (!homework.submittedAt || previousSubmissionStatus === 'returned') ? { submittedAt: now } : {}),
      ...(input.text !== undefined ? { text: input.text } : {}),
      ...(input.fileVersionId !== undefined ? { fileVersionId: input.fileVersionId } : {}),
      version: homework.version + 1,
    };
    const index = input.state.homeworks.findIndex((record) => record.id === homework.id);
    input.state.homeworks[index] = next;
    const eventId = appendAudit(input.state, {
      workspaceId: cohort.workspaceId,
      actorId: input.actor.userId,
      action: 'homework.submission.recorded',
      resourceType: 'homework',
      resourceId: homework.id,
      allowed: true,
      reason: decision.reasonCode,
      changedFields: ['status', 'submissionStatus', ...(input.text !== undefined ? ['text'] : []), ...(input.fileVersionId !== undefined ? ['fileVersionId'] : [])],
      correlationId: input.correlationId,
      expectedVersion: input.expectedVersion,
      currentVersion: next.version,
      occurredAt: now,
    });
    return { kind: 'ok', data: next, auditEventId: eventId };
  });
}

export function recordFeedback(input: {
  state: WorkshopDomainState;
  actor: WorkshopActor;
  homeworkId: string;
  feedbackId?: string;
  visibility: unknown;
  body: unknown;
  expectedVersion: number;
  correlationId: string;
  now?: string;
}): WorkshopCommandResult<FeedbackRecord> {
  return atomic(input.state, () => {
    const now = input.now ?? new Date().toISOString();
    const homework = input.state.homeworks.find((record) => record.id === input.homeworkId);
    const cohort = homework ? input.state.cohorts.find((candidate) => candidate.id === homework.cohortId) : undefined;
    if (!homework || !cohort || homework.workspaceId !== cohort.workspaceId) return failure('HOMEWORK_NOT_FOUND');
    if (!validFeedbackVisibility(input.visibility) || typeof input.body !== 'string' || input.body.trim().length === 0 || !validExpectedVersion(input.expectedVersion)) {
      return failure('INVALID_COMMAND');
    }
    const decision = decideWorkshopMutation(input.actor, cohort, input.state, 'write_workshop', now);
    if (!decision.allowed) {
      auditDenied(input.state, input.actor, cohort, 'feedback.record.denied', 'feedback', input.feedbackId ?? homework.id, decision.reasonCode, input.correlationId, now, input.expectedVersion, null);
      return failure('NOT_FOUND');
    }

    const student = findStudent(input.state, homework.studentId);
    if (!student || student.cohortId !== cohort.id || student.workspaceId !== cohort.workspaceId) return failure('STUDENT_NOT_FOUND');
    const current = input.feedbackId ? input.state.feedback.find((record) => record.id === input.feedbackId) : undefined;
    if (input.feedbackId && (!current
      || current.workspaceId !== cohort.workspaceId
      || current.homeworkId !== homework.id
      || current.studentId !== homework.studentId)) return failure('HOMEWORK_NOT_FOUND');
    const currentVersion = current?.version ?? 0;
    if (input.expectedVersion !== currentVersion) {
      appendAudit(input.state, {
        workspaceId: cohort.workspaceId,
        actorId: input.actor.userId,
        action: 'feedback.record.conflict',
        resourceType: 'feedback',
        resourceId: current?.id ?? homework.id,
        allowed: false,
        reason: 'VERSION_CONFLICT',
        changedFields: ['visibility', 'body'],
        correlationId: input.correlationId,
        expectedVersion: input.expectedVersion,
        currentVersion,
        occurredAt: now,
      });
      return failure('VERSION_CONFLICT', currentVersion);
    }

    const next: FeedbackRecord = current
      ? { ...current, visibility: input.visibility, body: input.body, version: current.version + 1 }
      : {
          id: resourceId(input.state, 'feedback'),
          workspaceId: cohort.workspaceId,
          homeworkId: homework.id,
          studentId: homework.studentId,
          authorId: input.actor.userId,
          visibility: input.visibility,
          body: input.body,
          version: 1,
        };
    if (current) {
      const index = input.state.feedback.findIndex((record) => record.id === current.id);
      input.state.feedback[index] = next;
    } else {
      input.state.feedback.push(next);
    }
    const eventId = appendAudit(input.state, {
      workspaceId: cohort.workspaceId,
      actorId: input.actor.userId,
      action: current ? 'feedback.updated' : 'feedback.recorded',
      resourceType: 'feedback',
      resourceId: next.id,
      allowed: true,
      reason: decision.reasonCode,
      changedFields: ['visibility', 'body'],
      correlationId: input.correlationId,
      expectedVersion: input.expectedVersion,
      currentVersion: next.version,
      occurredAt: now,
    });
    return { kind: 'ok', data: next, auditEventId: eventId };
  });
}

export function closeWeeklyPlan(input: {
  state: WorkshopDomainState;
  actor: WorkshopActor;
  weeklyPlanId: string;
  expectedVersion: number;
  correlationId: string;
  now?: string;
}): WorkshopCommandResult<WeeklyPlanRecord> {
  return atomic(input.state, () => {
    const now = input.now ?? new Date().toISOString();
    const plan = input.state.weeklyPlans.find((record) => record.id === input.weeklyPlanId);
    const cohort = plan ? input.state.cohorts.find((candidate) => candidate.id === plan.cohortId) : undefined;
    if (!plan || !cohort || plan.workspaceId !== cohort.workspaceId) return failure('WEEKLY_PLAN_NOT_FOUND');
    const decision = decideWorkshopMutation(input.actor, cohort, input.state, 'write_workshop', now);
    if (!decision.allowed) {
      auditDenied(input.state, input.actor, cohort, 'weekly_plan.close.denied', 'weekly_plan', plan.id, decision.reasonCode, input.correlationId, now, input.expectedVersion, plan.version);
      return failure('NOT_FOUND');
    }
    if (input.expectedVersion !== plan.version) {
      appendAudit(input.state, {
        workspaceId: cohort.workspaceId,
        actorId: input.actor.userId,
        action: 'weekly_plan.close.conflict',
        resourceType: 'weekly_plan',
        resourceId: plan.id,
        allowed: false,
        reason: 'VERSION_CONFLICT',
        changedFields: ['status', 'closedBy', 'closedAt'],
        correlationId: input.correlationId,
        expectedVersion: input.expectedVersion,
        currentVersion: plan.version,
        occurredAt: now,
      });
      return failure('VERSION_CONFLICT', plan.version);
    }
    if (plan.status === 'closed') return failure('WORKSHOP_STATE_INVALID');

    const sessions = input.state.sessions.filter((session) =>
      session.workspaceId === cohort.workspaceId
        && session.cohortId === cohort.id
        && session.weekNumber === plan.weekNumber
        && session.status !== 'cancelled',
    );
    const students = input.state.students.filter((student) =>
      student.workspaceId === cohort.workspaceId && student.cohortId === cohort.id && student.status !== 'withdrawn',
    );
    const missingAttendance = sessions.some((session) => students.some((student) => {
      const attendance = input.state.attendances.find((record) =>
        record.workspaceId === cohort.workspaceId && record.sessionId === session.id && record.studentId === student.id,
      );
      return !attendance || attendance.status === 'pending';
    }));
    const assignments = input.state.homeworks.filter((homework) =>
      homework.workspaceId === cohort.workspaceId && homework.cohortId === cohort.id && homework.weeklyPlanId === plan.id,
    );
    const missingHomework = assignments.some((homework) => homework.status === 'assigned');
    const missingFeedback = assignments.some((homework) =>
      (homework.status === 'submitted' || homework.status === 'reviewed')
        && !input.state.feedback.some((feedback) =>
          feedback.workspaceId === cohort.workspaceId
            && feedback.homeworkId === homework.id
            && feedback.studentId === homework.studentId
            && feedback.visibility === 'student_visible',
        ),
    );
    if (missingAttendance || missingHomework || missingFeedback) {
      appendAudit(input.state, {
        workspaceId: cohort.workspaceId,
        actorId: input.actor.userId,
        action: 'weekly_plan.close.denied',
        resourceType: 'weekly_plan',
        resourceId: plan.id,
        allowed: false,
        reason: 'WEEK_CLOSE_PREREQUISITE_MISSING',
        changedFields: [],
        correlationId: input.correlationId,
        expectedVersion: input.expectedVersion,
        currentVersion: plan.version,
        occurredAt: now,
      });
      return failure('WEEK_CLOSE_PREREQUISITE_MISSING');
    }

    const next: WeeklyPlanRecord = { ...plan, status: 'closed', closedBy: input.actor.userId, closedAt: now, version: plan.version + 1 };
    const index = input.state.weeklyPlans.findIndex((record) => record.id === plan.id);
    input.state.weeklyPlans[index] = next;
    const eventId = appendAudit(input.state, {
      workspaceId: cohort.workspaceId,
      actorId: input.actor.userId,
      action: 'weekly_plan.closed',
      resourceType: 'weekly_plan',
      resourceId: plan.id,
      allowed: true,
      reason: decision.reasonCode,
      changedFields: ['status', 'closedBy', 'closedAt'],
      correlationId: input.correlationId,
      expectedVersion: input.expectedVersion,
      currentVersion: next.version,
      occurredAt: now,
    });
    return { kind: 'ok', data: next, auditEventId: eventId };
  });
}

function validTimezone(timezone: string): boolean {
  if (typeof timezone !== 'string' || (timezone !== 'UTC' && !timezone.includes('/'))) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format();
    return true;
  } catch {
    return false;
  }
}

function timestamp(value: string): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function overlaps(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA;
}

function inCohortDateRange(cohort: CohortRecord, startsAt: number, endsAt: number): boolean {
  const cohortStart = Date.parse(`${cohort.startsOn}T00:00:00.000Z`);
  if (!Number.isFinite(cohortStart) || startsAt < cohortStart) return false;
  if (!cohort.endsOn) return true;
  const cohortEnd = Date.parse(`${cohort.endsOn}T23:59:59.999Z`);
  return Number.isFinite(cohortEnd) && endsAt <= cohortEnd;
}

type ProposedSession = { session: WorkshopSessionRecord; startsAt: string; endsAt: string; timezone: string };

export function rescheduleSession(input: {
  state: WorkshopDomainState;
  actor: WorkshopActor;
  sessionId: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  scope: unknown;
  expectedVersion: number;
  correlationId: string;
  now?: string;
}): WorkshopCommandResult<{ sessionIds: string[]; startsAt: string; endsAt: string; timezone: string }> {
  return atomic(input.state, () => {
    const now = input.now ?? new Date().toISOString();
    const session = findSession(input.state, input.sessionId);
    const cohort = findCohortForSession(input.state, input.sessionId);
    if (!session || !cohort) return failure('SESSION_NOT_FOUND');
    const decision = decideWorkshopMutation(input.actor, cohort, input.state, 'reschedule', now);
    if (!decision.allowed) {
      auditDenied(input.state, input.actor, cohort, 'session.reschedule.denied', 'workshop_session', session.id, decision.reasonCode, input.correlationId, now, input.expectedVersion, session.version);
      return failure('NOT_FOUND');
    }
    if (!validExpectedVersion(input.expectedVersion) || input.expectedVersion !== session.version) {
      appendAudit(input.state, {
        workspaceId: cohort.workspaceId,
        actorId: input.actor.userId,
        action: 'session.reschedule.conflict',
        resourceType: 'workshop_session',
        resourceId: session.id,
        allowed: false,
        reason: 'VERSION_CONFLICT',
        changedFields: ['startsAt', 'endsAt', 'timezone'],
        correlationId: input.correlationId,
        expectedVersion: input.expectedVersion,
        currentVersion: session.version,
        occurredAt: now,
      });
      return failure('VERSION_CONFLICT', session.version);
    }
    if (input.scope !== 'only_this_session' && input.scope !== 'this_and_following') return failure('RESCHEDULE_SCOPE_REQUIRED');
    if (!validTimezone(input.timezone)) return failure('INVALID_TIMEZONE');
    const newStart = timestamp(input.startsAt);
    const newEnd = timestamp(input.endsAt);
    if (newStart === null || newEnd === null || newEnd <= newStart || !inCohortDateRange(cohort, newStart, newEnd)) return failure('INVALID_TIME_RANGE');
    if (session.status === 'completed' || session.status === 'cancelled') return failure('WORKSHOP_STATE_INVALID');

    const currentStart = timestamp(session.startsAt);
    const currentEnd = timestamp(session.endsAt);
    if (currentStart === null || currentEnd === null || currentEnd <= currentStart) return failure('WORKSHOP_STATE_INVALID');

    const affected = input.scope === 'only_this_session'
      ? [session]
      : input.state.sessions.filter((candidate) =>
          candidate.workspaceId === cohort.workspaceId
            && candidate.cohortId === session.cohortId
            && candidate.weekNumber >= session.weekNumber
            && candidate.status !== 'completed'
            && candidate.status !== 'cancelled'
            && candidate.seriesId === session.seriesId,
        );
    const delta = newStart - currentStart;
    const proposals: ProposedSession[] = affected.map((candidate) => {
      if (candidate.id === session.id) return { session: candidate, startsAt: input.startsAt, endsAt: input.endsAt, timezone: input.timezone };
      const candidateStartValue = timestamp(candidate.startsAt);
      const candidateEndValue = timestamp(candidate.endsAt);
      if (candidateStartValue === null || candidateEndValue === null) return { session: candidate, startsAt: '', endsAt: '', timezone: input.timezone };
      const candidateStart = candidateStartValue + delta;
      const candidateEnd = candidateEndValue + delta;
      return { session: candidate, startsAt: new Date(candidateStart).toISOString(), endsAt: new Date(candidateEnd).toISOString(), timezone: input.timezone };
    });
    const affectedIds = new Set(proposals.map((proposal) => proposal.session.id));

    for (const proposal of proposals) {
      const proposedStart = timestamp(proposal.startsAt);
      const proposedEnd = timestamp(proposal.endsAt);
      if (proposedStart === null || proposedEnd === null || proposedEnd <= proposedStart || !inCohortDateRange(cohort, proposedStart, proposedEnd)) return failure('INVALID_TIME_RANGE');
      for (const other of input.state.sessions) {
        if (affectedIds.has(other.id) || other.status === 'cancelled') continue;
        const otherCohort = input.state.cohorts.find((candidate) => candidate.id === other.cohortId);
        if (!otherCohort
          || other.workspaceId !== cohort.workspaceId
          || otherCohort.workspaceId !== cohort.workspaceId
          || otherCohort.ownerId !== cohort.ownerId) continue;
        if (overlaps(proposedStart, proposedEnd, Date.parse(other.startsAt), Date.parse(other.endsAt))) {
          appendAudit(input.state, {
            workspaceId: cohort.workspaceId,
            actorId: input.actor.userId,
            action: 'calendar.conflict.detected',
            resourceType: 'workshop_session',
            resourceId: proposal.session.id,
            allowed: false,
            reason: 'CALENDAR_CONFLICT',
            changedFields: [],
            correlationId: input.correlationId,
            expectedVersion: input.expectedVersion,
            currentVersion: session.version,
            occurredAt: now,
          });
          return failure('CALENDAR_CONFLICT');
        }
      }
      for (const event of input.state.calendarEvents) {
        if (event.status === 'cancelled' || event.ownerId !== cohort.ownerId || event.workspaceId !== cohort.workspaceId || event.visibility !== 'private') continue;
        if (!['work', 'workshop', 'meeting', 'delivery'].includes(event.kind)) continue;
        if (event.resourceId && affectedIds.has(event.resourceId)) continue;
        if (overlaps(proposedStart, proposedEnd, Date.parse(event.startsAt), Date.parse(event.endsAt))) {
          appendAudit(input.state, {
            workspaceId: cohort.workspaceId,
            actorId: input.actor.userId,
            action: 'calendar.conflict.detected',
            resourceType: 'calendar_entry',
            resourceId: event.id,
            allowed: false,
            reason: 'CALENDAR_CONFLICT',
            changedFields: [],
            correlationId: input.correlationId,
            expectedVersion: input.expectedVersion,
            currentVersion: session.version,
            occurredAt: now,
          });
          return failure('CALENDAR_CONFLICT');
        }
      }
    }

    for (const proposal of proposals) {
      const current = input.state.sessions.find((candidate) => candidate.id === proposal.session.id);
      if (!current) continue;
      current.startsAt = proposal.startsAt;
      current.endsAt = proposal.endsAt;
      current.timezone = proposal.timezone;
      current.version += 1;
      for (const event of input.state.calendarEvents.filter((candidate) =>
        candidate.kind === 'workshop'
          && candidate.resourceId === current.id
          && candidate.workspaceId === cohort.workspaceId
          && candidate.ownerId === cohort.ownerId,
      )) {
        event.startsAt = proposal.startsAt;
        event.endsAt = proposal.endsAt;
        event.timezone = proposal.timezone;
        event.version += 1;
        appendAudit(input.state, {
          workspaceId: cohort.workspaceId,
          actorId: input.actor.userId,
          action: 'calendar.entry.updated',
          resourceType: 'calendar_entry',
          resourceId: event.id,
          allowed: true,
          reason: decision.reasonCode,
          changedFields: ['startsAt', 'endsAt', 'timezone'],
          correlationId: input.correlationId,
          expectedVersion: event.version - 1,
          currentVersion: event.version,
          occurredAt: now,
        });
      }
    }
    const eventId = appendAudit(input.state, {
      workspaceId: cohort.workspaceId,
      actorId: input.actor.userId,
      action: 'session.rescheduled',
      resourceType: 'workshop_session',
      resourceId: session.id,
      allowed: true,
      reason: decision.reasonCode,
      changedFields: ['startsAt', 'endsAt', 'timezone', 'scope'],
      correlationId: input.correlationId,
      expectedVersion: input.expectedVersion,
      currentVersion: session.version,
      occurredAt: now,
    });
    return {
      kind: 'ok',
      data: { sessionIds: proposals.map((proposal) => proposal.session.id), startsAt: input.startsAt, endsAt: input.endsAt, timezone: input.timezone },
      auditEventId: eventId,
    };
  });
}

export function isWorkshopResource(resourceType: string): boolean {
  return resourceType === 'cohort'
    || resourceType === 'student_record'
    || resourceType === 'workshop_session'
    || resourceType === 'attendance'
    || resourceType === 'homework'
    || resourceType === 'feedback'
    || resourceType === 'consent_record';
}

export const isEditorialWorkshopResource = isWorkshopResource;
