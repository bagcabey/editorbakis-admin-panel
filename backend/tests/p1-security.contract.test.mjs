import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const backendDirectory = process.cwd();
const read = (relativePath) => readFile(join(backendDirectory, relativePath), 'utf8');

test('delivery progress is fail-closed behind an approved manager delivery approval inside the transaction', async () => {
  const source = await read('src/app/api/works/[workId]/deliveries/[deliveryId]/route.ts');
  const transaction = source.slice(source.indexOf('const updated = await withTransaction'), source.indexOf('return Response.json({ delivery: safeDelivery(updated, true) })'));
  const approvalGate = transaction.slice(transaction.indexOf("if (['sent', 'acknowledged', 'accepted'].includes(status))"));

  assert.match(transaction, /loadDelivery\(client, workId, deliveryId, workspaceId, auth\.userId, true\)/u);
  assert.match(approvalGate, /from delivery_approval/u);
  assert.match(approvalGate, /delivery_event_id = \$1::uuid and workspace_id = \$2::uuid/u);
  assert.match(approvalGate, /for update/u);
  assert.match(approvalGate, /approval\.rows\[0\]\?\.status !== 'approved'/u);
  assert.match(approvalGate, /DELIVERY_APPROVAL_REQUIRED/u);
  assert.ok(approvalGate.indexOf('DELIVERY_APPROVAL_REQUIRED') < approvalGate.indexOf('update delivery_event'));
  assert.match(source, /assertAllowedFields\(body, \['version', 'status', 'revisionRoundId', 'note'\]\)/u);
  assert.match(source, /version = \$4/u);
  assert.match(source, /eb_audit\.append_event/u);
});

test('every work-file upload class is rejected by the shared scope gate', async () => {
  const [source, helper] = await Promise.all([
    read('src/app/api/works/[workId]/files/route.ts'),
    read('src/app/api/works/_editorial.ts'),
  ]);

  assert.match(source, /export async function POST/u);
  assert.match(source, /withAuthenticatedRequest/u);
  assert.match(source, /rejectWorkFileScope/u);
  assert.doesNotMatch(source, /request\.formData\(\)|insert into file_version|dataClass/u);
  assert.match(helper, /WORK_FILE_SCOPE_FORBIDDEN/u);
});
