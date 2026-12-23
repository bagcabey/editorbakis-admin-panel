import { ApiError, correlationId, parseJson, requireRole, withAuthenticatedRequest } from '../../../../../api-utils.js';
import { query, withTransaction } from '../../../../../db.js';
import { assertAllowedFields, requireUuid, requireVersion } from '../../../workshops/_shared.js';
import { catalogErrorResponse, catalogSelectSql, catalogStatuses, optionalDescription, requiredCatalogFields, requiredText, safeCatalogItem } from '../_shared.js';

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

export async function PATCH(request: Request, { params }: { params: Promise<{ catalogId: string }> }) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
      requireRole(context, workspaceId, ['admin', 'lead_editor']);
      const catalogId = requireUuid((await params).catalogId, 'CATALOG_ID_INVALID');
      const body = await parseJson(request);
      assertAllowedFields(body, ['version', 'name', 'domain', 'kind', 'dataClass', 'workflowTemplateVersion', 'publiclySelectable', 'sortOrder', 'description', 'status']);
      const expectedVersion = Number(requireVersion(body.version));
      const idempotency = request.headers.get('idempotency-key')?.trim() || null;
      if (idempotency && idempotency.length > 200) throw new ApiError('IDEMPOTENCY_KEY_INVALID', 400);
      const correlation = idempotency ?? correlationId(request);
      if (Object.keys(body).length === 1) throw new ApiError('CATALOG_PATCH_EMPTY', 400);
      const item = await withTransaction(async (client) => {
        const currentResult = await client.query<Record<string, unknown>>(`${catalogSelectSql()} where sci.id = $1::uuid for update`, [catalogId]);
        const current = currentResult.rows[0];
        if (!current) throw new ApiError('CATALOG_ITEM_NOT_FOUND', 404);
        const replay = await client.query<{ resourceId: string | null }>(
          `select eb_audit.find_replay_resource($1::uuid, $2::uuid, $3, 'catalog.item.updated', $4::uuid)::text as "resourceId"`,
          [workspaceId, context.userId, correlation, catalogId],
        );
        if (replay.rows[0]?.resourceId) return { item: safeCatalogItem(current), replayed: true };
        const currentVersion = Number(current.version);
        if (currentVersion !== expectedVersion) {
          throw new ApiError('VERSION_CONFLICT', 409, { expectedVersion, currentVersion });
        }
        const normalized = requiredCatalogFields({
          code: current.code,
          name: Object.hasOwn(body, 'name') ? body.name : current.name,
          domain: Object.hasOwn(body, 'domain') ? body.domain : current.domain,
          kind: Object.hasOwn(body, 'kind') ? body.kind : current.kind,
          dataClass: Object.hasOwn(body, 'dataClass') ? body.dataClass : current.dataClass,
          workflowTemplateVersion: Object.hasOwn(body, 'workflowTemplateVersion') ? body.workflowTemplateVersion : current.workflowTemplateVersion,
          publiclySelectable: Object.hasOwn(body, 'publiclySelectable') ? body.publiclySelectable : current.publiclySelectable,
          sortOrder: Object.hasOwn(body, 'sortOrder') ? body.sortOrder : current.sortOrder,
          description: Object.hasOwn(body, 'description') ? body.description : current.description,
        });
        const nextName = normalized.name;
        const nextDescription = normalized.description;
        const nextStatus = Object.hasOwn(body, 'status') ? requiredText(body.status, 'CATALOG_STATUS_INVALID', 16) : String(current.status);
        if (!catalogStatuses.has(nextStatus)) throw new ApiError('CATALOG_STATUS_INVALID', 400);
        const result = await client.query<Record<string, unknown>>(
          `update service_catalog_item
              set canonical_name = $1,
                  domain = $2,
                  item_kind = $3,
                  data_class = $4::data_class,
                  workflow_template_version = $5,
                  publicly_selectable = $6,
                  sort_order = $7,
                  description = $8,
                  active = $9,
                  catalog_status = $10,
                  updated_by = $11::uuid,
                  updated_at = now(),
                  version = version + 1,
                  archived_by = case when $10 = 'archived' then $11::uuid else null end,
                  archived_at = case when $10 = 'archived' then now() else null end
            where id = $12::uuid and version = $13
            returning id::text as id, code, canonical_name as name, domain,
                      item_kind as kind, data_class::text as "dataClass",
                      workflow_template_version as "workflowTemplateVersion",
                      publicly_selectable as "publiclySelectable", sort_order as "sortOrder",
                      description, active, catalog_status as status, version,
                      updated_at as "updatedAt", archived_at as "archivedAt"`,
          [nextName, normalized.domain, normalized.kind, normalized.dataClass, normalized.workflowTemplateVersion, normalized.publiclySelectable, normalized.sortOrder, nextDescription, nextStatus === 'active', nextStatus, context.userId, catalogId, expectedVersion],
        );
        const row = result.rows[0];
        if (!row) throw new ApiError('VERSION_CONFLICT', 409, { expectedVersion, currentVersion: currentVersion + 1 });
        const changedFields = Object.keys(body).filter((field) => field !== 'version');
        await client.query(auditSql(), [workspaceId, context.userId, 'catalog.item.updated', catalogId, true, 'CATALOG_MANAGER', changedFields, correlation, expectedVersion, Number(row.version), JSON.stringify(safeCatalogItem(current)), JSON.stringify(safeCatalogItem(row))]);
        return { item: safeCatalogItem(row), replayed: false };
      });
      return Response.json({ item: item.item }, { headers: { ...headers(), ...(item.replayed ? { 'idempotent-replay': 'true' } : {}) } });
    } catch (error) {
      return catalogErrorResponse(error);
    }
  });
}
