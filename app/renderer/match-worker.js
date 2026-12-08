/* Web Worker: подготовка карт и поиск позиции по кадрам мини-карты */
importScripts('match-core.js', 'locator.js');
const MC = self.MatchCore;
const { Locator, baseFactor, arrowHeading } = self.LocatorLib;
const BG = [20, 22, 30];

let loc = new Locator({ scale: 1, R: 95, minScore: 0.38 });
let mapKey = null;
let loadingKey = null;
const baseCache = new Map(); // url -> {base,bw,bh,w,h}

// key — для какой карты грузим: если карта уже сменилась, тяжёлую работу пропускаем
async function loadBase(url, w, h, key) {
  const ck = url;
  if (baseCache.has(ck)) { const c = baseCache.get(ck); baseCache.delete(ck); baseCache.set(ck, c); return { ...c, hit: true }; }
  const cancelled = () => key && loadingKey !== key;
  const T = [performance.now()];
  const r = await fetch(url);
  if (!r.ok) throw new Error('Не удалось загрузить карту: HTTP ' + r.status);
  const blob = await r.blob();
  T.push(performance.now());
  if (cancelled()) throw new Error('cancel');
  const fB = baseFactor(w, h);
  const bw = Math.max(8, Math.round(w * fB)), bh = Math.max(8, Math.round(h * fB));
  const bmp = await createImageBitmap(blob, { resizeWidth: bw, resizeHeight: bh, resizeQuality: 'high', premultiplyAlpha: 'none' });
  T.push(performance.now());
  if (cancelled()) { bmp.close && bmp.close(); throw new Error('cancel'); }
  const cv = new OffscreenCanvas(bw, bh);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  bmp.close && bmp.close();
  const data = ctx.getImageData(0, 0, bw, bh).data;
  const base = MC.toGray(data, bw, bh, BG);
  T.push(performance.now());
  const out = { base, bw, bh, w, h, tm: T.slice(1).map((t, i) => Math.round(t - T[i])) };
  // кэшируем последние 8 этажей полного качества (возврат на недавнюю карту — мгновенно)
  if (baseCache.size >= 8) baseCache.delete(baseCache.keys().next().value);
  baseCache.set(ck, out);
  return out;
}

// «отпечаток» мини-карты: средняя яркость блоков 16×16 внутри круга (без центра со стрелкой и без углов со сценой игры)
function sigOf(mini) {
  const N = 16, w = mini.w, h = mini.h, g = mini.gray, out = [];
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2;
  for (let by = 0; by < N; by++) for (let bx = 0; bx < N; bx++) {
    const x0 = Math.floor(bx * w / N), x1 = Math.floor((bx + 1) * w / N), y0 = Math.floor(by * h / N), y1 = Math.floor((by + 1) * h / N);
    const d = Math.hypot((x0 + x1) / 2 - cx, (y0 + y1) / 2 - cy) / R;
    if (d < 0.22 || d > 0.86) continue;
    let s = 0, n = 0;
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { s += g[y * w + x]; n++; }
    out.push(n ? s / n : 0);
  }
  return Float32Array.from(out);
}
function sigDiff(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
  return d / a.length;
}
// насколько мини-карта изменилась с прошлого кадра (персонаж идёт / стоит)
let prevSig = null;
function motion(sg) {
  const d = prevSig ? sigDiff(sg, prevSig) : null;
  prevSig = sg;
  return d == null || !isFinite(d) ? null : Math.round(d * 10) / 10;
}
// последний кадр, по которому позиция найдена: если мини-карта с тех пор не изменилась — персонаж стоит,
// позицию не пересчитываем (экономия процессора), только направление стрелки
let key = null;
const STILL = 0.45;

// доля «голубых» пикселей в центре — стрелка персонажа (её нет в меню, диалогах, на загрузочном экране)
function arrowFrac(mini) {
  const w = mini.w, h = mini.h, d = mini.rgba;
  if (!d) return null;
  const rr = Math.max(3, Math.round(Math.min(w, h) * 0.13)), cx = w >> 1, cy = h >> 1;
  let n = 0, k = 0;
  for (let y = cy - rr; y < cy + rr; y++) for (let x = cx - rr; x < cx + rr; x++) {
    const i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    n++;
    if (mx > 140 && mx - mn > 0.45 * mx && b > r + 64 && g > r + 38) k++;
  }
  return Math.round(k / n * 1000) / 1000;
}

function bitmapToGray(bmp) {
  const w = bmp.width, h = bmp.height;
  const cv = new OffscreenCanvas(w, h);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  bmp.close && bmp.close();
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return { gray: g, w, h, rgba: d, ch: 4 };
}

