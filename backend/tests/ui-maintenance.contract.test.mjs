import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const panel = await readFile(new URL('../src/app/panel/panel-app.tsx', import.meta.url), 'utf8');

test('panel URL state hydrates from a deterministic SSR baseline', () => {
  assert.match(panel, /const \[route,\s*setRoute\] = useState<Route>\(\{\s*view:\s*'',\s*id:\s*null\s*\}\)/u);
  assert.doesNotMatch(panel, /useState<Route>\(\(\)\s*=>\s*readRoute\(\)\)/u);
  assert.match(panel, /useEffect\(\(\)\s*=>\s*\{[\s\S]*?setRoute\(readRoute\(\)\);[\s\S]*?window\.addEventListener\('popstate',\s*back\)/u);
  assert.match(panel, /const readRoute = \(\): Route =>/u);
});
test('yeni panel ekranları yalnız aktif panel rota ağacından ulaşılabilir', () => {
  assert.doesNotMatch(panel, /workspace-app|self-service-panel|EnhancedHome|LegacyHome|<Home|<Works|<Calendar|<Workshops/u);
  assert.match(panel, /view === 'pano'\s*\?\s*<PanoScreen\s+mode="board"\s*\/>/u);
  assert.match(panel, /view === 'islerim'\s*\?\s*<PanoScreen\s+mode="mine"\s*\/>/u);
  assert.match(panel, /view === 'eserler'\s*\|\|\s*view === 'eser'\s*\?\s*<EserlerScreen/u);
  assert.match(panel, /view === 'takvim'\s*\?\s*<TakvimScreen\s*\/>/u);
  assert.match(panel, /view === 'atolyeler'\s*\?\s*<AtolyelerScreen\s*\/>/u);
  assert.match(panel, /view === 'muhasebe'\s*\?\s*<MuhasebeScreen\s*\/>/u);
  assert.match(panel, /view === 'yonetim'\s*\?\s*<YonetimScreen\s*\/>/u);
  assert.match(panel, /const view = me && \[...menu\.map\(\(item\) => item\.view\), \.\.\.COMMON\]\.includes\(route\.view\)/u);
});

test('rol menüsü yeni panel yetki görünürlüğünü korur', () => {
  assert.match(panel, /admin:\s*\[BOARD,[\s\S]*FINANCE,\s*\{\s*view:\s*'yonetim'/u);
  assert.match(panel, /lead_editor:\s*\[BOARD,[\s\S]*FINANCE,\s*INFO\]/u);
  assert.match(panel, /editor:\s*\[\{\s*view:\s*'islerim'/u);
  const editorMenu = panel.match(/\n\s+editor:\s*\[([\s\S]*?)\],\s*\n\};/u)?.[1] ?? '';
  assert.doesNotMatch(editorMenu, /FINANCE|view:\s*'yonetim'/u, 'editör menüsünde muhasebe veya yönetim görünmemeli');
});
