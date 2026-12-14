'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../config/default.json');
const v = require('../src/village');

const T0 = 1_700_000_000_000;

function fresh() {
  return v.createState(config, T0);
}

test('yorum yazan köylü olarak katılır, ikinci yorumda tekrar katılmaz', () => {
  const s = fresh();
  const e1 = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: 'selam' }, T0);
  const e2 = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: 'naber' }, T0 + 1);
  assert.equal(e1.filter((e) => e.type === 'villager_join').length, 1);
  assert.equal(e2.filter((e) => e.type === 'villager_join').length, 0);
  assert.equal(Object.keys(s.villagers).length, 1);
});

test('yorum, köylünün başında gösterilmek üzere kısaltılmış olarak döner', () => {
  const s = fresh();
  const e = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: 'x'.repeat(100) }, T0);
  const say = e.find((x) => x.type === 'say');
  assert.equal(say.uid, 'ali');
  assert.ok(Array.from(say.text).length <= 40);
});

test('katılım kelimesi tanımlıysa sadece o kelimeyle katılınır', () => {
  const cfg = { ...config, chat: { ...config.chat, joinKeywords: ['KÖY'] } };
  const s = v.createState(cfg, T0);
  v.handleChat(s, cfg, { uid: 'a', nick: 'A', text: 'merhaba' }, T0);
  assert.equal(Object.keys(s.villagers).length, 0);
  v.handleChat(s, cfg, { uid: 'a', nick: 'A', text: 'köy' }, T0);
  assert.equal(Object.keys(s.villagers).length, 1);
});

test('hediye değeri kademeyi belirler', () => {
  assert.equal(v.pickTier(config, 1).id, 'kucuk');
  assert.equal(v.pickTier(config, 9).id, 'kucuk');
  assert.equal(v.pickTier(config, 10).id, 'orta');
  assert.equal(v.pickTier(config, 99).id, 'orta');
  assert.equal(v.pickTier(config, 100).id, 'buyuk');
  assert.equal(v.pickTier(config, 0), null);
});

test('orta hediye ev yapar, ilk büyük hediye merkeze meydan kurar', () => {
  const s = fresh();
  const e = v.handleGift(s, config, { uid: 'ayse', nick: 'Ayşe', diamonds: 30 }, T0);
  const b = e.find((x) => x.type === 'building');
  assert.equal(b.building.type, 'ev');
  assert.equal(b.building.ownerNick, 'Ayşe');
  assert.ok(e.some((x) => x.type === 'milestone' && x.id === 'ilk_ev'));

  const e2 = v.handleGift(s, config, { uid: 'can', nick: 'Can', diamonds: 500 }, T0);
  const m = e2.find((x) => x.type === 'building').building;
  assert.equal(m.type, 'meydan');
  assert.deepEqual([m.x, m.y], [Math.floor(config.village.gridWidth / 2), Math.floor(config.village.gridHeight / 2)]);

  const e3 = v.handleGift(s, config, { uid: 'can', nick: 'Can', diamonds: 500 }, T0);
  assert.notEqual(e3.find((x) => x.type === 'building').building.type, 'meydan');
});

test('küçük hediyeler ızgarada yer kaplamaz, süsleme sayısı sınırlıdır', () => {
  const s = fresh();
  for (let i = 0; i < 500; i++) v.handleGift(s, config, { uid: `u${i}`, nick: `U${i}`, diamonds: 1 }, T0);
  assert.equal(s.buildings.length, 0);
  assert.equal(s.decor.length, config.village.maxDecor);
  for (const d of s.decor) assert.ok(d.fx >= 0 && d.fx < 1 && d.fy >= 0 && d.fy < 1);
});

