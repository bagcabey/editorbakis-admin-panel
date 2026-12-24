import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { withTransaction } from '../../../../../db.js';
import { allowedFields, expectedVersion, parseEvidenceEntries, requireIncident, requireUuid } from '../../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ incidentId: string }> };

export async function POST(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin', 'editor']);
    const incidentId = requireUuid((await context.params).incidentId);
    const body = await parseJson(request);
    allowedFields(body, ['version', 'evidenceType', 'label', 'reference', 'sha256']);
    const version = expectedVersion(request, body);
    const entries = parseEvidenceEntries([{ evidenceType: body.evidenceType, label: body.label, reference: body.reference, sha256: body.sha256 }]);
    const entry = entries[0];
    if (!entry) throw new ApiError('INCIDENT_EVIDENCE_ENTRY_INVALID', 400);
    const correlation = correlationId(request);
    const result = await withTransaction(async (client) => {
      const current = await requireIncident(client, incidentId, workspaceId);
      if (current.version !== version) throw new ApiError('INCIDENT_VERSION_CONFLICT', 409, { currentVersion: current.version });
      const inserted = await client.query(
        `insert into incident_evidence (workspace_id, incident_id, evidence_type, label, reference, sha256, added_by)
         values ($1::uuid, $2::uuid, $3, $4, $5, $6, $7::uuid)
         returning id::text, evidence_type as "evidenceType", label, reference, sha256, added_by::text as "addedBy", created_at as "createdAt"`,
        [workspaceId, incidentId, entry.evidenceType, entry.label, entry.reference, entry.sha256, auth.userId],
      );
      await client.query(`update incident set version = version + 1, updated_at = now() where id = $1::uuid and version = $2`, [incidentId, version]);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'incident.evidence.added', 'incident', $3::uuid, true, 'INCIDENT_OWNER_OR_ADMIN', $4::text[], $5, $6, $7)`,
        [workspaceId, auth.userId, incidentId, ['evidence'], correlation, version, version + 1],
      );
      return inserted.rows[0];
    });
    return Response.json({ evidence: result }, { status: 201, headers: { etag: `"${version + 1}"` } });
  });
}
