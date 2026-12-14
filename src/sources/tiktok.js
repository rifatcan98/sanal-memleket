'use strict';

/**
 * TikTok LIVE bağlantısı (isteğe bağlı).
 *
 * Topluluk tarafından geliştirilen `tiktok-live-connector` paketini kullanır.
 * Paket yüklü değilse sunucu yalnızca simülatörle çalışır. Paketin 1.x
 * (WebcastPushConnection) ve 2.x (TikTokLiveConnection) sürümleri desteklenir;
 * alan adları sürümden sürüme değiştiği için olaylar burada tek biçime
 * çevrilir. Bu paket TikTok'un resmi bir ürünü değildir.
 */

function pick(...values) {
  for (const v of values) if (v !== undefined && v !== null && v !== '') return v;
  return undefined;
}

function userOf(data) {
  const d = data || {};
  const u = d.user || {};
  return {
    // 1.x: uniqueId / userId. 2.6+ (tiktok-live-proto v3): kullanıcı adı displayId'de,
    // sayısal kimlik id'de ("0" boş sayılır).
    uid: String(pick(d.uniqueId, u.uniqueId, u.displayId, d.userId, u.userId, u.id === '0' ? '' : u.id, '') || ''),
    nick: pick(d.nickname, u.nickname, d.uniqueId, u.uniqueId, u.displayId),
  };
}

function normalizeChat(data) {
  const d = data || {};
  return { ...userOf(d), text: pick(d.comment, d.content, '') };
}

function normalizeLike(data) {
  const d = data || {};
  return { ...userOf(d), count: Number(pick(d.likeCount, d.count, 1)) };
}

/**
 * Seri (combo) gönderilebilen hediyeler seri bitene kadar tekrar tekrar
 * olay üretir; köye yalnızca seri bitince toplam değer işlenir.
 * Seri olmayan hediyeyse null yerine olay döner.
 */
function normalizeGift(data) {
  const d = data || {};
  const details = d.giftDetails || d.gift || {};
  const giftType = Number(pick(d.giftType, details.giftType, details.type, 0));
  if (giftType === 1 && !d.repeatEnd) return null;
  const count = Math.max(1, Number(pick(d.repeatCount, 1)));
  const perGift = Number(pick(d.diamondCount, details.diamondCount, details.diamond_count, 0));
  return {
    ...userOf(d),
    diamonds: perGift * count,
    giftName: pick(d.giftName, details.giftName, details.name),
    count,
  };
}

/**
 * Paketi yükler. 2.x yalnızca ESM olarak gelir: Node 22.12 ve sonrası require() ile açar,
 * 22.9–22.11 açamaz (ERR_REQUIRE_ESM). O zaman import() ile yüklenir. Paket hiç yoksa null.
 */
async function loadLibrary(name = 'tiktok-live-connector', req = require, imp = (n) => import(n)) {
  try {
    return req(name);
  } catch (err) {
    if (err && err.code === 'MODULE_NOT_FOUND' && String(err.message || '').includes(name)) return null;
    try {
      const mod = await imp(name);
      return mod && mod.default && !mod.TikTokLiveConnection && !mod.WebcastPushConnection ? mod.default : mod;
    } catch {
      return null;
    }
  }
}

/**
 * Hata nesnesinden okunur açıklama çıkarır. 2.x "error" olayında { info, exception } gönderir;
 * String() ile yazılınca "[object Object]" olur.
 */
function errorText(err) {
  if (err === undefined || err === null) return 'bilinmeyen hata';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message || err.name || 'bilinmeyen hata';
  if (typeof err === 'object') {
    const inner = err.exception || err.error || err.cause;
    const innerText = inner ? errorText(inner) : '';
    const info = typeof err.info === 'string' ? err.info : '';
    const own = typeof err.message === 'string' ? err.message : '';
    const text = [info, innerText || own].filter(Boolean).join(': ');
    if (text) return text;
    try {
      return JSON.stringify(err);
    } catch {
      return 'bilinmeyen hata';
    }
  }
  return String(err);
}

/**
 * Bağlantıyı başlatır. Kopma durumunda artan beklemeyle yeniden dener.
 * Döndürülen nesnenin stop() metodu bağlantıyı kapatır.
 */
