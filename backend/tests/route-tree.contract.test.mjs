import assert from 'node:assert/strict';
import { access, readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const testsDirectory = fileURLToPath(new URL('.', import.meta.url));
const appDirectory = join(testsDirectory, '..', 'src', 'app');
const legacyComponents = ['Shell', 'Home', 'LegacyHome', 'Works', 'Calendar', 'Workshops'];
const routes = [
  { route: '/', file: 'page.tsx', root: 'PanelApp', rootFile: join('panel', 'panel-app.tsx') },
];

async function existingFile(basePath) {
  for (const candidate of [basePath, `${basePath}.ts`, `${basePath}.tsx`, `${basePath}.js`, `${basePath}.jsx`, join(basePath, 'index.ts'), join(basePath, 'index.tsx')]) {
    try {
      if ((await stat(candidate)).isFile()) return candidate;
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

test('panel bütün onaylı ekranları bağlar ve eski arayüz dosyaları geri gelmez', async () => {
  const panel = await readFile(join(appDirectory, 'panel', 'panel-app.tsx'), 'utf8');
  for (const view of ['pano', 'islerim', 'eserler', 'eser', 'takvim', 'atolyeler', 'ekip', 'kisi', 'profil', 'muhasebe', 'kazanc', 'yonetim', 'bilgi', 'bildirimler', 'ayarlar']) {
    assert.match(panel, new RegExp(`\\b${view}\\b`, 'u'), `${view} ekranı bağlı değil`);
  }
  for (const file of ['workspace-app.tsx', 'self-service-panel.tsx', 'globals.css']) {
    await assert.rejects(access(join(appDirectory, file)), `${file} geri gelmiş`);
  }
});

test('eski kişisel ayarlar adresi yeni ayarlar ekranına yönlenir', async () => {
  const source = await readFile(join(appDirectory, 'self-service', 'page.tsx'), 'utf8');
  assert.match(source, /redirect\('\/\?view=ayarlar'\)/u);
});
