/* Быстрое определение карты по мини-карте среди всех локаций.
   «Атлас» (atlas.bin): каждая карта заранее уменьшена так, что диаметр мини-карты = DD px
   (по табличному масштабу этой карты). Два уровня:
   S (DD=32) — грубый просмотр всех карт квадратным шаблоном → кандидаты;
   V (DD=64) — точная проверка кандидатов круглым шаблоном с маской иконок.
   Чистый JS: используется в Web Worker и в тестах Node. */
(function (root) {
  'use strict';
  const MC = (typeof module !== 'undefined' && module.exports) ? require('./match-core.js') : root.MatchCore;

  const INNER = 0.17, OUTER = 0.9, FQ = 6.5; // FQ — масштаб квантования признаков в байт

  function toFloat(u8) { const f = new Float32Array(u8.length); for (let i = 0; i < u8.length; i++) f[i] = u8[i]; return f; }
  // вырезка прямоугольника из полутонового изображения с заполнением краёв
  function crop(src, W, H, x0, y0, w, h) {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const sy = Math.min(H - 1, Math.max(0, y0 + y)), row = sy * W;
      for (let x = 0; x < w; x++) out[y * w + x] = src[row + Math.min(W - 1, Math.max(0, x0 + x))];
    }
    return out;
  }

  class Detector {
    constructor(opts) {
      const o = opts || {};
      this.DDS = o.DDS || 32;
      this.DDV = o.DDV || 64;
      this.step = o.step || 2;        // шаг грубого просмотра
      this.tSub = o.tSub || 2;        // разреженность квадратного шаблона
      this.peaks = o.peaks || 6;      // кандидатов с одного этажа
      this.verifyTop = o.verifyTop || 40; // сколько лучших кандидатов группы проверять точно
      this.vLoad = o.vLoad || null;   // async (floor) => Uint8Array полутона V-уровня
      this.vCacheMax = o.vCacheMax || 48e6;
      this.floors = new Map();
      this.vCache = new Map(); this.vBytes = 0;
    }
    static key(mid, id) { return mid + ':' + id; }
    // f: {mid, id, w, h, aw, ah, gray(S, Uint8), v:{aw, ah, ...}, img}
    add(f) {
      f.key = Detector.key(f.mid, f.id);
      f.feat = null;
      this.floors.set(f.key, f);
      return f;
    }
    get(mid, id) { return this.floors.get(Detector.key(mid, id)); }
    // признаки S-уровня (байт на пиксель)
    feat(f) {
      if (f.feat) return f.feat;
      const ff = MC.features(toFloat(f.gray), f.aw, f.ah, 1);
      if (this.floatFeat) { for (let i = 0; i < ff.length; i++) ff[i] *= FQ; f.feat = ff; return ff; }
      const q = new Uint8Array(ff.length);
      for (let i = 0; i < q.length; i++) { const v = ff[i] * FQ; q[i] = v > 255 ? 255 : v; }
      f.feat = q;
      if (this.dropGray) f.gray = null; // исходный полутон больше не нужен — экономим память
      return q;
    }
    async vGray(f) {
      const c = this.vCache.get(f.key);
      if (c) { this.vCache.delete(f.key); this.vCache.set(f.key, c); return c; }
      if (!this.vLoad) return null;
      const tv = Date.now();
      const g = await this.vLoad(f);
      if (this.prof) { this.prof.v += Date.now() - tv; this.prof.vn++; }
      this.vCache.set(f.key, g); this.vBytes += g.length;
      while (this.vBytes > this.vCacheMax && this.vCache.size > 1) { const [k, v] = this.vCache.entries().next().value; this.vCache.delete(k); this.vBytes -= v.length; }
      return g;
    }
    // подготовка кадра: маска иконок/стрелки и закрашенный полутон
    prep(mini) {
      if (mini._dprep) return mini;
      mini._dprep = true;
      if (!mini.grayI) {
        mini.grayI = mini.gray;
        if (mini.rgba) {
          const m = MC.hudMask(mini.rgba, mini.w, mini.h, mini.ch || 4);
          let c = 0; for (let i = 0; i < m.length; i++) c += m[i];
          if (c > 0 && c < m.length * 0.5) { mini.mask = m; mini.grayI = MC.inpaint(mini.gray, m, mini.w, mini.h); }
        }
      }
      mini._tc = new Map();
      let mean = 0, sd = 0; const g = mini.gray, n = g.length;
      for (let i = 0; i < n; i += 5) mean += g[i];
      mean /= Math.ceil(n / 5);
      for (let i = 0; i < n; i += 5) sd += (g[i] - mean) * (g[i] - mean);
      mini.sd = Math.sqrt(sd / Math.ceil(n / 5));
      return mini;
    }
    // квадратный разреженный шаблон грубого уровня для диаметра D и ширины карты W
    _tScreen(mini, D, W) {
      const key = 's' + D + ':' + W;
      if (mini._tc.has(key)) return mini._tc.get(key);
      let base = mini._tc.get('s' + D);
      if (!base) {
        const g = MC.resizeGray(mini.grayI, mini.w, mini.h, D, D);
        const feat = MC.features(g, D, D, 1);
        const skip = mini.mask ? MC.resizeMask(mini.mask, mini.w, mini.h, D, D, 0.2) : null;
        const side = Math.max(5, Math.floor(D * OUTER / Math.SQRT2));
        const o = Math.floor((D - side) / 2);
        const xs = [], ys = [], vv = [];
        for (let y = 0; y < side; y += this.tSub) for (let x = 0; x < side; x += this.tSub) {
          if (skip && skip[(y + o) * D + x + o]) continue;
          xs.push(x); ys.push(y); vv.push(feat[(y + o) * D + x + o] * FQ);
        }
        let m = 0; for (const v of vv) m += v; m /= Math.max(1, vv.length);
        const vals = new Float32Array(vv.length); let ss = 0;
        for (let i = 0; i < vv.length; i++) { vals[i] = vv[i] - m; ss += vals[i] * vals[i]; }
        base = { D, side, xs, ys, vals, norm: Math.sqrt(ss), m: vv.length };
        mini._tc.set('s' + D, base);
      }
      const off = new Int32Array(base.m);
      for (let i = 0; i < base.m; i++) off[i] = base.ys[i] * W + base.xs[i];
      const t = { ...base, off, W };
      mini._tc.set(key, t);
      return t;
    }
    // круглый шаблон точного уровня для диаметра D
    _tFine(mini, D) {
      const key = 'f' + D;
      if (mini._tc.has(key)) return mini._tc.get(key);
      const g = MC.resizeGray(mini.grayI, mini.w, mini.h, D, D);
      const feat = MC.features(g, D, D, 1);
      const skip = mini.mask ? MC.resizeMask(mini.mask, mini.w, mini.h, D, D, 0.2) : null;
      const t = MC.makeTemplate(feat, D, D, { rOuter: D / 2 * OUTER, rInner: D / 2 * INNER, skip });
      t.D = D;
      mini._tc.set(key, t);
      return t;
    }
    // грубый просмотр этажа: лучшие пики (центры в px S-уровня)
    _screen(f, mini, D, P) {
      const F = this.feat(f), W = f.aw, H = f.ah;
      const t = this._tScreen(mini, D, W);
      const side = t.side, sw = W - side + 1, sh = H - side + 1;
      if (sw <= 0 || sh <= 0 || t.norm < 1e-6 || t.m < 8) return [];
      const step = this.step, n = side * side, off = t.off, vals = t.vals, nm = t.m, norm = t.norm;
      const kN = nm / n;
      const cS = new Float64Array(W), cS2 = new Float64Array(W);
      for (let y = 0; y < side; y++) for (let x = 0; x < W; x++) { const v = F[y * W + x]; cS[x] += v; cS2[x] += v * v; }
      const B = Math.max(2, side >> 1);
      const bw = Math.ceil(sw / B), bh = Math.ceil(sh / B);
      const bS = new Float32Array(bw * bh).fill(-2), bX = new Int32Array(bw * bh), bY = new Int32Array(bw * bh);
      const minVar = 0.02 * FQ * FQ * n;
      let yPrev = 0;
      for (let y = 0; y < sh; y += step) {
        for (let yy = yPrev; yy < y; yy++) {
          const ra = yy * W, rb = (yy + side) * W;
          for (let x = 0; x < W; x++) { const a = F[ra + x], b = F[rb + x]; cS[x] += b - a; cS2[x] += b * b - a * a; }
        }
        yPrev = y;
        let s1 = 0, s2 = 0;
        for (let x = 0; x < side; x++) { s1 += cS[x]; s2 += cS2[x]; }
        let xPrev = 0;
        const rowBase = y * W, brow = ((y / B) | 0) * bw;
        for (let x = 0; x < sw; x += step) {
          for (let xx = xPrev; xx < x; xx++) { s1 += cS[xx + side] - cS[xx]; s2 += cS2[xx + side] - cS2[xx]; }
          xPrev = x;
          const varI = s2 - s1 * s1 / n;
          if (varI < minVar) continue; // пустое место (фон)
          const p = rowBase + x;
          let A = 0;
          for (let k = 0; k < nm; k++) A += vals[k] * F[p + off[k]];
          const sc = A / (norm * Math.sqrt(varI * kN));
          const bi = brow + ((x / B) | 0);
          if (sc > bS[bi]) { bS[bi] = sc; bX[bi] = x; bY[bi] = y; }
        }
      }
      const idx = [];
      for (let i = 0; i < bS.length; i++) if (bS[i] > 0.15) idx.push(i);
      idx.sort((a, b) => bS[b] - bS[a]);
      const out = [], minD = side * 0.7;
      for (const i of idx) {
        const x = bX[i], y = bY[i];
        if (out.some(p => Math.abs(p.sx - x) < minD && Math.abs(p.sy - y) < minD)) continue;
        out.push({ sx: x, sy: y, s: bS[i], cx: x + side / 2, cy: y + side / 2 });
        if (out.length >= P) break;
      }
      return out;
    }
    // точная проверка вокруг центра (ax, ay) [px V-уровня] шаблоном t
    _verify(g, W, H, t, ax, ay, rad) {
      const D = t.D, x0 = Math.round(ax - D / 2) - rad - 2, y0 = Math.round(ay - D / 2) - rad - 2;
      const cw = D + 2 * rad + 4, ch = cw;
      const c = crop(g, W, H, x0, y0, cw, ch);
      const m = MC.prepMap(MC.features(c, cw, ch, 1), cw, ch);
      const res = MC.searchMasked(m, t, 1, 1, cw - D - 1, ch - D - 1);
      if (!res) return null;
      const sp = MC.subpixel(res);
      return { score: res.best, ax: x0 + sp.x + D / 2, ay: y0 + sp.y + D / 2 };
    }
    static mults(mode) {
      if (mode === 'fixed') return [0.97, 1, 1.03];
      if (mode === 'loose') return [0.8, 0.87, 0.94, 1, 1.07, 1.15, 1.24];
      return [0.92, 0.96, 1, 1.04, 1.09];
    }
    // грубые кандидаты одного этажа
    screenFloor(mini, f, cand) {
      const rel = cand.rel > 0 ? cand.rel : 1;
      const sMults = cand.mode === 'loose' ? [0.85, 1, 1.18] : [1];
      const out = [];
      for (const sm of sMults) {
        const D = Math.max(10, Math.round(this.DDS / rel * sm));
        for (const p of this._screen(f, mini, D, this.peaks)) { p.sm = sm; p.f = f; p.c = cand; out.push(p); }
      }
      return out;
    }
    // точная проверка кандидата: quick — один масштаб (быстрый отсев), иначе — подбор масштаба
    async verifyPeak(mini, p, quick) {
      const f = p.f, cand = p.c, rel = cand.rel > 0 ? cand.rel : 1;
      const g = await this.vGray(f); if (!g) return null;
      const W = f.v.aw, H = f.v.ah, kx = W / f.aw, ky = H / f.ah;
      const ax = p.ax != null ? p.ax : p.cx * kx, ay = p.ay != null ? p.ay : p.cy * ky;
      let mults;
      if (quick) mults = [p.sm || 1];
      else {
        mults = cand.mults || Detector.mults(cand.mode);
        if (p.mu) mults = mults.filter(mu => Math.abs(Math.log(mu / p.mu)) <= 0.1);
        else if (p.sm && p.sm !== 1) mults = mults.filter(mu => Math.abs(Math.log(mu / p.sm)) <= 0.12);
      }
      let best = null;
      for (const mu of mults) {
        const D = Math.max(16, Math.round(this.DDV / rel * mu));
        const r = this._verify(g, W, H, this._tFine(mini, D), ax, ay, quick ? 4 : 3);
        if (r && (!best || r.score > best.score)) best = { ...r, mu };
      }
      if (!best) return null;
      if (!quick) {
        const D = Math.max(16, Math.round(this.DDV / rel * best.mu));
        const r2 = this._verify(g, W, H, this._tFine(mini, D), best.ax, best.ay, 2);
        if (r2 && r2.score > best.score) { best.score = r2.score; best.ax = r2.ax; best.ay = r2.ay; }
      }
      return { mid: f.mid, floor: f.id, score: best.score, x: best.ax * f.w / W, y: best.ay * f.h / H, ax: best.ax, ay: best.ay, mu: best.mu, rel: rel * best.mu, coarse: p.s, D0: f.w / W * this.DDV / rel, group: cand.group || 0, f, c: cand, sm: p.sm, quick: !!quick };
    }
    // Определение карты. cands: [{mid, rel, mode, floors:[id...], group}] — группы по приоритету.
    // opts.early {score, margin}: остановиться после группы, если ответ уже уверенный.
    async detect(mini, cands, opts) {
      const o = opts || {};
      const t0 = Date.now();
      this.prof = { v: 0, vn: 0, scr: 0, q: 0, f: 0 };
      this.prep(mini);
      if (mini.sd < 3) return { top: null, reason: 'flat', ms: 0, results: [] };
      const all = [];
      const groups = [...new Set(cands.map(c => c.group || 0))].sort((a, b) => a - b);
      let scanned = 0, early = false, verified = 0;
      const perFloor = o.perFloor != null ? o.perFloor : 3, refineTop = o.refineTop || 16;
      for (const gi of groups) {
        const peaks = [];
        for (const c of cands) {
          if ((c.group || 0) !== gi) continue;
          for (const fid of c.floors) {
            const f = this.get(c.mid, fid); if (!f) continue;
            scanned++;
            const ts = Date.now();
            const fp = this.screenFloor(mini, f, c);
            this.prof.scr += Date.now() - ts;
            fp.sort((a, b) => b.s - a.s);
            fp.forEach((p, i) => { p.rk = i; peaks.push(p); });
          }
          if (o.shouldStop && o.shouldStop()) return { top: null, reason: 'cancel', ms: Date.now() - t0, results: [] };
        }
        // быстрый отсев: несколько лучших пиков каждого этажа + лучшие по грубой оценке в целом
        peaks.sort((a, b) => b.s - a.s);
        const sel = new Set(peaks.slice(0, o.verifyTop || this.verifyTop));
        const pf = gi >= 2 && o.perFloorFar != null ? o.perFloorFar : perFloor; // дальние карты — меньше проверок
        for (const p of peaks) if (p.rk < pf) sel.add(p);
        const quick = [];
        let tq = Date.now();
        for (const p of sel) { const r = await this.verifyPeak(mini, p, true); verified++; if (r) quick.push(r); }
        this.prof.q += Date.now() - tq; tq = Date.now();
        quick.sort((a, b) => b.score - a.score);
        // точная проверка лучших (с подбором масштаба)
        for (const q of quick.slice(0, refineTop)) {
          const r = await this.verifyPeak(mini, q, false);
          if (r) all.push(r);
        }
        this.prof.f += Date.now() - tq;
        const d = Detector.decide(all);
        if (o.early && d.top && d.top.score >= o.early.score && d.margin >= o.early.margin) { early = true; break; }
      }
      const d = Detector.decide(all);
      d.ms = Date.now() - t0; d.scanned = scanned; d.verified = verified; d.early = early; d.prof = this.prof;
      if (o.keepAll) d.all = all;
      for (const r of d.results) { delete r.f; delete r.c; }
      return d;
    }
    // лучший кандидат и отрыв от лучшего «другого» (другая карта или то же место далеко)
    static decide(all) {
      if (!all.length) return { top: null, second: null, margin: 0, results: [] };
      const s = all.slice().sort((a, b) => b.score - a.score);
      const top = s[0];
      const tol = top.D0 * 0.35;
      const second = s.find(r => r.mid !== top.mid || Math.hypot(r.x - top.x, r.y - top.y) > tol) || null;
      return { top, second, margin: top.score - (second ? second.score : 0), results: s.slice(0, 8) };
    }
  }

  const api = { Detector, crop };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DetectorLib = api;
})(typeof self !== 'undefined' ? self : this);
