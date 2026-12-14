'use strict';

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('./store');
const { Game } = require('./game');
const village = require('./village');
const { connectTikTok } = require('./sources/tiktok');
const { startTunnel, tunnelEnabled } = require('./tunnel');

const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIRS = {
  '/overlay/': path.join(ROOT, 'overlay'),
  '/admin/': path.join(ROOT, 'admin'),
};
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function loadConfig() {
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'default.json'), 'utf8'));
  const localPath = path.join(ROOT, 'config', 'local.json');
  if (!fs.existsSync(localPath)) return base;
  const local = JSON.parse(fs.readFileSync(localPath, 'utf8'));
  // config/local.json yalnızca değiştirmek istediğin alanları içerir.
  const merged = { ...base };
  for (const [k, v] of Object.entries(local)) {
    merged[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...base[k], ...v } : v;
  }
  return merged;
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        // Bağlantı hemen koparılmaz: önce Türkçe "İstek çok büyük" cevabı gider (413), gelen
        // veri okunmadan atılır, cevap gidince bağlantı kapanır.
        const err = new Error('İstek çok büyük');
        err.status = 413;
        req.removeAllListeners('data');
        req.resume();
        reject(err);
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Geçersiz JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, urlPath) {
  for (const [prefix, dir] of Object.entries(PUBLIC_DIRS)) {
    if (!urlPath.startsWith(prefix)) continue;
    let rel = decodeURIComponent(urlPath.slice(prefix.length)) || 'index.html';
    const file = path.resolve(dir, rel);
    if (!file.startsWith(dir + path.sep)) return false;
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    const stream = fs.createReadStream(file);
    // Dosya okunamazsa (silindi, kilitli) sunucu düşmez; istek kapatılır.
    stream.on('error', () => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'Dosya okunamadı' });
      else res.destroy();
    });
    stream.pipe(res);
    return true;
  }
  return false;
}

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/** Bağlantı bu bilgisayarın kendisinden mi (127.x, ::1)? Soket bilgisi yoksa yerel sayılır. */
function isLoopback(address) {
  if (!address) return true;
  const a = String(address).replace(/^::ffff:/, '');
  return a === '::1' || /^127\./.test(a);
}

/**
 * İstek bu bilgisayarın dışından mı geliyor? (Cloudflare Tunnel gibi bir tünel ya da ters vekil
 * üzerinden, ya da HOST=0.0.0.0 iken aynı Wi-Fi'deki iPad / telefondan.)
 * Tüneller kendi başlıklarını ekler ve Host olarak dış alan adını iletir. Ağdaki başka bir cihaz
 * Host başlığını "127.0.0.1" diye uydurabileceği için önce bağlantının geldiği adrese bakılır.
 */
function isRemote(req) {
  if (!isLoopback(req.socket && req.socket.remoteAddress)) return true;
  const h = req.headers;
  if (h['cf-connecting-ip'] || h['cf-ray'] || h['x-forwarded-for'] || h['x-forwarded-host'] || h.forwarded) return true;
  const host = String(h.host || '').toLowerCase().replace(/:\d+$/, '');
  return host !== '' && !LOCAL_HOSTS.has(host);
}

/** İnternetten yalnızca overlay ve canlı olay akışı açılabilir; panel ve API kapalıdır. */
function isPublicPath(method, pathname) {
  if (method !== 'GET' && method !== 'HEAD') return false;
  return pathname === '/' || pathname === '/events' || pathname.startsWith('/overlay/');
}

/** Aynı anda açık canlı akış (SSE) bağlantısı sınırı (panel, OBS, iPad sekmeleri). */
const MAX_SSE_CLIENTS = 50;
/** Okunmayan veri bu kadarı geçince (donmuş / arka plana atılmış sekme) bağlantı kapatılır. */
const MAX_SSE_BUFFER = 1024 * 1024;

