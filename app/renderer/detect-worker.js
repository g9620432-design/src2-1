/* Web Worker: определение локации по мини-карте среди всех карт.
   Карты заранее уменьшены и упакованы в atlas.bin (см. tools/atlas/pack.js);
   карты, которых нет в атласе (новые с сайта), собираются на лету из изображения.
   Потоков может быть несколько: каждый отвечает за свою часть карт (part.i из part.n). */
importScripts('match-core.js', 'detector.js');
const MC = self.MatchCore;
const { Detector } = self.DetectorLib;
const BG = [20, 22, 30];
let det = null, loadP = null, atlasInfo = null;
let part = { i: 0, n: 1 };
const atlasMeta = new Map(); // все этажи атласа (и чужой части): key -> {w, h, img}
const minis = new Map();     // кадры текущего поиска: fid -> подготовленный кадр
const hashKey = (k) => { let h = 2166136261; for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mine = (key) => part.n <= 1 || ((part.assign && part.assign[key] != null) ? part.assign[key] : hashKey(key) % part.n) === part.i;
const building = new Map(); // key -> Promise
const failed = new Map();   // key -> время ошибки
let warmList = [], warmRunning = false;

async function inflate(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
const vLoad = async (f) => f.v.gray || inflate(f.v.blob);

function loadAtlas() {
  if (loadP) return loadP;
  loadP = (async () => {
    const t0 = performance.now();
    try {
      const r = await fetch('atlas.bin');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = new Uint8Array(await r.arrayBuffer());
      if (String.fromCharCode(buf[0], buf[1], buf[2], buf[3]) !== 'HSRA') throw new Error('bad atlas');
      const hl = new DataView(buf.buffer, buf.byteOffset, 8).getUint32(4, true);
      const head = JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + hl)));
      const p0 = 8 + hl, vBase = p0 + head.sLen;
      const sRaw = await inflate(buf.subarray(p0, p0 + head.sLen));
      det = new Detector({ DDS: head.DDS, DDV: head.DDV, vLoad, vCacheMax: part.n > 1 ? 180e6 / part.n : 140e6 });
      det.dropGray = true;
      for (const m of head.floors) {
        const key = Detector.key(m.mid, m.id);
        atlasMeta.set(key, { w: m.w, h: m.h, img: m.img });
        if (!mine(key)) continue;
        // копии своих данных — общий буфер атласа после загрузки освобождается
        det.add({
          mid: m.mid, id: m.id, w: m.w, h: m.h, z: m.z, img: m.img, aw: m.s.aw, ah: m.s.ah,
          gray: part.n > 1 ? sRaw.slice(m.s.off, m.s.off + m.s.aw * m.s.ah) : sRaw.subarray(m.s.off, m.s.off + m.s.aw * m.s.ah),
          v: { aw: m.v.aw, ah: m.v.ah, blob: part.n > 1 ? buf.slice(vBase + m.v.off, vBase + m.v.off + m.v.len) : buf.subarray(vBase + m.v.off, vBase + m.v.off + m.v.len) },
        });
      }
      atlasInfo = { n: head.floors.length, mine: det.floors.size, built: head.built, ms: Math.round(performance.now() - t0) };
    } catch (e) {
      det = new Detector({ DDS: 32, DDV: 64, vLoad, vCacheMax: part.n > 1 ? 180e6 / part.n : 140e6 });
      det.dropGray = true;
      atlasInfo = { n: 0, err: String(e && e.message || e), ms: Math.round(performance.now() - t0) };
    }
    postMessage({ type: 'atlasReady', ...atlasInfo });
    return det;
  })();
  return loadP;
}

