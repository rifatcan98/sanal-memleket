'use strict';

/*
 * iPad / tablet tüneli (src/tunnel.js). Gerçek cloudflared çalıştırılmaz; sahte bir süreçle
 * adresin bulunması, cloudflared yokken verilen bilgi, kapanınca yeniden deneme ve durdurma denenir.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { startTunnel, parseTunnelUrl, tunnelEnabled, findCloudflared, MAX_RETRIES } = require('../src/tunnel');

const quiet = { log() {}, error() {} };

function fakeSpawn() {
  const calls = [];
  const spawnFn = (cmd, args) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.killed = false;
    child.kill = () => {
      child.killed = true;
      child.emit('exit', null);
    };
    calls.push({ cmd, args, child });
    return child;
  };
  return { spawnFn, calls };
}

test('cloudflared çıktısından tünel adresi bulunur', () => {
  const line = '2026-12-13T10:00:00Z INF |  https://koy-ornek-kelime-dort.trycloudflare.com                    |';
  assert.equal(parseTunnelUrl(line), 'https://koy-ornek-kelime-dort.trycloudflare.com');
  assert.equal(parseTunnelUrl('Requesting new quick Tunnel on trycloudflare.com...'), null);
  assert.equal(parseTunnelUrl('https://api.trycloudflare.com/tunnel'), null);
  assert.equal(parseTunnelUrl(''), null);
});

test('TUNNEL değeri: 1 / evet açar, boş / 0 kapalı', () => {
  for (const v of ['1', 'evet', 'true', 'EVET', ' 1 ']) assert.equal(tunnelEnabled(v), true, v);
  for (const v of ['', '0', 'hayir', undefined, 'false']) assert.equal(tunnelEnabled(v), false, String(v));
});

test("Windows'ta PATH yenilenmemiş olsa da winget'in kurduğu cloudflared bulunur", () => {
  const env = { 'ProgramFiles(x86)': 'C:\\PF86', ProgramFiles: 'C:\\PF' };
  const found = findCloudflared(env, (f) => f.includes('PF86') && f.endsWith('cloudflared.exe'), 'win32');
  assert.match(found, /PF86.*cloudflared.*cloudflared\.exe$/);
  assert.equal(findCloudflared({}, () => false, 'win32'), 'cloudflared');
  assert.equal(findCloudflared({ CLOUDFLARED_PATH: '/opt/cf' }, () => false, 'linux'), '/opt/cf');
  assert.equal(findCloudflared({}, () => true, 'darwin'), 'cloudflared');
});

test('tünel adresi bulununca durum "ready" olur ve overlay adresi verilir', () => {
  const { spawnFn, calls } = fakeSpawn();
  const states = [];
  const t = startTunnel({ port: 3123, spawnFn, command: 'cloudflared', logger: quiet, onStatus: (s) => states.push(s) });
  assert.equal(states.at(-1).state, 'starting');
  assert.deepEqual(calls[0].args, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:3123']);
  calls[0].child.stderr.emit('data', Buffer.from('INF |  https://abc-def.trycloudflare.com  |\n'));
  assert.equal(states.at(-1).state, 'ready');
  assert.equal(states.at(-1).overlayUrl, 'https://abc-def.trycloudflare.com/overlay/');
  t.stop();
  assert.equal(calls[0].child.killed, true);
  assert.equal(states.at(-1).state, 'stopped');
  assert.equal(calls.length, 1, 'durdurulan tünel yeniden açılmamalı');
});

test('cloudflared kurulu değilse "missing" ve kurulum bilgisi; yeniden denenmez', () => {
  const states = [];
  let n = 0;
  const spawnFn = () => {
    n += 1;
    const child = new EventEmitter();
    setImmediate(() => {
      const err = Object.assign(new Error('spawn cloudflared ENOENT'), { code: 'ENOENT' });
      child.emit('error', err);
      child.emit('exit', -2);
    });
    return child;
  };
  startTunnel({ port: 3000, spawnFn, logger: quiet, retryDelayMs: 1, onStatus: (s) => states.push(s) });
  return new Promise((resolve) => setTimeout(resolve, 30)).then(() => {
    assert.equal(states.at(-1).state, 'missing');
    assert.match(states.at(-1).detail, /winget install --id Cloudflare\.cloudflared/);
    assert.equal(n, 1);
  });
});

test('cloudflared kapanırsa yeniden açılır; sınırdan sonra "error"', async () => {
  const { spawnFn, calls } = fakeSpawn();
  const states = [];
  const t = startTunnel({ port: 3000, spawnFn, logger: quiet, retryDelayMs: 1, onStatus: (s) => states.push(s) });
  calls[0].child.emit('exit', 1);
  assert.equal(states.at(-1).state, 'retrying');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 2);
  // Adres gelince sayaç sıfırlanır.
  calls[1].child.stdout.emit('data', Buffer.from('https://yeni-adres.trycloudflare.com'));
  assert.equal(states.at(-1).url, 'https://yeni-adres.trycloudflare.com');
  for (let i = 0; i <= MAX_RETRIES; i++) {
    calls.at(-1).child.emit('exit', 1);
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(states.at(-1).state, 'error');
  assert.equal(calls.length, 2 + MAX_RETRIES);
  t.stop();
});

test('cloudflared aynı parçada api adresini ve köy adresini yazarsa köy adresi alınır', () => {
  const chunk = 'INF Requesting new quick Tunnel on https://api.trycloudflare.com/tunnel...\n'
    + 'INF |  https://koy-adresi-burada-dort.trycloudflare.com  |\n';
  assert.equal(parseTunnelUrl(chunk), 'https://koy-adresi-burada-dort.trycloudflare.com');
});