function createServer({ config, dataFile, logger = console }) {
  const clients = new Set();
  const dropClient = (res) => {
    clients.delete(res);
    try {
      res.destroy();
    } catch {
      /* zaten kapalı */
    }
  };
  // Son mesajlar sıra numarasıyla saklanır: canlı akışı alamayan overlay (ör. tünel akışı
  // ara bellekte tutarsa) /overlay/poll ile kaçırdığı olayları buradan alır.
  const HISTORY_MAX = 200;
  const history = [];
  let seq = 0;
  const broadcast = (raw) => {
    seq += 1;
    const message = { ...raw, seq };
    // Bellek büyümesin: geçmişte yalnızca olaylar tutulur; durum her zaman güncel snapshot'tan gelir.
    history.push({ seq, events: raw.events || [] });
    if (history.length > HISTORY_MAX) history.shift();
    const line = `id: ${seq}\ndata: ${JSON.stringify(message)}\n\n`;
    for (const res of [...clients]) {
      try {
        if (res.writableEnded || res.destroyed) {
          clients.delete(res);
          continue;
        }
        // Veriyi okumayan bağlantıda bellek şişmesin: biriken veri sınırı aşınca kapatılır.
        // Tarayıcı EventSource kendiliğinden yeniden bağlanır, kaçırdığını /overlay/poll'dan alır.
        if (res.writableLength > MAX_SSE_BUFFER) {
          dropClient(res);
          continue;
        }
        res.write(line);
      } catch {
        dropClient(res);
      }
    }
  };

  const store = new Store(dataFile, config);
  const game = new Game({ config, store, broadcast, logger });

  const postcardDir = path.join(path.dirname(dataFile), 'kartpostallar');
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const MAX_POSTCARD_BYTES = 5 * 1024 * 1024;

  function listPostcards() {
    if (!fs.existsSync(postcardDir)) return { count: 0, latest: null, dir: postcardDir };
    const files = fs.readdirSync(postcardDir).filter((f) => f.endsWith('.png')).sort();
    return { count: files.length, latest: files[files.length - 1] || null, dir: postcardDir };
  }

  function savePostcard(dataUrl) {
    const raw = String(dataUrl || '');
    const prefix = 'data:image/png;base64,';
    if (!raw.startsWith(prefix)) throw new Error('Geçerli bir PNG veri adresi (data:image/png;base64,...) gerekli');
    const buf = Buffer.from(raw.slice(prefix.length), 'base64');
    if (buf.length < 24 || buf.length > MAX_POSTCARD_BYTES || !buf.subarray(0, 8).equals(PNG_SIG)) {
      throw new Error('Geçersiz ya da çok büyük PNG görüntüsü');
    }
    fs.mkdirSync(postcardDir, { recursive: true });
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const base = `koy-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
    // Aynı saniyede çekilen kareler sıfır dolgulu sıra numarası alır (-001, -002): dosya adına
    // göre sıralayınca timelapse karışmaz ("-1" ekli ad eklentisizden önce gelmesin).
    let n = 0;
    let file = `${base}-${String(n).padStart(3, '0')}.png`;
    while (fs.existsSync(path.join(postcardDir, file))) file = `${base}-${String(++n).padStart(3, '0')}.png`;
    fs.writeFileSync(path.join(postcardDir, file), buf);
    return { file, ...listPostcards() };
  }

  let tiktokStatus = {
    state: 'simulator',
    username: null,
    roomId: null,
    detail: 'Simülatör modu (TIKTOK_USERNAME boş)',
    error: null,
    updatedAt: Date.now(),
  };
  const setTikTokStatus = (patch) => {
    tiktokStatus = { ...tiktokStatus, ...patch, updatedAt: Date.now() };
  };
  // iPad / tablet tüneli (TUNNEL=1). Kapalıyken state 'off'.
  let tunnelStatus = { state: 'off', url: null, overlayUrl: null, detail: 'Tünel kapalı (TUNNEL boş)', error: null, updatedAt: Date.now() };
  const setTunnelStatus = (patch) => {
    tunnelStatus = { ...tunnelStatus, ...patch, updatedAt: Date.now() };
  };

  const routes = {
    'POST /api/sim/chat': async (body) => game.chat(body),
    'POST /api/sim/like': async (body) => game.like(body),
    'POST /api/sim/gift': async (body) => game.gift(body),
    'POST /api/week/close': async () => game.closeWeek(),
    'POST /api/dugun/start': async () => game.startDugun(),
    'POST /api/muhtar/set': async (body) => game.setMuhtar(body),
    'POST /api/view/set': async (body) => game.setView(body),
    'POST /api/house/give': async (body) => game.giveHouse(body),
    'POST /api/building/give': async (body) => game.giveBuilding(body),
    'POST /api/house/roof': async (body) => game.setRoofColor(body),
    'POST /api/villager/look': async (body) => game.setLook(body),
    'POST /api/session/start': async () => game.startSession(),
    'POST /api/session/summary': async () => game.showSummary(),
    'POST /api/session/hide': async () => game.hideSummary(),
    'POST /api/postcard/save': async (body) => savePostcard(body.dataUrl),
    'POST /api/reset': async (body) => {
      if (body.confirm !== 'SIFIRLA') throw new Error('Onay için {"confirm":"SIFIRLA"} gönderin');
      game.reset();
    },
  };

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const key = `${req.method} ${url.pathname}`;

      if (isRemote(req) && !isPublicPath(req.method, url.pathname)) {
        // Yönetim paneli ve API yalnızca yayıncının bilgisayarından kullanılabilir.
        return sendJson(res, 403, { ok: false, error: 'Bu sayfa yalnızca yayıncının bilgisayarından açılabilir.' });
      }
      if (key === 'GET /' || key === 'GET /overlay' || key === 'GET /admin') {
        // Adresteki ayarlar (?saat=22, ?komutlar=hep) yönlendirmede korunur.
        const target = key === 'GET /admin' ? '/admin/' : '/overlay/';
        res.writeHead(302, { Location: `${target}${url.search}` });
        return res.end();
      }
      if (key === 'GET /events') {
        if (clients.size >= MAX_SSE_CLIENTS) {
          // En eski bağlantı kapatılır (çoğunlukla unutulmuş bir sekme); yeni açılan çalışır.
          dropClient(clients.values().next().value);
        }
        // no-transform ve X-Accel-Buffering: tüneller/vekiller akışı sıkıştırıp ara bellekte tutmasın.
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-store, no-transform',
          'X-Accel-Buffering': 'no',
          Connection: 'keep-alive',
        });
        if (req.socket && req.socket.setNoDelay) req.socket.setNoDelay(true);
        // Bazı vekiller ilk birkaç KB'ı biriktirir; boş bir yorum satırı akışı hemen başlatır.
        res.write(`:${' '.repeat(2048)}\n\n`);
        res.write(`retry: 2000\n\ndata: ${JSON.stringify({ events: [{ type: 'hello' }], snapshot: game.snapshot(), seq })}\n\n`);
        clients.add(res);
        let closed = false;
        const cleanup = () => {
          if (closed) return;
          closed = true;
          clearInterval(ping);
          clients.delete(res);
        };
        const ping = setInterval(() => {
          try {
            if (res.writableEnded || res.destroyed) return cleanup();
            res.write(': ping\n\n');
          } catch {
            cleanup();
            dropClient(res);
          }
        }, 25000);
        req.on('close', cleanup);
        res.on('close', cleanup);
        res.on('error', cleanup);
        return;
      }
      if (key === 'GET /overlay/poll') {
        // Yedek yol: canlı akış gelmezse overlay saniyede bir buradan sorar (yalnızca okuma).
        const since = Number(url.searchParams.get('since'));
        const oldest = history.length ? history[0].seq : seq + 1;
        if (!Number.isInteger(since) || since < oldest - 1 || since > seq) {
          return sendJson(res, 200, { seq, events: [{ type: 'hello' }], snapshot: game.snapshot() });
        }
        const newer = history.filter((m) => m.seq > since);
        return sendJson(res, 200, {
          seq,
          events: newer.flatMap((m) => m.events),
          snapshot: newer.length ? game.snapshot() : null,
        });
      }
      if (key === 'GET /api/state') return sendJson(res, 200, game.snapshot());
      if (key === 'GET /api/session') return sendJson(res, 200, village.sessionSummary(game.state));
      if (key === 'GET /api/tiktok') return sendJson(res, 200, tiktokStatus);
      if (key === 'GET /api/tunnel') return sendJson(res, 200, tunnelStatus);
      if (key === 'GET /api/postcards') return sendJson(res, 200, listPostcards());
      if (key === 'GET /api/config') {
        return sendJson(res, 200, {
          gifts: config.gifts,
          milestones: config.milestones,
          chat: config.chat,
          looks: village.LOOKS,
          roofColors: village.ROOF_COLORS,
          buildings: village.BUILDING_INFO,
          decorTypes: [...village.DECOR_TYPES],
        });
      }
      if (key === 'GET /api/export') {
        const day = new Date().toISOString().slice(0, 10);
        res.writeHead(200, {
          'Content-Type': MIME['.json'],
          'Content-Disposition': `attachment; filename="koy-${day}.json"`,
          'Cache-Control': 'no-store',
        });
        return res.end(JSON.stringify(game.exportState(), null, 2));
      }
      if (routes[key]) {
        // Başka bir web sitesinin tarayıcı üzerinden sahte olay göndermesini engeller:
        // JSON içerik türü CORS ön kontrolünü zorunlu kılar, Origin de bu sunucu olmalı.
        const type = String(req.headers['content-type'] || '');
        const origin = req.headers.origin;
        if (!type.startsWith('application/json')) {
          return sendJson(res, 415, { ok: false, error: 'Content-Type application/json olmalı' });
        }
        if (origin && origin !== `http://${req.headers.host}`) {
          return sendJson(res, 403, { ok: false, error: 'Bu kaynaktan istek kabul edilmiyor' });
        }
        const limit = key === 'POST /api/postcard/save' ? 7 * 1024 * 1024 : 64 * 1024;
        const body = await readBody(req, limit);
        const result = await routes[key](body);
        return sendJson(res, 200, { ok: true, result: result || null });
      }
      if (req.method === 'GET' && serveStatic(req, res, url.pathname)) return;
      sendJson(res, 404, { ok: false, error: 'Bulunamadı' });
    } catch (err) {
      if (res.headersSent) return res.destroy();
      if (err.status === 413) {
        // Cevap gidince bağlantı kapanır (gövdenin geri kalanı okunmaz).
        res.setHeader('Connection', 'close');
        res.on('finish', () => req.destroy());
      }
      sendJson(res, err.status || 400, { ok: false, error: err.message });
    }
  });

  return { server, game, clients, setTikTokStatus, setTunnelStatus };
}

