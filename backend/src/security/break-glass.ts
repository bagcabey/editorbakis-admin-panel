export type BreakGlassGrant = {
  purpose: string;
  dataClass: string;
  reason: string;
  grantedBy: string;
  mfaVerifiedAt: string | Date | null;
  secondApprovedBy: string | null;
  secondApprovedAt: string | Date | null;
  expiresAt: string | Date;
  revokedAt?: string | Date | null;
  now?: Date;
};

const MAX_DURATION_MS = 15 * 60 * 1000;
const MFA_MAX_AGE_MS = 10 * 60 * 1000;

function instant(value: string | Date | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const time = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

/** Throws unless a student-sensitive break-glass grant has every control. */
export function assertBreakGlassGrant(grant: BreakGlassGrant): void {
  const now = (grant.now ?? new Date()).getTime();
  const expiresAt = instant(grant.expiresAt);
  const mfaAt = instant(grant.mfaVerifiedAt);
  const approvedAt = instant(grant.secondApprovedAt);
  if (grant.purpose !== 'break_glass' || grant.dataClass !== 'student_sensitive') throw new Error('BREAK_GLASS_SCOPE_INVALID');
  if (typeof grant.reason !== 'string' || grant.reason.trim().length < 20) throw new Error('BREAK_GLASS_REASON_REQUIRED');
  if (!expiresAt || expiresAt <= now || expiresAt - now > MAX_DURATION_MS) throw new Error('BREAK_GLASS_DURATION_INVALID');
  if (!mfaAt || mfaAt > now || now - mfaAt > MFA_MAX_AGE_MS) throw new Error('BREAK_GLASS_MFA_REQUIRED');
  if (!grant.secondApprovedBy || grant.secondApprovedBy === grant.grantedBy || !approvedAt || approvedAt > now) {
    throw new Error('BREAK_GLASS_SECOND_APPROVAL_REQUIRED');
  }
  if (grant.revokedAt !== undefined && grant.revokedAt !== null) throw new Error('BREAK_GLASS_REVOKED');
}

export function isBreakGlassGrantValid(grant: BreakGlassGrant): boolean {
  try {
    assertBreakGlassGrant(grant);
    return true;
  } catch {
    return false;
  }
}
