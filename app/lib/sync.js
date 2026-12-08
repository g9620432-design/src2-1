// 2.1: облачная синхронизация прогресса между компьютерами одного ключа (через сервер ключей автора).
// Слияние: отметки «собрано»/«отложено» — по времени (новее выигрывает), снятые отметки помнятся 180 дней (del),
// заметки и свои метки — по времени изменения (mt). Сервер хранит сжатый прогресс под хэшем ключа.
'use strict';
const zlib = require('zlib');
const DAY = 864e5, KEEP_DEL = 180 * DAY;
const PUT_GAP = 15 * 60e3, GET_EVERY = 15 * 60e3, AFTER_SAVE = 3 * 60e3;
const isPlain = (v) => v && typeof v === 'object' && !Array.isArray(v);
const num = (v) => (typeof v === 'number' && v > 0 ? v : v ? 1 : 0);
const J = (v) => JSON.stringify(v);

function content(p) { return { found: { ...(p.found || {}) }, later: { ...(p.later || {}) }, notes: { ...(p.notes || {}) }, custom: (p.custom || []).map((c) => ({ ...c })) }; }
function sortedJ(o) { return J(Object.keys(o).sort().map((k) => [k, o[k]])); }
function same(a, b) {
  return sortedJ(a.found || {}) === sortedJ(b.found || {}) && sortedJ(a.later || {}) === sortedJ(b.later || {}) && sortedJ(a.notes || {}) === sortedJ(b.notes || {}) &&
    J([...(a.custom || [])].sort((x, y) => (x.id < y.id ? -1 : 1))) === J([...(b.custom || [])].sort((x, y) => (x.id < y.id ? -1 : 1)));
}

// правка из окна программы: next — что прислало окно, base — что окно видело до правки (null — неизвестно: тогда только добавляем)
function applyEdit(cur, base, next, now) {
  const out = { ...content(cur), del: { ...(cur.del || {}) }, mt: { ...(cur.mt || {}) } };
  const safeDel = !!base; const b0 = base || cur;
  for (const [k, pre] of [['found', 'f'], ['later', 'l']]) {
    const b = b0[k] || {}, n = next[k] || {};
    for (const id of Object.keys(n)) if (!(id in b) || b[id] !== n[id]) { out[k][id] = n[id]; delete out.del[pre + ':' + id]; }
    if (safeDel) for (const id of Object.keys(b)) if (!(id in n) && id in out[k]) { delete out[k][id]; out.del[pre + ':' + id] = now; }
  }
  { const b = b0.notes || {}, n = next.notes || {};
    for (const id of Object.keys(n)) if (b[id] !== n[id]) { out.notes[id] = n[id]; out.mt['n:' + id] = now; delete out.del['n:' + id]; }
    if (safeDel) for (const id of Object.keys(b)) if (!(id in n) && id in out.notes) { delete out.notes[id]; out.del['n:' + id] = now; delete out.mt['n:' + id]; } }
  { const bm = new Map((b0.custom || []).map((c) => [c.id, J(c)])), nm = new Map((next.custom || []).map((c) => [c.id, c]));
    const om = new Map(out.custom.map((c) => [c.id, c]));
    for (const [id, c] of nm) if (bm.get(id) !== J(c)) { om.set(id, { ...c }); out.mt['c:' + id] = now; delete out.del['c:' + id]; }
    if (safeDel) for (const id of bm.keys()) if (!nm.has(id) && om.has(id)) { om.delete(id); out.del['c:' + id] = now; delete out.mt['c:' + id]; }
    out.custom = [...om.values()]; }
  return out;
}

// слияние двух копий (a — эта, b — из облака); при равенстве выигрывает a
function merge(a, b, now) {
  const del = { ...(a.del || {}) }, mt = { ...(a.mt || {}) };
  for (const [k, v] of Object.entries(b.del || {})) if (+v > (del[k] || 0)) del[k] = +v;
  for (const [k, v] of Object.entries(b.mt || {})) if (+v > (mt[k] || 0)) mt[k] = +v;
  const out = { found: {}, later: {}, notes: {}, custom: [], del, mt };
  for (const [k, pre] of [['found', 'f'], ['later', 'l']]) {
    const A = a[k] || {}, B = b[k] || {};
    for (const id of new Set([...Object.keys(A), ...Object.keys(B)])) {
      const ta = num(A[id]), tb = num(B[id]), t = Math.max(ta, tb);
      if (t > (del[pre + ':' + id] || 0)) out[k][id] = ta >= tb ? A[id] : B[id];
    }
  }
  // «собрано» и «отложено» одновременно не бывает — оставляем более позднее
  for (const id of Object.keys(out.later)) if (id in out.found) { if (num(out.later[id]) > num(out.found[id])) delete out.found[id]; else delete out.later[id]; }
  { const A = a.notes || {}, B = b.notes || {};
    for (const id of new Set([...Object.keys(A), ...Object.keys(B)])) {
      const ta = id in A ? ((a.mt || {})['n:' + id] || 1) : 0, tb = id in B ? ((b.mt || {})['n:' + id] || 1) : 0;
      if (Math.max(ta, tb) > (del['n:' + id] || 0)) out.notes[id] = ta >= tb ? A[id] : B[id];
    } }
  { const A = new Map((a.custom || []).map((c) => [c.id, c])), B = new Map((b.custom || []).map((c) => [c.id, c]));
    for (const id of new Set([...A.keys(), ...B.keys()])) {
      const ta = A.has(id) ? ((a.mt || {})['c:' + id] || 1) : 0, tb = B.has(id) ? ((b.mt || {})['c:' + id] || 1) : 0;
      if (Math.max(ta, tb) > (del['c:' + id] || 0)) out.custom.push({ ...(ta >= tb ? A.get(id) : B.get(id)) });
    } }
  prune(out, now);
  return out;
}
function prune(p, now) {
  for (const [k, v] of Object.entries(p.del)) if (now - v > KEEP_DEL) delete p.del[k];
  const has = (k) => (k[0] === 'n' ? k.slice(2) in p.notes : p.custom.some((c) => c.id === k.slice(2)));
  for (const k of Object.keys(p.mt)) if (!has(k)) delete p.mt[k];
  return p;
}
const pack = (p) => zlib.gzipSync(Buffer.from(J({ v: 1, found: p.found, later: p.later, notes: p.notes, custom: p.custom, del: p.del || {}, mt: p.mt || {} }))).toString('base64');
function unpack(z) {
  try { const o = JSON.parse(zlib.gunzipSync(Buffer.from(String(z), 'base64')).toString('utf8')); if (!isPlain(o)) return null;
    return { found: isPlain(o.found) ? o.found : {}, later: isPlain(o.later) ? o.later : {}, notes: isPlain(o.notes) ? o.notes : {}, custom: Array.isArray(o.custom) ? o.custom : [], del: isPlain(o.del) ? o.del : {}, mt: isPlain(o.mt) ? o.mt : {} };
  } catch (e) { return null; }
}

