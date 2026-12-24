import type {
  CalendarEventRecord,
  CohortRecord,
  CohortStatus,
  WorkshopActor,
  WorkshopAuditEvent,
  WorkshopKind,
  WorkshopSessionRecord,
  StudentRecord,
} from './workshop-policy.js';
import { istanbulToday } from './istanbul-date.js';

/**
 * Pure workshop operations domain.
 *
 * This module deliberately owns no HTTP, database, clock, or identity provider.
 * The state passed to a command is a deterministic domain fixture.  A real
 * adapter must preserve the same owner, version, overlap, and audit gates.
 */

export type EditorProfileStatus = 'active' | 'paused' | 'archived';
export type AvailabilityWindow = {
  /** ISO weekday: Monday=1 ... Sunday=7. */
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};

export type EditorProfileRecord = {
  id: string;
  workspaceId: string;
  userId: string;
  displayName: string;
  headline?: string;
  bio?: string;
  timezone: string;
  availability: AvailabilityWindow[];
  status: EditorProfileStatus;
  version: number;
};

export type OperationalCohort = CohortRecord & {
  profileId: string;
  description?: string;
};

export type StudentSensitiveFields = {
  /** Opaque reference only; the domain never requires raw guardian contact data. */
  birthDate?: string;
  accessibilityNote?: string;
};

export type OperationalStudent = StudentRecord & {
  joinedOn: string;
  version: number;
  sensitive?: StudentSensitiveFields;
  archivedAt?: string;
  archivedBy?: string;
  archiveReason?: string;
};

export type RecurringScheduleStatus = 'active' | 'paused' | 'cancelled';

export type RecurringScheduleRecord = {
  id: string;
  workspaceId: string;
  cohortId: string;
  profileId: string;
  ownerId: string;
  windows: AvailabilityWindow[];
  startsOn: string;
  endsOn?: string;
  occurrenceCount?: number;
  intervalWeeks: number;
  timezone: string;
  status: RecurringScheduleStatus;
  seriesId: string;
  version: number;
};

export type OperationalSession = WorkshopSessionRecord & {
  scheduleId: string;
  localDate: string;
  sessionNumber: number;
  windowKey: string;
};

export type WorkshopOperationsState = {
  profiles: EditorProfileRecord[];
  cohorts: OperationalCohort[];
  students: OperationalStudent[];
  schedules: RecurringScheduleRecord[];
  sessions: OperationalSession[];
  calendarEvents: CalendarEventRecord[];
  auditEvents: WorkshopAuditEvent[];
  nextId: number;
  failAudit?: boolean;
};

export type WorkshopOperationsReasonCode =
  | 'NOT_FOUND'
  | 'WORKSPACE_MEMBERSHIP_REQUIRED'
  | 'INVALID_COMMAND'
  | 'INVALID_TIMEZONE'
  | 'INVALID_TIME_RANGE'
  | 'INVALID_AVAILABILITY'
  | 'AVAILABILITY_OVERLAP'
  | 'DUPLICATE_AVAILABILITY'
  | 'PROFILE_NOT_FOUND'
  | 'PROFILE_ALREADY_EXISTS'
  | 'PROFILE_OWNER_REQUIRED'
  | 'PROFILE_STATE_INVALID'
  | 'TIMEZONE_LOCKED'
  | 'AVAILABILITY_BREAKS_SCHEDULE'
  | 'COHORT_NOT_FOUND'
  | 'COHORT_ALREADY_EXISTS'
  | 'COHORT_OWNER_REQUIRED'
  | 'COHORT_STATE_INVALID'
  | 'COHORT_CAPACITY_INVALID'
  | 'COHORT_CAPACITY_REACHED'
  | 'STUDENT_NOT_FOUND'
  | 'DUPLICATE_STUDENT'
  | 'STUDENT_ARCHIVE_INVALID'
  | 'SCHEDULE_NOT_FOUND'
  | 'SCHEDULE_ALREADY_EXISTS'
  | 'SCHEDULE_OVERLAP'
  | 'SCHEDULE_REPLAN_REQUIRED'
  | 'SCHEDULE_RANGE_EMPTY'
  | 'SESSION_GENERATION_LIMIT'
  | 'OUTSIDE_AVAILABILITY'
  | 'TIMEZONE_MISMATCH'
  | 'CALENDAR_CONFLICT'
  | 'VERSION_CONFLICT';

export type WorkshopOperationsResult<T> =
  | { kind: 'ok'; data: T; auditEventId: string }
  | { kind: 'error'; code: WorkshopOperationsReasonCode; currentVersion?: number };

export type WorkshopProjectionResult<T> =
  | { kind: 'owner_detail'; data: T }
  | { kind: 'team_summary'; data: T }
  | { kind: 'denied'; code: WorkshopOperationsReasonCode };

export type OwnerProfileProjection = {
  id: string;
  userId: string;
  displayName: string;
  headline?: string;
  bio?: string;
  timezone: string;
  availability: AvailabilityWindow[];
  status: EditorProfileStatus;
  version: number;
};

export type TeamProfileProjection = {
  profileId: string;
  displayName: string;
  headline?: string;
  timezone: string;
  availableDays: number[];
  activeCohortCount: number;
  upcomingSessionCount: number;
};

export type OwnerStudentProjection = {
  id: string;
  opaqueRef: string;
  displayName: string;
  guardianRef?: string;
  birthDate?: string;
  accessibilityNote?: string;
  status: OperationalStudent['status'];
  joinedOn: string;
  archivedAt?: string;
  archiveReason?: string;
  version: number;
};

export type TeamCohortProjection = {
  id: string;
  safeLabel: string;
  programKind: WorkshopKind;
  capacity: number;
  enrolledCount: number;
  ownerProfileId: string;
  scheduledTime: { startsAt: string; endsAt: string; timezone: string } | null;
  status: CohortStatus;
  busyState: 'busy' | 'available' | 'cancelled';
};

