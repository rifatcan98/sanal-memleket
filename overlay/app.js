'use strict';

/*
 * Sanal Memleket overlay'i: sunucudan gelen köy durumunu izometrik (2.5D) olarak çizer.
 *
 * Sahne 1080×1920 (telefon ekranı, 9:16) olarak çizilir ve pencereye sığacak şekilde
 * ölçeklenir. TikTok LIVE Studio / OBS'te 1080×1920 tarayıcı kaynağı olarak eklenir.
 * iPad / tablet gibi daha geniş dik ekranlarda sahne yanlara uzar (fitStage); yatay
 * tutulan dokunmatik ekranda "dik çevirin" uyarısı çıkar.
 *
 * Köydeki her şey (evler, ağaçlar, köylüler) kodla çizilir; resim dosyası yoktur.
 * Işık bilgisayarın saatine göre değişir: sabah, gündüz, akşam ve gece.
 *
 * Adres parametreleri:
 *   ?bg=transparent  arka plan şeffaf (kamera üzerine bindirmek için)
 *   ?guides=1        TikTok arayüzünün kapattığı alanları kırmızıyla gösterir
 *   ?saat=22         saati sabitler (ör. 6, 12, 19:30, 22); gece görünümünü denemek için
 *   ?saat=dongu      bir gün 90 saniyede geçer (gece-gündüz döngüsünü izlemek için)
 *   ?onbellek=0      bina önbelleğini kapatır (karşılaştırma ve sorun giderme için)
 *   ?sessiz=1        ses çıkarmaz (yönetim panelindeki önizleme bunu kullanır)
 *   ?kamera=sabit    durgun anlardaki yavaş kamera nefesini kapatır
 *   ?komutlar=0      ara sıra çıkan komut tabelasını kapatır (?komutlar=hep sürekli gösterir)
 *
 * Normalde saat modu, gece karanlığı ve efektler yönetim panelinden ayarlanır
 * (snapshot.view). Adresteki ?saat bu ayarı yalnızca o sayfa için geçersiz kılar.
 */
