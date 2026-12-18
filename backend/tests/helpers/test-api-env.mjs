const TRUSTED_DATABASE_ENV_KEYS = [
  'EDITORBAKIS_TRUSTED_DATABASE_URL',
  'DATABASE_URL_UNPOOLED',
  'POSTGRES_URL_NON_POOLING',
  'POSTGRES_URL_UNPOOLED',
];

function nonEmpty(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function deriveTrustedTestUrl(applicationUrl) {
  // The local integration fixture normally connects as a privileged test
  // login; the application transaction still switches to eb_app and the
  // trusted transaction to eb_owner.  A distinct application_name keeps the
  // two Pool URLs separate without weakening production's explicit trusted
  // URL requirement.
  try {
    const url = new URL(applicationUrl);
    url.searchParams.set('application_name', 'editorbakis-test-trusted');
    return url.toString();
  } catch {
    const separator = applicationUrl.includes('?') ? '&' : '?';
    return `${applicationUrl}${separator}application_name=editorbakis-test-trusted`;
  }
}

export function resolveTestApplicationDatabaseUrl(env = process.env) {
  return nonEmpty(env.EDITORBAKIS_DATABASE_URL) ?? nonEmpty(env.DATABASE_URL);
}

export function resolveTestTrustedDatabaseUrl(applicationUrl, env = process.env) {
  const normalizedApplicationUrl = nonEmpty(applicationUrl);
  if (!normalizedApplicationUrl) throw new Error('TEST_APPLICATION_DATABASE_URL_REQUIRED');

  const configured = TRUSTED_DATABASE_ENV_KEYS
    .map((key) => nonEmpty(env[key]))
    .find((candidate) => candidate && candidate !== normalizedApplicationUrl);

  return configured ?? deriveTrustedTestUrl(normalizedApplicationUrl);
}

export function buildTestApiEnvironment(applicationUrl, { env = process.env, dataEncryptionKey, appOrigin } = {}) {
  const normalizedApplicationUrl = nonEmpty(applicationUrl);
  if (!normalizedApplicationUrl) throw new Error('TEST_APPLICATION_DATABASE_URL_REQUIRED');

  const normalizedOrigin = nonEmpty(appOrigin)
    ?? nonEmpty(env.EDITORBAKIS_APP_ORIGIN)
    ?? nonEmpty(env.EDITORBAKIS_PUBLIC_URL);

  return {
    ...env,
    EDITORBAKIS_DATABASE_URL: normalizedApplicationUrl,
    DATABASE_URL: normalizedApplicationUrl,
    EDITORBAKIS_TRUSTED_DATABASE_URL: resolveTestTrustedDatabaseUrl(normalizedApplicationUrl, env),
    ...(dataEncryptionKey ? { EDITORBAKIS_DATA_ENCRYPTION_KEY: dataEncryptionKey } : {}),
    ...(normalizedOrigin
      ? { EDITORBAKIS_APP_ORIGIN: normalizedOrigin, EDITORBAKIS_PUBLIC_URL: normalizedOrigin }
      : {}),
  };
}
