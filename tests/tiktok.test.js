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

// tiktok-live-connector 2.6 (tiktok-live-proto v3): kullanıcı adı `user.displayId`'de,
// yorum `content`'te, hediye bilgisi `gift.{type, diamondCount, name}` içinde gelir;
// `uniqueId` / `userId` alanı yoktur. Sayısal `id` ve boş alanlar varsayılan değerle gelir.
const v3User = (displayId, nickname) => ({ id: '7012345', displayId, nickname, uniqueId: undefined });

test('2.6 (v3) biçimindeki yorum: kimlik displayId, metin content', () => {
  const r = normalizeChat({ user: v3User('ikinci_hesap', 'İkinci'), content: 'selam' });
  assert.equal(r.uid, 'ikinci_hesap');
  assert.equal(r.nick, 'İkinci');
  assert.equal(r.text, 'selam');
});

test('2.6 (v3) biçiminde displayId yoksa sayısal id kullanılır', () => {
  const r = normalizeChat({ user: { id: '99', displayId: '', nickname: '' }, content: 'x' });
  assert.equal(r.uid, '99');
});

test('2.6 (v3) biçimindeki beğeni kullanıcıyı tanır', () => {
  const r = normalizeLike({ user: v3User('ikinci_hesap', 'İkinci'), count: 12 });
  assert.equal(r.uid, 'ikinci_hesap');
  assert.equal(r.count, 12);
});

test('2.6 (v3) seri hediye: gift.type = 1, seri bitmeden işlenmez', () => {
  const base = { user: v3User('can', 'Can'), gift: { type: 1, diamondCount: 1, name: 'Rose' } };
  assert.equal(normalizeGift({ ...base, repeatCount: 3, repeatEnd: 0 }), null);
  const done = normalizeGift({ ...base, repeatCount: 5, repeatEnd: 1 });
  assert.equal(done.uid, 'can');
  assert.equal(done.diamonds, 5);
  assert.equal(done.giftName, 'Rose');
});

test('2.6 (v3) seri olmayan hediye hemen işlenir', () => {
  const g = normalizeGift({
    user: v3User('deniz', 'Deniz'), repeatCount: 1, repeatEnd: 0,
    gift: { type: 2, diamondCount: 100, name: 'Büyük' },
  });
  assert.equal(g.diamonds, 100);
  assert.equal(g.giftName, 'Büyük');
});

const { EventEmitter } = require('node:events');
const { connectTikTok, loadLibrary, errorText } = require('../src/sources/tiktok');

function fakeLib() {
  const made = [];
  class TikTokLiveConnection extends EventEmitter {
    constructor(username, options) {
      super();
      this.username = username;
      this.options = options;
      made.push(this);
    }
    async connect() { return { roomId: '7777' }; }
    disconnect() {}
  }
  return { lib: { TikTokLiveConnection, WebcastEvent: { CHAT: 'chat', LIKE: 'like', GIFT: 'gift', STREAM_END: 'streamEnd' } }, made };
}

const quiet = { log() {}, warn() {}, error() {} };

test('bağlanınca eski (ilk paketteki) yorum ve hediyeler işlenmez: processInitialData kapalı', async () => {
  const { lib, made } = fakeLib();
  const rooms = [];
  const conn = await connectTikTok({ username: 'koy', game: { liveRoom: (r) => rooms.push(r) }, logger: quiet, loadLib: async () => lib, sessionId: 'gizli' });
  try {
    assert.equal(made[0].options.processInitialData, false);
    assert.equal(made[0].options.sessionId, 'gizli');
    assert.deepEqual(rooms, ['7777'], 'bağlanılan yayın odası oyuna bildirilir');
  } finally {
    conn.stop();
  }
});

test('TikTok hata nesnesi okunur yazılır, yayın bitince "Yayın sona erdi" durumu korunur', async () => {
  const { lib, made } = fakeLib();
  const states = [];
  let summary = 0;
  const conn = await connectTikTok({
    username: 'koy', game: { showSummary: () => summary++ }, logger: quiet, loadLib: async () => lib,
    onStatus: (s) => states.push(s),
  });
  try {
    made[0].emit('error', { info: 'Bağlantı hatası', exception: new Error('soket kapandı') });
    const err = states[states.length - 1].error;
    assert.ok(!err.includes('[object Object]'));
    assert.match(err, /soket kapandı/);
    made[0].emit('streamEnd', { action: 3 });
    made[0].emit('disconnected');
    const last = states[states.length - 1];
    assert.equal(last.state, 'ended');
    assert.match(last.detail, /Yayın sona erdi/);
    assert.equal(summary, 1);
  } finally {
    conn.stop();
  }
});

test('errorText farklı hata biçimlerini okunur metne çevirir', () => {
  assert.equal(errorText(new Error('a')), 'a');
  assert.equal(errorText('b'), 'b');
  assert.equal(errorText({ info: 'c', exception: { message: 'd' } }), 'c: d');
  assert.equal(errorText(null), 'bilinmeyen hata');
});

test('paket require ile açılamazsa (Node 22.9–22.11, ESM) import ile yüklenir', async () => {
  const esm = Object.assign(new Error('require() of ES Module'), { code: 'ERR_REQUIRE_ESM' });
  const lib = await loadLibrary('tiktok-live-connector', () => { throw esm; }, async () => ({ TikTokLiveConnection: class {} }));
  assert.ok(lib && lib.TikTokLiveConnection);
  const missing = Object.assign(new Error("Cannot find module 'tiktok-live-connector'"), { code: 'MODULE_NOT_FOUND' });
  assert.equal(await loadLibrary('tiktok-live-connector', () => { throw missing; }, async () => { throw new Error('yok'); }), null);
  // Gerçek paket bu Node sürümünde yüklenebiliyor.
  const real = await loadLibrary();
  if (real) assert.ok(real.TikTokLiveConnection);
});