async function connectTikTok({ username, game, logger = console, sessionId, onStatus, loadLib = loadLibrary }) {
  const report = (patch) => {
    if (typeof onStatus === 'function') {
      onStatus({ username, updatedAt: Date.now(), ...patch });
    }
  };

  const lib = await loadLib();
  if (!lib) {
    logger.warn('[tiktok] "tiktok-live-connector" yüklü değil. Sadece simülatör çalışıyor.');
    logger.warn('[tiktok] Yüklemek için: npm install tiktok-live-connector');
    report({ state: 'unavailable', roomId: null, detail: 'tiktok-live-connector paketi yüklü değil' });
    return { stop() {}, connected: false };
  }

  const Connection = lib.TikTokLiveConnection || lib.WebcastPushConnection;
  if (!Connection) {
    logger.error('[tiktok] Paketin bu sürümü tanınmadı. package.json içindeki sürümü kontrol edin.');
    report({ state: 'unavailable', roomId: null, detail: 'tiktok-live-connector sürümü tanınmadı' });
    return { stop() {}, connected: false };
  }
  const ev = lib.WebcastEvent || {};
  const names = {
    chat: ev.CHAT || 'chat',
    like: ev.LIKE || 'like',
    gift: ev.GIFT || 'gift',
    member: ev.MEMBER || 'member',
    end: ev.STREAM_END || 'streamEnd',
  };

  // processInitialData: false → bağlanınca TikTok'un topluca gönderdiği son dakikanın eski
  // yorum ve hediyeleri işlenmez (yeniden bağlanınca aynı hediye iki kez sayılmasın).
  const options = { processInitialData: false, ...(sessionId ? { sessionId } : {}) };
  let conn = null;
  let stopped = false;
  let delay = 5000;
  let retryTimer = null;
  // Yayın normal bittiyse "Yayın sona erdi" durumu yeni bağlantıya kadar korunur.
  let ended = false;

  // Hem "disconnected" olayı hem bağlantı hatası aynı anda gelebilir;
  // tek bir yeniden deneme planlanır.
  const scheduleRetry = (reason, errMsg = null) => {
    if (stopped || retryTimer) return;
    const retryInSeconds = Math.round(delay / 1000);
    if (ended) {
      logger.log(`[tiktok] Yayın bitti; yeni yayın için ${retryInSeconds} sn sonra yeniden bakılacak.`);
      report({
        state: 'ended',
        roomId: null,
        retryInSeconds,
        detail: `Yayın sona erdi (yeni yayın için ${retryInSeconds} sn sonra yeniden bakılacak)`,
        error: null,
      });
    } else {
      logger.warn(`[tiktok] ${reason}, ${retryInSeconds} sn sonra yeniden denenecek.`);
      report({
        state: 'retrying',
        roomId: null,
        retryInSeconds,
        detail: `${reason} (${retryInSeconds} sn sonra yeniden denenecek)`,
        error: errMsg,
      });
    }
    retryTimer = setTimeout(() => {
      retryTimer = null;
      open();
    }, delay);
    delay = Math.min(delay * 2, 120000);
  };

  const safe = (label, fn) => (d) => {
    try {
      fn(d);
    } catch (err) {
      logger.error(`[tiktok] ${label} işlenemedi:`, err && err.message ? err.message : err);
    }
  };

  // Paket olay biçimini değiştirirse kimliksiz olaylar köye yansımaz; bunu bir kez söyle.
  let warnedNoUser = false;
  const withUser = (e) => {
    if (!e.uid && !warnedNoUser) {
      warnedNoUser = true;
      logger.warn('[tiktok] Kullanıcı kimliği okunamayan olay geldi; köye yansımaz. Paket sürümünü kontrol edin.');
    }
    return e;
  };

  const attach = (c) => {
    c.on(names.chat, safe('yorum', (d) => game.chat(withUser(normalizeChat(d)))));
    c.on(names.like, safe('beğeni', (d) => game.like(normalizeLike(d))));
    c.on(names.gift, safe('hediye', (d) => {
      const g = normalizeGift(d);
      if (g) game.gift(g);
    }));
    c.on('disconnected', () => scheduleRetry('Bağlantı koptu'));
    c.on(names.end, safe('yayın sonu', () => {
      ended = true;
      logger.log('[tiktok] Yayın sona erdi; özet gösteriliyor.');
      report({ state: 'ended', roomId: null, detail: 'Yayın sona erdi', error: null });
      if (game.showSummary) game.showSummary();
    }));
    c.on('error', (err) => {
      const msg = errorText(err);
      logger.error('[tiktok] Hata:', msg);
      report({ error: msg });
    });
  };

  async function open() {
    if (stopped) return;
    if (conn) conn.removeAllListeners && conn.removeAllListeners();
    conn = new Connection(username, options);
    attach(conn);
    if (!ended) report({ state: 'connecting', roomId: null, detail: `@${username} yayınına bağlanılıyor…`, error: null });
    try {
      const info = await conn.connect();
      delay = 5000;
      ended = false;
      const roomId = info && (info.roomId || info.room_id) ? String(info.roomId || info.room_id) : null;
      // Yeni bir canlı yayın odasıysa yayın sayaçları (özet, "tekrar hoş geldin") sıfırlanır.
      if (roomId && typeof game.liveRoom === 'function') game.liveRoom(roomId);
      logger.log(`[tiktok] @${username} yayınına bağlanıldı${roomId ? ` (oda ${roomId})` : ''}.`);
      report({
        state: 'connected',
        roomId,
        connectedAt: Date.now(),
        detail: `@${username} yayınına bağlı${roomId ? ` (oda ${roomId})` : ''}`,
        error: null,
      });
    } catch (err) {
      const msg = errorText(err);
      logger.error(`[tiktok] Bağlanılamadı (@${username} şu an canlı mı?):`, msg);
      scheduleRetry('Bağlantı kurulamadı', msg);
    }
  }

  await open();
  return {
    connected: true,
    stop() {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      try {
        conn && conn.disconnect();
      } catch {
        /* zaten kapalı */
      }
    },
  };
}

module.exports = { connectTikTok, normalizeChat, normalizeLike, normalizeGift, loadLibrary, errorText };
