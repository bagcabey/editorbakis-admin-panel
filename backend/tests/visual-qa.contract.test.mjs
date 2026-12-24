import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { VISUAL_QA_ROUTE_MANIFEST, routesForRole } from '../scripts/visual-qa-manifest.mjs';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const screen = (name) => read(`src/app/panel/screens/${name}`);
const panelRoot = new URL('../src/app/panel/', import.meta.url);
const panelFiles = (await readdir(panelRoot, { recursive: true })).map((name) => name.replaceAll('\\', '/')).filter((name) => /\.tsx?$/u.test(name) && !name.includes('.test.'));
const panelSources = new Map(await Promise.all(panelFiles.map(async (name) => [name, await read(`src/app/panel/${name}`)])));
const css = await read('src/app/panel/panel.css');
const shell = await read('src/app/panel/panel-app.tsx');
const ui = await read('src/app/panel/ui.tsx');
const tasksRoute = await read('src/app/api/tasks/route.ts');
const collaborationRlsFix = await read('046_collaboration_thread_rls_fix.sql');
const workspaceRoute = await read('src/app/api/workspace/route.ts');
const visualRunner = await read('scripts/qa-visual-db.mjs');

test('görsel QA: ekran listesi panelin gerçek ekranlarıyla ve rol menüsüyle aynı olmalı', () => {
  const rendered = new Set([...shell.matchAll(/view === '([a-z]+)'/gu)].map((match) => match[1]));
  assert.deepEqual(new Set(VISUAL_QA_ROUTE_MANIFEST.map(([id]) => id)), rendered);
  const ids = (role) => routesForRole(role).map(([id]) => id);
  assert.ok(ids('admin').includes('yonetim'));
  assert.ok(!ids('lead_editor').includes('yonetim'), 'baş editör yönetim ekranına giremez');
  assert.ok(!ids('editor').includes('yonetim') && !ids('editor').includes('muhasebe'), 'editör yönetim ve kasa ekranına giremez');
  assert.ok(ids('lead_editor').includes('muhasebe'));
});

test('görsel QA: sol menü sayfadan bağımsız kaymalı', () => {
  assert.match(css, /\.yan\s*\{[^}]*overflow(?:-y)?:\s*auto/su);
});

test('görsel QA: iş ve atölye geçmişi kullanıcıya sunulmalı', async () => {
  const history = await screen('gecmis.tsx');
  assert.match(history + (await screen('eserler.tsx')), /\/api\/works\/\$\{[^}]+\}\/audit/u);
  assert.match(history + (await screen('atolyeler.tsx')), /\/api\/workshops\/\$\{[^}]+\}\/audit/u);
});

test('görsel QA: eser ekranı dosya yükleme vaadi vermemeli', async () => {
  const works = await screen('eserler.tsx');
  assert.doesNotMatch(works, /\/api\/works\/\$\{[^}]+\}\/files|type="file"/u);
});

test('görsel QA: hata durumu nedeni ve yeniden deneme düğmesini birlikte taşımalı', () => {
  assert.match(ui, /if \(error\) return <div className="uyari" role="alert">[\s\S]*?onClick=\{onRetry\}>Yeniden dene<\/button>/u);
});

test('görsel QA: pencereler klavye odağını içeri alıp kapanınca geri vermeli', () => {
  assert.match(ui, /showModal\(\)/u);
  assert.match(ui, /back\.focus\(\)/u);
  assert.match(ui, /aria-labelledby=\{label\}/u);
});

test('görsel QA: tarayıcının kendi onay ve soru pencereleri kullanılmamalı', () => {
  for (const [name, source] of panelSources) assert.doesNotMatch(source, /window\.(?:confirm|prompt|alert)\s*\(/u, name);
});

test('görsel QA: mobil menü kalan bölümleri klavyeyle açılan pencerede vermeli', () => {
  assert.match(shell, /aria-expanded=\{more\}/u);
  assert.match(shell, /<Dialog title="Diğer"/u);
  assert.match(shell, /className="atla" href="#icerik"/u);
});

test('atölye izinleri öğrenci seçimiyle kaydedilir ve yalnız sahibine açılır', async () => {
  const consents = await screen('atolye-izinleri.tsx');
  assert.match(consents, /\/api\/workshops\/\$\{[^}]+\}\/consents/u);
  assert.match(consents, /policyVersion/u);
});

test('görsel QA: görev filtresi text projeksiyonunu enum ile karşılaştırırken 500 üretmemeli', () => {
  assert.match(tasksRoute, /status\s*=\s*\(\$1::task_status\)::text/u, 'görev filtre sorgusu text/enum sınırını açıkça cast etmeli');
  assert.doesNotMatch(tasksRoute, /status\s*=\s*\$1::task_status/u, 'text görev projeksiyonu enum parametreyle doğrudan karşılaştırılmamalı');
});

