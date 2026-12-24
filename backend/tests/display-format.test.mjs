import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDate, formatDateRange, formatDateTime, labelEnum } from '../dist/app/display-format.js';

test('ortak görüntü biçimlendirici İstanbul saat dilimi ve Türkçe aralık üretir', () => {
  assert.equal(formatDate('2027-01-27'), '27 Oca 2027');
  assert.equal(formatDateRange('2027-01-27', '2027-01-28'), '27–28 Ocak 2027');
  assert.match(formatDateTime('2027-01-27T21:00:00.000Z'), /^28 Oca 2027/u);
});

test('ortak enum etiketi kullanıcıya kaynak kod göstermeden Türkçeleştirir', () => {
  assert.equal(labelEnum('pending'), 'Bekliyor');
  assert.equal(labelEnum('editorial.first_read'), 'İlk okuma');
  assert.equal(labelEnum('active: 1'), 'active: 1');
});
