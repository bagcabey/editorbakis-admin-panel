import type { WorkspaceRole } from '../types.js';

export const MANAGED_WORKSPACE_ROLES = ['editor', 'lead_editor', 'admin'] as const satisfies readonly WorkspaceRole[];

export type ManagedWorkspaceRole = (typeof MANAGED_WORKSPACE_ROLES)[number];

export const WORKSPACE_ROLE_LABELS: Record<ManagedWorkspaceRole, string> = {
  admin: 'Yönetici',
  lead_editor: 'Baş editör',
  editor: 'Editör',
};

export function isManagedWorkspaceRole(value: unknown): value is ManagedWorkspaceRole {
  return typeof value === 'string' && (MANAGED_WORKSPACE_ROLES as readonly string[]).includes(value);
}

export function mayAssignWorkspaceRole(actorRole: WorkspaceRole, targetRole: ManagedWorkspaceRole): boolean {
  return actorRole === 'admin' && (targetRole === 'editor' || targetRole === 'lead_editor');
}