export type OwnerCohortProjection = {
  id: string;
  title: string;
  safeLabel: string;
  description?: string;
  programKind: WorkshopKind;
  ageBand?: string;
  ownerId: string;
  profileId: string;
  timezone: string;
  capacity: number;
  status: CohortStatus;
  version: number;
  schedules: Array<{
    id: string;
    windows: AvailabilityWindow[];
    startsOn: string;
    endsOn?: string;
    intervalWeeks: number;
    timezone: string;
    status: RecurringScheduleStatus;
    version: number;
  }>;
  sessions: Array<Pick<OperationalSession, 'id' | 'localDate' | 'weekNumber' | 'startsAt' | 'endsAt' | 'timezone' | 'status' | 'version'>>;
  students: OwnerStudentProjection[];
};

export type SessionGenerationInput = {
  cohortStartsOn: string;
  cohortEndsOn?: string;
  startsOn: string;
  endsOn?: string;
  occurrenceCount?: number;
  intervalWeeks: number;
  timezone: string;
  windows: AvailabilityWindow[];
};

export type GeneratedWorkshopOccurrence = {
  localDate: string;
  window: AvailabilityWindow;
  windowKey: string;
  startsAt: string;
  endsAt: string;
  weekNumber: number;
};

export type CreateEditorProfileInput = {
  state: WorkshopOperationsState;
  actor: WorkshopActor;
  workspaceId: string;
  displayName: unknown;
  headline?: unknown;
  bio?: unknown;
  timezone: unknown;
  availability?: unknown;
  correlationId: string;
  now?: string;
};

export type UpdateEditorProfileInput = {
  state: WorkshopOperationsState;
  actor: WorkshopActor;
  profileId: string;
  patch: unknown;
  expectedVersion: number;
  correlationId: string;
  now?: string;
};

export type CreateCohortInput = {
  state: WorkshopOperationsState;
  actor: WorkshopActor;
  workspaceId: string;
  profileId: string;
  title: unknown;
  safeLabel: unknown;
  description?: unknown;
  programKind: unknown;
  ageBand?: unknown;
  capacity: unknown;
  startsOn: unknown;
  endsOn?: unknown;
  timezone?: unknown;
  correlationId: string;
  now?: string;
};

export type UpdateCohortInput = {
  state: WorkshopOperationsState;
  actor: WorkshopActor;
  cohortId: string;
  patch: unknown;
  expectedVersion: number;
  correlationId: string;
  now?: string;
};

export type AddStudentInput = {
  state: WorkshopOperationsState;
  actor: WorkshopActor;
  cohortId: string;
  student: unknown;
  correlationId: string;
  now?: string;
};

export type ArchiveStudentInput = {
  state: WorkshopOperationsState;
  actor: WorkshopActor;
  studentId: string;
  archiveReason: unknown;
  expectedVersion: number;
  correlationId: string;
  now?: string;
};

export type CreateRecurringScheduleInput = {
  state: WorkshopOperationsState;
  actor: WorkshopActor;
  cohortId: string;
  profileId?: string;
  windows: unknown;
  startsOn?: unknown;
  endsOn?: unknown;
  occurrenceCount?: unknown;
  intervalWeeks?: unknown;
  timezone?: unknown;
  correlationId: string;
  now?: string;
};

export type UpdateRecurringScheduleInput = {
  state: WorkshopOperationsState;
  actor: WorkshopActor;
  scheduleId: string;
  patch: unknown;
  expectedVersion: number;
  applyToFuture?: unknown;
  correlationId: string;
  now?: string;
};

type Validation<T> = { ok: true; value: T } | { ok: false; code: WorkshopOperationsReasonCode };
type ObjectValue = Record<string, unknown>;

const MAX_GENERATED_SESSIONS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;
const PROFILE_PATCH_FIELDS = new Set(['displayName', 'headline', 'bio', 'timezone', 'availability', 'status']);
const COHORT_PATCH_FIELDS = new Set(['title', 'safeLabel', 'description', 'programKind', 'ageBand', 'capacity', 'startsOn', 'endsOn', 'timezone', 'status']);
const SCHEDULE_PATCH_FIELDS = new Set(['windows', 'startsOn', 'endsOn', 'occurrenceCount', 'intervalWeeks', 'timezone', 'status']);

export function createWorkshopOperationsState(overrides: Partial<WorkshopOperationsState> = {}): WorkshopOperationsState {
  return {
    profiles: [],
    cohorts: [],
    students: [],
    schedules: [],
    sessions: [],
    calendarEvents: [],
    auditEvents: [],
    nextId: 1,
    ...overrides,
  };
}

function objectValue(value: unknown): ObjectValue | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as ObjectValue : null;
}

function nonEmptyText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;
}

function optionalText(value: unknown, max: number): value is string | null | undefined {
  return value === undefined || value === null || (typeof value === 'string' && value.trim().length <= max);
}

function validExpectedVersion(value: number): boolean {
  return Number.isInteger(value) && value >= 1;
}

export function isValidTimezone(timezone: unknown): timezone is string {
  if (typeof timezone !== 'string' || timezone.length === 0 || (timezone !== 'UTC' && !timezone.includes('/'))) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format();
    return true;
  } catch {
    return false;
  }
}

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 0) - 1, day ?? 0));
  return date.getUTCFullYear() === year && date.getUTCMonth() === (month ?? 0) - 1 && date.getUTCDate() === day;
}

