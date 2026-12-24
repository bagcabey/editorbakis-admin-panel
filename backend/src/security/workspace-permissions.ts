import type { AuthContext } from '../auth.js';
import { query } from '../db.js';
import type { WorkspaceRole } from '../types.js';

export const SAFE_WORKSPACE_PERMISSIONS = [
  'work.read.summary',
  'work.create',
  'work.update.own',
  'calendar.read.team_summary',
  'calendar.manage.own',
  'workshop.read.summary',
  'workshop.manage.own',
  'team.read.summary',
  'message.create',
  'announcement.read',
  'announcement.create',
  'library.read',
  'help.read',
] as const;

export type SafeWorkspacePermission = (typeof SAFE_WORKSPACE_PERMISSIONS)[number];

/** Permissions that are safe to expose through a custom role. */
export const READ_ONLY_WORKSPACE_PERMISSIONS = [
  'work.read.summary',
  'calendar.read.team_summary',
  'workshop.read.summary',
  'team.read.summary',
  'announcement.read',
  'library.read',
  'help.read',
] as const satisfies readonly SafeWorkspacePermission[];

const readOnlyPermissionSet = new Set<string>(READ_ONLY_WORKSPACE_PERMISSIONS);

const safePermissionSet = new Set<string>(SAFE_WORKSPACE_PERMISSIONS);
const editorPermissions = new Set<SafeWorkspacePermission>([
  'work.read.summary',
  'work.create',
  'work.update.own',
  'calendar.read.team_summary',
  'calendar.manage.own',
  'workshop.read.summary',
  'workshop.manage.own',
  'team.read.summary',
  'message.create',
  'announcement.read',
  'library.read',
  'help.read',
]);
const leadEditorPermissions = new Set<SafeWorkspacePermission>(READ_ONLY_WORKSPACE_PERMISSIONS);
const adminPermissions = new Set<SafeWorkspacePermission>(SAFE_WORKSPACE_PERMISSIONS);

const fixedPermissions: Record<WorkspaceRole, Set<SafeWorkspacePermission>> = {
  editor: editorPermissions,
  lead_editor: leadEditorPermissions,
  admin: adminPermissions,
};

function isSafeWorkspacePermission(value: string): value is SafeWorkspacePermission {
  return safePermissionSet.has(value);
}

function fixedRoleAllows(role: WorkspaceRole, permission: SafeWorkspacePermission): boolean {
  return fixedPermissions[role]?.has(permission) ?? false;
}

/**
 * Resolve the effective safe permission for the current tenant.
 *
 * Fixed roles preserve their existing semantics. A custom role is an
 * additional grant, but its row and permission assignments must still be
 * active at query time so archiving a role takes effect immediately.
 */
export async function hasWorkspacePermission(
  context: AuthContext,
  workspaceId: string,
  permission: string,
): Promise<boolean> {
  if (!isSafeWorkspacePermission(permission)) return false;
  const membership = context.memberships.find((item) => item.workspaceId === workspaceId);
  if (!membership) return false;
  if (fixedRoleAllows(membership.role, permission)) return true;
  if (!membership.customRoleId) return false;
  if (!readOnlyPermissionSet.has(permission)) return false;

  const result = await query<{ allowed: boolean }>(
    `select exists (
       select 1
         from public.workspace_membership wm
         join public.workspace_custom_role r
           on r.id = wm.custom_role_id
          and r.workspace_id = wm.workspace_id
         join public.workspace_custom_role_permission rp
           on rp.role_id = r.id
          and rp.workspace_id = r.workspace_id
         join public.workspace_permission p
           on p.code = rp.permission_code
        where wm.workspace_id = $1::uuid
          and wm.user_id = $2::uuid
          and wm.membership_status = 'active'
          and r.active
          and p.active
          and p.enabled_for_custom_roles
          and p.code = $3::text
     ) as allowed`,
    [workspaceId, context.userId, permission],
  );
  return result.rows[0]?.allowed === true;
}
