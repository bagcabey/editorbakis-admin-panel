import { randomUUID } from 'node:crypto';
import { authenticateRequest, hasRole, type AuthContext } from './auth.js';
import { enterRequestDbContext, runWithRequestDbContext } from './db.js';
import type { WorkspaceRole } from './types.js';
import { hasWorkspacePermission, type SafeWorkspacePermission } from './security/workspace-permissions.js';

const selectedWorkspaceByContext = new WeakMap<AuthContext, string>();

export async function requireAuth(request: Request): Promise<AuthContext> {
  // Bind the request store before the authentication await. Mutating this
  // request-local box after authentication keeps the caller continuation
  // attached to the same store; enterWith after the await would not.
  const pendingContext = {
    userId: '00000000-0000-0000-0000-000000000000',
    workspaceId: '00000000-0000-0000-0000-000000000000',
  };
  enterRequestDbContext(pendingContext);
  const context = await authenticateRequest(request);
  if (!context) throw new ApiError('UNAUTHENTICATED', 401);
  const requestedWorkspace = request.headers.get('x-workspace-id')?.trim() || null;
  const workspaceId = workspaceIdOf(context, requestedWorkspace);
  selectedWorkspaceByContext.set(context, workspaceId);
  pendingContext.userId = context.userId;
  pendingContext.workspaceId = workspaceId;
  return context;
}

/**
 * Route handlers must use this scope.  Setting AsyncLocalStorage after an
 * awaited authentication call does not retroactively bind the caller's
 * continuation, so the callback is the security boundary for all DB work.
 */
export async function withAuthenticatedRequest<T>(
  request: Request,
  handler: (context: AuthContext, workspaceId: string) => Promise<T>,
): Promise<T | Response> {
  try {
    const context = await authenticateRequest(request);
    if (!context) throw new ApiError('UNAUTHENTICATED', 401);
    const requestedWorkspace = request.headers.get('x-workspace-id')?.trim() || null;
    const workspaceId = workspaceIdOf(context, requestedWorkspace);
    selectedWorkspaceByContext.set(context, workspaceId);
    return await runWithRequestDbContext(
      { userId: context.userId, workspaceId },
      () => handler(context, workspaceId),
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export function workspaceIdOf(context: AuthContext, requestedWorkspace?: string | null): string {
  const selected = selectedWorkspaceByContext.get(context);
  if (selected && !requestedWorkspace) return selected;
  const memberships = context.memberships.filter((membership) => !requestedWorkspace || membership.workspaceId === requestedWorkspace);
  if (requestedWorkspace && memberships.length !== 1) throw new ApiError('WORKSPACE_MEMBERSHIP_REQUIRED', 403);
  if (!requestedWorkspace && memberships.length !== 1) throw new ApiError('WORKSPACE_SELECTION_REQUIRED', 400);
  const workspaceId = memberships[0]?.workspaceId;
  if (!workspaceId) throw new ApiError('WORKSPACE_MEMBERSHIP_REQUIRED', 403);
  return workspaceId;
}

export function requireRole(context: AuthContext, workspaceId: string, roles: WorkspaceRole[]): void {
  if (!hasRole(context, workspaceId, roles)) throw new ApiError('INSUFFICIENT_ROLE', 403);
}

export async function requirePermission(
  context: AuthContext,
  workspaceId: string,
  permission: SafeWorkspacePermission,
): Promise<void> {
  if (!await hasWorkspacePermission(context, workspaceId, permission)) {
    throw new ApiError('INSUFFICIENT_PERMISSION', 403);
  }
}

export function correlationId(request: Request): string {
  return request.headers.get('x-request-id') || randomUUID();
}

export class ApiError extends Error {
  constructor(public readonly code: string, public readonly status: number = 400, public readonly details?: unknown) {
    super(code);
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) return Response.json({ error: error.code, details: error.details }, { status: error.status });
  if (error instanceof Error) {
    const code = error.message;
    const postgresCode = (error as Error & { code?: unknown }).code;
    // A deploy can reach the route before the separately approved production
    // migration has been applied. Never leak SQL text, but make that release
    // ordering failure actionable instead of presenting a generic 500.
    if (postgresCode === '42703' || postgresCode === '42P01' || postgresCode === '42704') {
      console.error(error);
      return Response.json({ error: 'DATABASE_MIGRATION_REQUIRED' }, { status: 503 });
    }
    // Satır güvenliği ya da yetki reddi bir sunucu arızası değildir.
    if (postgresCode === '42501') {
      console.error(error);
      return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
    }
    if (code.startsWith('DB_')) {
      console.error(error);
      return Response.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
    }
    if (code === 'EMAIL_PROVIDER_NOT_CONFIGURED' || code === 'INVITATION_EMAIL_SEND_FAILED') {
      console.error(error);
      return Response.json({ error: code }, { status: 503 });
    }
    const status = code === 'UNAUTHENTICATED' ? 401
      : code.includes('OWNER_REQUIRED') || code.includes('INSUFFICIENT') || code.includes('NOT_ALLOWED') ? 403
      : code.includes('NOT_FOUND') ? 404
      : code.includes('CONFLICT') ? 409
      : code.includes('INVALID') || code.includes('REQUIRED') || code.includes('ALREADY_EXISTS') ? 400
      : 500;
    if (status !== 500) return Response.json({ error: code }, { status });
  }
  console.error(error);
  return Response.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
}

export function parseJson(request: Request): Promise<Record<string, unknown>> {
  return request.json() as Promise<Record<string, unknown>>;
}