function dateMs(value: string): number {
  const [year, month, day] = value.split('-').map(Number);
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

function addDays(value: string, days: number): string {
  return new Date(dateMs(value) + days * DAY_MS).toISOString().slice(0, 10);
}

function isoWeekday(value: string): number {
  const day = new Date(dateMs(value)).getUTCDay();
  return day === 0 ? 7 : day;
}

function minutes(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : -1;
}

function validClock(value: unknown, allowEndOfDay = true): value is string {
  if (typeof value !== 'string' || !/^([01]\d|2[0-4]):[0-5]\d$/.test(value)) return false;
  if (!allowEndOfDay && value === '24:00') return false;
  return value !== '24:01' && value !== '24:30' && value !== '24:59';
}

function windowKey(window: AvailabilityWindow): string {
  return `${window.dayOfWeek}:${window.startTime}-${window.endTime}`;
}

function windowsOverlap(a: AvailabilityWindow, b: AvailabilityWindow): boolean {
  return a.dayOfWeek === b.dayOfWeek
    && minutes(a.startTime) < minutes(b.endTime)
    && minutes(b.startTime) < minutes(a.endTime);
}

function validateWindows(value: unknown, allowEmpty = false): Validation<AvailabilityWindow[]> {
  if (!Array.isArray(value) || (!allowEmpty && value.length === 0)) return { ok: false, code: 'INVALID_AVAILABILITY' };
  const result: AvailabilityWindow[] = [];
  for (const candidate of value) {
    const record = objectValue(candidate);
    const day = record?.dayOfWeek;
    const start = record?.startTime;
    const end = record?.endTime;
    if (!Number.isInteger(day) || (day as number) < 1 || (day as number) > 7 || !validClock(start) || !validClock(end)) {
      return { ok: false, code: 'INVALID_AVAILABILITY' };
    }
    const next: AvailabilityWindow = { dayOfWeek: day as number, startTime: start as string, endTime: end as string };
    if (minutes(next.startTime) >= minutes(next.endTime) || next.startTime === '24:00') {
      return { ok: false, code: 'INVALID_AVAILABILITY' };
    }
    if (result.some((window) => windowKey(window) === windowKey(next))) return { ok: false, code: 'DUPLICATE_AVAILABILITY' };
    if (result.some((window) => windowsOverlap(window, next))) return { ok: false, code: 'AVAILABILITY_OVERLAP' };
    result.push(next);
  }
  return { ok: true, value: result.sort((a, b) => a.dayOfWeek - b.dayOfWeek || minutes(a.startTime) - minutes(b.startTime)) };
}

function windowsEqual(a: AvailabilityWindow[], b: AvailabilityWindow[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].sort((x, y) => windowKey(x).localeCompare(windowKey(y)));
  const right = [...b].sort((x, y) => windowKey(x).localeCompare(windowKey(y)));
  return left.every((window, index) => windowKey(window) === windowKey(right[index]!));
}

function windowWithinAvailability(window: AvailabilityWindow, availability: AvailabilityWindow[]): boolean {
  return availability.some((available) => available.dayOfWeek === window.dayOfWeek
    && minutes(available.startTime) <= minutes(window.startTime)
    && minutes(available.endTime) >= minutes(window.endTime));
}

function isMember(actor: WorkshopActor, workspaceId: string): boolean {
  return actor.active !== false && actor.memberships.some((membership) =>
    membership.workspaceId === workspaceId && membership.userId === actor.userId);
}

function ownerOf(actor: WorkshopActor, ownerId: string): boolean {
  return actor.userId === ownerId;
}

function idFor(state: WorkshopOperationsState, prefix: string): string {
  const value = `${prefix}-${state.nextId}`;
  state.nextId += 1;
  return value;
}

function appendAudit(state: WorkshopOperationsState, event: Omit<WorkshopAuditEvent, 'id'>): string {
  if (state.failAudit === true) throw new Error('AUDIT_WRITE_FAILED');
  const id = idFor(state, 'workshop-operations-audit');
  state.auditEvents.push({ id, ...event });
  return id;
}

function restoreState(target: WorkshopOperationsState, snapshot: WorkshopOperationsState): void {
  target.profiles = snapshot.profiles;
  target.cohorts = snapshot.cohorts;
  target.students = snapshot.students;
  target.schedules = snapshot.schedules;
  target.sessions = snapshot.sessions;
  target.calendarEvents = snapshot.calendarEvents;
  target.auditEvents = snapshot.auditEvents;
  target.nextId = snapshot.nextId;
  if (snapshot.failAudit === undefined) delete target.failAudit;
  else target.failAudit = snapshot.failAudit;
}

function atomic<T>(state: WorkshopOperationsState, callback: () => T): T {
  const snapshot = structuredClone(state);
  try {
    return callback();
  } catch (error) {
    restoreState(state, snapshot);
    throw error;
  }
}

function nowOf(value: string | undefined): string {
  return value ?? new Date().toISOString();
}

function rejection<T>(input: {
  state: WorkshopOperationsState;
  actor: WorkshopActor;
  workspaceId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  code: WorkshopOperationsReasonCode;
  correlationId: string;
  now: string;
  expectedVersion?: number | null;
  currentVersion?: number | null;
  resultCode?: WorkshopOperationsReasonCode;
}): WorkshopOperationsResult<T> {
  appendAudit(input.state, {
    workspaceId: input.workspaceId,
    actorId: input.actor.userId,
    action: `${input.action}.denied`,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    allowed: false,
    reason: input.code,
    changedFields: [],
    correlationId: input.correlationId,
    expectedVersion: input.expectedVersion ?? null,
    currentVersion: input.currentVersion ?? null,
    occurredAt: input.now,
  });
  const currentVersion = typeof input.currentVersion === 'number' ? input.currentVersion : undefined;
  const hasCurrentVersion = currentVersion !== undefined;
  return !hasCurrentVersion && input.resultCode === undefined
    ? { kind: 'error', code: input.code }
    : hasCurrentVersion && input.resultCode === undefined
      ? { kind: 'error', code: input.code, currentVersion }
      : hasCurrentVersion
        ? { kind: 'error', code: input.resultCode!, currentVersion }
        : { kind: 'error', code: input.resultCode! };
}

function success<T>(data: T, auditEventId: string): WorkshopOperationsResult<T> {
  return { kind: 'ok', data, auditEventId };
}

function ownerDenied<T>(input: Omit<Parameters<typeof rejection>[0], 'code' | 'resultCode'>, reason: WorkshopOperationsReasonCode): WorkshopOperationsResult<T> {
  return rejection({ ...input, code: reason, resultCode: 'NOT_FOUND' });
}

function parseOptionalText(value: unknown, max: number): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim().slice(0, max) : undefined;
}

function parseDateFromNow(now: string): string {
  const date = now.slice(0, 10);
  return validDate(date) ? date : istanbulToday();
}

function cohortFor(state: WorkshopOperationsState, cohortId: string): OperationalCohort | undefined {
  return state.cohorts.find((cohort) => cohort.id === cohortId);
}

function profileFor(state: WorkshopOperationsState, profileId: string): EditorProfileRecord | undefined {
  return state.profiles.find((profile) => profile.id === profileId);
}

