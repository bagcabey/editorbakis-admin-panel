import { correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query, withTransaction } from '../../../../db.js';
import { assertAllowedFields } from '../../workshops/_shared.js';
import {
  catalogErrorResponse,
  catalogSelectSql,
  requiredCatalogFields,
  safeCatalogItem,
} from './_shared.js';

export const dynamic = 'force-dynamic';

function headers(): HeadersInit {
  return { 'cache-control': 'no-store', vary: 'cookie' };
}

function auditSql(): string {
  return `select eb_audit.append_event(
    $1::uuid, $2::uuid, $3, 'service_catalog_item', $4::uuid, $5, $6,
    $7::text[], $8, $9, $10, $11::jsonb, $12::jsonb
  )`;
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const [itemsResult, domainsResult] = await Promise.all([
        query<Record<string, unknown>>(`${catalogSelectSql()} where not exists (select 1 from eb_security.hidden_record h where h.kind = 'service' and h.record_id = sci.id) order by sci.domain, sci.sort_order, sci.canonical_name`),
        query<Record<string, unknown>>(`select code, name, description, sort_order as "sortOrder" from service_catalog_domain where active = true order by sort_order, code`),
      ]);
      return Response.json({ items: itemsResult.rows.map(safeCatalogItem), domains: domainsResult.rows }, { headers: headers() });
    } catch (error) {
      return catalogErrorResponse(error);
    }
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin']);
      const body = await parseJson(request);
      assertAllowedFields(body, ['code', 'name', 'domain', 'kind', 'dataClass', 'workflowTemplateVersion', 'publiclySelectable', 'sortOrder', 'description']);
      const input = requiredCatalogFields(body);
      const item = await withTransaction(async (client) => {
        const result = await client.query<Record<string, unknown>>(
          `insert into service_catalog_item
             (code, canonical_name, domain, item_kind, data_class,
              workflow_template_version, publicly_selectable, sort_order,
              description, active, catalog_status, updated_by, updated_at)
           values ($1, $2, $3, $4, $5::data_class, $6, $7, $8, $9, true, 'active', $10::uuid, now())
           returning id::text as id, code, canonical_name as name, domain,
                     item_kind as kind, data_class::text as "dataClass",
                     workflow_template_version as "workflowTemplateVersion",
                     publicly_selectable as "publiclySelectable", sort_order as "sortOrder",
                     description, active, catalog_status as status, version,
                     updated_at as "updatedAt", archived_at as "archivedAt"`,
          [input.code, input.name, input.domain, input.kind, input.dataClass, input.workflowTemplateVersion, input.publiclySelectable, input.sortOrder, input.description, context.userId],
        );
        const row = result.rows[0]!;
        await client.query(auditSql(), [workspaceId, context.userId, 'catalog.item.created', row.id, true, 'CATALOG_MANAGER', ['code', 'name', 'domain', 'kind', 'dataClass', 'workflowTemplateVersion', 'publiclySelectable', 'sortOrder', 'description'], correlationId(request), null, 1, null, JSON.stringify(safeCatalogItem(row))]);
        return safeCatalogItem(row);
      });
      return Response.json({ item }, { status: 201, headers: headers() });
    } catch (error) {
      return catalogErrorResponse(error);
    }
  });
}
