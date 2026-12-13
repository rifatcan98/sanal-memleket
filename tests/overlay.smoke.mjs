// Overlay duman testi: sunucuyu geçici bir kayıt dosyasıyla başlatır, overlay'i
// gerçek bir tarayıcıda açar, birkaç sahte olay gönderir ve sayfada JavaScript
// hatası olmadığını kontrol eder. iPad ve telefon ekranında sahnenin sığdığını da dener.
//
// Çalıştırma: npm run test:overlay
// Playwright kurulu değilse test atlanır (çıkış kodu 0). GitHub Actions'ta (CI=true) atlanmaz:
// Playwright ya da Chromium yoksa test başarısız olur, böylece kontrol sessizce boşa geçmez.

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = ['/overlay/?saat=12', '/overlay/?saat=22'];
const REQUIRED = process.env.CI === 'true';

/** Yerelde atla (0), CI'da başarısız ol (1). */
function skip(reason) {
  if (REQUIRED) {
    console.error(`[overlay-smoke] BAŞARISIZ: ${reason} (CI'da bu test atlanamaz)`);
    return 1;
  }
  console.log(`[overlay-smoke] ${reason}, test atlandı.`);
  return 0;
}

function loadPlaywright() {
  try {
    // createRequire, NODE_PATH ile global kurulu Playwright'ı da bulur.
    return createRequire(import.meta.url)('playwright');
  } catch {
    return null;
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(base, child, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Sunucu kapandı (kod ${child.exitCode})`);
    try {
      const res = await fetch(`${base}/api/state`);
      if (res.ok) return;
    } catch {
      // henüz dinlemiyor
    }
    await sleep(100);
  }
  throw new Error('Sunucu zamanında başlamadı');
}

async function post(base, route, body) {
  const res = await fetch(`${base}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${route} -> HTTP ${res.status}: ${await res.text()}`);
}

async function main() {
  const playwright = loadPlaywright();
  if (!playwright) {
    return skip('Playwright bulunamadı (npm install --no-save playwright)');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sanal-memleket-smoke-'));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, 'src', 'server.js')], {
    cwd: ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      DATA_FILE: path.join(tmpDir, 'koy.json'),
      TIKTOK_USERNAME: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  child.stdout.on('data', (d) => (serverLog += d));
  child.stderr.on('data', (d) => (serverLog += d));

  let browser;
  const errors = [];
  try {
    await waitForServer(base, child);

    try {
      browser = await playwright.chromium.launch();
    } catch (err) {
      return skip(`Chromium başlatılamadı: ${err.message.split('\n')[0]}`);
    }

    const pages = [];
    for (const url of PAGES) {
      const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
      page.on('pageerror', (err) => errors.push(`${url} pageerror: ${err.stack || err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`${url} console.error: ${msg.text()}`);
      });
      await page.goto(base + url, { waitUntil: 'load' });
      pages.push(page);
    }

    // Overlay'lerin canlı akışa bağlanması için kısa bir süre tanı.
    await sleep(500);

    const viewers = [
      { uid: 'smoke1', nick: 'Ayşe' },
      { uid: 'smoke2', nick: 'Mehmet' },
      { uid: 'smoke3', nick: 'Zeynep' },
    ];
    for (const v of viewers) await post(base, '/api/sim/chat', { ...v, text: 'Merhaba köy!' });
    await post(base, '/api/sim/gift', { ...viewers[0], diamonds: 1, giftName: 'Rose' });
    await post(base, '/api/sim/gift', { ...viewers[1], diamonds: 99, giftName: 'Heart Me' });
    await post(base, '/api/sim/gift', { ...viewers[2], diamonds: 1000, giftName: 'Galaxy' });

    await sleep(1000);
    for (const page of pages) await page.close();

    // iPad / telefondan ekran paylaşımı: sahne ekrana tam sığmalı, taşmamalı.
    for (const name of ['iPad (gen 7)', 'iPhone 13']) {
      const page = await browser.newPage({ ...playwright.devices[name] });
      page.on('pageerror', (err) => errors.push(`${name} pageerror: ${err.stack || err.message}`));
      await page.goto(`${base}/overlay/?saat=12`, { waitUntil: 'load' });
      await sleep(300);
      const fit = await page.evaluate(() => {
        const r = document.getElementById('stage').getBoundingClientRect();
        const W = document.documentElement.clientWidth;
        const H = document.documentElement.clientHeight;
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, W, H };
      });
      const inside = fit.left >= -1 && fit.top >= -1 && fit.right <= fit.W + 1 && fit.bottom <= fit.H + 1;
      const fills = Math.abs(fit.bottom - fit.top - fit.H) < 2 || Math.abs(fit.right - fit.left - fit.W) < 2;
      if (!inside || !fills) errors.push(`${name}: sahne ekrana sığmıyor ${JSON.stringify(fit)}`);
      await page.close();
    }

    // Dik tablet: sahne yanlara uzar, iki yanda siyah şerit kalmaz (TikTok yayını tam dolsun).
    // Yatay tablet: "dik çevirin" uyarısı. Bilgisayar (OBS, 9:16): sahne 1080 genişlikte kalır.
    const ipad = playwright.devices['iPad (gen 7)'];
    for (const c of [
      { name: 'iPad dik', opts: ipad, full: true, yatay: false },
      { name: 'iPad yatay', opts: playwright.devices['iPad (gen 7) landscape'], full: false, yatay: true },
      { name: 'OBS 9:16', opts: { viewport: { width: 540, height: 960 } }, full: true, yatay: false, w: 1080 },
    ]) {
      const page = await browser.newPage({ ...c.opts });
      page.on('pageerror', (err) => errors.push(`${c.name} pageerror: ${err.stack || err.message}`));
      await page.goto(`${base}/overlay/?saat=12`, { waitUntil: 'load' });
      await sleep(300);
      const r = await page.evaluate(() => {
        const st = document.getElementById('stage');
        const b = st.getBoundingClientRect();
        return {
          w: st.offsetWidth,
          fullW: Math.abs(b.right - b.left - document.documentElement.clientWidth) < 2,
          fullH: Math.abs(b.bottom - b.top - document.documentElement.clientHeight) < 2,
          yatay: document.body.classList.contains('yatay'),
        };
      });
      if (c.full && !(r.fullW && r.fullH)) errors.push(`${c.name}: sahne ekranı doldurmuyor ${JSON.stringify(r)}`);
      if (r.yatay !== c.yatay) errors.push(`${c.name}: yatay uyarısı ${r.yatay ? 'çıktı' : 'çıkmadı'}`);
      if (c.w && r.w !== c.w) errors.push(`${c.name}: sahne genişliği ${r.w}, beklenen ${c.w}`);
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    child.kill('SIGTERM');
    await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (errors.length) {
    console.error(`[overlay-smoke] BAŞARISIZ: ${errors.length} hata`);
    for (const e of errors) console.error('  - ' + e);
    if (serverLog) console.error('--- sunucu çıktısı ---\n' + serverLog);
    return 1;
  }
  console.log(`[overlay-smoke] Tamam: ${PAGES.join(', ')} hatasız çalıştı; iPad ve telefonda sahne ekrana sığıyor, dik tablette ekranı dolduruyor.`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error('[overlay-smoke] HATA:', err);
    process.exit(1);
  },
);