const base = (u) => String(u || '').split(/[?#]/)[0].split('/').pop();
// этаж из атласа подходит, если изображение карты не менялось
function usable(f, fl) { return f && !f.bad && f.w === fl.w && f.h === fl.h && (!fl.img || !f.img || f.img === base(fl.img)); }
function zOfMap(mid, fallback) {
  for (const f of det.floors.values()) if (f.mid === mid && !f.rt) return f.z;
  return fallback;
}
// сборка этажа из изображения карты (для карт, которых нет в атласе)
function buildFloor(mid, fl, z) {
  const key = Detector.key(mid, fl.id);
  if (building.has(key)) return building.get(key);
  const p = (async () => {
    const r = await fetch(fl.url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const blob = await r.blob();
    const d0 = 2 / (z / 95);
    const AV = Math.min(1, det.DDV / d0), AS = Math.min(1, det.DDS / d0);
    const vw = Math.max(8, Math.round(fl.w * AV)), vh = Math.max(8, Math.round(fl.h * AV));
    const sw = Math.max(8, Math.round(fl.w * AS)), sh = Math.max(8, Math.round(fl.h * AS));
    const bmp = await createImageBitmap(blob, { resizeWidth: vw, resizeHeight: vh, resizeQuality: 'high', premultiplyAlpha: 'none' });
    const cv = new OffscreenCanvas(vw, vh);
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0); bmp.close && bmp.close();
    const gv = MC.toGray(ctx.getImageData(0, 0, vw, vh).data, vw, vh, BG);
    const gs = MC.resizeGray(gv, vw, vh, sw, sh);
    const u8 = (g) => { const o = new Uint8Array(g.length); for (let i = 0; i < g.length; i++) o[i] = g[i] < 0 ? 0 : g[i] > 255 ? 255 : g[i]; return o; };
    det.vCache.delete(key);
    return det.add({ mid, id: fl.id, w: fl.w, h: fl.h, z, img: base(fl.img), aw: sw, ah: sh, gray: u8(gs), v: { aw: vw, ah: vh, gray: u8(gv) }, rt: true });
  })();
  building.set(key, p);
  p.catch(() => { failed.set(key, Date.now()); }).finally(() => building.delete(key));
  return p;
}
// этаж для поиска: из атласа, уже собранный, или собрать (wait — ждать сборки)
async function floorFor(c, fl, wait) {
  const key = Detector.key(c.mid, fl.id);
  const f = det.floors.get(key);
  if (usable(f, fl)) return f;
  if (!mine(key)) return null; // этаж другого потока
  const am = atlasMeta.get(key);
  if (!f && am && usable(am, fl)) return null;
  if (failed.has(key) && Date.now() - failed.get(key) < 60000) return null;
  const p = buildFloor(c.mid, fl, zOfMap(c.mid, c.z || 1.1));
  if (!wait) return null;
  try { return await p; } catch (e) { return null; }
}

// фоновая подготовка признаков (сначала — карты текущего мира)
async function warm() {
  if (warmRunning) return;
  warmRunning = true;
  try {
    // сначала ближние группы; признаки — для всех карт, полутон V — пока хватает кэша (дальние группы тоже)
    while (warmList.length) {
      warmList.sort((a, b) => (a.c.group || 0) - (b.c.group || 0));
      const later = [];
      while (warmList.length) {
        const it = warmList.shift();
        const f = await floorFor(it.c, it.fl, true);
        if (f) { det.feat(f); if ((it.c.group || 0) <= 1) await det.vGray(f); else later.push(f); } // текущий мир — держим готовым целиком
        await new Promise(r => setTimeout(r, 0));
      }
      for (const f of later) {
        if (warmList.length) break; // пришёл новый список — начнём заново
        const sz = f.v ? f.v.aw * f.v.ah : 0;
        if (!sz || det.vCache.has(f.key) || det.vBytes + sz > det.vCacheMax * 0.92) continue;
        await det.vGray(f);
        await new Promise(r => setTimeout(r, 0));
      }
    }
  } finally { warmRunning = false; }
}

function bitmapToMini(bmp) {
  const w = bmp.width, h = bmp.height;
  const cv = new OffscreenCanvas(w, h);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0); bmp.close && bmp.close();
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return { gray: g, w, h, rgba: d, ch: 4 };
}

async function detect(msg) {
  await loadAtlas();
  let mini = minis.get(msg.fid);
  if (!mini) {
    if (!msg.bitmap) throw new Error('no frame');
    mini = bitmapToMini(msg.bitmap);
    minis.set(msg.fid, mini);
    while (minis.size > 2) minis.delete(minis.keys().next().value);
  }
  const cands = [], byMid = new Map();
  for (const c of msg.cands) {
    const ids = [];
    let z = null;
    for (const fl of c.floors) {
      // ближние группы (текущая локация, тот же мир) ждут сборки недостающих этажей, остальные — нет
      const f = await floorFor(c, fl, (c.group || 0) <= 1);
      if (f) { ids.push(fl.id); z = z || f.z; }
    }
    if (!ids.length) continue;
    byMid.set(c.mid, c);
    const rel = c.k > 0 ? c.k / (z / 95) : 1;
    cands.push({ mid: c.mid, rel, mode: c.mode || 'table', floors: ids, group: 0, k: c.k });
  }
  const d = await det.detect(mini, cands, { keepAll: true });
  const pick = (r) => { const c = byMid.get(r.mid) || {}; return { mid: r.mid, floor: r.floor, score: r.score, x: r.x, y: r.y, D0: r.D0, mu: r.mu, group: c.group || 0, k: c.k > 0 ? c.k * r.mu : null }; };
  return { all: (d.all || []).map(pick), ms: d.ms, scanned: d.scanned || 0, reason: d.reason || null, sd: mini.sd, prof: d.prof, ver: d.verified };
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  try {
    if (msg.type === 'init') { if (msg.part) part = msg.part; await loadAtlas(); }
    else if (msg.type === 'drop') { minis.delete(msg.fid); }
    else if (msg.type === 'warm') {
      await loadAtlas();
      warmList = [];
      for (const c of msg.cands || []) for (const fl of c.floors) if (mine(Detector.key(c.mid, fl.id))) warmList.push({ c, fl });
      warm();
    } else if (msg.type === 'detect') {
      const r = await detect(msg);
      postMessage({ type: 'detected', id: msg.id, ...r });
    }
  } catch (e) {
    postMessage({ type: 'error', id: msg.id, what: msg.type, message: String(e && e.message || e) });
  }
};
