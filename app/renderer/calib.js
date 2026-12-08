'use strict';
(async () => {
  const api = window.api;
  const ov = document.getElementById('ov');
  const ctx = ov.getContext('2d');
  const mag = document.getElementById('mag');
  const mctx = mag.getContext('2d');
  const img = document.getElementById('shot');
  const info = document.getElementById('info');
  const warn = document.getElementById('warn');
  const panel = document.getElementById('panel');

  let st = {};
  try { st = await api.invoke('calib:get') || {}; } catch (e) { st = {}; }
  const shot = st.shot || {};
  const prev = st.calib || null;
  let imgReady = false;

  // Мини-карта HSR при 1920×1080: центр ≈ (118, 125), радиус ≈ 88 px; масштабируется по высоте экрана.
  function defaults() {
    const W = innerWidth, H = innerHeight;
    return { x: 118 / 1080 * H, y: 125 / 1080 * H, r: 88 / 1080 * H };
  }
  let c = defaults();
  if (prev && prev.r) c = { x: prev.cx * innerWidth, y: prev.cy * innerHeight, r: prev.r * innerHeight };

  // Автопоиск круга мини-карты на снимке: устойчивый перепад яркости вдоль окружности
  function lumArr(x0, y0, w, h, dw, dh) {
    const cv = document.createElement('canvas'); cv.width = dw; cv.height = dh;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, x0, y0, w, h, 0, 0, dw, dh);
    const d = cx.getImageData(0, 0, dw, dh).data, L = new Float32Array(dw * dh);
    for (let i = 0, j = 0; i < L.length; i++, j += 4) L[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
    return { L, w: dw, h: dh };
  }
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
  function detectRing() {
    if (!imgReady) return null;
    const H0 = img.naturalHeight, W0 = img.naturalWidth;
    const rw = Math.min(W0, Math.round(0.5 * H0)), rh = Math.round(0.42 * H0);
    const f = Math.min(1, 360 / H0), h = H0 * f;
    const sm = lumArr(0, 0, rw, rh, Math.max(8, Math.round(rw * f)), Math.max(8, Math.round(rh * f)));
    let best = { s: -1 };
    for (let r = 0.072 * h; r <= 0.118 * h; r += 0.5)
      for (let cy = 0.105 * h; cy <= 0.185 * h; cy += 1)
        for (let cx = 0.085 * h; cx <= 0.165 * h; cx += 1) {
          if (cy - r < 2 || cx - r < 2) continue;
          const sc = ringScore(sm, cx, cy, r); if (sc > best.s) best = { s: sc, cx, cy, r };
        }
    if (best.s < 0) return null;
    // уточнение в полном разрешении
    const b0 = { cx: best.cx / f, cy: best.cy / f, r: best.r / f }, st = 1 / f;
    const full = lumArr(0, 0, rw, rh, rw, rh);
    let fb = { s: -1 };
    for (let r = b0.r - st; r <= b0.r + st; r += 0.5) for (let cy = b0.cy - st; cy <= b0.cy + st; cy += 0.5) for (let cx = b0.cx - st; cx <= b0.cx + st; cx += 0.5) {
      const sc = ringScore(full, cx, cy, r); if (sc > fb.s) fb = { s: sc, cx, cy, r };
    }
    return { x: fb.cx / W0 * innerWidth, y: fb.cy / H0 * innerHeight, r: fb.r / H0 * innerHeight, score: fb.s };
  }
  function autoFind(silent) {
    const r = detectRing();
    if (r && r.score >= 9) {
      c = { x: r.x, y: r.y, r: r.r }; draw();
      warn.style.display = 'block'; warn.style.color = '#5fd38a';
      warn.textContent = 'Круг мини-карты найден автоматически — проверьте, что он совпадает с краем карты, и нажмите Enter.';
      return true;
    }
    if (!silent) { warn.style.display = 'block'; warn.style.color = ''; warn.textContent = 'Автоматически найти мини-карту не удалось — совместите круг вручную.'; }
    return false;
  }

  if (shot.dataUrl) {
    img.onload = () => { imgReady = true; if (!prev || !prev.r) autoFind(true); draw(); };
    img.src = shot.dataUrl;
  } else {
    warn.style.display = 'block';
    warn.textContent = 'Не удалось сделать снимок экрана. Можно указать круг вслепую или закрыть окно (Esc) и повторить.';
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    ov.width = Math.round(innerWidth * dpr); ov.height = Math.round(innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function clamp() {
    const H = innerHeight, W = innerWidth;
    c.r = Math.max(15, Math.min(c.r, H * 0.45));
    c.x = Math.max(c.r, Math.min(W - c.r, c.x));
    c.y = Math.max(c.r, Math.min(H - c.r, c.y));
  }

  function draw() {
    clamp();
    const W = innerWidth, H = innerHeight;
    ctx.clearRect(0, 0, W, H);
    // затемнение вокруг круга
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
    ctx.restore();
    // кольцо
    ctx.lineWidth = 2; ctx.strokeStyle = '#45d0bf';
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(69,208,191,.6)';
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 0.92, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // перекрестие в центре
    ctx.strokeStyle = '#f0c35e'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(c.x - 8, c.y); ctx.lineTo(c.x + 8, c.y);
    ctx.moveTo(c.x, c.y - 8); ctx.lineTo(c.x, c.y + 8);
    ctx.stroke();
    // ручка размера
    ctx.fillStyle = '#45d0bf';
    ctx.beginPath(); ctx.arc(c.x + c.r * Math.SQRT1_2, c.y + c.r * Math.SQRT1_2, 6, 0, Math.PI * 2); ctx.fill();

    const sw = shot.size ? shot.size.width : W, sh = shot.size ? shot.size.height : H;
    info.textContent = `Центр: ${Math.round(c.x / W * sw)}, ${Math.round(c.y / H * sh)} · радиус: ${Math.round(c.r / H * sh)} px (экран ${sw}×${sh})`;
    drawMag();
    placePanel();
  }

  function drawMag() {
    const Z = 2.2;
    const size = mag.width;
    // лупа справа от круга, иначе снизу
    let mx = c.x + c.r + 24, my = c.y - size / 2;
    if (mx + size > innerWidth - 8) mx = c.x - c.r - 24 - size;
    if (mx < 8) { mx = c.x - size / 2; my = c.y + c.r + 24; }
    my = Math.max(8, Math.min(innerHeight - size - 8, my));
    mag.style.left = mx + 'px'; mag.style.top = my + 'px';
    mctx.clearRect(0, 0, size, size);
    mctx.fillStyle = '#000'; mctx.fillRect(0, 0, size, size);
    // показываем область круга в увеличении так, чтобы край круга был виден
    const half = Math.max(c.r * 1.12, size / 2 / Z);
    const sc = size / (2 * half);
    if (imgReady) {
      const kx = img.naturalWidth / innerWidth, ky = img.naturalHeight / innerHeight;
      mctx.imageSmoothingEnabled = true;
      mctx.drawImage(img, (c.x - half) * kx, (c.y - half) * ky, 2 * half * kx, 2 * half * ky, 0, 0, size, size);
    }
    mctx.strokeStyle = '#45d0bf'; mctx.lineWidth = 2;
    mctx.beginPath(); mctx.arc(size / 2, size / 2, c.r * sc, 0, Math.PI * 2); mctx.stroke();
    mctx.strokeStyle = '#f0c35e'; mctx.lineWidth = 1;
    mctx.beginPath();
    mctx.moveTo(size / 2 - 10, size / 2); mctx.lineTo(size / 2 + 10, size / 2);
    mctx.moveTo(size / 2, size / 2 - 10); mctx.lineTo(size / 2, size / 2 + 10);
    mctx.stroke();
  }

  function placePanel() {
    // убираем панель, если она перекрывает круг/лупу
    const pr = panel.getBoundingClientRect();
    const overlap = c.y - c.r < pr.bottom + 10 && c.x + c.r > pr.left - 10 && c.x - c.r < pr.right + 10;
    panel.style.top = overlap ? '' : '18px';
    panel.style.bottom = overlap ? '18px' : '';
  }

  // мышь
  let drag = null;
  ov.addEventListener('mousedown', (e) => {
    const d = Math.hypot(e.clientX - c.x, e.clientY - c.y);
    if (Math.abs(d - c.r) < 12) drag = { mode: 'r' };
    else if (d < c.r) drag = { mode: 'm', dx: e.clientX - c.x, dy: e.clientY - c.y };
    else { c.x = e.clientX; c.y = e.clientY; drag = { mode: 'm', dx: 0, dy: 0 }; draw(); }
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) {
      const d = Math.hypot(e.clientX - c.x, e.clientY - c.y);
      ov.style.cursor = Math.abs(d - c.r) < 12 ? 'nwse-resize' : d < c.r ? 'move' : 'crosshair';
      return;
    }
    if (drag.mode === 'm') { c.x = e.clientX - drag.dx; c.y = e.clientY - drag.dy; }
    else c.r = Math.hypot(e.clientX - c.x, e.clientY - c.y);
    draw();
  });
  window.addEventListener('mouseup', () => { drag = null; });
  ov.addEventListener('wheel', (e) => {
    e.preventDefault();
    const step = e.shiftKey ? 4 : 1;
    c.r += (e.deltaY < 0 ? 1 : -1) * step;
    draw();
  }, { passive: false });

  function save() {
    clamp();
    const calib = { cx: +(c.x / innerWidth).toFixed(5), cy: +(c.y / innerHeight).toFixed(5), r: +(c.r / innerHeight).toFixed(5), aspect: +(innerWidth / innerHeight).toFixed(4) };
    const resetScale = !prev || !prev.r || Math.abs(prev.r - calib.r) / prev.r > 0.02;
    api.invoke('calib:done', { calib, displayId: shot.displayId, resetScale });
  }
  function cancel() { api.invoke('calib:done', null); }

  window.addEventListener('keydown', (e) => {
    const s = e.shiftKey ? 10 : 1;
    if (e.key === 'Enter') { e.preventDefault(); save(); return; }
    if (e.key === 'Escape') { e.preventDefault(); cancel(); return; }
    if (e.key === 'ArrowLeft') c.x -= s;
    else if (e.key === 'ArrowRight') c.x += s;
    else if (e.key === 'ArrowUp') c.y -= s;
    else if (e.key === 'ArrowDown') c.y += s;
    else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') c.r += s;
    else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') c.r -= s;
    else return;
    e.preventDefault();
    draw();
  });
  document.getElementById('bSave').onclick = save;
  document.getElementById('bCancel').onclick = cancel;
  document.getElementById('bReset').onclick = () => { c = defaults(); draw(); };
  document.getElementById('bAuto').onclick = () => autoFind(false);
  window.addEventListener('resize', resize);
  resize();
})();
