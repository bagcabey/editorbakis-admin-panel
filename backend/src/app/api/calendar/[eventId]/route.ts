import { errorResponse, parseJson, requireAuth, workspaceIdOf } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ eventId: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const auth = await requireAuth(request);
    const workspaceId = workspaceIdOf(auth);
    const { eventId } = await context.params;
    const body = await parseJson(request);
    const version = Number(body.version);
    if (!Number.isInteger(version) || version < 1) return Response.json({ error: 'VERSION_REQUIRED' }, { status: 428 });
    const result = await withTransaction(async (client) => {
      const ownership = await client.query('select 1 from calendar_entry where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid', [eventId, workspaceId, auth.userId]);
      if (!ownership.rows[0]) throw new Error('CALENDAR_OWNER_REQUIRED');
      const updated = await client.query(`update calendar_entry set title = coalesce($1, title), description = coalesce($2, description), starts_at = coalesce($3::timestamptz, starts_at), ends_at = coalesce($4::timestamptz, ends_at), visibility = coalesce($5, visibility), version = version + 1, updated_at = now() where id = $6::uuid and workspace_id = $7::uuid and owner_id = $8::uuid and version = $9 returning id::text, title, description, starts_at as "startsAt", ends_at as "endsAt", visibility, version`, [typeof body.title === 'string' ? body.title.trim() : null, typeof body.description === 'string' ? body.description : null, typeof body.startsAt === 'string' ? body.startsAt : null, typeof body.endsAt === 'string' ? body.endsAt : null, typeof body.visibility === 'string' ? body.visibility : null, eventId, workspaceId, auth.userId, version]);
      if (updated.rowCount !== 1) throw new Error('VERSION_CONFLICT');
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'calendar.updated', 'calendar_entry', $3::uuid, true, 'CALENDAR_OWNER', $4::text[], $5, $6, $7)`, [workspaceId, auth.userId, eventId, ['title', 'description', 'startsAt', 'endsAt', 'visibility'], request.headers.get('x-request-id') || crypto.randomUUID(), version, version + 1]);
      return updated.rows[0];
    });
    return Response.json({ event: result });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const auth = await requireAuth(request);
    const workspaceId = workspaceIdOf(auth);
    const { eventId } = await context.params;
    const result = await query('delete from calendar_entry where id = $1::uuid and workspace_id = $2::uuid and owner_id = $3::uuid returning id', [eventId, workspaceId, auth.userId]);
    if (result.rowCount !== 1) return Response.json({ error: 'EVENT_NOT_FOUND' }, { status: 404 });
    return Response.json({ ok: true });
  } catch (error) { return errorResponse(error); }
}

