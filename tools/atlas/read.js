// чтение атласа в Node (для тестов)
const fs = require('fs'), zlib = require('zlib');
function readAtlas(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'HSRA') throw new Error('bad atlas');
  const hl = b.readUInt32LE(4);
  const head = JSON.parse(b.toString('utf8', 8, 8 + hl));
  const p0 = 8 + hl;
  const sRaw = zlib.inflateSync(b.subarray(p0, p0 + head.sLen));
  const vBase = p0 + head.sLen;
  const floors = head.floors.map(m => ({
    mid: m.mid, id: m.id, w: m.w, h: m.h, z: m.z, src: m.src, img: m.img,
    aw: m.s.aw, ah: m.s.ah, gray: new Uint8Array(sRaw.buffer, sRaw.byteOffset + m.s.off, m.s.aw * m.s.ah),
    v: { aw: m.v.aw, ah: m.v.ah, blob: b.subarray(vBase + m.v.off, vBase + m.v.off + m.v.len) },
  }));
  return { ...head, floors, vLoad: async (f) => new Uint8Array(zlib.inflateSync(f.v.blob)) };
}
module.exports = { readAtlas };