async function setMap(msg) {
  loadingKey = msg.mapKey;
  const t0 = performance.now();
  // сначала этаж, где персонаж (слежение начинается сразу), остальные догружаются в фоне
  const want = msg.seed ? msg.seed.floor : msg.floor;
  const order = msg.floors.slice().sort((a, b) => (b.id === want) - (a.id === want));
  const mk = (f, b) => ({ id: f.id, w: f.w, h: f.h, base: b.base, bw: b.bw, bh: b.bh });
  let b0;
  try { b0 = await loadBase(order[0].url, order[0].w, order[0].h, msg.mapKey); }
  catch (e) { if (loadingKey !== msg.mapKey) return; throw e; }
  if (loadingKey !== msg.mapKey) return; // карта сменилась во время загрузки
  // старые этажи больше не нужны: иначе смена масштаба перестроила бы их впустую (секунды на больших картах)
  loc.floors = []; key = null;
  if (msg.params) loc.setParams(msg.params);
  const t1 = performance.now();
  loc.setFloors([mk(order[0], b0)]);
  const tSet = Math.round(performance.now() - t1);
  if (msg.seed && order[0].id === msg.seed.floor) loc.last = { x: msg.seed.x, y: msg.seed.y, floor: msg.seed.floor, t: Date.now(), seed: true };
  mapKey = msg.mapKey;
  postMessage({ type: 'mapReady', mapKey, ms: Math.round(performance.now() - t0), floors: 1, tm: [...(b0.tm || []), tSet], bw: b0.bw, bh: b0.bh, hit: !!b0.hit, q: msg.sentAt ? Math.round(performance.timeOrigin + t0 - msg.sentAt) : null, tl: Math.round(t1 - t0), nf: msg.floors.length });
  // остальные этажи — по одному, чтобы не мешать слежению и не задерживать смену карты
  for (let i = 1; i < order.length; i++) {
    if (loadingKey !== msg.mapKey) return;
    let b;
    try { b = await loadBase(order[i].url, order[i].w, order[i].h, msg.mapKey); } catch (e) { continue; }
    if (loadingKey !== msg.mapKey) return;
    loc.addFloor(mk(order[i], b));
    await new Promise(r => setTimeout(r, 0));
  }
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  try {
    if (msg.type === 'setMap') await setMap(msg);
    else if (msg.type === 'params') loc.setParams(msg.params || {});
    else if (msg.type === 'reset') { loc.last = null; loc.pending = null; loc.vel = null; loc.lastOk = null; key = null; }
    else if (msg.type === 'frame') {
      const t0 = performance.now();
      const mini = bitmapToGray(msg.bitmap);
      const sg = sigOf(mini), mv = motion(sg), ar = arrowFrac(mini);
      if (msg.params) loc.setParams(msg.params);
      if (mapKey !== msg.mapKey) { key = null; postMessage({ type: 'fix', id: msg.id, ok: false, reason: 'loading', t: msg.t, mv, ar }); return; }
      // стрелки персонажа нет — это не мини-карта (меню, диалог, заставка): не ищем, чтобы не «прыгать»
      if (msg.gate && ar != null && ar < 0.005) { key = null; postMessage({ type: 'fix', id: msg.id, mapKey, ok: false, reason: 'noarrow', t: msg.t, mv, ar }); return; }
      const L0 = loc.last;
      if (key && key.mapKey === mapKey && !msg.forceGlobal && L0 && !L0.seed && L0.floor === key.fix.floor && msg.t - key.at < 2500 && msg.t >= key.at && sigDiff(sg, key.sig) < STILL) {
        const f = { ...key.fix, mode: 'static', vx: 0, vy: 0 };
        delete f.heading; delete f.headingQ;
        try { const hd = arrowHeading(mini.rgba, mini.w, mini.h, mini.ch || 4); if (hd) { f.heading = hd.deg; f.headingQ = hd.iou; } } catch (e) { /* без направления */ }
        L0.t = msg.t; loc.vel = null;
        postMessage({ type: 'fix', id: msg.id, mapKey, t: msg.t, ms: Math.round(performance.now() - t0), R: loc.R, mv, ar, ...f });
        return;
      }
      const r = loc.locate(mini, { t: msg.t, floor: msg.floor, autoFloor: msg.autoFloor, forceGlobal: msg.forceGlobal, noGlobal: msg.noGlobal });
      key = r.ok ? { sig: sg, at: msg.t, mapKey, fix: { ok: true, x: r.x, y: r.y, floor: r.floor, score: r.score, scale: r.scale } } : null;
      postMessage({ type: 'fix', id: msg.id, mapKey, t: msg.t, ms: Math.round(performance.now() - t0), R: loc.R, mv, ar, ...r });
    } else if (msg.type === 'findScale') {
      const mini = bitmapToGray(msg.bitmap);
      if (msg.params) loc.setParams(msg.params);
      const t0 = performance.now();
      let r = loc.findScale(mini, { floor: msg.floor, onProgress: (n) => postMessage({ type: 'progress', what: 'scale', n, total: 28 }) });
      if (!r.accepted && msg.floor != null && msg.allFloors && loc.floors.length > 1) r = loc.findScale(mini, { onProgress: (n) => postMessage({ type: 'progress', what: 'scale', n, total: 28 }) });
      postMessage({ type: 'scale', id: msg.id, ms: Math.round(performance.now() - t0), best: r.best, accepted: r.accepted, scale: loc.scale });
    } else if (msg.type === 'seed') {
      // позиция, найденная определением локации: следующий кадр проверит её локально
      if (msg.mapKey === mapKey && loc.floors.some(f => f.id === msg.floor)) { loc.last = { x: msg.x, y: msg.y, floor: msg.floor, t: Date.now(), seed: true }; loc.pending = null; loc.vel = null; key = null; }
    }
  } catch (e) {
    postMessage({ type: 'error', id: msg.id, what: msg.type, message: String(e && e.message || e) });
  }
};
postMessage({ type: 'ready' });
