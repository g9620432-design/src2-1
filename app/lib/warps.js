'use strict';
// История прыжков (круток) Honkai: Star Rail.
// Ссылка с ключом доступа берётся из кэша игры (её создаёт сама игра, когда игрок открывает «Историю прыжков»),
// данные — с официального сервера HoYoverse. Сервер отдаёт только последние ~6 месяцев, поэтому история копится у нас.
const fs = require('fs');
const path = require('path');
const os = require('os');

const TYPES = [
  { id: 11, key: 'char', hard: 90, ev: true },
  { id: 12, key: 'cone', hard: 80, ev: true },
  { id: 21, key: 'cchar', hard: 90, ev: true, ld: true },
  { id: 22, key: 'ccone', hard: 80, ev: true, ld: true },
  { id: 1, key: 'std', hard: 90 },
  { id: 2, key: 'new', hard: 50 },
];
// 5★ из стандартного набора: выпали на событийном прыжке — значит, «50/50» проиграно
const STD5 = new Set(['1003', '1004', '1101', '1104', '1107', '1209', '1211', '23000', '23002', '23003', '23004', '23005', '23012', '23013']);
const HOST_OK = /(^|\.)(hoyoverse\.com|mihoyo\.com)$/i;

let FILE = null, fetchFn = null, testHosts = false;
let db = { v: 1, last: '', url: '', accounts: {} };

function init(userDir, opts = {}) {
  FILE = path.join(userDir, 'warps.json');
  fetchFn = opts.fetch || globalThis.fetch;
  testHosts = !!opts.testHosts;
  try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (j && j.accounts) db = { ...db, ...j }; } catch (e) { /* нет файла */ }
}
function save() { if (!FILE) return; const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, FILE); }

