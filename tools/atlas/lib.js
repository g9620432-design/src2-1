// Построение «атласа» для быстрого определения карты: каждая карта уменьшена так,
// чтобы диаметр мини-карты был DD пикселей (по табличному масштабу этой карты).
const fs = require('fs'), path = require('path');
const sharp = require('/vercel/sandbox/node_modules/sharp');
const MC = require('/data/sr/app/renderer/match-core.js');
const MAPS = require('/data/sr/app/data/maps.json');
const Z = require('/data/sr/app/data/minimap-zoom.json');
const BG = [20, 22, 30];
const IMG_DIR = '/data/sr/real/maps';
const DEF_Z = 1.1;
function zoomOf(m) { return Z.maps[m.mid] || Z.worlds[m.wid] || DEF_Z; }
function srcOf(m) { return Z.maps[m.mid] ? 'table' : 'guess'; }
// D0 — диаметр мини-карты в px полного изображения карты при табличном масштабе
function d0Of(m) { return 2 / (zoomOf(m) / 95); }
async function floorAtlas(m, o, DD) {
  const [w, h] = o.size.split('x').map(Number);
  const A = Math.min(1, DD / d0Of(m));
  const aw = Math.max(8, Math.round(w * A)), ah = Math.max(8, Math.round(h * A));
  const file = path.join(IMG_DIR, path.basename(o.img));
  const { data } = await sharp(file).ensureAlpha().resize(aw, ah, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  const g = MC.toGray(data, aw, ah, BG);
  const u8 = new Uint8Array(aw * ah);
  for (let i = 0; i < u8.length; i++) u8[i] = Math.max(0, Math.min(255, Math.round(g[i])));
  return { mid: m.mid, wid: m.wid, id: o.id, w, h, aw, ah, sx: aw / w, sy: ah / h, z: zoomOf(m), src: srcOf(m), img: path.basename(o.img), gray: u8 };
}
async function buildAll(DD, filter) {
  const out = [];
  for (const m of MAPS.maps) {
    if (filter && !filter(m)) continue;
    for (const o of m.overlays) out.push(await floorAtlas(m, o, DD));
  }
  return out;
}
module.exports = { floorAtlas, buildAll, zoomOf, srcOf, d0Of, MAPS, Z, BG };