test('iki bina aynı kareye konmaz, köy dolunca büyür', () => {
  const s = fresh();
  const start = config.village.gridWidth * config.village.gridHeight;
  let grew = 0;
  for (let i = 0; i < start + 50; i++) {
    const e = v.handleGift(s, config, { uid: `u${i}`, nick: `U${i}`, diamonds: 20 }, T0);
    if (e.some((x) => x.type === 'grow')) grew++;
  }
  assert.ok(grew >= 1);
  assert.ok(s.grid.width > config.village.gridWidth);
  const keys = new Set(s.buildings.map((b) => `${b.x},${b.y}`));
  assert.equal(keys.size, s.buildings.length);
  for (const b of s.buildings) {
    assert.ok(b.x >= 0 && b.x < s.grid.width);
    assert.ok(b.y >= 0 && b.y < s.grid.height);
  }
});

test('en büyük boyuta gelince hata vermez, grid_full olayı döner', () => {
  const s = fresh();
  const max = config.village.maxGridWidth * config.village.maxGridHeight;
  let full = 0;
  for (let i = 0; i < max + 5; i++) {
    // Farklı izleyiciler: aynı kişinin hediyesi yeni ev yerine evini büyütür.
    const e = v.handleGift(s, config, { uid: `x${i}`, nick: 'X', diamonds: 20 }, T0);
    if (e.some((x) => x.type === 'grid_full')) full++;
  }
  assert.ok(full >= 5);
  assert.equal(s.grid.width, config.village.maxGridWidth);
  assert.ok(s.buildings.length <= max);
});

test('100 ev olunca düğün başlar ve süre bitince kapanır', () => {
  const s = fresh();
  let started = false;
  for (let i = 0; i < 400 && !started; i++) {
    const e = v.handleGift(s, config, { uid: `u${i}`, nick: `U${i}`, diamonds: 20 }, T0);
    started = e.some((x) => x.type === 'dugun_start');
  }
  assert.ok(started);
  assert.equal(s.buildings.filter((b) => b.type === 'ev').length, 100);
  assert.ok(s.dugun.active);
  assert.deepEqual(v.tick(s, T0 + 1000), []);
  const end = v.tick(s, T0 + config.dugun.durationSeconds * 1000);
  assert.equal(end[0].type, 'dugun_end');
  assert.equal(s.dugun.active, false);
});

test('beğeniler ekini büyütür ve hasat getirir', () => {
  const s = fresh();
  const per = config.likes.likesPerCropStep * config.likes.cropStepsPerHarvest;
  const e = v.handleLike(s, config, { uid: 'a', count: per + 10 }, T0);
  assert.ok(e.some((x) => x.type === 'harvest'));
  assert.equal(s.likes.harvests, 1);
  assert.ok(v.snapshot(s, config).crop > 0);
});

test('hafta kapanınca en büyük destekçi muhtar olur ve köyün adını değiştirebilir', () => {
  const s = fresh();
  v.handleGift(s, config, { uid: 'a', nick: 'Ahmet', diamonds: 50 }, T0);
  v.handleGift(s, config, { uid: 'b', nick: 'Burcu', diamonds: 30 }, T0);
  v.handleGift(s, config, { uid: 'b', nick: 'Burcu', diamonds: 30 }, T0);
  const e = v.closeWeek(s, T0);
  assert.equal(e[0].type, 'muhtar');
  assert.equal(s.muhtar.uid, 'b');
  assert.equal(s.week.number, 2);
  assert.deepEqual(s.week.supporters, {});

  v.handleChat(s, config, { uid: 'a', nick: 'Ahmet', text: '!isim Ahmetköy' }, T0);
  assert.equal(s.name, config.village.defaultName);
  const r = v.handleChat(s, config, { uid: 'b', nick: 'Burcu', text: '!isim Burcuköy' }, T0);
  assert.equal(s.name, 'Burcuköy');
  assert.equal(r.find((x) => x.type === 'rename').name, 'Burcuköy');
});

test('kullanıcı adları temizlenir ve kısaltılır', () => {
  assert.equal(v.cleanName('  Ali‮  Veli  '), 'Ali Veli');
  assert.equal(Array.from(v.cleanName('a'.repeat(50))).length, 20);
  assert.equal(v.cleanName(null), '');
});

