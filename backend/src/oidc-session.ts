import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Pool } from 'pg';
import type { Session, WorkspaceRole } from './types.js';

export type OidcSessionConfig = {
  issuer: string;
  audience: string;
  jwksUrl: string;
  algorithms?: string[];
};

type MembershipRow = {
  user_id: string;
  workspace_id: string;
  role: WorkspaceRole;
  custom_role_id: string | null;
};

export function parseBearerToken(request: Request): string | null {
  const value = request.headers.get('authorization');
  if (!value || !value.startsWith('Bearer ')) return null;
  const token = value.slice('Bearer '.length).trim();
  if (!token || /\s/.test(token)) return null;
  return token;
}

/**
 * Provider bağımsız OIDC adapter’ı. JWT imzası ve claim’leri doğrulandıktan sonra
 * subject DB’den tekrar okunur; rol/workspace bilgisi token içinden alınmaz.
 */
export class OidcSessionAuthenticator {
  private readonly jwks;
  private readonly algorithms: string[];

  constructor(
    private readonly pool: Pool,
    private readonly config: OidcSessionConfig,
  ) {
    this.jwks = createRemoteJWKSet(new URL(config.jwksUrl));
    this.algorithms = config.algorithms?.length ? config.algorithms : ['RS256', 'ES256'];
  }

  async authenticate(request: Request): Promise<Session | null> {
    const token = parseBearerToken(request);
    if (!token) return null;

    let subject: string;
    try {
      const verified = await jwtVerify(token, this.jwks, {
        issuer: this.config.issuer,
        audience: this.config.audience,
        algorithms: this.algorithms,
        requiredClaims: ['sub', 'exp'],
        clockTolerance: 5,
      });
      if (typeof verified.payload.sub !== 'string' || verified.payload.sub.length === 0) return null;
      subject = verified.payload.sub;
    } catch {
      return null;
    }

    const result = await this.pool.query<MembershipRow>(
      `
        select
          au.id::text as user_id,
          wm.workspace_id::text as workspace_id,
          wm.role::text as role,
          wm.custom_role_id::text as custom_role_id
        from app_user au
        join workspace_membership wm on wm.user_id = au.id
        where au.external_subject = $1
          and au.status = 'active'
      `,
      [subject],
    );
    if (result.rows.length === 0) return null;

    const firstRow = result.rows[0];
    if (!firstRow) return null;
    const memberships = result.rows.map((row) => ({
      userId: row.user_id,
      workspaceId: row.workspace_id,
      role: row.role,
      customRoleId: row.custom_role_id,
    }));
    return { userId: firstRow.user_id, memberships };
  }
}
