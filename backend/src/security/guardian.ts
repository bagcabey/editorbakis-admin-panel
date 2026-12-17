export type GuardianAccess = 'none' | 'owner_purpose_bound' | 'break_glass';

export type StudentProjection = {
  id: string;
  opaqueRef: string;
  displayName: string;
  status: string;
  version?: string;
  guardianRef?: string | null;
};

/** Redacts the guardian reference unless the caller passed a purpose-bound path. */
export function redactStudentProjection(
  student: StudentProjection,
  access: GuardianAccess = 'none',
): StudentProjection {
  const safe: StudentProjection = {
    id: student.id,
    opaqueRef: student.opaqueRef,
    displayName: student.displayName,
    status: student.status,
    ...(student.version === undefined ? {} : { version: student.version }),
  };
  if (access !== 'none' && student.guardianRef !== undefined) safe.guardianRef = student.guardianRef;
  return safe;
}
