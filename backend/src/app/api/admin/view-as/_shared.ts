import type { AuthContext } from '../../../../auth.js';
import { ApiError, requireRole } from '../../../../api-utils.js';
import { query, withTrustedTransaction } from '../../../../db.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const VIEW_AS_RESOURCE_TYPE = 'editor_workspace';
const VIEW_AS_ACTION = 'view_as';
const DEFAULT_DURATION_SECONDS = 300;
const MIN_DURATION_SECONDS = 60;
const MAX_DURATION_SECONDS = 900;

export type ViewAsGrant = {
  id: string;
  workspaceId: string;
  subjectUserId: string;
  subjectDisplayName: string;
  subjectRole: string;
  subjectStatus: string;
  grantedBy: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
};

type ViewAsGrantRow = ViewAsGrant & {
  subjectMembershipStatus: string;
};

export type SafeViewAsProjection = {
  actor: { userId: string; role: 'admin' };
  subject: {
    id: string;
    displayName: string;
    role: string;
    status: string;
    profileStatus: string | null;
  };
  profile: { id: string; displayName: string; status: string } | null;
  availability: Array<{ weekday: number; isActive: boolean }>;
  workload: {
    workCount: number;
    workshopCount: number;
    scheduledMinutes: number;
    capacityMinutes: number;
    occupancyPercent: number | null;
  };
  calendar: Array<{
    editorId: string;
    eventKind: string;
    startsAt: string;
    endsAt: string;
    timezone: string;
    status: string;
  }>;
  workshops: Array<{
    programKind: string;
    status: string;
    startsOn: string;
    endsOn: string | null;
    capacity: number;
    studentCount: number;
    sessionCount: number;
  }>;
  privacy: {
    pii: false;
    readOnly: true;
    redactedFields: string[];
  };
};

function requiredUuid(value: unknown, code: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(code, 400);
  return value;
}

export function subjectUserId(value: unknown): string {
  return requiredUuid(value, 'VIEW_AS_SUBJECT_INVALID');
}

export function grantId(value: unknown): string {
  return requiredUuid(value, 'VIEW_AS_GRANT_INVALID');
}

export function durationSeconds(value: unknown): number {
  if (value === undefined) return DEFAULT_DURATION_SECONDS;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < MIN_DURATION_SECONDS || value > MAX_DURATION_SECONDS) {
    throw new ApiError('VIEW_AS_DURATION_INVALID', 400, {
      minSeconds: MIN_DURATION_SECONDS,
      maxSeconds: MAX_DURATION_SECONDS,
    });
  }
  return value;
}

export function assertAdmin(context: AuthContext, workspaceId: string): void {
  // View-as is deliberately narrower than coordinator/lead access.  Only the
  // workspace admin may create or consume a subject projection.
  requireRole(context, workspaceId, ['admin']);
}

export function assertAllowedFields(body: Record<string, unknown>, allowed: string[]): void {
  const unknown = Object.keys(body).filter((field) => !allowed.includes(field));
  if (unknown.length) throw new ApiError('VIEW_AS_FIELDS_INVALID', 400, { fields: unknown });
}

function jsonData(value: Record<string, unknown>): string {
  return JSON.stringify(value);
}

function publicGrant(row: ViewAsGrantRow): ViewAsGrant {
  const { subjectMembershipStatus: _subjectMembershipStatus, ...grant } = row;
  return grant;
}

async function assertTrustedAdmin(client: { query: Function }, workspaceId: string, actorId: string): Promise<void> {
  const result = await client.query(
    `select 1
       from workspace_membership wm
       join app_user au on au.id = wm.user_id
      where wm.workspace_id = $1::uuid
        and wm.user_id = $2::uuid
        and wm.role = 'admin'::workspace_role
        and wm.membership_status = 'active'
        and au.status = 'active'
      limit 1`,
    [workspaceId, actorId],
  );
  if (!result.rows[0]) throw new ApiError('INSUFFICIENT_ROLE', 403);
}

