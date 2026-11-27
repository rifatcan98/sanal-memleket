'use strict';

/*
 * Sanal Memleket overlay'i: sunucudan gelen köy durumunu çizer.
 *
 * Sahne her zaman 1080×1920 (telefon ekranı, 9:16) olarak çizilir ve pencereye
 * sığacak şekilde ölçeklenir. TikTok LIVE Studio / OBS'te 1080×1920 tarayıcı
 * kaynağı olarak eklenir. Masaüstünde açınca iki yanı boş bir telefon
 * önizlemesi görürsünüz.
 *
 * Adres parametreleri:
 *   ?bg=transparent  arka plan şeffaf (kamera üzerine bindirmek için)
 *   ?guides=1        TikTok arayüzünün kapattığı alanları kırmızıyla gösterir
 */
(() => {
  const STAGE_W = 1080;
  const STAGE_H = 1920;
  const MAP_BOTTOM = 1500; // Köyün merkezi güvenli alanda kalır; alt kenarı yorumların arkasına uzanabilir.
  const NAME_SHOW_MS = 60000; // Bu kadar süre içinde etkileşimde bulunan köylünün adı görünür.
  const BUBBLE_MS = 6000;

  const EMOJI = {
    agac: '🌳', cit: '🪵', tavuk: '🐔', ev: '🏠', cesme: '⛲', firin: '🍞',
    kahvehane: '☕', meydan: '🏛️', kopru: '🌉', dugun_salonu: '💒',
  };
  const LABEL = {
    agac: 'ağaç', cit: 'çit', tavuk: 'tavuk', ev: 'ev', cesme: 'çeşme', firin: 'fırın',
    kahvehane: 'kahvehane', meydan: 'köy meydanı', kopru: 'köprü', dugun_salonu: 'düğün salonu',
  };
  const BIG = new Set(['meydan', 'kopru', 'dugun_salonu']);
  const SHIRTS = ['#c8572b', '#3d7ab8', '#7d4fa0', '#2f8f6b', '#d18d1f', '#b8406a', '#4a5fbf', '#8a6a3a'];
  const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  const EMOJI_FONT = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';

  const params = new URLSearchParams(location.search);
  if (params.get('bg') === 'transparent') document.body.classList.add('transparent');
  if (params.get('guides') === '1') document.body.classList.add('guides');

  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const canvas = $('map');
  const ctx = canvas.getContext('2d');

  let snap = null;
  let layout = null;
  let pixelRatio = 1;
  const born = new Map(); // bina id → ekrana geldiği an (açılış animasyonu)
  const walkers = new Map(); // köylü uid → konum ve hedef
  const lastActive = new Map(); // köylü uid → son etkileşim anı
  const bubbles = new Map(); // köylü uid → { text, until }
  const particles = [];

  // ---------- sahne ve yerleşim ----------
  function fitStage() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const s = Math.min(W / STAGE_W, H / STAGE_H);
    stage.style.transform = `translate(${(W - STAGE_W * s) / 2}px, ${(H - STAGE_H * s) / 2}px) scale(${s})`;
    pixelRatio = Math.max(0.5, Math.min(2, (window.devicePixelRatio || 1) * s));
    canvas.width = Math.round(STAGE_W * pixelRatio);
    canvas.height = Math.round(STAGE_H * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  function computeLayout() {
    const hud = $('hud');
    const hudBottom = hud.offsetTop + hud.offsetHeight;
    const help = $('help');
    help.style.top = `${hudBottom + 16}px`;
    const helpBottom = hudBottom + 16 + help.offsetHeight;
    $('feed').style.top = `${helpBottom + 22}px`;
    if (!snap) return;

    const top = helpBottom + 20;
    const bottom = MAP_BOTTOM;
    const left = 30;
    const right = STAGE_W - 30;
    const { width: gw, height: gh } = snap.grid;
    const tile = Math.min((right - left) / gw, (bottom - top) / gh);
    const mw = tile * gw;
    const mh = tile * gh;
    layout = { tile, x: left + (right - left - mw) / 2, y: top + (bottom - top - mh) / 2, w: mw, h: mh, gw, gh };
  }

  const tileCenter = (tx, ty) => ({
    x: layout.x + (tx + 0.5) * layout.tile,
    y: layout.y + (ty + 0.5) * layout.tile,
  });

  function plazaCenter() {
    const m = snap.buildings.find((b) => b.type === 'meydan');
    if (m) return tileCenter(m.x, m.y);
    return tileCenter(Math.floor(snap.grid.width / 2), Math.floor(snap.grid.height / 2));
  }

  // ---------- köylüler ----------
  function hashColor(uid) {
    let h = 0;
    for (const ch of uid) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return SHIRTS[h % SHIRTS.length];
  }

  function randomPoint() {
    return {
      x: layout.x + layout.tile * (0.5 + Math.random() * (layout.gw - 1)),
      y: layout.y + layout.tile * (0.5 + Math.random() * (layout.gh - 1)),
    };
  }

  function syncWalkers() {
    if (!layout) return;
    const ids = new Set(snap.villagers.map((v) => v.uid));
    for (const uid of walkers.keys()) if (!ids.has(uid)) walkers.delete(uid);
    for (const v of snap.villagers) {
      const w = walkers.get(v.uid);
      if (w) {
        w.nick = v.nick;
        continue;
      }
      const p = randomPoint();
      const t = randomPoint();
      walkers.set(v.uid, { uid: v.uid, nick: v.nick, x: p.x, y: p.y, tx: t.x, ty: t.y, color: hashColor(v.uid), pause: 0, phase: Math.random() * 6 });
    }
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
    const maxR = Math.min(layout.w, layout.h) * 0.45;
    return Math.min(maxR, Math.max(layout.tile * 1.8, (count * layout.tile * 1.05) / (2 * Math.PI)));
  }

  function updateWalkers(dt, now) {
    if (!layout) return;
    const speed = layout.tile * 1.1;
    if (snap.dugun.active) {
      const c = plazaCenter();
      const { list } = halayOrder();
      const r = halayRadius(list.length);
      list.forEach((w, i) => {
        const a = (i / Math.max(1, list.length)) * Math.PI * 2 + now / 2600;
        w.tx = c.x + Math.cos(a) * r;
        w.ty = c.y + Math.sin(a) * r * 0.8;
        w.x += (w.tx - w.x) * Math.min(1, dt * 3);
        w.y += (w.ty - w.y) * Math.min(1, dt * 3);
      });
      return;
    }
    for (const w of walkers.values()) {
      if (w.pause > 0) {
        w.pause -= dt;
        continue;
      }
      const dx = w.tx - w.x;
      const dy = w.ty - w.y;
      const d = Math.hypot(dx, dy);
      if (d < 2) {
        const t = randomPoint();
        w.tx = t.x;
        w.ty = t.y;
        w.pause = 0.5 + Math.random() * 2.5;
        continue;
      }
      const step = Math.min(d, speed * dt);
      w.x += (dx / d) * step;
      w.y += (dy / d) * step;
    }
  }

  function markActive(uid) {
    if (uid) lastActive.set(uid, performance.now());
  }

  // ---------- çizim yardımcıları ----------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawEmoji(char, cx, cy, size, alpha = 1) {
    ctx.globalAlpha = alpha;
    // Renkli emoji, fillStyle'ın saydamlığını alır; önceki yarı saydam renk kalmasın.
    ctx.fillStyle = '#000';
    ctx.font = `${size}px ${EMOJI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, cx, cy);
    ctx.globalAlpha = 1;
  }

  function drawLabel(text, cx, cy, size, color = '#fff') {
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size * 0.3);
    ctx.strokeStyle = 'rgba(30,18,8,.9)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, cx, cy);
    ctx.fillStyle = color;
    ctx.fillText(text, cx, cy);
  }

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

  // ---------- yazı yerleşimi (çakışma önleme) ----------
  // Her isim ve balon bir kutu olarak ölçülür ve önem sırasına göre yerleştirilir.
  // Yeri doluysa yakındaki konumlar denenir; hiç yer yoksa o yazı çizilmez.
  const LABEL_PAD = 6;
  const MAX_BUBBLES = 4;

  function measureItem(item) {
    if (item.kind === 'bubble') {
      const size = 28;
      ctx.font = `600 ${size}px ${FONT}`;
      const lines = wrapLines(item.text, 360, 2);
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 32;
      const hb = lines.length * size * 1.2 + 20;
      return { w, h: hb + 50, hb, lines, size };
    }
    ctx.font = `700 ${item.size}px ${FONT}`;
    const extra = item.style === 'pill' ? item.size * 1.2 : item.size * 0.6;
    return { w: ctx.measureText(item.text).width + extra, h: item.size * (item.style === 'pill' ? 1.6 : 1.15) };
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

  function placeOverlays(items) {
    const placed = [];
    const shown = new Set(); // Aynı kişinin adı ekranda yalnızca bir kez görünsün.
    let bubbles = 0;
    items.sort((a, b) => b.priority - a.priority);
    for (const item of items) {
      if (item.kind === 'bubble' && bubbles >= MAX_BUBBLES) continue;
      if (item.who && shown.has(item.who)) continue;
      const m = measureItem(item);
      const dy = m.h + 2;
      const dx = m.w * 0.6;
      // Önce tam yeri, sonra üstü, altı, sağı, solu, daha uzakları dene.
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
        const cy = item.y + oy;
        const rect = rectFor(item, m, cx, cy);
        if (placed.some((p) => overlaps(p.rect, rect))) continue;
        placed.push({ item, m, rect, cx, cy, moved: ox !== 0 || oy !== 0 });
        if (item.key) lastSlot.set(item.key, i);
        if (item.who) shown.add(item.who);
        if (item.kind === 'bubble') bubbles++;
        break;
      }
    }
    return placed;
  }
  const lastSlot = new Map();

  function drawLeader(p) {
    // Yerinden kaydırılan yazıyı ince bir çizgiyle sahibine bağla.
    const { ax, ay } = p.item;
    const tx = Math.max(p.rect.x, Math.min(p.rect.x + p.rect.w, ax));
    const ty = Math.max(p.rect.y, Math.min(p.rect.y + p.rect.h, ay));
    ctx.strokeStyle = 'rgba(30,18,8,.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }

  function drawPill(text, cx, cy, size, m) {
    const x = Math.max(4, Math.min(STAGE_W - m.w - 4, cx - m.w / 2));
    ctx.save();
    ctx.shadowColor = 'rgba(30,18,8,.4)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fbf3e4';
    roundRect(x, cy - m.h / 2, m.w, m.h, m.h / 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#e7b13b';
    ctx.lineWidth = 3;
    roundRect(x, cy - m.h / 2, m.w, m.h, m.h / 2);
    ctx.stroke();
    ctx.font = `700 ${size}px ${FONT}, ${EMOJI_FONT}`;
    ctx.fillStyle = '#2b1d12';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + m.w / 2, cy + 1);
  }

  function drawOverlays(placed) {
    for (const p of placed) if (p.moved && p.item.ax !== undefined) drawLeader(p);
    for (const p of placed) {
      const { item } = p;
      if (item.kind === 'bubble') {
        drawBubble(p.m, p.cx, p.cy);
        drawLabel(item.nick, p.rect.x + p.m.w / 2, p.cy + 22, 24, '#fff');
      } else if (item.style === 'pill') {
        drawPill(item.text, p.cx, p.cy, item.size, p.m);
      } else {
        const cx = Math.max(p.m.w / 2 + 4, Math.min(STAGE_W - p.m.w / 2 - 4, p.cx));
        drawLabel(item.text, cx, p.cy, item.size, item.color);
      }
    }
  }

  function drawBubble(m, cx, bottomY) {
    const { lines, size, w } = m;
    const h = m.hb;
    const x = Math.max(4, Math.min(STAGE_W - w - 4, cx - w / 2));
    const y = bottomY - h - 14;
    const tail = Math.max(x + 16, Math.min(x + w - 16, cx));
    ctx.save();
    ctx.shadowColor = 'rgba(30,18,8,.35)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fffaf0';
    roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.moveTo(tail - 10, y + h - 1);
    ctx.lineTo(tail, y + h + 13);
    ctx.lineTo(tail + 10, y + h - 1);
    ctx.fill();
    ctx.fillStyle = '#2b1d12';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((l, i) => ctx.fillText(l, x + 16, y + 10 + i * size * 1.2));
  }

  function popScale(t) {
    if (t >= 1) return 1;
    const s = 1.70158 * 1.4;
    const p = t - 1;
    return 1 + p * p * ((s + 1) * p + s);
  }

  // ---------- çizim ----------
  function drawGround() {
    const { x, y, w, h, tile, gw, gh } = layout;
    ctx.save();
    ctx.shadowColor = 'rgba(30,18,8,.35)';
    ctx.shadowBlur = 24;
    roundRect(x - 8, y - 8, w + 16, h + 16, 26);
    ctx.fillStyle = '#7da24a';
    ctx.fill();
    ctx.restore();

    roundRect(x, y, w, h, 20);
    ctx.save();
    ctx.clip();
    for (let ty = 0; ty < gh; ty++) {
      for (let tx = 0; tx < gw; tx++) {
        ctx.fillStyle = (tx + ty) % 2 ? '#a9c96a' : '#a2c264';
        ctx.fillRect(x + tx * tile, y + ty * tile, tile + 0.5, tile + 0.5);
      }
    }
    // Meydanın çevresinde toprak alan ve dört yöne patika.
    const c = plazaCenter();
    ctx.fillStyle = '#d8bf8a';
    ctx.fillRect(c.x - tile * 0.18, y, tile * 0.36, h);
    ctx.fillRect(x, c.y - tile * 0.18, w, tile * 0.36);
    ctx.beginPath();
    ctx.arc(c.x, c.y, tile * 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Köyün altındaki tarla: beğenilerle büyüyen başaklar (yorumların arkasında kalsa da sorun değil). */
  function drawField(now) {
    const top = layout.y + layout.h + 40;
    if (top > STAGE_H - 40) return;
    const grow = 0.35 + snap.crop * 0.65;
    const spacingX = 64;
    const spacingY = 70;
    ctx.fillStyle = 'rgba(120, 84, 40, .25)';
    for (let y = top; y < STAGE_H + spacingY; y += spacingY) ctx.fillRect(0, y + 18, STAGE_W, 10);
    let row = 0;
    for (let y = top; y < STAGE_H + spacingY; y += spacingY, row++) {
      for (let x = (row % 2) * (spacingX / 2) + 20; x < STAGE_W; x += spacingX) {
        const sway = Math.sin(now / 700 + x * 0.05 + row) * 3;
        drawEmoji('🌾', x + sway, y, 46 * grow, 0.95);
      }
    }
  }

  function drawDecor() {
    const { x, y, w, h, tile } = layout;
    for (const d of snap.decor) {
      drawEmoji(EMOJI[d.type] || '🌿', x + tile * 0.4 + d.fx * (w - tile * 0.8), y + tile * 0.4 + d.fy * (h - tile * 0.8), tile * 0.5, 0.95);
    }
  }

  // Ev sahibi tanıtımı: her an tek bir bina öne çıkar, sahibinin adı görünür.
  // Böylece isimler üst üste binmeden herkesin evi sırayla ekrana gelir.
  const SPOT_MS = 6000;
  const spot = { id: null, until: 0, idx: -1 };

  function updateSpotlight(now) {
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

  function drawBuildings(now) {
    const { tile } = layout;
    updateSpotlight(now);
    const list = [...snap.buildings].sort((a, b) => a.y - b.y);
    const labels = [];
    for (const b of list) {
      const c = tileCenter(b.x, b.y);
      const t0 = born.get(b.id);
      const age = t0 ? (now - t0) / 1000 : 999;
      const scale = popScale(Math.min(1, age / 0.6));
      const size = tile * (BIG.has(b.type) ? 1.2 : 0.88) * scale;
      if (b.id === spot.id) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 250);
        ctx.fillStyle = `rgba(255, 226, 122, ${0.35 + pulse * 0.35})`;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y + tile * 0.25, tile * (0.62 + pulse * 0.08), tile * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(40,25,10,.18)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + tile * 0.34, tile * 0.36, tile * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      drawEmoji(EMOJI[b.type] || '🏠', c.x, c.y, size);
      const anchor = { ax: c.x, ay: c.y - tile * 0.35, who: b.owner };
      if (age < 20) {
        labels.push({ key: `b${b.id}`, kind: 'label', text: b.ownerNick, x: c.x, y: c.y + tile * 0.7, size: 30, color: '#ffe27a', priority: 80 + (20 - age) / 20, ...anchor });
      } else if (b.id === spot.id) {
        labels.push({ key: `b${b.id}`, kind: 'label', style: 'pill', text: `${EMOJI[b.type] || '🏠'} ${b.ownerNick}`, x: c.x, y: c.y - tile * 1.05, size: 28, priority: 70, ...anchor });
      } else if (b.type === 'meydan' && !snap.dugun.active) {
        labels.push({ key: `b${b.id}`, kind: 'label', text: b.ownerNick, x: c.x, y: c.y + tile * 0.72, size: 24, color: '#fff', priority: 10, ...anchor });
      }
    }
    return labels;
  }

  function drawWalkers(now) {
    const { tile } = layout;
    const lead = snap.dugun.active ? halayOrder().leadUid : null;
    const list = [...walkers.values()].sort((a, b) => a.y - b.y);
    const r = Math.max(9, tile * 0.2);
    const overlays = [];
    for (const w of list) {
      const bob = snap.dugun.active ? Math.abs(Math.sin(now / 180 + w.phase)) * tile * 0.12 : Math.abs(Math.sin(now / 260 + w.phase)) * tile * 0.03;
      const px = w.x;
      const py = w.y - bob;
      ctx.fillStyle = 'rgba(40,25,10,.22)';
      ctx.beginPath();
      ctx.ellipse(w.x, w.y + r * 1.5, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = w.color;
      roundRect(px - r * 0.8, py - r * 0.2, r * 1.6, r * 1.6, r * 0.5);
      ctx.fill();
      ctx.fillStyle = '#f1c9a0';
      ctx.beginPath();
      ctx.arc(px, py - r * 0.6, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      if (w.uid === lead) drawEmoji('🧣', px + r * 1.4, py - r * 1.2, r * 2);

      // Telefonda kalabalık isimler okunmaz: yalnızca az önce etkileşenlerin adı görünür.
      const bubble = bubbles.get(w.uid);
      const since = now - (lastActive.get(w.uid) || -1e9);
      const anchor = { key: `w${w.uid}`, ax: px, ay: py - r * 1.2, who: w.uid };
      if (bubble && bubble.until > now) {
        overlays.push({ kind: 'bubble', text: bubble.text, x: px, y: py - r * 2.9, nick: w.nick, priority: 100 + (bubble.until - now) / BUBBLE_MS, ...anchor });
      } else if (w.uid === lead) {
        overlays.push({ kind: 'label', text: w.nick, x: px, y: py - r * 2.1, size: 28, color: '#ffe27a', priority: 60, ...anchor });
      } else if (since < NAME_SHOW_MS) {
        overlays.push({ kind: 'label', text: w.nick, x: px, y: py - r * 2.1, size: 28, color: '#fff', priority: 50 + (1 - since / NAME_SHOW_MS), ...anchor });
      }
    }
    return overlays;
  }

  function drawDugun(now) {
    if (!snap.dugun.active) return;
    const c = plazaCenter();
    const { tile } = layout;
    // Köyü hafifçe soldurup meydanda bir dans alanı aç.
    ctx.fillStyle = 'rgba(251,243,228,.45)';
    roundRect(layout.x, layout.y, layout.w, layout.h, 20);
    ctx.fill();
    const { list } = halayOrder();
    const r = halayRadius(list.length);
    ctx.fillStyle = 'rgba(216,191,138,.92)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r + tile * 0.7, (r + tile * 0.7) * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Halayda herkes el ele: komşu dansçıları birbirine bağla.
    if (list.length > 1) {
      ctx.strokeStyle = 'rgba(120,60,30,.75)';
      ctx.lineWidth = Math.max(3, tile * 0.07);
      ctx.beginPath();
      list.forEach((w, i) => (i ? ctx.lineTo(w.x, w.y - tile * 0.05) : ctx.moveTo(w.x, w.y - tile * 0.05)));
      ctx.stroke();
    }
    drawEmoji('🥁', c.x - tile * 0.5, c.y, tile * 0.8);
    drawEmoji('🎺', c.x + tile * 0.5, c.y, tile * 0.8);
    if (Math.random() < 0.5) {
      particles.push({ x: layout.x + Math.random() * layout.w, y: layout.y, vx: (Math.random() - 0.5) * 30, vy: 60 + Math.random() * 80, life: 3, color: SHIRTS[(Math.random() * SHIRTS.length) | 0] });
    }
  }

  function sparkle(b) {
    if (!layout) return;
    const c = tileCenter(b.x, b.y);
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = layout.tile * (1.5 + Math.random() * 2);
      particles.push({ x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - layout.tile, life: 0.9, color: i % 2 ? '#ffe27a' : '#fff' });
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
      p.vy += 40 * dt;
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 5, p.y - 5, 10, 10);
    }
    ctx.globalAlpha = 1;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    if (snap && layout) {
      updateWalkers(dt, now);
      drawField(now);
      drawGround();
      drawDecor();
      const buildingLabels = drawBuildings(now);
      drawDugun(now);
      const walkerOverlays = drawWalkers(now);
      drawParticles(dt);
      // Yazılar en üstte ve çakışmadan yerleştirilir.
      drawOverlays(placeOverlays([...buildingLabels, ...walkerOverlays]));
    }
    requestAnimationFrame(frame);
  }

  // ---------- başlık, bildirimler ----------
  function renderHud() {
    $('village-name').textContent = snap.name;
    $('week').textContent = `${snap.week}. hafta`;
    const m = $('muhtar');
    m.replaceChildren('🎖️ Muhtar: ');
    const b = document.createElement('b');
    b.textContent = snap.muhtar ? snap.muhtar.nick : 'henüz yok';
    m.append(b);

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
      $('goal-count').textContent = `${g.current} / ${g.count}`;
      $('goal-fill').style.width = `${Math.min(100, (g.current / g.count) * 100)}%`;
    } else {
      $('goal-label').textContent = 'Tüm hedefler tamam';
      $('goal-count').textContent = `${snap.houses} ev`;
      $('goal-fill').style.width = '100%';
    }
    $('crop-fill').style.width = `${Math.round(snap.crop * 100)}%`;
    $('crop-count').textContent = `${snap.harvests} hasat`;
  }

  function toast(parts, big = false) {
    const el = document.createElement('div');
    el.className = big ? 'toast big' : 'toast';
    for (const p of parts) {
      if (typeof p === 'string') el.append(p);
      else {
        const b = document.createElement('b');
        b.textContent = p.b;
        el.append(b);
      }
    }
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
      return;
    }
    bannerBusy = true;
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
    switch (e.type) {
      case 'say':
        markActive(e.uid);
        bubbles.set(e.uid, { text: e.text, until: performance.now() + BUBBLE_MS });
        break;
      case 'building':
        markActive(e.building.owner);
        born.set(e.building.id, performance.now());
        sparkle(e.building);
        toast([{ b: e.building.ownerNick }, ` ${LABEL[e.building.type] || e.label} yaptırdı ${EMOJI[e.building.type] || ''}`], BIG.has(e.building.type));
        break;
      case 'decor':
        markActive(e.decor.owner);
        batched('decor', e.decor.ownerNick, (first, more) =>
          toast([{ b: first }, more ? ` ve ${more} kişi köyü süsledi 🌳` : ` ${LABEL[e.decor.type] || e.label} ekledi ${EMOJI[e.decor.type] || ''}`]));
        break;
      case 'villager_join':
        markActive(e.uid);
        batched('join', e.nick, (first, more) =>
          toast([{ b: first }, more ? ` ve ${more} kişi köye taşındı` : ' köye taşındı 👋']));
        break;
      case 'grow':
        toast(['Köy büyüyor! Yeni arsalar açıldı 🚜'], true);
        break;
      case 'milestone':
        banner(e.message);
        break;
      case 'dugun_start':
        banner('Köy düğünü başladı! 💃', 'Davullar çalıyor, herkes halaya!');
        break;
      case 'dugun_end':
        toast(['Düğün bitti, eline sağlık köy! 🎉'], true);
        break;
      case 'harvest':
        banner('Hasat zamanı! 🌾', `Beğenilerinizle ${e.harvests}. hasat toplandı`);
        break;
      case 'muhtar':
        banner(`Haftanın muhtarı: ${e.nick} 🎖️`, '"!isim Yeni Ad" yazıp köyün adını değiştirebilir');
        break;
      case 'rename':
        banner(`Köyün yeni adı: ${e.name}`, `Muhtar ${e.by} karar verdi`);
        break;
      case 'grid_full':
        toast(['Köyde boş arsa kalmadı!'], true);
        break;
      case 'reset':
        born.clear();
        walkers.clear();
        bubbles.clear();
        lastActive.clear();
        break;
      default:
        break;
    }
  }

  function apply(message) {
    const prevGrid = snap && `${snap.grid.width}x${snap.grid.height}`;
    snap = message.snapshot;
    renderHud();
    if (!layout || prevGrid !== `${snap.grid.width}x${snap.grid.height}`) {
      computeLayout();
      walkers.clear();
    }
    syncWalkers();
    for (const e of message.events) handle(e);
  }

  function connect() {
    const es = new EventSource('/events');
    es.onopen = () => { $('offline').style.display = 'none'; };
    es.onerror = () => { $('offline').style.display = 'block'; };
    es.onmessage = (m) => apply(JSON.parse(m.data));
  }

  window.addEventListener('resize', fitStage);

  fitStage();
  computeLayout();
  connect();
  requestAnimationFrame(frame);
})();
