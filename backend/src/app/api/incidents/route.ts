import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { withTransaction, query } from '../../../db.js';
import {
  allowedFields,
  assertLinkContext,
  incidentSeverity,
  incidentStatus,
  incidentSummary,
  incidentTitle,
  loadIncidentDetails,
  parseEvidenceEntries,
  parseLinks,
  parseTimelineEntries,
} from './_shared.js';

export const dynamic = 'force-dynamic';

function transitionTimestamps(status: string): { containedAt: string | null; resolvedAt: string | null } {
  const now = new Date().toISOString();
  return {
    containedAt: ['contained', 'resolved', 'closed'].includes(status) ? now : null,
    resolvedAt: ['resolved', 'closed'].includes(status) ? now : null,
  };
}

async function insertChildren(client: { query: Function }, workspaceId: string, incidentId: string, userId: string, links: ReturnType<typeof parseLinks>, timeline: ReturnType<typeof parseTimelineEntries>, evidence: ReturnType<typeof parseEvidenceEntries>): Promise<void> {
  for (const link of links) {
    await assertLinkContext(client, workspaceId, link);
    await client.query(
      `insert into incident_resource_link (workspace_id, incident_id, resource_type, resource_id, added_by)
       values ($1::uuid, $2::uuid, $3, $4::uuid, $5::uuid)`,
      [workspaceId, incidentId, link.resourceType, link.resourceId, userId],
    );
  }
  await client.query(
    `insert into incident_timeline (workspace_id, incident_id, kind, summary, actor_id)
     values ($1::uuid, $2::uuid, 'reported', 'Incident oluşturuldu', $3::uuid)`,
    [workspaceId, incidentId, userId],
  );
  for (const entry of timeline) {
    await client.query(
      `insert into incident_timeline (workspace_id, incident_id, occurred_at, kind, summary, actor_id)
       values ($1::uuid, $2::uuid, $3::timestamptz, $4, $5, $6::uuid)`,
      [workspaceId, incidentId, entry.occurredAt, entry.kind, entry.summary, userId],
    );
  }
  for (const entry of evidence) {
    await client.query(
      `insert into incident_evidence (workspace_id, incident_id, evidence_type, label, reference, sha256, added_by)
       values ($1::uuid, $2::uuid, $3, $4, $5, $6, $7::uuid)`,
      [workspaceId, incidentId, entry.evidenceType, entry.label, entry.reference, entry.sha256, userId],
    );
  }
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (_context, workspaceId) => {
    const result = await query(
      `select i.id::text, i.title, i.summary, i.severity, i.status, i.version,
              i.owner_id::text as "ownerId", au.display_name as "ownerName",
              i.created_at as "createdAt", i.updated_at as "updatedAt",
              i.contained_at as "containedAt", i.resolved_at as "resolvedAt",
              (select count(*)::int from incident_resource_link irl where irl.incident_id = i.id) as "linkCount",
              (select count(*)::int from incident_timeline it where it.incident_id = i.id) as "timelineCount",
              (select count(*)::int from incident_evidence ie where ie.incident_id = i.id) as "evidenceCount"
         from incident i
         join eb_security.member_directory au on au.id = i.owner_id
        where i.workspace_id = $1::uuid
        order by i.updated_at desc`,
      [workspaceId],
    );
    return Response.json({ incidents: result.rows });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    requireRole(context, workspaceId, ['admin', 'editor']);
    const body = await parseJson(request);
    allowedFields(body, ['title', 'summary', 'severity', 'status', 'containmentSummary', 'resolutionSummary', 'links', 'timeline', 'evidence']);
    const title = incidentTitle(body.title);
    const summary = incidentSummary(body.summary);
    const severity = incidentSeverity(body.severity);
    const status = incidentStatus(body.status);
    const containmentSummary = body.containmentSummary === undefined ? null : body.containmentSummary === null ? null : incidentSummary(body.containmentSummary);
    const resolutionSummary = body.resolutionSummary === undefined ? null : body.resolutionSummary === null ? null : incidentSummary(body.resolutionSummary);
    const links = parseLinks(body.links);
    const timeline = parseTimelineEntries(body.timeline);
    const evidence = parseEvidenceEntries(body.evidence);
    const timestamps = transitionTimestamps(status);
    const correlation = correlationId(request);
    const result = await withTransaction(async (client) => {
      const inserted = await client.query(
        `insert into incident
          (workspace_id, title, summary, severity, status, owner_id, created_by,
           containment_summary, contained_at, contained_by, resolution_summary, resolved_at, resolved_by)
         values ($1::uuid, $2, $3, $4, $5, $6::uuid, $6::uuid,
                 $7, $8::timestamptz, $9::uuid, $10, $11::timestamptz, $12::uuid)
         returning id::text`,
        [workspaceId, title, summary, severity, status, context.userId, containmentSummary, timestamps.containedAt, timestamps.containedAt ? context.userId : null, resolutionSummary, timestamps.resolvedAt, timestamps.resolvedAt ? context.userId : null],
      );
      const incidentId = inserted.rows[0].id;
      await insertChildren(client, workspaceId, incidentId, context.userId, links, timeline, evidence);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'incident.created', 'incident', $3::uuid, true, 'INCIDENT_OWNER', $4::text[], $5)`,
        [workspaceId, context.userId, incidentId, ['title', 'summary', 'severity', 'status', 'containmentSummary', 'resolutionSummary', 'links', 'timeline', 'evidence'], correlation],
      );
      return loadIncidentDetails(client, incidentId, workspaceId);
    });
    if (!result) throw new ApiError('INCIDENT_CREATE_FAILED', 500);
    return Response.json({ incident: result }, { status: 201 });
  });
}
