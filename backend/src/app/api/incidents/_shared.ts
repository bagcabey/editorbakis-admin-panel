import { ApiError } from '../../../api-utils.js';
import { query } from '../../../db.js';

export const INCIDENT_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export const INCIDENT_STATUSES = ['open', 'investigating', 'contained', 'resolved', 'closed'] as const;
export const INCIDENT_RESOURCE_TYPES = [
  'work', 'project', 'project_operation', 'calendar_entry',
  'cohort', 'workshop_session', 'workspace_invitation', 'audit_event', 'access_grant',
] as const;
export const INCIDENT_TIMELINE_KINDS = ['reported', 'triage', 'update', 'containment', 'resolution', 'note'] as const;
export const INCIDENT_EVIDENCE_TYPES = ['log', 'trace', 'audit', 'screenshot', 'external_reference'] as const;

export type IncidentSeverity = typeof INCIDENT_SEVERITIES[number];
export type IncidentStatus = typeof INCIDENT_STATUSES[number];
export type IncidentResourceType = typeof INCIDENT_RESOURCE_TYPES[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256 = /^[0-9a-f]{64}$/i;

export type IncidentLink = { resourceType: IncidentResourceType; resourceId: string };
export type IncidentTimelineInput = { occurredAt: string; kind: typeof INCIDENT_TIMELINE_KINDS[number]; summary: string };
export type IncidentEvidenceInput = { evidenceType: typeof INCIDENT_EVIDENCE_TYPES[number]; label: string; reference: string; sha256: string | null };

export function requireUuid(value: unknown, code = 'INCIDENT_ID_INVALID'): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(code, 400);
  return value;
}

function requiredText(value: unknown, code: string, max: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max) throw new ApiError(code, 400);
  return text;
}

export function optionalText(value: unknown, code: string, max: number, fallback: string | null = null): string | null {
  if (value === undefined) return fallback;
  if (value === null) return null;
  return requiredText(value, code, max);
}

export function incidentTitle(value: unknown, fallback?: string): string {
  return value === undefined && fallback !== undefined ? fallback : requiredText(value, 'INCIDENT_TITLE_INVALID', 200);
}

export function incidentSummary(value: unknown, fallback?: string): string {
  return value === undefined && fallback !== undefined ? fallback : requiredText(value, 'INCIDENT_SUMMARY_INVALID', 20_000);
}

export function incidentSeverity(value: unknown, fallback: IncidentSeverity = 'medium'): IncidentSeverity {
  const next = value === undefined ? fallback : value;
  if (typeof next !== 'string' || !INCIDENT_SEVERITIES.includes(next as IncidentSeverity)) throw new ApiError('INCIDENT_SEVERITY_INVALID', 400);
  return next as IncidentSeverity;
}

export function incidentStatus(value: unknown, fallback: IncidentStatus = 'open'): IncidentStatus {
  const next = value === undefined ? fallback : value;
  if (typeof next !== 'string' || !INCIDENT_STATUSES.includes(next as IncidentStatus)) throw new ApiError('INCIDENT_STATUS_INVALID', 400);
  return next as IncidentStatus;
}

function parseInstant(value: unknown, code: string, fallback?: string): string {
  const next = value === undefined && fallback !== undefined ? fallback : value;
  if (typeof next !== 'string' || !Number.isFinite(Date.parse(next))) throw new ApiError(code, 400);
  return new Date(Date.parse(next)).toISOString();
}

export function parseLinks(value: unknown): IncidentLink[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 50) throw new ApiError('INCIDENT_LINKS_INVALID', 400);
  return value.map((item) => {
    if (!item || typeof item !== 'object') throw new ApiError('INCIDENT_LINK_INVALID', 400);
    const record = item as Record<string, unknown>;
    const unknown = Object.keys(record).filter((key) => !['resourceType', 'resourceId'].includes(key));
    if (unknown.length) throw new ApiError('INCIDENT_LINK_FIELDS_INVALID', 400, { fields: unknown });
    if (typeof record.resourceType !== 'string' || !INCIDENT_RESOURCE_TYPES.includes(record.resourceType as IncidentResourceType)) throw new ApiError('INCIDENT_RESOURCE_TYPE_INVALID', 400);
    return { resourceType: record.resourceType as IncidentResourceType, resourceId: requireUuid(record.resourceId, 'INCIDENT_RESOURCE_ID_INVALID') };
  });
}

export function parseTimelineEntries(value: unknown): IncidentTimelineInput[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100) throw new ApiError('INCIDENT_TIMELINE_INVALID', 400);
  return value.map((item) => {
    if (!item || typeof item !== 'object') throw new ApiError('INCIDENT_TIMELINE_ENTRY_INVALID', 400);
    const record = item as Record<string, unknown>;
    const unknown = Object.keys(record).filter((key) => !['occurredAt', 'kind', 'summary'].includes(key));
    if (unknown.length) throw new ApiError('INCIDENT_TIMELINE_FIELDS_INVALID', 400, { fields: unknown });
    const kind = record.kind;
    if (typeof kind !== 'string' || !INCIDENT_TIMELINE_KINDS.includes(kind as typeof INCIDENT_TIMELINE_KINDS[number])) throw new ApiError('INCIDENT_TIMELINE_KIND_INVALID', 400);
    return {
      occurredAt: parseInstant(record.occurredAt, 'INCIDENT_TIMELINE_DATE_INVALID'),
      kind: kind as typeof INCIDENT_TIMELINE_KINDS[number],
      summary: requiredText(record.summary, 'INCIDENT_TIMELINE_SUMMARY_INVALID', 10_000),
    };
  });
}

