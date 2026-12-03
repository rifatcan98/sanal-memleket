'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { createServer, loadConfig } = require('../src/server');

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
    assert.equal(await request(port, { method: 'POST', pathname: '/api/sim/gift', headers: { ...tunnel, ...json }, body: '{"uid":"x","diamonds":500}' }), 403);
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