test('uzun süre görünmeyen köylüler ekrandan çıkar, binaları kalır', () => {
  const s = fresh();
  v.handleGift(s, config, { uid: 'a', nick: 'A', diamonds: 20 }, T0);
  const later = T0 + (config.village.villagerTimeoutMinutes + 1) * 60 * 1000;
  assert.deepEqual(v.pruneVillagers(s, config, later), ['a']);
  assert.equal(s.buildings.length, 1);
});

test('eksik kayıt dosyası güncel şemaya tamamlanır', () => {
  const s = v.migrate({ name: 'Eski Köy', buildings: [] }, config, T0);
  assert.equal(s.name, 'Eski Köy');
  assert.equal(s.likes.total, 0);
  assert.equal(s.week.number, 1);
});

test('görünüm ayarları doğrulanır, kayıtta saklanır ve döngü saati ilerler', () => {
  const s = fresh();
  assert.equal(s.view.timeMode, 'auto');
  v.setView(s, { timeMode: 'fixed', hour: 22, nightDarkness: 5, effects: { clouds: false } }, T0);
  assert.equal(s.view.hour, 22);
  assert.equal(s.view.nightDarkness, 1);
  assert.equal(s.view.effects.clouds, false);
  assert.equal(s.view.effects.smoke, true);
  assert.equal(v.viewHours(s.view, T0), 22);
  assert.throws(() => v.setView(s, { timeMode: 'gece' }));

  // Döngü sabit saatten devam eder: 24 dakikalık günde 6 dakika = 6 saat.
  v.setView(s, { timeMode: 'cycle', cycleMinutes: 24 }, T0);
  assert.equal(v.viewHours(s.view, T0), 22);
  assert.equal(Math.round(v.viewHours(s.view, T0 + 6 * 60000)), 4);

  const migrated = v.migrate({ ...s, view: { timeMode: 'fixed' } }, config, T0);
  assert.equal(migrated.view.timeMode, 'fixed');
  assert.equal(migrated.view.effects.fireflies, true);
  assert.equal(v.snapshot(migrated, config).view.timeMode, 'fixed');
});

test('evi olan tekrar orta hediye gönderirse evi büyür; en üst seviyeden sonra yeni ev yapılır', () => {
  const s = fresh();
  const gift = () => v.handleGift(s, config, { uid: 'ayse', nick: 'Ayşe', diamonds: 30 }, T0);
  gift();
  const up = gift().find((e) => e.type === 'upgrade');
  assert.equal(up.level, 2);
  gift();
  assert.equal(s.buildings.length, 1);
  assert.equal(s.buildings[0].level, 3);
  assert.equal(v.houseCount(s), 3);
  const e = gift();
  assert.ok(e.some((x) => x.type === 'building'));
  assert.equal(s.buildings.length, 2);
  assert.equal(v.snapshot(s, config).houses, 4);
});

test('!evim yazan, kendi evini görür; evi yoksa bilgi olayı döner', () => {
  const s = fresh();
  const none = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!evim' }, T0);
  assert.ok(none.some((e) => e.type === 'home_none' && e.uid === 'ali'));
  v.handleGift(s, config, { uid: 'ali', nick: 'Ali', diamonds: 30 }, T0);
  const home = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!Evim' }, T0).find((e) => e.type === 'home');
  assert.equal(home.buildingId, s.buildings[0].id);
});

test('haftalık ortak görev beğenilerle dolar, ödül binası bir kez verilir ve hafta kapanınca sıfırlanır', () => {
  const s = fresh();
  const target = config.weeklyGoal.likes;
  const e = v.handleLike(s, config, { uid: 'a', nick: 'A', count: target }, T0);
  const done = e.find((x) => x.type === 'goal_complete');
  assert.equal(done.building.type, 'degirmen');
  assert.equal(done.building.owner, '__koy');
  assert.ok(v.snapshot(s, config).goal.done);
  const again = v.handleLike(s, config, { uid: 'a', nick: 'A', count: target }, T0);
  assert.ok(!again.some((x) => x.type === 'goal_complete'));
  v.closeWeek(s, T0);
  const g = v.snapshot(s, config).goal;
  assert.equal(g.done, false);
  assert.equal(g.current, 0);
  assert.equal(g.reward, 'okul');
});

