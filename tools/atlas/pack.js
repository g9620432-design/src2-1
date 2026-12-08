// Сборка атласа: app/renderer/atlas.bin
//  S-уровень (DD=32, один поток deflate) — грубый просмотр всех карт;
//  V-уровень (DD=64, отдельный deflate на этаж) — точная проверка кандидатов.
// node pack.js [DDS] [DDV] [out]
const fs = require('fs'), zlib = require('zlib');
const L = require('./lib');
(async () => {
  const DDS = Number(process.argv[2] || 32), DDV = Number(process.argv[3] || 64);
  const out = process.argv[4] || '/data/sr/app/renderer/atlas.bin';
  const t0 = Date.now();
  const S = await L.buildAll(DDS);
  const V = await L.buildAll(DDV);
  let offS = 0, offV = 0;
  const vBlobs = [];
  const floors = S.map((f, i) => {
    const v = V[i];
    if (v.mid !== f.mid || v.id !== f.id) throw new Error('order');
    const vb = zlib.deflateSync(Buffer.from(v.gray), { level: 9 });
    vBlobs.push(vb);
    const m = { mid: f.mid, id: f.id, w: f.w, h: f.h, z: f.z, src: f.src, img: f.img, s: { aw: f.aw, ah: f.ah, off: offS }, v: { aw: v.aw, ah: v.ah, off: offV, len: vb.length } };
    offS += f.gray.length; offV += vb.length;
    return m;
  });
  const sComp = zlib.deflateSync(Buffer.concat(S.map(f => Buffer.from(f.gray))), { level: 9 });
  const head = Buffer.from(JSON.stringify({ v: 2, DDS, DDV, built: new Date().toISOString().slice(0, 10), n: floors.length, sRaw: offS, sLen: sComp.length, floors }), 'utf8');
  const pre = Buffer.alloc(8); pre.write('HSRA', 0, 'ascii'); pre.writeUInt32LE(head.length, 4);
  fs.writeFileSync(out, Buffer.concat([pre, head, sComp, ...vBlobs]));
  console.log('atlas', out, 'S', DDS, 'V', DDV, 'floors', floors.length, 'S MB', (sComp.length / 1e6).toFixed(2), 'V MB', (offV / 1e6).toFixed(2), 's', (Date.now() - t0) / 1000);
})();
