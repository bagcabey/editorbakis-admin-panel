import { correlationId, errorResponse, parseJson, withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';
import { appendAudit, isTeamPersistenceError } from '../../team/_shared.js';

export const dynamic = 'force-dynamic';

const fields = ['emailEnabled', 'inAppEnabled', 'editorialUpdates', 'workshopReminders', 'teamUpdates'] as const;
type PreferenceField = (typeof fields)[number];

function persistenceResponse(error: unknown): Response {
  if (isTeamPersistenceError(error)) return Response.json({ error: 'NOTIFICATION_PREFERENCES_UNAVAILABLE' }, { status: 503 });
  return errorResponse(error);
}

function booleanOrNull(value: unknown, code: string): boolean | null {
  if (value === undefined) return null;
  if (typeof value !== 'boolean') throw new Error(code);
  return value;
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const result = await withTransaction(async (client) => {
        const inserted = await client.query(
          `insert into notification_preference (workspace_id, user_id)
           values ($1::uuid, $2::uuid) on conflict (workspace_id, user_id) do nothing`,
          [workspaceId, context.userId],
        );
        return client.query<Record<string, unknown>>(
          `select id::text as id, email_enabled as "emailEnabled", in_app_enabled as "inAppEnabled",
                  editorial_updates as "editorialUpdates", workshop_reminders as "workshopReminders",
                  team_updates as "teamUpdates", version, updated_at as "updatedAt"
             from notification_preference where workspace_id = $1::uuid and user_id = $2::uuid`,
          [workspaceId, context.userId],
        );
      });
      return Response.json({ preferences: result.rows[0] ?? null }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}

export async function PATCH(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      const body = await parseJson(request);
      const keys = Object.keys(body);
      if (keys.some((key) => key !== 'version' && !fields.includes(key as PreferenceField))) return Response.json({ error: 'NOTIFICATION_PREFERENCES_INVALID' }, { status: 400 });
      const values = fields.map((field) => booleanOrNull(body[field], 'NOTIFICATION_PREFERENCES_INVALID'));
      if (values.every((value) => value === null)) return Response.json({ error: 'NOTIFICATION_PREFERENCES_EMPTY' }, { status: 400 });
      const expectedVersion = body.version === undefined ? null : body.version;
      if (expectedVersion !== null && (typeof expectedVersion !== 'number' || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)) return Response.json({ error: 'VERSION_REQUIRED' }, { status: 428 });

      const updated = await withTransaction(async (client) => {
        const inserted = await client.query(
          `insert into notification_preference (workspace_id, user_id)
           values ($1::uuid, $2::uuid) on conflict (workspace_id, user_id) do nothing`,
          [workspaceId, context.userId],
        );
        const result = await client.query<Record<string, unknown>>(
          `update notification_preference
              set email_enabled = coalesce($3::boolean, email_enabled),
                  in_app_enabled = coalesce($4::boolean, in_app_enabled),
                  editorial_updates = coalesce($5::boolean, editorial_updates),
                  workshop_reminders = coalesce($6::boolean, workshop_reminders),
                  team_updates = coalesce($7::boolean, team_updates),
                  version = version + 1, updated_at = now()
            where workspace_id = $1::uuid and user_id = $2::uuid
              and ($8::integer is null or version = $8::integer)
            returning id::text as id, email_enabled as "emailEnabled", in_app_enabled as "inAppEnabled",
                      editorial_updates as "editorialUpdates", workshop_reminders as "workshopReminders",
                      team_updates as "teamUpdates", version, updated_at as "updatedAt"`,
          [workspaceId, context.userId, ...values, inserted.rowCount === 1 && expectedVersion === 0 ? null : expectedVersion],
        );
        if (!result.rows[0]) throw new Error('VERSION_CONFLICT');
        await appendAudit(client, {
          workspaceId,
          actorId: context.userId,
          action: 'notification.preferences.updated',
          resourceType: 'notification_preference',
          resourceId: result.rows[0].id as string,
          reason: 'NOTIFICATION_PREFERENCES_UPDATED',
          changedFields: fields.filter((_, index) => values[index] !== null),
          correlationId: correlationId(request),
        });
        return result.rows[0]!;
      });
      return Response.json({ preferences: updated });
    } catch (error) {
      return persistenceResponse(error);
    }
  });
}
