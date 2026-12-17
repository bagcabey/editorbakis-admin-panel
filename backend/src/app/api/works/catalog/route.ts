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

/** The catalog is grouped by domain; specialization remains a separate filter. */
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
                  coalesce(json_agg(distinct sca.alias order by sca.alias)
                    filter (where sca.id is not null and sca.active), '[]'::json) as aliases,
                  coalesce(json_agg(distinct jsonb_build_object('code', ss.code, 'name', ss.name)
                    order by ss.sort_order, ss.code)
                    filter (where ss.code is not null and ss.active), '[]'::json) as specializations
             from service_catalog_item sci
             left join service_catalog_alias sca on sca.catalog_item_id = sci.id
             left join service_catalog_item_specialization scis on scis.catalog_item_id = sci.id
             left join service_specialization ss on ss.code = scis.specialization_code
            where sci.active = true and sci.publicly_selectable = true
            group by sci.id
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
        domains: domains.sort((left, right) => left.sortOrder - right.sortOrder),
        specializations,
      }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