export async function createViewAsGrant(input: {
  workspaceId: string;
  actorId: string;
  subjectId: string;
  durationSeconds: number;
  correlationId: string;
}): Promise<ViewAsGrant> {
  return withTrustedTransaction(async (client) => {
    await assertTrustedAdmin(client, input.workspaceId, input.actorId);
    if (input.subjectId === input.actorId) throw new ApiError('VIEW_AS_SELF_NOT_ALLOWED', 400);

    const target = await client.query<{
      id: string;
      displayName: string;
      role: string;
      status: string;
    }>(
      `select au.id::text as id, au.display_name as "displayName", wm.role::text as role, au.status::text as status
         from workspace_membership wm
         join app_user au on au.id = wm.user_id
        where wm.workspace_id = $1::uuid
          and wm.user_id = $2::uuid
          and wm.membership_status = 'active'
          and au.status = 'active'
          and wm.role <> 'admin'::workspace_role
        limit 1`,
      [input.workspaceId, input.subjectId],
    );
    const subject = target.rows[0];
    if (!subject) throw new ApiError('VIEW_AS_SUBJECT_NOT_FOUND', 404);

    const inserted = await client.query<{
      id: string;
      createdAt: string;
      expiresAt: string;
    }>(
      `insert into access_grant
        (workspace_id, subject_user_id, resource_type, resource_id, data_class, actions, reason, granted_by, expires_at)
       values ($1::uuid, $2::uuid, $3, $2::uuid, 'internal'::data_class, $4::text[], $5, $6::uuid,
               now() + ($7::integer * interval '1 second'))
       returning id::text, created_at as "createdAt", expires_at as "expiresAt"`,
      [
        input.workspaceId,
        input.subjectId,
        VIEW_AS_RESOURCE_TYPE,
        [VIEW_AS_ACTION],
        'admin_view_as_read_only',
        input.actorId,
        input.durationSeconds,
      ],
    );
    const row = inserted.rows[0];
    if (!row) throw new ApiError('VIEW_AS_CREATE_FAILED', 500);

    await client.query(
      `select eb_audit.append_event(
        $1::uuid, $2::uuid, 'admin.view_as.started', 'access_grant', $3::uuid,
        true, 'ADMIN_VIEW_AS_READ_ONLY', $4::text[], $5, null, null, null, $6::jsonb
      )`,
      [
        input.workspaceId,
        input.actorId,
        row.id,
        ['subjectUserId', 'expiresAt', 'readOnly', 'pii'],
        input.correlationId,
        jsonData({ subjectUserId: subject.id, expiresAt: row.expiresAt, readOnly: true, pii: false }),
      ],
    );

    return {
      id: row.id,
      workspaceId: input.workspaceId,
      subjectUserId: subject.id,
      subjectDisplayName: subject.displayName,
      subjectRole: subject.role,
      subjectStatus: subject.status,
      grantedBy: input.actorId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      revokedAt: null,
    };
  });
}

export async function loadViewAsGrant(input: {
  workspaceId: string;
  actorId: string;
  id: string;
  allowExpired?: boolean;
}): Promise<ViewAsGrant> {
  return withTrustedTransaction(async (client) => {
    await assertTrustedAdmin(client, input.workspaceId, input.actorId);
    const result = await client.query<ViewAsGrantRow>(
      `select ag.id::text as id,
              ag.workspace_id::text as "workspaceId",
              ag.subject_user_id::text as "subjectUserId",
              au.display_name as "subjectDisplayName",
              wm.role::text as "subjectRole",
              au.status::text as "subjectStatus",
              wm.membership_status::text as "subjectMembershipStatus",
              ag.granted_by::text as "grantedBy",
              ag.created_at as "createdAt",
              ag.expires_at as "expiresAt",
              ag.revoked_at as "revokedAt"
         from access_grant ag
         join app_user au on au.id = ag.subject_user_id
         join workspace_membership wm on wm.workspace_id = ag.workspace_id and wm.user_id = ag.subject_user_id
        where ag.id = $1::uuid
          and ag.workspace_id = $2::uuid
          and ag.granted_by = $3::uuid
          and ag.resource_type = $4
          and ag.resource_id = ag.subject_user_id
          and ag.data_class = 'internal'::data_class
          and ag.actions = array[$5::text]::text[]
        limit 1`,
      [input.id, input.workspaceId, input.actorId, VIEW_AS_RESOURCE_TYPE, VIEW_AS_ACTION],
    );
    const grant = result.rows[0];
    if (!grant) throw new ApiError('VIEW_AS_GRANT_NOT_FOUND', 404);
    if (grant.revokedAt) throw new ApiError('VIEW_AS_REVOKED', 410);
    if (grant.subjectStatus !== 'active' || grant.subjectMembershipStatus !== 'active') {
      throw new ApiError('VIEW_AS_SUBJECT_INACTIVE', 410);
    }
    if (grant.subjectRole === 'admin') throw new ApiError('VIEW_AS_SUBJECT_ROLE_CHANGED', 410);
    if (!input.allowExpired && new Date(grant.expiresAt).getTime() <= Date.now()) throw new ApiError('VIEW_AS_EXPIRED', 410);
    return publicGrant(grant);
  });
}

