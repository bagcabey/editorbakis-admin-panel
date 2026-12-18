import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const backendDirectory = join(testsDirectory, '..');
const read = (relativePath) => readFile(join(backendDirectory, relativePath), 'utf8');

const workshopRoutes = [
  ['src/app/api/workshops/[cohortId]/attendance/route.ts', ['requireWorkshopWrite', 'export async function POST']],
  ['src/app/api/workshops/[cohortId]/consents/route.ts', ['requireWorkshopOwner', 'export async function POST']],
  ['src/app/api/workshops/[cohortId]/consents/[studentId]/[purpose]/route.ts', ['requireWorkshopOwner', 'export async function PATCH', 'export async function DELETE']],
  ['src/app/api/workshops/[cohortId]/homework/route.ts', ['requireWorkshopOwner', 'export async function POST']],
  ['src/app/api/workshops/[cohortId]/homework/[assignmentId]/route.ts', ['requireWorkshopOwner', 'export async function PATCH', 'export async function DELETE']],
  ['src/app/api/workshops/[cohortId]/homework/[assignmentId]/submissions/route.ts', ['requireWorkshopOwner', 'export async function POST']],
  ['src/app/api/workshops/[cohortId]/homework/[assignmentId]/submissions/[submissionId]/route.ts', ['requireWorkshopOwner', 'export async function PATCH']],
  ['src/app/api/workshops/[cohortId]/homework/[assignmentId]/submissions/[submissionId]/feedback/route.ts', ['requireWorkshopOwner', 'export async function POST']],
  ['src/app/api/workshops/[cohortId]/plans/route.ts', ['assertWorkshopNotArchived', 'status::text as status', 'export async function POST']],
  ['src/app/api/workshops/[cohortId]/plans/[planId]/route.ts', ['assertWorkshopNotArchived', 'export async function PATCH', 'export async function DELETE']],
  ['src/app/api/workshops/[cohortId]/sessions/route.ts', ['assertWorkshopNotArchived', 'status::text as status', 'export async function POST']],
  ['src/app/api/workshops/[cohortId]/sessions/[sessionId]/route.ts', ['assertWorkshopNotArchived(row.cohortStatus)', 'cohortStatus', 'export async function PATCH']],
  ['src/app/api/workshops/[cohortId]/students/route.ts', ['assertWorkshopNotArchived(cohort.status)', 'export async function POST']],
  ['src/app/api/workshops/[cohortId]/students/[studentId]/route.ts', ['assertWorkshopNotArchived(owner.rows[0].status)', 'export async function PATCH', 'export async function DELETE']],
];

const workRoutes = [
  ['src/app/api/works/[workId]/quality/route.ts', 'assertWorkNotArchived(operation.projectStatus)'],
  ['src/app/api/works/[workId]/deliveries/route.ts', 'assertWorkNotArchived(service.projectStatus)'],
  ['src/app/api/works/[workId]/deliveries/[deliveryId]/route.ts', 'assertWorkNotArchived(current.projectStatus)'],
  ['src/app/api/works/[workId]/reviews/route.ts', 'assertWorkNotArchived(operation.projectStatus)'],
  ['src/app/api/works/[workId]/reviews/[reviewId]/route.ts', 'assertWorkNotArchived(current.projectStatus)'],
  ['src/app/api/works/[workId]/reviews/[reviewId]/revisions/route.ts', 'assertWorkNotArchived(current.projectStatus)'],
];

function methodBody(source, method) {
  const start = source.indexOf(`export async function ${method}`);
  assert.notEqual(start, -1, `${method} export is present`);
  const next = source.indexOf('\nexport async function ', start + 1);
  return source.slice(start, next === -1 ? source.length : next);
}

test('nested archive guard sözleşmesi: workshop state-changing route’ları fail-closed, GET yüzeyleri okunabilir', async () => {
  const [shared, lifecycle] = await Promise.all([
    read('src/app/api/workshops/_shared.ts'),
    read('src/app/api/workshops/_lifecycle.ts'),
  ]);
  assert.match(shared, /function assertWorkshopNotArchived\(status: unknown\)/u);
  assert.match(shared, /WORKSHOP_ARCHIVED/u);
  assert.match(lifecycle, /c\.status::text as status/u);
  assert.match(lifecycle, /if \(access\.status === 'archived'\) throw new ApiError\('WORKSHOP_ARCHIVED', 409\)/gu);

  for (const [path, markers] of workshopRoutes) {
    const source = await read(path);
    for (const marker of markers) assert.ok(source.includes(marker), `${path}: ${marker}`);
  }

  const students = await read('src/app/api/workshops/[cohortId]/students/route.ts');
  assert.doesNotMatch(methodBody(students, 'GET'), /assertWorkshopNotArchived/u);
  const studentDetail = await read('src/app/api/workshops/[cohortId]/students/[studentId]/route.ts');
  assert.doesNotMatch(methodBody(studentDetail, 'GET'), /assertWorkshopNotArchived/u);
});

test('nested archive guard sözleşmesi: work quality/delivery/review mutasyonları project status kontrolü yapar, GET etmez', async () => {
  const editorial = await read('src/app/api/works/_editorial.ts');
  assert.match(editorial, /function assertWorkNotArchived\(status: unknown\)/u);
  assert.match(editorial, /WORK_ARCHIVED/u);

  for (const [path, marker] of workRoutes) {
    const source = await read(path);
    assert.ok(source.includes(marker), `${path}: ${marker}`);
    if (source.includes('export async function GET')) {
      assert.doesNotMatch(methodBody(source, 'GET'), /assertWorkNotArchived/u, `${path}: GET must remain readable`);
    }
  }
});