test('yayın özeti yorum, beğeni, hediye ve en büyük destekçileri sayar', () => {
  const s = fresh();
  v.startSession(s, T0);
  v.handleChat(s, config, { uid: 'a', nick: 'A', text: 'selam' }, T0);
  v.handleLike(s, config, { uid: 'a', nick: 'A', count: 40 }, T0);
  v.handleGift(s, config, { uid: 'b', nick: 'B', diamonds: 30 }, T0);
  v.handleGift(s, config, { uid: 'c', nick: 'C', diamonds: 1 }, T0);
  const sum = v.sessionSummary(s, T0 + 30 * 60000);
  assert.equal(sum.minutes, 30);
  assert.equal(sum.comments, 1);
  assert.equal(sum.likes, 40);
  assert.equal(sum.gifts, 2);
  assert.equal(sum.diamonds, 31);
  assert.equal(sum.buildings, 1);
  assert.equal(sum.joined, 3);
  assert.equal(sum.top[0].nick, 'B');
});

test('!kadın / !erkek görünümü değiştirir, numara modeli seçer, profil kalıcıdır', () => {
  const s = fresh();
  const e = v.handleChat(s, config, { uid: 'ayse', nick: 'Ayşe', text: '!Kadın 4' }, T0);
  const look = e.find((x) => x.type === 'look');
  assert.equal(look.gender, 'k');
  assert.equal(look.model, 4);
  assert.deepEqual(v.snapshot(s, config).villagers.find((x) => x.uid === 'ayse'), { uid: 'ayse', nick: 'Ayşe', gender: 'k', model: 4 });
  v.handleChat(s, config, { uid: 'ayse', nick: 'Ayşe', text: '!erkek 99' }, T0);
  const p = s.profiles.ayse;
  assert.equal(p.gender, 'e');
  assert.ok(p.model >= 1 && p.model <= v.LOOKS.e.length);
  // Köylü ekrandan çıkıp dönse de görünüm korunur.
  v.pruneVillagers(s, config, T0 + 10 * 24 * 3600 * 1000);
  v.handleChat(s, config, { uid: 'ayse', nick: 'Ayşe', text: 'selam' }, T0 + 10 * 24 * 3600 * 1000);
  assert.equal(v.snapshot(s, config).villagers[0].gender, 'e');
  v.setLook(s, { uid: 'ayse', nick: 'Ayşe', gender: null }, T0);
  assert.equal(s.profiles.ayse, undefined);
});

test('yayıncı ödeme olmadan ev verir ve büyütür; destekçi tablosuna elmas eklenmez', () => {
  const s = fresh();
  const e = v.giveHouse(s, config, { uid: 'ali', nick: 'Ali' }, T0);
  const b = e.find((x) => x.type === 'building').building;
  assert.equal(b.type, 'ev');
  assert.equal(b.free, true);
  assert.equal(Object.keys(s.week.supporters).length, 0);
  assert.equal(v.giveHouse(s, config, { uid: 'ali', nick: 'Ali', upgrade: true }, T0).find((x) => x.type === 'upgrade').level, 2);
  v.giveHouse(s, config, { uid: 'ali', nick: 'Ali', upgrade: true }, T0);
  assert.ok(v.giveHouse(s, config, { uid: 'ali', nick: 'Ali', upgrade: true }, T0).some((x) => x.type === 'house_max'));
  // Evi olmayana "büyüt" denirse yeni ev verilir.
  assert.ok(v.giveHouse(s, config, { uid: 'veli', nick: 'Veli', upgrade: true }, T0).some((x) => x.type === 'building'));
  assert.equal(v.houseCount(s), 4);
});

