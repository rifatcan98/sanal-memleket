'use strict';

/**
 * Sanal Memleket oyun mantığı.
 *
 * Bu modül ağ, dosya veya zamanlayıcı kullanmaz: tüm fonksiyonlar bir durum
 * (state) nesnesini değiştirir ve ekranda gösterilecek olayların listesini
 * döndürür. Böylece TikTok bağlantısı olmadan da test edilebilir.
 */

const STATE_VERSION = 1;

const BUILDING_INFO = {
  agac:         { label: 'ağaç',         emoji: '🌳' },
  cit:          { label: 'çit',          emoji: '🪵' },
  tavuk:        { label: 'tavuk',        emoji: '🐔' },
  ev:           { label: 'ev',           emoji: '🏠' },
  cesme:        { label: 'çeşme',        emoji: '⛲' },
  firin:        { label: 'fırın',        emoji: '🍞' },
  kahvehane:    { label: 'kahvehane',    emoji: '☕' },
  meydan:       { label: 'köy meydanı',  emoji: '🏛️' },
  kopru:        { label: 'köprü',        emoji: '🌉' },
  dugun_salonu: { label: 'düğün salonu', emoji: '💒' },
  degirmen:     { label: 'yel değirmeni', emoji: '🌬️' },
  okul:         { label: 'köy okulu',    emoji: '🏫' },
  hamam:        { label: 'hamam',        emoji: '♨️' },
};

/** Izgarada yer kaplamadan süsleme katmanına eklenen türler. */
const DECOR_TYPES = new Set(['agac', 'cit', 'tavuk']);

/** Köylü modelleri: izleyici !kadın / !erkek (ve isterse numara) yazarak seçer. */
const LOOKS = {
  e: ['Kasketli amca', 'Genç', 'Dede', 'Bereli', 'Sakallı', 'Şapkalı'],
  k: ['Yazmalı', 'Uzun saçlı', 'Topuzlu', 'Örgülü', 'Kısa saçlı', 'Nine'],
};
const GENDER_LABEL = { e: 'erkek', k: 'kadın' };

/**
 * Komut, renk ve katılım kelimesi karşılaştırmaları için metni sadeleştirir
 * (Türkçe I/ı ve aksan farklarını giderir). Yalnızca eşleştirmede kullanılır;
 * ekranda gösterilen yorum metni ve köy adı değiştirilmez.
 */
function normalizeCommand(value) {
  return String(value ?? '')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/\u0307/g, '');
}

/** Ev çatı renkleri: izleyici !çatı <renk> yazarak evinin çatısını boyar. */
const ROOF_COLORS = {
  kirmizi: { label: 'kırmızı', hex: '#c7483b', aliases: ['kırmızı', 'al'] },
  mavi:    { label: 'mavi',    hex: '#4674a8', aliases: ['mavi', 'lacivert'] },
  yesil:   { label: 'yeşil',   hex: '#458760', aliases: ['yeşil'] },
  turuncu: { label: 'turuncu', hex: '#d47934', aliases: ['turuncu', 'kiremit'] },
  mor:     { label: 'mor',     hex: '#7d56a3', aliases: ['mor', 'lila', 'eflatun'] },
  pembe:   { label: 'pembe',   hex: '#c96288', aliases: ['pembe', 'gül'] },
  sari:    { label: 'sarı',    hex: '#cfa032', aliases: ['sarı', 'altın'] },
  siyah:   { label: 'antrasit', hex: '#3d4552', aliases: ['siyah', 'gri', 'antrasit', 'koyu'] },
};

const ROOF_RESET = new Set(['otomatik', 'varsayilan', 'normal', 'sifirla']);

function resolveRoofColor(input) {
  const raw = normalizeCommand(input).trim();
  if (!raw) return null;
  for (const [key, info] of Object.entries(ROOF_COLORS)) {
    if (normalizeCommand(key) === raw || info.aliases.some((a) => normalizeCommand(a) === raw)) {
      return { key, ...info };
    }
  }
  return null;
}

/** Haftalık ortak görevin ödülü olan binalar (sırayla verilir). */
const GOAL_REWARDS = ['degirmen', 'okul', 'hamam'];

/** Overlay'in görünüm ayarları (yönetim panelinden değişir, kayıtta saklanır). */
function defaultView() {
  return {
    timeMode: 'auto', // auto: bilgisayar saati · fixed: sabit saat · cycle: hızlı döngü
    hour: 12, // fixed modda gösterilen saat (0–24, ondalıklı)
    cycleMinutes: 10, // cycle modda bir günün kaç dakikada geçtiği
    cycleStartedAt: 0, // döngünün başladığı an (tüm overlay'ler aynı saati göstersin)
    cycleStartHour: 6,
    nightDarkness: 1, // 0: gece de aydınlık, 1: tam karanlık
    effects: { clouds: true, smoke: true, fireflies: true, sway: true },
    season: 'auto', // auto (takvime göre), ilkbahar, yaz, sonbahar, kis
    weather: 'acik', // acik, yagmur, kar
    sound: { enabled: true, volume: 0.6, music: true },
  };
}

const SEASONS = ['auto', 'ilkbahar', 'yaz', 'sonbahar', 'kis'];
const WEATHERS = ['acik', 'yagmur', 'kar'];

