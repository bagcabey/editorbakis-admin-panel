import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { test } from 'node:test';

const assetPaths = [
  new URL('../public/brand/editor-bakis-logo.svg', import.meta.url),
  new URL('../public/brand/editor-bakis-mark.svg', import.meta.url),
];

test('Editör Bakış marka asset’leri gerçek ve erişilebilir SVG’dir', async () => {
  for (const assetPath of assetPaths) {
    await access(assetPath);
    const svg = await readFile(assetPath, 'utf8');
    assert.match(svg, /^<svg\s+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /viewBox="[^"]+"/);
    assert.match(svg, /role="img"/);
    assert.match(svg, /aria-labelledby="title desc"/);
    assert.match(svg, /<title id="title">Editör Bakış<\/title>/);
    assert.match(svg, /<desc id="desc">/);
    assert.match(svg, /#C8312B/);
    assert.match(svg, /#FFFFFF/);
  }
});

test('tam logo resmi marka viewBox ve renklerini taşır', async () => {
  const logo = await readFile(assetPaths[0], 'utf8');
  assert.match(logo, /viewBox="0 0 290 190"/);
  assert.match(logo, /#C8312B/);
  assert.match(logo, /#FFFFFF/);
});
