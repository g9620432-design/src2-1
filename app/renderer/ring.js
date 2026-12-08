/* Поиск круга мини-карты на снимке экрана (устойчивый перепад яркости вдоль окружности).
   Общий для окна калибровки, автоподстройки во время слежения и тестов (Node). */
(function (root) {
  'use strict';
  function ringScore(im, cx, cy, r) {
    const ds = [];
    const at = (x, y) => { x = Math.round(x); y = Math.round(y); return (x < 0 || y < 0 || x >= im.w || y >= im.h) ? NaN : im.L[y * im.w + x]; };
    for (let a = 0; a < 72; a++) {
      const t = a / 72 * Math.PI * 2, co = Math.cos(t), si = Math.sin(t);
      const o = at(cx + co * (r + 2.5), cy + si * (r + 2.5)), i1 = at(cx + co * (r - 2.5), cy + si * (r - 2.5)), m = at(cx + co * r, cy + si * r);
      if (isNaN(o) || isNaN(i1)) continue;
      ds.push(Math.max(Math.abs(o - i1), Math.abs(m - (o + i1) / 2) * 1.2));
    }
    if (ds.length < 50) return -1;
    ds.sort((x, y) => x - y);
    return ds[Math.floor(ds.length * 0.3)];
  }
  // lum(x0, y0, w, h, dw, dh) → {L: Float32Array яркости dw×dh, w: dw, h: dh} (может быть async)
  // W0×H0 — размер снимка; around {cx, cy, r} (px) — искать рядом с прежним кругом (быстрее и надёжнее)
  async function detect(W0, H0, lum, around) {
    const f = Math.min(1, 360 / H0), h = H0 * f;
    let rw, rh, rmin, rmax, cyA, cyB, cxA, cxB;
    if (around) {
      const pad = 0.07 * H0;
      rw = Math.min(W0, Math.round(around.cx + around.r * 1.3 + pad)); rh = Math.min(H0, Math.round(around.cy + around.r * 1.3 + pad));
      const rt = around.tol || 0.06; rmin = around.r * (1 - rt) * f; rmax = around.r * (1 + rt) * f;
      cxA = (around.cx - pad) * f; cxB = (around.cx + pad) * f; cyA = (around.cy - pad) * f; cyB = (around.cy + pad) * f;
    } else {
      rw = Math.min(W0, Math.round(0.5 * H0)); rh = Math.round(0.42 * H0);
      rmin = 0.072 * h; rmax = 0.118 * h; cyA = 0.105 * h; cyB = 0.185 * h; cxA = 0.085 * h; cxB = 0.165 * h;
    }
    const sm = await lum(0, 0, rw, rh, Math.max(8, Math.round(rw * f)), Math.max(8, Math.round(rh * f)));
    // грубый уровень: несколько лучших несоседних вариантов (уменьшение снимка может немного исказить порядок)
    const top = [];
    for (let r = rmin; r <= rmax; r += 0.5)
      for (let cy = Math.max(cyA, r + 2); cy <= cyB; cy += 1)
        for (let cx = Math.max(cxA, r + 2); cx <= cxB; cx += 1) {
          const sc = ringScore(sm, cx, cy, r);
          if (sc <= 0 || (top.length >= 8 && sc <= top[top.length - 1].s)) continue;
          const j = top.findIndex(t => Math.abs(t.cx - cx) <= 3 && Math.abs(t.cy - cy) <= 3 && Math.abs(t.r - r) <= 3);
          if (j >= 0) { if (sc > top[j].s) top[j] = { s: sc, cx, cy, r }; else continue; }
          else top.push({ s: sc, cx, cy, r });
          top.sort((a, b) => b.s - a.s); if (top.length > 8) top.pop();
        }
    if (!top.length) return null;
    // уточнение в полном разрешении
    const full = await lum(0, 0, rw, rh, rw, rh), st = 1 / f;
    let fb = { s: -1 };
    for (const best of top) {
      const b0 = { cx: best.cx / f, cy: best.cy / f, r: best.r / f };
      for (let r = b0.r - st; r <= b0.r + st; r += 0.5) for (let cy = b0.cy - st; cy <= b0.cy + st; cy += 0.5) for (let cx = b0.cx - st; cx <= b0.cx + st; cx += 0.5) {
        const sc = ringScore(full, cx, cy, r); if (sc > fb.s) fb = { s: sc, cx, cy, r };
      }
    }
    return { cx: fb.cx, cy: fb.cy, r: fb.r, score: fb.s };
  }
  const api = { ringScore, detect };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HSRRing = api;
})(typeof self !== 'undefined' ? self : this);
