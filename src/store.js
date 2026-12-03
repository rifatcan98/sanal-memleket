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
      try {
        this.saveNow();
      } catch (err) {
        console.error('[kayıt] Köy kaydedilemedi:', err.message);
      }
    }, this.debounceMs);
  }

  saveNow() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2));
    this.replaceFile(tmp, this.filePath);
    this.dailyBackup();
  }

  /**
   * Windows'ta antivirüs ya da eşitleme araçları hedef dosyayı anlık kilitleyebilir;
   * yeniden adlandırma EPERM/EACCES/EBUSY verirse kısa süre tekrar dener, yine olmazsa kopyalar.
   */
  replaceFile(tmp, target) {
    let lastErr = null;
    for (let i = 0; i < 3; i++) {
      try {
        fs.renameSync(tmp, target);
        return;
      } catch (err) {
        lastErr = err;
        if (!['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) throw err;
      }
    }
    try {
      fs.copyFileSync(tmp, target);
      try {
        fs.unlinkSync(tmp);
      } catch {
        /* geçici dosya sonraki kayıtta üzerine yazılır */
      }
    } catch {
      throw lastErr;
    }
  }

  dailyBackup() {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const day = new Date().toISOString().slice(0, 10);
      const dir = path.join(path.dirname(this.filePath), 'yedekler');
      const target = path.join(dir, `koy-${day}.json`);
      if (fs.existsSync(target)) return;
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(this.filePath, target);
    } catch (err) {
      console.error('[kayıt] Günlük yedek alınamadı:', err.message);
    }
  }
}

module.exports = { Store };
