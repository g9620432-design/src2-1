/* Ядро сопоставления мини-карты с картой локации (чистый JS, без зависимостей).
   Используется в Web Worker (importScripts) и в тестах Node (require). */
(function (root) {
  'use strict';

  // RGBA -> яркость с наложением альфа-канала на фон
  function toGray(rgba, w, h, bg) {
    const n = w * h;
    const out = new Float32Array(n);
    const br = bg ? bg[0] : 0, bgc = bg ? bg[1] : 0, bb = bg ? bg[2] : 0;
    const bgl = 0.299 * br + 0.587 * bgc + 0.114 * bb;
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const a = rgba[j + 3] / 255;
      const l = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
      out[i] = l * a + bgl * (1 - a);
    }
    return out;
  }

  function boxBlur(src, w, h, r) {
    if (r <= 0) return src;
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    const d = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        tmp[row + x] = acc / d;
        const xa = Math.min(w - 1, x + r + 1), xr = Math.max(0, x - r);
        acc += src[row + xa] - src[row + xr];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = acc / d;
        const ya = Math.min(h - 1, y + r + 1), yr = Math.max(0, y - r);
        acc += tmp[ya * w + x] - tmp[yr * w + x];
      }
    }
    return out;
  }

  // Признаки: модуль градиента (Собель) + сглаживание. Устойчиво к яркости/контрасту.
  function features(gray, w, h, blurR) {
    const g = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      const r0 = (y - 1) * w, r1 = y * w, r2 = (y + 1) * w;
      for (let x = 1; x < w - 1; x++) {
        const gx = (gray[r0 + x + 1] + 2 * gray[r1 + x + 1] + gray[r2 + x + 1]) - (gray[r0 + x - 1] + 2 * gray[r1 + x - 1] + gray[r2 + x - 1]);
        const gy = (gray[r2 + x - 1] + 2 * gray[r2 + x] + gray[r2 + x + 1]) - (gray[r0 + x - 1] + 2 * gray[r0 + x] + gray[r0 + x + 1]);
        g[r1 + x] = Math.sqrt(Math.sqrt(gx * gx + gy * gy)); // корень сжимает диапазон
      }
    }
    const r = blurR == null ? 1 : blurR;
    return r > 0 ? boxBlur(boxBlur(g, w, h, r), w, h, r) : g;
  }

  // Маска элементов интерфейса поверх мини-карты: цветные иконки, стрелка игрока, метки заданий.
  // Сама карта на мини-карте серо-белая, поэтому насыщенные пиксели исключаем из сравнения.
  // rgba: Uint8(Clamped)Array RGBA или RGB (ch = 4 | 3). Возвращает Uint8Array w*h (1 = исключить).
  function hudMask(rgba, w, h, ch, opts) {
    const o = opts || {};
    const satTh = o.sat != null ? o.sat : 60, vTh = o.v != null ? o.v : 70;
    const m = new Uint8Array(w * h);
    let cnt = 0;
    for (let i = 0, j = 0; i < w * h; i++, j += ch) {
      const r = rgba[j], g = rgba[j + 1], b = rgba[j + 2];
      const mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      if (mx >= vTh && mx - mn >= satTh && (mx - mn) / mx > 0.3) { m[i] = 1; cnt++; }
    }
    const dil = o.dilate != null ? o.dilate : Math.max(1, Math.round(Math.min(w, h) / 60));
    if (!dil || !cnt) return m;
    // расширение маски (иконки имеют обводку и тень)
    const t = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) for (let xx = Math.max(0, x - dil); xx <= Math.min(w - 1, x + dil); xx++) t[y * w + xx] = 1;
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (t[y * w + x]) for (let yy = Math.max(0, y - dil); yy <= Math.min(h - 1, y + dil); yy++) out[yy * w + x] = 1;
    return out;
  }
  // заполнение исключённых пикселей средним соседей, чтобы края иконок не давали ложных перепадов
  function inpaint(gray, m, w, h) {
    const g = Float32Array.from(gray);
    let known = new Uint8Array(w * h);
    // обходим только неизвестные пиксели (их обычно единицы процентов) — в разы быстрее полного прохода
    let todo = [];
    for (let i = 0; i < known.length; i++) { if (m[i]) todo.push(i); else known[i] = 1; }
    for (let pass = 0; pass < 40 && todo.length; pass++) {
      const nk = known.slice(), rest = [];
      for (const i of todo) {
        const x = i % w, y = (i / w) | 0;
        let a = 0, c = 0;
        for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) { const j = yy * w + xx; if (known[j]) { a += g[j]; c++; } }
        if (c) { g[i] = a / c; nk[i] = 1; } else rest.push(i);
      }
      known = nk; todo = rest;
    }
    return g;
  }

  // уменьшение маски до размера шаблона: пиксель исключается, если в нём заметная доля исключённых
  function resizeMask(m, w, h, nw, nh, frac) {
    const f = new Float32Array(w * h);
    for (let i = 0; i < f.length; i++) f[i] = m[i];
    const r = resizeGray(f, w, h, nw, nh);
    const out = new Uint8Array(nw * nh), th = frac == null ? 0.25 : frac;
    let c = 0;
    for (let i = 0; i < r.length; i++) if (r[i] > th) { out[i] = 1; c++; }
    out.count = c;
    return out;
  }

  // Шаблон с маской: круг радиуса rOuter без центра rInner (стрелка игрока)
  function makeTemplate(feat, w, h, opts) {
    const o = opts || {};
    const cx = (w - 1) / 2, cy = (h - 1) / 2;
    const rOut = o.rOuter != null ? o.rOuter : Math.min(w, h) / 2 - 1;
    const rIn = o.rInner != null ? o.rInner : 0;
    const square = !!o.square;
    const xs = [], ys = [], vs = [];
    let sum = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
        if (!square && (d2 > rOut * rOut || d2 < rIn * rIn)) continue;
        if (o.skip && o.skip[y * w + x]) { if (square) { xs.push(x); ys.push(y); vs.push(NaN); } continue; }
        xs.push(x); ys.push(y); vs.push(feat[y * w + x]); sum += feat[y * w + x];
      }
    }
    const n = vs.length;
    let cnt = 0; for (let i = 0; i < n; i++) if (vs[i] === vs[i]) cnt++;
    const mean = sum / Math.max(1, cnt);
    const vals = new Float32Array(n);
    let ss = 0;
    // пропущенные (NaN) пиксели квадратного шаблона получают 0 — не влияют на корреляцию
    for (let i = 0; i < n; i++) { vals[i] = vs[i] === vs[i] ? vs[i] - mean : 0; ss += vals[i] * vals[i]; }
    return { w, h, n, xs: Int32Array.from(xs), ys: Int32Array.from(ys), vals, norm: Math.sqrt(ss), std: Math.sqrt(ss / Math.max(1, n)), offCache: null, offStride: 0 };
  }

  function offsetsFor(t, stride) {
    if (t.offStride !== stride) {
      const off = new Int32Array(t.n);
      for (let i = 0; i < t.n; i++) off[i] = t.ys[i] * stride + t.xs[i];
      t.offCache = off; t.offStride = stride;
    }
    return t.offCache;
  }

  // NCC по маске в прямоугольнике позиций верхнего левого угла [x0..x1]x[y0..y1]
  // map: {w,h,f(Float32Array), f2(Float32Array)}
  // step > 1 — просмотр через позицию (непросмотренные получают -2): грубый проход перед уточнением
  function searchMasked(map, t, x0, y0, x1, y1, step) {
    const W = map.w, H = map.h, F = map.f, F2 = map.f2;
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0);
    x1 = Math.min(W - t.w, x1 | 0); y1 = Math.min(H - t.h, y1 | 0);
    if (x1 < x0 || y1 < y0 || t.norm < 1e-6) return null;
    const off = offsetsFor(t, W);
    const vals = t.vals, n = t.n;
    const sw = x1 - x0 + 1, sh = y1 - y0 + 1;
    const st = step > 1 ? step | 0 : 1;
    const scores = new Float32Array(sw * sh);
    if (st > 1) scores.fill(-2);
    let best = -2, bx = 0, by = 0;
    for (let y = y0; y <= y1; y += st) {
      for (let x = x0; x <= x1; x += st) {
        const p = y * W + x;
        let A = 0, B = 0, C = 0;
        for (let k = 0; k < n; k++) {
          const q = p + off[k];
          const v = F[q];
          A += vals[k] * v; B += v; C += F2[q];
        }
        const varI = C - B * B / n;
        const s = varI > 1e-6 ? A / (t.norm * Math.sqrt(varI)) : 0;
        scores[(y - y0) * sw + (x - x0)] = s;
        if (s > best) { best = s; bx = x; by = y; }
      }
    }
    return { best, x: bx, y: by, scores, x0, y0, sw, sh, step: st };
  }

  // Быстрый поиск по всей карте квадратным шаблоном с интегральными изображениями
  function integral(F, w, h) {
    const I = new Float64Array((w + 1) * (h + 1));
    const I2 = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let rs = 0, rs2 = 0;
      for (let x = 0; x < w; x++) {
        const v = F[y * w + x];
        rs += v; rs2 += v * v;
        I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + rs;
        I2[(y + 1) * (w + 1) + x + 1] = I2[y * (w + 1) + x + 1] + rs2;
      }
    }
    return { I, I2 };
  }

  function searchSquareFull(map, t, step) {
    const W = map.w, H = map.h, F = map.f;
    if (!map.integ) map.integ = integral(F, W, H);
    const { I, I2 } = map.integ;
    const W1 = W + 1, tw = t.w, th = t.h, n = tw * th;
    const vals = t.vals;
    const sw = W - tw + 1, sh = H - th + 1;
    if (sw <= 0 || sh <= 0) return null;
    step = step || 1;
    const scores = new Float32Array(sw * sh).fill(-1);
    const minVarPerPx = map.minVar || 0;
    for (let y = 0; y < sh; y += step) {
      for (let x = 0; x < sw; x += step) {
        const a = y * W1 + x, b = a + tw, c = (y + th) * W1 + x, d = c + tw;
        const B = I[d] - I[b] - I[c] + I[a];
        const C = I2[d] - I2[b] - I2[c] + I2[a];
        const varI = C - B * B / n;
        if (varI <= minVarPerPx * n) { scores[y * sw + x] = 0; continue; }
        let A = 0, k = 0;
        for (let yy = 0; yy < th; yy++) {
          let q = (y + yy) * W + x;
          for (let xx = 0; xx < tw; xx++) A += vals[k++] * F[q++];
        }
        scores[y * sw + x] = A / (t.norm * Math.sqrt(varI));
      }
    }
    return { scores, sw, sh };
  }

  // Топ-K максимумов с подавлением соседей
  function topPeaks(scores, sw, sh, k, rad) {
    const peaks = [];
    const used = new Uint8Array(sw * sh);
    const idx = [];
    for (let i = 0; i < scores.length; i++) if (scores[i] > 0.05) idx.push(i);
    idx.sort((a, b) => scores[b] - scores[a]);
    for (const i of idx) {
      if (used[i]) continue;
      const x = i % sw, y = (i / sw) | 0;
      peaks.push({ x, y, s: scores[i] });
      if (peaks.length >= k) break;
      for (let yy = Math.max(0, y - rad); yy <= Math.min(sh - 1, y + rad); yy++)
        for (let xx = Math.max(0, x - rad); xx <= Math.min(sw - 1, x + rad); xx++) used[yy * sw + xx] = 1;
    }
    return peaks;
  }

  // Субпиксельное уточнение параболой
  function subpixel(res) {
    const { scores, sw, sh, x0, y0 } = res;
    const ix = res.x - x0, iy = res.y - y0;
    let dx = 0, dy = 0;
    if (ix > 0 && ix < sw - 1) {
      const l = scores[iy * sw + ix - 1], c = scores[iy * sw + ix], r = scores[iy * sw + ix + 1];
      const den = l - 2 * c + r; if (den < 0) dx = Math.max(-0.5, Math.min(0.5, 0.5 * (l - r) / den));
    }
    if (iy > 0 && iy < sh - 1) {
      const u = scores[(iy - 1) * sw + ix], c = scores[iy * sw + ix], d = scores[(iy + 1) * sw + ix];
      const den = u - 2 * c + d; if (den < 0) dy = Math.max(-0.5, Math.min(0.5, 0.5 * (u - d) / den));
    }
    return { x: res.x + dx, y: res.y + dy };
  }

  // Второй лучший пик вне окрестности победителя (для оценки однозначности)
  function secondPeak(res, rad) {
    const { scores, sw, sh, x0, y0 } = res;
    const bx = res.x - x0, by = res.y - y0;
    let s2 = -2;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      if (Math.abs(x - bx) <= rad && Math.abs(y - by) <= rad) continue;
      const v = scores[y * sw + x]; if (v > s2) s2 = v;
    }
    return s2;
  }

  function prepMap(f, w, h) {
    const f2 = new Float32Array(f.length);
    for (let i = 0; i < f.length; i++) f2[i] = f[i] * f[i];
    return { w, h, f, f2, integ: null };
  }

  // Билинейное масштабирование одноканального изображения (для тестов/Node)
  function resizeGray(src, w, h, nw, nh) {
    const out = new Float32Array(nw * nh);
    const sx = w / nw, sy = h / nh;
    if (sx > 1.5 || sy > 1.5) {
      // усреднение по области при сильном уменьшении
      for (let y = 0; y < nh; y++) {
        const ya = Math.floor(y * sy), yb = Math.max(ya + 1, Math.floor((y + 1) * sy));
        for (let x = 0; x < nw; x++) {
          const xa = Math.floor(x * sx), xb = Math.max(xa + 1, Math.floor((x + 1) * sx));
          let acc = 0, c = 0;
          for (let yy = ya; yy < Math.min(h, yb); yy++) for (let xx = xa; xx < Math.min(w, xb); xx++) { acc += src[yy * w + xx]; c++; }
          out[y * nw + x] = c ? acc / c : 0;
        }
      }
      return out;
    }
    for (let y = 0; y < nh; y++) {
      const fy = Math.max(0, Math.min(h - 1.001, (y + 0.5) * sy - 0.5)); const y0 = Math.floor(fy), ty = fy - y0;
      for (let x = 0; x < nw; x++) {
        const fx = Math.max(0, Math.min(w - 1.001, (x + 0.5) * sx - 0.5)); const x0 = Math.floor(fx), tx = fx - x0;
        const a = src[y0 * w + x0], b = src[y0 * w + x0 + 1], c = src[(y0 + 1) * w + x0], d = src[(y0 + 1) * w + x0 + 1];
        out[y * nw + x] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
      }
    }
    return out;
  }

  const api = { toGray, boxBlur, features, hudMask, resizeMask, inpaint, makeTemplate, searchMasked, searchSquareFull, topPeaks, subpixel, secondPeak, prepMap, resizeGray, integral };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MatchCore = api;
})(typeof self !== 'undefined' ? self : this);