function scheduleFor(state: WorkshopOperationsState, scheduleId: string): RecurringScheduleRecord | undefined {
  return state.schedules.find((schedule) => schedule.id === scheduleId);
}

function activeEnrollmentCount(state: WorkshopOperationsState, cohortId: string): number {
  return state.students.filter((student) => student.cohortId === cohortId && student.status !== 'withdrawn' && student.status !== 'completed').length;
}

function sessionDateIsInside(session: OperationalSession, startsOn: string, endsOn: string | undefined): boolean {
  return session.localDate >= startsOn && (endsOn === undefined || session.localDate <= endsOn);
}

function statusTransitionAllowed(current: CohortStatus, next: CohortStatus): boolean {
  if (current === next) return true;
  if (current === 'planned') return next === 'active' || next === 'archived';
  if (current === 'active') return next === 'completed' || next === 'archived';
  if (current === 'completed') return next === 'archived';
  return false;
}

function profileStatusTransitionAllowed(current: EditorProfileStatus, next: EditorProfileStatus): boolean {
  if (current === next) return true;
  if (current === 'active') return next === 'paused' || next === 'archived';
  if (current === 'paused') return next === 'active' || next === 'archived';
  return false;
}

function scheduleWindowsInsideProfile(scheduleWindows: AvailabilityWindow[], profile: EditorProfileRecord): boolean {
  return scheduleWindows.every((window) => windowWithinAvailability(window, profile.availability));
}

function scheduleGenerationInput(schedule: RecurringScheduleRecord, cohort: OperationalCohort): SessionGenerationInput {
  return {
    cohortStartsOn: cohort.startsOn,
    ...(cohort.endsOn !== undefined ? { cohortEndsOn: cohort.endsOn } : {}),
    startsOn: schedule.startsOn,
    ...(schedule.endsOn !== undefined ? { endsOn: schedule.endsOn } : {}),
    ...(schedule.occurrenceCount !== undefined ? { occurrenceCount: schedule.occurrenceCount } : {}),
    intervalWeeks: schedule.intervalWeeks,
    timezone: schedule.timezone,
    windows: schedule.windows,
  };
}

function localParts(instant: number, timezone: string): { year: number; month: number; day: number; hour: number; minute: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      calendar: 'iso8601',
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date(instant));
    const value = (name: string) => Number(parts.find((part) => part.type === name)?.value);
    const result = { year: value('year'), month: value('month'), day: value('day'), hour: value('hour'), minute: value('minute') };
    return Object.values(result).every(Number.isFinite) ? result : null;
  } catch {
    return null;
  }
}

function partsAsUtcMs(parts: { year: number; month: number; day: number; hour: number; minute: number }): number {
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

/** Convert a local wall-clock date/time into an ISO instant, rejecting DST gaps. */
export function localDateTimeToUtcIso(date: string, time: string, timezone: string): string | null {
  if (!validDate(date) || !validClock(time) || !isValidTimezone(timezone)) return null;
  const effectiveDate = time === '24:00' ? addDays(date, 1) : date;
  const effectiveTime = time === '24:00' ? '00:00' : time;
  const hour = Number(effectiveTime.slice(0, 2));
  const minute = Number(effectiveTime.slice(3, 5));
  const desired = { ...(() => { const [year, month, day] = effectiveDate.split('-').map(Number); return { year: year ?? 0, month: month ?? 0, day: day ?? 0 }; })(), hour, minute };
  const naive = partsAsUtcMs(desired);
  let candidate = naive;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const observed = localParts(candidate, timezone);
    if (!observed) return null;
    candidate = naive - (partsAsUtcMs(observed) - candidate);
  }
  const finalParts = localParts(candidate, timezone);
  if (!finalParts || partsAsUtcMs(finalParts) !== naive) return null;
  return new Date(candidate).toISOString();
}

export function generateRecurringSessions(input: SessionGenerationInput): Validation<GeneratedWorkshopOccurrence[]> {
  if (!validDate(input.cohortStartsOn) || (input.cohortEndsOn !== undefined && !validDate(input.cohortEndsOn))
    || !validDate(input.startsOn) || (input.endsOn !== undefined && !validDate(input.endsOn))
    || (input.cohortEndsOn !== undefined && input.cohortEndsOn < input.cohortStartsOn)
    || (input.endsOn !== undefined && input.endsOn < input.startsOn)
    || input.startsOn < input.cohortStartsOn
    || (input.cohortEndsOn !== undefined && input.endsOn !== undefined && input.endsOn > input.cohortEndsOn)
    || !isValidTimezone(input.timezone)
    || !Number.isInteger(input.intervalWeeks) || input.intervalWeeks < 1 || input.intervalWeeks > 12) {
    return { ok: false, code: 'INVALID_TIME_RANGE' };
  }
  const windows = validateWindows(input.windows, false);
  if (!windows.ok) return windows;
  if (input.occurrenceCount !== undefined && (!Number.isInteger(input.occurrenceCount) || input.occurrenceCount < 1 || input.occurrenceCount > MAX_GENERATED_SESSIONS)) {
    return { ok: false, code: 'SESSION_GENERATION_LIMIT' };
  }
  const lastDate = input.endsOn ?? input.cohortEndsOn;
  if (!lastDate) return { ok: false, code: 'INVALID_TIME_RANGE' };
  const occurrences: GeneratedWorkshopOccurrence[] = [];
  const anchorMs = dateMs(input.startsOn);
  for (let date = input.startsOn; date <= lastDate; date = addDays(date, 1)) {
    const weekIndex = Math.floor((dateMs(date) - anchorMs) / (7 * DAY_MS));
    if (weekIndex % input.intervalWeeks !== 0) continue;
    for (const window of windows.value) {
      if (window.dayOfWeek !== isoWeekday(date)) continue;
      const startsAt = localDateTimeToUtcIso(date, window.startTime, input.timezone);
      const endsAt = localDateTimeToUtcIso(date, window.endTime, input.timezone);
      if (!startsAt || !endsAt || Date.parse(endsAt) <= Date.parse(startsAt)) return { ok: false, code: 'INVALID_TIME_RANGE' };
      occurrences.push({
        localDate: date,
        window,
        windowKey: windowKey(window),
        startsAt,
        endsAt,
        weekNumber: Math.floor((dateMs(date) - dateMs(input.cohortStartsOn)) / (7 * DAY_MS)) + 1,
      });
      if (occurrences.length > MAX_GENERATED_SESSIONS) return { ok: false, code: 'SESSION_GENERATION_LIMIT' };
      if (input.occurrenceCount !== undefined && occurrences.length === input.occurrenceCount) return { ok: true, value: occurrences };
    }
  }
  if (occurrences.length === 0) return { ok: false, code: 'SCHEDULE_RANGE_EMPTY' };
  if (input.occurrenceCount !== undefined && occurrences.length !== input.occurrenceCount) return { ok: false, code: 'SCHEDULE_RANGE_EMPTY' };
  return { ok: true, value: occurrences };
}

