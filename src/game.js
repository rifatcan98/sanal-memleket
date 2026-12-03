'use strict';

const village = require('./village');

/**
 * Oyun motoru: durum + kayıt + yayın. Kaynaklardan (TikTok, simülatör)
 * gelen olayları köye işler, sonucu overlay'lere gönderir.
 */
class Game {
  constructor({ config, store, broadcast, logger = console }) {
    this.config = config;
    this.store = store;
    this.broadcast = broadcast;
    this.logger = logger;
    this.state = store.load();
    this.timers = [];
  }

  start() {
    this.timers.push(setInterval(() => this.emit(village.tick(this.state)), 1000));
    this.timers.push(
      setInterval(() => {
        const removed = village.pruneVillagers(this.state, this.config);
        if (removed.length) this.emit([{ type: 'villagers_left', uids: removed }]);
        this.autoCloseWeek();
      }, 60 * 1000),
    );
  }

  stop() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    try {
      this.store.saveNow();
    } catch (err) {
      // Kapanışta dosya kilitliyse bir önceki kayıt diskte durur; kapanış hatasız tamamlanır.
      this.logger.error('[kayıt] Kapanışta köy kaydedilemedi, son kayıt korunuyor:', err.message);
    }
  }

  snapshot() {
    return village.snapshot(this.state, this.config);
  }

  emit(events) {
    if (!events || events.length === 0) return;
    this.store.scheduleSave();
    this.broadcast({ events, snapshot: this.snapshot() });
  }

  chat(payload) {
    this.emit(village.handleChat(this.state, this.config, payload));
  }

  like(payload) {
    this.emit(village.handleLike(this.state, this.config, payload));
  }

  gift(payload) {
    this.emit(village.handleGift(this.state, this.config, payload));
  }

  closeWeek() {
    const events = village.closeWeek(this.state);
    this.state.lastAutoClose = this.weekKey(new Date());
    this.emit(events);
    return events;
  }

  startDugun() {
    this.emit(village.startDugun(this.state, this.config));
  }

  /** Overlay'in saat, gece karanlığı ve efekt ayarlarını değiştirir. */
  setView(patch) {
    const events = village.setView(this.state, patch);
    this.emit(events);
    return this.state.view;
  }

  /** Yayıncı hediyesi: ödeme olmadan ev verir ya da evi büyütür. */
  giveHouse(payload) {
    this.emit(village.giveHouse(this.state, this.config, payload));
  }

  /** Yayıncı / panel işlemi: ödeme olmadan istenen yapıyı veya süsü kurar. */
  giveBuilding(payload) {
    this.emit(village.giveBuilding(this.state, this.config, payload));
  }

  /** Köylünün kadın/erkek modelini değiştirir. */
  setLook(payload) {
    this.emit(village.setLook(this.state, payload));
  }

  /** Evi olan izleyicinin çatı rengini değiştirir. */
  setRoofColor(payload) {
    this.emit(village.setRoofColor(this.state, payload));
  }

  /** Yayın istatistiklerini sıfırlar (yayına başlarken). */
  startSession() {
    this.emit(village.startSession(this.state));
  }

  /** Yayın sonu özetini overlay'de gösterir. */
  showSummary() {
    const summary = village.sessionSummary(this.state);
    this.emit([{ type: 'summary', summary }]);
    return summary;
  }

  hideSummary() {
    this.emit([{ type: 'summary_hide' }]);
  }

  /** Test için: hafta kapanmasını beklemeden birini muhtar yapar. */
  setMuhtar({ uid, nick }) {
    const id = String(uid || '').trim();
    if (!id) throw new Error('uid gerekli');
    const name = village.cleanName(nick || id) || id;
    this.state.muhtar = { uid: id, nick: name, week: this.state.week.number, since: Date.now() };
    this.emit([{ type: 'muhtar', uid: id, nick: name, week: this.state.week.number }]);
  }

  exportState() {
    return this.state;
  }

  reset() {
    this.state = village.createState(this.config);
    this.store.state = this.state;
    this.emit([{ type: 'reset' }]);
  }

  weekKey(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-H${week}`;
  }

  /** Ayarlarda açıksa haftayı belirtilen gün ve saatte otomatik kapatır. */
  autoCloseWeek(now = new Date()) {
    const rule = this.config.weeklyClose;
    if (!rule || !rule.enabled) return;
    if (now.getDay() !== rule.dayOfWeek || now.getHours() < rule.hour) return;
    const key = this.weekKey(now);
    if (this.state.lastAutoClose === key) return;
    this.logger.log(`[oyun] Hafta otomatik kapatılıyor (${key})`);
    this.closeWeek();
  }
}

module.exports = { Game };
