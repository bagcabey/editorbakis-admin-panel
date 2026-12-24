import type { EditorTaskRecord, PolicyDecision, Session } from './types.js';

const ownerFields = [
  'id',
  'projectId',
  'status',
  'progress',
  'blocker',
  'progressNote',
  'version',
];

const summaryFields = ['id', 'projectId', 'status', 'progress', 'version'];

function membershipFor(session: Session, workspaceId: string) {
  return session.memberships.find(
    (membership) => membership.workspaceId === workspaceId && membership.userId === session.userId,
  );
}

export function decideEditorTaskRead(session: Session, task: EditorTaskRecord): PolicyDecision {
  const membership = membershipFor(session, task.workspaceId);
  if (!membership) {
    return {
      allowed: false,
      reasonCode: 'WORKSPACE_MEMBERSHIP_REQUIRED',
      visibleFields: [],
      redaction: 'safe_denial',
      auditRequired: true,
    };
  }

  const isAssignee = task.assigneeId === session.userId;
  if (isAssignee) {
    return {
      allowed: true,
      reasonCode: 'TASK_OWNER',
      visibleFields: ownerFields,
      redaction: 'none',
      auditRequired: false,
    };
  }

  return {
    allowed: true,
    reasonCode: 'TEAM_SUMMARY',
    visibleFields: summaryFields,
    redaction: 'team_summary',
    auditRequired: false,
  };
}

export function decideEditorTaskUpdate(session: Session, task: EditorTaskRecord): PolicyDecision {
  const membership = membershipFor(session, task.workspaceId);
  if (!membership) {
    return {
      allowed: false,
      reasonCode: 'WORKSPACE_MEMBERSHIP_REQUIRED',
      visibleFields: [],
      redaction: 'safe_denial',
      auditRequired: true,
    };
  }

  if (task.assigneeId !== session.userId && membership.role !== 'admin') {
    return {
      allowed: false,
      reasonCode: 'TASK_ASSIGNEE_REQUIRED',
      visibleFields: [],
      redaction: 'safe_denial',
      auditRequired: true,
    };
  }

  return {
    allowed: true,
    reasonCode: membership.role === 'admin' ? 'WORKSPACE_ADMIN' : 'TASK_ASSIGNEE',
    visibleFields: ownerFields,
    redaction: 'none',
    auditRequired: true,
  };
}
