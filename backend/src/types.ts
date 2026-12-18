export type WorkspaceRole = 'editor' | 'lead_editor' | 'admin';

export type TaskStatus =
  | 'backlog'
  | 'planned'
  | 'in_progress'
  | 'ready_for_review'
  | 'completed'
  | 'blocked'
  | 'waiting_for_input'
  | 'cancelled';

export type DataClass = 'internal' | 'manuscript' | 'student_sensitive' | 'private_note' | 'finance';

export type Membership = {
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  customRoleId: string | null;
};

export type Session = {
  userId: string;
  memberships: Membership[];
};

export type EditorTaskRecord = {
  id: string;
  workspaceId: string;
  projectId: string;
  projectOwnerId: string | null;
  assigneeId: string | null;
  reviewerId: string | null;
  status: TaskStatus;
  progress: number;
  blocker: string | null;
  progressNote: string | null;
  version: number;
  dataClass: DataClass;
};

export type EditorTaskPatch = {
  progress?: number;
  progressNote?: string | null;
};

export type AuditEvent = {
  workspaceId: string;
  actorId: string;
  action: string;
  resourceType: 'editor_task';
  resourceId: string;
  dataClass: DataClass;
  allowed: boolean;
  reason: string;
  changedFields: string[];
  correlationId: string;
  expectedVersion: number | null;
  currentVersion: number | null;
  occurredAt: string;
};

export type PolicyDecision = {
  allowed: boolean;
  reasonCode: string;
  visibleFields: string[];
  redaction: 'none' | 'team_summary' | 'owner_summary' | 'safe_denial';
  auditRequired: boolean;
};
