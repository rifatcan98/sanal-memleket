'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeChat, normalizeLike, normalizeGift } = require('../src/sources/tiktok');

test('1.x biçimindeki yorum ve beğeni tek biçime çevrilir', () => {
  assert.deepEqual(normalizeChat({ uniqueId: 'ali61', nickname: 'Ali', comment: 'selam' }), {
    uid: 'ali61', nick: 'Ali', text: 'selam',
  });
  assert.deepEqual(normalizeLike({ uniqueId: 'ali61', nickname: 'Ali', likeCount: 15 }), {
    uid: 'ali61', nick: 'Ali', count: 15,
  });
});

test('2.x biçimindeki (user nesneli) yorum tek biçime çevrilir', () => {
  const r = normalizeChat({ user: { uniqueId: 'ayse', nickname: 'Ayşe' }, comment: 'köy' });
  assert.equal(r.uid, 'ayse');
  assert.equal(r.nick, 'Ayşe');
  assert.equal(r.text, 'köy');
});

test('seri hediye, seri bitmeden işlenmez; bitince toplam değer gelir', () => {
  const base = { uniqueId: 'can', nickname: 'Can', giftType: 1, diamondCount: 1, giftName: 'Rose' };
  assert.equal(normalizeGift({ ...base, repeatCount: 3, repeatEnd: false }), null);
  const done = normalizeGift({ ...base, repeatCount: 7, repeatEnd: true });
  assert.equal(done.diamonds, 7);
  assert.equal(done.count, 7);
  assert.equal(done.giftName, 'Rose');
});

test('seri olmayan hediye hemen işlenir, 2.x giftDetails alanları okunur', () => {
  const g = normalizeGift({
    user: { uniqueId: 'deniz', nickname: 'Deniz' },
    repeatCount: 1,
    giftDetails: { giftType: 2, diamondCount: 100, giftName: 'Büyük' },
  });
  assert.equal(g.uid, 'deniz');
  assert.equal(g.diamonds, 100);
  assert.equal(g.giftName, 'Büyük');
});

test('boş ya da eksik TikTok olayları hata fırlatmaz', () => {
  assert.equal(normalizeChat(null).uid, '');
  assert.equal(normalizeLike(undefined).count, 1);
  assert.equal(normalizeGift(null).diamonds, 0);
});
