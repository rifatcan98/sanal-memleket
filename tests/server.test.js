'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { createServer, loadConfig, isRemote, lanAddresses } = require('../src/server');

function request(port, { method = 'GET', pathname, headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: pathname, headers }, (res) => {
      res.resume();
      resolve(res.statusCode);
      res.destroy();
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('aynı Wi-Fi\'deki cihaz (iPad) Host başlığını uydursa da yerel sayılmaz', () => {
  const req = (remoteAddress, host = '127.0.0.1:3000', extra = {}) => ({ socket: { remoteAddress }, headers: { host, ...extra } });
  assert.equal(isRemote(req('127.0.0.1')), false);
  assert.equal(isRemote(req('::1', 'localhost:3000')), false);
  assert.equal(isRemote(req('::ffff:127.0.0.1')), false);
  // HOST=0.0.0.0 iken iPad'den gelen istek: Host "127.0.0.1" yazsa da uzak sayılır.
  assert.equal(isRemote(req('192.168.1.20')), true);
  assert.equal(isRemote(req('::ffff:192.168.1.20', 'localhost')), true);
  // Tünel: bağlantı yerelden gelir ama başlıklar dış dünyayı gösterir.
  assert.equal(isRemote(req('127.0.0.1', 'koy.ornek.com')), true);
  assert.equal(isRemote(req('127.0.0.1', '127.0.0.1', { 'cf-connecting-ip': '203.0.113.5' })), true);
  // Soket bilgisi olmayan istek eskisi gibi yalnızca başlıklara göre değerlendirilir.
  assert.equal(isRemote({ headers: { host: '127.0.0.1' } }), false);
});

test('ağ adresleri yalnızca HOST=0.0.0.0 iken listelenir', () => {
  assert.deepEqual(lanAddresses('127.0.0.1'), []);
  assert.deepEqual(lanAddresses('192.168.1.5'), ['192.168.1.5']);
  for (const ip of lanAddresses('0.0.0.0')) assert.match(ip, /^\d+\.\d+\.\d+\.\d+$/);
});

test('internetten (tünelden) gelen istek yalnızca overlay\'i görür; panel ve API kapalıdır', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const { server } = createServer({ config: loadConfig(), dataFile: path.join(dir, 'koy.json'), logger: { log() {}, warn() {}, error() {} } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const tunnel = { host: 'koy.ornek.com', 'cf-connecting-ip': '203.0.113.5' };
  const json = { 'content-type': 'application/json' };
  try {
    // Yerel: her şey açık
    assert.equal(await request(port, { pathname: '/admin/' }), 200);
    assert.equal(await request(port, { pathname: '/api/state' }), 200);
    // Tünel: overlay açık
    assert.equal(await request(port, { pathname: '/overlay/', headers: tunnel }), 200);
    assert.equal(await request(port, { pathname: '/overlay/app.js', headers: tunnel }), 200);
    assert.equal(await request(port, { pathname: '/', headers: tunnel }), 302);
    // Tünel: panel, API, kayıt indirme ve sahte olaylar kapalı
    assert.equal(await request(port, { pathname: '/admin/', headers: tunnel }), 403);
    assert.equal(await request(port, { pathname: '/api/state', headers: tunnel }), 403);
    assert.equal(await request(port, { pathname: '/api/export', headers: tunnel }), 403);
    assert.equal(await request(port, { pathname: '/api/tiktok', headers: tunnel }), 403);
    assert.equal(await request(port, { pathname: '/api/tunnel', headers: tunnel }), 403);
    assert.equal(await request(port, { pathname: '/api/postcards', headers: tunnel }), 403);
    assert.equal(await request(port, { method: 'POST', pathname: '/api/sim/gift', headers: { ...tunnel, ...json }, body: '{"uid":"x","diamonds":500}' }), 403);
    assert.equal(await request(port, { method: 'POST', pathname: '/api/building/give', headers: { ...tunnel, ...json }, body: '{"uid":"x","type":"kahvehane"}' }), 403);
    assert.equal(await request(port, { method: 'POST', pathname: '/api/house/roof', headers: { ...tunnel, ...json }, body: '{"uid":"x","color":"mavi"}' }), 403);
    assert.equal(await request(port, { method: 'POST', pathname: '/api/postcard/save', headers: { ...tunnel, ...json }, body: '{"dataUrl":"data:image/png;base64,AA=="}' }), 403);
    assert.equal(await request(port, { method: 'POST', pathname: '/api/reset', headers: { host: 'koy.ornek.com', ...json }, body: '{"confirm":"SIFIRLA"}' }), 403);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bozuk URL isteği sunucuyu çökertmeden 400 döner', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const { server } = createServer({ config: loadConfig(), dataFile: path.join(dir, 'koy.json'), logger: { log() {}, warn() {}, error() {} } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const rawResponse = await new Promise((resolve, reject) => {
      const sock = net.connect(port, '127.0.0.1', () => {
        sock.write('GET http://[bozuk HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n');
      });
      let data = '';
      sock.on('data', (c) => { data += c.toString('utf8'); });
      sock.on('end', () => resolve(data));
      sock.on('error', reject);
    });
    assert.match(rawResponse, /^HTTP\/1\.1 400 /);
    // Sunucu hâlâ sağlıklı yanıt veriyor olmalı.
    assert.equal(await request(port, { pathname: '/api/state' }), 200);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('kopmuş bir SSE istemcisi diğer istemcilere yayın yapılmasını engellemez', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const { server, game, clients } = createServer({ config: loadConfig(), dataFile: path.join(dir, 'koy.json'), logger: { log() {}, warn() {}, error() {} } });
  try {
    let destroyed = false;
    const broken = {
      writableEnded: false,
      destroyed: false,
      write() { throw new Error('bağlantı koptu'); },
      destroy() { destroyed = true; },
    };
    const received = [];
    const healthy = {
      writableEnded: false,
      destroyed: false,
      write(chunk) { received.push(chunk); },
      destroy() {},
    };
    clients.add(broken);
    clients.add(healthy);

    game.chat({ uid: 'ali', nick: 'Ali', text: 'selam' });

    assert.equal(destroyed, true);
    assert.equal(clients.has(broken), false);
    assert.equal(clients.has(healthy), true);
    assert.equal(received.length, 1);
    assert.match(received[0], /"type":"villager_join"/);
  } finally {
    game.stop();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function requestJson(port, { method = 'GET', pathname, headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: pathname, headers }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c.toString('utf8'); });
      res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(data || '{}') }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('TikTok durumu, çatı rengi ve kartpostal kaydetme uçları yerel isteklerle çalışır', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const { server, game, setTikTokStatus, setTunnelStatus } = createServer({ config: loadConfig(), dataFile: path.join(dir, 'koy.json'), logger: { log() {}, warn() {}, error() {} } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const json = { 'content-type': 'application/json' };
  // 1x1 şeffaf geçerli PNG
  const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  try {
    const tt0 = await requestJson(port, { pathname: '/api/tiktok' });
    assert.equal(tt0.status, 200);
    assert.equal(tt0.json.state, 'simulator');

    setTikTokStatus({ state: 'connected', username: 'ornek', roomId: '12345', detail: '@ornek yayınına bağlı' });
    const tt1 = await requestJson(port, { pathname: '/api/tiktok' });
    assert.equal(tt1.json.state, 'connected');
    assert.equal(tt1.json.username, 'ornek');

    // iPad / tablet tüneli: varsayılan kapalı, açılınca adres panelde okunur
    const tn0 = await requestJson(port, { pathname: '/api/tunnel' });
    assert.equal(tn0.json.state, 'off');
    setTunnelStatus({ state: 'ready', url: 'https://a-b.trycloudflare.com', overlayUrl: 'https://a-b.trycloudflare.com/overlay/' });
    const tn1 = await requestJson(port, { pathname: '/api/tunnel' });
    assert.equal(tn1.json.overlayUrl, 'https://a-b.trycloudflare.com/overlay/');

    // Bozuk kartpostal reddedilir
    const bad = await requestJson(port, { method: 'POST', pathname: '/api/postcard/save', headers: json, body: JSON.stringify({ dataUrl: 'data:image/png;base64,AAAA' }) });
    assert.equal(bad.status, 400);

    // Geçerli PNG kaydedilir ve listede görünür
    const saved = await requestJson(port, { method: 'POST', pathname: '/api/postcard/save', headers: json, body: JSON.stringify({ dataUrl: validPng }) });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.result.count, 1);
    assert.match(saved.json.result.file, /^koy-.*\.png$/);

    const list = await requestJson(port, { pathname: '/api/postcards' });
    assert.equal(list.status, 200);
    assert.equal(list.json.count, 1);

    // Panelden istenen yapı yaptırma (yerel istek)
    const built = await requestJson(port, { method: 'POST', pathname: '/api/building/give', headers: json, body: JSON.stringify({ uid: 'bot1', nick: 'Bot 1', type: 'kahvehane' }) });
    assert.equal(built.status, 200);
    const st = await requestJson(port, { pathname: '/api/state' });
    assert.equal(st.json.counts.kahvehane, 1);

    const badType = await requestJson(port, { method: 'POST', pathname: '/api/building/give', headers: json, body: JSON.stringify({ uid: 'bot1', nick: 'Bot 1', type: 'yok_boyle_bina' }) });
    assert.equal(badType.status, 400);
  } finally {
    game.stop();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('canlı akış gelmezse overlay /overlay/poll ile durumu ve kaçırdığı olayları alır (tünelden de açık)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const { server, game } = createServer({ config: loadConfig(), dataFile: path.join(dir, 'koy.json'), logger: { log() {}, warn() {}, error() {} } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const tunnel = { host: 'koy.ornek.com', 'cf-connecting-ip': '203.0.113.5' };
  try {
    const first = await requestJson(port, { pathname: '/overlay/poll?since=-1', headers: tunnel });
    assert.equal(first.status, 200);
    assert.equal(first.json.snapshot.name, 'Sanal Memleket');
    const since = first.json.seq;

    const empty = await requestJson(port, { pathname: `/overlay/poll?since=${since}`, headers: tunnel });
    assert.deepEqual(empty.json.events, []);
    assert.equal(empty.json.snapshot, null);

    game.chat({ uid: 'ali', nick: 'Ali', text: 'selam' });
    game.gift({ uid: 'ali', nick: 'Ali', diamonds: 30 });
    const next = await requestJson(port, { pathname: `/overlay/poll?since=${since}`, headers: tunnel });
    const types = next.json.events.map((e) => e.type);
    assert.ok(types.includes('villager_join'));
    assert.ok(types.includes('building'));
    assert.equal(next.json.snapshot.buildings.length, 1);
    assert.equal(next.json.seq, since + 2);

    // Sunucu yeniden başladıysa (ileri bir sıra numarası) baştan tam durum döner.
    const reset = await requestJson(port, { pathname: '/overlay/poll?since=999999', headers: tunnel });
    assert.equal(reset.json.events[0].type, 'hello');
    assert.ok(reset.json.snapshot);
  } finally {
    game.stop();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function requestRaw(port, { method = 'GET', pathname, headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: pathname, headers }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c.toString('utf8'); });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('kısa adresler yönlendirilir, adresteki ayarlar korunur; /admin → /admin/', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const { server, game } = createServer({ config: loadConfig(), dataFile: path.join(dir, 'koy.json'), logger: { log() {}, warn() {}, error() {} } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const a = await requestRaw(port, { pathname: '/?saat=22&komutlar=hep' });
    assert.equal(a.status, 302);
    assert.equal(a.headers.location, '/overlay/?saat=22&komutlar=hep');
    const b = await requestRaw(port, { pathname: '/admin' });
    assert.equal(b.status, 302);
    assert.equal(b.headers.location, '/admin/');
    const c = await requestRaw(port, { pathname: '/overlay?komutlar=0' });
    assert.equal(c.headers.location, '/overlay/?komutlar=0');
  } finally {
    game.stop();
    server.close();
  }
});

test('sınırı aşan istek bağlantı kopmadan Türkçe "İstek çok büyük" cevabı alır (413)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const { server, game } = createServer({ config: loadConfig(), dataFile: path.join(dir, 'koy.json'), logger: { log() {}, warn() {}, error() {} } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const body = JSON.stringify({ uid: 'a', nick: 'A', text: 'x'.repeat(200 * 1024) });
    const res = await requestRaw(port, { method: 'POST', pathname: '/api/sim/chat', headers: { 'content-type': 'application/json' }, body });
    assert.equal(res.status, 413);
    assert.match(JSON.parse(res.text).error, /çok büyük/);
  } finally {
    game.stop();
    server.close();
  }
});

test('veriyi okumayan (donmuş) SSE bağlantısı bellek şişmeden kapatılır', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const { game, clients } = createServer({ config: loadConfig(), dataFile: path.join(dir, 'koy.json'), logger: { log() {}, warn() {}, error() {} } });
  let destroyed = false;
  const stuck = { writableEnded: false, destroyed: false, writableLength: 5 * 1024 * 1024, write() { throw new Error('yazılmamalı'); }, destroy() { destroyed = true; } };
  const lines = [];
  const ok = { writableEnded: false, destroyed: false, writableLength: 0, write(l) { lines.push(l); }, destroy() {} };
  clients.add(stuck);
  clients.add(ok);
  try {
    game.chat({ uid: 'a', nick: 'Ayşe', text: 'selam' });
    assert.ok(destroyed);
    assert.ok(!clients.has(stuck));
    assert.ok(lines.length > 0);
  } finally {
    game.stop();
  }
});

test('aynı saniyede kaydedilen kartpostallar dosya adına göre doğru sırada', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const { server, game } = createServer({ config: loadConfig(), dataFile: path.join(dir, 'koy.json'), logger: { log() {}, warn() {}, error() {} } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  try {
    const files = [];
    for (let i = 0; i < 3; i++) {
      const r = await requestJson(port, { method: 'POST', pathname: '/api/postcard/save', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dataUrl: png }) });
      files.push(r.json.result.file);
    }
    assert.deepEqual([...files].sort(), files, 'kaydedilme sırası ile ad sırası aynı olmalı');
    for (const f of files) assert.match(f, /-\d{3}\.png$/);
  } finally {
    game.stop();
    server.close();
  }
});