test('!ben yazan köylüyü bulmak için find olayı döner', () => {
  const s = fresh();
  const e = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!ben' }, T0);
  assert.ok(e.some((x) => x.type === 'find' && x.uid === 'ali'));
  assert.ok(s.villagers.ali);
});

test('katılım kelimesi varken !ben yazan yeni köylü için villager_join ve oturum sayacı işlenir', () => {
  const cfg = { ...config, chat: { ...config.chat, joinKeywords: ['KÖY'] } };
  const s = v.createState(cfg, T0);
  const e = v.handleChat(s, cfg, { uid: 'veli', nick: 'Veli', text: '!ben' }, T0);
  assert.ok(e.some((x) => x.type === 'villager_join' && x.uid === 'veli'));
  assert.ok(e.some((x) => x.type === 'find' && x.uid === 'veli'));
  assert.equal(s.session.joined, 1);
});

test('!isim komutu uid başındaki/sonundaki boşluklara rağmen muhtarı tanır', () => {
  const s = fresh();
  v.handleGift(s, config, { uid: 'b', nick: 'Burcu', diamonds: 50 }, T0);
  v.closeWeek(s, T0);
  const e = v.handleChat(s, config, { uid: ' b ', nick: 'Burcu', text: '!isim Yeniad' }, T0);
  assert.equal(s.name, 'Yeniad');
  assert.equal(e.find((x) => x.type === 'rename').name, 'Yeniad');
});

test('çok yüksek beğeni sayısı hızlı hesaplanır ve sıfır adım ayarında kilitlenmez', () => {
  const s = fresh();
  const perHarvest = config.likes.likesPerCropStep * config.likes.cropStepsPerHarvest;
  const e = v.handleLike(s, config, { uid: 'a', count: perHarvest * 50 + 25 }, T0);
  assert.equal(s.likes.harvests, 50);
  assert.equal(e.filter((x) => x.type === 'harvest').length, 1);

  const badCfg = { ...config, likes: { likesPerCropStep: 0, cropStepsPerHarvest: 20 } };
  const s2 = v.createState(badCfg, T0);
  const e2 = v.handleLike(s2, badCfg, { uid: 'a', count: 500 }, T0);
  assert.equal(e2.find((x) => x.type === 'crop').progress, 0);
});

test('önceki yayında evi olan izleyici yeni yayında ilk yorumda bir kez karşılanır', () => {
  const s = fresh();
  v.handleGift(s, config, { uid: 'ayse', nick: 'Ayşe', diamonds: 30 }, T0);
  v.handleGift(s, config, { uid: 'ayse', nick: 'Ayşe', diamonds: 30 }, T0 + 100);
  // Aynı yayında hemen yazınca "geri döndü" bildirimi çıkmamalı.
  const same = v.handleChat(s, config, { uid: 'ayse', nick: 'Ayşe', text: 'selam' }, T0 + 200);
  assert.ok(!same.some((e) => e.type === 'welcome_back'));

  // Yeni yayın oturumu başlayınca ilk yorumda bir kez karşılanır.
  v.startSession(s, T0 + 3600 * 1000);
  const first = v.handleChat(s, config, { uid: 'ayse', nick: 'Ayşe', text: 'merhaba' }, T0 + 3600 * 1000 + 10);
  const wb = first.find((e) => e.type === 'welcome_back');
  assert.ok(wb);
  assert.equal(wb.buildingType, 'ev');
  assert.equal(wb.level, 2);

  // Aynı oturumdaki ikinci yorumda tekrar karşılanmaz.
  const second = v.handleChat(s, config, { uid: 'ayse', nick: 'Ayşe', text: 'nasılsınız' }, T0 + 3600 * 1000 + 20);
  assert.ok(!second.some((e) => e.type === 'welcome_back'));

  // Eski kayıttan (welcomed alanı olmayan) geçişte dizi tamamlanır.
  const migrated = v.migrate({ ...s, session: { startedAt: T0 } }, config, T0);
  assert.deepEqual(migrated.session.welcomed, []);
});

