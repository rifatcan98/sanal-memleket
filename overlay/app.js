'use strict';

/*
 * Sanal Memleket overlay'i: sunucudan gelen köy durumunu çizer.
 * TikTok LIVE Studio veya OBS'e tarayıcı kaynağı olarak eklenir (1080×1920).
 * ?bg=transparent → arka plan şeffaf olur (kamera üzerine bindirmek için).
 */
(() => {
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

  const params = new URLSearchParams(location.search);
  if (params.get('bg') !== 'transparent') document.body.classList.add('solid');

  const canvas = document.getElementById('map');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);

  let snap = null;
  let layout = null;
  const born = new Map(); // bina id → ekrana geldiği an (açılış animasyonu için)
  const walkers = new Map(); // köylü uid → konum ve hedef
  const particles = [];

  // ---------- yerleşim ----------
  function computeLayout() {
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!snap) return;

    const top = $('village-name').closest('header').getBoundingClientRect().bottom + H * 0.015;
    const bottom = $('board').getBoundingClientRect().top - H * 0.012;
    const left = W * 0.03;
    const right = W * 0.97;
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

  function updateWalkers(dt, now) {
    if (!layout) return;
    const speed = layout.tile * 1.1;
    if (snap.dugun.active) {
      const c = plazaCenter();
      const { list } = halayOrder();
      const maxR = Math.min(layout.w, layout.h) * 0.45;
      const r = Math.min(maxR, Math.max(layout.tile * 1.8, (list.length * layout.tile * 1.05) / (2 * Math.PI)));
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

  // ---------- çizim ----------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawGround() {
    const { x, y, w, h, tile, gw, gh } = layout;
    ctx.save();
    ctx.shadowColor = 'rgba(30,18,8,.35)';
    ctx.shadowBlur = 18;
    roundRect(x - 6, y - 6, w + 12, h + 12, 18);
    ctx.fillStyle = '#7da24a';
    ctx.fill();
    ctx.restore();

    roundRect(x, y, w, h, 14);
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

  function drawEmoji(char, cx, cy, size, alpha = 1) {
    ctx.globalAlpha = alpha;
    // Renkli emoji, fillStyle'ın saydamlığını alır; önceki yarı saydam gölge rengi kalmasın.
    ctx.fillStyle = '#000';
    ctx.font = `${size}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, cx, cy);
    ctx.globalAlpha = 1;
  }

  function drawLabel(text, cx, cy, size, color = '#fff') {
    ctx.font = `700 ${size}px "Trebuchet MS", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, size * 0.28);
    ctx.strokeStyle = 'rgba(30,18,8,.85)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, cx, cy);
    ctx.fillStyle = color;
    ctx.fillText(text, cx, cy);
  }

  function popScale(t) {
    if (t >= 1) return 1;
    const s = 1.70158 * 1.4;
    const p = t - 1;
    return 1 + p * p * ((s + 1) * p + s);
  }

  function drawDecor() {
    const { x, y, w, h, tile } = layout;
    for (const d of snap.decor) {
      drawEmoji(EMOJI[d.type] || '🌿', x + tile * 0.4 + d.fx * (w - tile * 0.8), y + tile * 0.4 + d.fy * (h - tile * 0.8), tile * 0.45, 0.92);
    }
  }

  function drawBuildings(now) {
    const { tile } = layout;
    const list = [...snap.buildings].sort((a, b) => a.y - b.y);
    for (const b of list) {
      const c = tileCenter(b.x, b.y);
      const t0 = born.get(b.id);
      const age = t0 ? (now - t0) / 1000 : 999;
      const scale = popScale(Math.min(1, age / 0.6));
      const size = tile * (BIG.has(b.type) ? 1.15 : 0.82) * scale;
      ctx.fillStyle = 'rgba(40,25,10,.18)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + tile * 0.33, tile * 0.34, tile * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
      drawEmoji(EMOJI[b.type] || '🏠', c.x, c.y, size);
      if (BIG.has(b.type) || age < 45) {
        drawLabel(b.ownerNick, c.x, c.y + tile * 0.62, Math.max(11, tile * 0.27), age < 45 ? '#ffe27a' : '#fff');
      }
    }
  }

  function drawWalkers(now) {
    const { tile } = layout;
    const lead = snap.dugun.active ? halayOrder().leadUid : null;
    const list = [...walkers.values()].sort((a, b) => a.y - b.y);
    const r = tile * 0.17;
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
      if (w.uid === lead) drawEmoji('🧣', px + r * 1.3, py - r * 1.2, tile * 0.32);
      drawLabel(w.nick, px, py - r * 1.75, Math.max(10, tile * 0.22));
    }
  }

  function drawDugun(now) {
    if (!snap.dugun.active) return;
    const c = plazaCenter();
    const { tile } = layout;
    // Köyü hafifçe soldurup meydanda bir dans alanı aç.
    ctx.fillStyle = 'rgba(251,243,228,.45)';
    roundRect(layout.x, layout.y, layout.w, layout.h, 14);
    ctx.fill();
    const { list } = halayOrder();
    const r = Math.min(Math.min(layout.w, layout.h) * 0.45, Math.max(tile * 1.8, (list.length * tile * 1.05) / (2 * Math.PI)));
    ctx.fillStyle = 'rgba(216,191,138,.9)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r + tile * 0.7, (r + tile * 0.7) * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Halayda herkes el ele: komşu dansçıları birbirine bağla (halka başla sonda açık kalır).
    if (list.length > 1) {
      ctx.strokeStyle = 'rgba(120,60,30,.7)';
      ctx.lineWidth = Math.max(2, tile * 0.06);
      ctx.beginPath();
      list.forEach((w, i) => (i ? ctx.lineTo(w.x, w.y - tile * 0.05) : ctx.moveTo(w.x, w.y - tile * 0.05)));
      ctx.stroke();
    }
    drawEmoji('🥁', c.x - tile * 0.45, c.y, tile * 0.7);
    drawEmoji('🎺', c.x + tile * 0.45, c.y, tile * 0.7);
    if (Math.random() < 0.5) {
      particles.push({ x: layout.x + Math.random() * layout.w, y: layout.y, vx: (Math.random() - 0.5) * 30, vy: 60 + Math.random() * 80, life: 3, color: SHIRTS[(Math.random() * SHIRTS.length) | 0] });
    }
  }

  function sparkle(b) {
    if (!layout) return;
    const c = tileCenter(b.x, b.y);
    for (let i = 0; i < 18; i++) {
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
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    }
    ctx.globalAlpha = 1;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (snap && layout) {
      updateWalkers(dt, now);
      drawGround();
      drawDecor();
      drawBuildings(now);
      drawDugun(now);
      drawWalkers(now);
      drawParticles(dt);
    }
    requestAnimationFrame(frame);
  }

  // ---------- arayüz ----------
  function renderHud() {
    $('village-name').textContent = snap.name;
    $('week').textContent = `${snap.week}. hafta`;
    const m = $('muhtar');
    m.replaceChildren('Muhtar: ');
    const b = document.createElement('b');
    b.textContent = snap.muhtar ? `${snap.muhtar.nick} 🎖️` : 'haftanın en büyük destekçisi olacak';
    m.append(b);

    const g = snap.nextMilestone;
    if (g) {
      $('goal-label').textContent = g.id === 'dugun' ? 'Hedef: köy düğünü 💃' : `Hedef: ${g.count} ev`;
      $('goal-count').textContent = `${g.current} / ${g.count}`;
      $('goal-fill').style.width = `${Math.min(100, (g.current / g.count) * 100)}%`;
    } else {
      $('goal-label').textContent = 'Tüm hedefler tamam';
      $('goal-count').textContent = `${snap.houses} ev`;
      $('goal-fill').style.width = '100%';
    }
    $('crop-fill').style.width = `${Math.round(snap.crop * 100)}%`;
    $('crop-count').textContent = `${snap.harvests} hasat`;

    const list = $('board-list');
    list.replaceChildren();
    const rows = snap.leaderboard.length ? snap.leaderboard : [{ nick: 'İlk hediyeyi sen at!', diamonds: null }];
    for (const r of rows.slice(0, 3)) {
      const li = document.createElement('li');
      li.textContent = r.diamonds === null ? r.nick : `${r.nick} · ${r.diamonds}💎`;
      list.append(li);
    }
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
    feed.prepend(el);
    while (feed.children.length > 4) feed.lastChild.remove();
    setTimeout(() => el.remove(), 6200);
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
      case 'building':
        born.set(e.building.id, performance.now());
        sparkle(e.building);
        toast([{ b: e.building.ownerNick }, ` köye ${LABEL[e.building.type] || e.label} yaptırdı ${EMOJI[e.building.type] || ''}`], BIG.has(e.building.type));
        break;
      case 'decor':
        batched('decor', e.decor.ownerNick, (first, more) =>
          toast([{ b: first }, more ? ` ve ${more} kişi daha köyü süsledi 🌳` : ` köye ${LABEL[e.decor.type] || e.label} ekledi ${EMOJI[e.decor.type] || ''}`]));
        break;
      case 'villager_join':
        batched('join', e.nick, (first, more) =>
          toast([{ b: first }, more ? ` ve ${more} kişi daha köye taşındı` : ' köye taşındı 👋']));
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
        banner(`Haftanın muhtarı: ${e.nick} 🎖️`, '"!isim Yeni Ad" yazarak köyün adını değiştirebilir');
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

  window.addEventListener('resize', () => {
    computeLayout();
    walkers.clear();
    if (snap) syncWalkers();
  });

  computeLayout();
  connect();
  requestAnimationFrame(frame);
})();