export function parseEvidenceEntries(value: unknown): IncidentEvidenceInput[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100) throw new ApiError('INCIDENT_EVIDENCE_INVALID', 400);
  return value.map((item) => {
    if (!item || typeof item !== 'object') throw new ApiError('INCIDENT_EVIDENCE_ENTRY_INVALID', 400);
    const record = item as Record<string, unknown>;
    const unknown = Object.keys(record).filter((key) => !['evidenceType', 'label', 'reference', 'sha256'].includes(key));
    if (unknown.length) throw new ApiError('INCIDENT_EVIDENCE_FIELDS_INVALID', 400, { fields: unknown });
    const evidenceType = record.evidenceType;
    if (typeof evidenceType !== 'string' || !INCIDENT_EVIDENCE_TYPES.includes(evidenceType as typeof INCIDENT_EVIDENCE_TYPES[number])) throw new ApiError('INCIDENT_EVIDENCE_TYPE_INVALID', 400);
    const sha256 = record.sha256 === undefined || record.sha256 === null || record.sha256 === '' ? null : record.sha256;
    if (sha256 !== null && (typeof sha256 !== 'string' || !SHA256.test(sha256))) throw new ApiError('INCIDENT_EVIDENCE_HASH_INVALID', 400);
    return {
      evidenceType: evidenceType as typeof INCIDENT_EVIDENCE_TYPES[number],
      label: requiredText(record.label, 'INCIDENT_EVIDENCE_LABEL_INVALID', 200),
      reference: requiredText(record.reference, 'INCIDENT_EVIDENCE_REFERENCE_INVALID', 2_000),
      sha256: sha256 as string | null,
    };
  });
}

export function allowedFields(body: Record<string, unknown>, fields: string[]): void {
  const unknown = Object.keys(body).filter((field) => !fields.includes(field));
  if (unknown.length) throw new ApiError('INCIDENT_FIELDS_INVALID', 400, { fields: unknown });
}

export function expectedVersion(request: Request, body: Record<string, unknown>): number {
  const header = request.headers.get('if-match')?.trim().replace(/^W\//u, '').replace(/^"|"$/gu, '');
  const version = Number(body.version ?? header);
  if (!Number.isInteger(version) || version < 1) throw new ApiError('INCIDENT_VERSION_REQUIRED', 428);
  return version;
}

export async function assertLinkContext(client: { query: Function }, workspaceId: string, link: IncidentLink): Promise<void> {
  const result = await client.query(
    `select eb_security.incident_resource_context_valid($1::uuid, $2, $3::uuid) as allowed`,
    [workspaceId, link.resourceType, link.resourceId],
  );
  if (!result.rows[0]?.allowed) throw new ApiError('INCIDENT_RESOURCE_NOT_ALLOWED', 403);
}

export async function loadIncidentDetails(client: { query: Function } | null, incidentId: string, workspaceId: string) {
  const runner = client ?? { query };
  const incident = await runner.query(
    `select i.id::text, i.title, i.summary, i.severity, i.status, i.version,
            i.owner_id::text as "ownerId", au.display_name as "ownerName",
            i.created_by::text as "createdBy", i.created_at as "createdAt", i.updated_at as "updatedAt",
            i.containment_summary as "containmentSummary", i.contained_at as "containedAt",
            i.resolution_summary as "resolutionSummary", i.resolved_at as "resolvedAt"
       from incident i
       join eb_security.member_directory au on au.id = i.owner_id
      where i.id = $1::uuid and i.workspace_id = $2::uuid`,
    [incidentId, workspaceId],
  );
  if (!incident.rows[0]) return null;
  const [links, timeline, evidence] = await Promise.all([
    runner.query(`select id::text, resource_type as "resourceType", resource_id::text as "resourceId", created_at as "createdAt" from incident_resource_link where incident_id = $1::uuid order by created_at`, [incidentId]),
    runner.query(`select id::text, occurred_at as "occurredAt", kind, summary, actor_id::text as "actorId", created_at as "createdAt" from incident_timeline where incident_id = $1::uuid order by occurred_at, created_at`, [incidentId]),
    runner.query(`select id::text, evidence_type as "evidenceType", label, reference, sha256, added_by::text as "addedBy", created_at as "createdAt" from incident_evidence where incident_id = $1::uuid order by created_at`, [incidentId]),
  ]);
  return { ...incident.rows[0], links: links.rows, timeline: timeline.rows, evidence: evidence.rows };
}

export async function requireIncident(client: { query: Function }, incidentId: string, workspaceId: string) {
  const result = await client.query(
    `select id::text, owner_id::text as "ownerId", title, summary, version, status, severity,
            containment_summary as "containmentSummary", contained_at as "containedAt", contained_by::text as "containedBy",
            resolution_summary as "resolutionSummary", resolved_at as "resolvedAt", resolved_by::text as "resolvedBy"
       from incident
      where id = $1::uuid and workspace_id = $2::uuid
      for update`,
    [incidentId, workspaceId],
  );
  if (!result.rows[0]) throw new ApiError('INCIDENT_NOT_FOUND', 404);
  return result.rows[0];
}
