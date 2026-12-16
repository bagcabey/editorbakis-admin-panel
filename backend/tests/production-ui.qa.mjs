import test from 'node:test';
import assert from 'node:assert/strict';

const baseUrl = process.env.EDITORBAKIS_UI_QA_URL;
const options = baseUrl ? {} : { skip: 'EDITORBAKIS_UI_QA_URL verilmedi; production/UI QA bilinçli olarak atlandı' };

test('UI QA proves the SSR boundary and favicon response', options, async () => {
  const home = await fetch(`${baseUrl}/`);
  assert.equal(home.status, 200);
  const html = await home.text();

  // WorkspaceApp starts in a deterministic loading state. The authenticated
  // topbar is client-state-only, so it cannot be the initial SSR mismatch.
  assert.match(html, /class="loading-screen"/);
  assert.equal(html.includes('top-date'), false);
  assert.equal(html.includes('16 Aralık 2026'), false);

  const favicon = await fetch(`${baseUrl}/favicon.ico`);
  assert.equal(favicon.status, 200);
  assert.match(favicon.headers.get('content-type') ?? '', /image\/(x-icon|vnd\.microsoft\.icon|ico)/i);
});
