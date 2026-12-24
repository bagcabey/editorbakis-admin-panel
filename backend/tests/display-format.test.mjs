import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayText, genreName, momentText, money, roleName, stageName } from '../dist/app/panel/format.js';

test('panel ortak görüntü biçimlendiricisi İstanbul saat dilimi ve Türkçe tarih üretir', () => {
  assert.equal(dayText('2027-01-27'), '27 Ocak');
  assert.equal(dayText('2027-01-27', true), '27 Ocak 2027');
  assert.equal(momentText('2027-01-27T21:00:00.000Z'), '28 Ocak 00:00');
  assert.equal(money(125050), '1.250,50 TL');
});
test('panel enum biçimlendiricisi kullanıcıya kaynak kod yerine Türkçe etiket verir', () => {
  assert.equal(roleName('admin'), 'Yönetici');
  assert.equal(roleName('lead_editor'), 'Baş editör');
  assert.equal(genreName('roman'), 'Roman');
  assert.equal(stageName('on_degerlendirme'), 'Ön değerlendirme');
  assert.equal(stageName('bilinmeyen'), 'bilinmeyen');
});
