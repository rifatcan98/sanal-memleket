'use strict';

/*
 * Yönetim ve test paneli. Tüm işlemler sunucunun /api/sim/* uçlarına gider;
 * sunucu bunları TikTok'tan gelmiş gibi işler.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // Elmas değerleri yaklaşıktır; TikTok zaman zaman değiştirir.
  const GIFTS = [
    { name: 'Gül', emoji: '🌹', diamonds: 1 },
    { name: 'TikTok', emoji: '🎵', diamonds: 1 },
    { name: 'Parmak Kalp', emoji: '🫰', diamonds: 5 },
    { name: 'Parfüm', emoji: '🧴', diamonds: 20 },
    { name: 'Donut', emoji: '🍩', diamonds: 30 },
    { name: 'El Kalp', emoji: '🫶', diamonds: 100 },
    { name: 'Corgi', emoji: '🐶', diamonds: 299 },
    { name: 'Galaksi', emoji: '🌌', diamonds: 1000 },
    { name: 'Aslan', emoji: '🦁', diamonds: 29999 },
  ];

  const FIRST = ['Ayşe', 'Mehmet', 'Zeynep', 'Emre', 'Elif', 'Burak', 'Selin', 'Oğuz', 'Deniz', 'Kerem', 'Ece', 'Hakan',
    'Merve', 'Serkan', 'Gizem', 'Yusuf', 'Derya', 'Cem', 'Nur', 'Tolga', 'Fatma', 'Ali', 'Esra', 'Murat', 'Hatice',
    'Kemal', 'Sibel', 'Onur', 'Büşra', 'Caner', 'Dilek', 'Umut', 'Gül', 'Barış', 'Seda', 'İbrahim', 'Tuğba', 'Erkan'];
  const SUFFIX = ['', '', '', ' 🌸', ' ⚽', ' 61', ' 34', '_06', ' 🇹🇷', '.35', ' ✨', '_27', ' 🎶'];
  const COMMENTS = ['selam köy', 'merhaba herkese', 'benim evim nerede?', 'köy çok güzel olmuş', 'halay ne zaman?',
    'ilk defa geldim 👋', 'kahvehaneye çay söyleyin ☕', 'muhtar kim?', 'ev yaptırmak istiyorum', 'karadenizden selamlar',
    'düğüne az kaldı!', 'köprü harika olmuş', 'ben de köye taşınıyorum', 'davullar çalsın 🥁', 'bu oyun çok iyi',
    'hangi ev benim?', 'çeşmeyi kim yaptırdı?', 'tarlaya beğeni atın', 'iyi yayınlar', 'akşam yine gelirim'];
  const QUICK = ['!evim', '!ben', '!çatı mavi', 'selam köy 👋', 'benim evim nerede?', 'halay başlasın! 💃', 'muhtar kim?', 'çok güzel olmuş',
    'çok uzun bir yorum: bu köyde en güzel ev benimki olacak, herkes beni bekleyecek, kahvehanenin yanına yapın'];

  let snap = null;
  let config = null;
  let selected = null; // { uid, nick }

  // ---------- sunucu ----------
  async function post(path, body = {}) {
    try {
      const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        log('hata', `Hata: ${json.error || res.status}`);
        return { ...json, ok: false };
      }
      return json;
    } catch (err) {
      log('hata', `Sunucuya ulaşılamadı: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  // ---------- sayfa içi onay / bilgi kutusu ----------
  // OBS'nin panel tarayıcısı alert / confirm / prompt pencerelerini engeller; bu yüzden onay ve
  // kısa yazı girişi sayfanın içinde açılan küçük bir kutuyla sorulur. Promise döndürür:
  // Tamam → true (girdi varsa yazılan metin), Vazgeç / Esc → null.
  function ask({ title = 'Onay', text = '', input = null, okText = 'Tamam', cancelText = 'Vazgeç', danger = false } = {}) {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'ask-back';
      const box = document.createElement('div');
      box.className = 'ask-box';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      const h = document.createElement('h3');
      h.textContent = title;
      box.append(h);
      if (text) {
        const p = document.createElement('p');
        p.textContent = text;
        box.append(p);
      }
      let field = null;
      if (input !== null) {
        field = document.createElement('input');
        field.type = 'text';
        field.value = input;
        field.setAttribute('aria-label', title);
        box.append(field);
      }
      const row = document.createElement('div');
      row.className = 'row ask-actions';
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = danger ? 'danger' : 'primary';
      ok.textContent = okText;
      if (cancelText) {
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.textContent = cancelText;
        cancel.addEventListener('click', () => done(null));
        row.append(cancel);
      }
      row.append(ok);
      box.append(row);
      back.append(box);
      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          done(null);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          ok.click();
        }
      };
      function done(value) {
        back.remove();
        document.removeEventListener('keydown', onKey, true);
        resolve(value);
      }
      ok.addEventListener('click', () => done(field ? field.value : true));
      back.addEventListener('click', (e) => { if (e.target === back) done(null); });
      document.addEventListener('keydown', onKey, true);
      document.body.append(back);
      (field || ok).focus();
      if (field) field.select();
    });
  }
  const notice = (text) => ask({ title: 'Bilgi', text, cancelText: null });
  const needViewer = () => notice('Önce listeden bir izleyici seçin.');

  /** Panel çalışma modu: live (Canlı Yayın) · sim (Test & Simülasyon) · all (Tümü). */
  const panelMode = () => (document.body && document.body.dataset.panelMode) || 'live';

  // ---------- izleyici listesi ----------
  const STORE_KEY = 'sm-test-izleyicileri';
  let roster = [];
  try {
    roster = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
  } catch {
    roster = [];
  }
  const saveRoster = () => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(roster));
    } catch {
      /* depolama kapalı olabilir */
    }
  };

  function toUid(nick) {
    const base = nick
      .toLocaleLowerCase('tr')
      .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
      .replace(/[^a-z0-9._]+/g, '_').replace(/^_+|_+$/g, '');
    return base || `izleyici_${Date.now() % 100000}`;
  }

  function addViewer(nick) {
    const name = nick.trim();
    if (!name) return null;
    let uid = toUid(name);
    const all = allViewers();
    while (all.some((v) => v.uid === uid)) uid = `${toUid(name)}_${Math.floor(Math.random() * 900 + 100)}`;
    const v = { uid, nick: name };
    roster.push(v);
    saveRoster();
    return v;
  }

  function randomViewer() {
    return addViewer(pick(FIRST) + pick(SUFFIX));
  }

  /** Yerel liste + sunucudaki köylüler (tekrarsız). */
  function allViewers() {
    const map = new Map(roster.map((v) => [v.uid, { ...v, local: true }]));
    if (snap) {
      for (const v of snap.villagers) {
        const e = map.get(v.uid);
        if (e) e.inVillage = true;
        else map.set(v.uid, { uid: v.uid, nick: v.nick, inVillage: true });
        map.get(v.uid).gender = v.gender;
      }
      // Ekrandan çıkmış (20 dk sessiz) ama köyde binası ya da bu hafta elmas desteği olan
      // gerçek izleyiciler de listede kalır.
      for (const b of snap.buildings) {
        if (!b.owner || b.owner === '__koy') continue;
        let e = map.get(b.owner);
        if (!e) {
          e = { uid: b.owner, nick: b.ownerNick || b.owner };
          map.set(b.owner, e);
        }
        e.hasHome = true;
      }
      for (const l of snap.leaderboard) {
        let e = map.get(l.uid);
        if (!e) {
          e = { uid: l.uid, nick: l.nick || l.uid };
          map.set(l.uid, e);
        }
        e.diamonds = l.diamonds;
      }
    }
    return [...map.values()];
  }

  function renderViewers() {
    const list = $('viewers');
    const q = $('filter').value.trim().toLocaleLowerCase('tr');
    const viewers = allViewers().filter((v) => !q || v.nick.toLocaleLowerCase('tr').includes(q) || v.uid.includes(q));
    $('viewer-count').textContent = `${viewers.length} kişi`;
    list.replaceChildren();
    if (viewers.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'viewer';
      empty.textContent = 'Henüz izleyici yok. Yukarıdan ekleyin.';
      list.append(empty);
    }
    for (const v of viewers) {
      const row = document.createElement('div');
      row.className = 'viewer' + (selected && selected.uid === v.uid ? ' sel' : '');
      const name = document.createElement('div');
      name.className = 'name';
      name.textContent = v.nick;
      const uid = document.createElement('div');
      uid.className = 'uid';
      uid.textContent = `@${v.uid}`;
      name.append(document.createElement('br'), uid);
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = [v.gender === 'k' ? '👩' : v.gender === 'e' ? '👨' : '', v.hasHome ? '🏠' : '', v.inVillage ? '👋' : '', v.diamonds ? `${v.diamonds}💎` : ''].filter(Boolean).join(' ');
      row.append(name, badge);
      if (v.local) {
        const x = document.createElement('button');
        x.className = 'x';
        x.title = 'Listeden çıkar';
        x.textContent = '×';
        x.addEventListener('click', (e) => {
          e.stopPropagation();
          roster = roster.filter((r) => r.uid !== v.uid);
          saveRoster();
          if (selected && selected.uid === v.uid) select(null);
          renderViewers();
        });
        row.append(x);
      }
      row.addEventListener('click', () => select(v));
      list.append(row);
    }
  }

  function colorFor(uid) {
    const colors = ['#e0a83a', '#6fbf73', '#6fa8dc', '#c27ba0', '#e07a5a', '#9fc77a', '#b4a7d6'];
    let h = 0;
    for (const ch of uid) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return colors[h % colors.length];
  }

  /** Seçili izleyicinin evleri: "2 katlı ev · mavi çatı" ya da "Henüz evi yok". */
  function homeText(uid) {
    if (!snap) return '';
    const own = snap.buildings.filter((b) => b.owner === uid);
    const houses = own.filter((b) => b.type === 'ev').sort((a, b) => (b.level || 1) - (a.level || 1));
    const others = own.length - houses.length;
    const extra = others ? ` · ${others} başka yapı` : '';
    if (!houses.length) return `Henüz evi yok${extra}`;
    const top = houses[0];
    const kat = `${top.level || 1} katlı`;
    const head = houses.length > 1 ? `${houses.length} ev · en büyüğü ${kat}` : `${kat} ev`;
    return `${head}${top.roofLabel ? ` · ${top.roofLabel} çatı` : ''}${extra}`;
  }
  const hasHouse = (uid) => Boolean(snap && snap.buildings.some((b) => b.owner === uid && b.type === 'ev'));

  /** Seçili izleyici gerektiren düğmeler seçim yokken (çatı düğmeleri evi yokken) kapalı durur. */
  function updateSelectionButtons() {
    const none = !selected;
    for (const id of ['make-muhtar', 'rename-quick', 'free-house', 'free-upgrade']) {
      if ($(id)) $(id).disabled = none;
    }
    for (const b of document.querySelectorAll('#look-gender button, #look-models button')) b.disabled = none;
    const noHouse = none || (snap ? !hasHouse(selected.uid) : false);
    for (const b of document.querySelectorAll('#roof-colors button')) {
      b.disabled = noHouse;
      b.title = none ? 'Önce bir izleyici seçin' : noHouse ? 'Bu izleyicinin henüz evi yok' : '';
    }
  }

  function select(v) {
    selected = v ? { uid: v.uid, nick: v.nick } : null;
    renderWho();
    lookUi = null;
    renderLook();
    renderViewers();
  }

  function renderWho() {
    const who = $('who');
    who.replaceChildren();
    if (!selected) {
      who.textContent = 'İzleyici seçilmedi. Listeden birini seçin ya da ekleyin.';
    } else {
      const av = document.createElement('div');
      av.className = 'avatar';
      av.style.background = colorFor(selected.uid);
      av.textContent = Array.from(selected.nick)[0] || '?';
      const box = document.createElement('div');
      box.style.minWidth = '0';
      const n = document.createElement('div');
      n.className = 'n';
      n.textContent = selected.nick;
      const u = document.createElement('div');
      u.className = 'u';
      u.textContent = `@${selected.uid}`;
      const h = document.createElement('div');
      h.className = 'h';
      h.id = 'who-home';
      h.textContent = homeText(selected.uid);
      box.append(n, u, h);
      who.append(av, box);
    }
    updateSelectionButtons();
  }

  /** İşlemi yapacak izleyici: seçili olan ya da "rastgele" açıksa rastgele biri. */
  function actor() {
    if (panelMode() === 'live') {
      // Canlı yayında sahte izleyici üretilmez ve kendiliğinden seçilmez.
      if (!selected) needViewer();
      return selected;
    }
    if ($('random-each').checked || !selected) {
      const all = allViewers();
      if (all.length === 0) return randomViewer();
      if (!selected && !$('random-each').checked) {
        select(all[0]);
        return all[0];
      }
      return pick(all);
    }
    return selected;
  }

  // ---------- köylü görünümü ----------
  const LOOKS_FALLBACK = {
    e: ['Kasketli amca', 'Genç', 'Dede', 'Bereli', 'Sakallı', 'Şapkalı'],
    k: ['Yazmalı', 'Uzun saçlı', 'Topuzlu', 'Örgülü', 'Kısa saçlı', 'Nine'],
  };
  const looks = () => (config && config.looks) || LOOKS_FALLBACK;
  let lookUi = null; // Panelde seçilen cinsiyet (sunucudan gelen ayarı beklemeden modelleri göstermek için)

  function currentLook() {
    const v = selected && snap && snap.villagers.find((x) => x.uid === selected.uid);
    return v && v.gender ? { gender: v.gender, model: v.model } : null;
  }

  function renderLook() {
    const cur = currentLook();
    const g = lookUi !== null ? lookUi : cur ? cur.gender : '';
    for (const b of document.querySelectorAll('#look-gender button')) b.classList.toggle('on', b.dataset.gender === g);
    $('look-now').textContent = cur ? `şu an: ${cur.gender === 'k' ? 'kadın' : 'erkek'} · ${looks()[cur.gender][cur.model - 1]}` : selected ? 'şu an: otomatik' : '';
    const box = $('look-models');
    box.replaceChildren();
    if (!g) return;
    looks()[g].forEach((name, i) => {
      const b = document.createElement('button');
      b.textContent = `${i + 1}. ${name}`;
      b.classList.toggle('on', Boolean(cur && cur.gender === g && cur.model === i + 1));
      b.disabled = !selected;
      b.addEventListener('click', () => {
        if (!selected) return needViewer();
        post('/api/villager/look', { ...selected, gender: g, model: i + 1 });
      });
      box.append(b);
    });
  }

  function bindLook() {
    for (const b of document.querySelectorAll('#look-gender button')) {
      b.addEventListener('click', () => {
        if (!selected) return needViewer();
        lookUi = b.dataset.gender;
        post('/api/villager/look', { ...selected, gender: b.dataset.gender || null });
        renderLook();
      });
    }
    $('free-house').addEventListener('click', () => {
      if (!selected) return needViewer();
      post('/api/house/give', { ...selected });
    });
    $('free-upgrade').addEventListener('click', () => {
      if (!selected) return needViewer();
      post('/api/house/give', { ...selected, upgrade: true });
    });
  }

  // ---------- istenen yapıyı yaptır & yapı istatistikleri ----------
  const BUILDING_FALLBACK = {
    ev:           { label: 'ev',            emoji: '🏠' },
    kahvehane:    { label: 'kahvehane',     emoji: '☕' },
    cesme:        { label: 'çeşme',         emoji: '⛲' },
    firin:        { label: 'fırın',         emoji: '🍞' },
    meydan:       { label: 'köy meydanı',   emoji: '🏛️' },
    kopru:        { label: 'köprü',         emoji: '🌉' },
    dugun_salonu: { label: 'düğün salonu',  emoji: '💒' },
    degirmen:     { label: 'yel değirmeni', emoji: '🌬️' },
    okul:         { label: 'köy okulu',     emoji: '🏫' },
    hamam:        { label: 'hamam',         emoji: '♨️' },
    agac:         { label: 'ağaç',          emoji: '🌳' },
    cit:          { label: 'çit',           emoji: '🪵' },
    tavuk:        { label: 'tavuk',         emoji: '🐔' },
  };
  const PREFERRED_ORDER = ['ev', 'kahvehane', 'cesme', 'firin', 'meydan', 'kopru', 'dugun_salonu', 'degirmen', 'okul', 'hamam', 'agac', 'cit', 'tavuk'];
  const cap = (s) => (s ? s[0].toLocaleUpperCase('tr') + s.slice(1) : '');
  const buildingInfo = () => (config && config.buildings) || BUILDING_FALLBACK;
  const decorSet = () => new Set((config && config.decorTypes) || ['agac', 'cit', 'tavuk']);
  const uniqueSet = () => new Set((config && config.gifts && config.gifts.uniqueBuildings) || ['meydan']);
  function orderedTypes() {
    const info = buildingInfo();
    const keys = Object.keys(info);
    const seen = new Set();
    const out = [];
    for (const k of PREFERRED_ORDER) if (info[k]) { out.push(k); seen.add(k); }
    for (const k of keys) if (!seen.has(k)) out.push(k);
    return out;
  }

  let tiktokState = 'simulator';
  function updateBotLiveWarn() {
    const warn = $('bot-live-warn');
    if (!warn) return;
    const isBot = $('build-who') && $('build-who').value === 'bot';
    warn.style.display = isBot && tiktokState === 'connected' ? 'block' : 'none';
  }

  function buildActor() {
    const mode = $('build-who') ? $('build-who').value : 'actor';
    if (mode === 'village') return { uid: '__koy', nick: 'Köy' };
    if (mode === 'bot') {
      if (roster.length === 0) {
        const created = randomViewer();
        renderViewers();
        return created;
      }
      return pick(roster);
    }
    return actor();
  }

  async function triggerBuild(type) {
    const isUnique = uniqueSet().has(type);
    const count = isUnique ? 1 : Math.max(1, Math.min(20, Number($('build-count') ? $('build-count').value : 1) || 1));
    for (let i = 0; i < count; i++) {
      const who = buildActor();
      if (!who) break;
      await post('/api/building/give', { uid: who.uid, nick: who.nick, type });
      if (count > 1) await sleep(60);
    }
  }

  // Düğmeler ve istatistik satırları bir kez oluşturulur; SSE olaylarında yalnızca sayılar güncellenir.
  const buildBtnMap = new Map();
  const statRowMap = new Map();

  function initBuildButtons() {
    const grid = $('build-buttons');
    const decorBox = $('decor-buttons');
    if (!grid || !decorBox) return;
    grid.replaceChildren();
    decorBox.replaceChildren();
    buildBtnMap.clear();
    const info = buildingInfo();
    const decor = decorSet();
    const unique = uniqueSet();

    for (const type of orderedTypes()) {
      const meta = info[type];
      if (!meta) continue;
      const b = document.createElement('button');
      if (decor.has(type)) {
        b.textContent = `${meta.emoji} ${cap(meta.label)}`;
        b.addEventListener('click', () => triggerBuild(type));
        decorBox.append(b);
        buildBtnMap.set(type, { btn: b, cnt: null, isDecor: true, isUnique: false, meta });
      } else {
        b.className = 'build-btn';
        const left = document.createElement('span');
        left.textContent = `${meta.emoji} ${cap(meta.label)}`;
        const right = document.createElement('span');
        right.className = 'cnt';
        right.textContent = '0';
        b.append(left, right);
        b.addEventListener('click', () => triggerBuild(type));
        grid.append(b);
        buildBtnMap.set(type, { btn: b, cnt: right, isDecor: false, isUnique: unique.has(type), meta });
      }
    }
    if ($('build-who')) $('build-who').addEventListener('change', updateBotLiveWarn);
    updateBotLiveWarn();
  }

  function updateBuildButtons(s) {
    const counts = (s && s.counts) || {};
    for (const [type, entry] of buildBtnMap.entries()) {
      const c = counts[type] || 0;
      if (entry.isDecor) {
        entry.btn.title = `Süs ekle: ${entry.meta.label} (mevcut: ${c})`;
      } else {
        entry.cnt.textContent = entry.isUnique && c > 0 ? '✓' : String(c);
        const locked = entry.isUnique && c > 0;
        entry.btn.disabled = locked;
        entry.btn.title = locked
          ? `${cap(entry.meta.label)} köyde zaten var (tekil yapı)`
          : `${cap(entry.meta.label)} yaptır (sıralamaya elmas eklemez)`;
      }
    }
  }

  function initBuildingStats() {
    const box = $('s-building-stats');
    if (!box) return;
    box.replaceChildren();
    statRowMap.clear();
    const info = buildingInfo();
    for (const type of orderedTypes()) {
      const meta = info[type];
      if (!meta) continue;
      const row = document.createElement('div');
      row.className = 'stat-item zero';
      const name = document.createElement('span');
      name.textContent = `${meta.emoji} ${cap(meta.label)}`;
      const val = document.createElement('b');
      val.textContent = '0';
      row.append(name, val);
      box.append(row);
      statRowMap.set(type, { row, val });
    }
  }

  function updateBuildingStats(s) {
    const counts = (s && s.counts) || {};
    for (const [type, entry] of statRowMap.entries()) {
      const c = counts[type] || 0;
      entry.row.classList.toggle('zero', c === 0);
      entry.val.textContent = type === 'ev' && s.houses > c ? `${c} (${s.houses} hane)` : String(c);
    }
  }

  // ---------- ev çatı rengi ----------
  const ROOF_FALLBACK = {
    kirmizi: { label: 'kırmızı', hex: '#c7483b' },
    mavi:    { label: 'mavi',    hex: '#4674a8' },
    yesil:   { label: 'yeşil',   hex: '#458760' },
    turuncu: { label: 'turuncu', hex: '#d47934' },
    mor:     { label: 'mor',     hex: '#7d56a3' },
    pembe:   { label: 'pembe',   hex: '#c96288' },
    sari:    { label: 'sarı',    hex: '#cfa032' },
    siyah:   { label: 'antrasit', hex: '#3d4552' },
  };
  function renderRoofColors() {
    const box = $('roof-colors');
    if (!box) return;
    box.replaceChildren();
    const palette = (config && config.roofColors) || ROOF_FALLBACK;
    for (const [key, info] of Object.entries(palette)) {
      const b = document.createElement('button');
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = info.hex;
      b.type = 'button';
      b.append(sw, info.label);
      b.addEventListener('click', () => {
        if (!selected) return needViewer();
        post('/api/house/roof', { ...selected, color: key });
      });
      box.append(b);
    }
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.textContent = 'Varsayılan';
    resetBtn.addEventListener('click', () => {
      if (!selected) return needViewer();
      post('/api/house/roof', { ...selected, color: null });
    });
    box.append(resetBtn);
    updateSelectionButtons();
  }

  // ---------- işlemler ----------
  async function comment(v, text) {
    const t = text.trim();
    if (!v || !t) return;
    await post('/api/sim/chat', { uid: v.uid, nick: v.nick, text: t });
  }

  // Panelden gönderilen beğeniler sayılır; canlı yayından gelenler yayın sayacındaki artıştan
  // bunlar çıkarılarak bulunur (bkz. refreshSession).
  let ownLikes = 0;
  async function sendLikes(v, count) {
    ownLikes += count;
    const res = await post('/api/sim/like', { uid: v.uid, nick: v.nick, count });
    if (!res.ok) ownLikes -= count;
    return res;
  }

  async function like(v, count) {
    if (!v) return;
    const res = await sendLikes(v, count);
    if (res.ok) log('begeni', `❤️ ${v.nick} ${count} beğeni gönderdi`);
  }

  async function gift(v, g, combo = 1) {
    if (!v) return;
    const total = g.diamonds * combo;
    const res = await post('/api/sim/gift', { uid: v.uid, nick: v.nick, diamonds: total, giftName: g.name });
    if (res.ok) log('hediye', `${g.emoji || '🎁'} ${v.nick} → ${g.name}${combo > 1 ? ` ×${combo}` : ''} (${total} elmas)`);
  }

  function tierOf(diamonds) {
    if (!config) return null;
    const tiers = [...config.gifts.tiers].sort((a, b) => b.minDiamonds - a.minDiamonds);
    return tiers.find((t) => diamonds >= t.minDiamonds) || null;
  }
  const TIER_TEXT = { kucuk: 'süs', orta: 'ev / bina', buyuk: 'büyük bina' };

  function renderGifts() {
    const box = $('gifts');
    box.replaceChildren();
    const combo = Number($('combo').value);
    for (const g of GIFTS) {
      const b = document.createElement('button');
      b.className = 'gift';
      const tier = tierOf(g.diamonds * combo);
      const e = document.createElement('span');
      e.className = 'e';
      e.textContent = g.emoji;
      const n = document.createElement('span');
      n.textContent = g.name;
      const val = document.createElement('span');
      val.className = 'v';
      val.textContent = `${g.diamonds}💎${combo > 1 ? ` ×${combo}` : ''}`;
      const t = document.createElement('span');
      t.className = `t ${tier ? tier.id : ''}`;
      t.textContent = tier ? `→ ${TIER_TEXT[tier.id] || tier.id}` : '';
      b.append(e, n, val, t);
      b.addEventListener('click', () => gift(actor(), g, Number($('combo').value)));
      box.append(b);
    }
  }

  // ---------- olay günlüğü ----------
  let logPaused = false;
  function log(kind, text) {
    if (logPaused) return;
    const el = document.createElement('div');
    el.className = kind;
    const time = document.createElement('span');
    time.className = 'time';
    time.textContent = new Date().toLocaleTimeString('tr-TR');
    el.append(time, text);
    el.title = text;
    const box = $('log');
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 30;
    box.append(el);
    while (box.children.length > 400) box.firstChild.remove();
    if (atBottom) box.scrollTop = box.scrollHeight;
  }

  function logEvent(e) {
    switch (e.type) {
      case 'say': return log('yorum', `💬 ${e.nick}: ${e.text}`);
      case 'villager_join': return log('yorum', `👋 ${e.nick} köye taşındı`);
      case 'building': if (e.free) {
        if (e.building.owner === '__koy') return log('sistem', `🏘️ Köy adına ${e.label} yapıldı (${e.building.x},${e.building.y})`);
        return log('sistem', `🎁 Yayıncı hediyesi: ${e.building.ownerNick} adına ücretsiz ${e.label} yapıldı (${e.building.x},${e.building.y})`);
      }
        return log('hediye', `🏗️ ${e.building.ownerNick} adına ${e.label} yapıldı (${e.building.x},${e.building.y})`);
      case 'building_unique': return log('sistem', `ℹ️ ${e.label} köyde zaten var (tekil yapı)`);
      case 'decor': if (e.free) {
        if (e.decor.owner === '__koy') return log('sistem', `🏘️ Köy adına ${e.label} eklendi`);
        return log('sistem', `🎁 Yayıncı hediyesi: ${e.decor.ownerNick} adına ücretsiz ${e.label} eklendi`);
      }
        return log('hediye', `🌳 ${e.decor.ownerNick} köye ${e.label} ekledi`);
      case 'harvest': return log('sistem', `🌾 ${e.harvests}. hasat`);
      case 'milestone': return log('sistem', `🏁 ${e.message}`);
      case 'dugun_start': return log('sistem', '💃 Düğün başladı');
      case 'dugun_end': return log('sistem', '🎉 Düğün bitti');
      case 'muhtar': return log('sistem', `🎖️ Muhtar: ${e.nick} (${e.week}. hafta)`);
      case 'week_closed_empty': return log('sistem', `Hafta ${e.week} kapandı (hediye yok, muhtar seçilmedi)`);
      case 'rename': return log('sistem', `🪧 Köyün yeni adı: ${e.name} (${e.by})`);
      case 'grow': return log('sistem', `🚜 Köy büyüdü: ${e.grid.width}×${e.grid.height}`);
      case 'grid_full': return log('sistem', '⚠️ Köyde boş arsa kalmadı');
      case 'villagers_left': return log('sistem', `${e.uids.length} köylü uzun süre görünmediği için ekrandan çıktı`);
      case 'reset': return log('sistem', '♻️ Köy sıfırlandı');
      case 'find': return log('yorum', `👋 ${e.nick} !ben yazdı, kamera köylüsüne gidiyor`);
      case 'look': return log('yorum', `${e.gender === 'k' ? '👩' : e.gender === 'e' ? '👨' : '🎲'} ${e.nick} görünümü: ${e.label}`);
      case 'house_max': return log('sistem', `⭐ ${e.nick} zaten en büyük eve sahip`);
      case 'upgrade': if (e.free) return log('sistem', `🎁 Yayıncı hediyesi: ${e.building.ownerNick} evi ${e.level}. seviye`);
        return log('hediye', `⬆️ ${e.building.ownerNick} evini büyüttü (${e.level}. seviye)`);
      case 'home': return log('yorum', `🏠 ${e.nick} evini görmek istedi, kamera evine gidiyor`);
      case 'home_none': return log('yorum', `🏠 ${e.nick} !evim yazdı ama henüz evi yok`);
      case 'welcome_back': return log('yorum', `🏡 ${e.nick} köye geri döndü (${e.count} bina)`);
      case 'roof': return log('yorum', `🎨 ${e.nick} evinin çatısını ${e.label} yaptı`);
      case 'roof_none': return log('yorum', `🏠 ${e.nick} !çatı yazdı ama henüz evi yok`);
      case 'roof_help': return log('yorum', `🎨 ${e.nick} !çatı renk listesi gördü`);
      case 'goal_complete': return log('sistem', `🤝 Ortak görev tamamlandı: köye ${e.label} yapıldı`);
      case 'session_start': return log('sistem', '▶ Yeni yayın başladı, sayaçlar sıfırlandı');
      case 'summary': return log('sistem', `📋 Yayın özeti gösterildi (${e.summary.minutes} dk, ${e.summary.gifts} hediye)`);
      case 'summary_hide': return log('sistem', 'Yayın özeti gizlendi');
      case 'view': return log('sistem', `🌗 Görünüm: ${MODE_TEXT[e.view.timeMode]}${e.view.timeMode === 'fixed' ? ` ${fmtHour(e.view.hour)}` : ''}${e.view.timeMode === 'cycle' ? ` (${e.view.cycleMinutes} dk)` : ''} · gece karanlığı %${Math.round(e.view.nightDarkness * 100)}`);
      default: return undefined;
    }
  }

  // ---------- durum ----------
  function renderState(s) {
    $('s-name').textContent = s.name;
    $('s-week').textContent = `${s.week}. hafta · ${s.muhtar ? s.muhtar.nick : 'muhtar yok'}`;
    $('s-houses').textContent = `${s.houses} ev · ${s.buildings.length} bina · ${s.decor.length} süs · ızgara ${s.grid.width}×${s.grid.height}`;
    const g = s.nextMilestone;
    $('s-next').textContent = g ? `${g.current} / ${g.count} ev${g.id === 'dugun' ? ' (düğün)' : ''}` : 'Tüm hedefler tamam';
    $('s-next-bar').style.width = g ? `${Math.min(100, (g.current / g.count) * 100)}%` : '100%';
    $('s-harvest').textContent = `${s.harvests} hasat · %${Math.round(s.crop * 100)}`;
    $('s-crop-bar').style.width = `${Math.round(s.crop * 100)}%`;
    $('s-villagers').textContent = s.villagers.length;
    $('s-dugun').textContent = s.dugun.active ? 'Devam ediyor' : `${s.dugun.count} kez yapıldı`;
    if (s.goal) {
      $('s-goal').textContent = s.goal.enabled
        ? `${s.goal.rewardLabel}: ${s.goal.current.toLocaleString('tr-TR')} / ${s.goal.target.toLocaleString('tr-TR')} beğeni${s.goal.done ? ' ✅' : ''}`
        : 'kapalı';
      $('s-goal-bar').style.width = `${Math.min(100, (s.goal.current / s.goal.target) * 100)}%`;
    }
    const board = $('board');
    board.replaceChildren();
    for (const r of s.leaderboard) {
      const li = document.createElement('li');
      li.textContent = `${r.nick} · ${r.diamonds} elmas`;
      board.append(li);
    }
    updateBuildingStats(s);
    updateBuildButtons(s);
    const topVillage = $('top-village');
    if (topVillage) {
      topVillage.textContent = `${s.name} · ${s.houses} ev · ${s.villagers.length} köylü`;
      topVillage.title = `${s.week}. hafta · ${s.buildings.length} bina${s.muhtar ? ` · Muhtar: ${s.muhtar.nick}` : ''}`;
    }
  }

  // ---------- otomatik simülasyon ----------
  const sim = { on: false, timer: null, counts: { chat: 0, like: 0, gift: 0, join: 0 } };
  const rate = (id) => Number($(id).value);

  function randomGift() {
    const r = Math.random();
    if (r < 0.62) return GIFTS[0]; // gül
    if (r < 0.75) return GIFTS[1];
    if (r < 0.85) return GIFTS[2];
    if (r < 0.92) return GIFTS[3];
    if (r < 0.97) return GIFTS[4];
    if (r < 0.995) return GIFTS[5];
    return GIFTS[6];
  }

  function simTick() {
    // Her 250 ms'de bir, dakikalık oranlara göre olasılıkla işlem yap.
    const p = (perMin) => perMin / 240;
    const viewers = allViewers();
    if (Math.random() < p(rate('r-join')) || viewers.length < 3) {
      const v = randomViewer();
      comment(v, pick(['selam', 'merhaba', 'selamlar köy', 'ilk defa geldim 👋']));
      sim.counts.join++;
      renderViewers();
    }
    const any = () => pick(allViewers());
    if (Math.random() < p(rate('r-chat'))) {
      comment(any(), pick(COMMENTS));
      sim.counts.chat++;
    }
    const likesPerTick = rate('r-like') / 240;
    if (likesPerTick > 0 && Math.random() < Math.min(1, likesPerTick / 10)) {
      const n = Math.max(1, Math.round(10 + Math.random() * 15));
      sendLikes(any(), n);
      sim.counts.like += n;
    }
    if (Math.random() < p(rate('r-gift'))) {
      const g = randomGift();
      const combo = g.diamonds === 1 && Math.random() < 0.3 ? Math.ceil(Math.random() * 10) : 1;
      gift(any(), g, combo);
      sim.counts.gift++;
    }
    const c = sim.counts;
    $('sim-status').textContent = `Çalışıyor · ${c.join} yeni izleyici · ${c.chat} yorum · ${c.like} beğeni · ${c.gift} hediye`;
  }

  function toggleSim() {
    sim.on = !sim.on;
    $('sim-toggle').textContent = sim.on ? '⏸ Durdur' : '▶ Başlat';
    $('sim-status').classList.toggle('on', sim.on);
    if (sim.on) {
      sim.counts = { chat: 0, like: 0, gift: 0, join: 0 };
      sim.timer = setInterval(simTick, 250);
      log('sistem', '▶ Otomatik simülasyon başladı');
    } else {
      clearInterval(sim.timer);
      $('sim-status').textContent = 'Durdu.';
      log('sistem', '⏸ Otomatik simülasyon durdu');
    }
  }

  // ---------- senaryolar ----------
  let scenarioRun = 0;
  async function runScenario(name) {
    const run = ++scenarioRun;
    const alive = () => run === scenarioRun;
    $('stop-scenario').disabled = false;
    const status = (t) => { $('scn-status').textContent = t; };
    const ensure = (n) => {
      while (allViewers().length < n) randomViewer();
      renderViewers();
      return allViewers();
    };
    const medium = GIFTS.find((g) => g.diamonds === 30);
    try {
      if (name === 'join') {
        for (let i = 0; i < 10 && alive(); i++) {
          const v = randomViewer();
          renderViewers();
          await comment(v, pick(['selam', 'merhaba köy', 'selamlar', 'ilk defa geldim 👋']));
          status(`${i + 1} / 10 kişi katıldı`);
          await sleep(350);
        }
      } else if (name === 'chat') {
        const vs = ensure(8);
        for (let i = 0; i < 15 && alive(); i++) {
          await comment(pick(vs), pick(COMMENTS));
          status(`${i + 1} / 15 yorum`);
          await sleep(500);
        }
      } else if (name === 'roses') {
        const vs = ensure(10);
        for (let i = 0; i < 40 && alive(); i++) {
          await gift(pick(vs), GIFTS[0], 1);
          status(`${i + 1} / 40 gül`);
          await sleep(120);
        }
      } else if (name === 'big') {
        const vs = ensure(5);
        for (let i = 0; i < 5 && alive(); i++) {
          await gift(vs[i % vs.length], pick(GIFTS.slice(5, 8)), 1);
          status(`${i + 1} / 5 büyük hediye`);
          await sleep(900);
        }
      } else if (name === 'next' || name === 'wedding') {
        const vs = ensure(12);
        const dugun = config && config.milestones.find((m) => m.event === 'dugun');
        const goal = name === 'wedding'
          ? (dugun ? dugun.count : 100)
          : (snap.nextMilestone ? snap.nextMilestone.count : null);
        if (!goal || snap.houses >= goal) {
          status('Doldurulacak hedef kalmadı.');
        } else {
          let i = 0;
          while (alive() && snap.houses < goal && i < 2000) {
            await gift(pick(vs), medium, 1);
            i++;
            status(`${snap.houses} / ${goal} ev`);
            await sleep(name === 'wedding' ? 25 : 80);
          }
          if (snap.houses >= goal) status(`Hedefe ulaşıldı: ${goal} ev`);
        }
      } else if (name === 'quest') {
        const vs = ensure(5);
        let i = 0;
        if (!snap.goal || !snap.goal.enabled || snap.goal.done) {
          status('Bu haftanın ortak görevi zaten tamam (ya da kapalı).');
        } else {
          while (alive() && !snap.goal.done && i < 400) {
            await sendLikes(pick(vs), Math.ceil(snap.goal.target / 60));
            i++;
            status(`Ortak görev %${Math.floor((snap.goal.current / snap.goal.target) * 100)}`);
            await sleep(60);
          }
          if (snap.goal.done) status(`Görev tamam: ${snap.goal.rewardLabel} yapıldı 🤝`);
        }
      } else if (name === 'upgrade') {
        const v = selected || ensure(1)[0];
        for (let i = 0; i < 3 && alive(); i++) {
          await gift(v, medium, 1);
          status(`${v.nick}: ${i + 1}. orta hediye`);
          await sleep(900);
        }
        await comment(v, '!evim');
        status(`${v.nick} evini konağa çevirdi ve !evim yazdı`);
      } else if (name === 'home') {
        const owners = [...new Set(snap.buildings.filter((b) => b.type === 'ev').map((b) => b.owner))];
        if (!owners.length) {
          status('Köyde henüz ev yok.');
        } else {
          const uid = pick(owners);
          const b = snap.buildings.find((x) => x.owner === uid);
          await comment({ uid, nick: b.ownerNick }, '!evim');
          status(`${b.ownerNick} !evim yazdı`);
        }
      } else if (name === 'harvest') {
        const vs = ensure(5);
        let i = 0;
        const start = snap.harvests;
        while (alive() && snap.harvests === start && i < 500) {
          await sendLikes(pick(vs), 50);
          i++;
          status(`Ekin %${Math.round(snap.crop * 100)}`);
          await sleep(40);
        }
        if (snap.harvests > start) status('Hasat geldi! 🌾');
      }
    } finally {
      if (alive()) {
        $('stop-scenario').disabled = true;
        if (!$('scn-status').textContent) status('Bitti.');
      }
    }
  }

  // ---------- bağlantılar ----------
  function bind() {
    $('add-viewer').addEventListener('click', () => {
      const v = addViewer($('new-name').value);
      if (v) {
        $('new-name').value = '';
        select(v);
      }
    });
    $('new-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('add-viewer').click(); });
    $('add-random').addEventListener('click', () => {
      for (let i = 0; i < 5; i++) randomViewer();
      renderViewers();
    });
    $('clear-viewers').addEventListener('click', async () => {
      if (!(await ask({ title: 'Listeyi temizle', text: 'Test izleyici listesi temizlensin mi? (Köydeki binalar silinmez.)', okText: 'Temizle' }))) return;
      roster = [];
      saveRoster();
      select(null);
    });
    $('filter').addEventListener('input', renderViewers);

    $('send-comment').addEventListener('click', async () => {
      const text = $('comment').value;
      if (!text.trim()) return;
      await comment(actor(), text);
      $('comment').value = '';
      $('comment').focus();
    });
    $('comment').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('send-comment').click(); });
    for (const q of QUICK) {
      const b = document.createElement('button');
      b.textContent = q.length > 28 ? `${q.slice(0, 26)}…` : q;
      b.title = q;
      b.addEventListener('click', () => comment(actor(), q));
      $('quick').append(b);
    }

    document.querySelectorAll('[data-like]').forEach((b) =>
      b.addEventListener('click', () => like(actor(), Number(b.dataset.like))));
    $('send-like').addEventListener('click', () => like(actor(), Math.max(1, Number($('like-n').value) || 1)));

    $('combo').addEventListener('change', renderGifts);
    $('send-custom').addEventListener('click', () => {
      const d = Math.max(1, Number($('custom-diamonds').value) || 1);
      gift(actor(), { name: 'Özel hediye', emoji: '🎁', diamonds: d }, 1);
    });

    $('make-muhtar').addEventListener('click', () => {
      if (!selected) return needViewer();
      post('/api/muhtar/set', selected);
    });
    $('rename-quick').addEventListener('click', async () => {
      if (!selected) return needViewer();
      const name = await ask({ title: 'Köyün yeni adı', text: `${selected.nick} sohbete !isim komutunu yazacak.`, input: 'Yeni Köy', okText: 'Yazdır' });
      if (name) comment(selected, `${(config && config.chat.renameCommand) || '!isim'} ${name}`);
    });

    $('guides').addEventListener('change', () => {
      $('preview').src = `/overlay/?sessiz=1${$('guides').checked ? '&guides=1' : ''}`;
    });
    $('reload-preview').addEventListener('click', () => { $('preview').src = $('preview').src; });

    $('btn-week').addEventListener('click', async () => {
      if (await ask({ title: 'Haftayı kapat', text: 'Hafta kapatılsın ve en büyük destekçi muhtar ilan edilsin mi?', okText: 'Haftayı kapat' })) post('/api/week/close');
    });
    $('btn-dugun').addEventListener('click', () => post('/api/dugun/start'));
    $('btn-reset').addEventListener('click', async () => {
      const answer = await ask({ title: 'Köyü sıfırla', text: 'Tüm köy silinecek, geri alınamaz. Onaylamak için SIFIRLA yazın:', input: '', okText: 'Sıfırla', danger: true });
      if (answer === null) return;
      if (answer.trim().toLocaleUpperCase('tr') === 'SIFIRLA') post('/api/reset', { confirm: 'SIFIRLA' });
      else notice('SIFIRLA yazılmadığı için köy sıfırlanmadı.');
    });

    for (const k of ['chat', 'like', 'gift', 'join']) {
      $(`r-${k}`).addEventListener('input', () => { $(`o-${k}`).textContent = $(`r-${k}`).value; });
    }
    $('sim-toggle').addEventListener('click', toggleSim);

    document.querySelectorAll('[data-scn]').forEach((b) => b.addEventListener('click', () => {
      $('scn-status').textContent = '';
      runScenario(b.dataset.scn);
    }));
    $('stop-scenario').addEventListener('click', () => {
      scenarioRun++;
      $('stop-scenario').disabled = true;
      $('scn-status').textContent = 'Durduruldu.';
    });

    $('log-pause').addEventListener('click', () => {
      logPaused = !logPaused;
      $('log-pause').textContent = logPaused ? 'Devam' : 'Duraklat';
    });
    $('log-clear').addEventListener('click', () => $('log').replaceChildren());
    // Filtre kutucuğu ekrandaki eski satırları da gizler / gösterir.
    for (const f of document.querySelectorAll('[data-f]')) {
      const sync = () => $('log').classList.toggle(`hide-${f.dataset.f}`, !f.checked);
      f.addEventListener('change', sync);
      sync();
    }

    // Telefon önizlemesi küçültülebilir (dizüstü / telefonda yer kaplamasın).
    const PREVIEW_KEY = 'sm_preview_hidden';
    const setPreview = (hidden, persist) => {
      $('preview-col').classList.toggle('collapsed', hidden);
      $('preview-toggle').textContent = hidden ? 'Göster' : 'Gizle';
      $('preview-toggle').setAttribute('aria-expanded', hidden ? 'false' : 'true');
      if (persist) {
        try {
          localStorage.setItem(PREVIEW_KEY, hidden ? '1' : '0');
        } catch {
          /* depolama kapalı olabilir */
        }
      }
    };
    let previewHidden = false;
    try {
      previewHidden = localStorage.getItem(PREVIEW_KEY) === '1';
    } catch {
      /* depolama kapalı olabilir */
    }
    setPreview(previewHidden, false);
    $('preview-toggle').addEventListener('click', () => setPreview(!$('preview-col').classList.contains('collapsed'), true));

    // ↑/↓ ile izleyici değiştir (yazı kutusundayken değil).
    document.addEventListener('keydown', (e) => {
      if (!['ArrowUp', 'ArrowDown'].includes(e.key) || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      const all = allViewers();
      if (!all.length) return;
      const i = selected ? all.findIndex((v) => v.uid === selected.uid) : -1;
      const next = all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length];
      select(next);
      e.preventDefault();
    });
  }

  // ---------- görünüm: gece-gündüz ----------
  const fmtHour = (h) => {
    const m = Math.round(h * 60) % (24 * 60);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  function viewHours(v) {
    if (!v || v.timeMode === 'auto' || !v.timeMode) {
      const d = new Date();
      return d.getHours() + d.getMinutes() / 60;
    }
    if (v.timeMode === 'fixed') return v.hour;
    const elapsed = (Date.now() - v.cycleStartedAt) / 60000;
    return ((((v.cycleStartHour + (elapsed / v.cycleMinutes) * 24) % 24) + 24) % 24);
  }
  function phaseOf(h) {
    if (h >= 5 && h < 8) return ['🌅', 'Sabah · gün doğuyor'];
    if (h >= 8 && h < 17.5) return ['☀️', 'Gündüz'];
    if (h >= 17.5 && h < 21) return ['🌇', 'Akşamüstü · gün batıyor'];
    return ['🌙', 'Gece · pencereler ve fenerler yanıyor'];
  }
  const MODE_TEXT = { auto: 'bilgisayarın saati', fixed: 'sabit saat', cycle: 'hızlı döngü' };

  function renderViewClock() {
    const v = snap && snap.view;
    if (!v) return;
    const h = viewHours(v);
    const [icon, phase] = phaseOf(h);
    $('vn-icon').textContent = icon;
    $('vn-clock').textContent = fmtHour(h);
    $('vn-phase').textContent = `${phase} · ${MODE_TEXT[v.timeMode] || ''}`;
  }

  let viewSending = 0;
  function renderView(v) {
    if (!v) return;
    for (const b of document.querySelectorAll('#time-mode button')) b.classList.toggle('on', b.dataset.mode === v.timeMode);
    for (const b of document.querySelectorAll('#season button')) b.classList.toggle('on', b.dataset.season === (v.season || 'auto'));
    for (const b of document.querySelectorAll('#weather button')) b.classList.toggle('on', b.dataset.weather === (v.weather || 'acik'));
    $('sub-fixed').classList.toggle('show', v.timeMode === 'fixed');
    $('sub-cycle').classList.toggle('show', v.timeMode === 'cycle');
    // Kullanıcı kaydırıcıyı sürüklerken sunucudan gelen değer onu geri itmesin.
    if (Date.now() - viewSending > 800) {
      $('r-hour').value = v.hour;
      $('r-cycle').value = v.cycleMinutes;
      $('r-dark').value = Math.round(v.nightDarkness * 100);
      for (const c of document.querySelectorAll('[data-fx]')) c.checked = v.effects[c.dataset.fx] !== false;
      const snd = v.sound || {};
      $('snd-on').checked = snd.enabled !== false;
      $('snd-music').checked = snd.music !== false;
      $('r-vol').value = Math.round((snd.volume === undefined ? 0.6 : snd.volume) * 100);
    }
    $('o-vol').textContent = `%${$('r-vol').value}`;
    $('o-hour').textContent = fmtHour(Number($('r-hour').value));
    $('hour-mark').style.left = `${(Number($('r-hour').value) / 24) * 100}%`;
    $('o-cycle').textContent = `${$('r-cycle').value} dk`;
    $('o-dark').textContent = `%${$('r-dark').value}`;
    renderViewClock();
  }

  const viewTimers = {};
  function sendView(patch, key = 'x', delay = 0) {
    viewSending = Date.now();
    clearTimeout(viewTimers[key]);
    viewTimers[key] = setTimeout(() => post('/api/view/set', patch), delay);
  }

  function bindView() {
    for (const b of document.querySelectorAll('#time-mode button')) {
      b.addEventListener('click', () => {
        const patch = { timeMode: b.dataset.mode };
        if (b.dataset.mode === 'fixed') patch.hour = Number($('r-hour').value);
        sendView(patch);
      });
    }
    for (const b of document.querySelectorAll('[data-hour]')) {
      b.addEventListener('click', () => {
        $('r-hour').value = b.dataset.hour;
        sendView({ timeMode: 'fixed', hour: Number(b.dataset.hour) });
        renderView(snap && snap.view);
      });
    }
    $('r-hour').addEventListener('input', () => {
      sendView({ timeMode: 'fixed', hour: Number($('r-hour').value) }, 'hour', 120);
      renderView(snap && snap.view);
    });
    $('r-cycle').addEventListener('input', () => {
      sendView({ cycleMinutes: Number($('r-cycle').value) }, 'cycle', 250);
      renderView(snap && snap.view);
    });
    $('r-dark').addEventListener('input', () => {
      sendView({ nightDarkness: Number($('r-dark').value) / 100 }, 'dark', 120);
      renderView(snap && snap.view);
    });
    for (const c of document.querySelectorAll('[data-fx]')) {
      c.addEventListener('change', () => sendView({ effects: { [c.dataset.fx]: c.checked } }, `fx-${c.dataset.fx}`));
    }
    for (const b of document.querySelectorAll('#season button')) b.addEventListener('click', () => sendView({ season: b.dataset.season }));
    for (const b of document.querySelectorAll('#weather button')) b.addEventListener('click', () => sendView({ weather: b.dataset.weather }));
    $('snd-on').addEventListener('change', () => sendView({ sound: { enabled: $('snd-on').checked } }, 'snd-on'));
    $('snd-music').addEventListener('change', () => sendView({ sound: { music: $('snd-music').checked } }, 'snd-music'));
    $('r-vol').addEventListener('input', () => {
      sendView({ sound: { volume: Number($('r-vol').value) / 100 } }, 'vol', 150);
      renderView(snap && snap.view);
    });
    setInterval(renderViewClock, 1000);

    // Yayın oturumu
    $('btn-session-start').addEventListener('click', async () => {
      if (await ask({ title: 'Yeni yayın', text: 'Bu yayının sayaçları (yorum, beğeni, hediye) sıfırlansın mı? Köy etkilenmez.', okText: 'Sıfırla' })) post('/api/session/start').then(refreshSession);
    });
    $('btn-summary').addEventListener('click', () => post('/api/session/summary'));
    $('btn-summary-hide').addEventListener('click', () => post('/api/session/hide'));
    refreshSession();
    setInterval(refreshSession, 5000);
    refreshTikTok();
    setInterval(refreshTikTok, 5000);
    refreshTunnel();
    setInterval(refreshTunnel, 3000);
    $('tunnel-copy').addEventListener('click', () => {
      const input = $('tunnel-url');
      input.select();
      const done = () => ($('tunnel-copy').textContent = 'Kopyalandı ✓');
      if (navigator.clipboard) navigator.clipboard.writeText(input.value).then(done, () => document.execCommand('copy') && done());
      else if (document.execCommand('copy')) done();
      setTimeout(() => ($('tunnel-copy').textContent = 'Kopyala'), 2000);
    });
  }

  // ---------- iPad / tablet tüneli ----------
  let tunnelUrlShown = null;
  async function refreshTunnel() {
    const card = $('tunnel-card');
    if (!card) return;
    let s;
    try {
      s = await (await fetch('/api/tunnel')).json();
    } catch {
      return;
    }
    card.hidden = !s || s.state === 'off';
    document.body.classList.toggle('tunnel-on', !card.hidden);
    if (card.hidden) return;
    const label = $('tunnel-state');
    const LABELS = {
      starting: ['açılıyor…', 'warn'],
      retrying: ['yeniden açılıyor…', 'warn'],
      ready: ['açık', 'ok'],
      missing: ['cloudflared kurulu değil', 'err'],
      error: ['açılamadı', 'err'],
      stopped: ['kapalı', 'err'],
    };
    const [text, cls] = LABELS[s.state] || [s.state, ''];
    label.textContent = text;
    label.className = cls;
    label.title = [s.detail, s.error].filter(Boolean).join(' · ');
    const url = s.state === 'ready' ? s.overlayUrl : null;
    if (url === tunnelUrlShown) return;
    tunnelUrlShown = url;
    $('tunnel-url').value = url || '';
    $('tunnel-url').placeholder = url ? '' : s.detail || 'Adres bekleniyor…';
    $('tunnel-copy').disabled = !url;
    $('tunnel-qr').innerHTML = url && window.QR ? window.QR.svg(url, 4) || '' : '';
    const hint = $('tunnel-hint');
    if (!hint.dataset.text) hint.dataset.text = hint.innerHTML;
    if (url) hint.innerHTML = hint.dataset.text;
    else hint.textContent = s.detail || '';
  }

  async function refreshTikTok() {
    const el = $('tt-status');
    if (!el) return;
    try {
      const s = await (await fetch('/api/tiktok')).json();
      tiktokState = s.state || 'simulator';
      updateBotLiveWarn();
      el.className = '';
      if (s.state === 'connected') {
        el.textContent = `TikTok: Bağlı (@${s.username})`;
        el.classList.add('ok');
      } else if (s.state === 'connecting' || s.state === 'retrying') {
        el.textContent = s.state === 'retrying' ? `TikTok: Yeniden bağlanıyor…` : `TikTok: Bağlanıyor…`;
        el.classList.add('warn');
      } else if (s.state === 'ended') {
        el.textContent = `TikTok: Yayın bitti (@${s.username})`;
        el.classList.add('warn');
      } else if (s.state === 'unavailable') {
        el.textContent = 'TikTok: Paket yüklü değil';
        el.classList.add('err');
      } else {
        el.textContent = 'TikTok: Simülatör modu';
      }
      const parts = [s.detail || ''];
      if (s.roomId) parts.push(`Oda: ${s.roomId}`);
      if (s.error) parts.push(`Son hata: ${s.error}`);
      el.title = parts.filter(Boolean).join(' · ');
    } catch {
      el.textContent = 'TikTok: durum alınamadı';
      el.className = 'err';
    }
  }

  // ---------- kartpostal ve timelapse ----------
  let captureSeq = 0;
  const pendingCaptures = new Map();
  window.addEventListener('message', (ev) => {
    if (ev.origin !== location.origin || !ev.data || ev.data.type !== 'postcard_captured') return;
    const req = pendingCaptures.get(ev.data.id);
    if (!req) return;
    pendingCaptures.delete(ev.data.id);
    clearTimeout(req.timer);
    if (ev.data.error) req.reject(new Error(ev.data.error));
    else req.resolve(ev.data.dataUrl);
  });

  function capturePostcard() {
    const frame = $('preview');
    if (!frame || !frame.contentWindow) return Promise.reject(new Error('Önizleme hazır değil'));
    const id = ++captureSeq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingCaptures.delete(id);
        reject(new Error('Önizleme yanıt vermedi'));
      }, 5000);
      pendingCaptures.set(id, { resolve, reject, timer });
      frame.contentWindow.postMessage({ type: 'capture_postcard', id }, location.origin);
    });
  }

  async function refreshPostcards() {
    const el = $('postcard-info');
    if (!el) return;
    try {
      const info = await (await fetch('/api/postcards')).json();
      el.textContent = `Biriken kare: ${info.count || 0}`;
      el.title = info.latest ? `Son kayıt: ${info.latest} (${info.dir})` : `Klasör: ${info.dir || 'data/kartpostallar'}`;
    } catch {
      /* sunucu kapalı olabilir */
    }
  }

  async function saveTimelapseFrame(silent = false) {
    try {
      const dataUrl = await capturePostcard();
      const res = await post('/api/postcard/save', { dataUrl });
      if (res && res.ok && res.result) {
        const el = $('postcard-info');
        if (el) el.textContent = `Biriken kare: ${res.result.count}`;
        if (!silent) log('sistem', `🎬 Timelapse karesi kaydedildi: ${res.result.file} (toplam ${res.result.count})`);
      }
    } catch (err) {
      log('hata', `Kartpostal alınamadı: ${err.message}`);
    }
  }

  let tlTimer = null;
  function updateAutoTimelapse() {
    clearInterval(tlTimer);
    tlTimer = null;
    if (!$('tl-auto') || !$('tl-auto').checked) return;
    const mins = Math.max(1, Number($('tl-min').value) || 5);
    tlTimer = setInterval(() => saveTimelapseFrame(true), mins * 60 * 1000);
    log('sistem', `🎬 Otomatik timelapse açık (her ${mins} dk bir kare)`);
  }

  function bindPostcards() {
    const dl = $('btn-postcard-dl');
    const sv = $('btn-postcard-save');
    if (dl) {
      dl.addEventListener('click', async () => {
        try {
          const dataUrl = await capturePostcard();
          const a = document.createElement('a');
          const day = new Date().toISOString().slice(0, 10);
          a.href = dataUrl;
          a.download = `sanal-memleket-${day}.png`;
          a.click();
          log('sistem', '📸 Köy kartpostalı indirildi');
        } catch (err) {
          log('hata', `Kartpostal indirilemedi: ${err.message}`);
        }
      });
    }
    if (sv) sv.addEventListener('click', () => saveTimelapseFrame(false));
    if ($('tl-auto')) $('tl-auto').addEventListener('change', updateAutoTimelapse);
    if ($('tl-min')) $('tl-min').addEventListener('change', () => { if ($('tl-auto').checked) updateAutoTimelapse(); });
    refreshPostcards();
  }

  let lastSessionLikes = null;
  async function refreshSession() {
    try {
      const s = await (await fetch('/api/session')).json();
      const n = (x) => Number(x || 0).toLocaleString('tr-TR');
      // Canlı yayından gelen beğeniler tek tek olay üretmez; yayın sayacındaki artıştan panelin
      // kendi gönderdikleri çıkarılır ve en fazla 5 saniyede bir özet satırı yazılır.
      const likes = Number(s.likes || 0);
      if (lastSessionLikes !== null && likes > lastSessionLikes) {
        const outside = likes - lastSessionLikes - ownLikes;
        if (outside > 0) log('begeni', `❤️ Canlı yayından +${n(outside)} beğeni`);
      }
      ownLikes = 0;
      lastSessionLikes = likes;
      $('session-stats').innerHTML = '';
      $('session-stats').append(
        'Bu yayın (', String(s.minutes), ' dk): ',
        Object.assign(document.createElement('b'), { textContent: n(s.comments) }), ' yorum · ',
        Object.assign(document.createElement('b'), { textContent: n(s.likes) }), ' beğeni · ',
        Object.assign(document.createElement('b'), { textContent: n(s.gifts) }), ' hediye · ',
        Object.assign(document.createElement('b'), { textContent: n(s.buildings) }), ' bina',
      );
    } catch {
      /* sunucu kapalı olabilir */
    }
  }

  function connect() {
    const es = new EventSource('/events');
    es.onopen = () => { $('conn').textContent = 'bağlı'; $('conn').classList.add('ok'); };
    es.onerror = () => { $('conn').textContent = 'bağlantı yok, yeniden deneniyor…'; $('conn').classList.remove('ok'); };
    let lastViewerKey = '';
    es.onmessage = (m) => {
      const { events, snapshot } = JSON.parse(m.data);
      snap = snapshot;
      renderState(snapshot);
      renderView(snapshot.view);
      renderLook();
      renderWho();
      const key = snapshot.villagers.map((v) => `${v.uid}:${v.nick}:${v.gender || ''}`).join('|')
        + '#' + snapshot.leaderboard.map((l) => `${l.uid}:${l.diamonds}`).join('|')
        + '#' + snapshot.buildings.filter((b) => b.owner !== '__koy').map((b) => `${b.owner}:${b.ownerNick}`).join('|');
      if (key !== lastViewerKey) {
        lastViewerKey = key;
        renderViewers();
      }
      for (const e of events) logEvent(e);
    };
  }

  // ---------- çalışma modu (Canlı Yayın / Test & Simülasyon / Tümü) ----------
  const MODE_STORE_KEY = 'sm_panel_mode';
  const VALID_MODES = new Set(['live', 'sim', 'all']);

  /** Canlı Yayın moduna geçilince test simülasyonu ve hazır senaryo durdurulur (düğmeleri gizlenir). */
  function stopTestActivity() {
    let stopped = false;
    if (sim.on) {
      toggleSim();
      stopped = true;
    }
    const stopBtn = $('stop-scenario');
    if (stopBtn && !stopBtn.disabled) {
      scenarioRun++;
      stopBtn.disabled = true;
      $('scn-status').textContent = 'Durduruldu.';
      stopped = true;
    }
    if (stopped) log('sistem', '⏹ Canlı Yayın moduna geçildi: test simülasyonu ve senaryo durduruldu');
  }

  /** Test isimleri yalnızca Test & Simülasyon / Tümü modunda ve liste boşsa eklenir. */
  function seedTestViewers() {
    if (roster.length > 0) return;
    for (let i = 0; i < 6; i++) randomViewer();
    renderViewers();
  }

  function bindPanelMode() {
    const nav = $('mode-switch');
    const buttons = nav ? [...nav.querySelectorAll('button[data-set-mode]')] : [...document.querySelectorAll('button[data-set-mode]')];
    const apply = (mode, persist = true) => {
      const next = VALID_MODES.has(mode) ? mode : 'live';
      if (document.body) document.body.dataset.panelMode = next;
      if (next === 'live') stopTestActivity();
      else seedTestViewers();
      for (const b of buttons) {
        const active = b.dataset.setMode === next;
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
        b.classList.toggle('on', active);
      }
      if (persist) {
        try {
          localStorage.setItem(MODE_STORE_KEY, next);
        } catch {
          /* depolama kapalı olabilir */
        }
      }
    };
    let initial = (document.body && document.body.dataset.panelMode) || 'live';
    try {
      const saved = localStorage.getItem(MODE_STORE_KEY);
      if (VALID_MODES.has(saved)) initial = saved;
    } catch {
      /* depolama kapalı olabilir */
    }
    apply(initial, false);
    for (const b of buttons) {
      b.addEventListener('click', () => apply(b.dataset.setMode, true));
    }
  }

  async function init() {
    try {
      config = await (await fetch('/api/config')).json();
    } catch {
      config = null;
    }
    bindPanelMode();
    bind();
    bindView();
    bindLook();
    bindPostcards();
    renderGifts();
    initBuildButtons();
    initBuildingStats();
    renderRoofColors();
    // Canlı yayında hiçbir izleyici kendiliğinden seçilmez (yanlışlıkla bota ev verilmesin).
    select(panelMode() === 'live' ? null : roster[0] || null);
    connect();
  }

  init();
})();
