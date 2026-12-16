import { createHash } from 'node:crypto';
import { login, hashPassword, setSessionCookie } from '../../../../auth.js';
import { errorResponse, parseJson } from '../../../../api-utils.js';
import { withTransaction } from '../../../../db.js';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await parseJson(request);
    const inviteToken = typeof body.inviteToken === 'string' ? body.inviteToken : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!inviteToken || !email || !email.includes('@') || displayName.length < 2 || password.length < 10) return Response.json({ error: 'REGISTRATION_INPUT_INVALID' }, { status: 400 });
    const tokenHash = createHash('sha256').update(inviteToken).digest('hex');
    const passwordHash = await hashPassword(password);
    await withTransaction(async (client) => {
      const invitation = await client.query<{ id: string; workspace_id: string; role: string }>('select id::text, workspace_id::text, role::text from workspace_invitation where token_hash = $1 and lower(email) = $2 and accepted_at is null and expires_at > now() for update', [tokenHash, email]);
      if (!invitation.rows[0]) throw new Error('INVITATION_INVALID_OR_EXPIRED');
      const existing = await client.query('select id from app_user where lower(email) = $1', [email]);
      if (existing.rows[0]) throw new Error('EMAIL_ALREADY_EXISTS');
      const user = await client.query<{ id: string }>('insert into app_user (external_subject, display_name, email, status, password_hash, password_updated_at) values ($1, $2, $3, \'active\', $4, now()) returning id::text', [`password:${email}`, displayName, email, passwordHash]);
      const userId = user.rows[0]!.id;
      await client.query('insert into workspace_membership (workspace_id, user_id, role) values ($1::uuid, $2::uuid, $3::workspace_role)', [invitation.rows[0].workspace_id, userId, invitation.rows[0].role]);
      await client.query('insert into editor_profile (workspace_id, user_id, display_name, timezone) values ($1::uuid, $2::uuid, $3, \'Europe/Istanbul\')', [invitation.rows[0].workspace_id, userId, displayName]);
      await client.query('update workspace_invitation set accepted_at = now() where id = $1::uuid', [invitation.rows[0].id]);
    });
    const result = await login(email, password, request);
    return setSessionCookie(Response.json({ user: result.context.user }), result.token);
  } catch (error) { return errorResponse(error); }
}

