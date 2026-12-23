import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const css = await readFile(new URL('../src/app/globals.css', import.meta.url), 'utf8');

function relativeLuminance(hex) {
  const channels = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset + 1, offset + 3), 16) / 255);
  const linear = channels.map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return (0.2126 * linear[0]) + (0.7152 * linear[1]) + (0.0722 * linear[2]);
}

function contrastRatio(foreground, background) {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  return (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
}

test('erişilebilir yardımcı metin tokenları WCAG AA kontrastını korur', () => {
  assert.match(css, /--color-error-text:\s*#7f302c/);
  assert.match(css, /\.form-grid input::placeholder, \.form-grid textarea::placeholder, \.toolbar input::placeholder, \.work-filters input::placeholder \{ color: var\(--soft\); \}/);
  assert.match(css, /\.resource-state-error small \{ color: var\(--color-error-text\); \}/);

  assert.ok(contrastRatio('#665c68', '#ffffff') >= 4.5, 'placeholder metni beyaz kontrol yüzeyinde AA altında');
  assert.ok(contrastRatio('#7f302c', '#fae5e1') >= 4.5, 'hata yardımcı metni hata yüzeyinde AA altında');
});

test('pasif uygunluk durumu okunabilirliğini opacity ile düşürmez', () => {
  const inactiveRule = css.match(/\.availability-row\.is-inactive\s*\{([^}]*)\}/s)?.[1] ?? '';
  assert.doesNotMatch(inactiveRule, /opacity\s*:/, 'pasif uygunluk metni opacity ile okunamaz hâle getirilmemeli');
  assert.match(inactiveRule, /color:\s*var\(--soft\)/);
  assert.match(inactiveRule, /background:\s*var\(--paper\)/);
});

test('kritik mobil ve ikon aksiyonları 44px dokunma hedefini korur', () => {
  assert.match(css, /\.icon-button \{ width: 44px; height: 44px;/);
  assert.match(css, /\.mobile-menu-button \{[\s\S]*?min-height: 44px;/);
  assert.match(css, /\.resource-state-error \.state-retry \{[^}]*min-height: 44px/s);
  assert.match(css, /\.notification-actions \.link-button \{[\s\S]*?min-height: 44px;/);
  assert.match(css, /@media \(max-width: 520px\)[\s\S]*?\.notification-actions \.link-button \{ min-height: 44px;/);
});

test('tema davranışı açık ve koyu color-scheme ile eşleşir', () => {
  assert.match(css, /color-scheme:\s*light/);
  assert.match(css, /:root\[data-theme=['"]dark['"]\][\s\S]*color-scheme:\s*dark/);
});
