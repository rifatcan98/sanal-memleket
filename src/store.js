'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { migrate } = require('./village');

/**
 * Köy durumunu JSON dosyasında saklar. Yazma işlemi önce geçici dosyaya
 * yapılır, sonra yeniden adlandırılır; yayın sırasında elektrik gitse bile
 * dosya yarım kalmaz. Her gün bir yedek alınır.
 */
class Store {
  constructor(filePath, config, { debounceMs = 1000 } = {}) {
    this.filePath = filePath;
    this.config = config;
    this.debounceMs = debounceMs;
    this.timer = null;
    this.state = null;
  }

  load() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    let saved = null;
    if (fs.existsSync(this.filePath)) {
      try {
        saved = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      } catch (err) {
        const broken = `${this.filePath}.bozuk-${Date.now()}`;
        fs.copyFileSync(this.filePath, broken);
        console.error(`[kayıt] Kayıt dosyası okunamadı, ${broken} olarak saklandı:`, err.message);
      }
    }
    this.state = migrate(saved, this.config);
    return this.state;
  }

  scheduleSave() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.saveNow();
    }, this.debounceMs);
  }

  saveNow() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2));
    fs.renameSync(tmp, this.filePath);
    this.dailyBackup();
  }

  dailyBackup() {
    const day = new Date().toISOString().slice(0, 10);
    const dir = path.join(path.dirname(this.filePath), 'yedekler');
    const target = path.join(dir, `koy-${day}.json`);
    if (fs.existsSync(target)) return;
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(this.filePath, target);
  }
}

module.exports = { Store };