const TIME_MODES = ['auto', 'fixed', 'cycle'];
const num = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Görünüm ayarlarını doğrulayarak günceller. */
function setView(state, patch = {}, now = Date.now()) {
  const cur = { ...defaultView(), ...(state.view || {}) };
  const next = { ...cur, effects: { ...defaultView().effects, ...(cur.effects || {}) } };
  if (patch.timeMode !== undefined) {
    if (!TIME_MODES.includes(patch.timeMode)) throw new Error(`timeMode şunlardan biri olmalı: ${TIME_MODES.join(', ')}`);
    next.timeMode = patch.timeMode;
  }
  if (patch.hour !== undefined) next.hour = num(patch.hour, 0, 24, cur.hour) % 24;
  if (patch.cycleMinutes !== undefined) next.cycleMinutes = num(patch.cycleMinutes, 1, 240, cur.cycleMinutes);
  if (patch.nightDarkness !== undefined) next.nightDarkness = num(patch.nightDarkness, 0, 1, cur.nightDarkness);
  if (patch.season !== undefined) {
    if (!SEASONS.includes(patch.season)) throw new Error(`season şunlardan biri olmalı: ${SEASONS.join(', ')}`);
    next.season = patch.season;
  }
  if (patch.weather !== undefined) {
    if (!WEATHERS.includes(patch.weather)) throw new Error(`weather şunlardan biri olmalı: ${WEATHERS.join(', ')}`);
    next.weather = patch.weather;
  }
  next.sound = { ...defaultView().sound, ...(cur.sound || {}) };
  if (patch.sound && typeof patch.sound === 'object') {
    if (patch.sound.enabled !== undefined) next.sound.enabled = Boolean(patch.sound.enabled);
    if (patch.sound.music !== undefined) next.sound.music = Boolean(patch.sound.music);
    if (patch.sound.volume !== undefined) next.sound.volume = num(patch.sound.volume, 0, 1, next.sound.volume);
  }
  if (patch.effects && typeof patch.effects === 'object') {
    for (const key of Object.keys(next.effects)) {
      if (patch.effects[key] !== undefined) next.effects[key] = Boolean(patch.effects[key]);
    }
  }
  // Döngü açılınca ya da hızı değişince, o an gösterilen saatten devam eder.
  const startCycle = next.timeMode === 'cycle' && (cur.timeMode !== 'cycle' || patch.cycleMinutes !== undefined || patch.restartCycle);
  if (startCycle) {
    next.cycleStartHour = patch.hour !== undefined ? next.hour : viewHours(cur, now);
    next.cycleStartedAt = now;
  }
  state.view = next;
  return [{ type: 'view', view: next }];
}

