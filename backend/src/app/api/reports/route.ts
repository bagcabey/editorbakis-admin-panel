import { ApiError, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { query } from '../../../db.js';
import { reportProjection, reportSelect, requireReportDate, safeReportLimit, type ReportRow } from './_shared.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (auth, workspaceId) => {
    requireRole(auth, workspaceId, ['admin']);
    const url = new URL(request.url);
    const fromValue = url.searchParams.get('from');
    const toValue = url.searchParams.get('to');
    const from = fromValue ? requireReportDate(fromValue, 'REPORT_PERIOD_START_INVALID') : null;
    const to = toValue ? requireReportDate(toValue, 'REPORT_PERIOD_END_INVALID') : null;
    if ((from && !to) || (!from && to)) throw new ApiError('REPORT_PERIOD_REQUIRED', 400);
    const result = await query<ReportRow>(
      `${reportSelect}
       where er.workspace_id = $1::uuid
         and ($2::date is null or er.period_start >= $2::date)
         and ($3::date is null or er.period_end <= $3::date)
       order by er.period_end desc, er.editor_id, er.id
       limit $4`,
      [workspaceId, from, to, safeReportLimit(url.searchParams.get('limit'))],
    );
    return Response.json({ reports: result.rows.map(reportProjection), visibility: 'workspace_admin' }, { headers: { 'cache-control': 'no-store' } });
  });
}
