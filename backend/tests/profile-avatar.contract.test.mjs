import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { avatarPayload } from '../dist/app/api/profile/route.js';

function pngHeader(width, height) {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0x00, 0x00, 0x00, 0x0d], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

test('avatar doğrulaması yalnızca doğrulanmış raster türlerini kabul eder', () => {
  const payload = avatarPayload('image/png', pngHeader(256, 256));
  assert.equal(payload.contentType, 'image/png');
  assert.equal(payload.dimensions.width, 256);
  assert.equal(payload.dimensions.height, 256);
  assert.match(payload.sha256, /^[0-9a-f]{64}$/);

  assert.throws(() => avatarPayload('image/svg+xml', new TextEncoder().encode('<svg onload="alert(1)"/>')), /AVATAR_CONTENT_TYPE_INVALID/);
  assert.throws(() => avatarPayload('image/jpeg', pngHeader(256, 256)), /AVATAR_CONTENT_INVALID/);
  assert.throws(() => avatarPayload('image/png', pngHeader(16, 16)), /AVATAR_CONTENT_INVALID/);
  assert.throws(() => avatarPayload('image/png', new Uint8Array(2 * 1024 * 1024 + 1)), /AVATAR_TOO_LARGE/);
});

test('avatar route ham data URL, kullanıcı dosya adı veya SVG çalıştırma yüzeyi taşımaz', () => {
  const route = readFileSync(new URL('../src/app/api/profile/route.ts', import.meta.url), 'utf8');
  const migration = readFileSync(new URL('../008_profile_avatar.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(route, /data:image|innerHTML|dangerouslySetInnerHTML/i);
  assert.match(route, /user_id = \$2::uuid/);
  assert.match(route, /version !== version|row\.version !== version/);
  assert.match(route, /profile\.avatar\.updated/);
  assert.match(route, /profile\.avatar\.deleted/);
  assert.match(route, /searchParams\.get\('asset'\) === 'avatar'/);
  assert.match(route, /Cache-Control.*private, no-store/s);
  assert.match(route, /X-Content-Type-Options.*nosniff/s);
  assert.match(migration, /image\/jpeg.*image\/png.*image\/webp/s);
  assert.doesNotMatch(migration, /image\/svg\+xml/);
  assert.match(migration, /octet_length\(avatar_data\) = avatar_bytes/);
});
