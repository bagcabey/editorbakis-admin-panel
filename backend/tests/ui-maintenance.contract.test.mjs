import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const frontend = await readFile(new URL('../src/app/workspace-app.tsx', import.meta.url), 'utf8');

test('UI URL state hydrates from a deterministic SSR baseline', () => {
  assert.match(frontend, /const \[view, setView\] = useState<View>\('home'\)/);
  assert.match(frontend, /const \[openId, setOpenId\] = useState<string \| null>\(null\)/);
  assert.doesNotMatch(frontend, /useState<View>\(\(\) => viewFromLocation\(\)\)/);
  assert.doesNotMatch(frontend, /useState<string \| null>\(\(\) => typeof window === 'undefined'/);
  assert.match(frontend, /const syncLocation = \(\) => \{[\s\S]*setView\(viewFromLocation\(\)\)/);
});

test('legacy workspace screens are not reachable from the active route tree', () => {
  assert.match(frontend, /view === 'home' \? <EnhancedHome/);
  assert.doesNotMatch(frontend, /view === 'home' \? <(?:Home|LegacyHome)/);
  assert.doesNotMatch(frontend, /view === 'works' \? <Works/);
  assert.doesNotMatch(frontend, /view === 'calendar' \? <Calendar/);
  assert.doesNotMatch(frontend, /view === 'workshops' \? <Workshops/);
});
