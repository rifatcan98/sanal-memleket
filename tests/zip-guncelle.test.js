'use strict';

/* Git olmadan ZIP ile güncelleme (scripts/zip-guncelle.js). */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { readZip, planFiles, compareVersions, applyZip } = require('../scripts/zip-guncelle');

/** Testler için küçük bir ZIP yazar (GitHub'ın ZIP'i gibi deflate ve stored karışık). */
function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [i, [name, text, mode]] of entries.entries()) {
    const nameBuf = Buffer.from(name, 'utf8');
    const data = text == null ? Buffer.alloc(0) : Buffer.from(text, 'utf8');
    const method = text == null || i % 2 ? 0 : 8;
    const comp = method === 8 ? zlib.deflateRawSync(data) : data;
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    if (mode) central.writeUInt32LE((0o100000 | mode) * 0x10000, 38); // Unix izni (git archive gibi)
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, comp);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

const pkg = (v) => JSON.stringify({ name: 'sanal-memleket', version: v });
const projeZip = (v) =>
  makeZip([
    ['sanal-memleket-main/', null],
    ['sanal-memleket-main/package.json', pkg(v)],
    ['sanal-memleket-main/baslat.bat', '@echo off\r\nrem yeni\r\n'],
    ['sanal-memleket-main/baslat.command', '#!/bin/bash\n', 0o755],
    ['sanal-memleket-main/src/', null],
    ['sanal-memleket-main/src/server.js', 'yeni sunucu'],
    ['sanal-memleket-main/config/default.json', '{"yeni":true}'],
    ['sanal-memleket-main/config/local.json', '{"zipten":true}'],
    ['sanal-memleket-main/data/koy.json', '{"bos":true}'],
    ['sanal-memleket-main/.env', 'TIKTOK_USERNAME=baskasi'],
  ]);

function geciciKlasor() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-guncelle-'));
  fs.writeFileSync(path.join(dir, 'package.json'), pkg('0.18.8'));
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'data', 'koy.json'), '{"koy":"benim"}');
  fs.mkdirSync(path.join(dir, 'config'));
  fs.writeFileSync(path.join(dir, 'config', 'local.json'), '{"benim":true}');
  fs.writeFileSync(path.join(dir, '.env'), 'TIKTOK_USERNAME=koyum_tv');
  return dir;
}

test('ZIP açılır: deflate ve stored girdiler, klasörler atlanır', () => {
  const files = readZip(projeZip('0.20.0'));
  assert.deepEqual(files.map((f) => f.name).slice(0, 2), ['sanal-memleket-main/package.json', 'sanal-memleket-main/baslat.bat']);
  assert.equal(files.find((f) => f.name.endsWith('baslat.bat')).data.toString(), '@echo off\r\nrem yeni\r\n');
  assert.equal(files.find((f) => f.name.endsWith('baslat.command')).executable, true);
  assert.equal(files.find((f) => f.name.endsWith('baslat.bat')).executable, false);
  assert.throws(() => readZip(Buffer.from('ZIP değil')), /ZIP değil/);
});

test('bozuk ZIP (CRC) yazılmadan reddedilir', () => {
  const buf = projeZip('0.20.0');
  const i = buf.indexOf('"version"'); // package.json sıkıştırılmadan (stored) duruyor
  buf[i + 1] = 'V'.charCodeAt(0);
  assert.throws(() => readZip(buf), /CRC/);
});

test('köy kaydı, .env ve config/local.json güncellemede yazılmaz', () => {
  const rels = planFiles(readZip(projeZip('0.20.0'))).map((f) => f.rel);
  assert.ok(rels.includes('src/server.js') && rels.includes('config/default.json'));
  for (const korunan of ['.env', 'config/local.json', 'data/koy.json']) assert.ok(!rels.includes(korunan), korunan);
});

test('güvensiz yol ve başka projenin ZIP\'i reddedilir', () => {
  const kotu = makeZip([['x/package.json', pkg('1.0.0')], ['x/baslat.bat', ''], ['x/../../disari.txt', 'x']]);
  assert.throws(() => planFiles(readZip(kotu)), /güvensiz/);
  const baska = makeZip([['x/README.md', 'baska']]);
  assert.throws(() => planFiles(readZip(baska)), /bu oyunun değil/);
});

test('sürüm karşılaştırma', () => {
  assert.ok(compareVersions('0.19.0', '0.18.8') > 0);
  assert.ok(compareVersions('0.18.10', '0.18.9') > 0);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  assert.ok(compareVersions('0.9.0', '0.10.0') < 0);
});

test('applyZip: yeni sürüm yazılır, kayıt ve ayarlar korunur; aynı ya da eski sürüm dokunmaz', () => {
  const dir = geciciKlasor();
  try {
    assert.deepEqual(applyZip(dir, projeZip('0.18.8')), { eski: '0.18.8', yeni: '0.18.8', durum: 'guncel' });
    assert.ok(!fs.existsSync(path.join(dir, 'src')));
    assert.equal(applyZip(dir, projeZip('0.17.0')).durum, 'yerel-yeni');
    assert.ok(!fs.existsSync(path.join(dir, 'src')));

    assert.deepEqual(applyZip(dir, projeZip('0.19.0')), { eski: '0.18.8', yeni: '0.19.0', durum: 'guncellendi' });
    assert.equal(fs.readFileSync(path.join(dir, 'src', 'server.js'), 'utf8'), 'yeni sunucu');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version, '0.19.0');
    assert.equal(fs.readFileSync(path.join(dir, 'data', 'koy.json'), 'utf8'), '{"koy":"benim"}');
    assert.equal(fs.readFileSync(path.join(dir, '.env'), 'utf8'), 'TIKTOK_USERNAME=koyum_tv');
    assert.equal(fs.readFileSync(path.join(dir, 'config', 'local.json'), 'utf8'), '{"benim":true}');
    if (process.platform !== 'win32') {
      // Mac'te çift tıklanan baslat.command çalıştırılabilir kalmalı; diğer dosyalar değil.
      assert.ok(fs.statSync(path.join(dir, 'baslat.command')).mode & 0o100, 'baslat.command çalıştırılabilir değil');
      assert.equal(fs.statSync(path.join(dir, 'src', 'server.js')).mode & 0o111, 0);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('güncellemede package.json en son yazılır (yarıda kesilirse yeniden güncellenebilsin)', () => {
  const { orderPlan, writePlan } = require('../scripts/zip-guncelle');
  const plan = [{ rel: 'a.js', data: Buffer.from('a') }, { rel: 'package.json', data: Buffer.from('{}') }, { rel: 'package-lock.json', data: Buffer.from('{}') }, { rel: 'src/z.js', data: Buffer.from('z') }];
  const order = orderPlan(plan).map((f) => f.rel);
  assert.deepEqual(order.slice(-2), ['package-lock.json', 'package.json']);
  // Yazma sırası da bu: package.json'dan önceki bir dosyada hata çıkarsa package.json yazılmaz.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-zip-'));
  fs.mkdirSync(path.join(dir, 'src', 'z.js'), { recursive: true }); // dosya yerine klasör: yazma hatası
  assert.throws(() => writePlan(dir, plan));
  assert.ok(!fs.existsSync(path.join(dir, 'package.json')));
});
