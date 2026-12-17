import { correlationId, errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';
import { appendAudit, isTeamPersistenceError } from '../team/_shared.js';

export const dynamic = 'force-dynamic';

const sections = new Set(['home', 'works', 'calendar', 'workshops', 'team', 'profile']);
const workViews = new Set(['list', 'board']);

function validTimezone(value: unknown, code = 'SETTINGS_TIMEZONE_INVALID'): string {
  if (typeof value !== 'string' || value.trim().length < 1 || value.trim().length > 80 || /[\u0000\r\n]/u.test(value)) throw new Error(code);
  const timezone = value.trim();
  try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(); } catch { throw new Error(code); }
  return timezone;
}

function persistenceResponse(error: unknown): Response {
  if (isTeamPersistenceError(error)) return Response.json({ error: 'SETTINGS_OPERATIONS_UNAVAILABLE' }, { status: 503 });
  return errorResponse(error);
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const [userResult, workspaceResult] = await Promise.all([
        query<Record<string, unknown>>(
          `select timezone, default_section as "defaultSection", compact_mode as "compactMode", version, updated_at as "updatedAt"
             from user_setting where workspace_id = $1::uuid and user_id = $2::uuid`,
          [workspaceId, context.userId],
        ),
        query<Record<string, unknown>>(
          `select timezone, week_starts_on as "weekStartsOn", default_work_view as "defaultWorkView",
                  retention_days as "retentionDays", version, updated_by::text as "updatedBy", updated_at as "updatedAt"
             from workspace_setting where workspace_id = $1::uuid`,
          [workspaceId],
        ),
      ]);
      return Response.json({
        user: userResult.rows[0] ?? { timezone: 'Europe/Istanbul', defaultSection: 'home', compactMode: false, version: 0 },
        workspace: workspaceResult.rows[0] ?? { timezone: 'Europe/Istanbul', weekStartsOn: 1, defaultWorkView: 'list', retentionDays: 365, version: 0 },
      }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}

export async function PATCH(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const body = await parseJson(request);
      const allowed = new Set(['timezone', 'defaultSection', 'compactMode', 'userVersion', 'workspaceTimezone', 'weekStartsOn', 'defaultWorkView', 'retentionDays', 'workspaceVersion']);
      if (Object.keys(body).some((key) => !allowed.has(key))) return Response.json({ error: 'SETTINGS_PATCH_INVALID' }, { status: 400 });
      const hasUser = body.timezone !== undefined || body.defaultSection !== undefined || body.compactMode !== undefined;
      const hasWorkspace = body.workspaceTimezone !== undefined || body.weekStartsOn !== undefined || body.defaultWorkView !== undefined || body.retentionDays !== undefined;
      if (!hasUser && !hasWorkspace) return Response.json({ error: 'SETTINGS_PATCH_EMPTY' }, { status: 400 });
      if (body.defaultSection !== undefined && (typeof body.defaultSection !== 'string' || !sections.has(body.defaultSection))) return Response.json({ error: 'SETTINGS_SECTION_INVALID' }, { status: 400 });
      if (body.compactMode !== undefined && typeof body.compactMode !== 'boolean') return Response.json({ error: 'SETTINGS_COMPACT_MODE_INVALID' }, { status: 400 });
      const userTimezone = body.timezone === undefined ? null : validTimezone(body.timezone);
      const workspaceTimezone = body.workspaceTimezone === undefined ? null : validTimezone(body.workspaceTimezone);
      const weekStartsOn = body.weekStartsOn;
      if (weekStartsOn !== undefined && (typeof weekStartsOn !== 'number' || !Number.isSafeInteger(weekStartsOn) || weekStartsOn < 1 || weekStartsOn > 7)) return Response.json({ error: 'SETTINGS_WEEK_START_INVALID' }, { status: 400 });
      if (body.defaultWorkView !== undefined && (typeof body.defaultWorkView !== 'string' || !workViews.has(body.defaultWorkView))) return Response.json({ error: 'SETTINGS_WORK_VIEW_INVALID' }, { status: 400 });
      const retentionDays = body.retentionDays;
      if (retentionDays !== undefined && (typeof retentionDays !== 'number' || !Number.isSafeInteger(retentionDays) || retentionDays < 30 || retentionDays > 3650)) return Response.json({ error: 'SETTINGS_RETENTION_INVALID' }, { status: 400 });
      const userVersion = body.userVersion === undefined ? null : body.userVersion;
      const workspaceVersion = body.workspaceVersion === undefined ? null : body.workspaceVersion;
      if ((userVersion !== null && (typeof userVersion !== 'number' || !Number.isSafeInteger(userVersion) || userVersion < 0)) || (workspaceVersion !== null && (typeof workspaceVersion !== 'number' || !Number.isSafeInteger(workspaceVersion) || workspaceVersion < 0))) return Response.json({ error: 'VERSION_REQUIRED' }, { status: 428 });
      if (hasWorkspace) requireRole(context, workspaceId, ['admin']);

      const result = await withTransaction(async (client) => {
        let user: Record<string, unknown> | null = null;
        let workspace: Record<string, unknown> | null = null;
        if (hasUser) {
          const inserted = await client.query(
            `insert into user_setting (workspace_id, user_id)
             values ($1::uuid, $2::uuid) on conflict (workspace_id, user_id) do nothing`,
            [workspaceId, context.userId],
          );
          const updated = await client.query<Record<string, unknown>>(
            `update user_setting
                set timezone = coalesce($3::text, timezone),
                    default_section = coalesce($4::text, default_section),
                    compact_mode = coalesce($5::boolean, compact_mode),
                    version = version + 1, updated_at = now()
              where workspace_id = $1::uuid and user_id = $2::uuid
                and ($6::integer is null or version = $6::integer)
              returning timezone, default_section as "defaultSection", compact_mode as "compactMode", version, updated_at as "updatedAt"`,
            [workspaceId, context.userId, userTimezone, body.defaultSection ?? null, body.compactMode ?? null, inserted.rowCount === 1 && userVersion === 0 ? null : userVersion],
          );
          if (!updated.rows[0]) throw new Error('VERSION_CONFLICT');
          user = updated.rows[0]!;
          await appendAudit(client, {
            workspaceId, actorId: context.userId, action: 'settings.user.updated', resourceType: 'user_setting', resourceId: context.userId,
            reason: 'USER_SETTINGS_UPDATED', changedFields: ['timezone', 'default_section', 'compact_mode'].filter((_, index) => [userTimezone, body.defaultSection, body.compactMode][index] !== undefined && [userTimezone, body.defaultSection, body.compactMode][index] !== null), correlationId: correlationId(request),
          });
        }
        if (hasWorkspace) {
          const inserted = await client.query(
            `insert into workspace_setting (workspace_id, updated_by)
             values ($1::uuid, $2::uuid) on conflict (workspace_id) do nothing`,
            [workspaceId, context.userId],
          );
          const updated = await client.query<Record<string, unknown>>(
            `update workspace_setting
                set timezone = coalesce($2::text, timezone),
                    week_starts_on = coalesce($3::smallint, week_starts_on),
                    default_work_view = coalesce($4::text, default_work_view),
                    retention_days = coalesce($5::integer, retention_days),
                    version = version + 1, updated_by = $6::uuid, updated_at = now()
              where workspace_id = $1::uuid
                and ($7::integer is null or version = $7::integer)
              returning timezone, week_starts_on as "weekStartsOn", default_work_view as "defaultWorkView",
                        retention_days as "retentionDays", version, updated_by::text as "updatedBy", updated_at as "updatedAt"`,
            [workspaceId, workspaceTimezone, weekStartsOn ?? null, body.defaultWorkView ?? null, retentionDays ?? null, context.userId, inserted.rowCount === 1 && workspaceVersion === 0 ? null : workspaceVersion],
          );
          if (!updated.rows[0]) throw new Error('VERSION_CONFLICT');
          workspace = updated.rows[0]!;
          await appendAudit(client, {
            workspaceId, actorId: context.userId, action: 'settings.workspace.updated', resourceType: 'workspace_setting', resourceId: workspaceId,
            reason: 'WORKSPACE_SETTINGS_UPDATED', changedFields: ['timezone', 'week_starts_on', 'default_work_view', 'retention_days'].filter((_, index) => [workspaceTimezone, weekStartsOn, body.defaultWorkView, retentionDays][index] !== undefined && [workspaceTimezone, weekStartsOn, body.defaultWorkView, retentionDays][index] !== null), correlationId: correlationId(request),
          });
        }
        return { user, workspace };
      });
      return Response.json(result);
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}