/** .env'deki PORT değerini okur; boşluk ve tırnakları yok sayar, geçersizse açık bir hata verir. */
function parsePort(value) {
  const raw = String(value ?? '').trim().replace(/^["']|["']$/g, '').trim();
  if (raw === '') return 3000;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(`[sunucu] .env dosyasındaki PORT değeri geçersiz: "${value}". Yalnızca sayı yazın (ör. PORT=3000).`);
    process.exit(1);
  }
  return port;
}

/** HOST=0.0.0.0 iken aynı ağdaki cihazların açabileceği adresler (192.168.x.x gibi). */
function lanAddresses(host) {
  if (host !== '0.0.0.0' && host !== '::') return LOCAL_HOSTS.has(host) ? [] : [host];
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal)
    .map((n) => n.address);
}

async function main() {
  const config = loadConfig();
  const host = process.env.HOST || '127.0.0.1';
  const port = parsePort(process.env.PORT);
  const dataFile = path.resolve(ROOT, process.env.DATA_FILE || 'data/koy.json');
  const { server, game, clients, setTikTokStatus, setTunnelStatus } = createServer({ config, dataFile });

  // Kapanış koruması sunucu açılır açılmaz kurulur: TikTok beklenirken pencere kapatılsa da
  // köy kaydedilir. SIGHUP: Windows'ta komut penceresi sağ üstteki X ile kapatılınca gelir
  // (Mac / Linux'ta terminal penceresi kapanınca).
  let tunnel = { stop() {} };
  let tiktok = { stop() {} };
  let closing = false;
  const shutdown = () => {
    if (closing) return;
    closing = true;
    console.log('\n[sunucu] Kapatılıyor, köy kaydediliyor...');
    try {
      tiktok.stop();
      tunnel.stop();
    } catch {
      /* bağlantılar zaten kapalı */
    }
    game.stop();
    for (const res of [...clients]) {
      try {
        res.end();
      } catch {
        /* zaten kapalı */
      }
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
    try {
      process.on(signal, shutdown);
    } catch {
      /* bu sistemde olmayan sinyal */
    }
  }

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[sunucu] ${port} portu zaten kullanılıyor. Köy başka bir pencerede açık olabilir;`);
      console.error('[sunucu] o pencereyi kapatın ya da .env dosyasında başka bir port yazın (ör. PORT=3001).');
    } else if (err.code === 'EACCES') {
      console.error(`[sunucu] ${port} portu açılamadı (izin yok). .env dosyasında başka bir port deneyin (ör. PORT=3001).`);
    } else {
      console.error('[sunucu] Sunucu başlatılamadı:', err.message);
    }
    try {
      game.stop();
    } catch {
      /* kayıt yapılamadıysa önceki kayıt diskte durur */
    }
    process.exit(1);
  });

  game.start();
  server.listen(port, host, () => {
    const local = LOCAL_HOSTS.has(host) ? host : '127.0.0.1';
    console.log(`[sunucu] Overlay:        http://${local}:${port}/overlay/`);
    console.log(`[sunucu] Yönetim paneli: http://${local}:${port}/admin/`);
    for (const ip of lanAddresses(host)) {
      console.log(`[sunucu] iPad / telefon (aynı Wi-Fi): http://${ip}:${port}/overlay/`);
    }
  });

  if (tunnelEnabled(process.env.TUNNEL)) {
    console.log('[tünel] iPad / tablet için internet adresi açılıyor (birkaç saniye sürer)...');
    tunnel = startTunnel({ port, onStatus: setTunnelStatus });
  }

  const username = (process.env.TIKTOK_USERNAME || '').replace(/^@/, '').trim();
  if (username) {
    const conn = await connectTikTok({
      username,
      game,
      sessionId: process.env.TIKTOK_SESSION_ID,
      onStatus: setTikTokStatus,
    });
    // Bağlanırken pencere kapatıldıysa bağlantı da kapatılır.
    if (closing) conn.stop();
    else tiktok = conn;
  } else {
    console.log('[tiktok] TIKTOK_USERNAME boş: sadece simülatör çalışıyor.');
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { createServer, loadConfig, isRemote, isPublicPath, lanAddresses };
