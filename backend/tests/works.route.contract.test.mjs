import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const backendDirectory = join(process.cwd());
const routePath = join(backendDirectory, 'src', 'app', 'api', 'works', '[workId]', 'route.ts');

test('works PATCH contract keeps the owner-only boundary and supports versioned operation/task updates', async () => {
  const source = await readFile(routePath, 'utf8');

  assert.match(source, /assertAllowedFields\(body, \['version', 'title', 'authorDisplayName', 'committedDue', 'serviceCodes', 'status', 'operations'\]\)/u);
  assert.match(source, /const operations = operationUpdatesFrom\(body\.operations\)/u);
  assert.match(source, /if \(operations !== undefined\) await writeOperationUpdates\(client, owner\.project_id, auth\.userId, operations\)/u);
  assert.match(source, /if \(work\.primaryEditorId !== auth\.userId\)/u);
  for (const method of ['PATCH', 'DELETE']) {
    assert.match(source, new RegExp(`export async function ${method}\\([^)]*\\) \\{\\s*return withAuthenticatedRequest\\(request, async \\(auth, workspaceId\\) => \\{\\s*requireRole\\(auth, workspaceId, \\['admin'\\]\\);`, 'u'));
  }
  assert.match(source, /where id = \$2::uuid and version = \$4/u);
  assert.match(source, /update editor_task/u);
  assert.match(source, /throw new Error\('VERSION_CONFLICT'\)/u);
  assert.match(source, /\['operations'\]/u);
});

test('works GET contract exposes task version only in the owner operation projection', async () => {
  const source = await readFile(routePath, 'utf8');
  const ownerProjection = source.slice(source.indexOf('if (canManage) {'), source.indexOf('return Response.json(response);'));

  assert.match(ownerProjection, /et\.version as "taskVersion"/u);
  assert.doesNotMatch(source.slice(source.indexOf('function safeWorkResponse'), source.indexOf('async function writeServiceSelection')), /operations/u);
  assert.match(source, /return safeWorkResponse\(safe\)/u);
});
