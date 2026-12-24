import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';
import {
  allowedFields,
  assertLinkContext,
  incidentSeverity,
  incidentStatus,
  incidentSummary,
  incidentTitle,
  loadIncidentDetails,
  parseLinks,
  requireIncident,
  requireUuid,
  expectedVersion,
} from '../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ incidentId: string }> };

function timestampForStatus(current: string | null, status: string, statuses: string[]): string | null {
  if (current) return current;
  return statuses.includes(status) ? new Date().toISOString() : null;
}

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (_auth, workspaceId) => {
    const incidentId = requireUuid((await context.params).incidentId);
    const incident = await loadIncidentDetails(null, incidentId, workspaceId);
    if (!incident) throw new ApiError('INCIDENT_NOT_FOUND', 404);
    return Response.json({ incident });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const incidentId = requireUuid((await context.params).incidentId);
    const body = await parseJson(request);
    allowedFields(body, ['version', 'title', 'summary', 'severity', 'status', 'containmentSummary', 'resolutionSummary', 'links']);
    const version = expectedVersion(request, body);
    const links = parseLinks(body.links);
    const correlation = correlationId(request);
    const result = await withTransaction(async (client) => {
      const current = await requireIncident(client, incidentId, workspaceId);
      if (current.version !== version) throw new ApiError('INCIDENT_VERSION_CONFLICT', 409, { currentVersion: current.version });
      const title = incidentTitle(body.title, current.title);
      const summary = incidentSummary(body.summary, current.summary);
      const severity = incidentSeverity(body.severity, current.severity);
      const status = incidentStatus(body.status, current.status);
      const containmentSummary = body.containmentSummary === undefined ? current.containmentSummary : body.containmentSummary === null ? null : incidentSummary(body.containmentSummary);
      const resolutionSummary = body.resolutionSummary === undefined ? current.resolutionSummary : body.resolutionSummary === null ? null : incidentSummary(body.resolutionSummary);
      const containedAt = timestampForStatus(current.containedAt ? new Date(current.containedAt).toISOString() : null, status, ['contained', 'resolved', 'closed']);
      const resolvedAt = timestampForStatus(current.resolvedAt ? new Date(current.resolvedAt).toISOString() : null, status, ['resolved', 'closed']);
      const updated = await client.query(
        `update incident
            set title = $1,
                summary = $2,
                severity = $3,
                status = $4,
                containment_summary = $5,
                contained_at = $6::timestamptz,
                contained_by = $7::uuid,
                resolution_summary = $8,
                resolved_at = $9::timestamptz,
                resolved_by = $10::uuid,
                version = version + 1,
                updated_at = now()
          where id = $11::uuid and workspace_id = $12::uuid and version = $13
          returning version`,
        [title, summary, severity, status, containmentSummary, containedAt, containedAt ? auth.userId : current.containedBy, resolutionSummary, resolvedAt, resolvedAt ? auth.userId : current.resolvedBy, incidentId, workspaceId, version],
      );
      if (updated.rowCount !== 1) throw new ApiError('INCIDENT_VERSION_CONFLICT', 409);
      for (const link of links) {
        await assertLinkContext(client, workspaceId, link);
        await client.query(
          `insert into incident_resource_link (workspace_id, incident_id, resource_type, resource_id, added_by)
           values ($1::uuid, $2::uuid, $3, $4::uuid, $5::uuid)
           on conflict (incident_id, resource_type, resource_id) do nothing`,
          [workspaceId, incidentId, link.resourceType, link.resourceId, auth.userId],
        );
      }
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'incident.updated', 'incident', $3::uuid, true, 'INCIDENT_OWNER_OR_ADMIN', $4::text[], $5, $6, $7)`,
        [workspaceId, auth.userId, incidentId, Object.keys(body).filter((field) => field !== 'version'), correlation, version, version + 1],
      );
      return loadIncidentDetails(client, incidentId, workspaceId);
    });
    if (!result) throw new ApiError('INCIDENT_NOT_FOUND', 404);
    return Response.json({ incident: result }, { status: 200, headers: { etag: `"${result.version}"` } });
  });
}
