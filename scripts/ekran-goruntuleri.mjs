// README'deki ekran görüntülerini (docs/ekran.png, docs/dugun.png) yeniden üretir.
//
// Sunucuyu geçici bir kayıt dosyasıyla başlatır (gerçek köyünüze dokunmaz), panel uçlarıyla
// örnek bir köy kurar ve overlay'in gündüz ve düğün gecesi görüntüsünü kaydeder.
// Görünümü belirgin değiştiren her sürümde çalıştırın.
//
// Çalıştırma: npm run ekran-goruntuleri
// Playwright gerekir: npm install --no-save playwright && npx playwright install chromium

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function main() {
  let playwright;
  try {
    playwright = createRequire(import.meta.url)('playwright');
  } catch {
    console.error('[ekran] Playwright bulunamadı: npm install --no-save playwright && npx playwright install chromium');
    return 1;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sanal-memleket-ekran-'));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, 'src', 'server.js')], {
    cwd: ROOT,
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_FILE: path.join(tmpDir, 'koy.json'), TIKTOK_USERNAME: '' },
    stdio: 'ignore',
  });
  const post = async (route, body) => {
    const res = await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`${route} -> HTTP ${res.status}: ${await res.text()}`);
  };

  let browser;
  try {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(`${base}/api/state`)).ok) break;
      } catch {
        // henüz dinlemiyor
      }
      await sleep(100);
    }

    // Örnek köy: köylüler, hediyelerle evler, birkaç ortak yapı ve süs.
    const people = ['Ayşe', 'Mehmet', 'Zeynep', 'Ali', 'Elif', 'Burak', 'Fatma', 'Oğuz', 'Hatice', 'Emre', 'Selin', 'Mustafa', 'Derya', 'Kemal'];
    const viewers = people.map((nick, i) => ({ uid: `ornek${i}`, nick }));
    for (const v of viewers) await post('/api/sim/chat', { ...v, text: 'Merhaba köy!' });
    for (const [i, v] of viewers.entries()) {
      await post('/api/sim/gift', { ...v, diamonds: 10 + (people.length - i) * 7, giftName: 'Rosa' });
      if (i % 4 === 0) await post('/api/house/give', { ...v, upgrade: true });
    }
    const koy = { uid: '__koy', nick: 'Köy' };
    for (const type of ['meydan', 'cesme', 'firin', 'kahvehane', 'kopru', 'degirmen']) await post('/api/building/give', { ...koy, type });
    for (let i = 0; i < 10; i++) await post('/api/building/give', { ...koy, type: ['agac', 'agac', 'cit', 'tavuk'][i % 4] });
    await post('/api/sim/like', { ...viewers[2], count: 600 });
    await post('/api/view/set', { timeMode: 'fixed', hour: 16, season: 'yaz', weather: 'acik', nightDarkness: 0.85 });

    browser = await playwright.chromium.launch();
    const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1 });
    await page.goto(`${base}/overlay/?sessiz=1&kamera=sabit`, { waitUntil: 'load' });
    await sleep(2500);
    await post('/api/sim/chat', { ...viewers[1], text: 'Benim evim nerede? Kahvehanenin yanında mı?' });
    await post('/api/building/give', { ...viewers[7], type: 'cesme' });
    await sleep(2200);
    await page.screenshot({ path: path.join(ROOT, 'docs', 'ekran.png') });
    console.log('[ekran] docs/ekran.png kaydedildi.');

    await post('/api/view/set', { hour: 21 });
    await post('/api/dugun/start', {});
    await sleep(4500);
    await page.screenshot({ path: path.join(ROOT, 'docs', 'dugun.png') });
    console.log('[ekran] docs/dugun.png kaydedildi.');
  } finally {
    if (browser) await browser.close();
    child.kill('SIGTERM');
    await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error('[ekran] HATA:', err);
    process.exit(1);
  },
);