/** Görünüm ayarına göre o an gösterilecek saat (0–24). */
function viewHours(view, now = Date.now()) {
  if (view.timeMode === 'fixed') return view.hour;
  if (view.timeMode === 'cycle') {
    const elapsed = (now - view.cycleStartedAt) / 60000;
    return (((view.cycleStartHour + (elapsed / view.cycleMinutes) * 24) % 24) + 24) % 24;
  }
  const d = new Date(now);
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

function createState(config, now = Date.now()) {
  return {
    version: STATE_VERSION,
    name: config.village.defaultName,
    createdAt: now,
    grid: { width: config.village.gridWidth, height: config.village.gridHeight },
    villagers: {},
    buildings: [],
    decor: [],
    decorCounter: 0,
    tierCounters: {},
    likes: { total: 0, carry: 0, cropSteps: 0, harvests: 0 },
    week: { number: 1, startedAt: now, supporters: {} },
    muhtar: null,
    muhtarHistory: [],
    milestonesReached: [],
    dugun: { active: false, endsAt: 0, count: 0 },
    totals: { gifts: 0, diamonds: 0, comments: 0 },
    view: defaultView(),
    goal: { likes: 0, completed: 0, doneWeek: 0 },
    session: newSession(now),
    profiles: {}, // uid → { gender: 'e' | 'k', model: 1–6 } (köylü ekrandan çıksa da kalır)
  };
}

/**
 * Köylünün görünümünü değiştirir. gender: 'e' | 'k' | null (otomatik); model: 1–6, boşsa
 * mevcut model korunur ya da kullanıcı adına göre seçilir.
 */
function setLook(state, { uid, nick, gender, model }, now = Date.now()) {
  const events = [];
  const touched = touchVillager(state, uid, nick, now);
  if (!touched) return events;
  const { villager, isNew } = touched;
  if (isNew) {
    events.push({ type: 'villager_join', uid: villager.uid, nick: villager.nick });
    if (state.session) state.session.joined += 1;
  }
  const g = gender === 'e' || gender === 'k' ? gender : null;
  const cur = state.profiles[villager.uid] || {};
  if (!g) {
    delete state.profiles[villager.uid];
  } else {
    const count = LOOKS[g].length;
    let m = Math.floor(Number(model));
    if (!(m >= 1 && m <= count)) m = cur.gender === g && cur.model ? cur.model : (hashString(villager.uid) % count) + 1;
    state.profiles[villager.uid] = { gender: g, model: m };
  }
  const p = state.profiles[villager.uid] || null;
  events.push({
    type: 'look', uid: villager.uid, nick: villager.nick,
    gender: p ? p.gender : null, model: p ? p.model : null,
    label: p ? `${GENDER_LABEL[p.gender]} · ${LOOKS[p.gender][p.model - 1]}` : 'otomatik',
  });
  return events;
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Yayıncı hediyesi: izleyiciye ödeme olmadan ev verir ya da evini büyütür.
 * Haftalık destekçi tablosuna ve muhtarlığa elmas eklemez.
 */
function giveHouse(state, config, { uid, nick, upgrade = false }, now = Date.now()) {
  const events = [];
  const touched = touchVillager(state, uid, nick, now);
  if (!touched) return events;
  const { villager, isNew } = touched;
  if (isNew) {
    events.push({ type: 'villager_join', uid: villager.uid, nick: villager.nick });
    if (state.session) state.session.joined += 1;
  }
  const maxLevel = (config.houses && config.houses.maxLevel) || 3;
  if (upgrade) {
    const mine = state.buildings
      .filter((b) => b.owner === villager.uid && b.type === 'ev' && (b.level || 1) < maxLevel)
      .sort((a, b) => (a.level || 1) - (b.level || 1) || a.id - b.id)[0];
    if (mine) {
      mine.level = (mine.level || 1) + 1;
      mine.ownerNick = villager.nick;
      if (state.session) state.session.upgrades += 1;
      events.push({ type: 'upgrade', building: mine, level: mine.level, maxLevel, free: true });
      events.push(...checkMilestones(state, config, now));
      return events;
    }
    if (state.buildings.some((b) => b.owner === villager.uid && b.type === 'ev')) {
      events.push({ type: 'house_max', uid: villager.uid, nick: villager.nick });
      return events;
    }
    // Evi yoksa büyütmek yerine yeni ev verilir.
  }
  const tile = placeTile(state, config, 'ev', events, villager);
  if (!tile) return events;
  const building = {
    id: nextBuildingId(state), type: 'ev', level: 1, x: tile.x, y: tile.y,
    owner: villager.uid, ownerNick: villager.nick, giftName: null, createdAt: now, free: true,
  };
  state.buildings.push(building);
  if (state.session) state.session.buildings += 1;
  events.push({ type: 'building', building, label: BUILDING_INFO.ev.label, tier: 'yayinci', free: true });
  events.push(...checkMilestones(state, config, now));
  return events;
}

/**
 * Yayıncı / panel işlemi: seçili izleyici, test botu ya da köy adına ("__koy")
 * istenen yapıyı (veya süsü) ödeme olmadan kurar.
 * Haftalık destekçi tablosuna ve muhtarlığa elmas eklemez.
 */
function giveBuilding(state, config, { uid, nick, type }, now = Date.now()) {
  const kind = String(type || '').trim();
  if (!kind || !Object.prototype.hasOwnProperty.call(BUILDING_INFO, kind)) {
    throw new Error(`Geçersiz yapı türü: "${kind}"`);
  }
  const events = [];
  const rawId = String(uid || '').trim();
  let villager;
  if (rawId === '__koy') {
    // Köy adına yapılan yapılarda ekranda "Köy" adlı bir köylü oluşturulmaz.
    villager = { uid: '__koy', nick: 'Köy' };
  } else {
    const touched = touchVillager(state, uid, nick, now);
    if (!touched) return events;
    villager = touched.villager;
    if (touched.isNew) {
      events.push({ type: 'villager_join', uid: villager.uid, nick: villager.nick });
      if (state.session) state.session.joined += 1;
    }
  }

  if (DECOR_TYPES.has(kind)) {
    const item = addDecor(state, config, villager, { buildings: [kind] }, null, now);
    item.free = true;
    if (state.session) state.session.decor += 1;
    events.push({ type: 'decor', decor: item, label: BUILDING_INFO[kind].label, free: true });
    return events;
  }

  const unique = new Set((config.gifts && config.gifts.uniqueBuildings) || []);
  if (unique.has(kind) && state.buildings.some((b) => b.type === kind)) {
    events.push({
      type: 'building_unique',
      buildingType: kind,
      label: BUILDING_INFO[kind].label,
      uid: villager.uid,
      nick: villager.nick,
    });
    return events;
  }

  const tile = placeTile(state, config, kind, events, villager);
  if (!tile) return events;
  const building = {
    id: nextBuildingId(state),
    type: kind,
    level: 1,
    x: tile.x,
    y: tile.y,
    owner: villager.uid,
    ownerNick: villager.nick,
    giftName: null,
    createdAt: now,
    free: true,
  };
  state.buildings.push(building);
  if (state.session) state.session.buildings += 1;
  events.push({
    type: 'building',
    building,
    label: BUILDING_INFO[kind].label,
    tier: 'yayinci',
    free: true,
  });
  events.push(...checkMilestones(state, config, now));
  return events;
}

/** Köydeki her yapı ve süs türünün güncel sayısını döndürür. */
function buildingCounts(state) {
  const counts = {};
  for (const key of Object.keys(BUILDING_INFO)) counts[key] = 0;
  for (const b of state.buildings) counts[b.type] = (counts[b.type] || 0) + 1;
  for (const d of state.decor) counts[d.type] = (counts[d.type] || 0) + 1;
  return counts;
}

/**
 * Evi olan izleyicinin çatı rengini değiştirir.
 * color boş ya da tanınmazsa yardım olayı, evi yoksa roof_none döner.
 */
function setRoofColor(state, { uid, nick, color }, now = Date.now()) {
  const events = [];
  const touched = touchVillager(state, uid, nick, now);
  if (!touched) return events;
  const { villager, isNew } = touched;
  if (isNew) {
    events.push({ type: 'villager_join', uid: villager.uid, nick: villager.nick });
    if (state.session) state.session.joined += 1;
  }
  const houses = state.buildings
    .filter((b) => b.owner === villager.uid && b.type === 'ev')
    .sort((a, b) => (b.level || 1) - (a.level || 1) || b.id - a.id);
  if (houses.length === 0) {
    events.push({ type: 'roof_none', uid: villager.uid, nick: villager.nick });
    return events;
  }
  const raw = color === null || color === undefined ? '' : normalizeCommand(color).trim();
  if (color === null || ROOF_RESET.has(raw)) {
    for (const h of houses) {
      delete h.roofColor;
      delete h.roofLabel;
      h.ownerNick = villager.nick;
    }
    events.push({
      type: 'roof', uid: villager.uid, nick: villager.nick,
      color: null, hex: null, label: 'varsayılan',
      buildingId: houses[0].id, count: houses.length,
    });
    return events;
  }
  const match = resolveRoofColor(raw);
  if (!match) {
    events.push({
      type: 'roof_help', uid: villager.uid, nick: villager.nick,
      colors: Object.values(ROOF_COLORS).map((c) => c.label),
    });
    return events;
  }
  for (const h of houses) {
    h.roofColor = match.hex;
    h.roofLabel = match.label;
    h.ownerNick = villager.nick;
  }
  events.push({
    type: 'roof', uid: villager.uid, nick: villager.nick,
    color: match.key, hex: match.hex, label: match.label,
    buildingId: houses[0].id, count: houses.length,
  });
  return events;
}

/**
 * Yayın istatistikleri: yayın başlayınca sıfırlanır, bitince özet olarak gösterilir.
 * roomId: bağlanılan TikTok canlı yayın odası; lastAt: yayının son yorum / beğeni / hediyesi.
 */
function newSession(now = Date.now(), roomId = null) {
  return {
    startedAt: now, comments: 0, likes: 0, gifts: 0, diamonds: 0,
    buildings: 0, upgrades: 0, decor: 0, joined: 0, supporters: {}, welcomed: [],
    roomId, lastAt: now,
  };
}

function startSession(state, now = Date.now(), roomId = null) {
  state.session = newSession(now, roomId);
  return [{ type: 'session_start', startedAt: now }];
}

/** Son yayın etkinliğinden bu kadar süre geçtiyse yeni bir yayın sayılır (sayaçlar sıfırlanır). */
const SESSION_GAP_MS = 12 * 60 * 60 * 1000;

/**
 * Yayıncı "Yeni Yayın Başlat"a basmayı unutsa da sayaçlar kendiliğinden sıfırlanır: yeni bir
 * TikTok canlı yayın odasına bağlanıldıysa ya da son yayın etkinliğinin üzerinden 12 saat geçtiyse.
 * Aynı odaya yeniden bağlanmak (internet gidip gelince) sayaçları sıfırlamaz.
 */
function autoSession(state, { roomId = null } = {}, now = Date.now()) {
  const s = state.session;
  const room = roomId ? String(roomId) : null;
  const last = s ? Number(s.lastAt || s.startedAt) || 0 : 0;
  const newRoom = room && s && s.roomId && s.roomId !== room;
  if (!s || newRoom || now - last > SESSION_GAP_MS) return startSession(state, now, room);
  if (room && !s.roomId) s.roomId = room;
  return [];
}

/** Yayın etkinliği zamanını işler (12 saatlik ara hesabı için). */
function markSession(state, now = Date.now()) {
  if (state.session) state.session.lastAt = now;
}

/** Dışarıdan gelen sayıyı güvenli tam sayıya çevirir: Infinity / NaN / eksi → 0, üst sınırda kesilir. */
function safeCount(value, max) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(n, max);
}
/** Tek bir beğeni olayında en fazla bu kadar beğeni sayılır (TikTok genelde 1–15 gönderir). */
const MAX_LIKES_PER_EVENT = 100000;
/** Tek bir hediye (seri toplamı dahil) en fazla bu kadar elmas sayılır. */
const MAX_DIAMONDS_PER_GIFT = 10000000;

/** Yayın sonu özeti (overlay'de kart olarak gösterilir). */
function sessionSummary(state, now = Date.now()) {
  const s = state.session || newSession(now);
  const top = Object.entries(s.supporters)
    .map(([uid, x]) => ({ uid, nick: x.nick, diamonds: x.diamonds }))
    .sort((a, b) => b.diamonds - a.diamonds)
    .slice(0, 3);
  return {
    villageName: state.name,
    minutes: Math.max(0, Math.round((now - s.startedAt) / 60000)),
    comments: s.comments, likes: s.likes, gifts: s.gifts, diamonds: s.diamonds,
    buildings: s.buildings, upgrades: s.upgrades, decor: s.decor, joined: s.joined,
    houses: houseCount(state), top,
  };
}

/** Bir evin kaç hane olduğu: her kat (seviye) bir hane sayılır. */
function houseCount(state) {
  return state.buildings.filter((b) => b.type === 'ev').reduce((n, b) => n + (b.level || 1), 0);
}

/** Kullanıcı adlarını ekranda güvenli ve kısa tutar. */
function cleanName(value, max = 20) {
  const text = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : chars.join('');
}

function touchVillager(state, uid, nick, now) {
  const id = String(uid || '').trim();
  if (!id) return null;
  const existing = state.villagers[id];
  const name = cleanName(nick || id) || 'Köylü';
  if (existing) {
    existing.nick = name;
    existing.lastSeen = now;
    return { villager: existing, isNew: false };
  }
  const villager = { uid: id, nick: name, joinedAt: now, lastSeen: now };
  state.villagers[id] = villager;
  return { villager, isNew: true };
}

/** Uzun süredir görünmeyen köylüleri ekrandan kaldırır (binaları kalır). */
function pruneVillagers(state, config, now = Date.now()) {
  const timeoutMs = config.village.villagerTimeoutMinutes * 60 * 1000;
  const removed = [];
  for (const [uid, v] of Object.entries(state.villagers)) {
    if (now - v.lastSeen > timeoutMs) {
      delete state.villagers[uid];
      removed.push(uid);
    }
  }
  return removed;
}

function activeVillagers(state, config) {
  return Object.values(state.villagers)
    .sort((a, b) => b.lastSeen - a.lastSeen)
    .slice(0, config.village.maxVillagersOnScreen);
}

function pickTier(config, diamonds) {
  const tiers = [...config.gifts.tiers].sort((a, b) => b.minDiamonds - a.minDiamonds);
  return tiers.find((t) => diamonds >= t.minDiamonds) || null;
}

function pickBuilding(state, config, tier) {
  const unique = new Set(config.gifts.uniqueBuildings || []);
  const built = new Set(state.buildings.map((b) => b.type));
  const options = tier.buildings.filter((type) => !(unique.has(type) && built.has(type)));
  if (options.length === 0) return null;
  // Meydan henüz yoksa ilk büyük hediye meydanı kurar.
  for (const type of options) {
    if (unique.has(type)) return type;
  }
  const counter = state.tierCounters[tier.id] || 0;
  state.tierCounters[tier.id] = counter + 1;
  return options[counter % options.length];
}

/** Merkezden dışarı doğru spiral şeklinde ilk boş kareyi bulur. */
function findFreeTile(state, config, type) {
  const w = state.grid.width;
  const h = state.grid.height;
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  const occupied = new Set(state.buildings.map((b) => `${b.x},${b.y}`));
  const isFree = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !occupied.has(`${x},${y}`);

  // Merkez kare meydana ayrılır; dolmuşsa meydan da spiralde ilk boş yere gider.
  if (type === 'meydan' && isFree(cx, cy)) return { x: cx, y: cy };
  const reserved = state.buildings.some((b) => b.type === 'meydan') ? null : `${cx},${cy}`;

  const maxRadius = Math.max(w, h);
  for (let r = 1; r <= maxRadius; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (`${x},${y}` === reserved && type !== 'meydan') continue;
        if (isFree(x, y)) return { x, y };
      }
    }
  }
  return null;
}

