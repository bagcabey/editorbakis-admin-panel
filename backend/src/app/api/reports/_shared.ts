import { ApiError } from '../../../api-utils.js';

export type ReportMetrics = {
  activeWorks: number;
  serviceDistribution: Record<string, number>;
  deliveryPerformance: {
    total: number;
    prepared: number;
    sent: number;
    acknowledged: number;
    accepted: number;
    changesRequested: number;
  };
  revisionRounds: number;
  openBlockers: number;
};

export type ReportRow = {
  id: string;
  workspaceId: string;
  editorId: string;
  editorName: string;
  periodStart: string;
  periodEnd: string;
  summary: string;
  metrics: ReportMetrics;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export const reportSelect = `
  select er.id::text as id,
         er.workspace_id::text as "workspaceId",
         er.editor_id::text as "editorId",
         au.display_name as "editorName",
         er.period_start as "periodStart",
         er.period_end as "periodEnd",
         er.summary,
         er.metrics,
         er.version,
         er.created_at as "createdAt",
         er.updated_at as "updatedAt"
    from editor_report er
    join app_user au on au.id = er.editor_id`;

export function requireReportDate(value: unknown, code: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new ApiError(code, 400);
  }
  return value;
}

export function reportProjection(row: ReportRow): Record<string, unknown> {
  return {
    id: row.id,
    editorId: row.editorId,
    editorName: row.editorName,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    summary: row.summary,
    metrics: row.metrics,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function requireReportVersion(value: unknown): number {
  const version = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isInteger(version) || version < 1) throw new ApiError('VERSION_REQUIRED', 428);
  return version;
}

export function safeReportLimit(value: string | null): number {
  const limit = value === null || value === '' ? 50 : Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError('LIMIT_INVALID', 400);
  return limit;
}

export async function computeReportMetrics(
  client: { query<T extends Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: T[] }> },
  workspaceId: string,
  editorId: string,
  periodStart: string,
  periodEnd: string,
): Promise<ReportMetrics> {
  const activeWorks = await client.query<{ count: number }>(
    `select count(*)::int as count
       from project p
      where p.workspace_id = $1::uuid
        and p.primary_editor_id = $2::uuid
        and p.status not in ('completed', 'archived', 'cancelled')
        and p.created_at < ($4::date + interval '1 day')
        and p.created_at >= $3::date`,
    [workspaceId, editorId, periodStart, periodEnd],
  );
  const serviceRows = await client.query<{ code: string; count: number }>(
    `select sci.code, count(*)::int as count
       from project_service ps
       join project p on p.id = ps.project_id
       join service_catalog_item sci on sci.id = ps.catalog_item_id
      where p.workspace_id = $1::uuid and p.primary_editor_id = $2::uuid
        and ps.status <> 'cancelled'
        and ps.created_at < ($4::date + interval '1 day')
        and ps.created_at >= $3::date
      group by sci.code order by sci.code`,
    [workspaceId, editorId, periodStart, periodEnd],
  );
  const deliveryRows = await client.query<{ total: number; prepared: number; sent: number; acknowledged: number; accepted: number; changesRequested: number }>(
    `select count(*)::int as total,
            count(*) filter (where de.status = 'prepared')::int as prepared,
            count(*) filter (where de.status = 'sent')::int as sent,
            count(*) filter (where de.status = 'acknowledged')::int as acknowledged,
            count(*) filter (where de.status = 'accepted')::int as accepted,
            count(*) filter (where de.status = 'changes_requested')::int as "changesRequested"
       from delivery_event de
       join project_service ps on ps.id = de.project_service_id
       join project p on p.id = ps.project_id
      where p.workspace_id = $1::uuid and p.primary_editor_id = $2::uuid
        and de.created_at < ($4::date + interval '1 day')
        and de.created_at >= $3::date`,
    [workspaceId, editorId, periodStart, periodEnd],
  );
  const revisionRows = await client.query<{ count: number }>(
    `select count(*)::int as count
       from revision_round rr
       join project_service ps on ps.id = rr.project_service_id
       join project p on p.id = ps.project_id
      where p.workspace_id = $1::uuid and p.primary_editor_id = $2::uuid
        and rr.created_at < ($4::date + interval '1 day')
        and rr.created_at >= $3::date`,
    [workspaceId, editorId, periodStart, periodEnd],
  );
  const blockerRows = await client.query<{ count: number }>(
    `select count(*)::int as count
       from editor_task et
       join project_operation po on po.id = et.project_operation_id
       join project_service ps on ps.id = po.project_service_id
       join project p on p.id = ps.project_id
      where p.workspace_id = $1::uuid and et.assignee_id = $2::uuid
        and et.status in ('blocked', 'waiting_for_input')
        and et.created_at < ($4::date + interval '1 day')
        and et.created_at >= $3::date`,
    [workspaceId, editorId, periodStart, periodEnd],
  );
  const delivery = deliveryRows.rows[0] ?? { total: 0, prepared: 0, sent: 0, acknowledged: 0, accepted: 0, changesRequested: 0 };
  return {
    activeWorks: Number(activeWorks.rows[0]?.count ?? 0),
    serviceDistribution: Object.fromEntries(serviceRows.rows.map((row) => [row.code, Number(row.count)])),
    deliveryPerformance: {
      total: Number(delivery.total),
      prepared: Number(delivery.prepared),
      sent: Number(delivery.sent),
      acknowledged: Number(delivery.acknowledged),
      accepted: Number(delivery.accepted),
      changesRequested: Number(delivery.changesRequested),
    },
    revisionRounds: Number(revisionRows.rows[0]?.count ?? 0),
    openBlockers: Number(blockerRows.rows[0]?.count ?? 0),
  };
}
