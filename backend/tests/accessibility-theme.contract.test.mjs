import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const css = await readFile(new URL('../src/app/panel/panel.css', import.meta.url), 'utf8');
const profileCss = await readFile(new URL('../src/app/panel/profil.css', import.meta.url), 'utf8');
const profile = await readFile(new URL('../src/app/panel/screens/profil.tsx', import.meta.url), 'utf8');

function rootBlock(source, selector) {
  const escaped = selector.replace(/[.*+?^$()|[\]\\]/gu, '\\$&');
  return source.match(new RegExp(escaped + '\\s*\\{([^}]*)\\}', 'u'))?.[1] ?? '';
}

function tokenValue(block, name) {
  const value = block.match(new RegExp('--' + name + '\\s*:\\s*(#[0-9a-f]{3,8})', 'iu'))?.[1];
  assert.ok(value, 'kontrast testi için hex token bulunamadı: ' + name);
  return value;
}

function relativeLuminance(hex) {
  const normalized = hex.length === 4
    ? '#' + [...hex.slice(1)].map((channel) => channel + channel).join('')
    : hex;
  const channels = [0, 2, 4].map((offset) => Number.parseInt(normalized.slice(offset + 1, offset + 3), 16) / 255);
  const linear = channels.map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return (0.2126 * linear[0]) + (0.7152 * linear[1]) + (0.0722 * linear[2]);
}

function contrastRatio(foreground, background) {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  return (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
}

const light = rootBlock(css, ':root');

test('erişilebilir yardımcı metin tokenları WCAG AA kontrastını korur', () => {
  assert.match(css, /\.bas\s+p\s*,\s*\.silik\s*\{\s*color:\s*var\(--kursun\)\s*\}/u);
  assert.match(css, /\.uyari\s*\{[^}]*background:\s*var\(--kirmizi-acik\)[^}]*color:\s*var\(--kirmizi-yazi\)/su);

  assert.ok(contrastRatio(tokenValue(light, 'kursun'), tokenValue(light, 'kagit')) >= 4.5, 'yardımcı metin beyaz panel yüzeyinde AA altında');
  assert.ok(contrastRatio(tokenValue(light, 'kirmizi-yazi'), tokenValue(light, 'kirmizi-acik')) >= 4.5, 'hata yardımcı metni hata yüzeyinde AA altında');
});
test('profilde pasif çalışma durumu okunabilir bir metinle gösterilir', () => {
  assert.match(profile, /editor\.acceptingWork\s*\?\s*'Yeni iş alıyor\.'\s*:\s*'Şu an yeni iş almıyor\.'/u);
  assert.match(profile, /className="profil-check"[\s\S]*Yeni iş alıyorum/u);
  assert.doesNotMatch(profileCss, /opacity\s*:/u, 'profil uygunluk metni opacity ile okunamaz hâle getirilmemeli');
  assert.match(profileCss, /\.profil-purpose>p\s*\{[^}]*color:\s*var\(--kursun\)/u);
});

test('kritik panel ve mobil aksiyonları 44px dokunma hedefini korur', () => {
  assert.match(css, /\.dg\s*\{[^}]*min-height:\s*46px/u);
  assert.match(css, /\.menu\s+a\s*\{[^}]*min-height:\s*50px/u);
  assert.match(css, /\.altmenu\s+button\s*,\s*\.altmenu\s+a\s*\{[^}]*min-height:\s*46px/u);
  assert.match(css, /\.geri\s*\{[^}]*min-height:\s*44px/u);
  assert.match(css, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.menu\s+a\s*\{[^}]*min-height:\s*56px/u);
});

test('tema davranışı açık ve koyu color-scheme ile eşleşir', () => {
  assert.match(css, /:root\s*\{[^}]*color-scheme:\s*light/u);
  assert.match(css, /:root\[data-theme\s*=\s*['"]dark['"]\]\s*\{[^}]*color-scheme:\s*dark/u);
});
