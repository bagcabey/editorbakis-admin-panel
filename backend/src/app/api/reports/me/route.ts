import { ApiError, correlationId, parseJson, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields } from '../../workshops/_shared.js';
import {
  computeReportMetrics,
  reportProjection,
  reportSelect,
  requireReportDate,
  type ReportRow,
} from '../_shared.js';

export const dynamic = 'force-dynamic';

function periodFromUrl(request: Request): { from: string | null; to: string | null } {
  const url = new URL(request.url);
  const fromValue = url.searchParams.get('from');
  const toValue = url.searchParams.get('to');
  const from = fromValue ? requireReportDate(fromValue, 'REPORT_PERIOD_START_INVALID') : null;
  const to = toValue ? requireReportDate(toValue, 'REPORT_PERIOD_END_INVALID') : null;
  if ((from && !to) || (!from && to)) throw new ApiError('REPORT_PERIOD_REQUIRED', 400);
  return { from, to };
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const { from, to } = periodFromUrl(request);
    const result = await query<ReportRow>(
      `${reportSelect}
       where er.workspace_id = $1::uuid and er.editor_id = $2::uuid
         and ($3::date is null or er.period_start >= $3::date)
         and ($4::date is null or er.period_end <= $4::date)
       order by er.period_end desc, er.id desc`,
      [workspaceId, auth.userId, from, to],
    );
    return Response.json({ reports: result.rows.map(reportProjection), visibility: 'self' }, { headers: { 'cache-control': 'no-store' } });
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const body = await parseJson(request);
    assertAllowedFields(body, ['periodStart', 'periodEnd', 'summary']);
    const periodStart = requireReportDate(body.periodStart, 'REPORT_PERIOD_START_INVALID');
    const periodEnd = requireReportDate(body.periodEnd, 'REPORT_PERIOD_END_INVALID');
    if (periodEnd < periodStart) throw new ApiError('REPORT_PERIOD_INVALID', 400);
    const summary = body.summary === undefined || body.summary === null || body.summary === ''
      ? ''
      : typeof body.summary === 'string' && body.summary.length <= 4000 ? body.summary.trim() : null;
    if (summary === null) throw new ApiError('REPORT_SUMMARY_INVALID', 400);

    const report = await withTransaction(async (client) => {
      const existing = await client.query<{ id: string }>(
        `select id::text from editor_report
          where workspace_id = $1::uuid and editor_id = $2::uuid
            and period_start = $3::date and period_end = $4::date
          for update`,
        [workspaceId, auth.userId, periodStart, periodEnd],
      );
      if (existing.rows[0]) throw new ApiError('REPORT_ALREADY_EXISTS', 409);
      const metrics = await computeReportMetrics(client, workspaceId, auth.userId, periodStart, periodEnd);
      const inserted = await client.query<ReportRow>(
        `insert into editor_report (workspace_id, editor_id, period_start, period_end, summary, metrics)
         values ($1::uuid, $2::uuid, $3::date, $4::date, $5, $6::jsonb)
         returning id::text as id, workspace_id::text as "workspaceId", editor_id::text as "editorId",
                   $7::text as "editorName", period_start as "periodStart", period_end as "periodEnd",
                   summary, metrics, version, created_at as "createdAt", updated_at as "updatedAt"`,
        [workspaceId, auth.userId, periodStart, periodEnd, summary, JSON.stringify(metrics), auth.user.displayName],
      );
      const row = inserted.rows[0]!;
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'editor.report.created', 'editor_report', $3::uuid, true, 'REPORT_CREATED', $4::text[], $5)`,
        [workspaceId, auth.userId, row.id, ['periodStart', 'periodEnd', 'summary', 'metrics'], correlationId(request)],
      );
      return row;
    });
    return Response.json({ report: reportProjection(report) }, { status: 201 });
  });
}