(() => {
  // Güvenli sütun: başlık, bildirimler ve köy her zaman ortadaki 1080 px'lik sütunda durur.
  const SAFE_W = 1080;
  const STAGE_H = 1920;
  // Sahne genişliği: OBS / LIVE Studio'da 1080. iPad / tablet gibi daha geniş dik ekranlarda
  // sahne yanlara uzar (en fazla STAGE_W_MAX); iki yanda siyah şerit kalmaz, yayın ekranı dolar.
  const STAGE_W_MAX = Math.round(STAGE_H * 0.8);
  let STAGE_W = SAFE_W;
  const MAP_BOTTOM = 1330; // Köy, TikTok'un yorum alanının (1300+) hemen üstünde biter.
  let labelTop = 200; // İsim / balonların en üst sınırı: köy tabelasının altı (computeLayout yazar).
  // Kalabalıkta okunabilirlik: isim yalnızca kısa süre ve en fazla MAX_NAMES kişi için görünür.
  const NAME_SHOW_MS = 10000; // Bu kadar süre içinde etkileşimde bulunan köylünün adı görünür.
  const HIGHLIGHT_MS = 6000; // Yazan kişinin ayağının altındaki halka ve başının üstündeki ok.
  const MAX_NAMES = 5;
  const NEW_BUILDING_LABEL_S = 8;
  const BUBBLE_MS = 5000;

  const EMOJI = {
    agac: '🌳', cit: '🪵', tavuk: '🐔', ev: '🏠', cesme: '⛲', firin: '🍞',
    kahvehane: '☕', meydan: '🏛️', kopru: '🌉', dugun_salonu: '💒',
    degirmen: '🌬️', okul: '🏫', hamam: '♨️',
  };
  const LABEL = {
    agac: 'ağaç', cit: 'çit', tavuk: 'tavuk', ev: 'ev', cesme: 'çeşme', firin: 'fırın',
    kahvehane: 'kahvehane', meydan: 'köy meydanı', kopru: 'köprü', dugun_salonu: 'düğün salonu',
    degirmen: 'yel değirmeni', okul: 'köy okulu', hamam: 'hamam',
  };
  const BIG = new Set(['meydan', 'kopru', 'dugun_salonu', 'degirmen', 'okul', 'hamam']);
  const SHIRTS = ['#e0663f', '#3f86c9', '#8a5cc2', '#2f9e78', '#e3a22a', '#d24d7e', '#4f68d6', '#6aa84f'];
  const SKINS = ['#f3cfa8', '#e5b388', '#c99067', '#f6dcc2'];
  const HAIR = ['#3a2a1f', '#6b4a2f', '#1f1a17', '#a5652e', '#d9b36a'];
  const SCARVES = ['#d94b5b', '#f0a63a', '#5a9bd6', '#7cc46a', '#b35fc4'];
  const PANTS = ['#3b3f4f', '#4a5a7a', '#5b4636', '#2f3a33'];
  const HATS = ['#5d5f66', '#6b4a35', '#3c4a63', '#7a6a55'];
  const WALLS = ['#f6f1e7', '#f4e3c6', '#e8eef3', '#f7e1d6', '#eaf0df'];
  const ROOFS = ['#c75b3b', '#b84a3c', '#5b7393', '#d27b3a', '#4f8a6b'];
  const CONFETTI = ['#ff5d73', '#ffd166', '#06d6a0', '#4cc9f0', '#b388eb', '#ff9f1c'];
  const FONT = '"Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  const EMOJI_FONT = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';

  const params = new URLSearchParams(location.search);
  const transparent = params.get('bg') === 'transparent';
  if (transparent) document.body.classList.add('transparent');
  if (params.get('guides') === '1') document.body.classList.add('guides');
  const saatParam = (params.get('saat') || '').trim();
  const muted = params.get('sessiz') === '1'; // Yönetim panelindeki önizleme ses çıkarmaz.

  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const canvas = $('map');
  const mainCtx = canvas.getContext('2d');
  let ctx = mainCtx; // Zemin önbelleği çizilirken geçici olarak başka bir tuvale yönlenir.

  /*
   * Bina önbelleği için çizim modu:
   *   'all'    her şey çizilir (normal)
   *   'static' binanın durağan kısmı önbellek tuvaline çizilir; canlı parçalar atlanır
   *   'live'   yalnızca canlı parçalar (duman, bayrak, pervane, ışık hâlesi...) gerçek tuvale çizilir
   * Canlı parçalar live(() => ...) içine yazılır. 'live' modunda geri kalan çizim komutları
   * hiçbir şey yapmayan sahte bir tuvale gider (nullCtx).
   */
  let paint = 'all';
  let realCtx = mainCtx;
  const nullCtx = (() => {
    const grad = { addColorStop() {} };
    const o = {};
    for (const k of Object.getOwnPropertyNames(CanvasRenderingContext2D.prototype)) {
      const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, k);
      if (d && typeof d.value === 'function') o[k] = () => grad;
    }
    o.measureText = () => ({ width: 0 });
    return o;
  })();
  function live(fn) {
    if (paint === 'static') return undefined;
    if (paint === 'all') return fn();
    const prev = ctx;
    ctx = realCtx;
    paint = 'all';
    try {
      return fn();
    } finally {
      ctx = prev;
      paint = 'live';
    }
  }

  let snap = null;
  let L = null; // izometrik yerleşim
  let pixelRatio = 1;
  const born = new Map(); // bina id → ekrana geldiği an (açılış animasyonu)
  const walkers = new Map(); // köylü uid → ızgara konumu ve hedef
  const lastActive = new Map(); // köylü uid → son etkileşim anı
  const bubbles = new Map(); // köylü uid → { text, until }
  const particles = [];

  // ---------- yardımcılar ----------
  const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const smooth = (e0, e1, x) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  function hash(v) {
    let h = 2166136261;
    const s = String(v);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rand01(n) {
    const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }
  function parseHex(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const toHex = (r, g, b) => `#${((1 << 24) | (clamp255(r) << 16) | (clamp255(g) << 8) | clamp255(b)).toString(16).slice(1)}`;

  const shadeCache = new Map();
  /** Rengi açar (amt > 0) ya da koyulaştırır (amt < 0). */
  function shade(hex, amt) {
    const key = hex + amt;
    let c = shadeCache.get(key);
    if (c) return c;
    let [r, g, b] = parseHex(hex);
    if (amt < 0) {
      r *= 1 + amt; g *= 1 + amt; b *= 1 + amt;
    } else {
      r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt;
    }
    c = toHex(r, g, b);
    shadeCache.set(key, c);
    return c;
  }
  function lerpHex(a, b, t) {
    const q = Math.round(t * 50) / 50;
    const A = parseHex(a);
    const B = parseHex(b);
    return toHex(A[0] + (B[0] - A[0]) * q, A[1] + (B[1] - A[1]) * q, A[2] + (B[2] - A[2]) * q);
  }

  // ---------- gece-gündüz ----------
  const sky = { light: 1, night: 0, dark: 0, warm: 0, hours: 12, over: 0 };
  const DEFAULT_EFFECTS = { clouds: true, smoke: true, fireflies: true, sway: true };
  const view = () => (snap && snap.view) || {};
  const fx = (name) => {
    const e = view().effects || DEFAULT_EFFECTS;
    return e[name] !== false;
  };
  let tintKey = '';
  const tintCache = new Map();

  function clockHours() {
    if (saatParam === 'dongu') return (12 + (performance.now() / 1000 / 90) * 24) % 24;
    const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(saatParam);
    if (m) return (Number(m[1]) % 24) + Number(m[2] || 0) / 60;
    const v = view();
    if (v.timeMode === 'fixed') return Number(v.hour) || 0;
    if (v.timeMode === 'cycle' && v.cycleMinutes > 0) {
      const elapsed = (Date.now() - (v.cycleStartedAt || 0)) / 60000;
      return ((((v.cycleStartHour || 0) + (elapsed / v.cycleMinutes) * 24) % 24) + 24) % 24;
    }
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  }

  function updateSky() {
    const h = clockHours();
    const light = h < 12 ? smooth(5, 7.5, h) : 1 - smooth(18.5, 21, h);
    const warm = Math.min(1, Math.max(0, 1 - Math.abs(h - 7) / 1.8) + Math.max(0, 1 - Math.abs(h - 19.3) / 1.8));
    // Renk önbelleği boşa dolmasın diye ışık değerleri kademelendirilir.
    const darkness = view().nightDarkness === undefined ? 1 : Number(view().nightDarkness);
    sky.night = Math.round((1 - light) * 40) / 40;
    sky.light = 1 - sky.night;
    // Renkler "dark" kadar kararır; ışıklar (pencere, fener) yine de "night"a göre yanar.
    sky.dark = Math.round(sky.night * Math.max(0, Math.min(1, darkness)) * 40) / 40;
    sky.warm = Math.round(warm * 20) / 20;
    sky.hours = h;
    // Yağmurlu ya da karlı havada güneş kapanır: renkler grileşir.
    const weather = view().weather || 'acik';
    sky.over = weather === 'yagmur' ? 0.35 : weather === 'kar' ? 0.2 : 0;
    if (sky.over) sky.warm = 0;
    const snow = pal().snow ? 1 : 0;
    const key = `${sky.dark}|${sky.warm}|${sky.over}|${snow}`;
    if (key !== tintKey) {
      tintKey = key;
      tintCache.clear();
    }
  }

  /** Bir rengi o anki ışığa göre boyar (akşamüstü sıcak, gece mavi ve karanlık). */
  function tint(hex) {
    let c = tintCache.get(hex);
    if (c) return c;
    let [r, g, b] = parseHex(hex);
    const n = sky.dark;
    const w = sky.warm * (1 - n * 0.6);
    // Sabah ve akşamüstü: turuncu-pembe altın saat.
    r *= 1 + 0.13 * w; g *= 1 - 0.03 * w; b *= 1 - 0.12 * w;
    if (sky.over) {
      const o = sky.over;
      const lum = r * 0.3 + g * 0.55 + b * 0.15;
      r = (r + (lum - r) * o * 0.8) * (1 - o * 0.25);
      g = (g + (lum - g) * o * 0.8) * (1 - o * 0.25);
      b = (b + (lum - b) * o * 0.8) * (1 - o * 0.2);
    }
    if (pal().snow && n > 0) {
      // Kışın beyaz kar gece aşırı parlak mavi kalmasın; sakin lacivert-gri tona insin.
      r = r * (1 - 0.76 * n) + 12 * n;
      g = g * (1 - 0.70 * n) + 18 * n;
      b = b * (1 - 0.56 * n) + 34 * n;
    } else {
      r = r * (1 - 0.64 * n) + 14 * n;
      g = g * (1 - 0.56 * n) + 20 * n;
      b = b * (1 - 0.32 * n) + 44 * n;
    }
    c = `rgb(${clamp255(r)},${clamp255(g)},${clamp255(b)})`;
    tintCache.set(hex, c);
    return c;
  }

  // ---------- mevsimler ----------
  function currentSeason() {
    const v = view().season || 'auto';
    if (v !== 'auto') return v;
    const m = new Date().getMonth() + 1;
    if (m >= 3 && m <= 5) return 'ilkbahar';
    if (m >= 6 && m <= 8) return 'yaz';
    if (m >= 9 && m <= 11) return 'sonbahar';
    return 'kis';
  }
  const PALETTES = {
    yaz: {
      meadow: ['#86bf5e', '#5f9d46'], meadowTuft: '#5a9140', top: '#a3d168', check: '#9ac661', tuft: '#7fb04c',
      lipL: '#6ea443', lipR: '#5a8c37', path: '#e6d3a3', pathEdge: '#cdb27c',
      soil: '#8f6a40', furrow: '#73522f', flowers: 90,
      trees: [['#5fae4a', '#7cc95c'], ['#4f9c49', '#6dbb57'], ['#78b844', '#97d15a'], ['#3f8f52', '#5aaa66']],
    },
    ilkbahar: {
      meadow: ['#93cc66', '#69a84c'], meadowTuft: '#63a046', top: '#aedb70', check: '#a4d267', tuft: '#88bd52',
      lipL: '#74ad47', lipR: '#5f933a', path: '#e8d6a8', pathEdge: '#cfb582',
      soil: '#8f6a40', furrow: '#73522f', flowers: 220, blossom: true,
      trees: [['#66b84e', '#86d264'], ['#f2a7c3', '#fbc9dc'], ['#7cc04c', '#9ad95f'], ['#f6c1d4', '#fde0ea']],
    },
    sonbahar: {
      meadow: ['#b7b35c', '#8d8a42'], meadowTuft: '#8a8236', top: '#c7c46c', check: '#bdba63', tuft: '#a39f4d',
      lipL: '#9a9844', lipR: '#837f37', path: '#e2cc98', pathEdge: '#c6a873',
      soil: '#8f6a40', furrow: '#73522f', flowers: 25, leaves: true,
      trees: [['#d9822b', '#f0a43a'], ['#c0532b', '#e07a3a'], ['#d9b02b', '#f0cf4a'], ['#a8662c', '#cf8a3c']],
    },
    kis: {
      meadow: ['#eef3f7', '#d6dfe8'], meadowTuft: '#c9d4de', top: '#f1f5f9', check: '#e7edf3', tuft: '#d3dde6',
      lipL: '#f4f7fa', lipR: '#dfe7ee', path: '#ddd6c8', pathEdge: '#c9c0ae',
      soil: '#e3e9ef', furrow: '#cbd5de', flowers: 0, snow: true,
      trees: [['#4f8a5f', '#e9f0f5'], ['#4a7f58', '#f1f5f8'], ['#5a9468', '#e4ecf2'], ['#3f7a52', '#eef3f7']],
    },
  };
  const pal = () => PALETTES[currentSeason()] || PALETTES.yaz;

  // Işık hâlesi ve bulut gölgesi için önceden çizilmiş küçük resimler.
  function makeSprite(w, h, paint) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d'));
    return c;
  }
  const glowSprite = makeSprite(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,204,108,.85)');
    grad.addColorStop(0.28, 'rgba(255,182,78,.32)');
    grad.addColorStop(0.65, 'rgba(255,164,56,.08)');
    grad.addColorStop(1, 'rgba(255,155,48,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  // Fener ve pencerelerin yere düşen ışığı (izometrik yassı elips).
  const poolSprite = makeSprite(128, 64, (g) => {
    g.setTransform(1, 0, 0, 0.5, 0, 0);
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,200,120,.9)');
    grad.addColorStop(0.45, 'rgba(255,170,80,.36)');
    grad.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
  const cloudSprite = makeSprite(256, 128, (g) => {
    for (const [x, y, r] of [[80, 70, 52], [130, 56, 62], [180, 72, 48], [120, 84, 50]]) {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(10,30,20,.55)');
      grad.addColorStop(1, 'rgba(10,30,20,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 128);
    }
  });

  // Işık hâlesi canlı katmandır: önbelleğe girmez, sahnenin üstüne 'screen' ile karışır.
  function glow(x, y, r, alpha) {
    const a = alpha * (pal().snow ? 0.72 : 1);
    if (a <= 0.01 || paint === 'static') return;
    live(() => {
      ctx.save();
      // 'screen' üst üste binen ışıkları sert beyaza patlatmadan yumuşakça doygunlaştırır.
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(glowSprite, x - r, y - r, r * 2, r * 2);
      ctx.restore();
    });
  }

  // ---------- sahne ve yerleşim ----------
  function fitStage() {
    // innerWidth değil: iPad / telefon tarayıcıları 1080 px'lik sahne yüzünden innerWidth'i
    // ekrandan büyük bildirir ve köy taşar. clientWidth gerçek ekran genişliğidir.
    const root = document.documentElement;
    const W = root.clientWidth || window.innerWidth;
    const H = root.clientHeight || window.innerHeight;
    // Ekran 9:16'dan genişse sahne yanlara uzar: yükseklik oranları (TikTok'un yorum alanı
    // y ≥ 1300) değişmez, köy ve başlık ortadaki güvenli sütunda kalır.
    const wide = Math.round((STAGE_H * W) / Math.max(1, H));
    const nextW = Math.max(SAFE_W, Math.min(STAGE_W_MAX, wide));
    const changed = nextW !== STAGE_W;
    STAGE_W = nextW;
    // Önce sahne genişliği ve --yan yazılır; yerleşim (başlığın yüksekliği) yeni ölçüyle hesaplanır.
    stage.style.width = `${STAGE_W}px`;
    canvas.style.width = `${STAGE_W}px`;
    stage.style.setProperty('--yan', `${(STAGE_W - SAFE_W) / 2}px`);
    if (changed && snap) computeLayout();
    // Dokunmatik ekran yatay tutuluyorsa TikTok yayını telefonda küçük, yatay bir kutu olur.
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('yatay', !!touch && W > H);
    const s = Math.min(W / STAGE_W, H / STAGE_H);
    stage.style.transform = `translate(${(W - STAGE_W * s) / 2}px, ${(H - STAGE_H * s) / 2}px) scale(${s})`;
    pixelRatio = Math.max(0.5, Math.min(2, (window.devicePixelRatio || 1) * s));
    canvas.width = Math.round(STAGE_W * pixelRatio);
    canvas.height = Math.round(STAGE_H * pixelRatio);
    mainCtx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    groundKey = '';
  }

  function computeLayout() {
    const hud = $('hud');
    const hudBottom = hud.offsetTop + hud.offsetHeight;
    labelTop = hudBottom + 8;
    const help = $('help');
    help.style.top = `${hudBottom + 16}px`;
    const helpBottom = hudBottom + 16 + help.offsetHeight;
    $('feed').style.top = `${helpBottom + 22}px`;
    if (!snap) return;

    const top = helpBottom + 24;
    const availH = MAP_BOTTOM - top;
    const view = computeView();
    const gw = view.w;
    const gh = view.h;
    const span = gw + gh;
    const crop = sideCrop(view);
    // Elmas genişliği: span·tw/2; yüksekliği: span·tw/4 + üstte bina payı + altta toprak kalınlığı.
    // Adanın sol ve sağ uçları (yalnızca boş çimen) ekranın dışına taşabilir; köy böylece daha büyük görünür.
    const HEADROOM = 1.1;
    const tw = Math.min((SAFE_W - 40) * 2 / (span - crop * 2), availH / (span / 4 + HEADROOM + 0.5));
    const hw = tw / 2;
    const hh = tw / 4;
    const D = Math.max(14, tw * 0.5);
    const headroom = tw * HEADROOM;
    const mapH = headroom + span * hh + D;
    const oy = top + (availH - mapH) / 2 + headroom;
    const ox = STAGE_W / 2 - (gw - gh) * hh;
    L = { tw, hw, hh, D, ox, oy, gw, gh, vx: view.x, vy: view.y, viewKey: view.key, fieldTop: oy + span * hh + D + 34 };
    groundKey = '';
    initClouds();
  }

  /**
   * Kamera, ızgaranın tamamını değil köyün dolu kısmını (çevresinde biraz boşlukla) gösterir.
   * Böylece köy küçükken binalar telefonda büyük görünür; köy büyüdükçe kamera uzaklaşır.
   */
  function computeView() {
    const G = snap.grid;
    const MIN = 9;
    const MARGIN = 2;
    let x0 = G.width;
    let y0 = G.height;
    let x1 = -1;
    let y1 = -1;
    for (const b of snap.buildings) {
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x); y1 = Math.max(y1, b.y);
    }
    if (x1 < 0) {
      x0 = x1 = Math.floor(G.width / 2);
      y0 = y1 = Math.floor(G.height / 2);
    }
    const size = Math.min(Math.max(G.width, G.height), Math.max(MIN, x1 - x0 + 1 + MARGIN * 2, y1 - y0 + 1 + MARGIN * 2));
    const w = Math.min(G.width, size);
    const h = Math.min(G.height, size);
    const cx = (x0 + x1 + 1) / 2;
    const cy = (y0 + y1 + 1) / 2;
    const x = Math.max(0, Math.min(G.width - w, Math.round(cx - w / 2)));
    const y = Math.max(0, Math.min(G.height - h, Math.round(cy - h / 2)));
    return { x, y, w, h, key: `${x},${y},${w},${h}` };
  }

  /**
   * Adanın sol ve sağ köşesinden ekran dışına taşabilecek kısım (ızgara birimi, en fazla 1).
   * Köşelerde bina varsa kırpılmaz: en dıştaki binayla köşe arasında yarım kare pay bırakılır.
   */
  function sideCrop(v) {
    let slack = Infinity;
    for (const b of snap.buildings) {
      const d = (b.x - v.x) - (b.y - v.y);
      slack = Math.min(slack, d - 1 + v.h, v.w - (d + 1));
    }
    return Math.max(0, Math.min(1, slack - 0.5));
  }

  /** Nokta ekranda görünüyor mu (adanın kırpılan uçlarında köylü durmasın). */
  function onScreen(q) {
    const x = iso(q.gx, q.gy).x;
    return x > 30 && x < STAGE_W - 30;
  }

  // gx, gy: ızgaradaki mutlak konum; ekranda kameranın köşesine göre çizilir.
  const iso = (gx, gy, z = 0) => {
    const x = gx - L.vx;
    const y = gy - L.vy;
    return { x: L.ox + (x - y) * L.hw, y: L.oy + (x + y) * L.hh - z };
  };
  /** Bir karenin merkezine (o) göre ızgara birimiyle (a, b) ve piksel yüksekliğiyle (z) nokta. */
  const pt = (o, a, b, z) => [o.x + (a - b) * L.hw, o.y + (a + b) * L.hh - z];

  function plazaGrid() {
    const m = snap.buildings.find((b) => b.type === 'meydan');
    if (m) return { gx: m.x + 0.5, gy: m.y + 0.5 };
    return { gx: Math.floor(snap.grid.width / 2) + 0.5, gy: Math.floor(snap.grid.height / 2) + 0.5 };
  }

  // ---------- çizim temelleri ----------
  function path(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function poly(pts, color, raw = false) {
    path(pts);
    ctx.fillStyle = raw ? color : tint(color);
    ctx.fill();
  }
  function ellipse(x, y, rx, ry, color, raw = false) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
    ctx.fillStyle = raw ? color : tint(color);
    ctx.fill();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /**
   * Şeklin dış hattına ince koyu kontur: iç içe duran binalar birbirinden ayrılsın.
   * Noktaların dış bükey zarfı çizilir (kutu, çatı ve piramit için tam dış hat budur).
   */
  const OUTLINE = 'rgba(40,28,30,.42)';
  function outline(pts) {
    const h = hull(pts);
    if (h.length < 3) return;
    path(h);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = Math.max(1, L.tw * 0.014);
    const join = ctx.lineJoin;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.lineJoin = join;
  }
  /** Noktaların dış bükey zarfı (hep aynı dönüş yönünde; birleşik gölge yolu için önemli). */
  function hull(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    const upper = [];
    for (const q of p) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
      lower.push(q);
    }
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
      upper.push(q);
    }
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }

  /**
   * İzometrik kutu. a, b: ızgara biriminde yarı genişlik; cx, cy: karedeki konum;
   * z0, h: piksel. Sol ön yüz (+b) orta, sağ ön yüz (+a) koyu, üst yüz açık tonda.
   */
  function box(o, { a, b, cx = 0, cy = 0, z0 = 0, h }, color, top) {
    const A0 = cx - a;
    const A1 = cx + a;
    const B0 = cy - b;
    const B1 = cy + b;
    const z1 = z0 + h;
    poly([pt(o, A0, B1, z0), pt(o, A1, B1, z0), pt(o, A1, B1, z1), pt(o, A0, B1, z1)], shade(color, -0.06));
    poly([pt(o, A1, B0, z0), pt(o, A1, B1, z0), pt(o, A1, B1, z1), pt(o, A1, B0, z1)], shade(color, -0.22));
    if (top !== null) poly([pt(o, A0, B0, z1), pt(o, A1, B0, z1), pt(o, A1, B1, z1), pt(o, A0, B1, z1)], top || shade(color, 0.08));
    outline([pt(o, A0, B1, z0), pt(o, A1, B1, z0), pt(o, A1, B0, z0), pt(o, A1, B0, z1), pt(o, A0, B0, z1), pt(o, A0, B1, z1)]);
  }

  /** Beşik çatı: mahya +b yönünde uzanır, alın üçgeni sol ön yüzde görünür. */
  function gable(o, { a, b, wa, zw, rh, cx = 0, cy = 0 }, roof, wall) {
    const A0 = cx - a;
    const A1 = cx + a;
    const B0 = cy - b;
    const B1 = cy + b;
    const zr = zw + rh;
    poly([pt(o, cx - wa, B1, zw), pt(o, cx + wa, B1, zw), pt(o, cx, B1, zr)], shade(wall, -0.06));
    poly([pt(o, A0, B0, zw), pt(o, cx, B0, zr), pt(o, cx, B1, zr), pt(o, A0, B1, zw)], shade(roof, 0.1));
    poly([pt(o, cx, B0, zr), pt(o, A1, B0, zw), pt(o, A1, B1, zw), pt(o, cx, B1, zr)], shade(roof, -0.14));
    // Kiremit sıraları: saçağa paralel ince çizgiler (karlı kısımda çizilmez).
    ctx.strokeStyle = tint(shade(roof, -0.3));
    ctx.lineWidth = Math.max(1, L.tw * 0.01);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    for (const f of pal().snow ? [0.15, 0.3] : [0.18, 0.36, 0.54, 0.72]) {
      for (const Ae of [A0, A1]) {
        const ga = Ae + (cx - Ae) * f;
        const z = zw + rh * f;
        ctx.moveTo(...pt(o, ga, B0, z));
        ctx.lineTo(...pt(o, ga, B1, z));
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (pal().snow) {
      // Çatıda kar: mahyadan saçağa doğru üst kısım beyaz.
      const k = 0.55;
      const za = zr - rh * k;
      poly([pt(o, cx - a * k, B0, za), pt(o, cx, B0, zr), pt(o, cx, B1, zr), pt(o, cx - a * k, B1, za)], '#f4f8fb');
      poly([pt(o, cx, B0, zr), pt(o, cx + a * k, B0, za), pt(o, cx + a * k, B1, za), pt(o, cx, B1, zr)], '#dfe8f0');
    }
    outline([pt(o, A0, B0, zw), pt(o, cx, B0, zr), pt(o, A1, B0, zw), pt(o, A1, B1, zw), pt(o, cx, B1, zr), pt(o, A0, B1, zw)]);
    moonEdge(pt(o, cx, B0, zr), pt(o, cx, B1, zr));
    // Saçak çizgisi
    ctx.strokeStyle = tint(shade(roof, -0.35));
    ctx.lineWidth = Math.max(1, L.tw * 0.025);
    ctx.beginPath();
    ctx.moveTo(...pt(o, A0, B1, zw));
    ctx.lineTo(...pt(o, cx, B1, zr));
    ctx.lineTo(...pt(o, A1, B1, zw));
    ctx.stroke();
  }

  /** Piramit çatı (dört yüz, arkadakiler önce). */
  function pyramid(o, { a, b, zw, rh, cx = 0, cy = 0 }, roof) {
    const apex = pt(o, cx, cy, zw + rh);
    const c00 = pt(o, cx - a, cy - b, zw);
    const c10 = pt(o, cx + a, cy - b, zw);
    const c11 = pt(o, cx + a, cy + b, zw);
    const c01 = pt(o, cx - a, cy + b, zw);
    poly([c00, c10, apex], shade(roof, 0.12));
    poly([c00, c01, apex], shade(roof, 0.05));
    poly([c01, c11, apex], shade(roof, -0.02));
    poly([c10, c11, apex], shade(roof, -0.18));
    if (pal().snow) {
      const k = 0.5;
      const m = (p) => [apex[0] + (p[0] - apex[0]) * k, apex[1] + (p[1] - apex[1]) * k];
      poly([m(c01), m(c11), apex], '#f4f8fb');
      poly([m(c10), m(c11), apex], '#dfe8f0');
      poly([m(c00), m(c01), apex], '#eef3f7');
    }
    outline([c00, c10, c11, c01, apex]);
    moonEdge(apex, c01);
  }

  /** Gece ay ışığı çatı mahyasını ve kenarını ince soğuk bir çizgiyle aydınlatır (siluet seçilsin). */
  function moonEdge(p0, p1) {
    const n = sky.night;
    if (n < 0.2) return;
    ctx.strokeStyle = `rgba(190,208,255,${0.55 * n})`;
    ctx.lineWidth = Math.max(1, L.tw * 0.018);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.stroke();
  }

  const faceB = (o, B, u0, u1, z0, z1, cx = 0) => [pt(o, cx + u0, B, z0), pt(o, cx + u1, B, z0), pt(o, cx + u1, B, z1), pt(o, cx + u0, B, z1)];
  const faceA = (o, A, u0, u1, z0, z1, cy = 0) => [pt(o, A, cy + u0, z0), pt(o, A, cy + u1, z0), pt(o, A, cy + u1, z1), pt(o, A, cy + u0, z1)];
  const centerOf = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

  /** Pencere: gündüz cam, gece (lit ise) sarı ışık ve hâle. */
  function windowQ(pts, lit = true, warmth = '#ffd27a') {
    poly(pts, '#3f5368');
    const n = sky.night;
    if (lit && n > 0.05) {
      ctx.globalAlpha = Math.min(1, n * 1.1);
      poly(pts, warmth, true);
      ctx.globalAlpha = 1;
      const [x, y] = centerOf(pts);
      glow(x, y, L.tw * 0.18, n * 0.14);
    } else {
      // Camda küçük bir parıltı
      ctx.globalAlpha = 0.35;
      poly([pts[0], pts[1], [(pts[1][0] + pts[2][0]) / 2, (pts[1][1] + pts[2][1]) / 2], [(pts[0][0] + pts[3][0]) / 2, (pts[0][1] + pts[3][1]) / 2]], '#9fc3e0');
      ctx.globalAlpha = 1;
    }
  }

  /** Bacadan yükselen duman (durumsuz, zamana bağlı). */
  function smoke(x, y, seed, now, strength = 1) {
    if (!fx('smoke') || paint === 'static') return;
    live(() => smokeNow(x, y, seed, now, strength));
  }
  function smokeNow(x, y, seed, now, strength) {
    const u = L.tw;
    for (let k = 0; k < 3; k++) {
      const t = ((now / 3200) + seed + k / 3) % 1;
      const px = x + t * u * 0.3 + Math.sin(now / 700 + seed * 9 + k) * u * 0.03;
      const py = y - t * u * 0.9 * strength;
      // Gece duman aşağıdan pencere ışığını alır: sıcak gri, gündüz açık gri.
      const night = sky.night > 0.3;
      ctx.globalAlpha = (1 - t) * (night ? 0.3 : 0.38 - sky.night * 0.2) * Math.min(1, t * 5);
      ellipse(px, py, u * (0.04 + 0.08 * t) * strength, u * (0.035 + 0.07 * t) * strength, night ? '#9a8c86' : '#eceef0', night);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- zemin (önbellekli) ----------
  let groundKey = '';
  const groundCv = document.createElement('canvas');

  function renderGround() {
    const key = `${L.viewKey}|${L.tw.toFixed(2)}|${tintKey}|${pixelRatio}|${JSON.stringify(plazaGrid())}|${transparent}|${currentSeason()}`;
    if (key === groundKey) return;
    groundKey = key;
    groundCv.width = Math.round(STAGE_W * pixelRatio);
    groundCv.height = Math.round(STAGE_H * pixelRatio);
    const g = groundCv.getContext('2d');
    g.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    g.clearRect(0, 0, STAGE_W, STAGE_H);
    const prevCtx = ctx;
    ctx = g;
    try {
      if (!transparent) drawMeadow();
      drawFieldSoil();
      drawIsland();
    } finally {
      ctx = prevCtx;
    }
  }

  function drawMeadow() {
    const P = pal();
    const grad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    grad.addColorStop(0, tint(P.meadow[0]));
    grad.addColorStop(1, tint(P.meadow[1]));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    // Çimen öbekleri ve kır çiçekleri (kışın kar tümsekleri)
    if (P.snow) {
      snowMounds(170, (i) => [rand01(i * 3.1) * STAGE_W, rand01(i * 7.7 + 1) * STAGE_H], 10);
      return;
    }
    ctx.strokeStyle = tint(P.meadowTuft);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 260; i++) {
      const x = rand01(i * 3.1) * STAGE_W;
      const y = rand01(i * 7.7 + 1) * STAGE_H;
      ctx.moveTo(x - 6, y - 8);
      ctx.lineTo(x, y);
      ctx.lineTo(x + 6, y - 9);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1, y - 12);
    }
    ctx.stroke();
    const flowers = P.leaves ? ['#d9822b', '#c0532b', '#e0b13a'] : ['#ffffff', '#ffe066', '#ff9ec7', '#c9a7ff'];
    for (let i = 0; i < P.flowers; i++) {
      const x = rand01(i * 5.3 + 2) * STAGE_W;
      const y = rand01(i * 2.9 + 3) * STAGE_H;
      ellipse(x, y, 4, 3, flowers[i % flowers.length]);
    }
  }

  /** Kar tümsekleri: altta mavi gölge, üstte beyaz kubbe ve küçük parıltı. */
  function snowMounds(count, at, size) {
    for (let i = 0; i < count; i++) {
      const [x, y] = at(i);
      const r = size * (0.7 + rand01(i * 5.9) * 0.6);
      ctx.globalAlpha = 0.7;
      ellipse(x + r * 0.3, y + r * 0.1, r * 1.1, r * 0.3, '#d2dde8');
      ctx.globalAlpha = 1;
      ellipse(x, y, r, r * 0.3, '#f8fbfd');
      ellipse(x - r * 0.35, y - r * 0.08, r * 0.3, r * 0.08, '#ffffff');
    }
  }

  function fieldLines() {
    const gap = 40;
    const start = L.fieldTop - STAGE_W * 0.5 - gap * 2;
    return { gap, start };
  }

  function drawFieldSoil() {
    const top = L.fieldTop;
    if (top > STAGE_H) return;
    const P = pal();
    ctx.fillStyle = tint(P.soil);
    ctx.fillRect(0, top, STAGE_W, STAGE_H - top);
    const { gap, start } = fieldLines();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, STAGE_W, STAGE_H - top);
    ctx.clip();
    ctx.strokeStyle = tint(P.furrow);
    ctx.lineWidth = 14;
    ctx.beginPath();
    for (let c = start; c < STAGE_H + gap; c += gap) {
      ctx.moveTo(-20, c - 10);
      ctx.lineTo(STAGE_W + 20, c + (STAGE_W + 20) * 0.5);
    }
    ctx.stroke();
    ctx.restore();
    // Tarlanın üst kenarında ahşap çit
    const fence = '#b08455';
    ctx.strokeStyle = tint(shade(fence, -0.1));
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, top - 8);
    ctx.lineTo(STAGE_W, top - 8);
    ctx.moveTo(0, top - 18);
    ctx.lineTo(STAGE_W, top - 18);
    ctx.stroke();
    ctx.fillStyle = tint(fence);
    for (let x = 12; x < STAGE_W; x += 54) {
      roundRect(x - 4, top - 30, 8, 30, 3);
      ctx.fill();
    }
  }

  function drawIsland() {
    const { gw, gh, D, tw, vx, vy } = L;
    const P = pal();
    const n = iso(vx, vy);
    const e = iso(vx + gw, vy);
    const s = iso(vx + gw, vy + gh);
    const w = iso(vx, vy + gh);
    // Yumuşak gölge
    ctx.save();
    ctx.shadowColor = 'rgba(20,40,10,.35)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 18;
    path([[n.x, n.y], [e.x, e.y], [e.x, e.y + D], [s.x, s.y + D], [w.x, w.y + D], [w.x, w.y]]);
    ctx.fillStyle = tint('#6f4b2e');
    ctx.fill();
    ctx.restore();
    // Toprak kenarları: çimen şeridi, kökler, toprak ve kil katmanları, altta taşlar
    drawIslandSide(w, s, D, P, 0, 0);
    drawIslandSide(s, e, D, P, -0.16, 1);

    // Çimen üst yüzey ve hafif kareli doku
    poly([[n.x, n.y], [e.x, e.y], [s.x, s.y], [w.x, w.y]], P.top);
    // Kareli doku yarı saydam: ızgara hissi verir ama göze batmaz.
    ctx.globalAlpha = P.snow ? 0.35 : 0.5;
    ctx.fillStyle = tint(P.check);
    for (let ty = vy; ty < vy + gh; ty++) {
      for (let tx = vx + (ty % 2); tx < vx + gw; tx += 2) {
        const a = iso(tx, ty);
        const b = iso(tx + 1, ty);
        const c = iso(tx + 1, ty + 1);
        const d = iso(tx, ty + 1);
        path([[a.x, a.y], [b.x, b.y], [c.x, c.y], [d.x, d.y]]);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Meydandan dört yöne toprak yol ve meydan alanı
    const p = plazaGrid();
    const path1 = P.path;
    const edge = P.pathEdge;
    const strip = (pts) => {
      poly(pts.map(([x, y]) => [x, y + 2]), edge);
      poly(pts, path1);
    };
    const pw = 0.17;
    strip([[vx, p.gy - pw], [vx + gw, p.gy - pw], [vx + gw, p.gy + pw], [vx, p.gy + pw]].map(([x, y]) => { const q = iso(x, y); return [q.x, q.y]; }));
    strip([[p.gx - pw, vy], [p.gx + pw, vy], [p.gx + pw, vy + gh], [p.gx - pw, vy + gh]].map(([x, y]) => { const q = iso(x, y); return [q.x, q.y]; }));
    const c = iso(p.gx, p.gy);
    const rx = 1.35 * tw * Math.SQRT1_2;
    ellipse(c.x, c.y + 2, rx, rx / 2, edge);
    ellipse(c.x, c.y, rx, rx / 2, path1);
    drawRoadDetail(p, pw, edge);
    drawCobbles(c, rx, path1);

    // Çimen öbekleri (kışın kar tümsekleri)
    if (P.snow) {
      const count = Math.min(220, gw * gh * 0.45);
      snowMounds(count, (i) => { const q = iso(vx + rand01(i * 1.7 + 9) * gw, vy + rand01(i * 4.3 + 5) * gh); return [q.x, q.y]; }, tw * 0.07);
    }
    ctx.strokeStyle = tint(P.tuft);
    ctx.lineWidth = Math.max(1.5, tw * 0.04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const tufts = P.snow ? 0 : Math.min(400, gw * gh * 0.7);
    for (let i = 0; i < tufts; i++) {
      const q = iso(vx + rand01(i * 1.7 + 9) * gw, vy + rand01(i * 4.3 + 5) * gh);
      const k = tw * 0.08;
      ctx.moveTo(q.x - k, q.y - k);
      ctx.lineTo(q.x, q.y);
      ctx.lineTo(q.x + k, q.y - k * 1.2);
    }
    ctx.stroke();
    if (P.leaves || P.blossom) {
      const cols = P.leaves ? ['#d9822b', '#c0532b', '#e0b13a'] : ['#ffffff', '#ff9ec7', '#ffe066'];
      const n = Math.min(260, gw * gh * 0.5);
      for (let i = 0; i < n; i++) {
        const q = iso(vx + rand01(i * 3.7 + 2) * gw, vy + rand01(i * 6.1 + 7) * gh);
        ellipse(q.x, q.y, tw * 0.035, tw * 0.02, cols[i % cols.length]);
      }
    }
  }

  /** Toprak yolda iki tekerlek izi ve serpiştirilmiş çakıllar (zemin önbelleğinde). */
  function drawRoadDetail(p, pw, edge) {
    const { vx, vy, gw, gh, tw } = L;
    const line = (x0, y0, x1, y1) => {
      const a = iso(x0, y0);
      const b = iso(x1, y1);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    };
    ctx.strokeStyle = tint(shade(edge, -0.08));
    ctx.lineWidth = Math.max(1, tw * 0.018);
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    for (const k of [-0.07, 0.07]) {
      line(vx, p.gy + k, vx + gw, p.gy + k);
      line(p.gx + k, vy, p.gx + k, vy + gh);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    const pebbles = Math.round((gw + gh) * 3);
    for (let i = 0; i < pebbles; i++) {
      const along = rand01(i * 2.9 + 3);
      const across = (rand01(i * 6.7 + 1) - 0.5) * pw * 1.7;
      const q = i % 2 ? iso(vx + along * gw, p.gy + across) : iso(p.gx + across, vy + along * gh);
      ellipse(q.x, q.y, tw * 0.018, tw * 0.011, shade(edge, (i % 3) * 0.1 - 0.12));
    }
  }

  /** Meydan çevresinde halka halka arnavut kaldırımı taşları. */
  function drawCobbles(c, rx, base) {
    const tw = L.tw;
    for (let ring = 0; ring < 4; ring++) {
      const k = 0.94 - ring * 0.13;
      const count = Math.round(34 * k);
      for (let i = 0; i < count; i++) {
        const ang = ((i + (ring % 2) * 0.5) / count) * Math.PI * 2;
        const x = c.x + Math.cos(ang) * rx * k;
        const y = c.y + Math.sin(ang) * (rx / 2) * k;
        ellipse(x, y, tw * 0.05, tw * 0.024, shade(base, ((i + ring) % 3) * 0.05 - 0.1));
      }
    }
  }

  /**
   * Adanın bir yan yüzü (p0'dan p1'e uzanan üst kenar, D derinlik). Katmanlar dalgalı sınırlarla
   * çizilir; side: 0 sol ön (aydınlık), 1 sağ ön (gölgede, dk kadar koyu).
   */
  function drawIslandSide(p0, p1, D, P, dk, side) {
    const N = 28;
    const at = (t, d) => [p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t + d];
    const wave = (t, k, amp) => Math.sin(t * k + side * 2.1 + k) * amp + Math.sin(t * k * 2.3 + side) * amp * 0.5;
    // Üst sınırı top(t), alt sınırı bot(t) olan katman
    const band = (top, bot, color) => {
      const pts = [];
      for (let i = 0; i <= N; i++) pts.push(at(i / N, top(i / N)));
      for (let i = N; i >= 0; i--) pts.push(at(i / N, bot(i / N)));
      poly(pts, shade(color, dk));
    };
    const lip = D * 0.24;
    const b1 = (t) => D * 0.5 + wave(t, 9, D * 0.05);
    const b2 = (t) => D * 0.76 + wave(t, 13, D * 0.04);
    band(() => 0, () => D, '#9b6c44'); // gövde
    band(() => lip * 0.6, b1, '#7a5233'); // koyu üst toprak
    band(b1, b2, '#ad7a4c'); // kil
    band(b2, () => D, '#8d8276'); // taşlı alt katman
    // Kökler: üst topraktan aşağı sarkan ince kıvrık çizgiler
    ctx.strokeStyle = tint(shade('#5a3a22', dk));
    ctx.lineWidth = Math.max(1, D * 0.035);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const t = rand01(i * 3.3 + side * 17) * 0.94 + 0.03;
      const len = D * (0.15 + rand01(i * 5.1 + side) * 0.25);
      const [x0, y0] = at(t, lip);
      const bend = (rand01(i * 7.7) - 0.5) * D * 0.25;
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x0 + bend, y0 + len * 0.5, x0 + bend * 0.4, y0 + len);
    }
    ctx.stroke();
    // Taşlar: alt katmanda ve alt kenardan taşan
    const stones = Math.max(6, Math.round(Math.hypot(p1.x - p0.x, p1.y - p0.y) / (D * 0.9)));
    for (let i = 0; i < stones; i++) {
      const t = (i + 0.2 + rand01(i * 2.7 + side * 9) * 0.6) / stones;
      const d = D * (0.82 + rand01(i * 4.1 + side) * 0.2);
      const r = D * (0.07 + rand01(i * 6.3 + side * 3) * 0.08);
      const [x, y] = at(t, d);
      ellipse(x, y, r * 1.3, r, shade('#7d746a', dk - 0.05));
      ellipse(x - r * 0.25, y - r * 0.3, r * 0.75, r * 0.5, shade('#a59c90', dk));
    }
    // Çimen şeridi ve kenardan sarkan çimen uçları (kışın kar saçağı)
    band(() => 0, (t) => lip + wave(t, 21, D * 0.03), side ? P.lipR : P.lipL);
    const tufts = Math.round(N * 1.6);
    const tuftColor = shade(side ? P.lipR : P.lipL, -0.04);
    for (let i = 0; i < tufts; i++) {
      const t = (i + rand01(i * 1.9 + side)) / tufts;
      const [x, y] = at(t, lip * 0.9);
      const hgt = D * (0.08 + rand01(i * 3.7 + side * 5) * 0.12);
      const wdt = D * 0.06;
      poly([[x - wdt, y - 1], [x + wdt, y - 1], [x + wdt * 0.2, y + hgt]], tuftColor);
    }
  }

  // ---------- canlı katmanlar: tarla, bulut gölgeleri, ateş böcekleri ----------
  /*
   * Alttaki tarla binlerce başaktan oluşur; her karede çizmek pahalı. Başaklar ekin durumu, ışık
   * ya da yerleşim değişince bir kez ayrı tuvale çizilir. Rüzgâr açıksa tarla ince yatay
   * şeritler hâlinde, her şerit biraz farklı kaydırılarak kopyalanır (dalga gibi sallanır).
   *
   * Ekin oranı her beğenide biraz artar. Tarla o oranla yeniden çizilseydi yoğun beğenide
   * önbellek her olayda bozulur, kare süresi fırlardı. Bu yüzden büyüme FIELD_STEPS kademeye
   * yuvarlanır: bir kademe 1 pikselden az boy farkı, gözle seçilmez.
   */
  const fieldCv = document.createElement('canvas');
  let fieldKey = '';
  const FIELD_PAD = 12; // şeritler kayınca kenarda boşluk kalmasın
  const FIELD_BAND = 12;
  const FIELD_STEPS = 20;

  function drawField(now) {
    const top = L.fieldTop;
    if (top > STAGE_H - 10) return;
    const g = Math.round(Math.max(0, Math.min(1, Number(snap.crop) || 0)) * FIELD_STEPS) / FIELD_STEPS;
    const grow = 0.35 + 0.65 * g;
    const rTop = Math.floor(top - 40);
    const pr = pixelRatio;
    const key = `${g}|${tintKey}|${rTop}|${pr}|${currentSeason()}|${STAGE_W}`;
    if (key !== fieldKey) {
      fieldKey = key;
      const cw = Math.ceil((STAGE_W + FIELD_PAD * 2) * pr);
      const ch = Math.ceil((STAGE_H - rTop) * pr);
      const fc = fieldCv.getContext('2d');
      if (fieldCv.width !== cw || fieldCv.height !== ch) {
        fieldCv.width = cw;
        fieldCv.height = ch;
      } else {
        fc.setTransform(1, 0, 0, 1, 0, 0);
        fc.clearRect(0, 0, cw, ch);
      }
      fc.setTransform(pr, 0, 0, pr, FIELD_PAD * pr, -rTop * pr);
      const prev = ctx;
      ctx = fc;
      try {
        drawFieldStems(top, g, grow, pr, rTop);
      } finally {
        ctx = prev;
      }
    }
    const w = STAGE_W + FIELD_PAD * 2;
    if (!fx('sway')) {
      ctx.drawImage(fieldCv, -FIELD_PAD, rTop, w, STAGE_H - rTop);
      return;
    }
    for (let y = rTop; y < STAGE_H; y += FIELD_BAND) {
      const h = Math.min(FIELD_BAND, STAGE_H - y);
      const dx = Math.sin(now / 850 + y * 0.02) * 5 * grow;
      ctx.drawImage(fieldCv, 0, (y - rTop) * pr, w * pr, h * pr, dx - FIELD_PAD, y, w, h);
    }
  }

  /*
   * Bütün başak öbekleri aynı biçimdedir. Bu yüzden bir öbeğin sapları ve başları iki küçük
   * resme bir kez çizilir, tarlaya yalnızca kopyalanır. Binlerce eğri ve elipsi her seferinde
   * piksele dökmekten yaklaşık üç kat ucuz; kademe geçişindeki takılma hafifler.
   * Kopyalar tam piksele oturtulur (bulanıklaşmasın); önce bütün saplar, sonra bütün başlar
   * kopyalanır, eskiden olduğu gibi başlar sapların üstünde kalır.
   */
  const stemSprite = document.createElement('canvas');
  const headSprite = document.createElement('canvas');

  function drawFieldStems(top, g, grow, pr, rTop) {
    const hgt = 38 * grow;
    const rx = 3 * grow + 1.5;
    const ry = 8 * grow + 2;
    // Öbeğin dibi (x, y) resimde (ox, oy) cihaz pikselindedir.
    const half = 7 + rx + 3;
    const up = hgt + 5 + 3 + ry + 3;
    const ox = Math.ceil(half * pr);
    const oy = Math.ceil(up * pr);
    const sw = ox * 2;
    const sh = oy + Math.ceil(4 * pr);
    const stems = new Path2D();
    const heads = new Path2D();
    for (const k of [-7, 0, 7]) {
      const tipY = -hgt - (k === 0 ? 5 : 0);
      stems.moveTo(k * 0.4, 0);
      stems.quadraticCurveTo(k, -hgt * 0.5, k, tipY);
      heads.moveTo(k + rx, tipY - 3);
      heads.ellipse(k, tipY - 3, rx, ry, 0, 0, Math.PI * 2);
    }
    for (const [cv, paint] of [[stemSprite, (c) => {
      c.lineWidth = 2.4;
      c.lineCap = 'round';
      c.strokeStyle = tint(lerpHex('#5f9a35', '#b8963a', g));
      c.stroke(stems);
    }], [headSprite, (c) => {
      c.fillStyle = tint(lerpHex('#86c04a', '#f0c449', g));
      c.fill(heads);
    }]]) {
      cv.width = sw;
      cv.height = sh;
      const c = cv.getContext('2d');
      c.setTransform(pr, 0, 0, pr, ox, oy);
      paint(c);
    }

    const spots = [];
    const { gap, start } = fieldLines();
    const sp = 48;
    let row = 0;
    for (let c = start; c < STAGE_H + gap; c += gap, row++) {
      for (let x = (row % 2) * (sp / 2) - 10; x < STAGE_W + 20; x += sp) {
        const y = c + x * 0.5 + gap / 2 - 10;
        if (y < top + 22 || y > STAGE_H + 40) continue;
        spots.push(Math.round((x + FIELD_PAD) * pr) - ox, Math.round((y - rTop) * pr) - oy);
      }
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const sprite of [stemSprite, headSprite]) {
      for (let i = 0; i < spots.length; i += 2) ctx.drawImage(sprite, spots[i], spots[i + 1]);
    }
    ctx.restore();
  }

  const clouds = [];
  function initClouds() {
    clouds.length = 0;
    for (let i = 0; i < 4; i++) {
      clouds.push({ x: rand01(i + 11) * STAGE_W, y: 400 + rand01(i + 21) * 1100, s: 1.6 + rand01(i + 31) * 1.4, v: 10 + rand01(i + 41) * 10 });
    }
  }
  function drawCloudShadows(dt) {
    const a = fx('clouds') ? 0.22 * sky.light : 0;
    for (const c of clouds) {
      c.x += c.v * dt;
      c.y += c.v * dt * 0.35;
      const w = 256 * c.s;
      if (c.x - w / 2 > STAGE_W + 40) {
        c.x = -w / 2 - 40;
        c.y = 300 + Math.random() * 1100;
      }
      if (a > 0.01) {
        ctx.globalAlpha = a;
        ctx.drawImage(cloudSprite, c.x - w / 2, c.y - w / 4, w, w / 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawFireflies(now) {
    const n = sky.night;
    const weather = view().weather || 'acik';
    // Kışın ya da yağışlı havada ateş böceği çıkmaz (kar üstünde beyaz leke yapmasın).
    if (n < 0.3 || !L || !fx('fireflies') || pal().snow || weather === 'yagmur' || weather === 'kar') return;
    for (let i = 0; i < 24; i++) {
      const gx = L.vx + rand01(i * 2.3) * L.gw + Math.sin(now / 2300 + i) * 0.8;
      const gy = L.vy + rand01(i * 5.1) * L.gh + Math.cos(now / 2900 + i * 1.7) * 0.8;
      const p = iso(gx, gy, L.tw * (0.3 + 0.2 * Math.sin(now / 900 + i)));
      const blink = 0.5 + 0.5 * Math.sin(now / 400 + i * 2.1);
      glow(p.x, p.y, L.tw * 0.14, n * blink * 0.55);
      ctx.globalAlpha = n * blink;
      ellipse(p.x, p.y, 2, 2, '#fbffb0', true);
      ctx.globalAlpha = 1;
    }
  }

  // ---------- binalar ----------
  /*
   * Güneşe göre düşen gölgeler. Güneş gün boyu arkadan geçer: sabah gölge sağ öne (+a),
   * öğlen kısa ve tam öne, akşam uzun ve sol öne (+b) düşer. Bütün gölgeler tek bir yola
   * eklenip bir kez boyanır; üst üste binen gölgeler daha koyu leke yapmaz.
   */
  function sunShadow() {
    const t = Math.max(0, Math.min(1, (sky.hours - 6) / 13));
    const phi = t * Math.PI / 2;
    const len = 0.35 + 0.95 * (2 * Math.abs(t - 0.5)) ** 2;
    return { da: Math.cos(phi) * len, db: Math.sin(phi) * len };
  }
  // Gölge için taban yarı ölçüleri (ızgara birimi) ve gölge veren yükseklik (kare boyu cinsinden).
  const SHADOW = {
    ev: [0.29, 0.26, 0.58],
    ev2: [0.31, 0.27, 0.85],
    cesme: [0.3, 0.3, 0.28],
    firin: [0.3, 0.28, 0.55],
    kahvehane: [0.32, 0.28, 0.48],
    dugun_salonu: [0.4, 0.34, 0.75],
    degirmen: [0.22, 0.22, 0.95],
    okul: [0.42, 0.28, 0.6],
    hamam: [0.36, 0.32, 0.45],
    meydan: [0.12, 0.12, 1.25],
  };
  let shadowPath = null;
  let aoInner = null;
  let aoOuter = null;
  let dirtPath = null;
  let sunDir = { da: 0, db: 0 };
  function addShadow(o, b) {
    if (raising.has(b.id)) return;
    const key = b.type === 'ev' && (b.level || 1) >= 2 ? 'ev2' : b.type;
    const [A, B, H] = SHADOW[key] || (BIG.has(b.type) ? [0.38, 0.34, 0.6] : SHADOW.ev);
    const sa = sunDir.da * H;
    const sb = sunDir.db * H;
    const pts = [];
    for (const [ga, gb] of [[-A, -B], [A, -B], [A, B], [-A, B]]) {
      pts.push(pt(o, ga, gb, 0), pt(o, ga + sa, gb + sb, 0));
    }
    const h = hull(pts);
    shadowPath.moveTo(h[0][0], h[0][1]);
    for (let i = 1; i < h.length; i++) shadowPath.lineTo(h[i][0], h[i][1]);
    shadowPath.closePath();
    // Duvar dibinde ön iki kenar boyunca yumuşak koyuluk: bina yere otursun.
    // (Arka kenarlar binanın altında kalır; dikdörtgen yalnızca öne doğru genişletilir.)
    for (const [path, e] of [[aoInner, 0.035], [aoOuter, 0.085]]) {
      const q = [pt(o, -A, -B, 0), pt(o, A + e, -B, 0), pt(o, A + e, B + e, 0), pt(o, -A, B + e, 0)];
      path.moveTo(q[0][0], q[0][1]);
      for (let i = 1; i < 4; i++) path.lineTo(q[i][0], q[i][1]);
      path.closePath();
    }
  }
  function fillShadows() {
    // Kapı önü patikaları gölgelerin altında kalır.
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = tint(pal().path);
    ctx.fill(dirtPath);
    ctx.fillStyle = tint('#1d3312');
    ctx.globalAlpha = 0.1 + 0.15 * sky.light;
    ctx.fill(shadowPath);
    ctx.globalAlpha = 0.08;
    ctx.fill(aoOuter);
    ctx.globalAlpha = 0.14;
    ctx.fill(aoInner);
    ctx.globalAlpha = 1;
    shadowPath = aoInner = aoOuter = dirtPath = null;
  }

  /** Evin kapısından karenin ön kenarına uzanan kısa toprak patika. */
  function addDoorPath(o, bb) {
    const q = [pt(o, -0.06, bb, 0), pt(o, 0.06, bb, 0), pt(o, 0.08, 0.5, 0), pt(o, -0.08, 0.5, 0)];
    dirtPath.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < 4; i++) dirtPath.lineTo(q[i][0], q[i][1]);
    dirtPath.closePath();
  }

  /** Binanın zemin katmanı (meydan taşları, dere, gölge) — köylülerden önce çizilir. */
  function drawBuildingGround(b, o, now) {
    const u = L.tw;
    switch (b.type) {
      case 'meydan': {
        const rx = 0.62 * u * Math.SQRT1_2 * 1.4;
        ellipse(o.x, o.y + 4, rx, rx / 2, '#a99c84');
        ellipse(o.x, o.y, rx, rx / 2, '#d9cfbb');
        ctx.strokeStyle = tint('#c4b89f');
        ctx.lineWidth = Math.max(1, u * 0.02);
        for (const k of [0.72, 0.45]) {
          ctx.beginPath();
          ctx.ellipse(o.x, o.y, rx * k, (rx / 2) * k, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }
      case 'kopru':
        drawStream(o, now);
        break;
      default:
        break;
    }
    if (b.type !== 'kopru') addShadow(o, b);
    if (b.type === 'ev' && !pal().snow) addDoorPath(o, (b.level || 1) >= 3 ? 0.25 : 0.24);
    // İnşaat iskelesi sürerken bina henüz yok: yerde pencere ışığı da yanmaz.
    if (sky.night > 0.1 && !raising.has(b.id)) groundLights(b, o);
  }

  /**
   * Yağmurda boş karelerde su birikintileri: gökyüzünü yansıtan yassı elips ve düşen damlaların
   * halkaları. Yerleri kare konumundan hesaplanır (her açılışta aynı yerde).
   */
  function drawPuddles(now, occupied) {
    if ((view().weather || 'acik') !== 'yagmur' || pal().snow) return;
    const { vx, vy, gw, gh, tw } = L;
    ctx.lineWidth = Math.max(1, tw * 0.012);
    let n = 0;
    for (let i = 0; i < 40 && n < 12; i++) {
      const gx = vx + 0.5 + rand01(i * 3.7 + 11) * (gw - 1);
      const gy = vy + 0.5 + rand01(i * 5.3 + 17) * (gh - 1);
      if (occupied.has(`${Math.floor(gx)},${Math.floor(gy)}`)) continue;
      n++;
      const q = iso(gx, gy);
      const r = tw * (0.14 + rand01(i * 2.1) * 0.1);
      ctx.globalAlpha = 0.45;
      ellipse(q.x, q.y, r, r * 0.45, '#5f7b96');
      ctx.globalAlpha = 0.35;
      ellipse(q.x - r * 0.25, q.y - r * 0.1, r * 0.45, r * 0.12, '#c9dbea');
      // Damla halkaları: her birikintide farklı zamanda büyüyüp kaybolur.
      for (let k = 0; k < 2; k++) {
        const t = ((now / 1100) + rand01(i * 9.1 + k)) % 1;
        const rx = q.x + (rand01(i * 4.4 + k) - 0.5) * r;
        ctx.globalAlpha = (1 - t) * 0.7;
        ctx.strokeStyle = tint('#e2eef8');
        ctx.beginPath();
        ctx.ellipse(rx, q.y, r * 0.5 * t + 1, r * 0.22 * t + 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Köprünün altındaki dere: kıyı, kıyı taşları, akan parıltılar ve kıyı köpüğü; kışın buz. */
  function drawStream(o, now) {
    const u = L.tw;
    const ice = pal().snow;
    poly([pt(o, -0.3, -0.5, 0), pt(o, 0.3, -0.5, 0), pt(o, 0.3, 0.5, 0), pt(o, -0.3, 0.5, 0)], ice ? '#cfc6b6' : '#b99b6c');
    poly([pt(o, -0.24, -0.5, 0), pt(o, 0.24, -0.5, 0), pt(o, 0.24, 0.5, 0), pt(o, -0.24, 0.5, 0)], ice ? '#cfe6f2' : '#3f9fd8');
    // Ortası daha derin (koyu), kıyıya doğru açılır.
    if (!ice) poly([pt(o, -0.1, -0.5, 0), pt(o, 0.1, -0.5, 0), pt(o, 0.1, 0.5, 0), pt(o, -0.1, 0.5, 0)], '#3489c4');
    for (let i = 0; i < 6; i++) {
      const gb = -0.42 + i * 0.17;
      const side = i % 2 ? 0.27 : -0.27;
      const [x, y] = pt(o, side, gb, 0);
      ellipse(x, y, u * 0.035, u * 0.02, i % 3 ? '#9a9286' : '#b5ad9f');
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, u * 0.02);
    ctx.beginPath();
    if (ice) {
      // Buz çatlakları (sabit)
      ctx.strokeStyle = tint('#9fc3d8');
      for (const [a0, b0, a1, b1] of [[-0.18, -0.4, 0.05, -0.15], [0.05, -0.15, -0.02, 0.2], [-0.02, 0.2, 0.18, 0.42], [0.05, -0.15, 0.2, -0.05]]) {
        ctx.moveTo(...pt(o, a0, b0, 0));
        ctx.lineTo(...pt(o, a1, b1, 0));
      }
      ctx.stroke();
      return;
    }
    // Akıntıyla kayan parıltılar
    ctx.strokeStyle = tint('#bfe6fb');
    for (let k = 0; k < 6; k++) {
      const t = ((now / 2600) + k / 6) % 1;
      const gb = -0.46 + t * 0.92;
      const ga = -0.16 + (k % 3) * 0.12;
      ctx.moveTo(...pt(o, ga, gb, 0));
      ctx.lineTo(...pt(o, ga + 0.07, gb, 0));
    }
    ctx.stroke();
    // Kıyı köpüğü: iki kıyı boyunca hafifçe titreşen açık çizgi
    ctx.strokeStyle = tint('#e4f4fc');
    ctx.globalAlpha = 0.6 + 0.2 * Math.sin(now / 700);
    ctx.beginPath();
    for (const ga of [-0.23, 0.23]) {
      for (let i = 0; i < 5; i++) {
        const b0 = -0.48 + i * 0.2 + ((now / 5200) % 0.2);
        ctx.moveTo(...pt(o, ga, b0, 0));
        ctx.lineTo(...pt(o, ga, Math.min(0.5, b0 + 0.1), 0));
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Gece fenerlerin ve yanan pencerelerin yere düşen sıcak ışığı (köylülerin altında kalır). */
  function groundLights(b, o) {
    const u = L.tw;
    const n = sky.night;
    const pool = (ga, gb, r, k = 1) => {
      const [x, y] = pt(o, ga, gb, 0);
      const rr = u * r;
      ctx.globalAlpha = Math.min(1, n * 0.85 * k);
      ctx.drawImage(poolSprite, x - rr, y - rr / 2, rr * 2, rr);
    };
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    switch (b.type) {
      case 'meydan':
        for (const [ga, gb] of [[-0.52, 0.1], [0.1, -0.52], [0.52, 0.1], [0.1, 0.52]]) pool(ga, gb, 0.5);
        break;
      case 'kopru':
        for (const ga of [-0.5, 0.5]) pool(ga, 0.14, 0.4);
        break;
      case 'kahvehane':
      case 'dugun_salonu':
        pool(0, 0.55, 0.55, 1.1);
        break;
      case 'ev': {
        const v = hash(b.id);
        // drawHouse'taki pencere ışıklarıyla aynı seçim: ön ve yan pencereler.
        if ((v >>> 12) % 3 !== 0 || (v >>> 13) % 3 !== 0) pool(0, 0.5, 0.36, 0.8);
        if ((v >>> 14) % 2 === 0 || (v >>> 15) % 3 !== 0) pool(0.5, 0, 0.3, 0.6);
        break;
      }
      case 'cesme':
      case 'degirmen':
        break;
      default:
        pool(0, 0.5, 0.36, 0.7);
    }
    ctx.restore();
  }

  // 1. seviye kerpiç evlerin toprak tonları; taş evlerin zemin katı.
  const KERPIC = ['#e2c49a', '#d9b88c', '#e8cfa8', '#dcbf96'];
  const STONE = '#cdc3b3';
  const TIMBER = '#5e3d27';

  /**
   * Ev seviyeye göre büyür ve malzemesi değişir:
   *   1. seviye kerpiç ev (toprak sıva, saman izleri, ahşap lentolar)
   *   2. seviye taş ev (taş örgülü zemin kat, sıvalı üst kat)
   *   3. seviye cumbalı konak (ahşap çatkılı üst kat, payandalı cumba, bahçe)
   */
  function drawHouse(o, b, now) {
    const u = L.tw;
    const v = hash(b.id);
    const level = Math.max(1, Math.min(3, b.level || 1));
    const wall = level === 1 ? KERPIC[v % KERPIC.length] : WALLS[v % WALLS.length];
    const roof = b.roofColor || ROOFS[(v >>> 4) % ROOFS.length];
    const two = level >= 2;
    const a = level >= 3 ? 0.29 : 0.27;
    const bb = level >= 3 ? 0.25 : 0.24;
    const h = u * (two ? 0.62 : 0.4);
    const rh = u * 0.26;
    const zf = u * 0.36; // zemin katın üstü
    if (two) {
      box(o, { a, b: bb, h: zf }, STONE, null);
      stoneCourses(o, a, bb, zf);
      box(o, { a, b: bb, z0: zf, h: h - zf }, wall, null);
    } else {
      box(o, { a, b: bb, h }, wall, null);
      adobeMarks(o, a, bb, h, v, wall);
    }
    // Kapı ve pencereler
    const z0 = u * 0.17;
    const z1 = u * 0.29;
    poly(faceB(o, bb, -0.06, 0.06, 0, u * 0.21), '#7b4b2a');
    ellipse(...pt(o, 0.035, bb, u * 0.1), u * 0.008, u * 0.008, '#e5c07b');
    windowQ(faceB(o, bb, -0.22, -0.12, z0, z1), (v >>> 12) % 3 !== 0);
    windowQ(faceB(o, bb, 0.12, 0.22, z0, z1), (v >>> 13) % 3 !== 0);
    windowQ(faceA(o, a, -0.15, -0.03, z0, z1), (v >>> 14) % 2 === 0);
    windowQ(faceA(o, a, 0.05, 0.17, z0, z1), (v >>> 15) % 3 !== 0);
    if (level === 1) {
      // Kapı ve pencerelerin üstünde ahşap lento
      const lintel = '#6b4a35';
      poly(faceB(o, bb + 0.004, -0.08, 0.08, u * 0.21, u * 0.235), lintel);
      for (const [u0, u1] of [[-0.24, -0.1], [0.1, 0.24]]) poly(faceB(o, bb + 0.004, u0, u1, z1, z1 + u * 0.022), lintel);
      for (const [u0, u1] of [[-0.17, -0.01], [0.03, 0.19]]) poly(faceA(o, a + 0.004, u0, u1, z1, z1 + u * 0.022), lintel);
    }
    if (two) {
      // Katlar arası silme
      const band = level >= 3 ? TIMBER : shade(wall, -0.18);
      poly(faceB(o, bb + 0.005, -a, a, zf, zf + u * 0.025), band);
      poly(faceA(o, a + 0.005, -bb, bb, zf, zf + u * 0.025), shade(band, -0.15));
      const y0 = u * 0.43;
      const y1 = u * 0.55;
      if (level >= 3) {
        timberFrame(o, a, bb, zf + u * 0.025, h);
      } else {
        windowQ(faceB(o, bb, -0.18, -0.06, y0, y1), (v >>> 16) % 2 === 0);
        windowQ(faceB(o, bb, 0.06, 0.18, y0, y1), (v >>> 17) % 2 === 0);
      }
      windowQ(faceA(o, a, -0.1, 0.06, y0, y1), (v >>> 18) % 2 === 0);
    }
    // Saksı çiçekleri
    if ((v >>> 20) % 2 === 0 || level >= 2) {
      poly(faceB(o, bb + 0.02, 0.11, 0.23, z0 - u * 0.03, z0), '#a0583a');
      ellipse(...pt(o, 0.17, bb + 0.03, z0 + u * 0.005), u * 0.05, u * 0.022, ['#ff6b8b', '#ffd166', '#f78c6b'][(v >>> 21) % 3]);
    }
    // Kapının üstünde nazar boncuğu (evlerin yarısında)
    if ((v >>> 22) % 2 === 0) {
      const [nx, ny] = pt(o, 0, bb + 0.005, u * 0.245);
      ellipse(nx, ny, u * 0.022, u * 0.024, '#1f4fb4');
      ellipse(nx, ny, u * 0.015, u * 0.016, '#ffffff');
      ellipse(nx, ny, u * 0.009, u * 0.01, '#5fb7ff');
      ellipse(nx, ny, u * 0.004, u * 0.0045, '#111111');
    }
    if (level >= 3) drawCumba(o, bb, u, wall, roof, v);
    gable(o, { a: a + (level >= 3 ? 0.08 : 0.06), b: bb + (level >= 3 ? 0.06 : 0.04), wa: a, zw: h, rh }, roof, wall);
    // Baca ve duman
    const ccx = -0.13;
    const ccy = -0.1;
    box(o, { a: 0.04, b: 0.04, cx: ccx, cy: ccy, z0: h + rh * 0.4, h: rh * 0.9 }, '#9a7764');
    const [sx, sy] = pt(o, ccx, ccy, h + rh * 1.3);
    smoke(sx, sy, (v % 97) / 97, now);
    if (level >= 3) drawGarden(o, v, now);
    houseExtra(o, a, bb, h, rh, level, v);
    return h + rh;
  }

  /*
   * Evin kendine özgü süsü: ev numarasından (hash) sabit seçilir, her açılışta aynıdır.
   * Bazı evlerde süs yoktur. Leylek yuvası kışın boştur (leylekler göç eder).
   */
  function houseExtra(o, a, bb, h, rh, level, v) {
    const u = L.tw;
    const kind = (v >>> 24) % 6;
    if (kind === 0) {
      // Kapı yanında dizi dizi kırmızı biber
      const [x0, y0] = pt(o, -0.1, bb + 0.01, u * 0.23);
      ctx.strokeStyle = tint('#8a6a3a');
      ctx.lineWidth = Math.max(1, u * 0.006);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0, y0 + u * 0.13);
      ctx.stroke();
      for (let i = 0; i < 6; i++) ellipse(x0 + (i % 2 ? 1 : -1) * u * 0.008, y0 + u * (0.02 + i * 0.02), u * 0.012, u * 0.014, i % 3 ? '#c62828' : '#a61b1b');
    } else if (kind === 1 && level >= 2) {
      // Üst kat penceresinden sarkan kilim
      const q = faceA(o, a + 0.006, -0.11, 0.07, u * 0.33, u * 0.42);
      poly(q, '#b23a2e');
      poly(faceA(o, a + 0.008, -0.08, 0.04, u * 0.35, u * 0.4), '#e9b949');
      const [kx, ky] = centerOf(faceA(o, a + 0.01, -0.03, -0.01, u * 0.36, u * 0.39));
      ellipse(kx, ky, u * 0.015, u * 0.012, '#2e5e8c');
    } else if (kind === 2) {
      // Yan tarafta çamaşır ipi ve renkli çamaşırlar
      const [px, py] = pt(o, a + 0.18, -0.2, 0);
      ctx.strokeStyle = tint('#7a5a3c');
      ctx.lineWidth = Math.max(1, u * 0.014);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py - u * 0.3);
      const [wx, wy] = pt(o, a, -0.2, u * 0.3);
      ctx.moveTo(wx, wy);
      ctx.lineTo(px, py - u * 0.3);
      ctx.stroke();
      const cols = ['#e05a5a', '#4f8fd6', '#f2f2f2', '#f0b43c'];
      for (let i = 0; i < 3; i++) {
        const t = 0.22 + i * 0.26;
        const x = wx + (px - wx) * t;
        const y = wy + (py - u * 0.3 - wy) * t + u * 0.01;
        poly([[x - u * 0.025, y], [x + u * 0.025, y], [x + u * 0.025, y + u * 0.06], [x - u * 0.025, y + u * 0.06]], cols[(v + i) % cols.length]);
      }
    } else if (kind === 3) {
      // Mahyanın ucunda leylek yuvası (yazın içinde leylek)
      const [nx, ny] = pt(o, 0, -bb - 0.02, h + rh);
      ellipse(nx, ny, u * 0.06, u * 0.025, '#7a5634');
      ellipse(nx, ny - u * 0.008, u * 0.045, u * 0.015, '#5e3f24');
      if (!pal().snow) {
        ellipse(nx, ny - u * 0.04, u * 0.03, u * 0.022, '#fbfbf7');
        ellipse(nx + u * 0.012, ny - u * 0.035, u * 0.02, u * 0.012, '#222428');
        ellipse(nx - u * 0.024, ny - u * 0.07, u * 0.011, u * 0.011, '#fbfbf7');
        poly([[nx - u * 0.032, ny - u * 0.072], [nx - u * 0.032, ny - u * 0.066], [nx - u * 0.06, ny - u * 0.064]], '#e0582a');
      }
    }
  }

  /** Taş örgü: iki yüzde sıra sıra, her sırada kaydırılmış derzler. */
  function stoneCourses(o, a, bb, top) {
    const u = L.tw;
    const rows = 4;
    const rowH = top / rows;
    ctx.strokeStyle = tint(shade(STONE, -0.28));
    ctx.lineWidth = Math.max(1, u * 0.01);
    ctx.beginPath();
    for (let r = 1; r < rows; r++) {
      const z = rowH * r;
      ctx.moveTo(...pt(o, -a, bb, z));
      ctx.lineTo(...pt(o, a, bb, z));
      ctx.lineTo(...pt(o, a, -bb, z));
    }
    for (let r = 0; r < rows; r++) {
      const zA = rowH * r;
      const zB = rowH * (r + 1);
      const off = (r % 2) * 0.06;
      for (let g = -a + 0.06 + off; g < a - 0.02; g += 0.12) {
        ctx.moveTo(...pt(o, g, bb, zA));
        ctx.lineTo(...pt(o, g, bb, zB));
      }
      for (let g = -bb + 0.06 + off; g < bb - 0.02; g += 0.12) {
        ctx.moveTo(...pt(o, a, g, zA));
        ctx.lineTo(...pt(o, a, g, zB));
      }
    }
    ctx.stroke();
  }

  /** Kerpiç duvarda saman izleri (kısa koyu çizgiler, eve göre sabit). */
  function adobeMarks(o, a, bb, h, v, wall) {
    const u = L.tw;
    ctx.strokeStyle = tint(shade(wall, -0.2));
    ctx.lineWidth = Math.max(1, u * 0.01);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const g = -0.8 + rand01(v + i * 3.1) * 1.6;
      const z = h * (0.08 + rand01(v + i * 7.3) * 0.85);
      if (i % 2) {
        const ga = g * a;
        ctx.moveTo(...pt(o, ga, bb, z));
        ctx.lineTo(...pt(o, ga + 0.04, bb, z));
      } else {
        const gb = g * bb;
        ctx.moveTo(...pt(o, a, gb, z));
        ctx.lineTo(...pt(o, a, gb + 0.04, z));
      }
    }
    ctx.stroke();
  }

  /** Konağın üst katında ahşap çatkı: köşe dikmeleri, üst kiriş ve köşe payandaları. */
  function timberFrame(o, a, bb, z0, z1) {
    const u = L.tw;
    ctx.strokeStyle = tint(TIMBER);
    ctx.lineWidth = Math.max(1, u * 0.02);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const top = z1 - u * 0.015;
    // Üst kiriş
    ctx.moveTo(...pt(o, -a, bb, top));
    ctx.lineTo(...pt(o, a, bb, top));
    ctx.lineTo(...pt(o, a, -bb, top));
    // Dikmeler
    for (const [ga, gb] of [[-a + 0.01, bb], [a, bb], [a, -bb + 0.01], [a, 0]]) {
      ctx.moveTo(...pt(o, ga, gb, z0));
      ctx.lineTo(...pt(o, ga, gb, top));
    }
    // Köşe payandaları
    const d = 0.09;
    ctx.moveTo(...pt(o, -a + 0.01, bb, z0 + u * 0.02));
    ctx.lineTo(...pt(o, -a + 0.01 + d, bb, top));
    ctx.moveTo(...pt(o, a, -bb + 0.01, z0 + u * 0.02));
    ctx.lineTo(...pt(o, a, -bb + 0.01 + d, top));
    ctx.stroke();
  }

  /** Cumba: üst kattan öne taşan, payandalarla taşınan pencereli çıkıntı. */
  function drawCumba(o, bb, u, wall, roof, v) {
    const ca = 0.15;
    const depth = 0.07;
    const cy = bb + depth;
    const z0 = u * 0.41;
    const z1 = u * 0.6;
    // Payandalar
    ctx.strokeStyle = tint(TIMBER);
    ctx.lineWidth = Math.max(1.5, u * 0.022);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const ga of [-ca + 0.03, ca - 0.03]) {
      ctx.moveTo(...pt(o, ga, bb, z0 - u * 0.09));
      ctx.lineTo(...pt(o, ga, bb + depth * 2, z0));
    }
    ctx.stroke();
    box(o, { a: ca, b: depth, cx: 0, cy, z0, h: z1 - z0 }, wall, shade(roof, -0.1));
    // Cumbanın alt ve üst ahşap kuşağı
    poly(faceB(o, cy + depth + 0.003, -ca, ca, z0, z0 + u * 0.022), TIMBER);
    poly(faceB(o, cy + depth + 0.003, -ca, ca, z1 - u * 0.02, z1), TIMBER);
    const w0 = z0 + u * 0.05;
    const w1 = z1 - u * 0.045;
    windowQ(faceB(o, cy + depth, -0.12, -0.02, w0, w1), (v >>> 16) % 2 === 0);
    windowQ(faceB(o, cy + depth, 0.02, 0.12, w0, w1), (v >>> 17) % 2 === 0);
    windowQ(faceA(o, ca, -0.035, 0.035, w0, w1, cy), (v >>> 19) % 2 === 0);
  }

  /** Bahçeli konak: önde alçak çit, çalı ve çiçekler. */
  function drawGarden(o, v, now) {
    const u = L.tw;
    const wood = '#c79a68';
    ctx.strokeStyle = tint(shade(wood, -0.15));
    ctx.lineWidth = Math.max(1, u * 0.022);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const e = 0.47;
    for (const z of [0.05, 0.1]) {
      ctx.moveTo(...pt(o, -e, e, u * z));
      ctx.lineTo(...pt(o, e, e, u * z));
      ctx.lineTo(...pt(o, e, -e, u * z));
    }
    for (let i = 0; i <= 8; i++) {
      const t = -e + (i / 8) * 2 * e;
      ctx.moveTo(...pt(o, t, e, 0));
      ctx.lineTo(...pt(o, t, e, u * 0.12));
      ctx.moveTo(...pt(o, e, t, 0));
      ctx.lineTo(...pt(o, e, t, u * 0.12));
    }
    ctx.stroke();
    const P = pal();
    const bush = P.snow ? '#e9f0f5' : P.leaves ? '#c9822f' : '#5aa64a';
    const [bx, by] = pt(o, 0.36, 0.33, 0);
    ellipse(bx, by - u * 0.06, u * 0.07, u * 0.06, bush);
    ellipse(bx + u * 0.02, by - u * 0.09, u * 0.04, u * 0.03, shade(bush, 0.2));
    if (!P.snow) {
      for (let i = 0; i < 5; i++) {
        const [fx0, fy0] = pt(o, -0.38 + i * 0.12, 0.4, 0);
        ellipse(fx0, fy0 - u * 0.02, u * 0.018, u * 0.018, ['#ff6b8b', '#ffd166', '#ffffff', '#c9a7ff'][(v + i) % 4]);
      }
    }
  }

  /** Dalgalanan Türk bayrağı (direğin dibi x, y). */
  function drawFlag(x, y, pole, now) {
    live(() => drawFlagNow(x, y, pole, now));
  }
  function drawFlagNow(x, y, pole, now) {
    const u = L.tw;
    ctx.strokeStyle = tint('#d9d9d9');
    ctx.lineWidth = Math.max(1, u * 0.02);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - pole);
    ctx.stroke();
    const fw = u * 0.3;
    const fh = u * 0.19;
    const wave = (t) => Math.sin(now / 260 - t * 4) * u * 0.025 * t;
    ctx.beginPath();
    ctx.moveTo(x, y - pole);
    for (let i = 1; i <= 8; i++) ctx.lineTo(x + (fw * i) / 8, y - pole + wave(i / 8));
    for (let i = 8; i >= 0; i--) ctx.lineTo(x + (fw * i) / 8, y - pole + fh + wave(i / 8));
    ctx.closePath();
    ctx.fillStyle = tint('#e30a17');
    ctx.fill();
    const mx = x + fw * 0.38;
    const my = y - pole + fh / 2 + wave(0.38);
    ellipse(mx, my, fh * 0.26, fh * 0.26, '#ffffff');
    ellipse(mx + fh * 0.07, my, fh * 0.21, fh * 0.21, '#e30a17');
    ellipse(mx + fh * 0.3, my, fh * 0.07, fh * 0.07, '#ffffff');
  }

  function drawFountain(o, b, now) {
    const u = L.tw;
    const stone = '#c9c1b2';
    box(o, { a: 0.32, b: 0.32, h: u * 0.11 }, stone, '#ddd6c8');
    const ice = pal().snow; // Kışın havuz donar, su fışkırmaz; tasın kenarında buz sarkıtları olur.
    const shimmer = 0.5 + 0.5 * Math.sin(now / 500);
    poly([pt(o, -0.26, -0.26, u * 0.11), pt(o, 0.26, -0.26, u * 0.11), pt(o, 0.26, 0.26, u * 0.11), pt(o, -0.26, 0.26, u * 0.11)], ice ? '#d4eaf5' : lerpHex('#4aa6dc', '#7cc8ee', shimmer));
    box(o, { a: 0.05, b: 0.05, z0: u * 0.11, h: u * 0.3 }, '#e2dccf');
    box(o, { a: 0.13, b: 0.13, z0: u * 0.41, h: u * 0.05 }, stone, ice ? '#e2f1f8' : '#6dbbe8');
    if (ice) {
      for (const [ga, gb] of [[-0.1, 0.13], [0, 0.13], [0.1, 0.13], [0.13, -0.05], [0.13, 0.06]]) {
        const [x, y] = pt(o, ga, gb, u * 0.41);
        poly([[x - u * 0.012, y], [x + u * 0.012, y], [x, y + u * 0.06]], '#e8f6fd');
      }
      return u * 0.5;
    }
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const t = ((now / 900) + k / 8) % 1;
      const ga = Math.cos(ang) * 0.22 * t;
      const gb = Math.sin(ang) * 0.22 * t;
      const z = u * (0.47 + 0.12 * t - 0.42 * t * t);
      const [x, y] = pt(o, ga, gb, z);
      ctx.globalAlpha = 0.9;
      ellipse(x, y, u * 0.022, u * 0.03, '#c9ecff');
    }
    ctx.globalAlpha = 1;
    const [tx, ty] = pt(o, 0, 0, u * 0.52);
    ellipse(tx, ty, u * 0.03, u * 0.05, '#e3f6ff');
    return u * 0.6;
  }

  function drawBakery(o, b, now) {
    const u = L.tw;
    const wall = '#e3ab7a';
    const a = 0.28;
    const bb = 0.26;
    const h = u * 0.38;
    box(o, { a, b: bb, h }, wall, null);
    poly(faceB(o, bb, -0.08, 0.06, 0, u * 0.22), '#6e3f24');
    // Fırının ağzı: gündüz de içi kor gibi yanar.
    const oven = faceA(o, a, -0.12, 0.12, u * 0.06, u * 0.2);
    poly(oven, '#5a2c1a');
    live(() => {
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(now / 120 + b.id);
      poly(faceA(o, a, -0.09, 0.09, u * 0.07, u * 0.16), '#ff8a2a', true);
      ctx.globalAlpha = 1;
    });
    glow(...centerOf(oven), u * 0.25, 0.18 + sky.night * 0.3);
    windowQ(faceB(o, bb, 0.12, 0.22, u * 0.17, u * 0.29));
    // Ekmek tabelası
    const [ex, ey] = pt(o, -0.17, bb, u * 0.3);
    ellipse(ex, ey, u * 0.07, u * 0.035, '#d9973f');
    ellipse(ex, ey - u * 0.008, u * 0.055, u * 0.022, '#f0c070');
    pyramid(o, { a: a + 0.05, b: bb + 0.05, zw: h, rh: u * 0.22 }, '#8d4a33');
    box(o, { a: 0.055, b: 0.055, cx: 0.12, cy: -0.12, z0: h + u * 0.05, h: u * 0.3 }, '#a35e3f');
    const [sx, sy] = pt(o, 0.12, -0.12, h + u * 0.36);
    smoke(sx, sy, (b.id % 13) / 13, now, 1.4);
    return h + u * 0.36;
  }

  function drawCoffeehouse(o, b, now) {
    const u = L.tw;
    const wall = '#efe3cb';
    const a = 0.3;
    const bb = 0.26;
    const h = u * 0.38;
    box(o, { a, b: bb, h }, wall, null);
    box(o, { a: a + 0.04, b: bb + 0.04, z0: h, h: u * 0.06 }, '#7a563f');
    poly(faceB(o, bb, -0.07, 0.07, 0, u * 0.22), '#6b3f2a');
    windowQ(faceB(o, bb, -0.25, -0.12, u * 0.08, u * 0.24));
    windowQ(faceB(o, bb, 0.12, 0.25, u * 0.08, u * 0.24));
    windowQ(faceA(o, a, -0.18, 0.18, u * 0.1, u * 0.27));
    // Çizgili tente
    const strips = 6;
    for (let i = 0; i < strips; i++) {
      const u0 = -a + (i / strips) * 2 * a;
      const u1 = -a + ((i + 1) / strips) * 2 * a;
      poly([pt(o, u0, bb, h * 0.86), pt(o, u1, bb, h * 0.86), pt(o, u1, bb + 0.15, h * 0.62), pt(o, u0, bb + 0.15, h * 0.62)], i % 2 ? '#f7f1e6' : '#d8453b');
    }
    // Önde masalar ve çay bardakları
    for (const ga of [-0.18, 0.18]) {
      const [x, y] = pt(o, ga, 0.42, 0);
      ctx.strokeStyle = tint('#5d4433');
      ctx.lineWidth = Math.max(1.5, u * 0.025);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - u * 0.12);
      ctx.stroke();
      ellipse(x, y - u * 0.12, u * 0.07, u * 0.035, '#f3ede2');
      ellipse(x - u * 0.02, y - u * 0.14, u * 0.012, u * 0.02, '#b9412b');
      ellipse(x + u * 0.025, y - u * 0.135, u * 0.012, u * 0.02, '#b9412b');
      ellipse(x + u * 0.09, y - u * 0.03, u * 0.03, u * 0.016, '#7a563f');
    }
    // Tente altında akşam ampulleri
    if (sky.night > 0.05) {
      for (let i = 0; i < 5; i++) {
        const [x, y] = pt(o, -a + 0.05 + i * ((2 * a - 0.1) / 4), bb + 0.15, h * 0.6);
        glow(x, y, u * 0.1, sky.night * 0.4);
      }
    }
    return h + u * 0.06;
  }

  function drawPlaza(o, b, now) {
    const u = L.tw;
    // Fenerler
    const lamps = [[-0.52, 0.1], [0.1, -0.52], [0.52, 0.1], [0.1, 0.52]];
    const drawLamp = ([ga, gb]) => {
      const [x, y] = pt(o, ga, gb, 0);
      ctx.strokeStyle = tint('#3c3f47');
      ctx.lineWidth = Math.max(1.5, u * 0.025);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - u * 0.4);
      ctx.stroke();
      ellipse(x, y - u * 0.42, u * 0.035, u * 0.04, sky.night > 0.1 ? '#ffe39a' : '#f2efe6', sky.night > 0.1);
      glow(x, y - u * 0.42, u * 0.28, sky.night * 0.42);
    };
    lamps.slice(0, 2).forEach(drawLamp);
    // Saat kulesi
    const stone = '#efe6d4';
    const th = u * 1.05;
    box(o, { a: 0.13, b: 0.13, h: u * 0.12 }, '#cbbfa9');
    box(o, { a: 0.1, b: 0.1, z0: u * 0.12, h: th - u * 0.12 }, stone, null);
    box(o, { a: 0.12, b: 0.12, z0: th - u * 0.24, h: u * 0.04 }, '#cbbfa9', null);
    poly(faceB(o, 0.1, -0.04, 0.04, u * 0.12, u * 0.3), '#6d4a35');
    // Saatler gerçek saati gösterir
    const h = sky.hours;
    for (const face of ['a', 'b']) {
      const c = face === 'b' ? pt(o, 0, 0.1, th - u * 0.12) : pt(o, 0.1, 0, th - u * 0.12);
      const r = u * 0.065;
      ellipse(c[0], c[1], r * 0.75, r, '#fdfbf5');
      live(() => {
        ctx.strokeStyle = tint('#2d2d36');
        ctx.lineWidth = Math.max(1, u * 0.018);
        ctx.lineCap = 'round';
        const hourA = ((h % 12) / 12) * Math.PI * 2;
        const minA = ((h % 1)) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(c[0], c[1]);
        ctx.lineTo(c[0] + Math.sin(hourA) * r * 0.4, c[1] - Math.cos(hourA) * r * 0.5);
        ctx.moveTo(c[0], c[1]);
        ctx.lineTo(c[0] + Math.sin(minA) * r * 0.6, c[1] - Math.cos(minA) * r * 0.8);
        ctx.stroke();
      });
      if (sky.night > 0.1) glow(c[0], c[1], u * 0.13, sky.night * 0.25);
    }
    pyramid(o, { a: 0.14, b: 0.14, zw: th, rh: u * 0.34 }, '#4f6d8f');
    // Bayrak direği ve dalgalanan bayrak
    const [fx, fy] = pt(o, 0, 0, th + u * 0.34);
    const pole = u * 0.32;
    drawFlag(fx, fy, pole, now);
    lamps.slice(2).forEach(drawLamp);
    return th + u * 0.34 + pole;
  }

  function drawBridge(o, b, now) {
    const u = L.tw;
    const N = 10;
    const span = 0.5;
    const half = 0.14;
    const zAt = (ga) => u * (0.06 + 0.18 * (1 - (ga / span) ** 2));
    const rail = (gb) => {
      ctx.strokeStyle = tint('#6e4a2a');
      ctx.lineWidth = Math.max(1.5, u * 0.025);
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const ga = -span + (i / N) * 2 * span;
        const [x, y] = pt(o, ga, gb, zAt(ga) + u * 0.12);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      for (let i = 0; i <= N; i += 2) {
        const ga = -span + (i / N) * 2 * span;
        ctx.moveTo(...pt(o, ga, gb, zAt(ga)));
        ctx.lineTo(...pt(o, ga, gb, zAt(ga) + u * 0.12));
      }
      ctx.stroke();
    };
    rail(-half);
    for (let i = 0; i < N; i++) {
      const g0 = -span + (i / N) * 2 * span;
      const g1 = -span + ((i + 1) / N) * 2 * span;
      poly([pt(o, g0, half, zAt(g0)), pt(o, g1, half, zAt(g1)), pt(o, g1, half, zAt(g1) - u * 0.06), pt(o, g0, half, zAt(g0) - u * 0.06)], '#7d5430');
      poly([pt(o, g0, -half, zAt(g0)), pt(o, g1, -half, zAt(g1)), pt(o, g1, half, zAt(g1)), pt(o, g0, half, zAt(g0))], i % 2 ? '#b98048' : '#a8713e');
    }
    rail(half);
    if (sky.night > 0.1) {
      for (const ga of [-span, span]) {
        const [x, y] = pt(o, ga, half, zAt(ga) + u * 0.14);
        ellipse(x, y, u * 0.025, u * 0.03, '#ffe39a', true);
        glow(x, y, u * 0.24, sky.night * 0.45);
      }
    }
    return u * 0.45;
  }

  function drawWeddingHall(o, b, now) {
    const u = L.tw;
    const wall = '#fcf7f1';
    const a = 0.36;
    const bb = 0.32;
    const h = u * 0.52;
    box(o, { a, b: bb, h }, wall, null);
    // Kemerli altın kapı
    poly(faceB(o, bb, -0.09, 0.09, 0, u * 0.3), '#e2b866');
    poly(faceB(o, bb, -0.065, 0.065, 0, u * 0.27), '#7a3b4f');
    for (const ga of [-0.26, -0.16, 0.16, 0.26]) windowQ(faceB(o, bb, ga - 0.035, ga + 0.035, u * 0.14, u * 0.36), true, '#ffc7a8');
    for (const gb of [-0.2, 0, 0.2]) windowQ(faceA(o, a, gb - 0.05, gb + 0.05, u * 0.14, u * 0.38), true, '#ffc7a8');
    gable(o, { a: a + 0.06, b: bb + 0.04, wa: a, zw: h, rh: u * 0.32 }, '#d9708f', wall);
    // Alında altın kalp
    const [hx, hy] = pt(o, 0, bb + 0.04, h + u * 0.13);
    live(() => {
      const s = u * 0.05 * (1 + 0.08 * Math.sin(now / 300));
      ctx.beginPath();
      ctx.moveTo(hx, hy + s * 0.9);
      ctx.bezierCurveTo(hx - s * 1.4, hy - s * 0.2, hx - s * 0.6, hy - s * 1.2, hx, hy - s * 0.4);
      ctx.bezierCurveTo(hx + s * 0.6, hy - s * 1.2, hx + s * 1.4, hy - s * 0.2, hx, hy + s * 0.9);
      ctx.fillStyle = tint('#f2c14e');
      ctx.fill();
    });
    // Saçak boyunca renkli flamalar / akşam ampulleri
    const N = 9;
    for (let i = 0; i <= N; i++) {
      const gb = -bb - 0.02 + (i / N) * (2 * bb + 0.04);
      const sag = Math.sin((i / N) * Math.PI) * u * 0.05;
      const [x, y] = pt(o, a + 0.07, gb, h - sag);
      if (i < N) {
        const [x2, y2] = pt(o, a + 0.07, gb + (2 * bb + 0.04) / N, h - Math.sin(((i + 1) / N) * Math.PI) * u * 0.05);
        poly([[x, y], [x2, y2], [(x + x2) / 2, (y + y2) / 2 + u * 0.06]], CONFETTI[i % CONFETTI.length]);
      }
      if (sky.night > 0.05) glow(x, y, u * 0.09, sky.night * 0.38);
    }
    return h + u * 0.32;
  }

  function drawWindmill(o, b, now) {
    const u = L.tw;
    const stone = '#f1ece2';
    box(o, { a: 0.24, b: 0.24, h: u * 0.08 }, '#bdb3a2');
    // Konik gövde: üst üste daralan kutular
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const k = 0.2 - i * 0.018;
      box(o, { a: k, b: k, z0: u * (0.08 + i * 0.14), h: u * 0.14 }, stone, i === steps - 1 ? undefined : null);
    }
    const top = u * (0.08 + steps * 0.14);
    poly(faceB(o, 0.2, -0.05, 0.05, u * 0.08, u * 0.3), '#6d4a35');
    windowQ(faceB(o, 0.164, -0.04, 0.04, u * 0.45, u * 0.55), true);
    windowQ(faceA(o, 0.146, -0.04, 0.04, u * 0.55, u * 0.65), true);
    pyramid(o, { a: 0.15, b: 0.15, zw: top, rh: u * 0.28 }, '#6b4a35');
    // Pervane: ön yüzde döner (rüzgâr kapalıysa yavaş).
    const [hx, hy] = pt(o, 0, 0.19, top - u * 0.02);
    const speed = fx('sway') ? 1 / 700 : 1 / 2600;
    const ang = now * speed;
    const len = u * 0.62;
    live(() => {
      for (let i = 0; i < 4; i++) {
        const t = ang + (i * Math.PI) / 2;
        const dx = Math.cos(t);
        const dy = Math.sin(t) * 0.92;
        const px = -dy;
        const py = dx;
        const w0 = u * 0.03;
        const w1 = u * 0.1;
        const sail = [
          [hx + dx * len * 0.2 + px * w0, hy + dy * len * 0.2 + py * w0],
          [hx + dx * len + px * w0, hy + dy * len + py * w0],
          [hx + dx * len + px * w1, hy + dy * len + py * w1],
          [hx + dx * len * 0.25 + px * w1, hy + dy * len * 0.25 + py * w1],
        ];
        poly(sail, '#f7f1e3');
        ctx.strokeStyle = tint('#6b4a35');
        ctx.lineWidth = Math.max(1.5, u * 0.025);
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + dx * len, hy + dy * len);
        ctx.stroke();
      }
      ellipse(hx, hy, u * 0.04, u * 0.04, '#4a3324');
    });
    return top + u * 0.6;
  }

  function drawSchool(o, b, now) {
    const u = L.tw;
    const wall = '#f5e7c6';
    const a = 0.4;
    const bb = 0.26;
    const h = u * 0.46;
    box(o, { a, b: bb, h }, wall, null);
    // Taban şeridi
    poly(faceB(o, bb + 0.003, -a, a, 0, u * 0.06), '#c98f5a');
    poly(faceA(o, a + 0.003, -bb, bb, 0, u * 0.06), '#a8744a');
    poly(faceB(o, bb, -0.07, 0.07, 0, u * 0.25), '#4d6f99');
    for (const ga of [-0.3, -0.18, 0.18, 0.3]) windowQ(faceB(o, bb, ga - 0.05, ga + 0.05, u * 0.16, u * 0.34));
    for (const gb of [-0.14, 0, 0.14]) windowQ(faceA(o, a, gb - 0.05, gb + 0.05, u * 0.16, u * 0.34));
    gable(o, { a: a + 0.05, b: bb + 0.04, wa: a, zw: h, rh: u * 0.22 }, '#c0453a', wall);
    // Zil kulesi
    box(o, { a: 0.06, b: 0.06, z0: h + u * 0.12, h: u * 0.12 }, wall, null);
    const [bx, by] = pt(o, 0, 0.06, h + u * 0.18);
    ellipse(bx, by, u * 0.03, u * 0.035, '#e0b13a');
    pyramid(o, { a: 0.08, b: 0.08, zw: h + u * 0.24, rh: u * 0.12 }, '#c0453a');
    // Bahçede bayrak direği
    const [fx2, fy2] = pt(o, -0.42, 0.42, 0);
    drawFlag(fx2, fy2, u * 0.75, now);
    return h + u * 0.4;
  }

  function drawDome(x, y, r, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI);
    ctx.ellipse(x, y, r, r * 0.95, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = tint(color);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.45, r * 0.3, r * 0.22, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = tint(shade(color, 0.3));
    ctx.fill();
    if (pal().snow) {
      ctx.beginPath();
      ctx.ellipse(x, y - r * 0.55, r * 0.7, r * 0.42, 0, Math.PI, Math.PI * 2);
      ctx.fillStyle = tint('#f4f8fb');
      ctx.fill();
    }
  }

  function drawHamam(o, b, now) {
    const u = L.tw;
    const stone = '#e9dcc5';
    const a = 0.36;
    const bb = 0.32;
    const h = u * 0.3;
    box(o, { a, b: bb, h }, stone, shade(stone, 0.05));
    // Taş sıraları
    ctx.strokeStyle = tint(shade(stone, -0.18));
    ctx.lineWidth = Math.max(1, u * 0.012);
    ctx.beginPath();
    for (const z of [0.1, 0.2]) {
      ctx.moveTo(...pt(o, -a, bb, u * z));
      ctx.lineTo(...pt(o, a, bb, u * z));
      ctx.lineTo(...pt(o, a, -bb, u * z));
    }
    ctx.stroke();
    poly(faceB(o, bb, -0.07, 0.07, 0, u * 0.22), '#7a4b31');
    poly(faceB(o, bb + 0.003, -0.09, 0.09, u * 0.22, u * 0.25), '#b98a5e');
    for (const gb of [-0.18, 0.18]) windowQ(faceA(o, a, gb - 0.05, gb + 0.05, u * 0.1, u * 0.2), true, '#ffcf8a');
    // Kubbeler
    const domes = [[-0.18, -0.16, 0.13], [0.18, -0.16, 0.11], [0, 0.05, 0.2]];
    for (const [ga, gb, r] of domes) {
      const [x, y] = pt(o, ga, gb, h);
      drawDome(x, y, u * r * 1.1, '#cfd6dc');
      // Fil gözü pencereler
      for (let i = 0; i < 3; i++) ellipse(x - u * r * 0.4 + i * u * r * 0.4, y - u * r * 0.55, u * 0.012, u * 0.01, '#fdf6d8');
    }
    const [tx, ty] = pt(o, 0, 0.05, h + u * 0.2);
    ellipse(tx, ty, u * 0.02, u * 0.03, '#e0b13a');
    // Buhar
    smoke(tx, ty - u * 0.02, (b.id % 7) / 7, now, 1.2);
    smoke(...pt(o, -0.18, -0.16, h + u * 0.14), (b.id % 5) / 5 + 0.3, now, 0.9);
    return h + u * 0.25;
  }

  // ---------- bina önbelleği ----------
  /*
   * Her binanın durağan kısmı (duvar, çatı, pencere, kontur) bir kez küçük bir tuvale çizilir
   * ve her karede yalnızca kopyalanır; üstüne canlı parçalar çizilir. Işık, mevsim, kare boyu,
   * konum ya da ev seviyesi/çatı rengi değişince o binanın resmi yeniden çizilir.
   * Kamera yakınlaştırırken (bulanık olmasın) ve bina doğarken önbellek kullanılmaz.
   * ?onbellek=0 önbelleği kapatır (karşılaştırma ve sorun giderme için).
   */
  const CACHE_OFF = params.get('onbellek') === '0';
  const NO_CACHE = new Set(['cesme']); // Su parıltısı sütunun altında kalıyor; tamamen canlı çizilir.
  const SPRITE_W = 0.62; // kare boyu (L.tw) cinsinden: merkezden sağa/sola
  const SPRITE_UP = 1.6; // merkezden yukarı
  const SPRITE_DOWN = 0.42; // merkezden aşağı
  const SPRITE_BUDGET = 24; // bir karede en fazla bu kadar bina yeniden çizilir (takılma olmasın)
  const spriteCache = new Map(); // bina id → { key, cv, x, y, w, h }
  let spriteBudget = SPRITE_BUDGET;

  function renderSprite(b, o, now, draw, old) {
    const u = L.tw;
    const pr = pixelRatio;
    // Ekran pikseline hizalı: kopyalanırken yeniden örneklenip bulanıklaşmasın.
    const dx0 = Math.floor((o.x - u * SPRITE_W) * pr);
    const dy0 = Math.floor((o.y - u * SPRITE_UP) * pr);
    const pw = Math.ceil(u * SPRITE_W * 2 * pr) + 2;
    const ph = Math.ceil(u * (SPRITE_UP + SPRITE_DOWN) * pr) + 2;
    const cv = old ? old.cv : document.createElement('canvas');
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
    }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pw, ph);
    g.setTransform(pr, 0, 0, pr, -dx0, -dy0);
    const prev = ctx;
    ctx = g;
    paint = 'static';
    try {
      draw(o, b, now);
    } finally {
      ctx = prev;
      paint = 'all';
    }
    return { cv, x: dx0 / pr, y: dy0 / pr, w: pw / pr, h: ph / pr };
  }

  function drawBuildingCached(b, o, now, draw) {
    if (CACHE_OFF || cam.k > 0 || NO_CACHE.has(b.type) || ctx !== mainCtx) return draw(o, b, now);
    const key = `${b.type}|${b.level || 1}|${b.roofColor || ''}|${tintKey}|${sky.night}|${currentSeason()}|${o.x}|${o.y}|${L.tw}|${pixelRatio}`;
    let e = spriteCache.get(b.id);
    if (!e || e.key !== key) {
      if (spriteBudget <= 0) return draw(o, b, now);
      spriteBudget--;
      e = renderSprite(b, o, now, draw, e);
      e.key = key;
      spriteCache.set(b.id, e);
    }
    ctx.drawImage(e.cv, e.x, e.y, e.w, e.h);
    // Canlı parçalar: çizim fonksiyonu yeniden çalışır ama yalnızca live() içindekiler çizilir.
    realCtx = ctx;
    ctx = nullCtx;
    paint = 'live';
    try {
      return draw(o, b, now);
    } finally {
      ctx = realCtx;
      paint = 'all';
    }
  }

  const DRAW = {
    ev: drawHouse, cesme: drawFountain, firin: drawBakery, kahvehane: drawCoffeehouse,
    meydan: drawPlaza, kopru: drawBridge, dugun_salonu: drawWeddingHall,
    degirmen: drawWindmill, okul: drawSchool, hamam: drawHamam,
  };

  // ---------- süslemeler ----------
  function drawTree(o, seed, now) {
    const u = L.tw;
    const v = hash(seed);
    ctx.globalAlpha = 0.18 + 0.1 * sky.light;
    const [tsx, tsy] = pt(o, sunDir.da * 0.3, sunDir.db * 0.3, 0);
    ellipse(tsx, tsy, u * 0.17, u * 0.07, '#1d3312');
    ctx.globalAlpha = 1;
    box(o, { a: 0.03, b: 0.03, h: u * 0.22 }, '#8b5e3c');
    const sway = fx('sway') ? Math.sin(now / 1200 + (v % 100)) * u * 0.018 : 0;
    const P = pal();
    if (v % 5 === 0) {
      // Çam: her mevsim yeşil, kışın uçları karlı.
      for (let k = 0; k < 3; k++) {
        const y = o.y - u * (0.2 + k * 0.14);
        const w = u * (0.2 - k * 0.045);
        const s = sway * (1 + k * 0.5);
        poly([[o.x - w + s, y], [o.x + w + s, y], [o.x + s * 1.3, y - u * 0.24]], k % 2 ? '#4f9c49' : '#3f8f52');
        if (P.snow) poly([[o.x - w * 0.45 + s * 1.1, y - u * 0.13], [o.x + w * 0.45 + s * 1.1, y - u * 0.13], [o.x + s * 1.3, y - u * 0.24]], '#f4f8fb');
      }
      return u * 0.7;
    }
    if (P.snow) {
      // Kışın yapraksız dallar, üstünde kar.
      ctx.strokeStyle = tint('#7a5236');
      ctx.lineWidth = Math.max(1.5, u * 0.03);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const tx = o.x + sway;
      const ty = o.y - u * 0.5;
      ctx.moveTo(o.x, o.y - u * 0.2);
      ctx.lineTo(tx, ty);
      for (const [dx, dy] of [[-0.14, 0.38], [0.13, 0.4], [-0.08, 0.5], [0.09, 0.52]]) {
        ctx.moveTo(o.x + sway * 0.6, o.y - u * (dy - 0.12));
        ctx.lineTo(o.x + u * dx + sway, o.y - u * dy);
      }
      ctx.stroke();
      ellipse(tx, ty, u * 0.05, u * 0.025, '#f4f8fb');
      return u * 0.6;
    }
    const [dark, light] = P.trees[v % P.trees.length];
    const s = (v % 3) * 0.02 + 1;
    ellipse(o.x - u * 0.06 + sway * 0.6, o.y - u * 0.3 * s, u * 0.14, u * 0.13, dark);
    ellipse(o.x + u * 0.07 + sway * 0.6, o.y - u * 0.31 * s, u * 0.13, u * 0.12, dark);
    ellipse(o.x + sway, o.y - u * 0.42 * s, u * 0.16, u * 0.15, light);
    ellipse(o.x - u * 0.04 + sway, o.y - u * 0.47 * s, u * 0.06, u * 0.05, shade(light, 0.25));
    if (v % 4 === 1) {
      // Meyve
      for (const [dx, dy] of [[-0.06, 0.36], [0.08, 0.4], [0.02, 0.48]]) ellipse(o.x + u * dx + sway, o.y - u * dy * s, u * 0.022, u * 0.022, '#e94b3c');
    }
    return u * 0.6;
  }

  function drawFence(o) {
    const u = L.tw;
    const wood = '#b08455';
    ctx.strokeStyle = tint(shade(wood, -0.15));
    ctx.lineWidth = Math.max(1.5, u * 0.03);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const z of [0.07, 0.14]) {
      ctx.moveTo(...pt(o, -0.24, 0, u * z));
      ctx.lineTo(...pt(o, 0.24, 0, u * z));
    }
    ctx.stroke();
    for (const ga of [-0.24, 0, 0.24]) box(o, { a: 0.02, b: 0.02, cx: ga, h: u * 0.18 }, wood);
    return u * 0.2;
  }

  function drawChicken(o, seed, now) {
    const u = L.tw;
    const v = hash(seed);
    const dir = v % 2 ? 1 : -1;
    const peck = Math.max(0, Math.sin(now / 300 + (v % 50))) ** 6;
    ctx.globalAlpha = 0.2;
    ellipse(o.x, o.y, u * 0.07, u * 0.03, '#1d3312');
    ctx.globalAlpha = 1;
    const body = v % 3 === 0 ? '#c98a4b' : '#fbfaf6';
    ellipse(o.x - dir * u * 0.04, o.y - u * 0.08, u * 0.035, u * 0.045, shade(body, -0.1));
    ellipse(o.x, o.y - u * 0.06, u * 0.07, u * 0.05, body);
    const hx = o.x + dir * u * (0.055 + peck * 0.02);
    const hy = o.y - u * (0.11 - peck * 0.07);
    ellipse(hx, hy, u * 0.032, u * 0.032, body);
    ellipse(hx, hy - u * 0.03, u * 0.015, u * 0.015, '#e0412f');
    poly([[hx + dir * u * 0.025, hy - u * 0.008], [hx + dir * u * 0.055, hy + u * 0.004], [hx + dir * u * 0.025, hy + u * 0.014]], '#f2a53a');
    return u * 0.18;
  }

  function decorPos(d, occupied) {
    let gx = L.vx + 0.3 + d.fx * (L.gw - 0.6);
    let gy = L.vy + 0.3 + d.fy * (L.gh - 0.6);
    const tx = Math.floor(gx);
    const ty = Math.floor(gy);
    if (occupied.has(`${tx},${ty}`)) {
      // Binanın üstüne düşen süs karenin köşesine kayar.
      gx = tx + (gx - tx < 0.5 ? 0.06 : 0.94);
      gy = ty + (gy - ty < 0.5 ? 0.06 : 0.94);
    }
    return { gx, gy };
  }

  // ---------- köylüler ----------
  function hashColor(uid, list) {
    return list[hash(uid) % list.length];
  }

  function randomPoint() {
    let q;
    for (let i = 0; i < 8; i++) {
      q = { gx: L.vx + 0.3 + Math.random() * (L.gw - 0.6), gy: L.vy + 0.3 + Math.random() * (L.gh - 0.6) };
      if (onScreen(q)) return q;
    }
    return q;
  }

  function syncWalkers() {
    if (!L) return;
    const ids = new Set(snap.villagers.map((v) => v.uid));
    for (const uid of walkers.keys()) if (!ids.has(uid)) walkers.delete(uid);
    for (const v of snap.villagers) {
      const w = walkers.get(v.uid);
      if (w) {
        w.nick = v.nick;
        applyLook(w, v);
        continue;
      }
      const p = randomPoint();
      const t = randomPoint();
      const hv = hash(v.uid);
      walkers.set(v.uid, {
        uid: v.uid, nick: v.nick, gx: p.gx, gy: p.gy, tgx: t.gx, tgy: t.gy, pause: 0,
        phase: Math.random() * 6, moving: false,
        shirt: hashColor(v.uid, SHIRTS), skin: SKINS[(hv >>> 3) % SKINS.length],
        hair: HAIR[(hv >>> 6) % HAIR.length], scarf: SCARVES[(hv >>> 12) % SCARVES.length],
        pants: PANTS[(hv >>> 20) % PANTS.length], hat: HATS[(hv >>> 23) % HATS.length],
      });
      applyLook(walkers.get(v.uid), v);
    }
  }

  /** Kadın/erkek ve model: izleyici seçtiyse o, yoksa kullanıcı adından sabit bir seçim. */
  function applyLook(w, v) {
    const hv = hash(v.uid);
    w.gender = v.gender === 'k' || v.gender === 'e' ? v.gender : (hv >>> 15) % 2 ? 'k' : 'e';
    w.model = v.model >= 1 && v.model <= 6 ? v.model : ((hv >>> 17) % 6) + 1;
  }

  /**
   * Köylünün günlük işi saate göre değişir: sabah tarla ve çeşme, gündüz tarla ve meydan,
   * akşam kahvehane, gece (evi varsa) evinin önü.
   */
  function pickDestination(w) {
    const h = sky.hours;
    const B = snap.buildings;
    const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const of = (type) => B.filter((b) => b.type === type);
    const home = B.find((b) => b.type === 'ev' && b.owner === w.uid);
    let opts;
    if (h >= 22 || h < 6) opts = [['home', 0.7], ['plaza', 0.2], ['wander', 0.1]];
    else if (h < 9) opts = [['field', 0.4], ['fountain', 0.25], ['home', 0.1], ['wander', 0.25]];
    else if (h < 17) opts = [['field', 0.35], ['fountain', 0.15], ['plaza', 0.2], ['wander', 0.3]];
    else opts = [['cafe', 0.5], ['plaza', 0.25], ['home', 0.1], ['wander', 0.15]];
    let r = Math.random();
    let job = 'wander';
    for (const [j, prob] of opts) {
      if (r < prob) {
        job = j;
        break;
      }
      r -= prob;
    }
    let dest = null;
    let stay = 0.5 + Math.random() * 2.5;
    if (job === 'home' && home) {
      dest = { gx: home.x + 0.5 + (Math.random() - 0.5) * 0.2, gy: home.y + 0.95 };
      stay = 12 + Math.random() * 18;
    } else if (job === 'cafe' && of('kahvehane').length) {
      const b = pickOne(of('kahvehane'));
      dest = { gx: b.x + 0.5 + (Math.random() < 0.5 ? -0.26 : 0.26), gy: b.y + 0.5 + 0.44 };
      stay = 8 + Math.random() * 10;
    } else if (job === 'fountain' && of('cesme').length) {
      const b = pickOne(of('cesme'));
      const a = Math.random() * Math.PI * 2;
      dest = { gx: b.x + 0.5 + Math.cos(a) * 0.42, gy: b.y + 0.5 + Math.sin(a) * 0.42 };
      stay = 2 + Math.random() * 4;
    } else if (job === 'plaza') {
      const c = plazaGrid();
      const a = Math.random() * Math.PI * 2;
      const rr = 0.7 + Math.random() * 0.8;
      dest = { gx: c.gx + Math.cos(a) * rr, gy: c.gy + Math.sin(a) * rr };
      stay = 3 + Math.random() * 6;
    } else if (job === 'field') {
      // Köyün ön kenarı, aşağıdaki tarlaya bakan taraf.
      dest = Math.random() < 0.5
        ? { gx: L.vx + L.gw - 0.35, gy: L.vy + 0.6 + Math.random() * (L.gh - 1.2) }
        : { gx: L.vx + 0.6 + Math.random() * (L.gw - 1.2), gy: L.vy + L.gh - 0.35 };
      stay = 5 + Math.random() * 8;
    }
    const inView = (q) => q.gx > L.vx + 0.15 && q.gy > L.vy + 0.15 && q.gx < L.vx + L.gw - 0.15 && q.gy < L.vy + L.gh - 0.15 && onScreen(q);
    if (!dest || !inView(dest)) {
      dest = randomPoint();
      job = 'wander';
      stay = 0.5 + Math.random() * 2.5;
    }
    return { ...dest, stay, job };
  }

  function halayOrder() {
    // Halay başı: muhtar ekrandaysa o, yoksa haftanın en büyük destekçisi.
    const list = [...walkers.values()];
    const leadUid = (snap.muhtar && walkers.has(snap.muhtar.uid) && snap.muhtar.uid)
      || (snap.leaderboard[0] && walkers.has(snap.leaderboard[0].uid) && snap.leaderboard[0].uid);
    list.sort((a, b) => (a.uid === leadUid ? -1 : b.uid === leadUid ? 1 : a.uid.localeCompare(b.uid)));
    return { list, leadUid };
  }

  function halayRadius(count) {
    const maxR = Math.min(L.gw, L.gh) * 0.42;
    return Math.min(maxR, Math.max(1.8, (count * 0.75) / (2 * Math.PI)));
  }

  function updateWalkers(dt, now) {
    const speed = 1.1; // kare/saniye
    if (snap.dugun.active) {
      const c = plazaGrid();
      const { list } = halayOrder();
      const r = halayRadius(list.length);
      list.forEach((w, i) => {
        const a = (i / Math.max(1, list.length)) * Math.PI * 2 + now / 3200;
        w.tgx = c.gx + Math.cos(a) * r;
        w.tgy = c.gy + Math.sin(a) * r;
        w.gx += (w.tgx - w.gx) * Math.min(1, dt * 3);
        w.gy += (w.tgy - w.gy) * Math.min(1, dt * 3);
        w.moving = true;
      });
      return;
    }
    for (const w of walkers.values()) {
      if (w.pause > 0) {
        w.pause -= dt;
        w.moving = false;
        continue;
      }
      const dx = w.tgx - w.gx;
      const dy = w.tgy - w.gy;
      const d = Math.hypot(dx, dy);
      if (d < 0.05) {
        // Vardığı yerde işine göre bekler (kahvehanede oturur, tarlada çalışır), sonra yeni hedef seçer.
        w.pause = w.stay || 0.5 + Math.random() * 2.5;
        const t = pickDestination(w);
        w.tgx = t.gx;
        w.tgy = t.gy;
        w.stay = t.stay;
        w.job = t.job;
        continue;
      }
      const step = Math.min(d, speed * dt);
      w.gx += (dx / d) * step;
      w.gy += (dy / d) * step;
      w.moving = true;
      w.back = dx + dy < 0; // ekranda yukarı (uzağa) yürüyor: arkadan görünür
      leaveFootprint(w, now);
    }
  }

  function markActive(uid) {
    if (uid) lastActive.set(uid, performance.now());
  }

  // Köylüler evlerin yaklaşık üçte ikisi boyunda olsun (eskiden ev kadar büyüktü).
  function villagerScale() {
    return Math.max(8, L.tw * 0.125);
  }

  function drawVillager(w, now, lead) {
    const r = villagerScale();
    const p = iso(w.gx, w.gy);
    const dancing = snap.dugun.active;
    const t = now / (dancing ? 160 : 140) + w.phase;
    const bob = dancing ? Math.abs(Math.sin(t)) * r * 0.5 : w.moving ? Math.abs(Math.sin(t)) * r * 0.15 : 0;
    const swing = w.moving ? Math.sin(t) * r * 0.35 : 0;
    const x = p.x;
    const y = p.y - bob;
    const female = w.gender === 'k';
    const m = w.model;
    const elder = (female && m === 6) || (!female && m === 3);
    ctx.globalAlpha = 0.22;
    ellipse(p.x, p.y, r * 0.75, r * 0.3, '#1d3312');
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round';
    // Yeni yazan kişi kendini bulsun: ayağın altında parlayan halka.
    const since = recentSet.has(w.uid) ? now - lastActive.get(w.uid) : 1e9;
    const found = cam.cur && cam.cur.kind === 'walker' && cam.cur.uid === w.uid;
    if (since < HIGHLIGHT_MS || found) {
      const fade = found ? 1 : 1 - since / HIGHLIGHT_MS;
      const pulse = 0.5 + 0.5 * Math.sin(now / 180);
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.45 * fade;
      ctx.strokeStyle = '#ffd36b';
      ctx.lineWidth = Math.max(2, r * 0.22);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * (1.1 + pulse * 0.25), r * (0.45 + pulse * 0.1), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      glow(p.x, p.y, r * 2.2, 0.35 * fade);
    }

    if (female) {
      // Kısa görünen bacaklar ve etek / elbise
      ctx.strokeStyle = tint(elder ? '#4a4038' : '#7a5a4a');
      ctx.lineWidth = r * 0.26;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.18, y - r * 0.6);
      ctx.lineTo(x - r * 0.18 + swing * 0.6, y - r * 0.08);
      ctx.moveTo(x + r * 0.18, y - r * 0.6);
      ctx.lineTo(x + r * 0.18 - swing * 0.6, y - r * 0.08);
      ctx.stroke();
      const skirt = elder ? '#5a4a6a' : shade(w.shirt, -0.12);
      const hem = elder ? r * 0.25 : r * 0.5;
      poly([[x - r * 0.45, y - r * 1.5], [x + r * 0.45, y - r * 1.5], [x + r * 0.78, y - hem], [x - r * 0.78, y - hem]], skirt);
      if ((m === 6 || m === 1) && !dancing) {
        // Önlük
        poly([[x - r * 0.25, y - r * 1.45], [x + r * 0.25, y - r * 1.45], [x + r * 0.35, y - hem - r * 0.05], [x - r * 0.35, y - hem - r * 0.05]], '#f4efe4');
      }
      ctx.fillStyle = tint(elder ? '#6d5a7a' : w.shirt);
      roundRect(x - r * 0.5, y - r * 2.15, r * 1.0, r * 0.75, r * 0.4);
      ctx.fill();
    } else {
      ctx.strokeStyle = tint(w.pants);
      ctx.lineWidth = r * 0.32;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.22, y - r * 0.95);
      ctx.lineTo(x - r * 0.22 + swing, y - r * 0.1);
      ctx.moveTo(x + r * 0.22, y - r * 0.95);
      ctx.lineTo(x + r * 0.22 - swing, y - r * 0.1);
      ctx.stroke();
      ctx.fillStyle = tint(w.shirt);
      roundRect(x - r * 0.6, y - r * 2.15, r * 1.2, r * 1.35, r * 0.5);
      ctx.fill();
      if (m === 1 || m === 3) {
        // Yelek
        ctx.fillStyle = tint(m === 3 ? '#4b3a2e' : '#2f3540');
        roundRect(x - r * 0.6, y - r * 2.1, r * 0.42, r * 1.25, r * 0.3);
        ctx.fill();
        roundRect(x + r * 0.18, y - r * 2.1, r * 0.42, r * 1.25, r * 0.3);
        ctx.fill();
      } else {
        ctx.fillStyle = tint(shade(w.shirt, 0.18));
        roundRect(x - r * 0.45, y - r * 2.05, r * 0.4, r * 0.9, r * 0.2);
        ctx.fill();
      }
    }

    if (!dancing) drawArms(w, x, y, r, swing, female, elder, now);
    const hy = y - r * 2.62;
    const hair = elder ? '#e6e3de' : w.hair;
    // Başın arkasında kalan saç (uzun saç, örgüler)
    if (female && m === 2) {
      ctx.fillStyle = tint(hair);
      roundRect(x - r * 0.66, hy - r * 0.45, r * 1.32, r * 1.35, r * 0.5);
      ctx.fill();
    }
    // Uzağa yürüyen köylünün yüzü görünmez: başın arkası saç rengi.
    const back = w.back && w.moving && !dancing;
    ellipse(x, hy, r * 0.55, r * 0.55, back ? hair : w.skin);
    // Yüz: iki göz ve yanaklar (kalabalıkta da sevimli görünsün)
    if (!back) {
      ellipse(x - r * 0.18, hy + r * 0.02, r * 0.06, r * 0.07, '#2a2330');
      ellipse(x + r * 0.18, hy + r * 0.02, r * 0.06, r * 0.07, '#2a2330');
    }
    if (female && !back) {
      ctx.globalAlpha = 0.45;
      ellipse(x - r * 0.3, hy + r * 0.2, r * 0.09, r * 0.06, '#f07a7a');
      ellipse(x + r * 0.3, hy + r * 0.2, r * 0.09, r * 0.06, '#f07a7a');
      ctx.globalAlpha = 1;
    }
    const cap = (color) => {
      ctx.beginPath();
      ctx.arc(x, hy - r * 0.05, r * 0.6, Math.PI * 1.02, Math.PI * 1.98);
      ctx.closePath();
      ctx.fillStyle = tint(color);
      ctx.fill();
    };
    const scarf = (color, dots) => {
      ctx.beginPath();
      ctx.arc(x, hy, r * 0.64, Math.PI * 0.98, Math.PI * 2.02);
      ctx.lineTo(x + r * 0.66, hy + r * 0.32);
      ctx.quadraticCurveTo(x, hy + r * 0.7, x - r * 0.66, hy + r * 0.32);
      ctx.closePath();
      ctx.fillStyle = tint(color);
      ctx.fill();
      // Yüz açıklığı
      ellipse(x, hy + r * 0.08, r * 0.4, r * 0.42, w.skin);
      ellipse(x - r * 0.16, hy + r * 0.06, r * 0.055, r * 0.065, '#2a2330');
      ellipse(x + r * 0.16, hy + r * 0.06, r * 0.055, r * 0.065, '#2a2330');
      if (dots) {
        for (const [dx, dy] of [[-0.35, -0.3], [0.05, -0.48], [0.38, -0.25], [-0.5, 0.15], [0.52, 0.12]]) {
          ellipse(x + r * dx, hy + r * dy, r * 0.065, r * 0.065, '#ffffff');
        }
      }
    };

    if (female) {
      if (m === 1) scarf(w.scarf, true);
      else if (m === 6) scarf('#f4f1ea', false);
      else if (m === 2) cap(hair);
      else if (m === 3) {
        cap(hair);
        ellipse(x, hy - r * 0.62, r * 0.28, r * 0.24, hair);
      } else if (m === 4) {
        cap(hair);
        for (const side of [-1, 1]) {
          for (let k = 0; k < 3; k++) ellipse(x + side * r * 0.56, hy + r * (0.15 + k * 0.28), r * 0.13, r * 0.15, hair);
          ellipse(x + side * r * 0.56, hy + r * 0.98, r * 0.09, r * 0.06, w.scarf);
        }
      } else {
        // Kısa (küt) saç: yanlar çeneye kadar
        cap(hair);
        ctx.fillStyle = tint(hair);
        roundRect(x - r * 0.66, hy - r * 0.2, r * 0.26, r * 0.62, r * 0.12);
        ctx.fill();
        roundRect(x + r * 0.4, hy - r * 0.2, r * 0.26, r * 0.62, r * 0.12);
        ctx.fill();
      }
    } else {
      const mustache = (color) => {
        ctx.beginPath();
        ctx.ellipse(x - r * 0.13, hy + r * 0.27, r * 0.16, r * 0.07, 0.25, 0, Math.PI * 2);
        ctx.ellipse(x + r * 0.13, hy + r * 0.27, r * 0.16, r * 0.07, -0.25, 0, Math.PI * 2);
        ctx.fillStyle = tint(color);
        ctx.fill();
      };
      const beard = (color) => {
        ctx.beginPath();
        ctx.arc(x, hy + r * 0.1, r * 0.52, Math.PI * 0.05, Math.PI * 0.95);
        ctx.quadraticCurveTo(x, hy + r * 0.95, x + r * 0.52, hy + r * 0.12);
        ctx.fillStyle = tint(color);
        ctx.fill();
      };
      if (m === 1) {
        // Kasket ve bıyık
        cap(hair);
        ctx.beginPath();
        ctx.ellipse(x, hy - r * 0.32, r * 0.66, r * 0.3, 0, Math.PI, Math.PI * 2);
        ctx.fillStyle = tint(w.hat);
        ctx.fill();
        ellipse(x + r * 0.15, hy - r * 0.3, r * 0.55, r * 0.12, shade(w.hat, -0.2));
        mustache('#3a2a1f');
      } else if (m === 2) {
        cap(hair);
        ellipse(x + r * 0.25, hy - r * 0.42, r * 0.25, r * 0.14, hair);
      } else if (m === 3) {
        // Dede: kel, yanlarda ak saç, ak sakal
        ellipse(x - r * 0.52, hy - r * 0.05, r * 0.14, r * 0.2, hair);
        ellipse(x + r * 0.52, hy - r * 0.05, r * 0.14, r * 0.2, hair);
        beard('#eeeae3');
        mustache('#dedad2');
      } else if (m === 4) {
        // Bere ve ponpon
        ctx.beginPath();
        ctx.arc(x, hy - r * 0.08, r * 0.62, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = tint(w.scarf);
        ctx.fill();
        ellipse(x, hy - r * 0.1, r * 0.64, r * 0.1, shade(w.scarf, -0.2));
        ellipse(x, hy - r * 0.72, r * 0.17, r * 0.17, '#f4f1ea');
      } else if (m === 5) {
        cap(hair);
        beard(hair);
      } else {
        // Fötr şapka
        cap(hair);
        ellipse(x, hy - r * 0.38, r * 0.85, r * 0.18, w.hat);
        ctx.fillStyle = tint(w.hat);
        roundRect(x - r * 0.45, hy - r * 0.92, r * 0.9, r * 0.56, r * 0.18);
        ctx.fill();
        ctx.fillStyle = tint('#c0453a');
        ctx.fillRect(x - r * 0.45, hy - r * 0.5, r * 0.9, r * 0.1);
      }
    }

    if ((since < HIGHLIGHT_MS * 0.6 || found) && !bubbles.has(w.uid)) {
      // Başın üstünde zıplayan ok
      const ay = y - r * 3.75 - Math.abs(Math.sin(now / 200)) * r * 0.5;
      poly([[x - r * 0.4, ay - r * 0.45], [x + r * 0.4, ay - r * 0.45], [x, ay]], '#ffd36b', true);
    }
    if (w.uid === lead) {
      // Halay başı elindeki kırmızı mendili sallar.
      const hx = x + r * 0.9;
      const handY = y - r * 3.3;
      ctx.strokeStyle = tint(w.skin);
      ctx.lineWidth = r * 0.28;
      ctx.beginPath();
      ctx.moveTo(x + r * 0.45, y - r * 1.9);
      ctx.lineTo(hx, handY);
      ctx.stroke();
      const f = Math.sin(now / 120) * r * 0.5;
      poly([[hx, handY], [hx + r * 1.1, handY - r * 0.3 + f * 0.4], [hx + r * 0.9 + f * 0.3, handY + r * 0.6 + f], [hx + r * 0.1, handY + r * 0.5]], '#e3263a');
    }
    return { x, y, r };
  }

  /**
   * Kollar yürürken bacaklara ters sallanır. Durduğunda işine göre eşya tutar: tarlada çapa
   * sallar, çeşmede testi taşır; yaşlılar bastonla yürür.
   */
  function drawArms(w, x, y, r, swing, female, elder, now) {
    const sleeve = female && elder ? '#6d5a7a' : w.shirt;
    const sy = y - r * 1.95;
    const working = !w.moving && w.job === 'field';
    const hands = [];
    ctx.lineCap = 'round';
    ctx.strokeStyle = tint(sleeve);
    ctx.lineWidth = r * 0.24;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      const sx = x + side * r * 0.52;
      let hx = sx + side * r * 0.12 - swing * 0.55 * side;
      let hyy = y - r * 1.15;
      if (working && side === 1) {
        // Çapa sallayan kol: yukarı kalkıp iner
        const k = 0.5 + 0.5 * Math.sin(now / 260 + w.phase);
        hx = sx + r * 0.35;
        hyy = sy - r * 0.2 * k + r * 0.4;
      }
      ctx.moveTo(sx, sy);
      ctx.lineTo(hx, hyy);
      hands.push([hx, hyy]);
    }
    ctx.stroke();
    for (const [hx, hyy] of hands) ellipse(hx, hyy, r * 0.13, r * 0.13, w.skin);
    const [rx, ry] = hands[1];
    const [lx, ly] = hands[0];
    ctx.strokeStyle = tint('#7a5236');
    ctx.lineWidth = Math.max(1, r * 0.12);
    if (working) {
      // Çapa: sap ve ucunda demir ağız
      const k = 0.5 + 0.5 * Math.sin(now / 260 + w.phase);
      const ex = rx + r * (0.9 - 0.3 * k);
      const ey = y - r * (0.1 + 0.6 * k);
      ctx.beginPath();
      ctx.moveTo(rx - r * 0.2, ry - r * 0.25);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      poly([[ex, ey], [ex + r * 0.12, ey - r * 0.08], [ex + r * 0.2, ey + r * 0.22], [ex - r * 0.05, ey + r * 0.15]], '#8d939b');
    } else if (!w.moving && w.job === 'fountain') {
      // Testi
      ellipse(lx, ly + r * 0.25, r * 0.28, r * 0.33, '#b5653a');
      ellipse(lx, ly - r * 0.05, r * 0.12, r * 0.07, '#8f4b28');
    } else if (elder) {
      // Baston
      ctx.beginPath();
      ctx.moveTo(rx, ry - r * 0.1);
      ctx.lineTo(rx + r * 0.12, y);
      ctx.stroke();
    }
  }

  // ---------- hayvanlar (yalnızca görsel; sunucuda ve kayıtta yoklar) ----------
  /*
   * Köyde ev sayısına göre birkaç hayvan dolaşır: kedi, köpek, kaz, inek. Hangi hayvanın
   * geleceği sabit sıradadır; yalnızca yürüyüşleri rastgele (görsel). Binaların üstüne çıkmazlar.
   */
  const ANIMAL_ORDER = ['kedi', 'kopek', 'kaz', 'kaz', 'inek', 'kedi', 'kopek'];
  const ANIMAL_SPEED = { kedi: 0.7, kopek: 1.25, kaz: 0.45, inek: 0.22 };
  const animals = [];
  function freePoint(occupied) {
    let q = randomPoint();
    for (let i = 0; i < 10 && occupied.has(`${Math.floor(q.gx)},${Math.floor(q.gy)}`); i++) q = randomPoint();
    return q;
  }
  function updateAnimals(dt, occupied) {
    const houses = snap.buildings.filter((b) => b.type === 'ev').length;
    const want = houses ? Math.min(ANIMAL_ORDER.length, 1 + Math.floor(houses / 3)) : 0;
    while (animals.length < want) {
      const q = freePoint(occupied);
      animals.push({ kind: ANIMAL_ORDER[animals.length], gx: q.gx, gy: q.gy, tgx: q.gx, tgy: q.gy, pause: 1, dir: 1, moving: false, seed: animals.length * 7 + 3 });
    }
    animals.length = want;
    for (const a of animals) {
      if (a.pause > 0) {
        a.pause -= dt;
        a.moving = false;
        continue;
      }
      const dx = a.tgx - a.gx;
      const dy = a.tgy - a.gy;
      const d = Math.hypot(dx, dy);
      if (d < 0.05) {
        a.pause = 1.5 + Math.random() * (a.kind === 'kedi' ? 8 : 4);
        const q = freePoint(occupied);
        a.tgx = q.gx;
        a.tgy = q.gy;
        continue;
      }
      const step = Math.min(d, ANIMAL_SPEED[a.kind] * dt);
      a.gx += (dx / d) * step;
      a.gy += (dy / d) * step;
      a.moving = true;
      if (Math.abs(dx - dy) > 0.01) a.dir = dx - dy > 0 ? 1 : -1; // ekranda sağa mı sola mı
    }
  }

  function drawAnimal(a, now) {
    const p = iso(a.gx, a.gy);
    const r = villagerScale();
    const v = hash(`hayvan${a.seed}`);
    const step = a.moving ? Math.sin(now / 90 + a.seed) * r * 0.12 : 0;
    ctx.globalAlpha = 0.2;
    ellipse(p.x, p.y, r * (a.kind === 'inek' ? 1.3 : 0.7), r * 0.25, '#1d3312');
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(a.dir, 1);
    ctx.lineCap = 'round';
    const legs = (xs, top, color, wdt) => {
      ctx.strokeStyle = tint(color);
      ctx.lineWidth = wdt;
      ctx.beginPath();
      xs.forEach((lx, i) => {
        ctx.moveTo(lx, -top);
        ctx.lineTo(lx + (i % 2 ? step : -step), 0);
      });
      ctx.stroke();
    };
    if (a.kind === 'kedi') {
      const c = ['#e59a4a', '#6b6b72', '#2b2b30', '#f2efe8'][v % 4];
      legs([-r * 0.35, -r * 0.15, r * 0.2, r * 0.4], r * 0.4, c, r * 0.12);
      ctx.strokeStyle = tint(c);
      ctx.lineWidth = r * 0.13;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.55);
      ctx.quadraticCurveTo(-r * 0.95, -r * 0.7, -r * 0.8, -r * (1.15 + 0.1 * Math.sin(now / 400 + a.seed)));
      ctx.stroke();
      ellipse(0, -r * 0.55, r * 0.55, r * 0.26, c);
      ellipse(r * 0.55, -r * 0.82, r * 0.27, r * 0.25, c);
      poly([[r * 0.38, -r * 0.95], [r * 0.45, -r * 1.2], [r * 0.58, -r * 1.02]], c);
      poly([[r * 0.6, -r * 1.0], [r * 0.73, -r * 1.2], [r * 0.8, -r * 0.92]], c);
      ellipse(r * 0.66, -r * 0.84, r * 0.04, r * 0.05, '#1f2a1a');
    } else if (a.kind === 'kopek') {
      const c = ['#b07a45', '#e8d3b0', '#4a3a2c'][v % 3];
      legs([-r * 0.45, -r * 0.2, r * 0.25, r * 0.5], r * 0.5, shade(c, -0.1), r * 0.16);
      ctx.strokeStyle = tint(c);
      ctx.lineWidth = r * 0.14;
      ctx.beginPath();
      const wag = Math.sin(now / 110 + a.seed) * r * 0.2;
      ctx.moveTo(-r * 0.65, -r * 0.75);
      ctx.lineTo(-r * 0.95 + wag * 0.3, -r * 1.1 + wag * 0.2);
      ctx.stroke();
      ellipse(0, -r * 0.72, r * 0.72, r * 0.34, c);
      ellipse(r * 0.72, -r * 1.02, r * 0.32, r * 0.29, c);
      ellipse(r * 0.98, -r * 0.95, r * 0.16, r * 0.12, shade(c, 0.15));
      ellipse(r * 1.1, -r * 0.98, r * 0.05, r * 0.05, '#2a2330');
      ellipse(r * 0.6, -r * 0.98, r * 0.12, r * 0.22, shade(c, -0.3));
      ellipse(r * 0.8, -r * 1.08, r * 0.04, r * 0.05, '#2a2330');
    } else if (a.kind === 'kaz') {
      legs([-r * 0.08, r * 0.1], r * 0.28, '#e8902c', r * 0.08);
      ctx.strokeStyle = tint('#f4f2ec');
      ctx.lineWidth = r * 0.18;
      ctx.beginPath();
      ctx.moveTo(r * 0.3, -r * 0.6);
      ctx.quadraticCurveTo(r * 0.55, -r * 0.9, r * 0.45, -r * 1.35);
      ctx.stroke();
      ellipse(0, -r * 0.5, r * 0.5, r * 0.3, '#f4f2ec');
      ellipse(-r * 0.15, -r * 0.55, r * 0.28, r * 0.14, '#dcd8ce');
      ellipse(r * 0.47, -r * 1.4, r * 0.16, r * 0.14, '#f4f2ec');
      poly([[r * 0.58, -r * 1.43], [r * 0.82, -r * 1.36], [r * 0.58, -r * 1.32]], '#e8902c');
      ellipse(r * 0.5, -r * 1.44, r * 0.035, r * 0.04, '#1f1f24');
    } else {
      // İnek: beyaz üstüne siyah benekler
      legs([-r * 0.8, -r * 0.5, r * 0.5, r * 0.8], r * 0.75, '#e9e4da', r * 0.2);
      ctx.fillStyle = tint('#f3efe6');
      roundRect(-r * 1.1, -r * 1.65, r * 2.0, r * 0.95, r * 0.4);
      ctx.fill();
      ellipse(-r * 0.4, -r * 1.3, r * 0.3, r * 0.2, '#2b2b30');
      ellipse(r * 0.35, -r * 1.45, r * 0.22, r * 0.15, '#2b2b30');
      ctx.fillStyle = tint('#f3efe6');
      roundRect(r * 0.75, -r * 1.95, r * 0.6, r * 0.6, r * 0.22);
      ctx.fill();
      ellipse(r * 1.12, -r * 1.45, r * 0.24, r * 0.17, '#f0b8a8');
      ellipse(r * 1.0, -r * 1.75, r * 0.05, r * 0.06, '#2b2b30');
      poly([[r * 0.8, -r * 1.92], [r * 0.7, -r * 2.15], [r * 0.92, -r * 1.95]], '#d9cfb5');
      poly([[r * 1.2, -r * 1.95], [r * 1.35, -r * 2.15], [r * 1.3, -r * 1.9]], '#d9cfb5');
    }
    ctx.restore();
  }

  // ---------- mevsim öğeleri ----------
  /** Kışın köylüler karda ayak izi bırakır; izler birkaç saniyede kaybolur. */
  const footprints = [];
  const FOOT_MS = 9000;
  function leaveFootprint(w, now) {
    if (!pal().snow) return;
    const lp = w.lastPrint;
    if (lp && Math.hypot(w.gx - lp.gx, w.gy - lp.gy) < 0.16) return;
    w.side = -(w.side || 1);
    w.lastPrint = { gx: w.gx, gy: w.gy };
    footprints.push({ gx: w.gx, gy: w.gy, side: w.side, t: now });
    if (footprints.length > 260) footprints.shift();
  }
  function drawFootprints(now) {
    if (!footprints.length) return;
    if (!pal().snow) {
      footprints.length = 0;
      return;
    }
    const r = villagerScale();
    while (footprints.length && now - footprints[0].t > FOOT_MS) footprints.shift();
    for (const f of footprints) {
      const q = iso(f.gx, f.gy);
      ctx.globalAlpha = 0.5 * (1 - (now - f.t) / FOOT_MS);
      ellipse(q.x + f.side * r * 0.2, q.y, r * 0.13, r * 0.07, '#a9b8c8');
    }
    ctx.globalAlpha = 1;
  }

  /** Kardan adam: kışın meydana yakın ilk boş karede durur (yeri sabittir). */
  function snowmanSpot(occupied) {
    if (!pal().snow) return null;
    const c = plazaGrid();
    for (let ring = 2; ring < 6; ring++) {
      for (let i = 0; i < ring * 8; i++) {
        const ang = (i / (ring * 8)) * Math.PI * 2 + 1.9; // önce meydanın sol önü (yazıların altına düşmesin)
        const gx = Math.floor(c.gx + Math.cos(ang) * ring) + 0.5;
        const gy = Math.floor(c.gy + Math.sin(ang) * ring) + 0.5;
        const q = { gx, gy };
        if (gx < L.vx + 1 || gy < L.vy + 1 || gx > L.vx + L.gw - 1 || gy > L.vy + L.gh - 1) continue;
        if (!occupied.has(`${Math.floor(gx)},${Math.floor(gy)}`) && onScreen(q)) return q;
      }
    }
    return null;
  }
  function drawSnowman(q) {
    const o = iso(q.gx, q.gy);
    const r = villagerScale();
    ctx.globalAlpha = 0.2;
    ellipse(o.x, o.y, r * 0.9, r * 0.32, '#1d3312');
    ctx.globalAlpha = 1;
    ellipse(o.x, o.y - r * 0.6, r * 0.75, r * 0.65, '#f7fafc');
    ellipse(o.x, o.y - r * 1.65, r * 0.55, r * 0.5, '#fbfdff');
    ellipse(o.x, o.y - r * 2.45, r * 0.4, r * 0.38, '#ffffff');
    ctx.strokeStyle = tint('#6b4a35');
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.beginPath();
    ctx.moveTo(o.x - r * 0.45, o.y - r * 1.75);
    ctx.lineTo(o.x - r * 1.1, o.y - r * 2.2);
    ctx.moveTo(o.x + r * 0.45, o.y - r * 1.75);
    ctx.lineTo(o.x + r * 1.1, o.y - r * 2.15);
    ctx.stroke();
    ellipse(o.x - r * 0.13, o.y - r * 2.52, r * 0.05, r * 0.05, '#22242a');
    ellipse(o.x + r * 0.13, o.y - r * 2.52, r * 0.05, r * 0.05, '#22242a');
    poly([[o.x, o.y - r * 2.45], [o.x + r * 0.4, o.y - r * 2.38], [o.x, o.y - r * 2.36]], '#ee7d2f');
    ctx.fillStyle = tint('#d23c3c');
    ctx.fillRect(o.x - r * 0.42, o.y - r * 2.15, r * 0.84, r * 0.14);
    ctx.fillStyle = tint('#2d2f36');
    ctx.fillRect(o.x - r * 0.3, o.y - r * 3.15, r * 0.6, r * 0.45);
    ctx.fillRect(o.x - r * 0.45, o.y - r * 2.75, r * 0.9, r * 0.08);
  }

  /** İlkbahar ve yaz gündüzleri köyün üstünde uçuşan kelebekler. */
  function drawButterflies(now) {
    const season = currentSeason();
    if ((season !== 'ilkbahar' && season !== 'yaz') || sky.light < 0.6 || (view().weather || 'acik') !== 'acik') return;
    const r = villagerScale();
    const cols = ['#ffd166', '#ff9ec7', '#ffffff', '#9ad0ff', '#f78c6b'];
    for (let i = 0; i < 6; i++) {
      const cx = L.vx + 1 + rand01(i * 3.3 + 1) * (L.gw - 2);
      const cy = L.vy + 1 + rand01(i * 7.1 + 2) * (L.gh - 2);
      const gx = cx + Math.sin(now / 1700 + i * 2.1) * 1.1;
      const gy = cy + Math.cos(now / 2300 + i * 1.3) * 1.1;
      const q = iso(gx, gy, L.tw * (0.45 + 0.15 * Math.sin(now / 500 + i)));
      const flap = Math.abs(Math.sin(now / 80 + i));
      const c = cols[i % cols.length];
      ellipse(q.x - r * 0.26 * flap, q.y, r * 0.28 * flap + 0.6, r * 0.22, c);
      ellipse(q.x + r * 0.26 * flap, q.y, r * 0.28 * flap + 0.6, r * 0.22, c);
      ellipse(q.x, q.y, r * 0.05, r * 0.14, '#3a2a1f');
    }
  }

  /** Sonbaharda ekranın üstünden süzülerek düşen yapraklar (ekran düzleminde). */
  function drawFallingLeaves(now) {
    if (currentSeason() !== 'sonbahar' || (view().weather || 'acik') === 'kar') return;
    const cols = ['#d9822b', '#c0532b', '#e0b13a', '#a8662c'];
    const H = STAGE_H + 40;
    for (let i = 0; i < 22; i++) {
      const sp = 0.035 + rand01(i * 2.9) * 0.03;
      const y = ((rand01(i * 1.7) * H + now * sp) % H) - 20;
      const x = rand01(i * 4.3) * STAGE_W + Math.sin(now / 900 + i) * 40;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(now / 600 + i * 1.9) * 1.2);
      ctx.globalAlpha = 0.85;
      ellipse(0, 0, 9, 4.5, cols[i % cols.length]);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- düğün ----------
  function drawDugunFloor(now) {
    if (!snap.dugun.active) return;
    const c = plazaGrid();
    const { list } = halayOrder();
    const r = halayRadius(list.length) + 0.7;
    const o = iso(c.gx, c.gy);
    const rx = r * L.tw * Math.SQRT1_2;
    ellipse(o.x, o.y + 5, rx, rx / 2, '#c9ad7c');
    ellipse(o.x, o.y, rx, rx / 2, '#ecd9b0');
    // Çevrede renkli fenerler
    const N = 14;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const x = o.x + Math.cos(a) * rx;
      const y = o.y + Math.sin(a) * rx / 2;
      const col = CONFETTI[i % CONFETTI.length];
      const pulse = 0.6 + 0.4 * Math.sin(now / 250 + i);
      ellipse(x, y - L.tw * 0.05, L.tw * 0.05, L.tw * 0.05, col, true);
      glow(x, y - L.tw * 0.05, L.tw * 0.35, (0.25 + sky.night * 0.7) * pulse);
    }
    drawBunting(now, false);
    if (Math.random() < 0.6) {
      particles.push({
        x: Math.random() * STAGE_W, y: iso(L.vx, L.vy).y - L.tw, vx: (Math.random() - 0.5) * 40, vy: 70 + Math.random() * 90,
        life: 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, color: CONFETTI[(Math.random() * CONFETTI.length) | 0],
      });
    }
  }

  /** Halay alanının çevresinde direklere gerilmiş üçgen bayrak zinciri (arka ve ön yarı ayrı çizilir). */
  function drawBunting(now, front) {
    const c = plazaGrid();
    const r = halayRadius(halayOrder().list.length) + 0.75;
    const o = iso(c.gx, c.gy);
    const rx = r * L.tw * Math.SQRT1_2;
    const H = L.tw * 0.55;
    const N = 10;
    const top = (i) => {
      const a = (i / N) * Math.PI * 2 + 0.3;
      return { x: o.x + Math.cos(a) * rx, y: o.y + (Math.sin(a) * rx) / 2, a };
    };
    for (let i = 0; i < N; i++) {
      const p = top(i);
      const q = top(i + 1);
      const mid = Math.sin(p.a) + Math.sin(q.a);
      if (front !== mid > 0) continue;
      ctx.strokeStyle = tint('#6b4a35');
      ctx.lineWidth = Math.max(1.5, L.tw * 0.03);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y - H);
      ctx.stroke();
      // Sarkan ip ve rüzgârda hafifçe sallanan bayraklar
      const sag = L.tw * 0.16;
      const at = (t) => ({
        x: p.x + (q.x - p.x) * t,
        y: p.y - H + (q.y - p.y) * t + Math.sin(t * Math.PI) * sag,
      });
      ctx.strokeStyle = 'rgba(80, 60, 50, .8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - H);
      ctx.quadraticCurveTo((p.x + q.x) / 2, (p.y + q.y) / 2 - H + sag * 2, q.x, q.y - H);
      ctx.stroke();
      for (let k = 1; k < 6; k++) {
        const f = at(k / 6);
        const w = L.tw * 0.07;
        const sway = Math.sin(now / 300 + i * 2 + k) * w * 0.3;
        poly([[f.x - w, f.y], [f.x + w, f.y], [f.x + sway, f.y + w * 2.2]], CONFETTI[(i + k) % CONFETTI.length]);
      }
    }
  }

  /** Düğünde halayın önünde davul ve zurna çalan iki köylü. */
  const MUSICIANS = [
    { uid: '__davul', gender: 'e', model: 2, phase: 0, shirt: '#c0392b', skin: '#e0ac69', hair: '#3b2a20', scarf: '#ffd36b', pants: '#2d3142', hat: '#6b4a35', inst: 'davul', off: 0.5 },
    { uid: '__zurna', gender: 'e', model: 4, phase: 1.3, shirt: '#2e86ab', skin: '#c68642', hair: '#1f1a17', scarf: '#ffd36b', pants: '#3d3d3d', hat: '#3c4a63', inst: 'zurna', off: -0.5 },
  ];
  function drawMusicians(now) {
    const c = plazaGrid();
    const R = halayRadius(halayOrder().list.length) + 1.35;
    const r = villagerScale();
    for (const m of MUSICIANS) {
      const a = Math.PI / 4 + m.off;
      m.gx = c.gx + Math.cos(a) * R;
      m.gy = c.gy + Math.sin(a) * R;
      m.moving = false;
      const pos = drawVillager(m, now);
      const x = pos.x;
      const y = pos.y - r * 1.75;
      ctx.lineCap = 'round';
      if (m.inst === 'davul') {
        // Göğüste davul, tokmak vuruşla iner kalkar
        const hit = Math.abs(Math.sin(now / 180));
        ellipse(x, y + r * 0.2, r * 0.75, r * 0.6, '#b5651d');
        ellipse(x - r * 0.05, y - r * 0.25, r * 0.65, r * 0.2, '#f3e3c3');
        ctx.strokeStyle = tint('#7a3e12');
        ctx.lineWidth = Math.max(1, r * 0.08);
        ctx.beginPath();
        ctx.moveTo(x - r * 0.7, y - r * 0.1);
        ctx.lineTo(x + r * 0.6, y + r * 0.6);
        ctx.moveTo(x + r * 0.7, y - r * 0.1);
        ctx.lineTo(x - r * 0.6, y + r * 0.6);
        ctx.stroke();
        ctx.strokeStyle = tint('#5a3a22');
        ctx.lineWidth = Math.max(1.5, r * 0.12);
        ctx.beginPath();
        ctx.moveTo(x + r * 0.55, y - r * 0.4);
        ctx.lineTo(x + r * 0.15, y - r * (0.55 + hit * 0.5));
        ctx.stroke();
      } else {
        // Ağızdan öne uzanan zurna: ucu genişleyen boru, iki el üstünde
        const hy = pos.y - r * 2.62;
        const sway = Math.sin(now / 400) * r * 0.08;
        const ex = x + r * 1.25;
        const ey = hy + r * 0.85 + sway;
        ctx.strokeStyle = tint('#8a5a2b');
        ctx.lineWidth = Math.max(2, r * 0.2);
        ctx.beginPath();
        ctx.moveTo(x + r * 0.2, hy + r * 0.25);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        poly([[ex - r * 0.12, ey - r * 0.2], [ex + r * 0.3, ey + r * 0.05], [ex - r * 0.05, ey + r * 0.32]], '#c58b3c');
        ellipse(x + r * 0.5, hy + r * 0.45 + sway / 3, r * 0.14, r * 0.14, m.skin);
        ellipse(x + r * 0.85, hy + r * 0.66 + sway / 2, r * 0.14, r * 0.14, m.skin);
      }
    }
  }

  function drawHalayChain(points) {
    if (points.length < 2) return;
    ctx.strokeStyle = tint('#f3cfa8');
    ctx.lineWidth = Math.max(2, villagerScale() * 0.25);
    ctx.lineCap = 'round';
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y - p.r * 1.75) : ctx.moveTo(p.x, p.y - p.r * 1.75)));
    ctx.stroke();
  }

  // ---------- yazılar: isimler, balonlar ----------
  function wrapLines(text, maxWidth, maxLines) {
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !line) line = test;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      lines.length = maxLines;
      lines[maxLines - 1] += '…';
    }
    return lines.map((l) => {
      let s = l;
      while (ctx.measureText(s).width > maxWidth && s.length > 2) s = s.slice(0, -2) + '…';
      return s;
    });
  }

  // Her isim ve balon bir kutu olarak ölçülür ve önem sırasına göre yerleştirilir.
  // Yeri doluysa yakındaki konumlar denenir; hiç yer yoksa o yazı çizilmez.
  const LABEL_PAD = 6;
  const MAX_BUBBLES = 2;

  function measureItem(item) {
    if (item.kind === 'bubble') {
      const size = 28;
      ctx.font = `700 ${size}px ${FONT}`;
      const lines = wrapLines(item.text, 360, 2);
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 36;
      const hb = lines.length * size * 1.2 + 22;
      return { w, h: hb + 52, hb, lines, size };
    }
    ctx.font = `800 ${item.size}px ${FONT}, ${EMOJI_FONT}`;
    return { w: ctx.measureText(item.text).width + item.size * 1.1, h: item.size * 1.55 };
  }

  /** (cx, cy) noktasına göre yazının kaplayacağı kutu. Balonda cy kuyruğun ucudur. */
  function rectFor(item, m, cx, cy) {
    const x = Math.max(4, Math.min(STAGE_W - m.w - 4, cx - m.w / 2));
    if (item.kind === 'bubble') return { x, y: cy - m.hb - 14, w: m.w, h: m.h };
    return { x, y: cy - m.h / 2, w: m.w, h: m.h };
  }

  const overlaps = (a, b) =>
    a.x < b.x + b.w + LABEL_PAD && b.x < a.x + a.w + LABEL_PAD &&
    a.y < b.y + b.h + LABEL_PAD && b.y < a.y + a.h + LABEL_PAD;

  // İsim ve konuşma balonları köy tabelasının (HUD) altında ve TikTok'un yorum alanının üstünde
  // kalır; kamera yakınlaşınca tabelanın arkasına kaçmaz. labelTop computeLayout'ta yazılır.
  const LABEL_BOTTOM = 1300;
  /** Yazının dikey yerini güvenli banda çeker: [labelTop, LABEL_BOTTOM]. */
  function clampLabelY(item, m, cy) {
    const r = rectFor(item, m, item.x, cy);
    if (r.y < labelTop) return cy + (labelTop - r.y);
    if (r.y + r.h > LABEL_BOTTOM) return cy - (r.y + r.h - LABEL_BOTTOM);
    return cy;
  }

  const lastSlot = new Map();
  function placeOverlays(items) {
    const placed = [];
    const shown = new Set(); // Aynı kişinin adı ekranda yalnızca bir kez görünsün.
    let count = 0;
    let names = 0;
    items.sort((a, b) => b.priority - a.priority);
    for (const item of items) {
      if (item.kind === 'bubble' && count >= MAX_BUBBLES) continue;
      if (item.cap === 'name' && names >= MAX_NAMES) continue;
      if (item.who && shown.has(item.who)) continue;
      const m = measureItem(item);
      const dy = m.h + 2;
      const dx = m.w * 0.6;
      const candidates = item.kind === 'bubble'
        ? [[0, 0], [dx, 0], [-dx, 0], [0, -dy * 0.6], [dx, -dy * 0.6], [-dx, -dy * 0.6]]
        : [[0, 0], [0, -dy], [0, dy], [dx, 0], [-dx, 0], [dx, -dy], [-dx, -dy], [0, -2 * dy], [0, 2 * dy]];
      // Önce yazının kendi yeri; doluysa geçen karede seçilen konum (yazı zıplamasın), sonra diğerleri.
      const prev = item.key ? lastSlot.get(item.key) : undefined;
      const order = candidates.map((_, i) => i);
      if (prev > 0 && prev < order.length) order.splice(1, 0, ...order.splice(prev, 1));
      for (const i of order) {
        const [ox, oy] = candidates[i];
        const cx = item.x + ox;
        const cy = clampLabelY(item, m, item.y + oy);
        const rect = rectFor(item, m, cx, cy);
        if (placed.some((p) => overlaps(p.rect, rect))) continue;
        placed.push({ item, m, rect, cx, cy, moved: ox !== 0 || cy !== item.y });
        if (item.key) lastSlot.set(item.key, i);
        if (item.who) shown.add(item.who);
        if (item.kind === 'bubble') count++;
        if (item.cap === 'name') names++;
        break;
      }
    }
    if (lastSlot.size > 200) {
      const activeKeys = new Set(items.map((item) => item.key).filter(Boolean));
      for (const k of lastSlot.keys()) if (!activeKeys.has(k)) lastSlot.delete(k);
    }
    return placed;
  }

  function drawLeader(p) {
    // Yerinden kaydırılan yazıyı ince bir çizgiyle sahibine bağla.
    const { ax, ay } = p.item;
    const tx = Math.max(p.rect.x, Math.min(p.rect.x + p.rect.w, ax));
    const ty = Math.max(p.rect.y, Math.min(p.rect.y + p.rect.h, ay));
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ax, ay, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  /** İsim etiketi: koyu cam görünümlü hap; vurgulular altın sarısı yazıyla. */
  function drawTag(text, cx, cy, size, m, color, light) {
    const x = Math.max(4, Math.min(STAGE_W - m.w - 4, cx - m.w / 2));
    const y = cy - m.h / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = light ? 'rgba(255,255,255,.96)' : 'rgba(17,22,34,.82)';
    roundRect(x, y, m.w, m.h, m.h / 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = light ? 'rgba(255,196,80,.95)' : 'rgba(255,255,255,.22)';
    ctx.lineWidth = light ? 3 : 1.5;
    roundRect(x, y, m.w, m.h, m.h / 2);
    ctx.stroke();
    ctx.font = `800 ${size}px ${FONT}, ${EMOJI_FONT}`;
    ctx.fillStyle = light ? '#1d2230' : color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + m.w / 2, cy + 1);
  }

  function drawBubble(m, cx, bottomY, nick) {
    const { lines, size, w } = m;
    const h = m.hb;
    const x = Math.max(4, Math.min(STAGE_W - w - 4, cx - w / 2));
    const y = bottomY - h - 14;
    const tail = Math.max(x + 18, Math.min(x + w - 18, cx));
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.28)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#ffffff';
    roundRect(x, y, w, h, 22);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tail - 11, y + h - 1);
    ctx.lineTo(tail, y + h + 13);
    ctx.lineTo(tail + 11, y + h - 1);
    ctx.fill();
    ctx.restore();
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.fillStyle = '#1d2230';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((l, i) => ctx.fillText(l, x + 18, y + 11 + i * size * 1.2));
    const tm = { w: 0, h: 0 };
    ctx.font = `800 22px ${FONT}`;
    tm.w = ctx.measureText(nick).width + 24;
    tm.h = 32;
    drawTag(nick, x + w / 2, bottomY + 24, 22, tm, '#ffd36b', false);
  }

  function drawOverlays(placed) {
    for (const p of placed) if (p.moved && p.item.ax !== undefined) drawLeader(p);
    for (const p of placed) {
      const { item } = p;
      if (item.kind === 'bubble') drawBubble(p.m, p.cx, p.cy, item.nick);
      else drawTag(item.text, p.cx, p.cy, item.size, p.m, item.color || '#fff', item.style === 'pill');
    }
  }

  /*
   * Yeni bina önce kısa bir inşaat gösterir: iskele yükselir, içinde duvarlar örülür, dipte toz
   * kalkar (BUILD_S saniye). Sonra bina her zamanki gibi zıplayarak belirir.
   */
  const BUILD_S = 1.1;
  const raising = new Map(); // bina id → inşaatın başladığı an
  function drawScaffold(o, b, t) {
    const u = L.tw;
    const key = b.type === 'ev' ? 'ev' : b.type;
    const [A, B, H] = SHADOW[key] || [0.38, 0.34, 0.6];
    const rise = Math.min(1, t * 1.4);
    const hgt = u * (H + 0.12) * rise;
    // Toz bulutu (dipte, genişleyip söner)
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2 + 0.4;
      const r = 0.25 + 0.3 * t;
      const [x, y] = pt(o, Math.cos(ang) * r, Math.sin(ang) * r, u * 0.04);
      ctx.globalAlpha = (1 - t) * 0.55;
      ellipse(x, y, u * (0.06 + 0.06 * t), u * (0.04 + 0.04 * t), '#e6d9bf');
    }
    ctx.globalAlpha = 1;
    // Örülmekte olan duvar
    if (hgt > u * 0.05) box(o, { a: A * 0.9, b: B * 0.9, h: hgt * 0.75 }, '#d8c39d', '#c8b28a');
    // İskele: köşe direkleri, yatay tahtalar, ön yüzlerde çapraz destek
    ctx.strokeStyle = tint('#a77a4a');
    ctx.lineWidth = Math.max(1.5, u * 0.02);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const cs = [[-A, -B], [A, -B], [A, B], [-A, B]];
    for (const [ga, gb] of cs) {
      ctx.moveTo(...pt(o, ga, gb, 0));
      ctx.lineTo(...pt(o, ga, gb, hgt));
    }
    for (let z = u * 0.16; z <= hgt; z += u * 0.18) {
      for (let i = 0; i < 4; i++) {
        const [a0, b0] = cs[i];
        const [a1, b1] = cs[(i + 1) % 4];
        ctx.moveTo(...pt(o, a0, b0, z));
        ctx.lineTo(...pt(o, a1, b1, z));
      }
    }
    ctx.moveTo(...pt(o, -A, B, 0));
    ctx.lineTo(...pt(o, A, B, hgt));
    ctx.moveTo(...pt(o, A, -B, 0));
    ctx.lineTo(...pt(o, A, B, hgt));
    ctx.stroke();
    return Math.max(hgt, u * 0.5);
  }

  function popScale(t) {
    if (t >= 1) return 1;
    const s = 1.70158 * 1.4;
    const p = t - 1;
    return 1 + p * p * ((s + 1) * p + s);
  }

  // Ev sahibi tanıtımı: her an tek bir bina öne çıkar, sahibinin adı görünür.
  // Böylece isimler üst üste binmeden herkesin evi sırayla ekrana gelir.
  const SPOT_MS = 6000;
  const spot = { id: null, until: 0, idx: -1 };

  function updateSpotlight(now) {
    if (cam.cur) {
      // Kamera bir eve ya da köylüye odaklanmışken başka ev tanıtılmaz.
      spot.id = cam.cur.kind === 'walker' ? null : cam.cur.buildingId;
      spot.until = 0;
      return;
    }
    if (!snap.buildings.length || snap.dugun.active) {
      spot.id = null;
      return;
    }
    if (now < spot.until && snap.buildings.some((b) => b.id === spot.id)) return;
    const list = [...snap.buildings].sort((a, b) => a.id - b.id);
    spot.idx = (spot.idx + 1) % list.length;
    spot.id = list[spot.idx].id;
    spot.until = now + SPOT_MS;
  }

  function drawSpotGlow(o, now) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 250);
    const k = 0.48 + pulse * 0.04;
    const pts = [pt(o, -k, -k, 0), pt(o, k, -k, 0), pt(o, k, k, 0), pt(o, -k, k, 0)];
    // Gece binaları beyaza patlatmaması için hafif dolgu + net altın çerçeve.
    ctx.save();
    ctx.globalAlpha = (0.14 + pulse * 0.1) * (1 - sky.night * 0.35) + sky.night * 0.1;
    poly(pts, '#ffe27a', true);
    ctx.globalAlpha = 0.55 + pulse * 0.35;
    path(pts);
    ctx.strokeStyle = '#ffd36b';
    ctx.lineWidth = Math.max(2, L.tw * 0.035);
    ctx.stroke();
    ctx.restore();
    glow(o.x, o.y, L.tw * 0.52, (0.15 + pulse * 0.1) * (1 - sky.night * 0.3));
  }

  // ---------- kamera: !evim yazanın evine yaklaşır ----------
  const homeQueue = [];
  const cam = { cur: null, k: 0, px: 0, py: 0 };
  let capturing = false; // kartpostal çiziliyor
  const CAM_MS = 6500;
  const easeIO = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

  function requestHome(e, kind = 'home') {
    if (homeQueue.length >= 4 || homeQueue.some((q) => q.uid === e.uid) || (cam.cur && cam.cur.uid === e.uid)) return;
    homeQueue.push({ kind, uid: e.uid, nick: e.nick, buildingId: e.buildingId });
  }

  function updateCamera(now) {
    // Kartpostal çekilirken kamera tam köy görünümündedir (!evim yakınlaşması kareye girmez).
    if (capturing) {
      cam.k = 0;
      return;
    }
    if (!cam.cur && homeQueue.length) {
      cam.cur = homeQueue.shift();
      cam.cur.t0 = now;
      Sound.play('home');
    }
    if (!cam.cur) {
      cam.k = 0;
      return;
    }
    const t = now - cam.cur.t0;
    let o = null;
    if (cam.cur.kind === 'walker') {
      // !ben: kamera köylüyü takip eder.
      const w = walkers.get(cam.cur.uid);
      if (w) o = iso(w.gx, w.gy, villagerScale() * 1.6);
    } else {
      const b = snap.buildings.find((x) => x.id === cam.cur.buildingId);
      if (b) o = iso(b.x + 0.5, b.y + 0.5, L.tw * 0.35);
    }
    if (!o || t > CAM_MS) {
      cam.cur = null;
      cam.k = 0;
      return;
    }
    cam.k = Math.min(easeIO(t / 800), easeIO((CAM_MS - t) / 800));
    cam.px = o.x;
    cam.py = o.y;
  }

  function camParams() {
    const Z = Math.max(1.4, Math.min(2.6, 220 / L.tw));
    const z = 1 + (Z - 1) * cam.k;
    return { z, sx: cam.px + (STAGE_W / 2 - cam.px) * cam.k, sy: cam.py + (860 - cam.py) * cam.k };
  }
  /**
   * Durgun anlarda kamera köyün ortasına doğru çok yavaş "nefes alır" (en çok %1,8 yakınlaşma).
   * Bir olay gelince yumuşakça durur; `!ben` / `!evim` yakınlaşması sırasında kapalıdır.
   * Adreste `?kamera=sabit` yazan sayfada hiç çalışmaz. Sahne yeniden çizilmez: tuval CSS ile
   * ölçeklenir (ekran kartı yapar), böylece önbellekli görüntüler her karede büyütülmez.
   */
  const BREATH_OFF = params.get('kamera') === 'sabit';
  const BREATH_IDLE_MS = 6000;
  const breath = { quiet: 0, z: 1, x: 0, y: 0, lastEventAt: 0 };
  function updateBreath(now, dt) {
    const idle = !BREATH_OFF && !snap.dugun.active && now - breath.lastEventAt > BREATH_IDLE_MS;
    breath.quiet += ((idle ? 1 : 0) - breath.quiet) * Math.min(1, dt * 0.5);
    if (breath.quiet < 0.001) breath.quiet = 0;
    const c = iso(L.vx + L.gw / 2, L.vy + L.gh / 2);
    breath.x = c.x;
    breath.y = c.y;
    const z = 1 + 0.018 * breath.quiet * (1 - cam.k) * (0.5 - 0.5 * Math.cos((now / 16000) * Math.PI * 2));
    const zr = Math.round(z * 2000) / 2000; // stil yalnızca gözle görülür değişimde yazılır
    if (zr === breath.z) return;
    breath.z = zr;
    canvas.style.transformOrigin = `${breath.x.toFixed(0)}px ${breath.y.toFixed(0)}px`;
    canvas.style.transform = zr === 1 ? '' : `scale(${zr})`;
  }
  function applyCam() {
    if (cam.k <= 0) return;
    const { z, sx, sy } = camParams();
    ctx.translate(sx, sy);
    ctx.scale(z, z);
    ctx.translate(-cam.px, -cam.py);
  }
  function camMap(x, y) {
    if (cam.k <= 0) return [x, y];
    const { z, sx, sy } = camParams();
    return [(x - cam.px) * z + sx, (y - cam.py) * z + sy];
  }

  // ---------- hava: yağmur ve kar ----------
  function drawWeather(now) {
    const w = view().weather;
    if (w === 'yagmur') {
      ctx.fillStyle = 'rgba(40,52,75,.12)';
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.strokeStyle = 'rgba(210,225,255,.5)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const H = STAGE_H + 80;
      const W = STAGE_W + 300;
      for (let i = 0; i < 170; i++) {
        const sp = 1.1 + rand01(i * 1.9) * 0.5;
        const y = ((rand01(i * 2.3) * H + now * sp) % H) - 40;
        const x = ((((rand01(i * 1.3) * W - y * 0.25) % W) + W) % W) - 150;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 7, y + 28);
      }
      ctx.stroke();
    } else if (w === 'kar') {
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      const H = STAGE_H + 20;
      for (let i = 0; i < 170; i++) {
        const sp = 0.04 + rand01(i * 3.1) * 0.05;
        const y = ((rand01(i * 2.7) * H + now * sp) % H) - 10;
        const x = rand01(i * 1.7) * STAGE_W + Math.sin(now / 1300 + i) * 18;
        const r = 2 + rand01(i * 4.3) * 3.5;
        ctx.globalAlpha = 0.55 + rand01(i) * 0.45;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // Halka ve ok yalnızca en son yazan birkaç kişide (aynı anda çok kişi gelirse ekran dolmasın).
  let recentSet = new Set();
  function updateRecent(now) {
    const active = [];
    for (const [uid, t] of lastActive.entries()) {
      const age = now - t;
      if (age >= NAME_SHOW_MS) {
        lastActive.delete(uid);
        continue;
      }
      if (age < HIGHLIGHT_MS) active.push([uid, t]);
    }
    recentSet = new Set(
      active
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_NAMES)
        .map(([uid]) => uid),
    );
  }

  // ---------- kare çizimi ----------
  function drawWorld(now, dt) {
    renderGround();
    updateRecent(now);
    updateCamera(now);
    updateBreath(now, dt);
    ctx.save();
    applyCam();
    ctx.drawImage(groundCv, 0, 0, STAGE_W, STAGE_H);
    drawField(now);
    updateSpotlight(now);

    const occupied = new Set(snap.buildings.map((b) => `${b.x},${b.y}`));
    spriteBudget = SPRITE_BUDGET;
    if (spriteCache.size > snap.buildings.length) {
      const ids = new Set(snap.buildings.map((b) => b.id));
      for (const id of spriteCache.keys()) if (!ids.has(id)) spriteCache.delete(id);
    }
    shadowPath = new Path2D();
    aoInner = new Path2D();
    aoOuter = new Path2D();
    dirtPath = new Path2D();
    sunDir = sunShadow();
    for (const b of snap.buildings) {
      const o = iso(b.x + 0.5, b.y + 0.5);
      if (b.id === spot.id) drawSpotGlow(o, now);
      drawBuildingGround(b, o, now);
    }
    fillShadows();
    drawPuddles(now, occupied);
    drawFootprints(now);
    drawCloudShadows(dt);

    // Derinliğe göre sıralı çizim: arkadaki önce.
    const ents = [];
    for (const b of snap.buildings) ents.push({ d: b.x + b.y + 1, kind: 'b', b });
    for (const d of snap.decor) {
      const p = decorPos(d, occupied);
      ents.push({ d: p.gx + p.gy, kind: 'd', item: d, p });
    }
    const dancing = snap.dugun.active;
    for (const w of walkers.values()) ents.push({ d: w.gx + w.gy, kind: 'w', w, late: dancing });
    updateAnimals(dt, occupied);
    for (const a of animals) ents.push({ d: a.gx + a.gy, kind: 'a', a });
    const snowman = snowmanSpot(occupied);
    if (snowman) ents.push({ d: snowman.gx + snowman.gy, kind: 's', q: snowman });
    ents.sort((a, b) => a.d - b.d);

    const lead = snap.dugun.active ? halayOrder().leadUid : null;
    const labels = [];
    const halayPts = new Map();
    const drawEnt = (e) => {
      if (e.kind === 'b') {
        const b = e.b;
        const o = iso(b.x + 0.5, b.y + 0.5);
        const r0 = raising.get(b.id);
        if (r0 !== undefined && (now - r0) / 1000 >= BUILD_S) {
          // İskele bitti: bina belirir, parıltı çıkar.
          raising.delete(b.id);
          born.set(b.id, now);
          sparkle(b);
          if (BIG.has(b.type)) fireworks(b);
        }
        const t0 = born.get(b.id);
        const age = t0 ? (now - t0) / 1000 : 999;
        if (t0 && age >= NEW_BUILDING_LABEL_S) born.delete(b.id);
        const s = popScale(Math.min(1, age / 0.6));
        const draw = DRAW[b.type] || drawHouse;
        let top;
        if (raising.has(b.id)) {
          top = drawScaffold(o, b, (now - raising.get(b.id)) / 1000 / BUILD_S);
        } else if (s !== 1) {
          ctx.save();
          ctx.translate(o.x, o.y);
          ctx.scale(s, s);
          ctx.translate(-o.x, -o.y);
          top = draw(o, b, now);
          ctx.restore();
        } else {
          top = drawBuildingCached(b, o, now, draw);
        }
        const anchor = { ax: o.x, ay: o.y - top * 0.6, who: b.owner };
        if (cam.cur && cam.cur.kind !== 'walker' && cam.cur.buildingId === b.id) {
          labels.push({ key: `h${b.id}`, kind: 'label', style: 'pill', text: `🏠 ${cam.cur.nick}${b.type === 'ev' && (b.level || 1) > 1 ? ' ' + '⭐'.repeat((b.level || 1) - 1) : ''}`, x: o.x, y: o.y - top - 26, size: 26, priority: 300, ...anchor, who: `home-${b.owner}` });
        } else if (age < NEW_BUILDING_LABEL_S) {
          labels.push({ key: `b${b.id}`, kind: 'label', text: b.ownerNick, x: o.x, y: o.y + L.tw * 0.45, size: 28, color: '#ffd36b', priority: 80 + (NEW_BUILDING_LABEL_S - age) / NEW_BUILDING_LABEL_S, ...anchor });
        } else if (b.id === spot.id) {
          labels.push({ key: `b${b.id}`, kind: 'label', style: 'pill', text: `${EMOJI[b.type] || '🏠'} ${b.ownerNick}`, x: o.x, y: o.y - top - 30, size: 28, priority: 70, ...anchor });
        } else if (b.type === 'meydan' && !snap.dugun.active) {
          labels.push({ key: `b${b.id}`, kind: 'label', text: b.ownerNick, x: o.x, y: o.y + L.tw * 0.5, size: 22, color: '#fff', priority: 10, ...anchor });
        }
      } else if (e.kind === 'd') {
        const o = iso(e.p.gx, e.p.gy);
        if (e.item.type === 'agac') drawTree(o, e.item.id, now);
        else if (e.item.type === 'cit') drawFence(o);
        else drawChicken(o, e.item.id, now);
        if (newDecor.delete(e.item.id)) twinkle(o.x, o.y - L.tw * 0.3);
      } else if (e.kind === 'a') {
        drawAnimal(e.a, now);
      } else if (e.kind === 's') {
        drawSnowman(e.q);
      } else {
        const w = e.w;
        const pos = drawVillager(w, now, lead);
        if (snap.dugun.active) halayPts.set(w.uid, pos);
        let bubble = bubbles.get(w.uid);
        if (bubble && bubble.until <= now) {
          bubbles.delete(w.uid);
          bubble = null;
        }
        const since = now - (lastActive.get(w.uid) || -1e9);
        const r = pos.r;
        const anchor = { key: `w${w.uid}`, ax: pos.x, ay: pos.y - r * 3.2, who: w.uid };
        if (bubble && bubble.until > now) {
          labels.push({ kind: 'bubble', text: bubble.text, x: pos.x, y: pos.y - r * 3.6, nick: w.nick, priority: 100 + (bubble.until - now) / BUBBLE_MS, ...anchor });
        } else if (w.uid === lead) {
          labels.push({ kind: 'label', text: `🎖️ ${w.nick}`, x: pos.x, y: pos.y - r * 4.4, size: 26, color: '#ffd36b', priority: 60, ...anchor });
        } else if (since < NAME_SHOW_MS) {
          labels.push({ kind: 'label', cap: 'name', text: w.nick, x: pos.x, y: pos.y - r * 4.2, size: 26, color: '#fff', priority: 50 + (1 - since / NAME_SHOW_MS), ...anchor });
        }
        if (cam.cur && cam.cur.kind === 'walker' && cam.cur.uid === w.uid) {
          labels.push({ kind: 'label', style: 'pill', text: `👋 ${w.nick}`, x: pos.x, y: pos.y - r * 4.6, size: 28, priority: 300, ...anchor, who: `find-${w.uid}` });
        }
      }
    };
    for (const e of ents) if (!e.late) drawEnt(e);
    if (dancing) {
      // Düğünde köy hafifçe kararır; halay alanı ve oyuncular binaların önünde görünür.
      const { vx, vy, gw, gh } = L;
      const c = [iso(vx, vy), iso(vx + gw, vy), iso(vx + gw, vy + gh), iso(vx, vy + gh)].map((q) => [q.x, q.y]);
      ctx.globalAlpha = 0.4;
      poly(c, '#141a2c', true);
      ctx.globalAlpha = 1;
      drawDugunFloor(now);
      for (const e of ents) if (e.late) drawEnt(e);
      drawBunting(now, true);
      drawMusicians(now);
    }
    if (snap.dugun.active) drawHalayChain(halayOrder().list.map((w) => halayPts.get(w.uid)).filter(Boolean));
    drawFireflies(now);
    drawButterflies(now);
    runFireworks(now);
    drawParticles(dt);
    ctx.restore();
    drawGoldenHour();
    drawNightMood();
    drawVignette();
    drawFieldShade();
    drawFallingLeaves(now);
    drawWeather(now);
    // Yazılar en üstte ve çakışmadan yerleştirilir (kamera yakınlaştırınca konumları taşınır).
    for (const l of labels) {
      [l.x, l.y] = camMap(l.x, l.y);
      if (l.ax !== undefined) [l.ax, l.ay] = camMap(l.ax, l.ay);
    }
    drawOverlays(placeOverlays(labels));
  }

  /** Sabah ve akşamüstü bütün sahneye yukarıdan yumuşak turuncu-pembe ışık. */
  function drawGoldenHour() {
    const w = sky.warm * (1 - sky.night * 0.7);
    if (w < 0.05 || transparent) return;
    ctx.save();
    // Pembe-mor alt ton (yeşili zeytine çevirmemek için turuncu değil).
    const grad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    grad.addColorStop(0, `rgba(255,140,150,${0.32 * w})`);
    grad.addColorStop(1, `rgba(140,90,170,${0.22 * w})`);
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    // Güneşin olduğu üst köşeden sıcak ışık: sabah solda, akşam sağda.
    const sx = sky.hours < 12 ? STAGE_W * 0.1 : STAGE_W * 0.9;
    const sun = ctx.createRadialGradient(sx, 260, 0, sx, 260, 1400);
    sun.addColorStop(0, `rgba(255,178,110,${0.42 * w})`);
    sun.addColorStop(0.5, `rgba(255,150,110,${0.16 * w})`);
    sun.addColorStop(1, 'rgba(255,140,110,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.restore();
  }

  /** Gündüz kenarlarda hafif kararma: göz köye çekilsin. Saydam arka planda çizilmez. */
  function drawVignette() {
    const a = 0.2 * (1 - sky.night);
    if (a < 0.02 || transparent) return;
    const c0 = iso(L.vx + L.gw / 2, L.vy + L.gh / 2, L.tw * 0.6);
    const [cx, cy] = camMap(c0.x, c0.y);
    const g = ctx.createRadialGradient(cx, cy, 480, cx, cy, 1300);
    g.addColorStop(0, 'rgba(16,24,12,0)');
    g.addColorStop(1, `rgba(16,24,12,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  }

  /** Gece: köyün üstüne soğuk ay ışığı, ekran kenarlarına yumuşak karanlık (sahne düz görünmesin). */
  function drawNightMood() {
    const n = sky.night;
    if (n < 0.05 || transparent) return;
    const c0 = iso(L.vx + L.gw / 2, L.vy + L.gh / 2, L.tw * 0.6);
    const [cx, cy] = camMap(c0.x, c0.y);
    ctx.save();
    const moon = ctx.createRadialGradient(cx, cy, 0, cx, cy, 620);
    moon.addColorStop(0, `rgba(120,150,215,${0.2 * n})`);
    moon.addColorStop(1, 'rgba(120,150,215,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    const edge = ctx.createRadialGradient(cx, cy, 420, cx, cy, 1250);
    edge.addColorStop(0, 'rgba(4,8,20,0)');
    edge.addColorStop(1, `rgba(4,8,20,${0.38 * n})`);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.restore();
  }

  /**
   * TikTok'un yorumları ekranın altına (y > 1300) yazılır. Alttaki tarla orada sönük ve koyu
   * durur ki yorumlar okunabilsin. Yalnızca çizilmiş yerler koyulaşır (saydam arka plan bozulmaz).
   */
  const FIELD_SHADE_TOP = 1290;
  function drawFieldShade() {
    const a = 0.42 * (1 - sky.night * 0.5);
    const grad = ctx.createLinearGradient(0, FIELD_SHADE_TOP, 0, FIELD_SHADE_TOP + 180);
    grad.addColorStop(0, 'rgba(18,24,16,0)');
    grad.addColorStop(1, `rgba(18,24,16,${a})`);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = grad;
    ctx.fillRect(0, FIELD_SHADE_TOP, STAGE_W, STAGE_H - FIELD_SHADE_TOP);
    ctx.restore();
  }

  /** Görünüm değişince köylünün etrafında kısa bir parıltı. */
  function sparkleAt(uid) {
    const w = walkers.get(uid);
    if (!w || !L) return;
    const c = iso(w.gx, w.gy, villagerScale() * 2);
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = L.tw * (0.8 + Math.random());
      particles.push({
        x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - L.tw * 0.5, life: 0.8,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, color: i % 2 ? '#ffffff' : '#ffd36b',
      });
    }
  }

  function sparkle(b) {
    if (!L) return;
    const c = iso(b.x + 0.5, b.y + 0.5, L.tw * 0.4);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = L.tw * (1.5 + Math.random() * 2);
      particles.push({
        x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - L.tw, life: 1,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, color: i % 3 === 0 ? '#ffffff' : CONFETTI[i % CONFETTI.length],
      });
    }
  }

  /**
   * Efekt hediyenin büyüklüğüne göre sabittir (şans yok): süs → küçük parıltı, bina → konfeti,
   * büyük bina ve konak → konfetiye ek havai fişek. Ekran yanıp sönmez; yalnızca parçacıklar.
   */
  const newDecor = new Set();
  function twinkle(x, y) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const v = L.tw * 0.7;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - L.tw * 0.4, life: 0.7, g: 10, dot: true, size: 3.5, color: i % 2 ? '#ffffff' : '#ffd36b' });
    }
  }
  const fireworkQueue = [];
  const FIREWORK_COLORS = ['#ffd36b', '#ff6b9a', '#6bd5ff', '#b6f36b'];
  function fireworks(b) {
    const t = performance.now();
    for (let i = 0; i < 3; i++) fireworkQueue.push({ at: t + 250 + i * 420, b, i });
  }
  function runFireworks(now) {
    for (let k = fireworkQueue.length - 1; k >= 0; k--) {
      const f = fireworkQueue[k];
      if (now < f.at) continue;
      fireworkQueue.splice(k, 1);
      const dx = [-0.9, 0.9, 0][f.i] * L.tw;
      const c = iso(f.b.x + 0.5, f.b.y + 0.5, L.tw * (2.1 + 0.35 * f.i));
      const color = FIREWORK_COLORS[(f.i + f.b.x + f.b.y) % FIREWORK_COLORS.length];
      const n = 30;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const v = L.tw * 1.5;
        particles.push({ x: c.x + dx, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.3, g: 28, drag: 1.6, dot: true, size: 4.5, color: i % 3 ? color : '#ffffff' });
      }
    }
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.g === undefined ? 40 : p.g) * dt;
      if (p.drag) {
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      if (p.dot) {
        ctx.globalAlpha = Math.min(1, p.life * 1.4);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        continue;
      }
      p.rot += p.vr * dt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-6, -3.5, 12, 7);
      ctx.restore();
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    updateSky();
    document.body.classList.toggle('night', sky.night > 0.5);
    // Üst kartın ince renk şeridi mevsime uyar.
    const season = snap ? currentSeason() : '';
    if (document.body.dataset.mevsim !== season) document.body.dataset.mevsim = season;
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    if (snap && L) {
      try {
        updateWalkers(dt, now);
        drawWorld(now, dt);
      } catch (err) {
        console.error(err);
      }
    }
    requestAnimationFrame(frame);
  }

  // ---------- ses ----------
  // Tüm sesler tarayıcıda üretilir (ses dosyası yok). OBS'te kaynağın sesi açık olmalı;
  // normal tarayıcıda sayfaya bir kez tıklamak gerekebilir. ?sessiz=1 ile sayfa ses çıkarmaz.
  const Sound = (() => {
    let ac = null;
    let master = null;
    let noiseBuf = null;
    let nextBeat = 0;
    let beat = 0;
    const lastPlayed = {};
    const settings = () => view().sound || {};
    const enabled = () => !muted && settings().enabled !== false;

    function audio() {
      if (!enabled()) return null;
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
        master = ac.createGain();
        master.connect(ac.destination);
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      const vol = settings().volume === undefined ? 0.6 : Number(settings().volume);
      master.gain.value = Math.max(0, Math.min(1, vol)) * 0.5;
      return ac;
    }

    function tone(freq, start, dur, { type = 'triangle', gain = 0.3, to = null, vib = 0 } = {}) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, start);
      if (to) o.frequency.exponentialRampToValueAtTime(to, start + dur);
      if (vib) {
        const lfo = ac.createOscillator();
        const lg = ac.createGain();
        lfo.frequency.value = 6;
        lg.gain.value = vib;
        lfo.connect(lg);
        lg.connect(o.frequency);
        lfo.start(start);
        lfo.stop(start + dur + 0.05);
      }
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(gain, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      o.connect(g);
      g.connect(master);
      o.start(start);
      o.stop(start + dur + 0.05);
    }

    function noise(start, dur, { gain = 0.3, filter = 'bandpass', freq = 1200, q = 1 } = {}) {
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.5), ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const f = ac.createBiquadFilter();
      f.type = filter;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ac.createGain();
      g.gain.setValueAtTime(gain, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(start);
      src.stop(start + dur + 0.02);
    }

    const note = (n) => 440 * 2 ** ((n - 69) / 12);
    const seq = (notes, step, opts, delay = 0) => {
      const t = ac.currentTime + 0.02 + delay;
      notes.forEach((n, i) => n && tone(note(n), t + i * step, step * 1.8, opts));
    };

    const SFX = {
      join: () => tone(660, ac.currentTime + 0.01, 0.14, { type: 'sine', gain: 0.22, to: 990 }),
      decor: () => seq([84, 88], 0.08, { type: 'sine', gain: 0.16 }),
      building: () => {
        const t = ac.currentTime + 0.01;
        noise(t, 0.07, { gain: 0.6, freq: 800, q: 3 });
        noise(t + 0.17, 0.07, { gain: 0.6, freq: 800, q: 3 });
        seq([72, 76, 79, 84], 0.09, { gain: 0.2 }, 0.34);
      },
      upgrade: () => seq([72, 76, 79, 84, 88, 91], 0.07, { gain: 0.18 }),
      fanfare: () => {
        seq([67, 72, 76, 79, 0, 76, 79, 84], 0.12, { gain: 0.22 });
        seq([55, 60, 64, 67, 0, 64, 67, 72], 0.12, { gain: 0.12, type: 'square' });
      },
      home: () => seq([79, 84, 88], 0.14, { type: 'sine', gain: 0.22 }),
      harvest: () => seq([72, 74, 76, 79, 81, 84], 0.08, { gain: 0.2 }),
      soft: () => seq([76], 0.1, { type: 'sine', gain: 0.15 }),
    };
    const MIN_GAP = { decor: 300, join: 250, soft: 400 };

    function play(name) {
      try {
        const now = performance.now();
        if (now - (lastPlayed[name] || 0) < (MIN_GAP[name] || 120)) return;
        lastPlayed[name] = now;
        if (!audio()) return;
        (SFX[name] || (() => {}))();
      } catch (err) {
        /* ses çalınamazsa oyun etkilenmez */
      }
    }

    // Düğün müziği: davul (düm-tek) ve zurna, 120 vuruş/dk.
    const DRUM = ['D', '', 't', '', 'D', 'D', 't', ''];
    const ZURNA = [[69, 1], [70, 1], [73, 1], [74, 2], [73, 1], [70, 1], [69, 2], [0, 1],
      [74, 1], [73, 1], [70, 1], [69, 1], [67, 1], [69, 3]];
    function musicTick() {
      try {
        const on = snap && snap.dugun && snap.dugun.active && enabled() && settings().music !== false;
        if (!on) {
          nextBeat = 0;
          return;
        }
        if (!audio()) return;
        const step = 60 / 120 / 2;
        if (!nextBeat || nextBeat < ac.currentTime) nextBeat = ac.currentTime + 0.05;
        while (nextBeat < ac.currentTime + 0.3) {
          const d = DRUM[beat % DRUM.length];
          if (d === 'D') {
            tone(120, nextBeat, 0.28, { type: 'sine', gain: 0.7, to: 45 });
            noise(nextBeat, 0.05, { gain: 0.15, filter: 'lowpass', freq: 400 });
          } else if (d === 't') {
            noise(nextBeat, 0.05, { gain: 0.25, filter: 'highpass', freq: 2500 });
          }
          if (beat % 32 === 0) {
            let t = nextBeat;
            for (const [n, len] of ZURNA) {
              if (n) tone(note(n + 12), t, len * step * 0.95, { type: 'sawtooth', gain: 0.05, vib: 7 });
              t += len * step;
            }
          }
          nextBeat += step;
          beat++;
        }
      } catch (err) {
        /* yoksay */
      }
    }
    setInterval(musicTick, 100);
    // Tarayıcılar sesi ancak bir tıklamadan sonra açar.
    window.addEventListener('pointerdown', () => audio(), { passive: true });
    return { play };
  })();

  // ---------- yayın sonu özeti ----------
  let summaryTimer = null;
  const fmtNum = (n) => Number(n || 0).toLocaleString('tr-TR');
  function showSummary(sum) {
    const el = $('summary');
    $('sum-name').textContent = sum.villageName;
    const grid = $('sum-grid');
    grid.replaceChildren();
    const stats = [
      ['⏱️', `${fmtNum(sum.minutes)} dk`, 'yayın'], ['👋', fmtNum(sum.joined), 'yeni köylü'],
      ['💬', fmtNum(sum.comments), 'yorum'], ['❤️', fmtNum(sum.likes), 'beğeni'],
      ['🎁', fmtNum(sum.gifts), 'hediye'], ['🏠', fmtNum(sum.buildings), 'yeni bina'],
      ['⬆️', fmtNum(sum.upgrades), 'büyüyen ev'], ['🏘️', fmtNum(sum.houses), 'köydeki hane'],
    ];
    for (const [icon, value, label] of stats) {
      const d = document.createElement('div');
      d.className = 'stat';
      const i = document.createElement('span');
      i.className = 'i';
      i.textContent = icon;
      const v = document.createElement('b');
      v.textContent = value;
      const l = document.createElement('small');
      l.textContent = label;
      d.append(i, v, l);
      grid.append(d);
    }
    const top = $('sum-top');
    top.replaceChildren();
    if (sum.top.length) {
      const h = document.createElement('div');
      h.className = 'top-h';
      h.textContent = 'Bu yayının destekçileri';
      top.append(h);
      sum.top.forEach((t, i) => {
        const r = document.createElement('div');
        r.className = 'top-r';
        const n = document.createElement('b');
        n.textContent = t.nick;
        r.append(['🥇', '🥈', '🥉'][i] + ' ', n, ` · ${fmtNum(t.diamonds)} 💎`);
        top.append(r);
      });
    }
    el.classList.add('show');
    stage.classList.add('ozet-acik');
    Sound.play('fanfare');
    for (let i = 0; i < 80; i++) {
      particles.push({
        x: Math.random() * STAGE_W, y: 300 + Math.random() * 100, vx: (Math.random() - 0.5) * 80, vy: 60 + Math.random() * 120,
        life: 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, color: CONFETTI[i % CONFETTI.length],
      });
    }
    clearTimeout(summaryTimer);
    summaryTimer = setTimeout(hideSummary, 60000);
  }
  function hideSummary() {
    clearTimeout(summaryTimer);
    $('summary').classList.remove('show');
    stage.classList.remove('ozet-acik');
  }

  // ---------- başlık, bildirimler ----------
  /** Sayı değişince kısa bir zıplama (ilk çizimde değil). */
  function setCount(id, text) {
    const el = $(id);
    if (el.textContent === text) return;
    const first = !el.dataset.ready;
    el.textContent = text;
    el.dataset.ready = '1';
    if (first) return;
    el.classList.remove('bump');
    void el.offsetWidth; // animasyonu yeniden başlat
    el.classList.add('bump');
  }

  function renderHud() {
    $('village-name').textContent = snap.name;
    $('week').textContent = `${snap.week}. hafta`;
    const m = $('muhtar');
    m.replaceChildren();
    const label = document.createElement('span');
    label.className = 'k';
    label.textContent = '🎖️ Muhtar';
    const b = document.createElement('b');
    b.textContent = snap.muhtar ? snap.muhtar.nick : 'henüz yok';
    m.append(label, ' ', b);

    const top = $('top');
    top.replaceChildren();
    if (snap.leaderboard.length) {
      top.append('🏆 ');
      snap.leaderboard.slice(0, 3).forEach((r, i) => {
        if (i) top.append(' · ');
        const n = document.createElement('b');
        n.textContent = r.nick;
        top.append(n, ` ${r.diamonds}💎`);
      });
    } else {
      top.textContent = '🏆 İlk hediyeyi sen at!';
    }

    const g = snap.nextMilestone;
    if (g) {
      $('goal-label').textContent = g.id === 'dugun' ? 'Köy düğünü 💃' : `Hedef: ${g.count} ev`;
      setCount('goal-count', `${g.current} / ${g.count}`);
      $('goal-fill').style.width = `${Math.min(100, (g.current / g.count) * 100)}%`;
    } else {
      $('goal-label').textContent = 'Tüm hedefler tamam';
      setCount('goal-count', `${snap.houses} ev`);
      $('goal-fill').style.width = '100%';
    }
    $('crop-fill').style.width = `${Math.round(snap.crop * 100)}%`;
    setCount('crop-count', `${snap.harvests} hasat`);

    const q = snap.goal;
    $('quest').style.display = q && q.enabled ? '' : 'none';
    if (q && q.enabled) {
      const short = { degirmen: 'Değirmen', okul: 'Okul', hamam: 'Hamam' }[q.reward] || q.rewardLabel;
      $('quest-label').textContent = q.done ? `✅ ${short}` : `${EMOJI[q.reward] || '🤝'} ${short}`;
      setCount('quest-count', q.done ? 'tamam' : `%${Math.floor((q.current / q.target) * 100)}`);
      $('quest-fill').style.width = `${q.done ? 100 : Math.min(100, (q.current / q.target) * 100)}%`;
    }
  }

  function toast(parts, big = false, icon = '✨') {
    const el = document.createElement('div');
    el.className = big ? 'toast big' : 'toast';
    const i = document.createElement('span');
    i.className = 'ico';
    i.textContent = icon;
    const t = document.createElement('span');
    t.className = 'txt';
    for (const p of parts) {
      if (typeof p === 'string') t.append(p);
      else {
        const b = document.createElement('b');
        b.textContent = p.b;
        t.append(b);
      }
    }
    el.append(i, t);
    const feed = $('feed');
    feed.append(el);
    while (feed.children.length > 2) feed.firstChild.remove();
    setTimeout(() => el.remove(), 5100);
  }

  // Çok sık gelen olayları (gül, yeni köylü) tek bildirimde topla.
  const batches = {};
  function batched(kind, nick, render) {
    const b = batches[kind] || (batches[kind] = { names: [], timer: null });
    b.names.push(nick);
    if (b.timer) return;
    b.timer = setTimeout(() => {
      const names = b.names;
      batches[kind] = null;
      render(names[0], names.length - 1);
    }, 1500);
  }

  const bannerQueue = [];
  let bannerBusy = false;
  function banner(text, sub) {
    bannerQueue.push({ text, sub });
    if (!bannerBusy) nextBanner();
  }
  function nextBanner() {
    const item = bannerQueue.shift();
    const el = $('banner');
    if (!item) {
      bannerBusy = false;
      stage.classList.remove('afis-acik');
      return;
    }
    bannerBusy = true;
    stage.classList.add('afis-acik');
    el.replaceChildren(item.text);
    if (item.sub) {
      const s = document.createElement('small');
      s.textContent = item.sub;
      el.append(s);
    }
    el.classList.add('show');
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(nextBanner, 450);
    }, 4200);
  }

  function handle(e) {
    breath.lastEventAt = performance.now();
    switch (e.type) {
      case 'home':
        markActive(e.uid);
        requestHome(e);
        break;
      case 'look': {
        markActive(e.uid);
        const w = walkers.get(e.uid);
        if (w) applyLook(w, e);
        sparkleAt(e.uid);
        if (e.gender) toast([{ b: e.nick }, ` görünümünü değiştirdi: ${e.label}`], false, e.gender === 'k' ? '👩' : '👨');
        Sound.play('soft');
        break;
      }
      case 'house_max':
        toast([{ b: e.nick }, ' en büyük eve zaten sahip! 🏡'], false, '⭐');
        break;
      case 'find':
        markActive(e.uid);
        requestHome(e, 'walker');
        break;
      case 'home_none':
        markActive(e.uid);
        toast([{ b: e.nick }, ', henüz evin yok. Orta hediyeyle ev yaptırabilirsin!'], false, '🏠');
        Sound.play('soft');
        break;
      case 'welcome_back': {
        markActive(e.uid);
        const homeText = e.buildingType === 'ev'
          ? (e.level >= 3 ? 'Konağın seni bekliyordu' : e.level === 2 ? '2 katlı evin seni bekliyordu' : 'Evin seni bekliyordu')
          : 'Binan köyde seni bekliyordu';
        toast([{ b: e.nick }, ` hoş geldin! ${homeText}`], false, '🏡');
        Sound.play('soft');
        break;
      }
      case 'roof': {
        markActive(e.uid);
        const b = snap && snap.buildings.find((x) => x.id === e.buildingId);
        if (b) {
          born.set(b.id, performance.now());
          sparkle(b);
        }
        toast([{ b: e.nick }, e.hex ? ` evinin çatısını ${e.label} yaptı` : ' evinin çatısını varsayılana döndürdü'], false, '🎨');
        Sound.play('soft');
        break;
      }
      case 'roof_none':
        markActive(e.uid);
        toast([{ b: e.nick }, ', çatı boyamak için önce bir evin olmalı!'], false, '🏠');
        Sound.play('soft');
        break;
      case 'roof_help':
        markActive(e.uid);
        toast([{ b: e.nick }, `, renk seç: !çatı ${(e.colors || []).slice(0, 5).join(', ')}…`], false, '🎨');
        Sound.play('soft');
        break;
      case 'upgrade': {
        const b = e.building;
        markActive(b.owner);
        born.set(b.id, performance.now());
        sparkle(b);
        if (e.level >= 3) fireworks(b);
        const what = e.level >= 3 ? 'bahçeli konağa çevirdi' : `${e.level} katlı yaptı`;
        if (e.free) toast(['Yayıncıdan hediye: ', { b: b.ownerNick }, e.level >= 3 ? ' artık konakta!' : ` evi ${e.level} katlı oldu!`], true, '🎁');
        else toast([{ b: b.ownerNick }, ` evini ${what}`], e.level >= 3, e.level >= 3 ? '🏡' : '⬆️');
        Sound.play('upgrade');
        suggestTip('cati');
        break;
      }
      case 'goal_complete':
        banner(`Ortak görev tamam! ${EMOJI[e.building.type] || ''}`, `Beğenileriniz köye ${e.label} kazandırdı`);
        Sound.play('fanfare');
        break;
      case 'summary':
        showSummary(e.summary);
        break;
      case 'summary_hide':
        hideSummary();
        break;
      case 'say':
        markActive(e.uid);
        bubbles.set(e.uid, { text: e.text, until: performance.now() + BUBBLE_MS });
        break;
      case 'building':
        if (e.building.owner !== '__koy') markActive(e.building.owner);
        born.set(e.building.id, performance.now());
        raising.set(e.building.id, performance.now());
        if (e.free) {
          const msg = e.building.owner === '__koy'
            ? ['Köye yeni ', { b: LABEL[e.building.type] || e.label }, ' eklendi!']
            : e.building.type === 'ev'
              ? ['Yayıncıdan hediye: ', { b: e.building.ownerNick }, ' artık ev sahibi!']
              : ['Yayıncıdan hediye: ', { b: e.building.ownerNick }, ` adına ${LABEL[e.building.type] || e.label} yapıldı!`];
          toast(msg, true, e.building.type === 'ev' && e.building.owner !== '__koy' ? '🎁' : (EMOJI[e.building.type] || '🎁'));
          Sound.play(BIG.has(e.building.type) ? 'fanfare' : 'building');
        } else if (e.tier !== 'gorev') {
          toast([{ b: e.building.ownerNick }, ` ${LABEL[e.building.type] || e.label} yaptırdı`], BIG.has(e.building.type), EMOJI[e.building.type] || '🏠');
          Sound.play(BIG.has(e.building.type) ? 'fanfare' : 'building');
        }
        if (e.building.type === 'ev' && e.building.owner !== '__koy') suggestTip('evim');
        break;
      case 'decor':
        newDecor.add(e.decor.id);
        if (e.decor.owner !== '__koy') markActive(e.decor.owner);
        Sound.play('decor');
        batched('decor', e.decor.ownerNick, (first, more) =>
          toast([{ b: first }, more ? ` ve ${more} kişi köyü süsledi` : ` ${LABEL[e.decor.type] || e.label} ekledi`], false, more ? '🌳' : EMOJI[e.decor.type] || '🌿'));
        break;
      case 'villager_join':
        markActive(e.uid);
        Sound.play('join');
        batched('join', e.nick, (first, more) =>
          toast([{ b: first }, more ? ` ve ${more} kişi köye taşındı` : ' köye taşındı'], false, '👋'));
        suggestTip('look');
        break;
      case 'grow':
        toast(['Köy büyüyor! Yeni arsalar açıldı'], true, '🚜');
        break;
      case 'milestone':
        banner(e.message);
        Sound.play('fanfare');
        break;
      case 'dugun_start':
        banner('Köy düğünü başladı! 💃', 'Davullar çalıyor, herkes halaya!');
        break;
      case 'dugun_end':
        toast(['Düğün bitti, eline sağlık köy!'], true, '🎉');
        break;
      case 'harvest':
        Sound.play('harvest');
        banner('Hasat zamanı! 🌾', `Beğenilerinizle ${e.harvests}. hasat toplandı`);
        break;
      case 'muhtar':
        Sound.play('fanfare');
        banner(`Haftanın muhtarı: ${e.nick} 🎖️`, '"!isim Yeni Ad" yazıp köyün adını değiştirebilir');
        suggestTip('isim');
        break;
      case 'rename':
        banner(`Köyün yeni adı: ${e.name}`, `Muhtar ${e.by} karar verdi`);
        break;
      case 'grid_full':
        toast(['Köyde boş arsa kalmadı!'], true, '📍');
        break;
      case 'reset':
        born.clear();
        walkers.clear();
        bubbles.clear();
        lastActive.clear();
        lastSlot.clear();
        break;
      default:
        break;
    }
  }

  function apply(message) {
    const prevGrid = snap && `${snap.grid.width}x${snap.grid.height}`;
    snap = message.snapshot;
    renderHud();
    if (!L || prevGrid !== `${snap.grid.width}x${snap.grid.height}`) {
      // Izgara büyüyünce binalar kaydırılır; köylüler yeniden yerleşir.
      computeLayout();
      walkers.clear();
    } else if (computeView().key !== L.viewKey) {
      computeLayout();
      for (const w of walkers.values()) {
        const p = randomPoint();
        if (w.gx < L.vx || w.gy < L.vy || w.gx > L.vx + L.gw || w.gy > L.vy + L.gh) Object.assign(w, p);
        w.tgx = p.gx;
        w.tgy = p.gy;
      }
    }
    syncWalkers();
    for (const e of message.events) handle(e);
  }

  // Canlı akış (SSE) birkaç saniye içinde hiç veri getirmezse (ör. bir tünel akışı ara
  // bellekte tutuyorsa) saniyede bir /overlay/poll ile sormaya geçilir.
  const SSE_FALLBACK_MS = 6000;
  let gotMessage = false;
  let pollSince = -1;

  function connect() {
    const es = new EventSource('/events');
    es.onopen = () => { $('offline').style.display = 'none'; };
    es.onerror = () => { $('offline').style.display = 'block'; };
    es.onmessage = (m) => {
      gotMessage = true;
      try {
        apply(JSON.parse(m.data));
      } catch (err) {
        console.error(err);
      }
    };
    setTimeout(() => {
      if (gotMessage) return;
      es.close();
      console.warn('[overlay] Canlı akış gelmedi, sorgulama moduna geçiliyor.');
      poll();
    }, SSE_FALLBACK_MS);
  }

  async function poll() {
    try {
      const res = await fetch(`/overlay/poll?since=${pollSince}`, { cache: 'no-store' });
      const data = await res.json();
      $('offline').style.display = 'none';
      pollSince = data.seq;
      if (data.snapshot) apply({ events: data.events || [], snapshot: data.snapshot });
    } catch (err) {
      $('offline').style.display = 'block';
    }
    setTimeout(poll, 1000);
  }

  // Yönetim paneli için 1080×1920 kartpostal / timelapse karesi üretir (yalnızca aynı kaynak).
  function renderPostcardDataUrl() {
    const out = document.createElement('canvas');
    out.width = SAFE_W;
    out.height = STAGE_H;
    const g = out.getContext('2d');
    if (!transparent) {
      g.fillStyle = '#6fae52';
      g.fillRect(0, 0, SAFE_W, STAGE_H);
    }
    // Sahne genişlemişse (tablet) kartpostal yine ortadaki 1080 px'lik sütundur.
    const side = (STAGE_W - SAFE_W) / 2;
    if (snap && L) {
      // Panel önizlemesi küçük olduğu için pixelRatio düşük olabilir; kartpostalı
      // geçici olarak tam 1080×1920 (pixelRatio = 1) çözünürlükte ayrı tuvale çiz.
      const prevCtx = ctx;
      const prevRatio = pixelRatio;
      ctx = g;
      pixelRatio = 1;
      groundKey = '';
      g.save();
      g.translate(-side, 0);
      const prevK = cam.k;
      capturing = true;
      try {
        updateSky();
        drawWorld(performance.now(), 0);
      } finally {
        capturing = false;
        cam.k = prevK;
        g.restore();
        ctx = prevCtx;
        pixelRatio = prevRatio;
        groundKey = '';
      }
    } else {
      g.drawImage(canvas, -side, 0, STAGE_W, STAGE_H);
    }
    if (snap) {
      // Kartpostal üst başlığı (HTML HUD tuvalde olmadığı için özet şeridi burada çizilir).
      const x = 44;
      const y = 58;
      const w = SAFE_W - 88;
      const h = 138;
      const r = 34;
      g.save();
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
      g.fillStyle = 'rgba(26, 21, 17, 0.84)';
      g.fill();
      g.strokeStyle = 'rgba(255, 238, 208, 0.24)';
      g.lineWidth = 2;
      g.stroke();
      const dateText = `${snap.week}. hafta · ${new Date().toLocaleDateString('tr-TR')}`;
      g.font = `800 24px ${FONT}`;
      const dateW = g.measureText(dateText).width;
      g.fillStyle = '#fdf9f2';
      g.font = `900 50px ${FONT}`;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      // Uzun köy adı tarihin üstüne binmez: genişliği tarih yazısına göre sınırlanır.
      g.fillText(snap.name || 'Sanal Memleket', x + 32, y + 50, Math.max(120, w - 64 - dateW - 28));
      g.fillStyle = 'rgba(245, 236, 222, 0.78)';
      g.font = `800 24px ${FONT}`;
      g.textAlign = 'right';
      g.fillText(dateText, x + w - 32, y + 48);
      const info = `${snap.houses} hane · ${snap.buildings.length} bina${snap.muhtar ? ` · Muhtar: ${snap.muhtar.nick}` : ''}`;
      g.fillStyle = '#f5c962';
      g.font = `800 26px ${FONT}`;
      g.textAlign = 'left';
      g.fillText(info, x + 32, y + 102, w - 64);
      g.restore();
    }
    return out.toDataURL('image/png');
  }

  window.addEventListener('message', (ev) => {
    if (ev.origin !== location.origin || !ev.data || ev.data.type !== 'capture_postcard') return;
    try {
      const dataUrl = renderPostcardDataUrl();
      if (ev.source && typeof ev.source.postMessage === 'function') {
        ev.source.postMessage({ type: 'postcard_captured', id: ev.data.id, dataUrl }, location.origin);
      }
    } catch (err) {
      if (ev.source && typeof ev.source.postMessage === 'function') {
        ev.source.postMessage({ type: 'postcard_captured', id: ev.data.id, error: err.message }, location.origin);
      }
    }
  });

  // ---------- komut ipuçları ----------
  // Yazılı komutlar iki yolla hatırlatılır: (1) yardım hapı (#tip-chip) komutu kısa açıklamasıyla
  // sırayla gösterir; bir olay olunca o ana uyan komut öne alınır (yeni köylü → !kadın/!erkek,
  // ev → !evim/!çatı, muhtar → !isim). (2) Komut tabelası (#komutlar) ara sıra bütün komutları
  // açıklamalarıyla birkaç saniye gösterir; afiş ya da yayın özeti açıkken beklenir.
  const TIPS = {
    ben: '👋 !ben · köylünü bul',
    look: '👩 !kadın · 👨 !erkek · köylünü seç',
    evim: '🏠 !evim · evine git',
    cati: '🎨 !çatı mavi · çatını boya',
    isim: '🎖️ Muhtar: !isim Yeni Ad',
  };
  const TIP_ORDER = ['ben', 'look', 'evim', 'cati'];
  const TIP_ROTATE_MS = 7000;
  const TIP_HOLD_MS = 12000; // Olaya uyan ipucu bu kadar süre ekranda kalır.
  const TIP_SAME_GAP_MS = 45000; // Aynı ipucu en erken bu kadar sonra yeniden öne alınır.
  const BOARD_FIRST_MS = 40000; // Açılıştan sonra tabelanın ilk görünüşü.
  const BOARD_EVERY_MS = 4 * 60 * 1000;
  const BOARD_SHOW_MS = 12000;
  let tipIdx = 0;
  let tipHoldUntil = 0;
  const tipLast = {};

  function setTip(key, pulse) {
    const el = $('tip-chip');
    if (!el) return;
    el.textContent = TIPS[key];
    if (pulse) {
      el.classList.remove('pulse');
      void el.offsetWidth; // Animasyonu yeniden başlat.
      el.classList.add('pulse');
    }
  }

  function suggestTip(key) {
    const now = performance.now();
    if (now - (tipLast[key] || -Infinity) < TIP_SAME_GAP_MS) return;
    tipLast[key] = now;
    tipHoldUntil = now + TIP_HOLD_MS;
    setTip(key, true);
  }

  setInterval(() => {
    if (performance.now() < tipHoldUntil) return;
    tipIdx = (tipIdx + 1) % TIP_ORDER.length;
    setTip(TIP_ORDER[tipIdx], false);
  }, TIP_ROTATE_MS);
  setTip(TIP_ORDER[0], false);

  function showCommandBoard() {
    const board = $('komutlar');
    if (!board) return;
    // Afiş ya da yayın özeti ekrandaysa tabela araya girmez; az sonra yeniden dener.
    if (bannerBusy || $('summary').classList.contains('show')) {
      setTimeout(showCommandBoard, 15000);
      return;
    }
    board.classList.add('show');
    setTimeout(() => board.classList.remove('show'), BOARD_SHOW_MS);
  }
  const boardParam = params.get('komutlar');
  if (boardParam === 'hep') $('komutlar').classList.add('show');
  else if (boardParam !== '0') {
    setTimeout(() => {
      showCommandBoard();
      setInterval(showCommandBoard, BOARD_EVERY_MS);
    }, BOARD_FIRST_MS);
  }

  window.addEventListener('resize', () => {
    fitStage();
  });

  // iPad / telefondan ekran paylaşırken ekran kararmasın. Tarayıcı izin vermezse (http adresi,
  // eski Safari) sessizce geçilir; o durumda cihazda otomatik kilidi kapatmak gerekir.
  let wakeLock = null;
  async function keepAwake() {
    if (!navigator.wakeLock || wakeLock || document.visibilityState !== 'visible') return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    } catch {
      /* izin yok: yoksay */
    }
  }
  document.addEventListener('visibilitychange', keepAwake);
  window.addEventListener('pointerdown', keepAwake, { passive: true });
  keepAwake();
  // Yazı tipi geç yüklenirse başlığın yüksekliği değişebilir; yerleşimi yenile.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => computeLayout());

  fitStage();
  computeLayout();
  connect();
  requestAnimationFrame(frame);
})();