test('görsel QA: mesajlaşma RLS politikaları birbirini yeniden değerlendirmemeli', () => {
  assert.match(collaborationRlsFix, /is_collaboration_thread_member[\s\S]*security definer/u, 'thread üyeliği güvenilir yardımcıyla okunmalı');
  assert.match(collaborationRlsFix, /is_collaboration_thread_owner[\s\S]*security definer/u, 'thread sahipliği güvenilir yardımcıyla okunmalı');
  assert.match(collaborationRlsFix, /is_collaboration_thread_member\([\s\S]*?\)\s*\)/u, 'thread görünürlüğü üye yardımcı fonksiyonunu kullanmalı');
  assert.doesNotMatch(collaborationRlsFix, /select 1 from public\.collaboration_thread_member m[\s\S]*?create policy collaboration_thread_member_read on public\.collaboration_thread/u, 'thread okuma politikası üye tablosunu eb_app RLS üzerinden sorgulamamalı');
  assert.doesNotMatch(collaborationRlsFix, /select 1 from public\.collaboration_thread t[\s\S]*?create policy collaboration_thread_member_read on public\.collaboration_thread_member/u, 'üye okuma politikası thread tablosunu eb_app RLS üzerinden sorgulamamalı');
});

test('görsel QA: avatar yokken tarayıcıya başarısız profil resmi isteği gönderilmemeli', () => {
  assert.match(workspaceRoute, /case when ep\.avatar_data is null then null else json_build_object[\s\S]*?'url', '\/api\/profile\?asset=avatar'/u, 'workspace profili avatar yokluğunu açıkça taşımıyor');
});

test('görsel QA: yeni ekrana geçişte iptal edilen eski fetch ağ hatası sayılmamalı', () => {
  assert.match(visualRunner, /failure === 'net::ERR_ABORTED'/u, 'navigasyon iptali ağ hatası olarak raporlanıyor');
  assert.match(visualRunner, /if \(failure === 'net::ERR_ABORTED'\) return/u, 'navigasyon iptali rapordan ayıklanmıyor');
});

test('görsel QA: aynı roldeki iki hesap birbirinin ekran görüntüsünü ezmemeli', () => {
  assert.match(visualRunner, /const account = `\$\{user\.role\}-\$\{userIndex \+ 1\}`/u, 'hesap kimliği ekran görüntüsü adlarına taşınmıyor');
  assert.match(visualRunner, /const screenshotName = `\$\{account\}-\$\{theme\}/u, 'ekran görüntüsü hesabı tekilleştirmiyor');
  assert.match(visualRunner, /\| Hesap \| Rol \| Tema \|/u, 'rapor hesap kimliğini göstermiyor');
});

test('Brif G2: görsel QA dikey akış, alfa kontrastı ve tema dışı kontrolleri yakalamalı', () => {
  for (const check of ['kırpılma yok', 'ham ISO tarih yok', 'çevrilmemiş enum yok', 'metin kontrastı WCAG AA', 'koyu tema dışı form kontrolü yok', 'dikey harf akışı yok', 'başlıkta e-posta veya UUID yok']) {
    assert.match(visualRunner, new RegExp(`name: '${check}'`, 'u'), `${check} kontrolü eksik`);
  }
  assert.match(visualRunner, /sourceEnumValues\(\)/u, 'enum sözlüğü kaynak koddan çıkarılmıyor');
  assert.match(visualRunner, /directText\(element\) \|\| element\.innerText/u, 'detektör form kontrolü alt seçenek metniyle kirletiyor');
  assert.match(visualRunner, /document\.documentElement\.scrollHeight/u, 'full-page görsel raporunun dikey scroll alanı viewport ile karıştırılmamalı');
  assert.match(visualRunner, /waitForSelector\('input\[type="email"\]'/u, 'QA giriş formu hazır olmadan ölçüm yapıyor');
  assert.match(visualRunner, /Math\.ceil\(words\.length \* \.6\)/u, 'kelime başına satır dikey akış eşiği eksik');
  assert.match(visualRunner, /getBoundingClientRect\(\)\.width < 72/u, 'dar kapsayıcı sütun eşiği eksik');
  assert.match(visualRunner, /getComputedStyle\(control, '::placeholder'\)/u, 'placeholder rengi ölçülmüyor');
  assert.match(visualRunner, /const blend =/u, 'yarı saydam arka planlar alfa ile birleştirilmiyor');
  assert.match(visualRunner, /relativeLuminance\(background\) - relativeLuminance\(pageBackground\) > \.6/u, 'koyu tema form kontrolü zemin farkı ölçülmüyor');
});
