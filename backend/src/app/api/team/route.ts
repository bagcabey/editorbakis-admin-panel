import { hashPassword } from '../../../auth.js';
import { errorResponse, parseJson, requireRole, withAuthenticatedRequest } from '../../../api-utils.js';
import { query, withTransaction } from '../../../db.js';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (_context, workspaceId) => {
    try {
    const result = await query(`
      select "editorId" as id, "displayName", role, status, "profileStatus", "workCount", "workshopCount"
      from eb_security.workspace_team_summary
      where workspace_id = $1::uuid
      order by "displayName"
    `, [workspaceId]);
    return Response.json({ members: result.rows });
    } catch (error) { return errorResponse(error); }
  });
}

export async function POST(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    try {
    requireRole(context, workspaceId, ['admin', 'coordinator']);
    const body = await parseJson(request);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role = body.role === 'lead_editor' || body.role === 'coordinator' || body.role === 'admin' ? body.role : 'editor';
    if (!email || !email.includes('@') || displayName.length < 2 || password.length < 10) return Response.json({ error: 'MEMBER_INPUT_INVALID' }, { status: 400 });
    const passwordHash = await hashPassword(password);
    const result = await withTransaction(async (client) => {
      const existing = await client.query('select id from app_user where lower(email) = $1', [email]);
      if (existing.rows[0]) throw new Error('EMAIL_ALREADY_EXISTS');
      const user = await client.query<{ id: string }>('insert into app_user (external_subject, display_name, email, status, password_hash, password_updated_at) values ($1, $2, $3, \'active\', $4, now()) returning id::text', [`password:${email}`, displayName, email, passwordHash]);
      const userId = user.rows[0]!.id;
      await client.query('insert into workspace_membership (workspace_id, user_id, role) values ($1::uuid, $2::uuid, $3::workspace_role)', [workspaceId, userId, role]);
      await client.query('insert into editor_profile (workspace_id, user_id, display_name, timezone) values ($1::uuid, $2::uuid, $3, \'Europe/Istanbul\')', [workspaceId, userId, displayName]);
      await client.query(`select eb_audit.append_event($1::uuid, $2::uuid, 'team.member.created', 'app_user', $3::uuid, true, 'TEAM_ADMIN', $4::text[], $5)`, [workspaceId, context.userId, userId, ['displayName', 'email', 'role'], request.headers.get('x-request-id') || crypto.randomUUID()]);
      return { id: userId, email, displayName, role };
    });
    return Response.json({ member: result }, { status: 201 });
    } catch (error) { return errorResponse(error); }
  });
}

