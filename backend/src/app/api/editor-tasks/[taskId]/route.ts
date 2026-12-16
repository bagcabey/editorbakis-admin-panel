import { Pool } from 'pg';
import { handleGetEditorTask, handlePatchEditorTask, handleTransitionEditorTask } from '../../../../http.js';
import { OidcSessionAuthenticator } from '../../../../oidc-session.js';
import { PostgresEditorTaskRepository } from '../../../../postgres-repository.js';

type RouteContext = { params: Promise<{ taskId: string }> };
type Runtime = ReturnType<typeof createRuntime>;

let runtime: Runtime | null = null;

function createRuntime() {
  const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
  const issuer = process.env.EDITORBAKIS_OIDC_ISSUER;
  const audience = process.env.EDITORBAKIS_OIDC_AUDIENCE;
  const jwksUrl = process.env.EDITORBAKIS_OIDC_JWKS_URL;
  if (!databaseUrl || !issuer || !audience || !jwksUrl) {
    throw new Error('BACKEND_RUNTIME_CONFIGURATION_REQUIRED');
  }

  const pool = new Pool({ connectionString: databaseUrl, max: 10 });
  const repository = new PostgresEditorTaskRepository(pool);
  const authenticator = new OidcSessionAuthenticator(pool, { issuer, audience, jwksUrl });
  return {
    repository,
    authenticate: (request: Request) => authenticator.authenticate(request),
  };
}

function getRuntime() {
  runtime ??= createRuntime();
  return runtime;
}

function configurationErrorResponse(request: Request) {
  const requestId = request.headers.get('x-request-id') || crypto.randomUUID();
  return new Response(JSON.stringify({ error: 'INTERNAL_ERROR', requestId }), {
    status: 500,
    headers: { 'content-type': 'application/json; charset=utf-8', 'x-request-id': requestId },
  });
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { taskId } = await context.params;
    return handleGetEditorTask(request, taskId, getRuntime());
  } catch {
    return configurationErrorResponse(request);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { taskId } = await context.params;
    return handlePatchEditorTask(request, taskId, getRuntime());
  } catch {
    return configurationErrorResponse(request);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { taskId } = await context.params;
    return handleTransitionEditorTask(request, taskId, getRuntime());
  } catch {
    return configurationErrorResponse(request);
  }
}
