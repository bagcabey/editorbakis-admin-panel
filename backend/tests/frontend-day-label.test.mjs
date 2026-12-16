import test from 'node:test';
import assert from 'node:assert/strict';
import { dayLabel } from '../dist/app/workspace-app.js';

test('dayLabel accepts date-only and ISO timestamp workshop dates', () => {
  const dateOnly = dayLabel('2026-12-16');
  const isoTimestamp = dayLabel('2026-12-16T12:00:00.000Z');

  assert.equal(dateOnly, isoTimestamp);
  assert.notEqual(dateOnly, 'Tarih belirtilmedi');
  assert.doesNotMatch(dateOnly, /Invalid Date/i);
});

test('dayLabel never throws or renders Invalid Date for malformed values', () => {
  assert.equal(dayLabel('not-a-date'), 'Tarih belirtilmedi');
  assert.equal(dayLabel(''), 'Tarih belirtilmedi');
  assert.equal(dayLabel(null), 'Tarih belirtilmedi');
  assert.equal(dayLabel(undefined), 'Tarih belirtilmedi');
});
