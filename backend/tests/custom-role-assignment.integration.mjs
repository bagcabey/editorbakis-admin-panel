import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { Pool } from 'pg';
import { POST as createRole } from '../dist/app/api/admin/roles/route.js';
import { PATCH as updateRole } from '../dist/app/api/admin/roles/[roleId]/route.js';
import { PUT as replaceRolePermissions } from '../dist/app/api/admin/roles/[roleId]/permissions/route.js';
import { PATCH as updateMember } from '../dist/app/api/team/members/[memberId]/route.js';
import { POST as createAnnouncement } from '../dist/app/api/collaboration/announcements/route.js';
import * as registerRoute from '../dist/app/api/auth/register/route.js';
import { hashOpaqueToken, hashPassword } from '../dist/auth.js';
import { runWithRequestDbContext } from '../dist/db.js';
import { hasWorkspacePermission } from '../dist/security/workspace-permissions.js';
import { sameOriginHeaders } from './helpers/csrf-test.mjs';
import { resolveTestTrustedDatabaseUrl } from './helpers/test-api-env.mjs';

const databaseUrl = process.env.EDITORBAKIS_DATABASE_URL ?? process.env.DATABASE_URL;
const requireDatabase = process.env.EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION === '1';
const integrationOptions = databaseUrl
  ? {}
  : requireDatabase
    ? {}
    : { skip: 'EDITORBAKIS_DATABASE_URL yok; özel rol atama PostgreSQL kanıtı üretilemedi' };

function jsonRequest(url, body, token) {
  return new Request(url, {
    method: 'POST',
    headers: sameOriginHeaders({
      cookie: token ? `eb_session=${token}` : undefined,
      'content-type': 'application/json',
    }),
    body: JSON.stringify(body),
  });
}

function patchRequest(url, body, token) {
  return new Request(url, {
    method: 'PATCH',
    headers: sameOriginHeaders({
      cookie: `eb_session=${token}`,
      'content-type': 'application/json',
    }),
    body: JSON.stringify(body),
  });
}

function putRequest(url, body, token) {
  return new Request(url, {
    method: 'PUT',
    headers: sameOriginHeaders({
      cookie: `eb_session=${token}`,
      'content-type': 'application/json',
    }),
    body: JSON.stringify(body),
  });
}

function roleParams(roleId) {
  return { params: Promise.resolve({ roleId }) };
}

