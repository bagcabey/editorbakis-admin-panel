import { AsyncLocalStorage } from 'node:async_hooks';
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

let pool: Pool | null = null;
let trustedPool: Pool | null = null;

export type RequestDbContext = {
  userId: string;
  workspaceId: string;
};

type TransactionState = {
  client: PoolClient;
  trusted: boolean;
};

const requestContext = new AsyncLocalStorage<RequestDbContext>();
const transactionState = new AsyncLocalStorage<TransactionState>();

export function getPool(): Pool {
  if (pool) return pool;
  const connectionString = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error('EDITORBAKIS_DATABASE_URL_REQUIRED');
  pool = new Pool({ connectionString, max: 10, idleTimeoutMillis: 10_000 });
  return pool;
}

function getTrustedPool(): Pool {
  if (trustedPool) return trustedPool;
  const applicationUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
  // Neon/Vercel exposes the non-pooled owner connection as DATABASE_URL_UNPOOLED.
  // An explicit trusted URL still wins; the fallback keeps the deployed app
  // usable without copying a database secret into a second Vercel variable.
  const trustedUrl = (
    process.env.EDITORBAKIS_TRUSTED_DATABASE_URL
    ?? process.env.DATABASE_URL_UNPOOLED
    ?? process.env.POSTGRES_URL_NON_POOLING
    ?? process.env.POSTGRES_URL_UNPOOLED
  )?.trim();
  if (!trustedUrl) throw new Error('EDITORBAKIS_TRUSTED_DATABASE_URL_REQUIRED');
  if (applicationUrl && trustedUrl === applicationUrl.trim()) {
    throw new Error('TRUSTED_DATABASE_URL_MUST_DIFFER');
  }
  trustedPool = new Pool({ connectionString: trustedUrl, max: 4, idleTimeoutMillis: 10_000 });
  return trustedPool;
}

export function getRequestDbContext(): RequestDbContext | null {
  return requestContext.getStore() ?? null;
}

/** Auth middleware calls this once after validating the session. */
export function enterRequestDbContext(context: RequestDbContext): void {
  requestContext.enterWith(context);
}

export function runWithRequestDbContext<T>(context: RequestDbContext, callback: () => Promise<T>): Promise<T> {
  return requestContext.run(context, callback);
}

async function configureApplicationTransaction(client: PoolClient, context: RequestDbContext): Promise<void> {
  await client.query('set local role eb_app');
  await client.query(
    'select eb_security.set_request_context($1::uuid, $2::uuid)',
    [context.userId, context.workspaceId],
  );
}

async function configureTrustedTransaction(client: PoolClient): Promise<void> {
  const role = process.env.EDITORBAKIS_TRUSTED_DB_ROLE?.trim() || 'eb_owner';
  if (role !== 'eb_owner') throw new Error('TRUSTED_DB_ROLE_NOT_ALLOWED');
  await client.query(`set local role "${role}"`);
}

async function runTransaction<T>(trusted: boolean, callback: (client: PoolClient) => Promise<T>): Promise<T> {
  const existing = transactionState.getStore();
  if (existing) {
    if (trusted !== existing.trusted) throw new Error('DB_TRANSACTION_ROLE_CROSSING');
    return callback(existing.client);
  }

  if (!trusted && !getRequestDbContext()) throw new Error('DB_REQUEST_CONTEXT_REQUIRED');

  const client = await (trusted ? getTrustedPool() : getPool()).connect();
  try {
    await client.query('begin');
    if (trusted) await configureTrustedTransaction(client);
    else await configureApplicationTransaction(client, getRequestDbContext()!);
    const result = await transactionState.run({ client, trusted }, () => callback(client));
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function withTransaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
  return runTransaction(false, callback);
}

/** Authentication/bootstrap work is explicit and cannot inherit app context. */
export async function withTrustedTransaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
  return runTransaction(true, callback);
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<QueryResult<T>> {
  const existing = transactionState.getStore();
  if (existing) return existing.client.query<T>(text, values);
  return withTransaction((client) => client.query<T>(text, values));
}

export async function trustedQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<QueryResult<T>> {
  const existing = transactionState.getStore();
  if (existing) {
    if (!existing.trusted) throw new Error('DB_TRANSACTION_ROLE_CROSSING');
    return existing.client.query<T>(text, values);
  }
  return withTrustedTransaction((client) => client.query<T>(text, values));
}

