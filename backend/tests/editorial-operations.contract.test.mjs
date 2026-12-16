import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const backendDirectory = process.cwd();
const read = (relativePath) => readFile(join(backendDirectory, relativePath), 'utf8');

test('editorial review route enforces tenant, independent reviewer, operation version, quality and audit gates', async () => {
  const [collection, detail, shared] = await Promise.all([
    read('src/app/api/works/[workId]/reviews/route.ts'),
    read('src/app/api/works/[workId]/reviews/[reviewId]/route.ts'),
    read('src/app/api/works/[workId]/reviews/_shared.ts'),
  ]);
  for (const source of [collection, detail]) {
    assert.match(source, /withAuthenticatedRequest/u);
    assert.match(source, /workspace_id = \$\d+::uuid/u);
    assert.match(source, /eb_audit\.append_event/u);
    assert.match(source, /VERSION_CONFLICT/u);
  }
  assert.match(collection, /output_file_version_id/u);
  assert.match(collection, /scanStatus !== 'clean'/u);
  assert.match(collection, /quality_check/u);
  assert.match(collection, /REVIEWER_MUST_BE_INDEPENDENT/u);
  assert.match(collection, /status in \('requested', 'assigned', 'in_review'\)/u);
  assert.match(detail, /transitionAllowed/u);
  assert.match(detail, /REVIEWER_REQUIRED/u);
  assert.match(detail, /REVISION_POLICY_REQUIRED/u);
  assert.match(detail, /REVISION_LIMIT_REACHED/u);
  assert.match(detail, /insert into revision_round/u);
  assert.match(shared, /requested: \['assigned', 'in_review', 'changes_requested'\]/u);
  assert.match(shared, /approved: \[\]/u);
  assert.match(shared, /waived: \[\]/u);
});

test('revision and delivery mutations stay blocked until the existing schema can support optimistic locking and idempotency', async () => {
  const [schema, deliveries, deliveryDetail, revisions] = await Promise.all([
    read('002_calendar_workshop_delivery.sql'),
    read('src/app/api/works/[workId]/deliveries/route.ts'),
    read('src/app/api/works/[workId]/deliveries/[deliveryId]/route.ts'),
    read('src/app/api/works/[workId]/reviews/[reviewId]/revisions/route.ts'),
  ]);
  const revisionDefinition = schema.slice(schema.indexOf('create table revision_round'), schema.indexOf('create table deliverable_definition'));
  const deliveryDefinition = schema.slice(schema.indexOf('create table delivery_event'), schema.indexOf('alter table revision_round'));
  assert.doesNotMatch(revisionDefinition, /version\s+integer/u, 'revision_round has no optimistic-lock version');
  assert.doesNotMatch(deliveryDefinition, /idempotency/u, 'delivery_event has no idempotency key');
  assert.doesNotMatch(deliveryDefinition, /version\s+integer/u, 'delivery_event has no optimistic-lock version');
  assert.match(deliveries, /DELIVERY_SCHEMA_VERSION_AND_IDEMPOTENCY_REQUIRED/u);
  assert.match(deliveryDetail, /DELIVERY_SCHEMA_VERSION_AND_IDEMPOTENCY_REQUIRED/u);
  assert.match(revisions, /select rr\.id/u);
  assert.doesNotMatch(deliveries, /export async function POST/u);
  assert.doesNotMatch(deliveryDetail, /export async function PATCH/u);
  assert.doesNotMatch(revisions, /export async function PATCH/u);
});
