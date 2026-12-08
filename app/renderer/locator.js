/* Определение позиции игрока по мини-карте. Не зависит от окружения:
   получает уже подготовленные полутоновые изображения этажей и кадр мини-карты. */
(function (root) {
  'use strict';
  const MC = (typeof module !== 'undefined' && module.exports) ? require('./match-core.js') : root.MatchCore;

  const TL = 84;      // диаметр шаблона на «точном» уровне, px
  const COARSE = 2;   // во сколько раз грубый уровень мельче точного
  const BASE_MAX = 3072; // макс. сторона базового изображения карты

  function baseFactor(w, h) { return Math.min(1, BASE_MAX / Math.max(w, h)); }

  class Locator {
    constructor(opts) {
      this.scale = opts && opts.scale || 1;      // px мини-карты на px карты (полное разрешение)
      this.R = opts && opts.R || 95;              // радиус мини-карты в px кадра
      this.minScore = opts && opts.minScore || 0.38;
      this.innerFrac = 0.17;  // центр (стрелка игрока) исключается
      this.outerFrac = 0.90;  // кольцо-рамка мини-карты исключается
      this.useMask = true;    // исключать цветные иконки/стрелку/метки заданий
      this.adj = 1;           // уточнённая поправка масштаба (масштаб мини-карты разный на разных картах)
      this.scaleMode = opts && opts.scaleMode || 'fixed'; // fixed — масштаб известен; table — примерно (±10%)
      this.floors = [];       // {id, w, h, fB, base(Float32), bw, bh, L, C}
      this.last = null;       // {x, y, floor, t}
      this.frame = 0;
      this._factors();
    }
    _factors() {
      const D = 2 * this.R / this.scale; // диаметр области мини-карты в px карты
      this.fL = Math.min(1, TL / D);
      this.fC = this.fL / COARSE;
    }
    setParams(p) {
      let changed = false;
      if (p.scale && Math.abs(p.scale - this.scale) > 1e-6) { this.scale = p.scale; changed = true; }
      if (p.R && Math.abs(p.R - this.R) > 1e-6) { this.R = p.R; changed = true; }
      if (p.minScore) this.minScore = p.minScore;
      if (p.scaleMode) this.scaleMode = p.scaleMode;
      if (changed) { this.adj = 1; this._factors(); for (const f of this.floors) this._levels(f); this.last = null; }
    }
    // текущий масштаб с учётом уточнения
    effScale() { return this.scale * this.adj; }
    _rebase() {
      // поправка ушла далеко от масштаба, под который построены уровни карты — перестраиваем
      if (Math.abs(Math.log(this.adj)) < 0.12) return;
      this.scale *= this.adj; this.adj = 1;
      this._factors(); for (const f of this.floors) this._levels(f);
    }
    // floor: {id, w, h, base: Float32Array полутон, bw, bh}
    addFloor(f) { this._levels(f); this.floors.push(f); }
    setFloors(floors) {
      this.floors = floors;
      this.adj = 1;
      for (const f of floors) this._levels(f);
      this.last = null; this.avg = null; this.weakN = 0; this.vel = null; this.lastOk = null; this.regAt = 0;
    }
    _level(f, fac) {
      const k = Math.min(1, fac / (f.bw / f.w));
      const lw = Math.max(8, Math.round(f.bw * k)), lh = Math.max(8, Math.round(f.bh * k));
      const g = (lw === f.bw && lh === f.bh) ? f.base : MC.resizeGray(f.base, f.bw, f.bh, lw, lh);
      const feat = MC.features(g, lw, lh, 1);
      const m = MC.prepMap(feat, lw, lh);
      m.sx = lw / f.w; m.sy = lh / f.h; // масштаб уровня относительно полного разрешения
      return m;
    }
    _levels(f) {
      f.L = this._level(f, this.fL);
      f.C = this._level(f, this.fC);
    }
    // mini: {gray Float32Array, w, h} — квадрат 2R x 2R вокруг центра мини-карты
    // подготовка кадра: маска иконок и «закрашенный» полутон (один раз на кадр)
    _prep(mini) {
      if (mini._prepared) return;
      mini._prepared = true;
      if (this.useMask && mini.rgba && !mini.mask) {
        const m = MC.hudMask(mini.rgba, mini.w, mini.h, mini.ch || 4);
        // за краем мини-карты (углы квадрата — сцена игры) маска не нужна: в сравнение эти пиксели не входят
        const w = mini.w, h = mini.h, cx = (w - 1) / 2, cy = (h - 1) / 2, rr = Math.min(w, h) / 2 * 0.96, r2 = rr * rr;
        let c = 0;
        for (let y = 0; y < h; y++) { const dy2 = (y - cy) * (y - cy); for (let x = 0; x < w; x++) { const i = y * w + x; if (!m[i]) continue; if ((x - cx) * (x - cx) + dy2 > r2) m[i] = 0; else c++; } }
        if (c > 0 && c < m.length * 0.5) { mini.mask = m; mini.grayI = MC.inpaint(mini.gray, m, mini.w, mini.h); }
      }
    }
    _templates(mini, map, mult) {
      this._prep(mini);
      const D = Math.max(12, Math.round(2 * this.R / (this.scale * this.adj * (mult || 1)) * map.sx));
      const g = MC.resizeGray(mini.grayI || mini.gray, mini.w, mini.h, D, D);
      const feat = MC.features(g, D, D, 1);
      const skip = mini.mask ? MC.resizeMask(mini.mask, mini.w, mini.h, D, D, 0.2) : null;
      return { D, feat, skip };
    }
    _tmplL(mini, map, mult) {
      const { D, feat, skip } = this._templates(mini, map, mult);
      const t = MC.makeTemplate(feat, D, D, { rOuter: D / 2 * this.outerFrac, rInner: D / 2 * this.innerFrac, skip });
      t.D = D;
      return t;
    }
    _tmplC(mini, map, mult) {
      const { D, feat, skip } = this._templates(mini, map, mult);
      const side = Math.max(6, Math.floor(D * this.outerFrac / Math.SQRT2));
      const o = Math.floor((D - side) / 2);
      const sq = new Float32Array(side * side);
      let sk = null;
      if (skip) sk = new Uint8Array(side * side);
      for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { sq[y * side + x] = feat[(y + o) * D + x + o]; if (sk) sk[y * side + x] = skip[(y + o) * D + x + o]; }
      const t = MC.makeTemplate(sq, side, side, { square: true, skip: sk });
      t.D = D; t.o = o; t.side = side;
      return t;
    }
    // локальный поиск вокруг точки (px полного разрешения) на этаже
    // широкое окно — сначала грубо (через позицию), затем точно вокруг двух лучших мест: в 3–4 раза быстрее
    _local(floor, tL, cx, cy, rad) {
      const m = floor.L;
      const px = cx * m.sx - tL.w / 2, py = cy * m.sy - tL.h / 2;
      const X0 = Math.round(px - rad), Y0 = Math.round(py - rad), X1 = Math.round(px + rad), Y1 = Math.round(py + rad);
      let res, gx0, gy0, gx1, gy1;
      if (rad >= 8 && this.c2f !== false) {
        const g = MC.searchMasked(m, tL, X0, Y0, X1, Y1, 2);
        if (!g) return null;
        gx0 = g.x0; gy0 = g.y0; gx1 = g.x0 + g.sw - 1; gy1 = g.y0 + g.sh - 1;
        const pk = MC.topPeaks(g.scores, g.sw, g.sh, 2, 3);
        if (!pk.length) pk.push({ x: g.x - g.x0, y: g.y - g.y0 });
        for (const p of pk) {
          let bx = p.x + g.x0, by = p.y + g.y0, r = null;
          // уточнение 5×5; лучшее на краю окна — сдвигаем окно (не дальше границ общего окна)
          for (let it = 0; it < 3; it++) {
            r = MC.searchMasked(m, tL, Math.max(gx0, bx - 2), Math.max(gy0, by - 2), Math.min(gx1, bx + 2), Math.min(gy1, by + 2));
            if (!r) break;
            const inX = r.x > r.x0 || r.x <= gx0, inX2 = r.x < r.x0 + r.sw - 1 || r.x >= gx1;
            const inY = r.y > r.y0 || r.y <= gy0, inY2 = r.y < r.y0 + r.sh - 1 || r.y >= gy1;
            if (inX && inX2 && inY && inY2) break;
            bx = r.x; by = r.y;
          }
          if (r && (!res || r.best > res.best)) res = r;
        }
        if (!res) return null;
      } else {
        res = MC.searchMasked(m, tL, X0, Y0, X1, Y1);
        if (!res) return null;
        gx0 = res.x0; gy0 = res.y0; gx1 = res.x0 + res.sw - 1; gy1 = res.y0 + res.sh - 1;
      }
      const sp = MC.subpixel(res);
      const edge = (res.x <= gx0 || res.y <= gy0 || res.x >= gx1 || res.y >= gy1);
      return { score: res.best, x: (sp.x + tL.w / 2) / m.sx, y: (sp.y + tL.h / 2) / m.sy, edge, res };
    }
    // поиск в области вокруг точки (персонаж потерян на время боя, диалога, катсцены — он где-то рядом):
    // грубый уровень карты, затем точная проверка лучших мест. radL — радиус в px точного уровня
    _regional(mini, c, radL) {
      const floor = this.floors.find(f => f.id === c.floor);
      if (!floor) return [];
      const m = floor.C, tc = this._tmplL(mini, m);
      if (tc.norm < 1e-3) return [];
      const radC = Math.ceil(radL / COARSE);
      const px = c.x * m.sx - tc.w / 2, py = c.y * m.sy - tc.h / 2;
      const g = MC.searchMasked(m, tc, Math.round(px - radC), Math.round(py - radC), Math.round(px + radC), Math.round(py + radC), 2);
      if (!g) return [];
      const peaks = MC.topPeaks(g.scores, g.sw, g.sh, 5, Math.max(3, tc.w >> 2));
      const tL = this._tmplL(mini, floor.L), out = [];
      for (const p of peaks) {
        const cx = (p.x + g.x0 + tc.w / 2) / m.sx, cy = (p.y + g.y0 + tc.h / 2) / m.sy;
        const r = this._local(floor, tL, cx, cy, COARSE * 2 + 2);
        if (r) out.push({ floor: floor.id, score: r.score, x: r.x, y: r.y });
      }
      out.sort((a, b) => b.score - a.score);
      return out;
    }
    // множители масштаба для глобального поиска
    _mults() {
      if (this.mults) return this.mults;
      return this.scaleMode === 'table' ? [0.9, 1, 1.11] : (this.scaleMode === 'loose' ? [0.84, 0.92, 1, 1.09, 1.19] : [1]);
    }
    _globalPass(mini, floorsOrder, mults, np, cands) {
      for (const floor of floorsOrder) {
        for (const mult of mults) {
          const tC = this._tmplC(mini, floor.C, mult);
          if (tC.norm < 1e-3) continue;
          const full = MC.searchSquareFull(floor.C, tC, this.coarseStep || 2);
          if (!full) continue;
          const peaks = MC.topPeaks(full.scores, full.sw, full.sh, np, Math.max(2, tC.side >> 1));
          const tL = this._tmplL(mini, floor.L, mult);
          for (const p of peaks) {
            // центр в px полного разрешения
            const cx = (p.x + tC.side / 2 + 0) / floor.C.sx;
            const cy = (p.y + tC.side / 2 + 0) / floor.C.sy;
            const r = this._local(floor, tL, cx, cy, Math.ceil(COARSE * 1.5) + 2);
            if (r) cands.push({ floor: floor.id, score: r.score, x: r.x, y: r.y, coarse: p.s, mult });
          }
        }
      }
      cands.sort((a, b) => b.score - a.score);
      // одно и то же место на разных масштабах — оставляем лучший вариант
      const out = [];
      const tol = 2 * this.R / this.effScale() * 0.12;
      for (const c of cands) {
        if (out.some(o => o.floor === c.floor && Math.hypot(o.x - c.x, o.y - c.y) < tol)) continue;
        out.push(c);
      }
      return out;
    }
    _global(mini, floorsOrder, mults) {
      mults = mults || this._mults();
      if (mults.length < 2) return this._globalPass(mini, floorsOrder, mults, 6, []);
      // сначала основной масштаб; остальные множители — только если ответ неуверенный
      const cands = [];
      const first = this._globalPass(mini, floorsOrder, [1], 5, cands);
      const best = first[0];
      if (best && best.score >= this.minScore + 0.18) {
        const distTh = 2 * this.R / this.effScale() * 0.35;
        const other = first.find(o => o.floor !== best.floor || Math.hypot(o.x - best.x, o.y - best.y) > distTh);
        if (best.score - (other ? other.score : 0) >= 0.16) return first;
      }
      return this._globalPass(mini, floorsOrder, mults.filter(m => m !== 1), 4, cands);
    }
    // точная подстройка масштаба в найденной точке (после глобального поиска)
    _refineScale(mini, floorId, x, y, mult) {
      const floor = this.floors.find(f => f.id === floorId); if (!floor) return null;
      let best = null;
      const steps = mult !== 1 ? [-0.06, -0.03, 0, 0.03, 0.06] : [-0.03, 0, 0.03];
      for (const d of steps) {
        const m = mult * (1 + d);
        const tL = this._tmplL(mini, floor.L, m);
        const r = this._local(floor, tL, x, y, 4);
        if (r && (!best || r.score > best.score)) best = { ...r, mult: m };
      }
      return best;
    }
    // Основной вызов: возвращает {ok, x, y, floor, score, mode, margin}
    // принять найденный глобальным поиском масштаб и уточнить его
    _acceptScale(mini, best) {
      let x = best.x, y = best.y, score = best.score;
      const rf = (best.mult && best.mult !== 1) || this.scaleMode !== 'fixed' ? this._refineScale(mini, best.floor, x, y, best.mult || 1) : null;
      if (rf && rf.score >= score - 0.01) { this.adj *= rf.mult; x = rf.x; y = rf.y; score = Math.max(score, rf.score); this._rebase(); }
      else if (best.mult && best.mult !== 1) { this.adj *= best.mult; this._rebase(); }
      return { x, y, score };
    }
    locate(mini, opts) {
      const r = this._locate(mini, opts);
      if (r.ok) this.lastOk = { x: r.x, y: r.y, floor: r.floor, t: (opts && opts.t) || Date.now() };
      if (r.ok && mini.rgba && this.heading !== false) {
        try { const hd = arrowHeading(mini.rgba, mini.w, mini.h, mini.ch || 4); if (hd) { r.heading = hd.deg; r.headingQ = hd.iou; } } catch (e) { /* без направления */ }
      }
      return r;
    }
    _locate(mini, opts) {
      opts = opts || {};
      this.frame++;
      if (!this.floors.length) return { ok: false, reason: 'nomap' };
      // проверка «пустого» кадра (мини-карта не видна: меню, бой, загрузка)
      let mean = 0, sd = 0;
      const g = mini.gray, n = g.length;
      for (let i = 0; i < n; i += 7) mean += g[i];
      mean /= Math.ceil(n / 7);
      for (let i = 0; i < n; i += 7) sd += (g[i] - mean) * (g[i] - mean);
      sd = Math.sqrt(sd / Math.ceil(n / 7));
      if (sd < 3) return { ok: false, reason: 'flat', score: 0 };

      const now = opts.t || Date.now();
      const preferFloor = opts.floor != null ? opts.floor : (this.last && this.last.floor);
      const floorsOrder = this.floors.slice().sort((a, b) => (b.id === preferFloor) - (a.id === preferFloor));
      if (this.last && now - this.last.t < 3000 && !opts.forceGlobal) {
        const floor = this.floors.find(f => f.id === this.last.floor) || floorsOrder[0];
        const tL = this._tmplL(mini, floor.L);
        // стартовая точка от определения локации могла немного устареть (персонаж шёл) — ищем шире
        // обычно ищем в небольшом окне вокруг точки, куда персонаж должен был дойти (по скорости) — в 3 раза быстрее;
        // если там не нашлось уверенно — прежнее широкое окно вокруг последней точки
        const dt = Math.max(0, now - this.last.t), sx = floor.L.sx;
        let r = null, wide = this.last.seed;
        if (!wide) {
          let px = this.last.x, py = this.last.y;
          const v = this.vel && this.vel.floor === floor.id && dt < 1500 ? this.vel : null;
          if (v) {
            const cap = this.R / this.effScale() * 0.5;
            let ox = v.x * dt, oy = v.y * dt; const l = Math.hypot(ox, oy);
            if (l > cap) { ox *= cap / l; oy *= cap / l; }
            px += ox; py += oy;
          }
          // окно: ~12 м/с бега за прошедшее время (на сжатом уровне карты), не меньше 7 px
          const rad = Math.max(7, Math.min(14, Math.round(4 + 0.0168 * dt * (v ? 0.6 : 1))));
          r = this._local(floor, tL, px, py, rad);
          const good = r && !r.edge && r.score >= this.minScore && r.score >= (this.avg || 0) - 0.12;
          if (!good && rad < 14) wide = true;
        }
        if (wide) {
          const r0 = this._local(floor, tL, this.last.x, this.last.y, this.last.seed ? 36 : 14);
          if (r0 && (!r || r0.score > r.score)) r = r0;
        }
        if (r && r.edge && r.score >= this.minScore * 0.8) {
          const r2 = this._local(floor, tL, r.x, r.y, 14);
          if (r2 && r2.score > r.score) r = r2;
        }
        // «просевшее» слежение: счёт заметно ниже обычного — возможно, телепорт/ошибка, проверяем глобально
        const weak = r && r.score >= this.minScore && r.score < Math.max(this.minScore + 0.12, (this.avg || 0) - 0.22);
        this.weakN = weak ? (this.weakN || 0) + 1 : 0;
        if (r && r.score >= this.minScore && !weak) this.avg = this.avg == null ? r.score : this.avg * 0.85 + r.score * 0.15;
        if (r && weak && this.weakN >= 2 && !opts.noGlobal) {
          const c = this._global(mini, floorsOrder);
          const best = c[0];
          if (best && best.score >= this.minScore + 0.15 && best.score > r.score + 0.1 && Math.hypot(best.x - r.x, best.y - r.y) > 2 * this.R / this.effScale() * 0.15) {
            const tol = 2 * this.R / this.effScale() * 0.15, p = this.pending;
            if (p && p.floor === best.floor && now - p.t < 4000 && Math.hypot(p.x - best.x, p.y - best.y) < tol) {
              this.pending = null; this.weakN = 0;
              const fx = this._acceptScale(mini, best);
              this.last = { x: fx.x, y: fx.y, floor: best.floor, t: now }; this.vel = null;
              return { ok: true, x: fx.x, y: fx.y, floor: best.floor, score: fx.score, mode: 'jump', scale: this.effScale() };
            }
            this.pending = { x: best.x, y: best.y, floor: best.floor, t: now };
          }
        }
        this.curScore = r ? r.score : 0;
        // стартовая точка от поиска карты могла устареть — принимаем её только при уверенном совпадении
        if (r && this.last.seed && r.score < this.minScore + 0.15) r = null;
        if (r && r.score >= this.minScore) {
          let floorId = floor.id, x = r.x, y = r.y, score = r.score;
          // плавная подстройка масштаба по ходу слежения
          if (opts.adaptScale !== false && now - (this.scaleAt || 0) >= 1000 && score >= this.minScore + 0.08) {
            this.scaleAt = now;
            let bm = 1, bs = score;
            for (const m of [0.97, 1.03]) {
              const q = this._local(floor, this._tmplL(mini, floor.L, m), x, y, 3);
              if (q && q.score > bs + 0.004) { bs = q.score; bm = m; }
            }
            if (bm !== 1) { this.adj = Math.max(0.5, Math.min(2, this.adj * (bm < 1 ? 0.985 : 1.015))); this._rebase(); }
          }
          // периодическая проверка других этажей в той же точке
          // этажи: сравниваем каждые 4 кадра; смена — при явном перевесе или два раза подряд
          if (opts.autoFloor !== false && this.floors.length > 1 && now - (this.floorAt || 0) >= (this.floorEvery || 700)) {
            this.floorAt = now;
            let bf = null;
            for (const f2 of this.floors) {
              if (f2.id === floor.id) continue;
              const t2 = this._tmplL(mini, f2.L);
              const q = this._local(f2, t2, x, y, 10);
              if (q && q.score > score + (this.floorMargin || 0.035) && (!bf || q.score > bf.q.score)) bf = { id: f2.id, q };
            }
            if (bf) {
              const v = this.floorVote && this.floorVote.id === bf.id ? this.floorVote.n + 1 : 1;
              this.floorVote = { id: bf.id, n: v };
              if (v >= 2 || bf.q.score > score + (this.floorStrong || 0.1)) { floorId = bf.id; x = bf.q.x; y = bf.q.y; score = bf.q.score; this.floorVote = null; }
            } else this.floorVote = null;
          }
          // скорость персонажа (px карты за мс) — для следующего окна поиска и плавного движения точки
          const L0 = this.last;
          if (!L0.seed && L0.floor === floorId && dt > 30 && dt < 1500) {
            const vx = (x - L0.x) / dt, vy = (y - L0.y) / dt, vmax = 0.0168 * 2 / sx;
            if (Math.hypot(vx, vy) > vmax) this.vel = null;
            else this.vel = this.vel && this.vel.floor === floorId ? { x: this.vel.x * 0.5 + vx * 0.5, y: this.vel.y * 0.5 + vy * 0.5, floor: floorId } : { x: vx, y: vy, floor: floorId };
          } else this.vel = null;
          this.last = { x, y, floor: floorId, t: now };
          return { ok: true, x, y, floor: floorId, score, mode: 'track', scale: this.effScale(), vx: this.vel ? this.vel.x : 0, vy: this.vel ? this.vel.y : 0 };
        }
      }
      // на текущем этаже не совпало — возможно, персонаж поднялся/спустился (лестница, лифт): другие этажи в той же точке
      if (!(this.last && now - this.last.t < 3000 && !opts.forceGlobal)) this.curScore = 0;
      if (this.last && now - this.last.t < 3000 && !opts.forceGlobal && opts.autoFloor !== false && this.floors.length > 1) {
        let bf = null;
        for (const f2 of this.floors) {
          if (f2.id === this.last.floor) continue;
          const q = this._local(f2, this._tmplL(mini, f2.L), this.last.x, this.last.y, 14);
          if (q && !q.edge && (!bf || q.score > bf.score)) bf = { ...q, floor: f2.id };
        }
        if (bf && bf.score >= Math.max(this.minScore + 0.1, (this.curScore || 0) + 0.08)) {
          this.floorVote = null; this.vel = null; this.pending = null;
          this.last = { x: bf.x, y: bf.y, floor: bf.floor, t: now };
          return { ok: true, x: bf.x, y: bf.y, floor: bf.floor, score: bf.score, mode: 'floor', scale: this.effScale() };
        }
      }
      // персонаж потерян ненадолго (бой, диалог, катсцена, вход в помещение) — ищем вокруг последнего места,
      // радиус растёт со временем (сколько он мог пробежать); дешевле поиска по всей карте и находит быстрее
      const rg = this._recover(mini, now, opts);
      if (rg) return rg;
      // глобальный поиск по всей карте можно пропустить: его делает определение локации (быстрее)
      if (opts.noGlobal) return { ok: false, reason: 'skip', score: 0 };
      const c = this._global(mini, floorsOrder);
      if (!c.length) return { ok: false, reason: 'nomatch', score: 0 };
      const best = c[0];
      const distTh = 2 * this.R / this.effScale() * 0.35;
      const other = c.find(o => o.floor !== best.floor || Math.hypot(o.x - best.x, o.y - best.y) > distTh);
      const margin = other ? best.score - other.score : best.score;
      const need = this.minScore + 0.15;
      if (best.score >= need && margin >= 0.14) {
        // защита от ложных срабатываний: нужен второй совпадающий кадр
        const tol = 2 * this.R / this.effScale() * 0.15;
        const p = this.pending;
        if (opts.noConfirm || (p && p.floor === best.floor && now - p.t < 4000 && Math.hypot(p.x - best.x, p.y - best.y) < tol)) {
          this.pending = null;
          const fx = this._acceptScale(mini, best);
          this.last = { x: fx.x, y: fx.y, floor: best.floor, t: now }; this.vel = null;
          return { ok: true, x: fx.x, y: fx.y, floor: best.floor, score: fx.score, margin, mode: 'global', scale: this.effScale() };
        }
        this.pending = { x: best.x, y: best.y, floor: best.floor, t: now };
        return { ok: false, reason: 'confirm', score: best.score, margin, x: best.x, y: best.y, floor: best.floor };
      }
      return { ok: false, reason: 'weak', score: best.score, margin, x: best.x, y: best.y, floor: best.floor };
    }
    _recover(mini, now, opts) {
      if (opts.forceGlobal || this.recover === false) return null;
      // центр поиска — последнее найденное место; стартовая точка от определения локации — если она в другом месте
      // (повторная подсказка «там же» не сбрасывает время потери, иначе радиус поиска не рос бы)
      const lo = this.lastOk, ls = this.last && this.last.seed ? this.last : null, D0 = 2 * this.R / this.effScale();
      let c = lo, age = lo ? now - lo.t : 0;
      if (ls && (!lo || ls.floor !== lo.floor || Math.hypot(ls.x - lo.x, ls.y - lo.y) > D0 * 0.5)) { c = ls; age = Math.max(0, now - ls.t) + 3000; }
      if (!c || !this.floors.some(f => f.id === c.floor)) return null;
      if (age < 300 || age > 90000) return null;
      // не чаще 2–3 раз в секунду, после долгой потери — реже (экономия процессора)
      const every = age < 15000 ? 300 : age < 40000 ? 800 : 1500;
      if (now - (this.regAt || 0) < every) return null;
      this.regAt = now;
      const radL = Math.min(3 * TL, 16 + 0.0168 * age * 0.8);
      const out = this._regional(mini, c, radL);
      const best = out[0];
      if (!best) return null;
      const D = 2 * this.R / this.effScale(), tol = D * 0.15;
      const other = out.find(o => Math.hypot(o.x - best.x, o.y - best.y) > D * 0.35);
      const margin = best.score - (other ? other.score : 0);
      // пороги выбраны по настоящим мини-картам: верное место ≥0.67 при отрыве ≥0.1, чужая карта/далёкое место ≤0.62
      const need = Math.max(this.minScore + 0.24, 0.64);
      if (best.score < need || margin < 0.1) return { ok: false, reason: 'weak', score: best.score, margin, x: best.x, y: best.y, floor: best.floor, mode: 'recover' };
      const p = this.pending;
      const strong = best.score >= need + 0.08 && margin >= 0.15;
      if (strong || (p && p.floor === best.floor && now - p.t < 4000 && Math.hypot(p.x - best.x, p.y - best.y) < tol)) {
        this.pending = null; this.vel = null;
        this.last = { x: best.x, y: best.y, floor: best.floor, t: now };
        return { ok: true, x: best.x, y: best.y, floor: best.floor, score: best.score, margin, mode: 'recover', scale: this.effScale() };
      }
      this.pending = { x: best.x, y: best.y, floor: best.floor, t: now };
      return { ok: false, reason: 'confirm', score: best.score, margin, x: best.x, y: best.y, floor: best.floor, mode: 'recover' };
    }
    // Подбор масштаба мини-карты: перебор по сетке масштабов
    findScale(mini, opts) {
      opts = opts || {};
      // масштаб мини-карты на разных картах отличается в 6 раз: k = 0.3…2.6 (scale = k·R/95)
      const smin = opts.min || 0.28 / 95 * this.R, smax = opts.max || 2.7 / 95 * this.R, steps = opts.steps || 24;
      const saveScale = this.scale;
      const results = [];
      let use = this.floors;
      if (opts.floor != null) { const f = this.floors.filter(x => String(x.id) === String(opts.floor)); if (f.length) use = f; }
      const tryScale = (s) => {
        this.scale = s; this._factors();
        for (const f of use) this._levels(f);
        const c = this._global(mini, use, [1]);
        const best = c[0];
        if (best) {
          const distTh = 2 * this.R / s * 0.35;
          const other = c.find(o => o.floor !== best.floor || Math.hypot(o.x - best.x, o.y - best.y) > distTh);
          results.push({ s, score: best.score, margin: other ? best.score - other.score : best.score, x: best.x, y: best.y, floor: best.floor });
        } else results.push({ s, score: -1, margin: 0 });
        if (opts.onProgress) opts.onProgress(results.length);
        return results[results.length - 1];
      };
      for (let i = 0; i < steps; i++) tryScale(smin * Math.pow(smax / smin, i / (steps - 1)));
      results.sort((a, b) => (b.score + b.margin * 0.5) - (a.score + a.margin * 0.5));
      let top = results[0];
      // уточнение вокруг лучшего
      const ratio = Math.pow(smax / smin, 1 / (steps - 1));
      for (const k of [-0.66, -0.33, 0.33, 0.66]) tryScale(top.s * Math.pow(ratio, k));
      results.sort((a, b) => (b.score + b.margin * 0.5) - (a.score + a.margin * 0.5));
      top = results[0];
      // точная донастройка масштаба локальным поиском в найденной точке
      if (top && top.score > 0) {
        let bestLocal = null;
        for (let k = -5; k <= 5; k++) {
          const s = top.s * (1 + k * 0.015);
          this.scale = s; this._factors();
          const floor = use.find(f => f.id === top.floor) || use[0];
          floor.L = this._level(floor, this.fL);
          const tL = this._tmplL(mini, floor.L);
          const r = this._local(floor, tL, top.x, top.y, 6);
          if (r && (!bestLocal || r.score > bestLocal.score)) bestLocal = { s, score: r.score, x: r.x, y: r.y };
        }
        if (bestLocal && bestLocal.score >= top.score - 0.02) { top = { ...top, s: bestLocal.s, x: bestLocal.x, y: bestLocal.y, score: Math.max(top.score, bestLocal.score) }; }
      }
      const second = results.find(r => top && Math.abs(Math.log(r.s / top.s)) > 0.25);
      const accepted = !!(top && top.score >= Math.max(0.5, this.minScore + 0.12) && top.margin >= 0.12);
      if (top) top.accepted = accepted;
      this.scale = accepted ? top.s : saveScale;
      this._factors();
      for (const f of this.floors) this._levels(f);
      this.last = null;
      return { best: top, accepted, second: second || null, all: results.slice(0, 8) };
    }
  }

  // Направление персонажа по голубой стрелке в центре мини-карты (мини-карта не вращается — север сверху).
  // Возвращает угол в градусах по часовой стрелке от «вверх» или null.
  const ARROW = [[0, -1], [0.78, 0.75], [0, 0.3], [-0.78, 0.75]];
  const ARROW_AREA = (() => { let a = 0; for (let i = 0; i < 4; i++) { const p = ARROW[i], q = ARROW[(i + 1) % 4]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; })();
  const ARROW_C = (() => { let cx = 0, cy = 0, a = 0; for (let i = 0; i < 4; i++) { const p = ARROW[i], q = ARROW[(i + 1) % 4], c = p[0] * q[1] - q[0] * p[1]; a += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c; } return [cx / (3 * a), cy / (3 * a)]; })();
  function inPoly(x, y) {
    let inside = false;
    for (let i = 0, j = 3; i < 4; j = i++) {
      const xi = ARROW[i][0], yi = ARROW[i][1], xj = ARROW[j][0], yj = ARROW[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function arrowHeading(rgba, w, h, ch, frac) {
    ch = ch || 4;
    const cx = (w - 1) / 2, cy = (h - 1) / 2, rr = Math.min(w, h) / 2 * (frac || 0.17);
    const x0 = Math.max(0, Math.floor(cx - rr)), y0 = Math.max(0, Math.floor(cy - rr));
    const x1 = Math.min(w - 1, Math.ceil(cx + rr)), y1 = Math.min(h - 1, Math.ceil(cy + rr));
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const cand = new Uint8Array(bw * bh);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > rr * rr) continue;
      const j = (y * w + x) * ch, r = rgba[j], g = rgba[j + 1], b = rgba[j + 2];
      // насыщенный голубой стрелки (бледные точки пути и рамки не берём)
      if (b >= 150 && g >= 120 && r <= 120 && b - r >= 90 && (b - r) / b >= 0.5) cand[(y - y0) * bw + (x - x0)] = 1;
    }
    // связная область, ближайшая к центру
    const lab = new Int32Array(bw * bh);
    let bestComp = null, nl = 0;
    for (let i = 0; i < cand.length; i++) {
      if (!cand[i] || lab[i]) continue;
      nl++; const st = [i]; lab[i] = nl; const pix = [];
      while (st.length) {
        const q = st.pop(); pix.push(q);
        const qx = q % bw, qy = (q / bw) | 0;
        if (qx > 0 && cand[q - 1] && !lab[q - 1]) { lab[q - 1] = nl; st.push(q - 1); }
        if (qx < bw - 1 && cand[q + 1] && !lab[q + 1]) { lab[q + 1] = nl; st.push(q + 1); }
        if (qy > 0 && cand[q - bw] && !lab[q - bw]) { lab[q - bw] = nl; st.push(q - bw); }
        if (qy < bh - 1 && cand[q + bw] && !lab[q + bw]) { lab[q + bw] = nl; st.push(q + bw); }
      }
      let sx = 0, sy = 0; for (const q of pix) { sx += q % bw; sy += (q / bw) | 0; }
      const mxx = sx / pix.length + x0, myy = sy / pix.length + y0;
      const dc = Math.hypot(mxx - cx, myy - cy);
      const sc0 = pix.length / (1 + dc * dc / (rr * rr * 0.25));
      if (!bestComp || sc0 > bestComp.sc) bestComp = { pix, mx: mxx, my: myy, sc: sc0 };
    }
    if (!bestComp || bestComp.pix.length < 12) return null;
    const pts = [];
    for (const q of bestComp.pix) pts.push(q % bw + x0, ((q / bw) | 0) + y0);
    const n = pts.length / 2, mx = bestComp.mx, my = bestComp.my;
    let best = -1, bestA = 0;
    const evalA = (a, sc) => {
      const t = a * Math.PI / 180, co = Math.cos(t), si = Math.sin(t);
      let hit = 0;
      for (let i = 0; i < pts.length; i += 2) {
        const dx = (pts[i] - mx) / sc, dy = (pts[i + 1] - my) / sc;
        // поворот обратно на -a (экранные координаты: y вниз, угол по часовой)
        const ux = dx * co + dy * si + ARROW_C[0], uy = -dx * si + dy * co + ARROW_C[1];
        if (inPoly(ux, uy)) hit++;
      }
      const area = ARROW_AREA * sc * sc;
      return hit / (n + area - hit); // IoU
    };
    const sc1 = Math.sqrt(n / ARROW_AREA);
    for (let a = 0; a < 360; a += 5) for (const f of [0.9, 1.05]) { const v = evalA(a, sc1 * f); if (v > best) { best = v; bestA = a; } }
    for (let a = bestA - 4; a <= bestA + 4; a += 2) for (const f of [0.85, 0.95, 1.05, 1.15]) { const v = evalA(a, sc1 * f); if (v > best) { best = v; bestA = a; } }
    if (best < 0.5) return null;
    return { deg: (bestA + 360) % 360, iou: +best.toFixed(2), n };
  }

  const api = { Locator, baseFactor, arrowHeading, TL, COARSE, BASE_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LocatorLib = api;
})(typeof self !== 'undefined' ? self : this);