function auditAllowed(
  state: WorkshopOperationsState,
  actor: WorkshopActor,
  workspaceId: string,
  action: string,
  resourceType: string,
  resourceId: string,
  changedFields: string[],
  reason: string,
  correlationId: string,
  now: string,
  expectedVersion: number | null,
  currentVersion: number | null,
): string {
  return appendAudit(state, {
    workspaceId,
    actorId: actor.userId,
    action,
    resourceType,
    resourceId,
    allowed: true,
    reason,
    changedFields,
    correlationId,
    expectedVersion,
    currentVersion,
    occurredAt: now,
  });
}

export function createEditorProfile(input: CreateEditorProfileInput): WorkshopOperationsResult<EditorProfileRecord> {
  return atomic(input.state, () => {
    const now = nowOf(input.now);
    if (!isMember(input.actor, input.workspaceId)) {
      return rejection({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'profile.create', resourceType: 'editor_profile', resourceId: 'unknown', code: 'WORKSPACE_MEMBERSHIP_REQUIRED', correlationId: input.correlationId, now });
    }
    if (!nonEmptyText(input.displayName, 120) || !isValidTimezone(input.timezone)
      || !optionalText(input.headline, 160) || !optionalText(input.bio, 2000)) {
      return rejection({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'profile.create', resourceType: 'editor_profile', resourceId: 'new', code: typeof input.timezone === 'string' && !isValidTimezone(input.timezone) ? 'INVALID_TIMEZONE' : 'INVALID_COMMAND', correlationId: input.correlationId, now });
    }
    const windows = validateWindows(input.availability ?? [], true);
    if (!windows.ok) return rejection({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'profile.create', resourceType: 'editor_profile', resourceId: 'new', code: windows.code, correlationId: input.correlationId, now });
    if (input.state.profiles.some((profile) => profile.workspaceId === input.workspaceId && profile.userId === input.actor.userId)) {
      return rejection({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'profile.create', resourceType: 'editor_profile', resourceId: 'new', code: 'PROFILE_ALREADY_EXISTS', correlationId: input.correlationId, now });
    }
    const headline = parseOptionalText(input.headline, 160);
    const bio = parseOptionalText(input.bio, 2000);
    const profile: EditorProfileRecord = {
      id: idFor(input.state, 'profile'),
      workspaceId: input.workspaceId,
      userId: input.actor.userId,
      displayName: input.displayName.trim(),
      ...(headline ? { headline } : {}),
      ...(bio ? { bio } : {}),
      timezone: input.timezone,
      availability: windows.value,
      status: 'active',
      version: 1,
    };
    input.state.profiles.push(profile);
    const auditEventId = auditAllowed(input.state, input.actor, input.workspaceId, 'profile.created', 'editor_profile', profile.id, ['displayName', 'headline', 'bio', 'timezone', 'availability'], 'PROFILE_OWNER', input.correlationId, now, null, 1);
    return success(profile, auditEventId);
  });
}

export function updateEditorProfile(input: UpdateEditorProfileInput): WorkshopOperationsResult<EditorProfileRecord> {
  return atomic(input.state, () => {
    const now = nowOf(input.now);
    const profile = profileFor(input.state, input.profileId);
    if (!profile) return rejection({ state: input.state, actor: input.actor, workspaceId: 'unknown', action: 'profile.update', resourceType: 'editor_profile', resourceId: input.profileId, code: 'PROFILE_NOT_FOUND', correlationId: input.correlationId, now });
    if (!isMember(input.actor, profile.workspaceId)) return ownerDenied({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version }, 'WORKSPACE_MEMBERSHIP_REQUIRED');
    if (!ownerOf(input.actor, profile.userId)) return ownerDenied({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version }, 'PROFILE_OWNER_REQUIRED');
    if (!validExpectedVersion(input.expectedVersion) || input.expectedVersion !== profile.version) return rejection({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, code: 'VERSION_CONFLICT', resultCode: 'VERSION_CONFLICT', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version });
    const patch = objectValue(input.patch);
    if (!patch || Object.keys(patch).length === 0 || Object.keys(patch).some((key) => !PROFILE_PATCH_FIELDS.has(key))) return rejection({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, code: 'INVALID_COMMAND', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version });
    const displayName = patch.displayName === undefined ? profile.displayName : patch.displayName;
    if (!nonEmptyText(displayName, 120) || !optionalText(patch.headline, 160) || !optionalText(patch.bio, 2000)) return rejection({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, code: 'INVALID_COMMAND', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version });
    const timezone = patch.timezone === undefined ? profile.timezone : patch.timezone;
    if (!isValidTimezone(timezone)) return rejection({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, code: 'INVALID_TIMEZONE', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version });
    const windows = patch.availability === undefined ? { ok: true as const, value: profile.availability } : validateWindows(patch.availability, true);
    if (!windows.ok) return rejection({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, code: windows.code, correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version });
    const nextStatus = patch.status === undefined ? profile.status : patch.status;
    if (nextStatus !== 'active' && nextStatus !== 'paused' && nextStatus !== 'archived') return rejection({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, code: 'INVALID_COMMAND', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version });
    if (!profileStatusTransitionAllowed(profile.status, nextStatus)) return rejection({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, code: 'PROFILE_STATE_INVALID', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version });
    const schedules = input.state.schedules.filter((schedule) => schedule.profileId === profile.id && schedule.status !== 'cancelled');
    if (timezone !== profile.timezone && schedules.length > 0) return rejection({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, code: 'TIMEZONE_LOCKED', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version });
    if (!windowsEqual(windows.value, profile.availability) && schedules.some((schedule) => !scheduleWindowsInsideProfile(schedule.windows, { ...profile, availability: windows.value }))) return rejection({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, code: 'AVAILABILITY_BREAKS_SCHEDULE', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version });
    if (nextStatus === 'archived' && input.state.cohorts.some((cohort) => cohort.profileId === profile.id && cohort.status !== 'archived')) return rejection({ state: input.state, actor: input.actor, workspaceId: profile.workspaceId, action: 'profile.update', resourceType: 'editor_profile', resourceId: profile.id, code: 'PROFILE_STATE_INVALID', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: profile.version });
    const next: EditorProfileRecord = {
      ...profile,
      displayName: (displayName as string).trim(),
      ...(patch.headline === null ? {} : patch.headline === undefined ? (profile.headline === undefined ? {} : { headline: profile.headline }) : { headline: String(patch.headline).trim() }),
      ...(patch.bio === null ? {} : patch.bio === undefined ? (profile.bio === undefined ? {} : { bio: profile.bio }) : { bio: String(patch.bio).trim() }),
      timezone: timezone as string,
      availability: windows.value,
      status: nextStatus,
      version: profile.version + 1,
    };
    if (patch.headline === null) delete next.headline;
    if (patch.bio === null) delete next.bio;
    const index = input.state.profiles.findIndex((candidate) => candidate.id === profile.id);
    input.state.profiles[index] = next;
    const auditEventId = auditAllowed(input.state, input.actor, profile.workspaceId, 'profile.updated', 'editor_profile', profile.id, Object.keys(patch), 'PROFILE_OWNER', input.correlationId, now, input.expectedVersion, next.version);
    return success(next, auditEventId);
  });
}

