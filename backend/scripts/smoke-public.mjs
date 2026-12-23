import { getSmokeUrl, protectedSmokeRoutes, requiredSecurityHeaders, responseContainsSensitiveKey, safeUnauthenticatedBody } from './smoke-common.mjs';

const checks = [];

function record(label, passed, detail = '') {
  checks.push({ label, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'} ${label}${passed || !detail ? '' : ` — ${detail}`}`);
}

async function readResponse(url, path) {
  try {
    const response = await fetch(new URL(path, url), {
      headers: {
        accept: 'application/json,text/html',
        'x-request-id': `public-smoke-${Date.now()}`,
      },
      signal: AbortSignal.timeout(15_000),
    });
    const text = await response.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      // The caller decides whether this response is expected to be JSON.
    }
    return { response, text, body };
  } catch {
    throw new Error('NETWORK_ERROR');
  }
}

function assertSecurityHeaders(response, path) {
  for (const name of requiredSecurityHeaders) {
    if (!response.headers.get(name)?.trim()) throw new Error(`HEADER_MISSING_${name.toUpperCase().replaceAll('-', '_')}`);
  }
  const csp = response.headers.get('content-security-policy') ?? '';
  if (!/frame-ancestors\s+/iu.test(csp)) throw new Error('HEADER_MISSING_FRAME_ANCESTORS');
  if (path.startsWith('/api/') && !/\bno-store\b/iu.test(response.headers.get('cache-control') ?? '')) {
    throw new Error('API_CACHE_CONTROL_MUST_BE_NO_STORE');
  }
}

function assertNoSensitiveKey(text) {
  const key = responseContainsSensitiveKey(text);
  if (key) throw new Error(`SENSITIVE_RESPONSE_KEY_${key}`);
}

async function check(label, callback) {
  try {
    await callback();
    record(label, true);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'CHECK_FAILED';
    record(label, false, message.replace(/[^A-Z0-9_:-]/giu, '_'));
  }
}

async function main() {
  let url;
  try {
    url = getSmokeUrl();
  } catch (error) {
    record('configuration: EDITORBAKIS_SMOKE_URL', false, error instanceof Error ? error.message : 'CONFIGURATION_INVALID');
    console.log(`SUMMARY PASS=0 FAIL=${checks.length}`);
    process.exitCode = 1;
    return;
  }

  const home = await readResponse(url, '/').catch(() => null);
  await check('GET / durum kodu 200', async () => {
    if (!home || home.response.status !== 200) throw new Error(`STATUS_${home?.response.status ?? 'NETWORK'}`);
  });
  await check('GET / title mevcut', async () => {
    if (!home || !/<title\b[^>]*>\s*[^<\s][^<]*<\/title>/iu.test(home.text)) throw new Error('TITLE_MISSING');
  });
  await check('GET / güvenlik başlıkları', async () => {
    if (!home) throw new Error('NETWORK_ERROR');
    assertSecurityHeaders(home.response, '/');
    assertNoSensitiveKey(home.text);
  });

  const protectedResponses = await Promise.all(protectedSmokeRoutes.map(async (path) => ({ path, result: await readResponse(url, path).catch(() => null) })));
  for (const { path, result } of protectedResponses) {
    await check(`${path} kimliksiz 401`, async () => {
      if (!result || result.response.status !== 401) throw new Error(`STATUS_${result?.response.status ?? 'NETWORK'}`);
      if (!safeUnauthenticatedBody(result.body)) throw new Error('UNSAFE_ERROR_BODY');
    });
    await check(`${path} güvenlik/cache başlıkları`, async () => {
      if (!result) throw new Error('NETWORK_ERROR');
      assertSecurityHeaders(result.response, path);
      assertNoSensitiveKey(result.text);
    });
  }

  const authMe = await readResponse(url, '/api/auth/me').catch(() => null);
  await check('/api/auth/me kimliksiz 401 + authenticated:false', async () => {
    if (!authMe || authMe.response.status !== 401 || authMe.body?.authenticated !== false) throw new Error('AUTH_ME_BOUNDARY_INVALID');
  });
  await check('/api/auth/me güvenlik/cache başlıkları', async () => {
    if (!authMe) throw new Error('NETWORK_ERROR');
    assertSecurityHeaders(authMe.response, '/api/auth/me');
    assertNoSensitiveKey(authMe.text);
  });

  const passed = checks.filter((checkResult) => checkResult.passed).length;
  const failed = checks.length - passed;
  console.log(`SUMMARY PASS=${passed} FAIL=${failed}`);
  if (failed > 0) process.exitCode = 1;
}

await main();