// ---------- где игра хранит ссылку ----------
function logDirs() {
  const home = os.homedir();
  return [path.join(home, 'AppData', 'LocalLow', 'Cognosphere', 'Star Rail'), path.join(home, 'AppData', 'LocalLow', 'miHoYo', '崩坏：星穹铁道')];
}
function dataDirsFromLogs() {
  const out = [];
  for (const d of logDirs()) for (const f of ['Player.log', 'Player-prev.log']) {
    try {
      const s = fs.readFileSync(path.join(d, f), 'utf8');
      const m = s.match(/([A-Za-z]:[\\/][^\r\n:*?"<>|]*?StarRail_Data)[\\/]/);
      if (m) out.push(m[1]);
    } catch (e) { /* */ }
  }
  return out;
}
function cacheFiles(gameExes) {
  const dirs = [];
  for (const exe of gameExes || []) if (exe && /StarRail\.exe$/i.test(exe)) dirs.push(path.join(path.dirname(exe), 'StarRail_Data'));
  dirs.push(...dataDirsFromLogs());
  const files = [];
  for (const d of [...new Set(dirs.map((x) => path.normalize(x)))]) {
    const base = path.join(d, 'webCaches');
    let subs = [];
    try { subs = fs.readdirSync(base).map((n) => path.join(base, n)).filter((p) => fs.statSync(p).isDirectory()); } catch (e) { continue; }
    for (const s of [base, ...subs]) {
      const f = path.join(s, 'Cache', 'Cache_Data', 'data_2');
      try { const st = fs.statSync(f); files.push({ f, t: st.mtimeMs }); } catch (e) { /* */ }
    }
  }
  return files.sort((a, b) => b.t - a.t).map((x) => x.f);
}
function urlsIn(buf) {
  const s = buf.toString('latin1');
  const re = /https:\/\/[^\x00-\x20"'<>\\]+?\/(?:getGachaLog|getLdGachaLog)\?[^\x00-\x20"'<>\\]+/g;
  const out = []; let m;
  while ((m = re.exec(s))) if (/authkey=/.test(m[0])) out.push(m[0]);
  return out;
}
function findUrls(gameExes) {
  const all = [];
  for (const f of cacheFiles(gameExes)) { try { all.push(...urlsIn(fs.readFileSync(f)).reverse()); } catch (e) { /* файл занят игрой — читаем копию */ try { const tmp = path.join(os.tmpdir(), 'hsro-data2'); fs.copyFileSync(f, tmp); all.push(...urlsIn(fs.readFileSync(tmp)).reverse()); fs.unlinkSync(tmp); } catch (e2) { /* */ } } }
  return [...new Set(all)];
}

// ---------- запросы к серверу ----------
function cleanUrl(u) {
  let url; try { url = new URL(String(u).trim()); } catch (e) { return null; }
  if (url.protocol !== 'https:' && !(testHosts && url.protocol === 'http:')) return null;
  if (!HOST_OK.test(url.hostname) && !(testHosts && /^(127\.0\.0\.1|localhost)$/.test(url.hostname))) return null;
  if (!url.searchParams.get('authkey')) return null;
  return url.toString();
}
function pageUrl(src, t, endId, lang) {
  const u = new URL(src);
  u.pathname = u.pathname.replace(/get(Ld)?GachaLog$/, t.ld ? 'getLdGachaLog' : 'getGachaLog');
  for (const k of ['gacha_type', 'page', 'size', 'end_id', 'begin_id']) u.searchParams.delete(k);
  u.searchParams.set('gacha_type', String(t.id)); u.searchParams.set('page', '1'); u.searchParams.set('size', '20'); u.searchParams.set('end_id', endId || '0');
  if (lang) u.searchParams.set('lang', lang);
  return u.toString();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url) {
  for (let i = 0; i < 4; i++) {
    const r = await fetchFn(url, { headers: { accept: 'application/json' } });
    const j = await r.json();
    if (j && j.retcode === -110) { await sleep(1200 * (i + 1)); continue; } // слишком часто
    return j;
  }
  return { retcode: -110 };
}
const idLess = (a, b) => (a.length !== b.length ? a.length < b.length : a < b);

async function update(opts = {}, onProgress = () => {}) {
  let urls = opts.url ? [cleanUrl(opts.url)].filter(Boolean) : [];
  if (opts.url && !urls.length) return { ok: false, error: 'badurl' };
  if (!urls.length) { urls = findUrls(opts.gameExes || []).map(cleanUrl).filter(Boolean); if (db.url) urls.push(db.url); }
  if (!urls.length) return { ok: false, error: 'nourl' };
  const lang = opts.lang === 'en' ? 'en' : 'ru';
  // первая рабочая ссылка
  let src = null, err = 'expired';
  for (const u of urls.slice(0, 4)) {
    try {
      const j = await getJson(pageUrl(u, TYPES[4], '0', lang));
      if (j && j.retcode === 0) { src = u; break; }
      err = j && j.retcode === -101 ? 'expired' : j && j.retcode === -100 ? 'badkey' : 'server';
    } catch (e) { err = 'net'; }
  }
  if (!src) return { ok: false, error: err };
  db.url = src;
  let uid = '', added = 0, tz = null, region = '';
  for (const t of TYPES) {
    const got = []; let end = '0', stop = false, pages = 0;
    while (!stop && pages < 400) {
      let j;
      try { j = await getJson(pageUrl(src, t, end, lang)); } catch (e) { return { ok: false, error: 'net' }; }
      if (!j || j.retcode !== 0) { if (t.ld) break; return { ok: false, error: j && j.retcode === -101 ? 'expired' : 'server' }; }
      const list = (j.data && j.data.list) || [];
      if (j.data && j.data.region_time_zone != null) tz = j.data.region_time_zone;
      if (j.data && j.data.region) region = j.data.region;
      if (!list.length) break;
      if (!uid) uid = String(list[0].uid || '');
      const acc = uid && db.accounts[uid];
      const known = acc && acc.items && acc.items[t.id] && acc.items[t.id].length ? acc.items[t.id][acc.items[t.id].length - 1].id : '';
      for (const it of list) { if (known && !idLess(known, String(it.id))) { stop = true; break; } got.push(it); }
      end = String(list[list.length - 1].id); pages++;
      onProgress({ type: t.id, key: t.key, count: got.length });
      if (list.length < 20) break;
      await sleep(320);
    }
    if (!got.length) continue;
    if (!uid) uid = String(got[0].uid || '');
    const acc = db.accounts[uid] || (db.accounts[uid] = { uid, items: {} });
    const cur = acc.items[t.id] || [];
    const seen = new Set(cur.map((x) => x.id));
    for (const it of got.reverse()) {
      const id = String(it.id); if (seen.has(id)) continue; seen.add(id);
      cur.push({ id, i: String(it.item_id || ''), n: String(it.name || ''), r: +it.rank_type || 3, k: /light|конус/i.test(it.item_type || '') ? 'lc' : 'c', t: String(it.time || ''), g: String(it.gacha_id || '') });
      added++;
    }
    cur.sort((a, b) => (idLess(a.id, b.id) ? -1 : 1));
    acc.items[t.id] = cur;
  }
  if (!uid) {
    // аккаунт без прыжков: запомним хотя бы ссылку
    save(); return { ok: true, added: 0, uid: db.last || '' };
  }
  const acc = db.accounts[uid] || (db.accounts[uid] = { uid, items: {} });
  acc.updated = Date.now(); if (tz != null) acc.tz = tz; if (region) acc.region = region;
  db.last = uid; save();
  return { ok: true, added, uid };
}

// траты по отдельным баннерам (gacha_id) — новые сверху
function spentBy(items, t) {
  const m = new Map();
  for (const it of items) {
    const k = it.g || it.t.slice(0, 7);
    let g = m.get(k); if (!g) { g = { g: k, n: 0, from: it.t, to: it.t, five: [], four: 0 }; m.set(k, g); }
    g.n++; g.to = it.t;
    if (it.r === 5) g.five.push({ i: it.i, n: it.n, k: it.k, lost: !!t.ev && STD5.has(it.i) }); else if (it.r === 4) g.four++;
  }
  return [...m.values()].reverse().slice(0, 60);
}
// полная история одного аккаунта (для поиска и фильтров); p — номер прыжка с прошлой звезды той же редкости
function history(uid) {
  const acc = db.accounts[uid || db.last];
  if (!acc) return [];
  const out = [];
  for (const t of TYPES) {
    let c5 = 0, c4 = 0;
    for (const it of acc.items[t.id] || []) {
      c5++; c4++;
      const p = it.r === 5 ? c5 : it.r === 4 ? c4 : 0;
      if (it.r === 5) { c5 = 0; c4 = 0; } else if (it.r === 4) c4 = 0;
      out.push({ y: t.id, id: it.id, i: it.i, n: it.n, r: it.r, k: it.k, t: it.t, p, l: it.r === 5 && !!t.ev && STD5.has(it.i) ? 1 : 0 });
    }
  }
  out.sort((a, b) => (a.t === b.t ? (idLess(a.id, b.id) ? 1 : -1) : a.t < b.t ? 1 : -1));
  return out;
}
function rename(uid, name) { const a = db.accounts[uid]; if (a) { a.name = String(name || '').trim().slice(0, 24); save(); } return state(); }

// ---------- сводка ----------
function summary(uid) {
  const acc = db.accounts[uid || db.last];
  if (!acc) return null;
  const banners = TYPES.map((t) => {
    const items = acc.items[t.id] || [];
    let c5 = 0, c4 = 0, lostPrev = false; const five = []; let four = 0;
    for (const it of items) {
      c5++; c4++;
      if (it.r === 5) { const lost = !!t.ev && STD5.has(it.i); five.push({ i: it.i, n: it.n, k: it.k, t: it.t, pulls: c5, lost, guar: !!t.ev && lostPrev }); lostPrev = lost; c5 = 0; c4 = 0; } else if (it.r === 4) { four++; c4 = 0; }
    }
    const won = five.filter((f) => t.ev && !f.lost && !f.guar).length, lost = five.filter((f) => f.lost).length;
    return {
      type: t.id, key: t.key, hard: t.hard, ev: !!t.ev, total: items.length, pity5: c5, pity4: c4, four,
      five: five.slice().reverse(), avg: five.length ? Math.round(five.reduce((s, f) => s + f.pulls, 0) / five.length * 10) / 10 : null,
      guaranteed: !!t.ev && lostPrev, won, lost, recent: items.slice(-30).reverse(), spent: spentBy(items, t),
    };
  }).filter((b) => b.total || b.type === 11 || b.type === 12 || b.type === 1);
  const total = banners.reduce((s, b) => s + b.total, 0);
  return { uid: acc.uid, name: acc.name || '', updated: acc.updated || 0, tz: acc.tz, region: acc.region || '', total, jade: total * 160, banners };
}
function state() {
  return { last: db.last, accounts: Object.values(db.accounts).map((a) => ({ uid: a.uid, name: a.name || '', region: a.region || '', updated: a.updated || 0, total: Object.values(a.items || {}).reduce((s, l) => s + l.length, 0) })), summary: summary(db.last), hasUrl: !!db.url };
}
function pick(uid) { if (db.accounts[uid]) { db.last = uid; save(); } return state(); }
function remove(uid) { delete db.accounts[uid]; if (db.last === uid) db.last = Object.keys(db.accounts)[0] || ''; save(); return state(); }

// ---------- обмен с другими программами (UIGF 4) ----------
function exportUigf(uid, version) {
  const acc = db.accounts[uid || db.last]; if (!acc) return null;
  const list = [];
  for (const t of TYPES) for (const it of acc.items[t.id] || []) list.push({ gacha_id: it.g, gacha_type: String(t.id), item_id: it.i, count: '1', time: it.t, name: it.n, item_type: it.k === 'lc' ? 'Light Cone' : 'Character', rank_type: String(it.r), id: it.id });
  return { info: { export_timestamp: Math.floor(Date.now() / 1000), export_app: 'HSR Chest Overlay', export_app_version: version || '', version: 'v4.0' }, hkrpg: [{ uid: acc.uid, timezone: acc.tz != null ? acc.tz : 8, lang: 'ru-ru', list }] };
}
function importJson(j) {
  // UIGF 4 ({hkrpg:[{uid, list}]}) или SRGF ({info:{uid}, list})
  const packs = Array.isArray(j && j.hkrpg) ? j.hkrpg : (j && Array.isArray(j.list) ? [{ uid: j.info && j.info.uid, timezone: j.info && j.info.region_time_zone, list: j.list }] : []);
  let added = 0, last = '';
  for (const p of packs) {
    const uid = String(p.uid || (p.list[0] && p.list[0].uid) || ''); if (!/^\d{6,12}$/.test(uid)) continue;
    const acc = db.accounts[uid] || (db.accounts[uid] = { uid, items: {} });
    if (p.timezone != null && acc.tz == null) acc.tz = +p.timezone;
    for (const it of p.list || []) {
      const ty = +it.gacha_type; if (!TYPES.some((t) => t.id === ty)) continue;
      const cur = acc.items[ty] || (acc.items[ty] = []);
      const id = String(it.id || ''); if (!/^\d+$/.test(id) || cur.some((x) => x.id === id)) continue;
      cur.push({ id, i: String(it.item_id || ''), n: String(it.name || ''), r: +it.rank_type || 3, k: /light|конус/i.test(it.item_type || '') || /^2\d{4}$/.test(String(it.item_id)) ? 'lc' : 'c', t: String(it.time || ''), g: String(it.gacha_id || '') });
      added++;
    }
    for (const k of Object.keys(acc.items)) acc.items[k].sort((a, b) => (idLess(a.id, b.id) ? -1 : 1));
    acc.updated = acc.updated || Date.now(); last = uid;
  }
  if (last) { db.last = last; save(); }
  return { ok: !!last, added, uid: last };
}

module.exports = { init, update, state, summary, history, rename, pick, remove, exportUigf, importJson, findUrls, TYPES, _db: () => db };
