'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { migrate } = require('./village');

/**
 * Köy durumunu JSON dosyasında saklar. Yazma işlemi önce geçici dosyaya
 * yapılır, sonra yeniden adlandırılır; yayın sırasında elektrik gitse bile
 * dosya yarım kalmaz. Her gün bir yedek alınır.
 */
/** Kilitli dosyada yeniden adlandırma denemeleri arasındaki bekleme (ms). Toplam en fazla 350 ms. */
const RETRY_DELAYS_MS = [50, 100, 200];
const LOCK_CODES = ['EPERM', 'EACCES', 'EBUSY'];

/** Eşzamanlı kısa bekleme: kayıt eşzamanlı yapıldığı için olay döngüsü dışında beklemek gerekir. */
function sleepSync(ms) {
  if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

class Store {
  constructor(filePath, config, { debounceMs = 1000, retryDelaysMs = RETRY_DELAYS_MS } = {}) {
    this.filePath = filePath;
    this.config = config;
    this.debounceMs = debounceMs;
    this.retryDelaysMs = retryDelaysMs;
    this.timer = null;
    this.state = null;
  }

  load() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    let state = null;
    if (fs.existsSync(this.filePath)) {
      try {
        state = migrate(JSON.parse(fs.readFileSync(this.filePath, 'utf8')), this.config);
      } catch (err) {
        const broken = `${this.filePath}.bozuk-${Date.now()}`;
        try {
          fs.copyFileSync(this.filePath, broken);
          console.error(`[kayıt] Kayıt dosyası okunamadı, ${broken} olarak saklandı:`, err.message);
        } catch {
          console.error('[kayıt] Kayıt dosyası okunamadı:', err.message);
        }
        state = this.loadLatestBackup();
      }
    }
    this.state = state || migrate(null, this.config);
    return this.state;
  }

  /** Günlük yedeklerin klasörü ve bu kayıt dosyasına ait yedeklerin adı (koy.json → koy-2026-12-14.json). */
  backupDir() {
    return path.join(path.dirname(this.filePath), 'yedekler');
  }

  backupPrefix() {
    return `${path.basename(this.filePath, path.extname(this.filePath))}-`;
  }

  /** Ana kayıt bozuksa en yeni sağlam günlük yedeği açar (yoksa null). */
  loadLatestBackup() {
    const dir = this.backupDir();
    const prefix = this.backupPrefix();
    let files = [];
    try {
      files = fs.readdirSync(dir).filter((f) => f.startsWith(prefix) && /^\d{4}-\d{2}-\d{2}\.json$/.test(f.slice(prefix.length)));
    } catch {
      return null;
    }
    for (const f of files.sort().reverse()) {
      try {
        const state = migrate(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), this.config);
        console.error(`[kayıt] Köy en son sağlam yedekten açıldı: yedekler/${f}`);
        return state;
      } catch {
        /* bu yedek de bozuk; bir öncekine bak */
      }
    }
    return null;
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
   * Windows'ta antivirüs ya da eşitleme araçları hedef dosyayı anlık kilitleyebilir.
   * Yeniden adlandırma EPERM/EACCES/EBUSY verirse artan aralıklarla (50, 100, 200 ms) tekrar
   * dener; yine olmazsa geçici dosyayı hedefin üzerine kopyalar.
   */
  replaceFile(tmp, target) {
    let lastErr = null;
    const delays = this.retryDelaysMs || [];
    for (let i = 0; i <= delays.length; i++) {
      try {
        fs.renameSync(tmp, target);
        return;
      } catch (err) {
        lastErr = err;
        if (!LOCK_CODES.includes(err.code)) throw err;
        if (i < delays.length) sleepSync(delays[i]);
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
      const dir = this.backupDir();
      // Yedek, açılan dosyanın adıyla alınır: gelistirme.json'un yedeği koy.json'unkini ezmez.
      const target = path.join(dir, `${this.backupPrefix()}${day}.json`);
      if (fs.existsSync(target)) return;
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(this.filePath, target);
    } catch (err) {
      console.error('[kayıt] Günlük yedek alınamadı:', err.message);
    }
  }
}

module.exports = { Store };
