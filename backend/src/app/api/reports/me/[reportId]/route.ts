import { ApiError, correlationId, parseJson, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields } from '../../../workshops/_shared.js';
import { requireUuid } from '../../../workshops/_shared.js';
import {
  computeReportMetrics,
  reportProjection,
  reportSelect,
  requireReportDate,
  requireReportVersion,
  type ReportRow,
} from '../../_shared.js';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ reportId: string }> };

export async function GET(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const reportId = requireUuid((await context.params).reportId, 'REPORT_ID_INVALID');
    const result = await query<ReportRow>(
      `${reportSelect}
       where er.id = $1::uuid and er.workspace_id = $2::uuid and er.editor_id = $3::uuid`,
      [reportId, workspaceId, auth.userId],
    );
    if (!result.rows[0]) throw new ApiError('REPORT_NOT_FOUND', 404);
    return Response.json({ report: reportProjection(result.rows[0]), visibility: 'self' }, { headers: { 'cache-control': 'no-store' } });
  });
}

export async function PATCH(request: Request, context: Context) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    const reportId = requireUuid((await context.params).reportId, 'REPORT_ID_INVALID');
    const body = await parseJson(request);
    assertAllowedFields(body, ['summary', 'version']);
    const version = requireReportVersion(body.version);
    const summary = typeof body.summary === 'string' && body.summary.length <= 4000 ? body.summary.trim() : null;
    if (summary === null) throw new ApiError('REPORT_SUMMARY_INVALID', 400);
    const report = await withTransaction(async (client) => {
      const current = await client.query<ReportRow>(
        `${reportSelect}
         where er.id = $1::uuid and er.workspace_id = $2::uuid and er.editor_id = $3::uuid
         for update of er`,
        [reportId, workspaceId, auth.userId],
      );
      const row = current.rows[0];
      if (!row) throw new ApiError('REPORT_NOT_FOUND', 404);
      if (row.version !== version) throw new ApiError('VERSION_CONFLICT', 409);
      const metrics = await computeReportMetrics(client, workspaceId, auth.userId, row.periodStart, row.periodEnd);
      const updated = await client.query<ReportRow>(
        `update editor_report
            set summary = $1,
                metrics = $2::jsonb,
                version = version + 1,
                updated_at = now()
          where id = $3::uuid and workspace_id = $4::uuid and editor_id = $5::uuid and version = $6
          returning id::text as id, workspace_id::text as "workspaceId", editor_id::text as "editorId",
                    $7::text as "editorName", period_start as "periodStart", period_end as "periodEnd",
                    summary, metrics, version, created_at as "createdAt", updated_at as "updatedAt"`,
        [summary, JSON.stringify(metrics), reportId, workspaceId, auth.userId, version, auth.user.displayName],
      );
      if (updated.rowCount !== 1) throw new ApiError('VERSION_CONFLICT', 409);
      await client.query(
        `select eb_audit.append_event($1::uuid, $2::uuid, 'editor.report.updated', 'editor_report', $3::uuid, true, 'REPORT_UPDATED', $4::text[], $5, $6, $7)`,
        [workspaceId, auth.userId, reportId, ['summary', 'metrics'], correlationId(request), version, updated.rows[0]!.version],
      );
      return { ...row, ...updated.rows[0]!, editorName: auth.user.displayName };
    });
    return Response.json({ report: reportProjection(report), visibility: 'self' });
  });
}