test('!çatı komutu evi olanın çatı rengini değiştirir, evi olmayana bilgi döner', () => {
  const s = fresh();
  const none = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!çatı mavi' }, T0);
  assert.ok(none.some((e) => e.type === 'roof_none' && e.uid === 'ali'));

  v.handleGift(s, config, { uid: 'ali', nick: 'Ali', diamonds: 30 }, T0);
  const help = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!çatı' }, T0);
  assert.ok(help.some((e) => e.type === 'roof_help' && e.colors.length > 0));

  const painted = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!çatı mavi' }, T0);
  const roofEv = painted.find((e) => e.type === 'roof');
  assert.equal(roofEv.color, 'mavi');
  assert.equal(s.buildings[0].roofColor, v.ROOF_COLORS.mavi.hex);

  const reset = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!cati varsayılan' }, T0);
  assert.equal(reset.find((e) => e.type === 'roof').hex, null);
  assert.equal(s.buildings[0].roofColor, undefined);
});

test('büyük harfli ve ASCII yazılan Türkçe komutlar tanınır, metin ve köy adı korunur', () => {
  const s = fresh();
  v.handleGift(s, config, { uid: 'ali', nick: 'Ali', diamonds: 50 }, T0);
  v.closeWeek(s, T0);

  // !CATI mor
  const cati = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!CATI mor' }, T0);
  assert.equal(cati.find((e) => e.type === 'roof').color, 'mor');
  assert.equal(s.buildings[0].roofColor, v.ROOF_COLORS.mor.hex);
  assert.equal(cati.find((e) => e.type === 'say').text, '!CATI mor');

  // !çatı SARI ve !cati sari aynı rengi verir
  const sari1 = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!çatı SARI' }, T0);
  assert.equal(sari1.find((e) => e.type === 'roof').color, 'sari');
  const sari2 = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!cati sari' }, T0);
  assert.equal(sari2.find((e) => e.type === 'roof').color, 'sari');

  // !EVIM
  const evim = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!EVIM' }, T0);
  assert.equal(evim.find((e) => e.type === 'home').buildingId, s.buildings[0].id);

  // !NEREDEYIM
  const neredeyim = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!NEREDEYIM' }, T0);
  assert.equal(neredeyim.find((e) => e.type === 'find').uid, 'ali');

  // !ISIM Yeni Ad (muhtar olarak) — köy adının Türkçe harfleri ve büyük/küçük biçimi korunur
  const isim = v.handleChat(s, config, { uid: 'ali', nick: 'Ali', text: '!ISIM Çiçekli Köy' }, T0);
  assert.equal(isim.find((e) => e.type === 'rename').name, 'Çiçekli Köy');
  assert.equal(s.name, 'Çiçekli Köy');

  // !KADIN 2 ve !Kız
  const kadin = v.handleChat(s, config, { uid: 'ayse', nick: 'Ayşe', text: '!KADIN 2' }, T0);
  assert.equal(kadin.find((e) => e.type === 'look').gender, 'k');
  assert.equal(kadin.find((e) => e.type === 'look').model, 2);

  const kiz = v.handleChat(s, config, { uid: 'zeynep', nick: 'Zeynep', text: '!Kız' }, T0);
  assert.equal(kiz.find((e) => e.type === 'look').gender, 'k');

  // joinKeywords de büyük/ASCII farkını tolere eder
  const cfg = { ...config, chat: { ...config.chat, joinKeywords: ['KÖY'] } };
  const s2 = v.createState(cfg, T0);
  v.handleChat(s2, cfg, { uid: 'can', nick: 'Can', text: 'KOY selam' }, T0);
  assert.ok(s2.villagers.can);
});

