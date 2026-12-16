import { withAuthenticatedRequest } from '../../../../api-utils.js';
import { query } from '../../../../db.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async () => {
    const result = await query(`
      select id::text, code, canonical_name as "name", domain,
             item_kind as "kind", data_class as "dataClass",
             workflow_template_version as "workflowTemplateVersion"
        from service_catalog_item
       where active = true and domain = 'editorial' and item_kind = 'client_service'
       order by canonical_name`);
    return Response.json({ services: result.rows });
  });
}
