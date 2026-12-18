import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { GET, POST } from '../dist/app/api/admin/catalog/route.js';
import { PATCH } from '../dist/app/api/admin/catalog/[catalogId]/route.js';
import { GET as GET_PUBLIC } from '../dist/app/api/works/catalog/route.js';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl ? {} : requireDatabase ? {} : { skip: 'EDITORBAKIS_DATABASE_URL yok; gerçek katalog yönetimi kanıtı üretilemedi' };

function tokenHash(token) { return createHash('sha256').update(token).digest('hex'); }
function request(path, token, init = {}) {
  return new Request(`http://local${path}`, { ...init, headers: { ...sameOriginHeaders(), cookie: `eb_session=${token}`, ...(init.body ? { 'content-type': 'application/json' } : {}), ...(init.headers ?? {}) } });
}

test('katalog yönetimi: editör salt-okur, yönetici sürüm kontrollü olarak ekler ve arşivler', integrationOptions, async () => {
  assert.ok(databaseUrl);
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  const workspaceId = randomUUID();
  const adminId = randomUUID();
  const editorId = randomUUID();
  const adminToken = `catalog-admin-${randomUUID()}`;
  const editorToken = `catalog-editor-${randomUUID()}`;
  const code = `editorial.test_catalog_${randomUUID().replaceAll('-', '')}`;
  let catalogId = null;
  try {
    await client.query('begin');
    await client.query('insert into workspace (id, name) values ($1::uuid, $2)', [workspaceId, `catalog-test-${workspaceId}`]);
    await client.query(`insert into app_user (id, external_subject, display_name, email, status) values ($1::uuid, $2, 'Katalog CEO', $3, 'active'), ($4::uuid, $5, 'Katalog Editör', $6, 'active')`, [adminId, `catalog:${adminId}`, `${adminId}@example.test`, editorId, `catalog:${editorId}`, `${editorId}@example.test`]);
    await client.query(`insert into workspace_membership (workspace_id, user_id, role) values ($1::uuid, $2::uuid, 'admin'), ($1::uuid, $3::uuid, 'editor')`, [workspaceId, adminId, editorId]);
    await client.query(`insert into auth_session (user_id, token_hash, expires_at) values ($1::uuid, $2, now() + interval '1 hour'), ($3::uuid, $4, now() + interval '1 hour')`, [adminId, tokenHash(adminToken), editorId, tokenHash(editorToken)]);
    await client.query('commit');

    const editorMutation = await POST(request('/api/admin/catalog', editorToken, { method: 'POST', body: JSON.stringify({ code, name: 'Reddedilecek kalem', domain: 'editorial', kind: 'client_service', dataClass: 'manuscript', publiclySelectable: true, sortOrder: 90, workflowTemplateVersion: 1 }) }));
    assert.equal(editorMutation.status, 403);
    const editorAdminRead = await GET(request('/api/admin/catalog', editorToken));
    assert.equal(editorAdminRead.status, 403, 'editör yönetim projeksiyonunu okuyamamalı');

    const createdResponse = await POST(request('/api/admin/catalog', adminToken, { method: 'POST', body: JSON.stringify({ code, name: 'Deneme hizmeti', domain: 'editorial', kind: 'client_service', dataClass: 'manuscript', publiclySelectable: true, sortOrder: 90, workflowTemplateVersion: 1, description: 'Katalog yönetimi entegrasyon kalemi' }) }));
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();
    catalogId = created.item.id;
    assert.equal(created.item.version, 1);
    assert.equal(created.item.status, 'active');

    const editorPatch = await PATCH(request(`/api/admin/catalog/${catalogId}`, editorToken, { method: 'PATCH', body: JSON.stringify({ version: 1, name: 'Reddedilecek düzenleme' }) }), { params: Promise.resolve({ catalogId }) });
    assert.equal(editorPatch.status, 403, 'editör katalog kaydını düzenleyememeli');

    const editorRead = await GET_PUBLIC(request('/api/works/catalog', editorToken));
    assert.equal(editorRead.status, 200);
    assert.ok((await editorRead.json()).services.some((item) => item.code === code));

    const conflict = await PATCH(request(`/api/admin/catalog/${catalogId}`, adminToken, { method: 'PATCH', body: JSON.stringify({ version: 99, name: 'Çakışma', description: null }) }), { params: Promise.resolve({ catalogId }) });
    assert.equal(conflict.status, 409);

    const updated = await PATCH(request(`/api/admin/catalog/${catalogId}`, adminToken, { method: 'PATCH', body: JSON.stringify({ version: 1, name: 'Güncellenmiş hizmet', description: 'Yeni açıklama', sortOrder: 91 }) }), { params: Promise.resolve({ catalogId }) });
    assert.equal(updated.status, 200);
    const updatedBody = await updated.json();
    assert.equal(updatedBody.item.version, 2);
    assert.equal(updatedBody.item.name, 'Güncellenmiş hizmet');

    const archived = await PATCH(request(`/api/admin/catalog/${catalogId}`, adminToken, { method: 'PATCH', body: JSON.stringify({ version: 2, status: 'archived' }) }), { params: Promise.resolve({ catalogId }) });
    assert.equal(archived.status, 200);
    assert.equal((await archived.json()).item.status, 'archived');

    const publicAfterArchive = await GET_PUBLIC(request('/api/works/catalog', editorToken));
    assert.equal(publicAfterArchive.status, 200);
    assert.equal((await publicAfterArchive.json()).services.some((item) => item.code === code), false);
  } finally {
    await client.query('begin');
    await client.query('set local session_replication_role = replica');
    if (catalogId) await client.query('delete from service_catalog_item where id = $1::uuid', [catalogId]);
    await client.query('delete from audit_event where workspace_id = $1::uuid', [workspaceId]);
    await client.query('delete from auth_session where user_id = any($1::uuid[])', [[adminId, editorId]]);
    await client.query('delete from workspace_membership where workspace_id = $1::uuid', [workspaceId]);
    await client.query('delete from app_user where id = any($1::uuid[])', [[adminId, editorId]]);
    await client.query('delete from workspace where id = $1::uuid', [workspaceId]);
    await client.query('commit');
    client.release();
    await pool.end();
  }
});