test('panelden istenen yapı veya süs yaptırılır, sıralamaya elmas eklenmez ve sayılar doğru raporlanır', () => {
  const s = fresh();
  const e1 = v.giveBuilding(s, config, { uid: 'bot1', nick: 'Bot 1', type: 'kahvehane' }, T0);
  assert.equal(e1.find((e) => e.type === 'building').building.type, 'kahvehane');
  assert.equal(e1.find((e) => e.type === 'building').free, true);

  v.giveBuilding(s, config, { uid: 'bot1', nick: 'Bot 1', type: 'kopru' }, T0);
  v.giveBuilding(s, config, { uid: 'bot2', nick: 'Bot 2', type: 'dugun_salonu' }, T0);
  v.giveBuilding(s, config, { uid: 'bot2', nick: 'Bot 2', type: 'meydan' }, T0);
  // Tekil yapı (meydan) ikinci kez yapılmaz.
  const dup = v.giveBuilding(s, config, { uid: 'bot1', nick: 'Bot 1', type: 'meydan' }, T0);
  assert.ok(dup.some((e) => e.type === 'building_unique' && e.buildingType === 'meydan'));

  // Süsleme ızgarada yer kaplamaz, decor katmanına eklenir.
  const dec = v.giveBuilding(s, config, { uid: 'bot1', nick: 'Bot 1', type: 'tavuk' }, T0);
  assert.equal(dec.find((e) => e.type === 'decor').decor.type, 'tavuk');

  // Haftalık destekçi tablosuna ve elmas toplamına ekleme yapılmaz.
  assert.equal(Object.keys(s.week.supporters).length, 0);
  assert.equal(s.totals.diamonds, 0);
  assert.equal(s.totals.gifts, 0);

  // Snapshot içindeki counts her yapının sayısını doğru verir.
  const snap = v.snapshot(s, config);
  assert.equal(snap.counts.kahvehane, 1);
  assert.equal(snap.counts.kopru, 1);
  assert.equal(snap.counts.dugun_salonu, 1);
  assert.equal(snap.counts.meydan, 1);
  assert.equal(snap.counts.tavuk, 1);
  assert.equal(snap.counts.firin, 0);

  // Geçersiz tür hata verir.
  assert.throws(() => v.giveBuilding(s, config, { uid: 'bot1', nick: 'Bot 1', type: 'uzay_ussu' }, T0));

  // Köy adına ("__koy") yapılan yapıda ekranda "Köy" adlı köylü oluşturulmaz.
  const koyEv = v.giveBuilding(s, config, { uid: '__koy', nick: 'Köy', type: 'firin' }, T0);
  const koyBina = koyEv.find((e) => e.type === 'building').building;
  assert.equal(koyBina.owner, '__koy');
  assert.equal(koyBina.ownerNick, 'Köy');
  assert.equal(s.villagers.__koy, undefined);
  assert.ok(!koyEv.some((e) => e.type === 'villager_join'));
  assert.equal(v.snapshot(s, config).counts.firin, 1);
});

test('bozuk sayı (Infinity, NaN, eksi) gelen beğeni ve hediye köy kaydını bozmaz', () => {
  const s = fresh();
  for (const count of [Infinity, -Infinity, NaN, -5, 'abc', null, 1e308]) {
    v.handleLike(s, config, { uid: 'a', count }, T0);
    v.handleGift(s, config, { uid: 'a', nick: 'A', diamonds: count }, T0);
  }
  const saved = JSON.parse(JSON.stringify(s));
  for (const k of ['total', 'carry', 'cropSteps', 'harvests']) assert.ok(Number.isFinite(saved.likes[k]), `likes.${k}`);
  assert.ok(Number.isFinite(saved.totals.diamonds));
  assert.ok(saved.likes.total <= 100000, 'tek beğeni olayına üst sınır');
});