export function createCohort(input: CreateCohortInput): WorkshopOperationsResult<OperationalCohort> {
  return atomic(input.state, () => {
    const now = nowOf(input.now);
    if (!isMember(input.actor, input.workspaceId)) return rejection({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'cohort.create', resourceType: 'workshop_cohort', resourceId: 'unknown', code: 'WORKSPACE_MEMBERSHIP_REQUIRED', correlationId: input.correlationId, now });
    const profile = profileFor(input.state, input.profileId);
    if (!profile || profile.workspaceId !== input.workspaceId || !ownerOf(input.actor, profile.userId)) return ownerDenied({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'cohort.create', resourceType: 'workshop_cohort', resourceId: 'new', correlationId: input.correlationId, now }, 'PROFILE_OWNER_REQUIRED');
    if (profile.status === 'archived' || !nonEmptyText(input.title, 120) || !nonEmptyText(input.safeLabel, 120)
      || !['child', 'adult', 'one_to_one'].includes(input.programKind as string)
      || !Number.isInteger(input.capacity) || (input.capacity as number) < 1 || (input.capacity as number) > 1000
      || !validDate(input.startsOn) || (input.endsOn !== undefined && input.endsOn !== null && !validDate(input.endsOn))
      || (input.endsOn !== undefined && input.endsOn !== null && (input.endsOn as string) < input.startsOn)
      || !optionalText(input.description, 2000) || !optionalText(input.ageBand, 80)) {
      return rejection({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'cohort.create', resourceType: 'workshop_cohort', resourceId: 'new', code: 'INVALID_COMMAND', correlationId: input.correlationId, now });
    }
    if (input.programKind === 'child' && !nonEmptyText(input.ageBand, 80)) return rejection({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'cohort.create', resourceType: 'workshop_cohort', resourceId: 'new', code: 'INVALID_COMMAND', correlationId: input.correlationId, now });
    const timezone = input.timezone === undefined ? profile.timezone : input.timezone;
    if (!isValidTimezone(timezone)) return rejection({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'cohort.create', resourceType: 'workshop_cohort', resourceId: 'new', code: 'INVALID_TIMEZONE', correlationId: input.correlationId, now });
    if (timezone !== profile.timezone) return rejection({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'cohort.create', resourceType: 'workshop_cohort', resourceId: 'new', code: 'TIMEZONE_MISMATCH', correlationId: input.correlationId, now });
    const normalizedTitle = (input.title as string).trim().toLocaleLowerCase('tr-TR');
    if (input.state.cohorts.some((cohort) => cohort.workspaceId === input.workspaceId && cohort.ownerId === input.actor.userId && cohort.status !== 'archived' && cohort.title.trim().toLocaleLowerCase('tr-TR') === normalizedTitle)) return rejection({ state: input.state, actor: input.actor, workspaceId: input.workspaceId, action: 'cohort.create', resourceType: 'workshop_cohort', resourceId: 'new', code: 'COHORT_ALREADY_EXISTS', correlationId: input.correlationId, now });
    const ageBand = parseOptionalText(input.ageBand, 80);
    const description = parseOptionalText(input.description, 2000);
    const cohort: OperationalCohort = {
      id: idFor(input.state, 'cohort'),
      workspaceId: input.workspaceId,
      ownerId: input.actor.userId,
      profileId: input.profileId,
      title: (input.title as string).trim(),
      safeLabel: (input.safeLabel as string).trim(),
      ...(description ? { description } : {}),
      programKind: input.programKind as WorkshopKind,
      ...(ageBand ? { ageBand } : {}),
      capacity: input.capacity as number,
      startsOn: input.startsOn as string,
      ...(input.endsOn !== undefined && input.endsOn !== null ? { endsOn: input.endsOn as string } : {}),
      timezone: timezone as string,
      status: 'planned',
      version: 1,
    };
    input.state.cohorts.push(cohort);
    const auditEventId = auditAllowed(input.state, input.actor, input.workspaceId, 'cohort.created', 'workshop_cohort', cohort.id, ['title', 'safeLabel', 'programKind', 'capacity', 'startsOn', 'endsOn', 'timezone'], 'PROFILE_OWNER', input.correlationId, now, null, 1);
    return success(cohort, auditEventId);
  });
}

