import { ApiError } from '../api-utils.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_]{1,63}$/u;

export type CustomRoleReference = {
  provided: boolean;
  id: string | null;
  code: string | null;
};

export type ResolvedCustomRole = {
  id: string;
  code: string;
  label: string;
  version: number;
};

function nullableText(value: unknown, code: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new ApiError(code, 400);
  const normalized = value.trim().toLowerCase();
  return normalized || null;
}

/** Parse the admin-only assignment fields without silently accepting both. */
export function parseCustomRoleReference(body: Record<string, unknown>): CustomRoleReference {
  const provided = Object.hasOwn(body, 'customRoleId') || Object.hasOwn(body, 'customRoleCode');
  if (!provided) return { provided: false, id: null, code: null };

  const rawId = body.customRoleId;
  const id = rawId === undefined || rawId === null || rawId === '' ? null : rawId;
  if (id !== null && (typeof id !== 'string' || !UUID_PATTERN.test(id))) {
    throw new ApiError('CUSTOM_ROLE_ID_INVALID', 400);
  }

  const code = nullableText(body.customRoleCode, 'CUSTOM_ROLE_CODE_INVALID');
  if (code !== null && !ROLE_CODE_PATTERN.test(code)) {
    throw new ApiError('CUSTOM_ROLE_CODE_INVALID', 400);
  }
  if (id !== null && code !== null) {
    throw new ApiError('CUSTOM_ROLE_REFERENCE_CONFLICT', 400);
  }
  return { provided: true, id: id as string | null, code };
}

export async function resolveActiveCustomRole(
  client: { query: <T>(text: string, values?: unknown[]) => Promise<{ rows: T[] }> },
  workspaceId: string,
  reference: CustomRoleReference,
): Promise<ResolvedCustomRole | null> {
  if (!reference.provided || (reference.id === null && reference.code === null)) return null;
  const result = await client.query<ResolvedCustomRole>(
    `select id::text, code, label, version
       from public.workspace_custom_role
      where workspace_id = $1::uuid
        and active
        and (($2::uuid is not null and id = $2::uuid)
          or ($3::text is not null and code = $3::text))
      limit 1`,
    [workspaceId, reference.id, reference.code],
  );
  if (!result.rows[0]) throw new ApiError('CUSTOM_ROLE_NOT_FOUND', 404);
  return result.rows[0];
}
