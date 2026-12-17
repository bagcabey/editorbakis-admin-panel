import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const frontend = await readFile(new URL('../src/app/workspace-app.tsx', import.meta.url), 'utf8');
const css = await readFile(new URL('../src/app/globals.css', import.meta.url), 'utf8');
const resourceStateStart = frontend.indexOf('function ResourceState');
const resourceStateEnd = frontend.indexOf('type WorkTab', resourceStateStart);
const resourceState = frontend.slice(resourceStateStart, resourceStateEnd);

test('görsel QA: uzun sol navigasyon bağımsız scroll alanına sahip olmalı', () => {
  assert.match(css, /\.sidebar\s*\{[^}]*overflow:\s*hidden/s, 'sidebar taşmayı kontrol etmeli');
  assert.match(css, /\.sidebar-groups\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s, 'sidebar-groups bağımsız dikey scroll taşımıyor');
});

test('görsel QA: takvim kontrolü ve etkinlik satırı için özel layout sözleşmesi bulunmalı', () => {
  assert.match(css, /\.calendar-view-switch\s*\{/s, 'takvim görünüm kontrolü native bırakılmış');
  assert.match(css, /\.calendar-board\s*\{/s, 'takvim board layout’u tanımlanmamış');
  assert.match(css, /\.event-controls\s*\{/s, 'etkinlik aksiyonlarının taşma sözleşmesi yok');
  assert.match(frontend, /aria-pressed=\{mode === value\}/, 'aktif takvim görünümü aria-pressed ile belirtilmeli');
});

test('görsel QA: görev toolbar kontrolleri ürün form sözleşmesine bağlı olmalı', () => {
  assert.match(css, /\.toolbar input[^}]*border:/s, 'toolbar input native görünüyor');
  assert.match(css, /\.toolbar select[^}]*border:/s, 'toolbar select native görünüyor');
  assert.match(css, /\.toolbar \.button[^}]*min-height:/s, 'toolbar düğmesinin ortak dokunma yüksekliği yok');
});

test('görsel QA: iş ve atölye audit sekmeleri kullanıcıya sunulmalı', () => {
  assert.match(frontend, /const workTabs:[^=]+=[\s\S]*\['audit',\s*'Denetim|\['audit',\s*'Audit/s, 'iş audit sekmesi görünür değil');
  assert.match(frontend, /const workshopTabs:[^=]+=[\s\S]*\['audit',\s*'Denetim|\['audit',\s*'Audit/s, 'atölye audit sekmesi görünür değil');
});

test('görsel QA: hata durumları sistem blokajı için bağlam ve aksiyon sözleşmesi taşımalı', () => {
  assert.match(resourceState, /if \(error\)[\s\S]*?className="[^"]*resource-state-error/s, 'ResourceState hata için özel blokaj görünümü kullanmıyor');
  assert.match(resourceState, /<button[^>]+type="button"[^>]+className="[^"]*state-retry[^\"]*"/s, 'ResourceState hata durumunda retry düğmesi sunmuyor');
  assert.match(resourceState, />Yeniden dene<\/button>/s, 'retry düğmesinin görünen etiketi eksik');
  assert.match(resourceState, /state-retry[\s\S]*window\.location\.reload\(\)/s, 'retry düğmesi ekranı yeniden yüklemiyor');
});

test('görsel QA: dar ekran responsive kuralları yatay sayfa taşmasını engellemeli', () => {
  assert.match(css, /body\s*\{[^}]*overflow-x:\s*hidden/s, 'sayfa yatay overflow’u kontrol etmiyor');
  assert.match(css, /@media\s*\(max-width:\s*800px\)[\s\S]*\.event-controls\s*\{[^}]*width:\s*100%/s, 'dar ekranda takvim aksiyonları blok düzene geçmiyor');
});