export function updateCohort(input: UpdateCohortInput): WorkshopOperationsResult<OperationalCohort> {
  return atomic(input.state, () => {
    const now = nowOf(input.now);
    const cohort = cohortFor(input.state, input.cohortId);
    if (!cohort) return rejection({ state: input.state, actor: input.actor, workspaceId: 'unknown', action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: input.cohortId, code: 'COHORT_NOT_FOUND', correlationId: input.correlationId, now });
    if (!isMember(input.actor, cohort.workspaceId)) return ownerDenied({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version }, 'WORKSPACE_MEMBERSHIP_REQUIRED');
    if (!ownerOf(input.actor, cohort.ownerId)) return ownerDenied({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version }, 'COHORT_OWNER_REQUIRED');
    if (!validExpectedVersion(input.expectedVersion) || input.expectedVersion !== cohort.version) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'VERSION_CONFLICT', resultCode: 'VERSION_CONFLICT', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    const patch = objectValue(input.patch);
    if (!patch || Object.keys(patch).length === 0 || Object.keys(patch).some((key) => !COHORT_PATCH_FIELDS.has(key))) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'INVALID_COMMAND', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    const nextTitle = patch.title === undefined ? cohort.title : patch.title;
    const nextLabel = patch.safeLabel === undefined ? cohort.safeLabel : patch.safeLabel;
    const nextKind = patch.programKind === undefined ? cohort.programKind : patch.programKind;
    const nextAgeBand = patch.ageBand === undefined ? cohort.ageBand : patch.ageBand;
    const nextDescription = patch.description === undefined ? cohort.description : patch.description;
    const nextCapacity = patch.capacity === undefined ? cohort.capacity : patch.capacity;
    const nextStarts = patch.startsOn === undefined ? cohort.startsOn : patch.startsOn;
    const nextEnds = patch.endsOn === undefined ? cohort.endsOn : patch.endsOn;
    const nextTimezone = patch.timezone === undefined ? cohort.timezone : patch.timezone;
    const nextStatus = patch.status === undefined ? cohort.status : patch.status;
    if (!nonEmptyText(nextTitle, 120) || !nonEmptyText(nextLabel, 120) || !['child', 'adult', 'one_to_one'].includes(nextKind as string)
      || !optionalText(nextDescription, 2000) || !optionalText(nextAgeBand, 80) || !Number.isInteger(nextCapacity) || (nextCapacity as number) < 1 || (nextCapacity as number) > 1000
      || !validDate(nextStarts) || (nextEnds !== undefined && nextEnds !== null && !validDate(nextEnds)) || (nextEnds !== undefined && nextEnds !== null && (nextEnds as string) < nextStarts)
      || !['planned', 'active', 'completed', 'archived'].includes(nextStatus as string)) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'INVALID_COMMAND', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    if (nextKind === 'child' && !nonEmptyText(nextAgeBand, 80)) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'INVALID_COMMAND', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    if (!isValidTimezone(nextTimezone)) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'INVALID_TIMEZONE', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    const profile = profileFor(input.state, cohort.profileId);
    if (!profile || nextTimezone !== profile.timezone) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'TIMEZONE_MISMATCH', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    if (!statusTransitionAllowed(cohort.status, nextStatus as CohortStatus)) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'COHORT_STATE_INVALID', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    if ((nextCapacity as number) < activeEnrollmentCount(input.state, cohort.id)) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'COHORT_CAPACITY_REACHED', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    if (input.state.cohorts.some((candidate) => candidate.id !== cohort.id && candidate.ownerId === cohort.ownerId && candidate.status !== 'archived' && candidate.title.trim().toLocaleLowerCase('tr-TR') === (nextTitle as string).trim().toLocaleLowerCase('tr-TR'))) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'COHORT_ALREADY_EXISTS', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    const cohortSessions = input.state.sessions.filter((session) => session.cohortId === cohort.id);
    if (nextTimezone !== cohort.timezone && cohortSessions.length > 0) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'TIMEZONE_LOCKED', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    if (cohortSessions.some((session) => !sessionDateIsInside(session, nextStarts as string, nextEnds === null ? undefined : nextEnds as string | undefined))) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'INVALID_TIME_RANGE', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    if ((nextStatus === 'completed' || nextStatus === 'archived') && cohortSessions.some((session) => session.status !== 'completed' && session.status !== 'cancelled')) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'cohort.update', resourceType: 'workshop_cohort', resourceId: cohort.id, code: 'COHORT_STATE_INVALID', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: cohort.version });
    const next: OperationalCohort = {
      ...cohort,
      title: (nextTitle as string).trim(),
      safeLabel: (nextLabel as string).trim(),
      programKind: nextKind as WorkshopKind,
      capacity: nextCapacity as number,
      startsOn: nextStarts as string,
      timezone: nextTimezone as string,
      status: nextStatus as CohortStatus,
      ...(nextDescription === undefined || nextDescription === null ? {} : { description: String(nextDescription).trim() }),
      ...(nextAgeBand === undefined || nextAgeBand === null ? {} : { ageBand: String(nextAgeBand).trim() }),
      ...(nextEnds === undefined || nextEnds === null ? {} : { endsOn: nextEnds as string }),
      version: cohort.version + 1,
    };
    if (nextDescription === null) delete next.description;
    if (nextAgeBand === null) delete next.ageBand;
    if (nextEnds === null) delete next.endsOn;
    const index = input.state.cohorts.findIndex((candidate) => candidate.id === cohort.id);
    input.state.cohorts[index] = next;
    const auditEventId = auditAllowed(input.state, input.actor, cohort.workspaceId, 'cohort.updated', 'workshop_cohort', cohort.id, Object.keys(patch), 'COHORT_OWNER', input.correlationId, now, input.expectedVersion, next.version);
    return success(next, auditEventId);
  });
}

