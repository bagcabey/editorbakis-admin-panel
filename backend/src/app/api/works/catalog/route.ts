import { errorResponse, withAuthenticatedRequest } from '../../../../api-utils.js';
import { query } from '../../../../db.js';

export const dynamic = 'force-dynamic';

type CatalogItem = {
  id: string;
  code: string;
  name: string;
  domain: string;
  kind: string;
  dataClass: string;
  workflowTemplateVersion: number;
  publiclySelectable: boolean;
  sortOrder: number;
  description: string | null;
  aliases: string[];
  specializations: Array<{ code: string; name: string }>;
};

/** The catalog keeps a flat service list for existing consumers and grouped domains for discovery. */
export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async () => {
    try {
      const [domainsResult, itemsResult] = await Promise.all([
        query<Record<string, unknown>>(
          `select code, name, description, sort_order as "sortOrder"
             from service_catalog_domain
            where active = true
            order by sort_order, code`,
        ),
        query<Record<string, unknown>>(
          `select sci.id::text as id, sci.code, sci.canonical_name as name,
                  sci.domain, sci.item_kind as kind, sci.data_class::text as "dataClass",
                  sci.workflow_template_version as "workflowTemplateVersion",
                  sci.publicly_selectable as "publiclySelectable",
                  sci.sort_order as "sortOrder", sci.description,
                  coalesce((
                    select json_agg(alias_row.alias order by alias_row.alias)
                      from (
                        select distinct sca.alias
                          from service_catalog_alias sca
                         where sca.catalog_item_id = sci.id
                           and sca.active
                      ) alias_row
                  ), '[]'::json) as aliases,
                  coalesce((
                    select json_agg(
                      jsonb_build_object('code', specialization_row.code, 'name', specialization_row.name)
                      order by specialization_row.sort_order, specialization_row.code
                    )
                      from (
                        select distinct ss.code, ss.name, ss.sort_order
                          from service_catalog_item_specialization scis
                          join service_specialization ss on ss.code = scis.specialization_code
                         where scis.catalog_item_id = sci.id
                           and ss.active
                      ) specialization_row
                  ), '[]'::json) as specializations
             from service_catalog_item sci
            where sci.active = true and sci.publicly_selectable = true
            order by sci.domain, sci.sort_order, sci.canonical_name`,
        ),
      ]);
      const domains = domainsResult.rows.map((domain) => ({
        code: String(domain.code),
        name: String(domain.name),
        description: String(domain.description ?? ''),
        sortOrder: Number(domain.sortOrder ?? 100),
        items: [] as CatalogItem[],
      }));
      const domainMap = new Map(domains.map((domain) => [domain.code, domain]));
      const ungrouped: CatalogItem[] = [];
      const services: CatalogItem[] = [];
      for (const row of itemsResult.rows) {
        const item = row as CatalogItem;
        const normalized: CatalogItem = {
          id: String(item.id),
          code: String(item.code),
          name: String(item.name),
          domain: String(item.domain),
          kind: String(item.kind),
          dataClass: String(item.dataClass),
          workflowTemplateVersion: Number(item.workflowTemplateVersion ?? 1),
          publiclySelectable: Boolean(item.publiclySelectable),
          sortOrder: Number(item.sortOrder ?? 100),
          description: item.description === null || item.description === undefined ? null : String(item.description),
          aliases: Array.isArray(item.aliases) ? item.aliases.map(String) : [],
          specializations: Array.isArray(item.specializations)
            ? item.specializations as Array<{ code: string; name: string }>
            : [],
        };
        if (normalized.domain === 'editorial' && normalized.kind === 'client_service') services.push(normalized);
        const domain = domainMap.get(normalized.domain);
        if (domain) domain.items.push(normalized);
        else ungrouped.push(normalized);
      }
      if (ungrouped.length) domains.push({ code: 'other', name: 'Diğer', description: 'Tanımsız katalog kayıtları.', sortOrder: 999, items: ungrouped });
      const specializations = [...new Map(
        itemsResult.rows.flatMap((row) => Array.isArray(row.specializations) ? row.specializations as Array<{ code: string; name: string }> : [])
          .map((specialization) => [specialization.code, specialization] as const),
      ).values()].sort((left, right) => left.name.localeCompare(right.name, 'tr'));
      return Response.json({
        services,
        domains: domains.sort((left, right) => left.sortOrder - right.sortOrder),
        specializations,
      }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