/**
 * Köy dolunca ızgarayı her yönden genişletir; mevcut binalar kaydırılır ki
 * köy ekranın ortasında kalsın. Sınıra gelindiyse false döner.
 */
function growGrid(state, config) {
  const c = config.village;
  const addW = Math.min(c.growColumns, c.maxGridWidth - state.grid.width);
  const addH = Math.min(c.growRows, c.maxGridHeight - state.grid.height);
  if (addW <= 0 && addH <= 0) return false;
  const shiftX = Math.floor(addW / 2);
  const shiftY = Math.floor(addH / 2);
  for (const b of state.buildings) {
    b.x += shiftX;
    b.y += shiftY;
  }
  state.grid.width += addW;
  state.grid.height += addH;
  return true;
}

/** Sayaçtan tekrarlanabilir sözde rastgele bir sayı (0-1) üretir. */
function seeded(n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Küçük hediyeler ızgarada yer kaplamaz; süsleme katmanına eklenir. */
function addDecor(state, config, villager, tier, giftName, now) {
  const options = tier.buildings;
  const n = ++state.decorCounter;
  const item = {
    id: n,
    type: options[n % options.length],
    // Izgaraya göre oransal konum: köy büyüyünce süslemeler de yayılır.
    fx: seeded(n),
    fy: seeded(n + 0.5),
    owner: villager.uid,
    ownerNick: villager.nick,
    giftName: giftName ? cleanName(giftName, 30) : null,
    createdAt: now,
  };
  state.decor.push(item);
  const max = config.village.maxDecor;
  if (state.decor.length > max) state.decor.splice(0, state.decor.length - max);
  return item;
}

function countForMilestone(state, milestone) {
  if (milestone.type === 'houses') return houseCount(state);
  if (milestone.type === 'buildings') return state.buildings.length;
  if (milestone.type === 'harvests') return state.likes.harvests;
  return 0;
}

function checkMilestones(state, config, now) {
  const events = [];
  for (const m of config.milestones) {
    if (state.milestonesReached.includes(m.id)) continue;
    if (countForMilestone(state, m) >= m.count) {
      state.milestonesReached.push(m.id);
      events.push({ type: 'milestone', id: m.id, message: m.message });
      if (m.event === 'dugun') events.push(...startDugun(state, config, now));
    }
  }
  return events;
}

function startDugun(state, config, now = Date.now()) {
  state.dugun.active = true;
  state.dugun.endsAt = now + config.dugun.durationSeconds * 1000;
  state.dugun.count += 1;
  return [{ type: 'dugun_start', endsAt: state.dugun.endsAt }];
}

function tick(state, now = Date.now()) {
  const events = [];
  if (state.dugun.active && now >= state.dugun.endsAt) {
    state.dugun.active = false;
    events.push({ type: 'dugun_end' });
  }
  return events;
}

function handleChat(state, config, { uid, nick, text }, now = Date.now()) {
  const events = [];
  const comment = String(text || '').trim();
  const keywords = (config.chat.joinKeywords || []).map(normalizeCommand).filter(Boolean);
  const normalized = normalizeCommand(comment);
  const alreadyIn = Boolean(state.villagers[String(uid || '').trim()]);
  const wantsJoin = keywords.length === 0 || keywords.some((k) => normalized.includes(k));

  state.totals.comments += 1;
  if (state.session) state.session.comments += 1;

  if (alreadyIn || wantsJoin) {
    const touched = touchVillager(state, uid, nick, now);
    if (touched && touched.isNew) {
      events.push({ type: 'villager_join', uid: touched.villager.uid, nick: touched.villager.nick });
      if (state.session) state.session.joined += 1;
    }
    // Önceki yayınlarda binası olan izleyici yeni yayında ilk kez yazarsa sıcak karşılama çıkar.
    if (touched) {
      const id = touched.villager.uid;
      const session = state.session;
      const welcomed = session && Array.isArray(session.welcomed) ? session.welcomed : null;
      if (welcomed && !welcomed.includes(id)) {
        const timeoutMs = (config.village.villagerTimeoutMinutes || 20) * 60 * 1000;
        const own = state.buildings
          .filter((b) => b.owner === id)
          .sort((a, b) => (b.type === 'ev') - (a.type === 'ev') || (b.level || 1) - (a.level || 1) || b.id - a.id);
        const fromEarlier = own.some((b) => b.createdAt < session.startedAt)
          || (touched.isNew && own.some((b) => now - b.createdAt > timeoutMs));
        if (fromEarlier) {
          welcomed.push(id);
          events.push({
            type: 'welcome_back',
            uid: id,
            nick: touched.villager.nick,
            buildingId: own[0].id,
            buildingType: own[0].type,
            level: own[0].level || 1,
            count: own.length,
          });
        }
      }
    }
    // Köylünün başında konuşma balonu olarak gösterilir.
    const said = cleanName(comment, config.chat.bubbleMaxLength || 40);
    if (touched && said) {
      events.push({ type: 'say', uid: touched.villager.uid, nick: touched.villager.nick, text: said });
    }
  }

  const female = (config.chat.femaleCommands || ['!kadın', '!kız']).map(normalizeCommand);
  const male = (config.chat.maleCommands || ['!erkek', '!adam']).map(normalizeCommand);
  const [word, arg] = normalized.split(/\s+/);
  if (female.includes(word) || male.includes(word)) {
    events.push(...setLook(state, { uid, nick, gender: female.includes(word) ? 'k' : 'e', model: arg }, now));
  }

  const roofCmds = (config.chat.roofCommands || ['!çatı']).map(normalizeCommand);
  if (roofCmds.includes(word)) {
    events.push(...setRoofColor(state, { uid, nick, color: arg }, now));
  }

  const find = (config.chat.findCommands || ['!ben', '!neredeyim']).map(normalizeCommand);
  if (find.includes(word)) {
    const v = touchVillager(state, uid, nick, now);
    if (v) {
      if (v.isNew) {
        events.push({ type: 'villager_join', uid: v.villager.uid, nick: v.villager.nick });
        if (state.session) state.session.joined += 1;
      }
      events.push({ type: 'find', uid: v.villager.uid, nick: v.villager.nick });
    }
  }

  const home = normalizeCommand(config.chat.homeCommand || '!evim');
  if (normalized === home || normalized.startsWith(home + ' ')) {
    const id = String(uid || '').trim();
    const nickName = cleanName(nick || id) || 'Köylü';
    const own = state.buildings
      .filter((b) => b.owner === id)
      .sort((a, b) => (b.type === 'ev') - (a.type === 'ev') || (b.level || 1) - (a.level || 1) || b.id - a.id);
    if (own.length) {
      events.push({ type: 'home', uid: id, nick: nickName, buildingId: own[0].id, count: own.length });
    } else {
      events.push({ type: 'home_none', uid: id, nick: nickName });
    }
  }

  const cmd = config.chat.renameCommand;
  const renameNorm = cmd ? normalizeCommand(cmd) : '';
  if (renameNorm && normalized.startsWith(renameNorm + ' ')) {
    const id = String(uid || '').trim();
    if (state.muhtar && state.muhtar.uid === id) {
      const rawAfterCmd = cmd.includes(' ') ? comment.slice(cmd.length) : comment.replace(/^\S+/, '');
      const newName = cleanName(rawAfterCmd, config.chat.maxVillageNameLength);
      if (newName) {
        state.name = newName;
        events.push({ type: 'rename', name: newName, by: state.muhtar.nick });
      }
    }
  }
  return events;
}

function handleLike(state, config, { uid, nick, count }, now = Date.now()) {
  const events = [];
  const n = safeCount(count, MAX_LIKES_PER_EVENT);
  if (n === 0) return events;
  const id = String(uid || '').trim();
  if (id && state.villagers[id]) touchVillager(state, id, nick, now);

  state.likes.total += n;
  state.likes.carry += n;
  if (state.session) state.session.likes += n;
  events.push(...advanceGoal(state, config, n, now));
  const per = Number(config.likes.likesPerCropStep);
  const stepsPerHarvest = Number(config.likes.cropStepsPerHarvest);
  if (per > 0 && stepsPerHarvest > 0 && state.likes.carry >= per) {
    const gainedSteps = Math.floor(state.likes.carry / per);
    state.likes.carry -= gainedSteps * per;
    const totalSteps = state.likes.cropSteps + gainedSteps;
    const gainedHarvests = Math.floor(totalSteps / stepsPerHarvest);
    state.likes.cropSteps = totalSteps % stepsPerHarvest;
    if (gainedHarvests > 0) {
      state.likes.harvests += gainedHarvests;
      events.push({ type: 'harvest', harvests: state.likes.harvests });
    }
  }
  events.push({ type: 'crop', progress: cropProgress(state, config) });
  events.push(...checkMilestones(state, config, now));
  return events;
}

/** Haftalık ortak görev: tüm izleyicilerin beğenileri birlikte bir ödül binasını kazandırır. */
function goalTarget(config) {
  return (config.weeklyGoal && config.weeklyGoal.likes) || 20000;
}

function goalReward(state) {
  return GOAL_REWARDS[state.goal.completed % GOAL_REWARDS.length];
}

function advanceGoal(state, config, n, now) {
  const events = [];
  if (config.weeklyGoal && config.weeklyGoal.enabled === false) return events;
  if (state.goal.doneWeek === state.week.number) return events;
  state.goal.likes += n;
  if (state.goal.likes < goalTarget(config)) return events;
  const type = goalReward(state);
  state.goal.likes = goalTarget(config);
  // Önce yer aranır: köy tamamen doluysa görev "yapıldı" sayılmaz, ödül yanmaz; yer açılınca
  // (ya da ızgara büyüyebilince) sonraki beğenide ödül binası kurulur.
  // Her beğenide "boş arsa yok" bildirimi çıkmasın diye yer yoksa sessizce beklenir.
  const c = config.village;
  const canGrow = state.grid.width < c.maxGridWidth || state.grid.height < c.maxGridHeight;
  if (!canGrow && !findFreeTile(state, config, type)) return events;
  const tile = placeTile(state, config, type, events);
  if (!tile) return events;
  state.goal.doneWeek = state.week.number;
  state.goal.completed += 1;
  const building = {
    id: nextBuildingId(state), type, x: tile.x, y: tile.y, level: 1,
    owner: '__koy', ownerNick: 'Köy', giftName: null, createdAt: now, reward: true,
  };
  state.buildings.push(building);
  if (state.session) state.session.buildings += 1;
  events.push({ type: 'goal_complete', building, label: BUILDING_INFO[type].label });
  events.push({ type: 'building', building, label: BUILDING_INFO[type].label, tier: 'gorev' });
  return events;
}

function goalStatus(state, config) {
  const target = goalTarget(config);
  const done = state.goal.doneWeek === state.week.number;
  const type = done ? GOAL_REWARDS[(state.goal.completed - 1 + GOAL_REWARDS.length) % GOAL_REWARDS.length] : goalReward(state);
  return {
    enabled: !(config.weeklyGoal && config.weeklyGoal.enabled === false),
    current: Math.min(target, state.goal.likes), target, done, reward: type,
    rewardLabel: BUILDING_INFO[type].label,
  };
}

function nextBuildingId(state) {
  return state.buildings.reduce((m, b) => Math.max(m, b.id), 0) + 1;
}

/** Boş kare bulur; yoksa köyü büyütür. Bulamazsa grid_full olayı ekler. */
function placeTile(state, config, type, events, villager) {
  let tile = findFreeTile(state, config, type);
  if (!tile && growGrid(state, config)) {
    events.push({ type: 'grow', grid: { ...state.grid } });
    tile = findFreeTile(state, config, type);
  }
  if (!tile) events.push({ type: 'grid_full', uid: villager && villager.uid, nick: villager && villager.nick });
  return tile;
}

function cropProgress(state, config) {
  const per = Number(config.likes.likesPerCropStep);
  const stepsPerHarvest = Number(config.likes.cropStepsPerHarvest);
  if (!(per > 0 && stepsPerHarvest > 0)) return 0;
  const steps = state.likes.cropSteps + state.likes.carry / per;
  return Math.min(1, steps / stepsPerHarvest);
}

/**
 * Bir hediye (ya da bir hediye serisinin toplamı) köye işlenir.
 * diamonds = hediyenin toplam elmas değeri (adet × birim değer).
 */
function handleGift(state, config, { uid, nick, diamonds, giftName }, now = Date.now()) {
  const events = [];
  const value = safeCount(diamonds, MAX_DIAMONDS_PER_GIFT);
  if (value === 0) return events;

  const touched = touchVillager(state, uid, nick, now);
  if (!touched) return events;
  const { villager, isNew } = touched;
  if (isNew) events.push({ type: 'villager_join', uid: villager.uid, nick: villager.nick });

  state.totals.gifts += 1;
  state.totals.diamonds += value;
  if (state.session) {
    const ss = state.session;
    ss.gifts += 1;
    ss.diamonds += value;
    if (isNew) ss.joined += 1;
    const sup = ss.supporters[villager.uid] || { nick: villager.nick, diamonds: 0 };
    sup.nick = villager.nick;
    sup.diamonds += value;
    ss.supporters[villager.uid] = sup;
  }

  const supporters = state.week.supporters;
  const entry = supporters[villager.uid] || { nick: villager.nick, diamonds: 0 };
  entry.nick = villager.nick;
  entry.diamonds += value;
  supporters[villager.uid] = entry;

  const tier = pickTier(config, value);
  if (!tier) return events;

  if (tier.decor) {
    const item = addDecor(state, config, villager, tier, giftName, now);
    events.push({ type: 'decor', decor: item, label: BUILDING_INFO[item.type]?.label || item.type });
    if (state.session) state.session.decor += 1;
    return events;
  }

  // Evi olan biri orta hediye gönderirse yeni ev yerine kendi evi büyür (kat, bahçe).
  const maxLevel = (config.houses && config.houses.maxLevel) || 3;
  if (tier.id === 'orta' && !(config.houses && config.houses.upgrade === false)) {
    const mine = state.buildings
      .filter((b) => b.owner === villager.uid && b.type === 'ev' && (b.level || 1) < maxLevel)
      .sort((a, b) => (a.level || 1) - (b.level || 1) || a.id - b.id)[0];
    if (mine) {
      mine.level = (mine.level || 1) + 1;
      mine.ownerNick = villager.nick;
      if (state.session) state.session.upgrades += 1;
      events.push({ type: 'upgrade', building: mine, level: mine.level, maxLevel });
      events.push(...checkMilestones(state, config, now));
      return events;
    }
  }

  const type = pickBuilding(state, config, tier);
  if (!type) {
    events.push({ type: 'grid_full', uid: villager.uid, nick: villager.nick });
    return events;
  }
  const tile = placeTile(state, config, type, events, villager);
  if (!tile) return events;

  const building = {
    id: nextBuildingId(state),
    type,
    level: 1,
    x: tile.x,
    y: tile.y,
    owner: villager.uid,
    ownerNick: villager.nick,
    giftName: giftName ? cleanName(giftName, 30) : null,
    createdAt: now,
  };
  state.buildings.push(building);
  if (state.session) state.session.buildings += 1;
  events.push({
    type: 'building',
    building,
    label: BUILDING_INFO[type]?.label || type,
    tier: tier.id,
  });
  events.push(...checkMilestones(state, config, now));
  return events;
}

function weeklyLeaderboard(state, limit = 5) {
  return Object.entries(state.week.supporters)
    .map(([uid, s]) => ({ uid, nick: s.nick, diamonds: s.diamonds }))
    .sort((a, b) => b.diamonds - a.diamonds)
    .slice(0, limit);
}

/** Haftayı kapatır: en büyük destekçi haftanın muhtarı olur. */
function closeWeek(state, now = Date.now()) {
  const events = [];
  const [top] = weeklyLeaderboard(state, 1);
  if (top) {
    state.muhtar = { uid: top.uid, nick: top.nick, week: state.week.number, since: now };
    state.muhtarHistory.push({ ...state.muhtar, diamonds: top.diamonds });
    events.push({ type: 'muhtar', uid: top.uid, nick: top.nick, week: state.week.number });
  } else {
    events.push({ type: 'week_closed_empty', week: state.week.number });
  }
  state.week = { number: state.week.number + 1, startedAt: now, supporters: {} };
  state.goal.likes = 0;
  return events;
}

/** Overlay'e gönderilen sade görünüm. */
function snapshot(state, config) {
  const next = config.milestones.find((m) => !state.milestonesReached.includes(m.id));
  return {
    name: state.name,
    grid: { ...state.grid },
    buildings: state.buildings,
    decor: state.decor,
    villagers: activeVillagers(state, config).map((v) => {
      const p = state.profiles && state.profiles[v.uid];
      return p ? { uid: v.uid, nick: v.nick, gender: p.gender, model: p.model } : { uid: v.uid, nick: v.nick };
    }),
    crop: cropProgress(state, config),
    harvests: state.likes.harvests,
    muhtar: state.muhtar,
    week: state.week.number,
    leaderboard: weeklyLeaderboard(state, 5),
    nextMilestone: next
      ? { id: next.id, count: next.count, current: countForMilestone(state, next), type: next.type }
      : null,
    dugun: state.dugun,
    view: state.view,
    goal: goalStatus(state, config),
    houses: houseCount(state),
    counts: buildingCounts(state),
  };
}

/** Eski ya da eksik bir kayıt dosyasını güncel şemaya tamamlar. */
/** Düz nesne mi (dizi ve null değil)? */
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const objOr = (v) => (isObj(v) ? v : {});
const listOr = (v) => (Array.isArray(v) ? v.filter((x) => x !== null && x !== undefined) : []);

/** Sayı alanları sonlu sayı değilse (null, "abc", Infinity) varsayılana döner. */
function fixNumbers(obj, fresh) {
  for (const [k, v] of Object.entries(fresh)) {
    if (typeof v === 'number' && !Number.isFinite(obj[k])) obj[k] = v;
  }
  return obj;
}

/**
 * Eski ya da elle düzenlenmiş kaydı güncel biçime getirir. Bozuk alanlar (liste yerine null,
 * sayı yerine null gibi) varsayılan sağlam değerle değiştirilir; köy açılışta çökmez.
 */
function migrate(saved, config, now = Date.now()) {
  const fresh = createState(config, now);
  if (!isObj(saved)) return fresh;
  const view = objOr(saved.view);
  const session = objOr(saved.session);
  const state = {
    ...fresh,
    ...saved,
    grid: fixNumbers({ ...fresh.grid, ...objOr(saved.grid) }, fresh.grid),
    villagers: { ...objOr(saved.villagers) },
    buildings: listOr(saved.buildings).filter(isObj),
    decor: listOr(saved.decor).filter(isObj),
    tierCounters: { ...objOr(saved.tierCounters) },
    likes: fixNumbers({ ...fresh.likes, ...objOr(saved.likes) }, fresh.likes),
    week: fixNumbers({ ...fresh.week, ...objOr(saved.week) }, fresh.week),
    muhtar: isObj(saved.muhtar) ? saved.muhtar : null,
    muhtarHistory: listOr(saved.muhtarHistory),
    milestonesReached: listOr(saved.milestonesReached),
    dugun: fixNumbers({ ...fresh.dugun, ...objOr(saved.dugun) }, fresh.dugun),
    totals: fixNumbers({ ...fresh.totals, ...objOr(saved.totals) }, fresh.totals),
    view: {
      ...fresh.view,
      ...view,
      effects: { ...fresh.view.effects, ...objOr(view.effects) },
      sound: { ...fresh.view.sound, ...objOr(view.sound) },
    },
    goal: fixNumbers({ ...fresh.goal, ...objOr(saved.goal) }, fresh.goal),
    profiles: { ...objOr(saved.profiles) },
    session: {
      ...fresh.session,
      ...session,
      supporters: { ...objOr(session.supporters) },
      welcomed: listOr(session.welcomed),
      // Eski kayıtta lastAt yok: yayının başladığı an sayılır (açılış anı değil).
      lastAt: Number.isFinite(session.lastAt) ? session.lastAt : session.startedAt,
    },
    version: STATE_VERSION,
  };
  fixNumbers(state, fresh);
  fixNumbers(state.session, fresh.session);
  if (!isObj(state.week.supporters)) state.week.supporters = {};
  if (typeof state.name !== 'string' || !state.name.trim()) state.name = fresh.name;
  return state;
}

module.exports = {
  BUILDING_INFO,
  DECOR_TYPES,
  createState,
  migrate,
  autoSession,
  markSession,
  cleanName,
  normalizeCommand,
  handleChat,
  handleLike,
  handleGift,
  closeWeek,
  startDugun,
  tick,
  pruneVillagers,
  snapshot,
  weeklyLeaderboard,
  pickTier,
  findFreeTile,
  growGrid,
  LOOKS,
  ROOF_COLORS,
  setLook,
  setRoofColor,
  giveHouse,
  giveBuilding,
  buildingCounts,
  defaultView,
  setView,
  startSession,
  sessionSummary,
  houseCount,
  goalStatus,
  viewHours,
};
