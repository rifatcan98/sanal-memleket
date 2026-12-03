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
    uid: String(pick(d.uniqueId, u.uniqueId, d.userId, u.userId, '') || ''),
    nick: pick(d.nickname, u.nickname, d.uniqueId, u.uniqueId),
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
  const giftType = Number(pick(d.giftType, details.giftType, 0));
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

async function loadLibrary() {
  try {
    return require('tiktok-live-connector');
  } catch {
    return null;
  }
}

/**
 * Bağlantıyı başlatır. Kopma durumunda artan beklemeyle yeniden dener.
 * Döndürülen nesnenin stop() metodu bağlantıyı kapatır.
 */
async function connectTikTok({ username, game, logger = console, sessionId }) {
  const lib = await loadLibrary();
  if (!lib) {
    logger.warn('[tiktok] "tiktok-live-connector" yüklü değil. Sadece simülatör çalışıyor.');
    logger.warn('[tiktok] Yüklemek için: npm install tiktok-live-connector');
    return { stop() {}, connected: false };
  }

  const Connection = lib.TikTokLiveConnection || lib.WebcastPushConnection;
  if (!Connection) {
    logger.error('[tiktok] Paketin bu sürümü tanınmadı. package.json içindeki sürümü kontrol edin.');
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

  const options = sessionId ? { sessionId } : {};
  let conn = null;
  let stopped = false;
  let delay = 5000;
  let retryTimer = null;

  // Hem "disconnected" olayı hem bağlantı hatası aynı anda gelebilir;
  // tek bir yeniden deneme planlanır.
  const scheduleRetry = (reason) => {
    if (stopped || retryTimer) return;
    logger.warn(`[tiktok] ${reason}, ${delay / 1000} sn sonra yeniden denenecek.`);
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

  const attach = (c) => {
    c.on(names.chat, safe('yorum', (d) => game.chat(normalizeChat(d))));
    c.on(names.like, safe('beğeni', (d) => game.like(normalizeLike(d))));
    c.on(names.gift, safe('hediye', (d) => {
      const g = normalizeGift(d);
      if (g) game.gift(g);
    }));
    c.on('disconnected', () => scheduleRetry('Bağlantı koptu'));
    c.on(names.end, safe('yayın sonu', () => {
      logger.log('[tiktok] Yayın sona erdi; özet gösteriliyor.');
      if (game.showSummary) game.showSummary();
    }));
    c.on('error', (err) => logger.error('[tiktok] Hata:', err && err.message ? err.message : err));
  };

  async function open() {
    if (stopped) return;
    if (conn) conn.removeAllListeners && conn.removeAllListeners();
    conn = new Connection(username, options);
    attach(conn);
    try {
      const info = await conn.connect();
      delay = 5000;
      const roomId = info && (info.roomId || info.room_id);
      logger.log(`[tiktok] @${username} yayınına bağlanıldı${roomId ? ` (oda ${roomId})` : ''}.`);
    } catch (err) {
      logger.error(`[tiktok] Bağlanılamadı (@${username} şu an canlı mı?):`, err && err.message ? err.message : err);
      scheduleRetry('Bağlantı kurulamadı');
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

module.exports = { connectTikTok, normalizeChat, normalizeLike, normalizeGift };
