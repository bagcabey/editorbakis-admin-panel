import { ApiError, errorResponse } from '../../../../api-utils.js';

export const catalogDomains = new Set(['editorial', 'education']);
export const catalogKinds = new Set(['client_service', 'education_program']);
export const catalogDataClasses = new Set(['internal', 'manuscript', 'student_sensitive', 'private_note', 'finance']);
export const catalogStatuses = new Set(['active', 'inactive', 'archived']);
export const catalogCodePattern = /^[a-z0-9]+(?:[._-][a-z0-9]+)+$/u;

export type CatalogItemRow = {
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
  active: boolean;
  status: string;
  version: number;
  updatedAt: string;
  archivedAt: string | null;
};

export function catalogSelectSql(): string {
  return `select sci.id::text as id,
                 sci.code,
                 sci.canonical_name as name,
                 sci.domain,
                 sci.item_kind as kind,
                 sci.data_class::text as "dataClass",
                 sci.workflow_template_version as "workflowTemplateVersion",
                 sci.publicly_selectable as "publiclySelectable",
                 sci.sort_order as "sortOrder",
                 sci.description,
                 sci.active,
                 sci.catalog_status as status,
                 sci.version,
                 sci.updated_at as "updatedAt",
                 sci.archived_at as "archivedAt"
            from service_catalog_item sci`;
}

export function safeCatalogItem(row: Record<string, unknown>): CatalogItemRow {
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    domain: String(row.domain),
    kind: String(row.kind),
    dataClass: String(row.dataClass),
    workflowTemplateVersion: Number(row.workflowTemplateVersion ?? 1),
    publiclySelectable: Boolean(row.publiclySelectable),
    sortOrder: Number(row.sortOrder ?? 100),
    description: row.description === null || row.description === undefined ? null : String(row.description),
    active: Boolean(row.active),
    status: String(row.status ?? (row.active ? 'active' : 'inactive')),
    version: Number(row.version ?? 1),
    updatedAt: String(row.updatedAt ?? ''),
    archivedAt: row.archivedAt === null || row.archivedAt === undefined ? null : String(row.archivedAt),
  };
}

export function requiredText(value: unknown, code: string, maxLength: number): string {
  if (typeof value !== 'string') throw new ApiError(code, 400);
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength || /[\u0000\r\n]/u.test(normalized)) throw new ApiError(code, 400);
  return normalized;
}

export function optionalDescription(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  return requiredText(value, 'CATALOG_DESCRIPTION_INVALID', 2000);
}

export function requiredCatalogFields(body: Record<string, unknown>): {
  code: string;
  name: string;
  domain: string;
  kind: string;
  dataClass: string;
  workflowTemplateVersion: number;
  publiclySelectable: boolean;
  sortOrder: number;
  description: string | null;
} {
  const code = requiredText(body.code, 'CATALOG_CODE_INVALID', 120).toLowerCase();
  const name = requiredText(body.name, 'CATALOG_NAME_INVALID', 240);
  const domain = requiredText(body.domain, 'CATALOG_DOMAIN_INVALID', 32);
  const kind = requiredText(body.kind, 'CATALOG_KIND_INVALID', 40);
  const dataClass = requiredText(body.dataClass, 'CATALOG_DATA_CLASS_INVALID', 40);
  const workflowTemplateVersion = Number(body.workflowTemplateVersion ?? 1);
  const sortOrder = Number(body.sortOrder ?? 100);
  if (!catalogCodePattern.test(code) || !catalogDomains.has(domain) || !catalogKinds.has(kind) || !catalogDataClasses.has(dataClass)) {
    throw new ApiError('CATALOG_INPUT_INVALID', 400);
  }
  if ((domain === 'editorial' && kind !== 'client_service') || (domain === 'education' && kind !== 'education_program')) {
    throw new ApiError('CATALOG_KIND_DOMAIN_MISMATCH', 400);
  }
  if (!Number.isInteger(workflowTemplateVersion) || workflowTemplateVersion < 1 || workflowTemplateVersion > 1000) {
    throw new ApiError('CATALOG_WORKFLOW_VERSION_INVALID', 400);
  }
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000) throw new ApiError('CATALOG_SORT_ORDER_INVALID', 400);
  if (typeof body.publiclySelectable !== 'boolean') throw new ApiError('CATALOG_PUBLIC_SELECTION_INVALID', 400);
  return { code, name, domain, kind, dataClass, workflowTemplateVersion, publiclySelectable: body.publiclySelectable, sortOrder, description: optionalDescription(body.description) };
}

export function catalogErrorResponse(error: unknown): Response {
  const code = error && typeof error === 'object' ? (error as { code?: unknown }).code : undefined;
  if (code === '23505') return Response.json({ error: 'CATALOG_CODE_EXISTS' }, { status: 409 });
  if (code === '23514') return Response.json({ error: 'CATALOG_INPUT_INVALID' }, { status: 400 });
  return errorResponse(error);
}
