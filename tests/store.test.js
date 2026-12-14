'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const config = require('../config/default.json');
const { Store } = require('../src/store');

test('kayıt atomik yazılır ve günlük yedek oluşturulur', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-store-'));
  try {
    const file = path.join(dir, 'koy.json');
    const store = new Store(file, config);
    store.load();
    store.state.name = 'Deneme Köyü';
    store.saveNow();

    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(saved.name, 'Deneme Köyü');
    const backups = fs.readdirSync(path.join(dir, 'yedekler'));
    assert.equal(backups.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Windows kilit hatasında (EPERM) yeniden adlandırma yerine kopyalama ile kayıt korunur', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-store-'));
  const origRename = fs.renameSync;
  try {
    const file = path.join(dir, 'koy.json');
    const store = new Store(file, config);
    store.load();
    store.state.name = 'Kilitli Köy';

    fs.renameSync = () => {
      const err = new Error('operation not permitted');
      err.code = 'EPERM';
      throw err;
    };
    store.saveNow();

    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(saved.name, 'Kilitli Köy');
  } finally {
    fs.renameSync = origRename;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('kilit kısa sürerse kopyalamaya gerek kalmadan beklenip yeniden adlandırılır', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-store-'));
  const origRename = fs.renameSync;
  const origCopy = fs.copyFileSync;
  try {
    const file = path.join(dir, 'koy.json');
    const store = new Store(file, config, { retryDelaysMs: [5, 5, 5] });
    store.load();
    store.state.name = 'Bekleyen Köy';

    let calls = 0;
    fs.renameSync = (a, b) => {
      calls += 1;
      if (calls < 3) {
        const err = new Error('resource busy');
        err.code = 'EBUSY';
        throw err;
      }
      return origRename(a, b);
    };
    let copiedOver = false;
    fs.copyFileSync = (a, b) => {
      if (b === file) copiedOver = true;
      return origCopy(a, b);
    };
    const t0 = Date.now();
    store.saveNow();

    assert.equal(calls, 3);
    assert.equal(copiedOver, false);
    assert.ok(Date.now() - t0 >= 9, 'denemeler arasında beklenmeli');
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).name, 'Bekleyen Köy');
  } finally {
    fs.renameSync = origRename;
    fs.copyFileSync = origCopy;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('kapanışta kayıt başarısız olursa oyun hata fırlatmadan durur ve önceki kayıt kalır', () => {
  const { Game } = require('../src/game');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-store-'));
  const origRename = fs.renameSync;
  const origCopy = fs.copyFileSync;
  try {
    const file = path.join(dir, 'koy.json');
    const store = new Store(file, config, { retryDelaysMs: [] });
    const errors = [];
    const game = new Game({ config, store, broadcast() {}, logger: { log() {}, warn() {}, error: (...a) => errors.push(a.join(' ')) } });
    game.state.name = 'İlk Kayıt';
    store.saveNow();

    game.state.name = 'Kaydedilemeyen';
    const locked = () => {
      const err = new Error('operation not permitted');
      err.code = 'EPERM';
      throw err;
    };
    fs.renameSync = locked;
    fs.copyFileSync = locked;
    assert.doesNotThrow(() => game.stop());
    assert.equal(errors.length, 1);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).name, 'İlk Kayıt');
  } finally {
    fs.renameSync = origRename;
    fs.copyFileSync = origCopy;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ana kayıt bozuksa en son sağlam yedek açılır', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-store-'));
  const file = path.join(dir, 'koy.json');
  fs.mkdirSync(path.join(dir, 'yedekler'));
  const old = new Store(file, config).load();
  old.name = 'Eski Yedek';
  fs.writeFileSync(path.join(dir, 'yedekler', 'koy-2026-12-01.json'), JSON.stringify(old));
  old.name = 'Son Yedek';
  fs.writeFileSync(path.join(dir, 'yedekler', 'koy-2026-12-02.json'), JSON.stringify(old));
  fs.writeFileSync(path.join(dir, 'yedekler', 'koy-2026-12-03.json'), '{ bozuk');
  // Başka bir kayıt dosyasının yedeği karıştırılmaz.
  fs.writeFileSync(path.join(dir, 'yedekler', 'gelistirme-2026-12-09.json'), JSON.stringify({ ...old, name: 'Test Köyü' }));
  fs.writeFileSync(file, '{"name": "yarım');
  const origError = console.error;
  console.error = () => {};
  try {
    const state = new Store(file, config).load();
    assert.equal(state.name, 'Son Yedek');
  } finally {
    console.error = origError;
  }
  assert.ok(fs.readdirSync(dir).some((f) => f.startsWith('koy.json.bozuk-')), 'bozuk dosya ayrıca saklanır');
});

test('günlük yedek açılan dosyanın adıyla alınır (test dosyası gerçek köyün yedeğini ezmez)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-store-'));
  const store = new Store(path.join(dir, 'gelistirme.json'), config);
  store.load();
  store.saveNow();
  const backups = fs.readdirSync(path.join(dir, 'yedekler'));
  assert.equal(backups.length, 1);
  assert.match(backups[0], /^gelistirme-\d{4}-\d{2}-\d{2}\.json$/);
});

test('otomatik hafta kapanışı: oyun Pazar akşamı kapalı olsa da Pazartesi açılınca gecikmeli yapılır', () => {
  const { Game } = require('../src/game');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-store-'));
  const cfg = { ...config, weeklyClose: { enabled: true, dayOfWeek: 0, hour: 21 } };
  const store = new Store(path.join(dir, 'koy.json'), cfg);
  const game = new Game({ config: cfg, store, broadcast() {}, logger: { log() {}, warn() {}, error() {} } });
  try {
    // Hafta Pazartesi 7 Aralık 2026'da başladı; yayıncı Pazar 20:30'da kapattı.
    game.state.week.startedAt = new Date(2026, 11, 7, 10, 0).getTime();
    game.autoCloseWeek(new Date(2026, 11, 13, 20, 30));
    assert.equal(game.state.week.number, 1, 'saat gelmeden kapanmaz');
    // Pazartesi açıldı: gecikmiş kapanış yapılır.
    game.autoCloseWeek(new Date(2026, 11, 14, 9, 0));
    assert.equal(game.state.week.number, 2);
    // Aynı gün tekrar denenince ikinci kez kapanmaz.
    game.autoCloseWeek(new Date(2026, 11, 14, 9, 1));
    game.autoCloseWeek(new Date(2026, 11, 16, 12, 0));
    assert.equal(game.state.week.number, 2);
    // Sonraki Pazar 21:00 geçince kapanır.
    game.autoCloseWeek(new Date(2026, 11, 20, 21, 5));
    assert.equal(game.state.week.number, 3);
  } finally {
    clearTimeout(store.timer);
  }
});