export async function listViewAsGrants(workspaceId: string, actorId: string): Promise<ViewAsGrant[]> {
  return withTrustedTransaction(async (client) => {
    await assertTrustedAdmin(client, workspaceId, actorId);
    const result = await client.query<ViewAsGrant>(
      `select ag.id::text as id,
              ag.workspace_id::text as "workspaceId",
              ag.subject_user_id::text as "subjectUserId",
              au.display_name as "subjectDisplayName",
              wm.role::text as "subjectRole",
              au.status::text as "subjectStatus",
              ag.granted_by::text as "grantedBy",
              ag.created_at as "createdAt",
              ag.expires_at as "expiresAt",
              ag.revoked_at as "revokedAt"
         from access_grant ag
         join app_user au on au.id = ag.subject_user_id
         join workspace_membership wm on wm.workspace_id = ag.workspace_id and wm.user_id = ag.subject_user_id
        where ag.workspace_id = $1::uuid
          and ag.granted_by = $2::uuid
          and ag.resource_type = $3
          and ag.resource_id = ag.subject_user_id
          and ag.data_class = 'internal'::data_class
          and ag.actions = array[$4::text]::text[]
          and wm.membership_status = 'active'
          and au.status = 'active'
          and wm.role <> 'admin'::workspace_role
          and ag.revoked_at is null
          and ag.expires_at > now()
        order by ag.created_at desc`,
      [workspaceId, actorId, VIEW_AS_RESOURCE_TYPE, VIEW_AS_ACTION],
    );
    return result.rows;
  });
}

export async function revokeViewAsGrant(input: {
  workspaceId: string;
  actorId: string;
  id: string;
  correlationId: string;
}): Promise<void> {
  await withTrustedTransaction(async (client) => {
    await assertTrustedAdmin(client, input.workspaceId, input.actorId);
    const revoked = await client.query(
      `update access_grant
          set revoked_at = coalesce(revoked_at, now())
        where id = $1::uuid
          and workspace_id = $2::uuid
          and granted_by = $3::uuid
          and resource_type = $4
          and $5 = any(actions)
        returning id::text`,
      [input.id, input.workspaceId, input.actorId, VIEW_AS_RESOURCE_TYPE, VIEW_AS_ACTION],
    );
    if (!revoked.rows[0]) throw new ApiError('VIEW_AS_GRANT_NOT_FOUND', 404);
    await client.query(
      `select eb_audit.append_event(
        $1::uuid, $2::uuid, 'admin.view_as.revoked', 'access_grant', $3::uuid,
        true, 'ADMIN_VIEW_AS_REVOKED', $4::text[], $5
      )`,
      [input.workspaceId, input.actorId, input.id, ['revokedAt'], input.correlationId],
    );
  });
}

