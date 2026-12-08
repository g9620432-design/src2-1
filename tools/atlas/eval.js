// Оценка определения карты по настоящим мини-картам (скриншоты игроков) среди ВСЕХ карт
// ATLAS=/data/sr/tmp/atlas.bin GOOD=1 N=60 node eval.js
const fs = require('fs');
const H = require('/data/sr/real/harness');
const { readAtlas } = require('./read');
const { Detector } = require('/data/sr/app/renderer/detector.js');
const Z = require('/data/sr/app/data/minimap-zoom.json');
const KS = ['kscan0.log', 'kscan1.log'].flatMap(f => fs.readFileSync('/data/sr/real/' + f, 'utf8').split('\n').filter(l => l[0] === '{').map(JSON.parse));
(async () => {
  const A = readAtlas(process.env.ATLAS || '/data/sr/tmp/atlas.bin');
  const det = new Detector({ DDS: A.DDS, DDV: A.DDV, vLoad: A.vLoad, vCacheMax: 400e6 });
  if (process.env.OPTS) Object.assign(det, JSON.parse(process.env.OPTS));
  for (const f of A.floors) det.add({ ...f });
  const t0 = Date.now();
  for (const f of det.floors.values()) det.feat(f);
  console.log('features', Date.now() - t0, 'ms');
  const best = new Map();
  for (const r of KS) { const p = best.get(r.key); if (!p || r.score > p.score) best.set(r.key, r); }
  const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  let S = H.samples(0);
  S.sort((a, b) => hash(a.key) - hash(b.key));
  const isGood = s => { const r = best.get(s.key); return !!(r && r.score >= 0.55 && r.d <= 0.8); };
  if (process.env.GOOD === '1') S = S.filter(isGood);
  if (process.env.GOOD === '0') S = S.filter(s => !isGood(s));
  if (process.env.W) S = S.filter(s => process.env.W.split(',').map(Number).includes(s.wid));
  S = S.slice(Number(process.env.SKIP || 0), Number(process.env.SKIP || 0) + Number(process.env.N || 1e9));
  const mode = process.env.MODE || 'table';
  const res = [];
  for (const s of S) {
    const r = best.get(s.key), good = isGood(s);
    const mini = await H.miniFrom(s.key, s.ring, {});
    const tmid = good ? r.mid : s.mk.mid;
    const twid = H.mapById.get(tmid).wid;
    const cands = [...H.mapById.values()].map(mp => {
      let rel = 1, md = Z.maps[mp.mid] ? mode : 'loose';
      if (process.env.ORACLE && good && mp.mid === r.mid) { rel = r.k / (Z.maps[mp.mid] || Z.worlds[mp.wid] || 1.1); md = 'fixed'; }
      // группы: PRIO=world — сначала мир истинной карты (как «текущий мир» в программе)
      const group = process.env.PRIO === 'world' ? (mp.wid === twid ? 0 : 1) : 0;
      return { mid: mp.mid, rel, mode: md, floors: mp.overlays.map(o => o.id), group };
    });
    const early = process.env.EARLY ? JSON.parse(process.env.EARLY) : null;
    const d = await det.detect(mini, cands, { keepAll: true, early, perFloor: process.env.PF ? Number(process.env.PF) : undefined, verifyTop: process.env.VT ? Number(process.env.VT) : undefined });
    const top = d.top;
    const perMap = new Map(); for (const x of d.all || []) if (!perMap.has(x.mid) || perMap.get(x.mid) < x.score) perMap.set(x.mid, x.score);
    const rank = [...perMap.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]).indexOf(tmid);
    let ok = !!(top && top.mid === tmid), posOk = null, dist = null;
    if (ok && good) { dist = Math.hypot(top.x - r.x, top.y - r.y) / (top.D0 / 2); posOk = dist < 0.7; }
    const own = (d.all || []).filter(x => x.mid === tmid && (!good || Math.hypot(x.x - r.x, x.y - r.y) < x.D0 * 0.35)).sort((a, b) => b.score - a.score)[0];
    res.push({ key: s.key, wid: s.wid, mid: tmid, good, ok, posOk, dist: dist && +dist.toFixed(2), score: top ? +top.score.toFixed(3) : 0, margin: +(d.margin || 0).toFixed(3), topMid: top && top.mid, ownScore: own ? +own.score.toFixed(3) : null, rank, ks: r ? +r.score.toFixed(2) : null, ms: d.ms, ver: d.verified, early: d.early, sd: +mini.sd.toFixed(1) });
    if (process.env.V) console.log(JSON.stringify(res[res.length - 1]));
  }
  const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '-';
  const sum = (name, v) => {
    if (!v.length) return;
    const n = v.length, ok = v.filter(x => x.ok && x.posOk !== false).length;
    const ms = Math.round(v.reduce((a, x) => a + x.ms, 0) / Math.max(1, n));
    let line = `${name.padEnd(6)} n=${n} top1=${pct(ok, n)} ms=${ms}`;
    for (const [T, M] of [[0.6, 0.06], [0.65, 0.08], [0.7, 0.08], [0.7, 0.12], [0.75, 0.1]]) {
      const acc = v.filter(x => x.score >= T && x.margin >= M), g = acc.filter(x => x.ok && x.posOk !== false);
      line += ` | ${T}/${M}: acc ${pct(acc.length, n)} prec ${pct(g.length, acc.length)}`;
    }
    console.log(line);
  };
  sum('good', res.filter(x => x.good));
  { const g = res.filter(x => x.good); const q = k => pct(g.filter(x => x.rank >= 0 && x.rank < k).length, g.length);
    if (g.length) console.log('rank of true map: top1', q(1), 'top3', q(3), 'top5', q(5), 'found-at-truth', pct(g.filter(x => x.ownScore != null).length, g.length)); }
  sum('other', res.filter(x => !x.good));
  for (const w of [...new Set(res.map(x => x.wid))].sort()) sum('w' + w, res.filter(x => x.wid === w && x.good));
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(res));
  console.log('total s', ((Date.now() - t0) / 1000).toFixed(0));
})();
