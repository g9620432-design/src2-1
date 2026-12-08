/* Захват экрана и отслеживание позиции игрока по мини-карте */
(function () {
  'use strict';

  class Tracker {
    constructor(opts) {
      this.onFix = opts.onFix || (() => {});
      this.onStatus = opts.onStatus || (() => {});
      this.debugCanvas = opts.debugCanvas || null;
      this.cfg = {};
      this.running = false;
      this.paused = false;
      this.worker = null;
      this.video = null;
      this.stream = null;
      this.mapKey = null;
      this.mapReadyKey = null;
      this.floorId = null;
      this.busy = false;
      this.reqId = 0;
      this.pendingReq = new Map();
      this.status = 'off';
      this.lastFix = null;
      this.lastScaleTry = 0;
      this.frameNo = 0;
      this.stats = { fps: 0, ms: 0 };
    }

    _setStatus(s, extra) {
      this.status = s;
      this.onStatus(s, extra || {});
    }

    _ensureWorker() {
      if (this.worker) return;
      const w = new Worker('match-worker.js');
      this.worker = w;
      w.onmessage = (ev) => { if (this.worker === w) this._onMsg(ev.data); };
      w.onerror = (e) => { console.error('worker error', e); if (this.worker === w) this._healWorker('error: ' + (e.message || '')); };
    }
    // модуль распознавания упал или завис — перезапускаем его сам, слежение продолжается с последнего места
    _healWorker(why) {
      const now = performance.now();
      this.heals = (this.heals || []).filter(t => now - t < 120000);
      if (this.heals.length >= 5) { this.busy = false; this._setStatus('error', { message: 'Модуль распознавания не отвечает — выключите и включите отслеживание' }); return; }
      this.heals.push(now);
      this.healN = (this.healN || 0) + 1;
      console.warn('tracker: restart worker (' + why + ')');
      const old = this.worker; this.worker = null;
      for (const [id, p] of this.pendingReq) if (p.w === old) { this.pendingReq.delete(id); p.reject(new Error('Модуль распознавания перезапущен')); }
      try { old && old.terminate(); } catch (e) { /* */ }
      this.busy = false; this.mapReadyKey = null; this.mapSent = false;
      const lf = this.lastFix;
      if (lf && lf.mapKey === this.mapKey && now - lf.at < 60000) this.seed = { x: lf.x, y: lf.y, floor: lf.floor, mapKey: this.mapKey, at: Date.now() };
      if (this.mapKey) this._sendMap(); else this._ensureWorker();
    }

    // отдельный поток для определения локации: слежение не останавливается, пока идёт поиск карты
    // несколько потоков — каждый ищет по своей части карт (быстрее на многоядерных процессорах)
    // каждый мир делим между потоками поровну по объёму работы — так любая группа поиска идёт параллельно
    static assign(cands, n) {
      const byW = new Map(), out = {};
      if (n <= 1 || !cands) return null;
      for (const c of cands) for (const fl of c.floors || []) {
        const w = c.w != null ? c.w : 0;
        if (!byW.has(w)) byW.set(w, []);
        byW.get(w).push({ key: c.mid + ':' + fl.id, cost: (fl.w || 1) * (fl.h || 1) / Math.pow(c.z || 1, 2) });
      }
      for (const list of byW.values()) {
        list.sort((a, b) => b.cost - a.cost || (a.key < b.key ? -1 : 1));
        const load = new Array(n).fill(0);
        for (const f of list) { let i = 0; for (let j = 1; j < n; j++) if (load[j] < load[i]) i = j; out[f.key] = i; load[i] += f.cost; }
      }
      return out;
    }
    _ensureDet(cands) {
      if (this.dworkers) return;
      const hc = navigator.hardwareConcurrency || 2;
      let ov = 0;
      try { ov = Math.min(4, Math.max(0, Math.round(+localStorage.getItem('hsr.detThreads') || 0))); } catch (e) {}
      if (!ov && this.cfg.detThreads > 0) ov = this.cfg.detThreads;
      const n = ov || (hc >= 8 ? 3 : hc >= 4 ? 2 : 1);
      this.dworkers = [];
      this.atlasParts = 0;
      for (let i = 0; i < n; i++) {
        const w = new Worker('detect-worker.js');
        w.onmessage = (ev) => { if (this.dworkers && this.dworkers.includes(w)) this._onMsg(ev.data); };
        w.onerror = (e) => { console.error('detect worker error', e); };
        w.postMessage({ type: 'init', part: { i, n, assign: Tracker.assign(cands, n) } });
        this.dworkers.push(w);
      }
    }
    resetDetector() {
      if (!this.dworkers) return;
      const W = this.dworkers;
      this.dworkers = null; this.atlas = null; this.atlasParts = 0;
      for (const [id, p] of this.pendingReq) if (W.includes(p.w)) { this.pendingReq.delete(id); p.reject(new Error('Поиск локации остановлен')); }
      for (const w of W) w.terminate();
    }
    warmDetector(cands) { this._ensureDet(cands); for (const w of this.dworkers) w.postMessage({ type: 'warm', cands }); }

    _onMsg(m) {
      if (m.type === 'atlasReady') { if (++this.atlasParts >= this.dworkers.length) { this.atlas = m; if (this.onAtlas) this.onAtlas(m); } return; }
      if (m.type === 'mapReady') {
        this.mapReadyKey = m.mapKey;
        this.loadStats = m;
        if (this.running) this._setStatus('searching');
        return;
      }
      if (m.type === 'fix') {
        this.busy = false; this.busyAt = 0;
        this.lastMsg = m;
        if (m.reason === 'loading') return;
        const still = m.ok && (m.mode === 'static' || (m.mv != null && m.mv < 0.45));
        if (!still) this.stillSince = 0; else if (!this.stillSince) this.stillSince = performance.now();
        if (m.ok) {
          if (m.scale && m.R) m.k = m.scale / m.R;
          this.lastFix = { ...m, at: performance.now() };
          this.floorId = m.floor;
          this._setStatus('tracking', { score: m.score, ms: m.ms });
        } else {
          const st = m.reason === 'flat' || m.reason === 'noarrow' ? 'hidden' : (this.lastFix && performance.now() - this.lastFix.at < 4000 ? 'unsure' : 'lost');
          this._setStatus(st, { score: m.score || 0, reason: m.reason, ms: m.ms });
        }
        this.onFix(m);
        return;
      }
      if (m.type === 'progress') { this.onStatus(this.status, { progress: m }); return; }
      const p = this.pendingReq.get(m.id);
      if (p) { this.pendingReq.delete(m.id); if (m.type === 'error') p.reject(new Error(m.message)); else p.resolve(m); }
      else if (m.type === 'error') { console.error('worker:', m.message); this.busy = false; if (m.what === 'setMap') this._setStatus('error', { message: m.message }); }
    }

    _request(msg, transfer, worker) {
      return new Promise((resolve, reject) => {
        const id = ++this.reqId;
        msg.id = id;
        const w = worker || this.worker;
        this.pendingReq.set(id, { resolve, reject, w });
        w.postMessage(msg, transfer || []);
      });
    }

    setConfig(cfg) {
      this.cfg = { ...this.cfg, ...cfg };
    }

    setMap(mapKey, floors, floorId, seed) {
      this.floorId = floorId;
      // seed — позиция, уже найденная при определении карты: слежение начнётся сразу с неё
      this.seed = seed ? { ...seed, mapKey, at: Date.now() } : null;
      if (this.mapKey === mapKey && this.mapSent) { if (seed) this.seedPos(seed.x, seed.y, seed.floor); return; }
      this.mapKey = mapKey;
      this.floorsInfo = floors;
      this.mapReadyKey = null;
      this.lastFix = null;
      this.mapSent = false;
      if (this.running) this._sendMap();
    }

    _sendMap() {
      if (!this.mapKey) return;
      this._ensureWorker();
      const seed = this.seed && this.seed.mapKey === this.mapKey && Date.now() - this.seed.at < 15000 ? this.seed : null;
      this.worker.postMessage({ type: 'setMap', mapKey: this.mapKey, floors: this.floorsInfo, floor: this.floorId, params: this._params(), seed, sentAt: performance.timeOrigin + performance.now() });
      this.mapSent = true;
      this._setStatus('loading');
    }

    setFloor(id) { this.floorId = id; }
    // стартовая точка для слежения (найдена определением локации на этой же карте)
    seedPos(x, y, floor) {
      if (!this.worker || !this.mapKey) return;
      this.floorId = floor;
      this.worker.postMessage({ type: 'seed', mapKey: this.mapKey, x, y, floor });
    }

    _geom() {
      const v = this.video;
      const c = this.cfg.calib;
      if (!v || !c || !v.videoWidth) return null;
      const vw = v.videoWidth, vh = v.videoHeight;
      let R = Math.max(10, c.r * vh), cx = c.cx * vw, cy = c.cy * vh;
      // разрешение экрана сменилось на другое соотношение сторон (16:9 → 21:9, 16:10): интерфейс игры
      // масштабируется по меньшей стороне — пересчитываем место мини-карты без новой калибровки
      if (c.aspect > 0 && Math.abs(vw / vh / c.aspect - 1) > 0.02) {
        const k = Math.min(vw / vh / 1920, 1 / 1080) / Math.min(c.aspect / 1920, 1 / 1080);
        cx = c.cx * c.aspect * vh * k; cy = c.cy * vh * k; R = Math.max(10, c.r * vh * k);
      }
      const sx = Math.max(0, Math.round(cx - R)), sy = Math.max(0, Math.round(cy - R));
      const size = Math.round(2 * R);
      if (sx + size > vw || sy + size > vh) return null;
      return { R, sx, sy, size, vw, vh };
    }

    // масштаб мини-карты свой у каждой карты: cfg.mapK (k = px мини-карты на px карты / радиус) и режим уверенности
    _k() { return this.cfg.mapK > 0 ? this.cfg.mapK : null; }
    _params(R) {
      const g = R || (this._geom() || {}).R || 95;
      const k = this._k();
      return { R: g, scale: k ? k * g : 1, minScore: this.cfg.minScore || 0.38, scaleMode: this.cfg.mapK ? (this.cfg.scaleMode || 'table') : 'loose' };
    }

    async start() {
      if (this.running) return;
      this._ensureWorker();
      this._setStatus('starting');
      const prep = await window.api.invoke('capture:prepare', this.cfg.displayId || null);
      let stream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          audio: false,
          video: { width: { ideal: prep.size.width }, height: { ideal: prep.size.height }, frameRate: { ideal: Math.max(10, Math.min(15, (this.cfg.fps || 10) + 2)), max: 15 } },
        });
      } catch (e) {
        this._setStatus('error', { message: 'Нет доступа к захвату экрана: ' + e.message });
        throw e;
      }
      this.stream = stream;
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.srcObject = stream;
      await v.play();
      this.video = v;
      // время захвата каждого кадра видео: скорость персонажа считается по настоящим интервалам между кадрами
      this.vfAt = 0; this.vfN = 0; this.vfSeen = 0;
      if (v.requestVideoFrameCallback) {
        const onVF = (now, md) => {
          if (this.video !== v) return;
          const ct = md && md.captureTime, pt = md && md.presentationTime;
          const t = ct > 0 && now - ct >= 0 && now - ct < 500 ? ct : (pt > 0 && now - pt >= 0 && now - pt < 500 ? pt : now);
          this.vfAt = t; this.vfN++; this.vfSeen = performance.now();
          v.requestVideoFrameCallback(onVF);
        };
        v.requestVideoFrameCallback(onVF);
      }
      this.running = true; this.capStartAt = performance.now();
      if (!this.mapSent) this._sendMap();
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if (!this.running || this.stream !== stream) return;
        // захват прервался (смена разрешения, отключение монитора) — пробуем перезапустить сами
        this._restartCapture('ended').then((ok) => { if (!ok && this.running) { this.stop(); this._setStatus('error', { message: 'Захват экрана остановлен системой' }); } });
      });
      this._setStatus(this.mapReadyKey === this.mapKey ? 'searching' : 'loading');
      this._loop();
    }

    // кадры перестали приходить или сменился размер картинки — перезапуск захвата / уведомление
    _watchCapture() {
      const v = this.video;
      if (!this.running || this.restartingCap || !v || !v.videoWidth) return;
      const now = performance.now();
      if (!this.vDims || v.videoWidth !== this.vDims.w || v.videoHeight !== this.vDims.h) {
        const first = !this.vDims;
        this.vDims = { w: v.videoWidth, h: v.videoHeight };
        if (this.onVideoSize) try { this.onVideoSize(this.vDims, first); } catch (e) { console.error(e); }
      }
      if (this.paused) { this.pausedAt = now; return; }
      if (this.vfSeen && now - Math.max(this.vfSeen, this.capStartAt || 0, this.pausedAt || 0) > 10000) this._restartCapture('stall');
    }
    async _restartCapture(why) {
      const now = performance.now();
      this.capRestarts = (this.capRestarts || []).filter(t => now - t < 600000);
      if (this.restartingCap || this.capRestarts.length >= 3) return false;
      this.capRestarts.push(now);
      this.restartingCap = true;
      console.warn('tracker: restart capture (' + why + ')');
      try {
        clearTimeout(this.timer);
        const st = this.stream; this.stream = null;
        if (st) st.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* */ } });
        if (this.video) { this.video.srcObject = null; this.video = null; }
        this.running = false; this.busy = false; this.busyAt = 0;
        this._setStatus('starting');
        await new Promise(r => setTimeout(r, 700));
        await this.start();
        this.capRestartN = (this.capRestartN || 0) + 1;
        return true;
      } catch (e) { return false; }
      finally { this.restartingCap = false; }
    }

    stop() {
      this.running = false;
      clearTimeout(this.timer);
      if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
      if (this.video) { this.video.srcObject = null; this.video = null; }
      this.busy = false;
      this.lastFix = null;
      if (this.worker) this.worker.postMessage({ type: 'reset' });
      this._setStatus('off');
    }

    // частота кадров сама подстраивается: идёт — часто (cfg.fps), стоит — реже, мини-карты нет (меню, бой) — ещё реже
    _interval() {
      const base = 1000 / Math.max(1, Math.min(15, this.cfg.fps || 10)), m = this.lastMsg, now = performance.now();
      if (!m || this.detecting) return base;
      if (m.reason === 'flat' || m.reason === 'noarrow') return Math.max(base, 350);
      if (m.ok && this.stillSince && now - this.stillSince > 700) return Math.max(base, 300);
      return base;
    }
    _loop() {
      if (!this.running) return;
      const interval = this._interval();
      this.timer = setTimeout(() => this._loop(), interval);
      this._tick().catch(e => { this.busy = false; console.error(e); });
    }

    async _grab() {
      const g = this._geom();
      if (!g) return null;
      const bmp = await createImageBitmap(this.video, g.sx, g.sy, g.size, g.size);
      if (this.debugCanvas && this.cfg.debug) {
        const c = this.debugCanvas, ctx = c.getContext('2d');
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        ctx.strokeStyle = 'rgba(255,200,80,.9)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(c.width / 2, c.height / 2, c.width / 2 * 0.9, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(c.width / 2, c.height / 2, c.width / 2 * 0.17, 0, Math.PI * 2); ctx.stroke();
      }
      return { bmp, g };
    }

    async _tick() {
      // кадр обрабатывается подозрительно долго — модуль распознавания завис
      // (во время слежения кадр — миллисекунды; полный поиск по карте на слабом ПК бывает долгим — ему даём больше времени)
      if (this.busy && this.busyAt && !this.scaling) {
        if (performance.now() - this.busyAt > (this.busyTrack ? 4000 : 25000)) { this._healWorker('hang'); return; }
      }
      this._watchCapture();
      if (this.busy || this.detecting || this.paused || !this.video) return;
      if (!this.cfg.calib) { this._setStatus('nocalib'); return; }
      if (!this.mapKey || this.mapReadyKey !== this.mapKey) { this._setStatus('loading'); return; }
      if (!this._k()) {
        // масштаб ещё не известен — периодически пробуем подобрать автоматически
        if (performance.now() - this.lastScaleTry > 7000) {
          this.lastScaleTry = performance.now();
          this._setStatus('noscale', { trying: true });
          this.findScale(true).catch(() => {});
        } else if (this.status !== 'noscale') this._setStatus('noscale', {});
        return;
      }
      // новых кадров с прошлого раза нет — тот же кадр не обрабатываем (если сведения о кадрах приходят)
      const vfLive = this.vfSeen && performance.now() - this.vfSeen < 400;
      if (vfLive && this.vfN === this.lastVfN) { clearTimeout(this.timer); this.timer = setTimeout(() => this._loop(), 15); return; }
      const vfN = this.vfN, vfAt = this.vfAt;
      const shot = await this._grab();
      if (!shot) { this._setStatus('error', { message: 'Область мини-карты вне кадра — перенастройте калибровку' }); return; }
      this.busy = true; this.busyAt = performance.now();
      this.busyTrack = !!(this.lastFix && this.busyAt - this.lastFix.at < 3000); // шло слежение — ответ должен прийти быстро
      this.frameNo++;
      this.lastVfN = vfN;
      const tCap = vfLive && vfAt ? Math.round(Date.now() - (performance.now() - vfAt)) : Date.now();
      // поиск по всей карте делает определение локации (быстрее и сразу по всем картам),
      // здесь — слежение рядом с последней/стартовой точкой (без атласа — старый полный поиск)
      const noGlobal = !!(this.atlas && this.atlas.n > 0);
      this.worker.postMessage({
        type: 'frame', bitmap: shot.bmp, t: tCap, mapKey: this.mapKey, floor: this.floorId,
        autoFloor: this.cfg.autoFloor !== false, params: this._params(shot.g.R), noGlobal, gate: !!this.cfg.arrowGate,
      }, [shot.bmp]);
    }

    async findScale(auto) {
      if (!this.video) throw new Error('Трекинг не запущен');
      if (!this.mapKey || this.mapReadyKey !== this.mapKey) throw new Error('Карта ещё загружается');
      const shot = await this._grab();
      if (!shot) throw new Error('Мини-карта не настроена');
      this.busy = true; this.scaling = true;
      try {
        const k0 = this._k();
        const r = await this._request({ type: 'findScale', bitmap: shot.bmp, floor: this.floorId, allFloors: !auto, params: { R: shot.g.R, scale: k0 ? k0 * shot.g.R : 1, minScore: this.cfg.minScore || 0.38 } }, [shot.bmp]);
        const k = r.accepted ? r.best.s / shot.g.R : null;
        return { ok: !!r.accepted, k, score: r.best ? r.best.score : 0, margin: r.best ? r.best.margin : 0, auto: !!auto };
      } finally { this.busy = false; this.scaling = false; }
    }

    // определение локации по текущему кадру: cands — карты с группами приоритета (0 — текущая и недавние)
    // группы проверяются по очереди (сначала вероятные карты); каждая — сразу во всех потоках
    async detectMap(cands, opts) {
      if (!this.video) throw new Error('Отслеживание позиции выключено');
      const shot = await this._grab();
      if (!shot) throw new Error('Мини-карта не настроена');
      this._ensureDet(cands);
      const o = opts || {}, W = this.dworkers;
      const bms = [shot.bmp];
      for (let i = 1; i < W.length; i++) bms.push(await createImageBitmap(shot.bmp));
      const fid = (this.fidSeq = (this.fidSeq || 0) + 1);
      const groups = [...new Set(cands.map(c => c.group || 0))].sort((a, b) => a - b);
      const t0 = performance.now();
      const all = [];
      let scanned = 0, sd = null, reason = null, early = false;
      const prof = [];
      try {
        for (let gi = 0; gi < groups.length; gi++) {
          const cs = cands.filter(c => (c.group || 0) === groups[gi]);
          const rs = await Promise.all(W.map((w, i) => this._request({ type: 'detect', fid, bitmap: gi === 0 ? bms[i] : null, cands: cs }, gi === 0 ? [bms[i]] : [], w)));
          for (const r of rs) { all.push(...r.all); scanned += r.scanned; if (r.sd != null) sd = r.sd; if (r.reason) reason = r.reason; if (r.prof) prof.push([groups[gi], r.ms, r.prof.scr, r.prof.q, r.prof.f, r.prof.v, r.prof.vn, r.ver]); }
          if (reason === 'flat') break;
          const d = Tracker.decide(all);
          if (o.early && d.top && d.top.score >= o.early.score && d.margin >= o.early.margin) { early = true; break; }
        }
      } finally { for (const w of W) w.postMessage({ type: 'drop', fid }); }
      const d = Tracker.decide(all);
      return { ...d, ms: Math.round(performance.now() - t0), scanned, sd, reason, early, threads: W.length, prof };
    }
    // лучший кандидат и отрыв от лучшего «другого» (другая карта или то же место далеко)
    static decide(all) {
      if (!all.length) return { top: null, second: null, margin: 0, results: [] };
      const s = all.slice().sort((a, b) => b.score - a.score);
      const top = s[0], tol = top.D0 * 0.35;
      const second = s.find(r => r.mid !== top.mid || Math.hypot(r.x - top.x, r.y - top.y) > tol) || null;
      return { top, second, margin: top.score - (second ? second.score : 0), results: s.slice(0, 8) };
    }

    // Диагностика: серия кадров мини-карты + результаты распознавания (для отправки автору)
    async recordDiag(n, interval, onStep) {
      if (!this.video) throw new Error('Сначала включите отслеживание позиции');
      const frames = [], fixes = [];
      for (let i = 0; i < (n || 15); i++) {
        const g = this._geom();
        if (!g) throw new Error('Мини-карта не настроена');
        const pad = Math.round(g.R * 0.25);
        const sx = Math.max(0, g.sx - pad), sy = Math.max(0, g.sy - pad);
        const w = Math.min(g.vw - sx, g.size + 2 * pad), h = Math.min(g.vh - sy, g.size + 2 * pad);
        const bmp = await createImageBitmap(this.video, sx, sy, w, h);
        const cv = new OffscreenCanvas(w, h);
        cv.getContext('2d').drawImage(bmp, 0, 0); bmp.close && bmp.close();
        const blob = await cv.convertToBlob({ type: 'image/png' });
        frames.push(await blob.arrayBuffer());
        const m = this.lastMsg || {};
        fixes.push({ i, t: Date.now(), crop: { sx, sy, w, h, R: g.R, vw: g.vw, vh: g.vh }, fix: { ok: m.ok, reason: m.reason, mode: m.mode, x: m.x, y: m.y, floor: m.floor, score: m.score, margin: m.margin, scale: m.scale, k: m.k, heading: m.heading, ms: m.ms, mapKey: m.mapKey } });
        if (onStep) onStep(i + 1);
        await new Promise(r => setTimeout(r, interval || 400));
      }
      return { frames, fixes, status: this.status, cfg: { ...this.cfg, calib: this.cfg.calib }, params: this._params() };
    }

    // насколько чётко виден край круга мини-карты в настроенном месте (низко — круг сместился)
    async ringCheck() {
      const g = this._geom();
      if (!g || !self.HSRRing) return null;
      const pad = Math.round(g.R * 0.3), x0 = Math.max(0, g.sx - pad), y0 = Math.max(0, g.sy - pad);
      const w = Math.min(g.vw - x0, g.size + 2 * pad), h = Math.min(g.vh - y0, g.size + 2 * pad);
      const bmp = await createImageBitmap(this.video, x0, y0, w, h);
      const cv = new OffscreenCanvas(w, h), ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0); bmp.close && bmp.close();
      const d = ctx.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
      for (let i = 0, j = 0; i < L.length; i++, j += 4) L[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
      const im = { L, w, h }, cx = g.sx + g.R - x0, cy = g.sy + g.R - y0;
      let best = 0;
      for (const dr of [-2, 0, 2]) for (const dx of [-1.5, 0, 1.5]) for (const dy of [-1.5, 0, 1.5]) best = Math.max(best, self.HSRRing.ringScore(im, cx + dx, cy + dy, g.R + dr));
      return +best.toFixed(1);
    }

    fresh(maxAgeMs) {
      return this.lastFix && (performance.now() - this.lastFix.at) < (maxAgeMs || 1500) && this.lastFix.mapKey === this.mapKey;
    }
  }

  window.Tracker = Tracker;
})();
