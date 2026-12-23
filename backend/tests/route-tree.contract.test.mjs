import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const appDirectory = join(testsDirectory, '..', 'src', 'app');
const legacyComponents = ['Shell', 'Home', 'LegacyHome', 'Works', 'Calendar', 'Workshops'];
const routes = [
  { route: '/', file: 'page.tsx', root: 'WorkspaceApp', rootFile: 'workspace-app.tsx' },
  { route: '/self-service', file: join('self-service', 'page.tsx'), root: 'SelfServicePanel', rootFile: 'self-service-panel.tsx' },
];

async function existingFile(basePath) {
  for (const candidate of [basePath, `${basePath}.ts`, `${basePath}.tsx`, `${basePath}.js`, `${basePath}.jsx`, join(basePath, 'index.ts'), join(basePath, 'index.tsx')]) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Candidate resolution is intentionally limited to the local app tree.
    }
  }
  return null;
}

async function resolveImport(importer, specifier) {
  if (!specifier.startsWith('.')) return null;
  const withoutExtension = specifier.replace(/\.(?:js|jsx|ts|tsx)$/, '');
  return existingFile(resolve(dirname(importer), withoutExtension));
}

async function collectImportGraph(entry, graph = new Map()) {
  if (graph.has(entry)) return graph;
  const source = await readFile(entry, 'utf8');
  graph.set(entry, source);
  const imports = [...source.matchAll(/(?:^|\n)\s*import(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g)].map((match) => match[1]);
  for (const specifier of imports) {
    const imported = await resolveImport(entry, specifier);
    if (imported && imported.startsWith(appDirectory)) await collectImportGraph(imported, graph);
  }
  return graph;
}

test('aktif Next route kökleri Enhanced ağacına bağlıdır', async () => {
  for (const route of routes) {
    const pagePath = join(appDirectory, route.file);
    const source = await readFile(pagePath, 'utf8');
    const rootImport = source.match(new RegExp(`import\\s+(${route.root})\\s+from\\s+`));
    assert.ok(rootImport, `${route.route} kökü ${route.root} bileşenini import etmiyor`);
    assert.match(source, new RegExp(`<${route.root}\\s*/>`), `${route.route} ${route.root} bileşenini render etmiyor`);
    const graph = await collectImportGraph(pagePath);
    assert.ok(graph.has(join(appDirectory, route.rootFile)), `${route.route} import grafiğinde ${route.rootFile} yok`);

    for (const [file, fileSource] of graph) {
      assert.doesNotMatch(fileSource, /from\s+['"][^'"]*(?:legacy|shell)[^'"]*['"]/i, `${route.route} aktif grafiğinde legacy importu var: ${file}`);
      for (const legacy of legacyComponents) {
        assert.doesNotMatch(fileSource, new RegExp(`import\\s+(?:${legacy}\\b|\\{[^}]*\\b${legacy}\\b)`, 'm'), `${route.route} aktif grafiği ${legacy} bileşenini import ediyor: ${file}`);
      }
    }
  }
});

test('WorkspaceApp yalnızca Enhanced shell ve ekran köklerini render eder', async () => {
  const source = await readFile(join(appDirectory, 'workspace-app.tsx'), 'utf8');
  assert.match(source, /function EnhancedShell\s*\(/);
  assert.match(source, /function EnhancedHome\s*\(/);
  assert.match(source, /function EnhancedWorks\s*\(/);
  assert.match(source, /function EnhancedCalendar\s*\(/);
  assert.match(source, /function EnhancedWorkshops\s*\(/);
  assert.match(source, /return <DialogProvider>[\s\S]*<EnhancedShell\b/);
  for (const legacy of legacyComponents) {
    assert.doesNotMatch(source, new RegExp(`function ${legacy}\\s*\\(`), `legacy bileşen dosyada kaldı: ${legacy}`);
    assert.doesNotMatch(source, new RegExp(`<${legacy}(?:\\s|>)`), `legacy bileşen render ediliyor: ${legacy}`);
  }
});