test('elle bozulmuş kayıt (null liste, null sayı) açılışta çökmez, sağlam değerle açılır', () => {
  const broken = {
    ...fresh(), buildings: null, villagers: null, decor: 'yok', milestonesReached: null, muhtarHistory: null,
    likes: { total: null, carry: null, cropSteps: 2, harvests: 'x' }, totals: null, week: { number: null, supporters: null },
    session: { supporters: null, welcomed: null }, profiles: null, grid: { width: null, height: 30 },
  };
  const s = v.migrate(JSON.parse(JSON.stringify(broken)), config, T0);
  assert.deepEqual(s.buildings, []);
  assert.deepEqual(s.villagers, {});
  assert.deepEqual(s.decor, []);
  assert.equal(s.likes.total, 0);
  assert.equal(s.likes.cropSteps, 2);
  assert.equal(s.week.number, 1);
  assert.deepEqual(s.week.supporters, {});
  assert.equal(s.grid.width, config.village.gridWidth);
  assert.equal(s.grid.height, 30);
  // Bozuk kayıtla oyun oynanabilir.
  v.handleGift(s, config, { uid: 'a', nick: 'A', diamonds: 30 }, T0);
  v.handleLike(s, config, { uid: 'a', count: 10 }, T0);
  assert.ok(v.snapshot(s, config));
});

test('köy tamamen doluyken ortak görev bitse de ödül yanmaz; yer açılınca kurulur', () => {
  const s = fresh();
  const c = config.village;
  s.grid = { width: c.maxGridWidth, height: c.maxGridHeight };
  let id = 1;
  for (let x = 0; x < s.grid.width; x++) {
    for (let y = 0; y < s.grid.height; y++) s.buildings.push({ id: id++, type: 'ev', level: 1, x, y, owner: 'o', ownerNick: 'O', createdAt: T0 });
  }
  const target = config.weeklyGoal.likes;
  const e = v.handleLike(s, config, { uid: 'a', count: target }, T0);
  assert.ok(!e.some((x) => x.type === 'goal_complete'));
  assert.equal(s.goal.completed, 0);
  assert.notEqual(s.goal.doneWeek, s.week.number);
  // Her beğenide "boş arsa yok" bildirimi çıkmaz.
  assert.ok(!v.handleLike(s, config, { uid: 'a', count: 5 }, T0).some((x) => x.type === 'grid_full'));
  // Bir arsa boşalınca ödül kurulur.
  s.buildings.pop();
  const e2 = v.handleLike(s, config, { uid: 'a', count: 1 }, T0);
  assert.ok(e2.some((x) => x.type === 'goal_complete'));
  assert.equal(s.goal.completed, 1);
});

test('yeni TikTok yayın odasında ya da 12 saat aradan sonra yayın sayaçları kendiliğinden sıfırlanır', () => {
  const s = fresh();
  assert.deepEqual(v.autoSession(s, { roomId: '111' }, T0), []);
  assert.equal(s.session.roomId, '111');
  s.session.comments = 5;
  // Aynı odaya yeniden bağlanmak (internet gidip gelince) sıfırlamaz.
  assert.deepEqual(v.autoSession(s, { roomId: '111' }, T0 + 1000), []);
  assert.equal(s.session.comments, 5);
  // Yeni oda: yeni yayın.
  const e = v.autoSession(s, { roomId: '222' }, T0 + 2000);
  assert.equal(e[0].type, 'session_start');
  assert.equal(s.session.comments, 0);
  assert.equal(s.session.roomId, '222');
  // 12 saatten uzun sessizlik: yeni yayın.
  v.markSession(s, T0 + 3000);
  s.session.comments = 3;
  assert.deepEqual(v.autoSession(s, {}, T0 + 3000 + 11 * 3600 * 1000), []);
  assert.equal(v.autoSession(s, {}, T0 + 3000 + 13 * 3600 * 1000)[0].type, 'session_start');
  assert.equal(s.session.comments, 0);
  // Eski kayıtta lastAt yoksa yayının başladığı an sayılır.
  const old = JSON.parse(JSON.stringify(fresh()));
  delete old.session.lastAt;
  delete old.session.roomId;
  old.session.startedAt = T0 - 5 * 86400000;
  const m = v.migrate(old, config, T0);
  assert.equal(m.session.lastAt, T0 - 5 * 86400000);
  assert.equal(m.session.roomId, null);
});
