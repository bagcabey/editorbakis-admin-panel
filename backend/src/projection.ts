import type { EditorTaskRecord } from './types.js';

export function safeTaskProjection(task: EditorTaskRecord, visibleFields: string[]) {
  const source: Record<string, unknown> = { ...task };
  const projection: Record<string, unknown> = {};
  for (const field of visibleFields) {
    if (Object.prototype.hasOwnProperty.call(source, field)) projection[field] = source[field];
  }
  return projection;
}
