// Поток расчётного движка «Персонажи и реликвии» (HSR Optimizer, MIT). Загружает engine.mjs из активного пакета.
import { parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';

let E = null;
const silent = () => {};
console.log = silent; console.info = silent; console.debug = silent; // движок много пишет в консоль
async function load() {
  if (E) return E;
  E = await import(pathToFileURL(workerData.engine).href);
  E.init();
  return E;
}
const ops = {
  init: async () => ({ n: (await load()).init(), bridge: E.BRIDGE_VERSION }),
  convertEnka: async (avatars) => { await load(); return avatars.map((a) => { try { return E.convertEnka(a); } catch (e) { return null; } }); },
  parseScanner: async (json) => { await load(); return E.parseScanner(json); },
  augment: async (relics) => { await load(); return relics.map((r) => { try { return E.augment(r); } catch (e) { return null; } }); },
  // «?» у 5★ — основной стат реликвии этому персонажу не нужен (потенциал 0): такие варианты в подсказку «кому подходит» не берём
  scoreRelics: async ({ relics, chars, top }) => {
    await load(); const n = top || 3;
    return E.scoreRelics(relics, chars, chars.length).map((x, i) => {
      if (!x) return x;
      const g = relics[i] && relics[i].grade; // у 4★ и ниже рейтинг всегда «?» — их не фильтруем
      return { ...x, top: (x.top || []).filter((t) => (g != null && g !== 5) || t.best > 0).slice(0, n) };
    });
  },
  simulate: async ({ ch, ct, team }) => { await load(); return E.simulate(ch, ct || 'dps', team); },
  analyze: async ({ ch, ct, up, team }) => { await load(); return E.analyze(ch, ct || 'dps', up !== false, team); },
};
// результаты могут содержать типизированные массивы и функции — приводим к простому JSON
const plain = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'function' ? undefined : (ArrayBuffer.isView(x) ? undefined : x))));
parentPort.on('message', async ({ id, op, args }) => {
  try {
    if (!ops[op]) throw new Error('unknown op ' + op);
    const r = await ops[op](args);
    parentPort.postMessage({ id, ok: true, r: plain(r === undefined ? null : r) });
  } catch (e) {
    parentPort.postMessage({ id, ok: false, e: String(e && e.message || e) });
  }
});
