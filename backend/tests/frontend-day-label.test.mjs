import test from 'node:test';
import assert from 'node:assert/strict';
import { dayText } from '../dist/app/panel/format.js';

test('yeni panel dayText date-only ve ISO atölye tarihlerini kabul eder', () => {
  const dateOnly = dayText('2026-12-16');
  const isoTimestamp = dayText('2026-12-16T12:00:00.000Z');

  assert.equal(dateOnly, isoTimestamp);
  assert.notEqual(dateOnly, 'Tarih yok');
  assert.doesNotMatch(dateOnly, /Invalid Date/i);
});

test('yeni panel dayText geçersiz değerlerde güvenli boş tarih etiketi üretir', () => {
  assert.equal(dayText('not-a-date'), 'Tarih yok');
  assert.equal(dayText(''), 'Tarih yok');
  assert.equal(dayText(null), 'Tarih yok');
  assert.equal(dayText(undefined), 'Tarih yok');
});
