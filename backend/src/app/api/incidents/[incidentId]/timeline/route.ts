import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';
import { allowedFields, expectedVersion, parseTimelineEntries, requireIncident, requireUuid } from '../../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ incidentId: string }> };

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const incidentId = requireUuid((await context.params).incidentId);
    const body = await parseJson(request);
    allowedFields(body, ['version', 'occurredAt', 'kind', 'summary']);
    const version = expectedVersion(request, body);
    const entries = parseTimelineEntries([{ occurredAt: body.occurredAt, kind: body.kind, summary: body.summary }]);
    const entry = entries[0];
    if (!entry) throw new ApiError('INCIDENT_TIMELINE_ENTRY_INVALID', 400);
    const correlation = correlationId(request);
    const result = await withTransaction(async (client) => {
      const current = await requireIncident(client, incidentId, workspaceId);
      if (current.version !== version) throw new ApiError('INCIDENT_VERSION_CONFLICT', 409, { currentVersion: current.version });
      const inserted = await client.query(
        `insert into incident_timeline (workspace_id, incident_id, occurred_at, kind, summary, actor_id)
         values ($1::uuid, $2::uuid, $3::timestamptz, $4, $5, $6::uuid)
         returning id::text, occurred_at as "occurredAt", kind, summary, actor_id::text as "actorId", created_at as "createdAt"`,
        [workspaceId, incidentId, entry.occurredAt, entry.kind, entry.summary, auth.userId],
      );
      await client.query(`update incident set version = version + 1, updated_at = now() where id = $1::uuid and version = $2`, [incidentId, version]);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'incident.timeline.added', 'incident', $3::uuid, true, 'INCIDENT_OWNER_OR_ADMIN', $4::text[], $5, $6, $7)`,
        [workspaceId, auth.userId, incidentId, ['timeline'], correlation, version, version + 1],
      );
      return inserted.rows[0];
    });
    return Response.json({ timeline: result }, { status: 201, headers: { etag: `"${version + 1}"` } });
  });
}