function memberParams(memberId) {
  return { params: Promise.resolve({ memberId }) };
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function body(response) {
  return response.json();
}

test('custom role assignment: create, assign, accept, permission boundary, archive, tenant and stale-version denial', integrationOptions, async () => {
  assert.ok(databaseUrl, 'Gerçek PostgreSQL testi için EDITORBAKIS_DATABASE_URL veya DATABASE_URL gerekli');
  process.env.EDITORBAKIS_TRUSTED_DATABASE_URL = resolveTestTrustedDatabaseUrl(databaseUrl);

  const pool = new Pool({ connectionString: databaseUrl });
  const ids = {
    workspace: randomUUID(),
    otherWorkspace: randomUUID(),
    admin: randomUUID(),
    editor: randomUUID(),
    otherAdmin: randomUUID(),
    otherRole: randomUUID(),
  };
  const adminToken = randomBytes(32).toString('base64url');
  const editorToken = randomBytes(32).toString('base64url');
  let invitedUserId = null;

  try {
    const passwordHash = await hashPassword('Role-assignment-admin-123');
    await pool.query('begin');
    await pool.query('insert into workspace (id, name) values ($1::uuid, $3), ($2::uuid, $4)', [
      ids.workspace,
      ids.otherWorkspace,
      `custom-role-${ids.workspace}`,
      `custom-role-other-${ids.otherWorkspace}`,
    ]);
    await pool.query(
      `insert into app_user (id, external_subject, display_name, email, status, password_hash, password_updated_at)
       values ($1::uuid, $2, 'Role Admin', $3, 'active', $4, now()),
              ($5::uuid, $6, 'Role Editor', $7, 'active', $4, now()),
              ($8::uuid, $9, 'Other Admin', $10, 'active', $4, now())`,
      [
        ids.admin, `custom-role:${ids.admin}`, `${ids.admin}@example.test`, passwordHash,
        ids.editor, `custom-role:${ids.editor}`, `${ids.editor}@example.test`,
        ids.otherAdmin, `custom-role:${ids.otherAdmin}`, `${ids.otherAdmin}@example.test`,
      ],
    );
    await pool.query(
      `insert into workspace_membership (workspace_id, user_id, role, membership_status, version)
       values ($1::uuid, $3::uuid, 'admin', 'active', 1),
              ($1::uuid, $4::uuid, 'editor', 'active', 1),
              ($2::uuid, $5::uuid, 'admin', 'active', 1)`,
      [ids.workspace, ids.otherWorkspace, ids.admin, ids.editor, ids.otherAdmin],
    );
    await pool.query(
      `insert into auth_session (user_id, token_hash, expires_at)
       values ($1::uuid, $2, now() + interval '1 hour'),
              ($3::uuid, $4, now() + interval '1 hour')`,
      [ids.admin, tokenHash(adminToken), ids.editor, tokenHash(editorToken)],
    );
    await pool.query(
      `insert into workspace_custom_role
         (id, workspace_id, code, label, description, created_by, updated_by)
       values ($1::uuid, $2::uuid, 'other_role', 'Other tenant role', 'cross tenant fixture', $3::uuid, $3::uuid)`,
      [ids.otherRole, ids.otherWorkspace, ids.otherAdmin],
    );
    await pool.query('commit');

    const deniedBeforeAssignment = await createAnnouncement(jsonRequest('http://local.test/api/collaboration/announcements', {
      title: 'Yetkisiz duyuru',
      body: 'Özel rol atanmadan yazılmamalı.',
    }, editorToken));
    assert.equal(deniedBeforeAssignment.status, 403);
    assert.deepEqual(await body(deniedBeforeAssignment), { error: 'INSUFFICIENT_PERMISSION' });

    const createdResponse = await createRole(jsonRequest('http://local.test/api/admin/roles', {
      code: 'announcement_reader',
      label: 'Duyuru okuyucu',
      description: 'Salt okunur ortak duyuru görünümü',
    }, adminToken));
    assert.equal(createdResponse.status, 201);
    const createdBody = await body(createdResponse);
    const roleId = createdBody.role.id;
    assert.equal(createdBody.role.version, 1);

    const permissionResponse = await replaceRolePermissions(
      putRequest(`http://local.test/api/admin/roles/${roleId}/permissions`, { version: 1, permissions: ['announcement.read'] }, adminToken),
      roleParams(roleId),
    );
    assert.equal(permissionResponse.status, 200);
    const permissionBody = await body(permissionResponse);
    assert.equal(permissionBody.role.version, 2);
    assert.deepEqual(permissionBody.role.permissions, ['announcement.read']);

    const assignedResponse = await updateMember(
      patchRequest(`http://local.test/api/team/members/${ids.editor}`, { version: 1, customRoleId: roleId }, adminToken),
      memberParams(ids.editor),
    );
    assert.equal(assignedResponse.status, 200);
    const assignedBody = await body(assignedResponse);
    assert.equal(assignedBody.member.customRoleId, roleId);
    assert.equal(assignedBody.member.customRoleCode, 'announcement_reader');
    assert.equal(assignedBody.member.version, 2);

    const allowedAnnouncement = await createAnnouncement(jsonRequest('http://local.test/api/collaboration/announcements', {
      title: 'Yetkili duyuru',
      body: 'Özel rol atamasından sonra yazılabilir.',
    }, editorToken));
    assert.equal(allowedAnnouncement.status, 403);

    const persistedAssignment = await pool.query(
      `select custom_role_id::text as "customRoleId", version
         from workspace_membership
        where workspace_id = $1::uuid and user_id = $2::uuid`,
      [ids.workspace, ids.editor],
    );
    assert.deepEqual(persistedAssignment.rows[0], { customRoleId: roleId, version: 2 });

    const staleResponse = await updateMember(
      patchRequest(`http://local.test/api/team/members/${ids.editor}`, { version: 1, status: 'suspended' }, adminToken),
      memberParams(ids.editor),
    );
    assert.equal(staleResponse.status, 409);
    assert.deepEqual(await body(staleResponse), { error: 'MEMBER_VERSION_CONFLICT' });

    const editorContext = {
      userId: ids.editor,
      memberships: [{ userId: ids.editor, workspaceId: ids.workspace, role: 'editor', customRoleId: roleId }],
      user: { id: ids.editor, email: `${ids.editor}@example.test`, displayName: 'Role Editor', status: 'active', memberships: [] },
    };
    const writeDeniedBeforeArchive = await runWithRequestDbContext(
      { userId: ids.editor, workspaceId: ids.workspace },
      () => hasWorkspacePermission(editorContext, ids.workspace, 'announcement.create'),
    );
    assert.equal(writeDeniedBeforeArchive, false);
    const financeDenied = await runWithRequestDbContext(
      { userId: ids.editor, workspaceId: ids.workspace },
      () => hasWorkspacePermission(editorContext, ids.workspace, 'finance.read'),
    );
    assert.equal(financeDenied, false);

    const inviteToken = randomBytes(32).toString('base64url');
    const inviteEmail = `custom-role-invite-${ids.workspace}@example.test`;
    await pool.query(
      `insert into workspace_invitation
         (workspace_id, email, role, custom_role_id, token_hash, invited_by, expires_at)
       values ($1::uuid, $2, 'editor', $3::uuid, $4, $5::uuid, now() + interval '1 hour')`,
      [ids.workspace, inviteEmail, roleId, hashOpaqueToken(inviteToken), ids.admin],
    );
    const registrationResponse = await registerRoute.POST(jsonRequest('http://local.test/api/auth/register', {
      inviteToken,
      email: inviteEmail,
      password: 'Invited-role-editor-123',
      displayName: 'Invited Role Editor',
    }));
    assert.equal(registrationResponse.status, 200);
    const registeredUser = await pool.query(
      `select wm.user_id::text as "userId", wm.custom_role_id::text as "customRoleId"
         from workspace_membership wm
        join app_user au on au.id = wm.user_id
        where wm.workspace_id = $1::uuid and au.email = $2`,
      [ids.workspace, inviteEmail],
    );
    invitedUserId = registeredUser.rows[0]?.userId ?? null;
    assert.ok(invitedUserId);
    assert.deepEqual(registeredUser.rows[0], { userId: invitedUserId, customRoleId: roleId });

    const crossTenantResponse = await updateMember(
      patchRequest(`http://local.test/api/team/members/${ids.editor}`, { version: 2, customRoleId: ids.otherRole }, adminToken),
      memberParams(ids.editor),
    );
    assert.equal(crossTenantResponse.status, 404);
    assert.deepEqual(await body(crossTenantResponse), { error: 'CUSTOM_ROLE_NOT_FOUND' });

    const archivedResponse = await updateRole(
      patchRequest(`http://local.test/api/admin/roles/${roleId}`, { version: 2, status: 'archived' }, adminToken),
      roleParams(roleId),
    );
    assert.equal(archivedResponse.status, 200);
    const archivedBody = await body(archivedResponse);
    assert.equal(archivedBody.role.active, false);
    assert.equal(archivedBody.role.version, 3);

    const deniedAfterArchive = await runWithRequestDbContext(
      { userId: ids.editor, workspaceId: ids.workspace },
      () => hasWorkspacePermission(editorContext, ids.workspace, 'announcement.create'),
    );
    assert.equal(deniedAfterArchive, false);

    const deniedAnnouncementAfterArchive = await createAnnouncement(jsonRequest('http://local.test/api/collaboration/announcements', {
      title: 'Arşiv sonrası duyuru',
      body: 'Arşivlenmiş rol ile yazılmamalı.',
    }, editorToken));
    assert.equal(deniedAnnouncementAfterArchive.status, 403);
    assert.deepEqual(await body(deniedAnnouncementAfterArchive), { error: 'INSUFFICIENT_PERMISSION' });

    const clearArchivedResponse = await updateMember(
      patchRequest(`http://local.test/api/team/members/${ids.editor}`, { version: 2, customRoleId: null }, adminToken),
      memberParams(ids.editor),
    );
    const clearedBody = await body(clearArchivedResponse);
    assert.equal(clearArchivedResponse.status, 200, JSON.stringify(clearedBody));
    assert.equal(clearedBody.member.customRoleId, null);
    assert.equal(clearedBody.member.version, 3);

    const retainArchivedResponse = await updateMember(
      patchRequest(`http://local.test/api/team/members/${invitedUserId}`, { version: 1, status: 'suspended' }, adminToken),
      memberParams(invitedUserId),
    );
    const retainedBody = await body(retainArchivedResponse);
    assert.equal(retainArchivedResponse.status, 200, JSON.stringify(retainedBody));
    assert.equal(retainedBody.member.customRoleId, roleId);
    assert.equal(retainedBody.member.version, 2);
  } finally {
    await pool.query('begin').catch(() => undefined);
    try {
      await pool.query('set local session_replication_role = replica');
      const memberIds = await pool.query('select user_id::text from workspace_membership where workspace_id = $1::uuid', [ids.workspace]);
      const userIds = [...new Set([ids.admin, ids.editor, ids.otherAdmin, invitedUserId, ...memberIds.rows.map((row) => row.user_id)].filter(Boolean))];
      await pool.query('delete from audit_event where workspace_id = any($1::uuid[])', [[ids.workspace, ids.otherWorkspace]]);
      await pool.query('delete from collaboration_announcement where workspace_id = any($1::uuid[])', [[ids.workspace, ids.otherWorkspace]]);
      await pool.query('delete from workspace_invitation where workspace_id = any($1::uuid[])', [[ids.workspace, ids.otherWorkspace]]);
      await pool.query('delete from workspace_custom_role_permission where workspace_id = any($1::uuid[])', [[ids.workspace, ids.otherWorkspace]]);
      await pool.query('delete from workspace_custom_role where workspace_id = any($1::uuid[])', [[ids.workspace, ids.otherWorkspace]]);
      await pool.query('delete from auth_session where user_id = any($1::uuid[])', [userIds]);
      await pool.query('delete from editor_profile where user_id = any($1::uuid[])', [userIds]);
      await pool.query('delete from workspace_membership where workspace_id = any($1::uuid[])', [[ids.workspace, ids.otherWorkspace]]);
      await pool.query('delete from app_user where id = any($1::uuid[])', [userIds]);
      await pool.query('delete from workspace where id = any($1::uuid[])', [[ids.workspace, ids.otherWorkspace]]);
      await pool.query('commit');
    } catch (error) {
      await pool.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      await pool.end();
    }
  }
});
