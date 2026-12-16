import { randomUUID } from 'node:crypto';
import { authenticateRequest, hasRole, type AuthContext } from './auth.js';
import type { WorkspaceRole } from './types.js';

export async function requireAuth(request: Request): Promise<AuthContext> {
  const context = await authenticateRequest(request);
  if (!context) throw new ApiError('UNAUTHENTICATED', 401);
  return context;
}

export function workspaceIdOf(context: AuthContext): string {
  const workspaceId = context.memberships[0]?.workspaceId;
  if (!workspaceId) throw new ApiError('WORKSPACE_MEMBERSHIP_REQUIRED', 403);
  return workspaceId;
}

export function requireRole(context: AuthContext, workspaceId: string, roles: WorkspaceRole[]): void {
  if (!hasRole(context, workspaceId, roles)) throw new ApiError('INSUFFICIENT_ROLE', 403);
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