// ---------- расписание ----------
// opts: { auth() → {url,id,m,t}|null, get() → прогресс, set(p, info) — применить объединённый, enabled() → bool, fetch, log, onState(st) }
function create(opts) {
  const S = { state: 'off', at: 0, err: '', lastPut: 0, remoteAt: 0, dirty: false, busy: null, added: 0 };
  let tGet = null, tPut = null, started = false;
  const emit = () => { try { opts.onState && opts.onState(status()); } catch (e) { /* */ } };
  function status() { return { on: !!opts.enabled(), state: S.state, at: S.at, err: S.err, dirty: S.dirty, added: S.added }; }
  async function call(a, body) {
    const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 15000);
    try {
      const r = await opts.fetch(a.url + '/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ac.signal, body: J({ id: a.id, m: a.m, t: a.t, ...body }) });
      if (r.status === 404) return { ok: false, error: 'server' };
      const j = await r.json().catch(() => null);
      return j || { ok: false, error: 'server' };
    } finally { clearTimeout(tm); }
  }
  async function cycle(force) {
    if (!opts.enabled()) { S.state = 'off'; emit(); return status(); }
    const a = opts.auth();
    if (!a) { S.state = 'nokey'; emit(); return status(); }
    S.state = 'busy'; emit();
    try {
      let r = await call(a, { op: 'get' });
      if (!r.ok) throw new Error(r.error || 'server');
      for (let attempt = 0; attempt < 3; attempt++) {
        const local = opts.get(), now = Date.now();
        const remote = r.z ? unpack(r.z) : null;
        const merged = remote ? merge(local, remote, now) : prune({ ...content(local), del: { ...(local.del || {}) }, mt: { ...(local.mt || {}) } }, now);
        if (!same(merged, local)) {
          const lf = local.found || {};
          S.added = Object.keys(merged.found).filter((id) => !(id in lf)).length;
          const removed = Object.keys(lf).filter((id) => !(id in merged.found)).length;
          opts.set(merged, { added: S.added, removed });
        }
        S.remoteAt = r.at || 0;
        const need = !remote || !same(merged, remote);
        if (!need) { S.dirty = false; break; }
        if (!force && S.lastPut && Date.now() - S.lastPut < PUT_GAP) { S.dirty = true; schedulePut(PUT_GAP - (Date.now() - S.lastPut) + 1000); break; }
        const w = await call(a, { op: 'put', z: pack(merged), prev: r.at || 0 });
        if (w.ok) { S.lastPut = Date.now(); S.remoteAt = w.at; S.dirty = false; break; }
        if (w.error === 'conflict') { r = { ok: true, z: w.z, at: w.at }; continue; }
        throw new Error(w.error || 'server');
      }
      S.state = 'ok'; S.at = Date.now(); S.err = '';
    } catch (e) {
      S.state = 'error'; S.err = String(e && e.name === 'AbortError' ? 'net' : (e && e.message) || e).slice(0, 60);
      if (opts.log) opts.log('sync: ' + S.err);
    }
    emit();
    return status();
  }
  function run(force) { if (S.busy) return S.busy.then(() => (force ? run(force) : status())); S.busy = cycle(force).finally(() => { S.busy = null; }); return S.busy; }
  function schedulePut(ms) { clearTimeout(tPut); tPut = setTimeout(() => { tPut = null; run(false); }, Math.max(5000, ms)); if (tPut.unref) tPut.unref(); }
  function start() {
    if (started) return; started = true;
    const t0 = setTimeout(() => run(false), 8000); if (t0.unref) t0.unref();
    tGet = setInterval(() => { if (opts.enabled()) run(false); }, GET_EVERY);
    if (tGet.unref) tGet.unref();
  }
  // окно сохранило прогресс: отправим не сразу (пачкой), но не чаще раза в 15 минут
  function changed() {
    if (!opts.enabled()) return;
    S.dirty = true;
    const wait = Math.max(AFTER_SAVE, S.lastPut ? PUT_GAP - (Date.now() - S.lastPut) : 0);
    if (!tPut || wait < AFTER_SAVE + 1000) schedulePut(wait);
  }
  // при выходе: если есть неотправленное — короткая попытка
  function flush(ms) { if (!opts.enabled() || !S.dirty) return Promise.resolve(); return Promise.race([run(true), new Promise((r) => setTimeout(r, ms || 3000))]); }
  return { start, run, changed, flush, status };
}

module.exports = { create, merge, applyEdit, same, content, pack, unpack, prune };