function studentInput(value: unknown): Validation<{ opaqueRef: string; displayName: string; guardianRef?: string; birthDate?: string; accessibilityNote?: string }> {
  const record = objectValue(value);
  if (!record || !nonEmptyText(record.opaqueRef, 160) || !nonEmptyText(record.displayName, 120)
    || (record.guardianRef !== undefined && !nonEmptyText(record.guardianRef, 160))
    || (record.birthDate !== undefined && !validDate(record.birthDate))
    || (record.accessibilityNote !== undefined && !optionalText(record.accessibilityNote, 2000))) return { ok: false, code: 'INVALID_COMMAND' };
  return {
    ok: true,
    value: {
      opaqueRef: record.opaqueRef.trim(),
      displayName: record.displayName.trim(),
      ...(record.guardianRef ? { guardianRef: record.guardianRef.trim() } : {}),
      ...(record.birthDate ? { birthDate: record.birthDate } : {}),
      ...(record.accessibilityNote ? { accessibilityNote: record.accessibilityNote.trim() } : {}),
    },
  };
}

export function addStudent(input: AddStudentInput): WorkshopOperationsResult<OperationalStudent> {
  return atomic(input.state, () => {
    const now = nowOf(input.now);
    const cohort = cohortFor(input.state, input.cohortId);
    if (!cohort) return rejection({ state: input.state, actor: input.actor, workspaceId: 'unknown', action: 'student.add', resourceType: 'student_record', resourceId: 'new', code: 'COHORT_NOT_FOUND', correlationId: input.correlationId, now });
    if (!isMember(input.actor, cohort.workspaceId)) return ownerDenied({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'student.add', resourceType: 'student_record', resourceId: 'new', correlationId: input.correlationId, now }, 'WORKSPACE_MEMBERSHIP_REQUIRED');
    if (!ownerOf(input.actor, cohort.ownerId)) return ownerDenied({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'student.add', resourceType: 'student_record', resourceId: 'new', correlationId: input.correlationId, now }, 'COHORT_OWNER_REQUIRED');
    if (cohort.status !== 'planned' && cohort.status !== 'active') return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'student.add', resourceType: 'student_record', resourceId: 'new', code: 'COHORT_STATE_INVALID', correlationId: input.correlationId, now });
    const parsed = studentInput(input.student);
    if (!parsed.ok) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'student.add', resourceType: 'student_record', resourceId: 'new', code: parsed.code, correlationId: input.correlationId, now });
    if (cohort.programKind === 'child' && !parsed.value.guardianRef) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'student.add', resourceType: 'student_record', resourceId: 'new', code: 'INVALID_COMMAND', correlationId: input.correlationId, now });
    if (activeEnrollmentCount(input.state, cohort.id) >= cohort.capacity) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'student.add', resourceType: 'student_record', resourceId: 'new', code: 'COHORT_CAPACITY_REACHED', correlationId: input.correlationId, now });
    if (input.state.students.some((student) => student.workspaceId === cohort.workspaceId && student.cohortId === cohort.id && student.opaqueRef === parsed.value.opaqueRef)) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'student.add', resourceType: 'student_record', resourceId: 'new', code: 'DUPLICATE_STUDENT', correlationId: input.correlationId, now });
    const student: OperationalStudent = {
      id: idFor(input.state, 'student'),
      workspaceId: cohort.workspaceId,
      cohortId: cohort.id,
      opaqueRef: parsed.value.opaqueRef,
      displayName: parsed.value.displayName,
      ...(parsed.value.guardianRef ? { guardianRef: parsed.value.guardianRef } : {}),
      status: 'active',
      joinedOn: parseDateFromNow(now),
      version: 1,
      ...(parsed.value.birthDate || parsed.value.accessibilityNote ? { sensitive: { ...(parsed.value.birthDate ? { birthDate: parsed.value.birthDate } : {}), ...(parsed.value.accessibilityNote ? { accessibilityNote: parsed.value.accessibilityNote } : {}) } } : {}),
    };
    input.state.students.push(student);
    const auditEventId = auditAllowed(input.state, input.actor, cohort.workspaceId, 'student.added', 'student_record', student.id, ['opaqueRef', 'displayName', 'guardianRef', 'sensitive'], 'COHORT_OWNER', input.correlationId, now, null, 1);
    return success(student, auditEventId);
  });
}

export function archiveStudent(input: ArchiveStudentInput): WorkshopOperationsResult<OperationalStudent> {
  return atomic(input.state, () => {
    const now = nowOf(input.now);
    const student = input.state.students.find((candidate) => candidate.id === input.studentId);
    const cohort = student ? cohortFor(input.state, student.cohortId) : undefined;
    if (!student || !cohort) return rejection({ state: input.state, actor: input.actor, workspaceId: 'unknown', action: 'student.archive', resourceType: 'student_record', resourceId: input.studentId, code: 'STUDENT_NOT_FOUND', correlationId: input.correlationId, now });
    if (!isMember(input.actor, cohort.workspaceId) || !ownerOf(input.actor, cohort.ownerId)) return ownerDenied({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'student.archive', resourceType: 'student_record', resourceId: student.id, correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: student.version }, 'COHORT_OWNER_REQUIRED');
    if (!validExpectedVersion(input.expectedVersion) || input.expectedVersion !== student.version) return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'student.archive', resourceType: 'student_record', resourceId: student.id, code: 'VERSION_CONFLICT', resultCode: 'VERSION_CONFLICT', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: student.version });
    if (!nonEmptyText(input.archiveReason, 300) || student.status === 'withdrawn' || student.status === 'completed') return rejection({ state: input.state, actor: input.actor, workspaceId: cohort.workspaceId, action: 'student.archive', resourceType: 'student_record', resourceId: student.id, code: 'STUDENT_ARCHIVE_INVALID', correlationId: input.correlationId, now, expectedVersion: input.expectedVersion, currentVersion: student.version });
    const next: OperationalStudent = { ...student, status: 'withdrawn', archivedAt: now, archivedBy: input.actor.userId, archiveReason: input.archiveReason.trim(), version: student.version + 1 };
    const index = input.state.students.findIndex((candidate) => candidate.id === student.id);
    input.state.students[index] = next;
    const auditEventId = auditAllowed(input.state, input.actor, cohort.workspaceId, 'student.archived', 'student_record', student.id, ['status', 'archivedAt', 'archivedBy', 'archiveReason'], 'COHORT_OWNER', input.correlationId, now, input.expectedVersion, next.version);
    return success(next, auditEventId);
  });
}

