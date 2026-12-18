export const TEST_ORIGIN = 'http://local.test';

/**
 * Node's Request does not synthesize the Origin header the way a browser
 * does for cookie-backed mutations. Keep integration requests explicit and
 * make the application origin deterministic for the test worker.
 */
export function sameOriginHeaders(extra = {}) {
  process.env.EDITORBAKIS_APP_ORIGIN = TEST_ORIGIN;
  return { origin: TEST_ORIGIN, ...extra };
}
