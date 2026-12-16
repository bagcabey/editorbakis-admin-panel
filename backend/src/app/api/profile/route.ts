import { errorResponse, parseJson, requireAuth, workspaceIdOf } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const context = await requireAuth(request);
    const workspaceId = workspaceIdOf(context);
    const result = await query(`select ep.id::text, ep.display_name as "displayName", ep.headline, ep.bio, ep.timezone, ep.status, ep.version, coalesce(json_agg(json_build_object('id', ea.id::text, 'weekday', ea.weekday, 'startsLocal', ea.starts_local::text, 'endsLocal', ea.ends_local::text, 'label', ea.label, 'isActive', ea.is_active) order by ea.weekday, ea.starts_local) filter (where ea.id is not null), '[]') as availability from editor_profile ep left join editor_availability ea on ea.profile_id = ep.id where ep.workspace_id = $1::uuid and ep.user_id = $2::uuid group by ep.id`, [workspaceId, context.userId]);
    return Response.json({ profile: result.rows[0] ?? null });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const context = await requireAuth(request);
    const workspaceId = workspaceIdOf(context);
    const body = await parseJson(request);
    const expectedVersion = Number(body.version);
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) return Response.json({ error: 'VERSION_REQUIRED' }, { status: 428 });
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : undefined;
    const headline = typeof body.headline === 'string' ? body.headline.trim() : undefined;
    const bio = typeof body.bio === 'string' ? body.bio.trim() : undefined;
    const timezone = typeof body.timezone === 'string' ? body.timezone.trim() : undefined;
    const availability = Array.isArray(body.availability) ? body.availability : undefined;
    if (displayName !== undefined && (displayName.length < 2 || displayName.length > 120)) return Response.json({ error: 'DISPLAY_NAME_INVALID' }, { status: 400 });
    return Response.json({ profile: await withTransaction(async (client) => {
      const current = await client.query<{ id: string; version: number }>('select id::text, version from editor_profile where workspace_id = $1::uuid and user_id = $2::uuid for update', [workspaceId, context.userId]);
      const row = current.rows[0];
      if (!row) return Promise.reject(new Error('PROFILE_NOT_FOUND'));
      if (row.version !== expectedVersion) return Promise.reject(new Error('VERSION_CONFLICT'));
      const update = await client.query(`update editor_profile set display_name = coalesce($1, display_name), headline = coalesce($2, headline), bio = coalesce($3, bio), timezone = coalesce($4, timezone), version = version + 1, updated_at = now() where id = $5::uuid returning id::text, display_name as "displayName", headline, bio, timezone, status, version`, [displayName ?? null, headline ?? null, bio ?? null, timezone ?? null, row.id]);
      if (availability) {
        await client.query('delete from editor_availability where profile_id = $1::uuid', [row.id]);
        for (const item of availability) {
          const weekday = Number((item as Record<string, unknown>).weekday);
          const startsLocal = (item as Record<string, unknown>).startsLocal;
          const endsLocal = (item as Record<string, unknown>).endsLocal;
          const label = typeof (item as Record<string, unknown>).label === 'string' ? (item as Record<string, unknown>).label : null;
          if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7 || typeof startsLocal !== 'string' || typeof endsLocal !== 'string' || startsLocal >= endsLocal) throw new Error('AVAILABILITY_INVALID');
          await client.query('insert into editor_availability (profile_id, weekday, starts_local, ends_local, label) values ($1::uuid, $2, $3::time, $4::time, $5)', [row.id, weekday, startsLocal, endsLocal, label]);
        }
      }
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'profile.updated', 'editor_profile', $3::uuid, true, 'PROFILE_OWNER', $4::text[], $5, $6, $7)`, [workspaceId, context.userId, row.id, ['displayName', 'headline', 'bio', 'timezone', ...(availability ? ['availability'] : [])], request.headers.get('x-request-id') || crypto.randomUUID(), expectedVersion, row.version + 1]);
      return update.rows[0];
    }) });
  } catch (error) {
    return errorResponse(error instanceof Error && error.message === 'VERSION_CONFLICT' ? new Error('VERSION_CONFLICT') : error);
  }
}