export async function readSafeProjection(
  actorId: string,
  workspaceId: string,
  grant: ViewAsGrant,
): Promise<SafeViewAsProjection> {
  const [subjectResult, profileResult, availabilityResult, workloadResult, calendarResult, workshopResult] = await Promise.all([
    query<{
      id: string;
      displayName: string;
      role: string;
      status: string;
      profileStatus: string;
      workCount: number;
      workshopCount: number;
    }>(
      `select "editorId" as id, "displayName" as "displayName", role, status,
              "profileStatus" as "profileStatus", "workCount" as "workCount", "workshopCount" as "workshopCount"
         from eb_security.workspace_team_summary
        where workspace_id = $1::uuid and "editorId" = $2::uuid`,
      [workspaceId, grant.subjectUserId],
    ),
    query<{ id: string; displayName: string; status: string }>(
      `select id::text, display_name as "displayName", status::text as status
         from eb_security.editor_profile_team_summary
        where workspace_id = $1::uuid and user_id = $2::uuid
        limit 1`,
      [workspaceId, grant.subjectUserId],
    ),
    query<{ weekday: number; isActive: boolean }>(
      `select weekday, is_active as "isActive"
         from eb_security.editor_availability_team_summary
        where workspace_id = $1::uuid and user_id = $2::uuid
        order by weekday`,
      [workspaceId, grant.subjectUserId],
    ),
    query<{
      scheduledMinutes: number;
      capacityMinutes: number;
      occupancyPercent: number | null;
    }>(
      `select scheduled_minutes as "scheduledMinutes", capacity_minutes as "capacityMinutes", occupancy_percent as "occupancyPercent"
         from eb_security.team_load_summary
        where workspace_id = $1::uuid and editor_id = $2::uuid
        limit 1`,
      [workspaceId, grant.subjectUserId],
    ),
    query<{
      editorId: string;
      eventKind: string;
      startsAt: string;
      endsAt: string;
      timezone: string;
      status: string;
    }>(
      `select editor_id as "editorId", event_kind as "eventKind", starts_at as "startsAt", ends_at as "endsAt", timezone, status
         from eb_security.team_calendar_summary
        where workspace_id = $1::uuid and editor_id = $2::uuid
        order by starts_at asc
        limit 200`,
      [workspaceId, grant.subjectUserId],
    ),
    query<{
      programKind: string;
      status: string;
      startsOn: string;
      endsOn: string | null;
      capacity: number;
      studentCount: number;
      sessionCount: number;
    }>(
      `select program_kind as "programKind", status, starts_on as "startsOn", ends_on as "endsOn", capacity,
              student_count as "studentCount", session_count as "sessionCount"
         from eb_security.team_workshop_summary
        where workspace_id = $1::uuid and editor_id = $2::uuid
        order by starts_on desc`,
      [workspaceId, grant.subjectUserId],
    ),
  ]);

  const subject = subjectResult.rows[0];
  if (!subject) throw new ApiError('VIEW_AS_SUBJECT_NOT_FOUND', 404);
  const workload = workloadResult.rows[0];
  return {
    actor: { userId: actorId, role: 'admin' },
    subject: {
      id: subject.id,
      displayName: subject.displayName,
      role: subject.role,
      status: subject.status,
      profileStatus: subject.profileStatus ?? null,
    },
    profile: profileResult.rows[0] ?? null,
    availability: availabilityResult.rows,
    workload: {
      workCount: subject.workCount,
      workshopCount: subject.workshopCount,
      scheduledMinutes: workload?.scheduledMinutes ?? 0,
      capacityMinutes: workload?.capacityMinutes ?? 0,
      occupancyPercent: workload?.occupancyPercent ?? null,
    },
    calendar: calendarResult.rows,
    workshops: workshopResult.rows,
    privacy: {
      pii: false,
      readOnly: true,
      redactedFields: [
        'email',
        'privateBio',
        'availabilityTimes',
        'calendarTitles',
        'calendarDescriptions',
        'workTitles',
        'authorNames',
        'studentIdentity',
        'guardianDetails',
        'privateNotes',
      ],
    },
  };
}

export async function auditViewAsRead(input: {
  workspaceId: string;
  actorId: string;
  grantId: string;
  subjectUserId: string;
  correlationId: string;
}): Promise<void> {
  await withTrustedTransaction(async (client) => {
    await assertTrustedAdmin(client, input.workspaceId, input.actorId);
    await client.query(
      `select eb_audit.append_event(
        $1::uuid, $2::uuid, 'admin.view_as.read', 'access_grant', $3::uuid,
        true, 'ADMIN_VIEW_AS_READ_ONLY', $4::text[], $5, null, null, null, $6::jsonb
      )`,
      [
        input.workspaceId,
        input.actorId,
        input.grantId,
        ['subjectUserId', 'readOnly', 'pii'],
        input.correlationId,
        jsonData({ subjectUserId: input.subjectUserId, readOnly: true, pii: false }),
      ],
    );
  });
}
