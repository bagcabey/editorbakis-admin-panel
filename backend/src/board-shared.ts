import type { PoolClient } from 'pg';
import { ApiError } from './api-utils.js';
import type { BoardTask, GenreCode, StageCode, TaskStatus } from './app/panel/types.js';

export const STAGE_CODES = [
  'on_degerlendirme', 'gelisim', 'yazar_revizyonu', 'redaksiyon',
  'yazar_onayi', 'dizgi', 'son_okuma', 'baski_oncesi',
] as const satisfies readonly StageCode[];

export const GENRE_CODES = [
  'roman', 'oyku', 'siir', 'ani', 'biyografi', 'nehir_soylesi',
  'deneme', 'akademik', 'ilahiyat', 'felsefe', 'cocuk', 'genclik', 'diger',
] as const satisfies readonly GenreCode[];

export const TASK_STATUSES = [
  'planned', 'in_progress', 'ready_for_review', 'completed', 'cancelled',
] as const satisfies readonly TaskStatus[];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;

export type BoardClient = PoolClient;

export type BoardTaskDbRow = {
  id: string;
  work_id: string;
  work_title: string;
  author: string;
  genre_code: GenreCode | null;
  service_code: string;
  service_name: string;
  editor_id: string;
  editor_name: string;
  status: TaskStatus;
  due_on: string | null;
  note: string;
  return_note: string;
  version: number;
  updated_at: string;
};

export const PRIVATE_HEADERS: HeadersInit = {
  'cache-control': 'private, no-store',
  vary: 'Cookie',
};

export function assertAllowedFields(body: Record<string, unknown>, allowed: readonly string[]): void {
  const unknown = Object.keys(body).filter((field) => !allowed.includes(field));
  if (unknown.length) throw new ApiError('UNKNOWN_FIELD', 400, { fields: unknown });
}
export function requireUuid(value: unknown, code: string): string {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) throw new ApiError(code, 400);
  return value;
}

export function requireVersion(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new ApiError('VERSION_REQUIRED', 428);
  }
  return value;
}

export function requireText(value: unknown, code: string, maxLength: number, minLength = 1): string {
  if (typeof value !== 'string') throw new ApiError(code, 400);
  const text = value.trim();
  if (text.length < minLength || text.length > maxLength) throw new ApiError(code, 400);
  return text;
}

export function optionalText(value: unknown, code: string, maxLength: number): string | null {
  if (value === null || value === undefined) return null;
  return requireText(value, code, maxLength, 0);
}

export function requireDate(value: unknown, code: string): string {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) throw new ApiError(code, 400);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ApiError(code, 400);
  }
  return value;
}

export function isPastDate(value: string): boolean {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  return value < today;
}

export function optionalGenre(value: unknown): GenreCode | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !GENRE_CODES.includes(value as GenreCode)) {
    throw new ApiError('WORK_GENRE_INVALID', 400);
  }
  return value as GenreCode;
}

export function optionalWordCount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 10_000_000) {
    throw new ApiError('WORK_WORD_COUNT_INVALID', 400);
  }
  return value as number;
}

export function optionalFileUrl(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || value.length > 2000) throw new ApiError('WORK_FILE_URL_INVALID', 400);
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new ApiError('WORK_FILE_URL_INVALID', 400);
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname || /\s/u.test(value)) {
    throw new ApiError('WORK_FILE_URL_INVALID', 400);
  }
  return value;
}

export function taskProjection(row: BoardTaskDbRow): BoardTask {
  return {
    id: row.id,
    workId: row.work_id,
    workTitle: row.work_title,
    author: row.author,
    genre: row.genre_code,
    serviceCode: row.service_code,
    serviceName: row.service_name,
    editorId: row.editor_id,
    editorName: row.editor_name,
    status: row.status,
    dueOn: row.due_on,
    note: row.note,
    returnNote: row.return_note,
    version: Number(row.version),
    updatedAt: row.updated_at,
  };
}

export async function loadBoardTask(client: BoardClient, workspaceId: string, taskId: string, forUpdate = false): Promise<BoardTaskDbRow | null> {
  const result = await client.query<BoardTaskDbRow>(
    `select et.id::text,
            w.id::text as work_id,
            w.title as work_title,
            w.author_display_name as author,
            wb.genre_code,
            coalesce(ps.catalog_snapshot->>'code', sci.code) as service_code,
            coalesce(ps.catalog_snapshot->>'name', sci.canonical_name) as service_name,
            coalesce(et.assignee_id::text, '') as editor_id,
            coalesce(assignee.display_name, 'Atanmamış') as editor_name,
            et.status::text as status,
            et.due_on::text as due_on,
            coalesce(et.note, '') as note,
            coalesce(et.return_note, '') as return_note,
            et.version,
            to_char(et.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as updated_at
       from public.editor_task et
       join public.project_operation po on po.id = et.project_operation_id
       join public.project_service ps on ps.id = po.project_service_id
       join public.project p on p.id = ps.project_id
       join public.work w on w.id = p.work_id and w.workspace_id = p.workspace_id
       join public.service_catalog_item sci on sci.id = ps.catalog_item_id
       left join public.work_brief wb on wb.work_id = w.id
            left join eb_security.board_editor_summary assignee
              on assignee.id = et.assignee_id::text and assignee.workspace_id = p.workspace_id::text
      where et.id = $1::uuid
        and p.workspace_id = $2::uuid
      ${forUpdate ? 'for update of et, po, ps' : ''}`,
    [taskId, workspaceId],
  );
  return result.rows[0] ?? null;
}

export async function appendBoardAudit(
  client: BoardClient,
  workspaceId: string,
  actorId: string,
  action: string,
  resourceType: string,
  resourceId: string,
  changedFields: string[],
  correlationId: string,
  expectedVersion?: number | null,
  currentVersion?: number | null,
  reason = 'BOARD_OPERATION',
): Promise<void> {
  await client.query(
    `select eb_audit.append_event(
      $1::uuid, $2::uuid, $3, $4, $5::uuid, true, $6, $7::text[], $8,
      $9, $10, null, null
    )`,
    [workspaceId, actorId, action, resourceType, resourceId, reason, changedFields, correlationId, expectedVersion ?? null, currentVersion ?? null],
  );
}

export async function enqueueBoardNotification(
  client: BoardClient,
  workspaceId: string,
  recipientId: string,
  kind: 'task.assigned' | 'task.submitted' | 'task.returned' | 'task.accepted' | 'work.message',
  resourceType: string,
  resourceId: string,
  payload: Record<string, unknown>,
  idempotencyKey: string,
): Promise<void> {
  await client.query(
    `select eb_security.enqueue_notification(
      $1::uuid, $2::uuid, $3, $4, $5::uuid, $6::jsonb, $7
    )`,
    [workspaceId, recipientId, kind, resourceType, resourceId, JSON.stringify(payload), idempotencyKey],
  );
}

export function assertKnownStageCode(value: unknown): StageCode {
  if (typeof value !== 'string' || !STAGE_CODES.includes(value as StageCode)) {
    throw new ApiError('WORK_STAGE_INVALID', 400);
  }
  return value as StageCode;
}
