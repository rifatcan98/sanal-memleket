'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const config = require('../config/default.json');
const { Store } = require('../src/store');

test('kayıt atomik yazılır ve günlük yedek oluşturulur', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-store-'));
  try {
    const file = path.join(dir, 'koy.json');
    const store = new Store(file, config);
    store.load();
    store.state.name = 'Deneme Köyü';
    store.saveNow();

    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(saved.name, 'Deneme Köyü');
    const backups = fs.readdirSync(path.join(dir, 'yedekler'));
    assert.equal(backups.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Windows kilit hatasında (EPERM) yeniden adlandırma yerine kopyalama ile kayıt korunur', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-store-'));
  const origRename = fs.renameSync;
  try {
    const file = path.join(dir, 'koy.json');
    const store = new Store(file, config);
    store.load();
    store.state.name = 'Kilitli Köy';

    fs.renameSync = () => {
      const err = new Error('operation not permitted');
      err.code = 'EPERM';
      throw err;
    };
    store.saveNow();

    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(saved.name, 'Kilitli Köy');
  } finally {
    fs.renameSync = origRename;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
