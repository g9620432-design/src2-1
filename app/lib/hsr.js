'use strict';
// «Персонажи и реликвии»: пакет данных (движок HSR Optimizer, MIT), автообновление, импорт аккаунта и файлов сканеров.
const { app, net, dialog, BrowserWindow, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const { readJson, writeJsonAtomic } = require('./store');
const PATCH = require('./patch');

// открытый ключ подписи пакетов данных (закрытый хранится только в секретах репозитория обновлений)
const PUBKEY = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAuuVXRxMBacuyadwU6NRrtaZ7zAxik1MITicFr3XRUSc=\n-----END PUBLIC KEY-----\n';
const BRIDGES = new Set([1]);
const BUNDLED = path.join(__dirname, '..', 'hsr');
const CFG = readJson(path.join(__dirname, '..', 'hsr-config.json'), {});
let USER = null, PACKS = null, HSRDIR = null;
let active = null; // { dir, manifest, meta }
let lastCheck = { at: 0, ok: null, error: '', mirror: '' };
let appUpdate = null;
let notify = () => {};

const log = (...a) => { try { console.log('[hsr]', ...a); } catch (e) { /* */ } };
function verLE(a, b) { const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) < (pb[i] || 0); } return true; }
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function verifyManifest(txt, sigB64) {
  try { return crypto.verify(null, Buffer.from(txt), crypto.createPublicKey(PUBKEY), Buffer.from(String(sigB64).trim(), 'base64')); } catch (e) { return false; }
}
function usable(m) { return m && m.format === 1 && BRIDGES.has(m.bridge) && verLE(m.minApp || '0.0.0', app.getVersion()); }
function checkDir(dir, deep) {
  try {
    const txt = fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8');
    const sig = fs.readFileSync(path.join(dir, 'manifest.sig'), 'utf8');
    if (!verifyManifest(txt, sig)) return null;
    const m = JSON.parse(txt);
    if (!usable(m)) return null;
    for (const f of deep ? Object.keys(m.files) : ['engine.mjs', 'meta.json']) {
      const e = m.files[f]; if (!e) return null;
      const p = path.join(dir, f);
      if (!fs.existsSync(p) || sha(fs.readFileSync(p)) !== e.sha256) return null;
    }
    return m;
  } catch (e) { return null; }
}
function packDirs() {
  const out = [];
  if (fs.existsSync(BUNDLED)) out.push(BUNDLED);
  try { for (const n of fs.readdirSync(PACKS)) if (!n.startsWith('.')) out.push(path.join(PACKS, n)); } catch (e) { /* */ }
  return out;
}
function pickActive() {
  let best = null;
  for (const dir of packDirs()) {
    const m = checkDir(dir, false);
    if (m && (!best || String(m.built) > String(best.manifest.built))) best = { dir, manifest: m };
  }
  if (!best) { active = null; return null; }
  if (!active || active.dir !== best.dir) {
    best.meta = JSON.parse(fs.readFileSync(path.join(best.dir, 'meta.json'), 'utf8'));
    active = best;
    restartWorkers();
    readAppInfo();
    log('pack', best.manifest.version, best.dir === BUNDLED ? '(bundled)' : '');
  }
  return active;
}
let appJsonRaw = null;
function readAppInfo() {
  appUpdate = null; appJsonRaw = null;
  try {
    const f = path.join(active.dir, 'app.json');
    if (!active.manifest.files['app.json'] || !fs.existsSync(f)) return;
    const j = JSON.parse(fs.readFileSync(f, 'utf8').replace(/[\uFEFF\u200B-\u200D\u2060]/g, ''));
    appJsonRaw = j && typeof j === 'object' ? j : null;
    if (j && j.version && !verLE(j.version, app.getVersion()) && /^https:\/\//.test(j.url || '')) appUpdate = j;
  } catch (e) { /* */ }
}

// ---------- потоки движка ----------
const W = { fast: null, slow: null };
const pend = new Map(); let seq = 0;
function spawn(kind) {
  if (!active) return null;
  const w = new Worker(path.join(__dirname, 'hsr-worker.mjs'), { workerData: { engine: path.join(active.dir, 'engine.mjs') }, resourceLimits: { maxOldGenerationSizeMb: 1024 } });
  w.on('message', (m) => { const p = pend.get(m.id); if (!p) return; pend.delete(m.id); clearTimeout(p.t); if (m.ok) p.res(m.r); else p.rej(new Error(m.e)); });
  w.on('error', (e) => { log('worker error', e && e.message); });
  w.on('exit', () => { if (W[kind] === w) W[kind] = null; for (const [id, p] of pend) if (p.w === w) { pend.delete(id); clearTimeout(p.t); p.rej(new Error('engine stopped')); } });
  W[kind] = w;
  return w;
}
function restartWorkers() { for (const k of Object.keys(W)) { if (W[k]) { const w = W[k]; W[k] = null; w.terminate().catch(() => {}); } } }
function call(op, args, slow) {
  if (!active) pickActive();
  const kind = slow ? 'slow' : 'fast';
  const w = W[kind] || spawn(kind);
  if (!w) return Promise.reject(new Error('no data pack'));
  const id = ++seq;
  return new Promise((res, rej) => {
    const t = setTimeout(() => { if (pend.has(id)) { pend.delete(id); rej(new Error('timeout')); try { w.terminate(); } catch (e) { /* */ } } }, slow ? 120000 : 60000);
    pend.set(id, { res, rej, t, w });
    w.postMessage({ id, op, args });
  });
}

// ---------- обновление пакета ----------
function mirrors() {
  const repo = String(CFG.repo || ''); const [owner, name] = repo.split('/');
  if (!owner || !name) return [];
  return (CFG.mirrors || []).map((m) => m.replace('{owner}', owner).replace('{name}', name).replace('{repo}', repo));
}
async function get(url, asText, ms = 20000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await net.fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return asText ? await r.text() : Buffer.from(await r.arrayBuffer());
  } finally { clearTimeout(t); }
}
let updating = null;
function checkUpdate(force) {
  if (updating) return updating;
  if (!force && Date.now() - lastCheck.at < (CFG.checkHours || 6) * 3600e3) return Promise.resolve(state());
  updating = (async () => {
    const list = mirrors(); let err = list.length ? '' : 'no mirrors';
    for (const base of list) {
      try {
        const txt = await get(base + 'manifest.json', true);
        const sig = await get(base + 'manifest.sig', true);
        if (!verifyManifest(txt, sig)) throw new Error('bad signature');
        const m = JSON.parse(txt);
        if (!usable(m)) { lastCheck = { at: Date.now(), ok: true, error: 'needs app update', mirror: base }; break; }
        if (active && String(m.built) <= String(active.manifest.built)) { lastCheck = { at: Date.now(), ok: true, error: '', mirror: base }; break; }
        const tmp = path.join(PACKS, '.dl-' + Date.now());
        fs.mkdirSync(tmp, { recursive: true });
        for (const [rel, e] of Object.entries(m.files)) {
          if (!/^[\w\-./]+$/.test(rel) || rel.includes('..')) throw new Error('bad path');
          const dst = path.join(tmp, rel); fs.mkdirSync(path.dirname(dst), { recursive: true });
          const old = active && active.manifest.files[rel] && active.manifest.files[rel].sha256 === e.sha256 ? path.join(active.dir, rel) : null;
          let buf = old && fs.existsSync(old) ? fs.readFileSync(old) : null;
          if (!buf || sha(buf) !== e.sha256) buf = await get(base + rel, false, 60000);
          if (sha(buf) !== e.sha256) throw new Error('hash mismatch ' + rel);
          fs.writeFileSync(dst, buf);
        }
        fs.writeFileSync(path.join(tmp, 'manifest.json'), txt);
        fs.writeFileSync(path.join(tmp, 'manifest.sig'), sig);
        const fin = path.join(PACKS, String(m.version).replace(/[^\w.\-]/g, '_'));
        fs.rmSync(fin, { recursive: true, force: true });
        fs.renameSync(tmp, fin);
        lastCheck = { at: Date.now(), ok: true, error: '', mirror: base, updated: m.version };
        pickActive();
        prune();
        notify('hsr-updated', state());
        break;
      } catch (e) { err = String(e && e.message || e); log('mirror failed', base, err); lastCheck = { at: Date.now(), ok: false, error: err, mirror: base }; }
    }
    try { for (const n of fs.readdirSync(PACKS)) if (n.startsWith('.dl-')) fs.rmSync(path.join(PACKS, n), { recursive: true, force: true }); } catch (e) { /* */ }
    return state();
  })().finally(() => { updating = null; });
  return updating;
}
function prune() {
  try {
    const dirs = fs.readdirSync(PACKS).filter((n) => !n.startsWith('.')).map((n) => path.join(PACKS, n)).filter((d) => d !== (active && active.dir));
    dirs.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    for (const d of dirs.slice(1)) fs.rmSync(d, { recursive: true, force: true });
  } catch (e) { /* */ }
}

// ---------- профиль игрока (UID) и инвентарь ----------
const PROFILE = () => path.join(HSRDIR, 'profile.json');
const INVENTORY = () => path.join(HSRDIR, 'inventory.json');
function profile() { return readJson(PROFILE(), null); }
function inventory() { return readJson(INVENTORY(), { relics: [], chars: [], sources: {} }); }
const ENKA_ERR = { 400: 'bad_uid', 404: 'not_found', 424: 'maintenance', 429: 'rate_limit', 500: 'server', 503: 'server' };
async function fetchUid(uid) {
  uid = String(uid || '').trim();
  if (!/^\d{9,10}$/.test(uid)) return { ok: false, error: 'bad_uid' };
  let j;
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
    const r = await net.fetch('https://enka.network/api/hsr/uid/' + uid, { signal: ctl.signal, headers: { 'User-Agent': `HSRChestOverlay/${app.getVersion()}` } });
    clearTimeout(t);
    if (!r.ok) return { ok: false, error: ENKA_ERR[r.status] || 'server', status: r.status };
    j = await r.json();
  } catch (e) { return { ok: false, error: 'network' }; }
  const di = j && j.detailInfo;
  if (!di) return { ok: false, error: 'not_found' };
  const avatars = (di.avatarDetailList || []).filter((a) => a && a.avatarId);
  const conv = (await call('convertEnka', avatars)).filter(Boolean);
  // одинаковые персонажи (витрина + помощник) — оставляем вариант с реликвиями
  const byId = new Map();
  for (const c of conv) { const prev = byId.get(c.id); if (!prev || Object.keys(c.equipped || {}).length > Object.keys(prev.equipped || {}).length) byId.set(c.id, c); }
  const lv = new Map(avatars.map((a) => [String(a.avatarId), a.level]));
  for (const c of byId.values()) c.level = lv.get(String(c.id).replace(/b\d+$/, '')) || 80;
  // уровень, возвышение и следы — для «Прокачки» (план «от текущего до максимума» в один клик)
  const prog = {};
  for (const a of avatars) {
    const eq = a.equipment || {};
    prog[String(a.avatarId)] = { lv: a.level | 0, asc: a.promotion | 0, trees: Object.fromEntries((a.skillTreeList || []).map((x) => [String(x.pointId), x.level | 0])), lc: eq.tid ? { id: String(eq.tid), lv: eq.level | 0, asc: eq.promotion | 0 } : null };
  }
  const p = { uid, nickname: String(di.nickname || ''), level: di.level || 0, sign: String(di.signature || ''), head: di.headIcon || 0, fetchedAt: Date.now(), ttl: j.ttl || 60, chars: [...byId.values()], prog, hidden: !di.isDisplayAvatar && !avatars.length };
  writeJsonAtomic(PROFILE(), p);
  notify('hsr-data', { what: 'profile' });
  return { ok: true, profile: p };
}
// прогресс персонажа (уровень/возвышение/следы): свежий профиль по UID или файл сканера
function progress(id) {
  id = String(id || '');
  const p = profile(), inv = inventory();
  const a = p && p.prog && p.prog[id], b = inv.prog && inv.prog[id];
  if (a && b) return (inv.progAt || 0) > (p.fetchedAt || 0) ? { ...b, src: 'scan' } : { ...a, src: 'uid' };
  return a ? { ...a, src: 'uid' } : b ? { ...b, src: 'scan' } : null;
}
function relicKey(r) { return [r.set, r.part, r.grade, r.enhance, r.main && r.main.stat, ...(r.substats || []).map((s) => s.stat + ':' + Math.round(s.value * 10))].join('|'); }
function mergeRelics(list, source) {
  const inv = inventory();
  const seen = new Map(inv.relics.map((r) => [relicKey(r), r]));
  let added = 0;
  for (const r of list) {
    if (!r || !r.part || !r.set) continue;
    const k = relicKey(r);
    if (seen.has(k)) { const o = seen.get(k); if (r.equippedBy && !o.equippedBy) o.equippedBy = r.equippedBy; continue; }
    r.src = source; r.at = Date.now(); seen.set(k, r); inv.relics.push(r); added++;
  }
  inv.sources[source] = Date.now();
  writeJsonAtomic(INVENTORY(), inv);
  notify('hsr-data', { what: 'inventory' });
  return { added, total: inv.relics.length };
}
async function importFile(sender) {
  const w = BrowserWindow.fromWebContents(sender);
  const r = await dialog.showOpenDialog(w, { properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false, error: 'canceled' };
  let j;
  try { j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return { ok: false, error: 'bad_file' }; }
  return importJson(j);
}
async function importJson(j) {
  try {
    if (j && typeof j.source === 'string' && Array.isArray(j.relics)) {
      // HSR-Scanner (Kel-Z) / Reliquary Archiver
      const p = await call('parseScanner', j);
      const inv = inventory();
      if (Array.isArray(p.characters) && p.characters.length) {
        inv.chars = p.characters;
        // уровень, возвышение и следы из файла сканера — для «Прокачки»
        const prog = {};
        for (const c of Array.isArray(j.characters) ? j.characters : []) {
          const id = String((c && c.id) || ''); if (!/^\d+$/.test(id)) continue;
          prog[id] = { lv: c.level | 0, asc: c.ascension | 0, skills: c.skills || null, traces: c.traces || null, ms: c.memosprite || null };
        }
        for (const lc of Array.isArray(j.light_cones) ? j.light_cones : []) {
          const who = String((lc && lc.location) || ''); if (!prog[who]) continue;
          prog[who].lc = { id: String(lc.id || ''), lv: lc.level | 0, asc: lc.ascension | 0 };
        }
        inv.prog = prog; inv.progAt = Date.now();
        writeJsonAtomic(INVENTORY(), inv);
      }
      const res = mergeRelics(p.relics || [], j.source);
      return { ok: true, kind: 'scanner', ...res, chars: (p.characters || []).length };
    }
    if (j && Array.isArray(j.relics) && Array.isArray(j.characters)) {
      // сохранение HSR Optimizer (fribbels)
      const rel = (await call('augment', j.relics.map((r) => ({ ...r, augmentedStats: undefined })))).filter(Boolean);
      const inv = inventory();
      inv.chars = j.characters.map((c) => c.form).filter(Boolean);
      writeJsonAtomic(INVENTORY(), inv);
      const res = mergeRelics(rel, 'optimizer');
      return { ok: true, kind: 'optimizer', ...res, chars: inv.chars.length };
    }
    return { ok: false, error: 'unknown_format' };
  } catch (e) { return { ok: false, error: 'parse', detail: String(e && e.message || e) }; }
}
function clearData(what) {
  if (what === 'profile' || what === 'all') fs.rmSync(PROFILE(), { force: true });
  if (what === 'inventory' || what === 'all') fs.rmSync(INVENTORY(), { force: true });
  notify('hsr-data', { what });
  return true;
}
function setRelic(id, patch) {
  const inv = inventory(); const r = inv.relics.find((x) => x.id === id); if (!r) return false;
  if (patch && patch.remove) inv.relics = inv.relics.filter((x) => x !== r); else Object.assign(r, { lock: patch.lock, note: patch.note });
  writeJsonAtomic(INVENTORY(), inv); notify('hsr-data', { what: 'inventory' }); return true;
}

// ---------- обновление программы ----------
// патч годится, если собран от установленной версии (base) и библиотеки те же
function usablePatch() {
  const p = appUpdate && appUpdate.patch;
  if (!p || !/^https:\/\//.test(p.url || '') || !/^[a-f0-9]{64}$/i.test(p.sha256 || '') || p.version !== appUpdate.version) return null;
  return p.base === PATCH.baseVersion() ? p : null;
}
async function download(url, progress, maxMs) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), maxMs);
  try {
    const r = await net.fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const total = +r.headers.get('content-length') || 0;
    const parts = []; let got = 0, lastSent = 0;
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      parts.push(Buffer.from(value)); got += value.length;
      if (Date.now() - lastSent > 250) { lastSent = Date.now(); progress({ got, total }); }
    }
    const buf = Buffer.concat(parts); progress({ got, total: total || got, done: true });
    return buf;
  } finally { clearTimeout(tm); }
}
async function installAppUpdate(sender) {
  if (!appUpdate) return { ok: false, error: 'none' };
  const progress = (d) => { try { if (sender && !sender.isDestroyed()) sender.send('update-progress', d); } catch (e) { /* */ } };
  // v2.1: сначала маленький патч (только изменённые файлы); не вышло — обычный установщик
  const pt = usablePatch();
  if (pt) {
    try {
      const buf = await download(pt.url, progress, 5 * 60000);
      if (sha(buf) !== String(pt.sha256).toLowerCase()) throw new Error('hash');
      PATCH.apply(buf, PATCH.baseDir(), path.join(USER, 'patch'));
      log('patch installed', pt.version);
      setTimeout(() => { try { app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--hidden') }); } catch (e) { /* */ } app.exit(0); }, 700);
      return { ok: true, patch: true };
    } catch (e) { log('patch failed', String(e && e.message || e), '→ установщик'); }
  }
  try {
    // скачиваем с прогрессом
    const buf = await download(appUpdate.url, progress, 20 * 60000);
    if (appUpdate.sha256 && sha(buf) !== String(appUpdate.sha256).toLowerCase()) return { ok: false, error: 'hash' };
    const f = path.join(app.getPath('temp'), `HSR-Chest-Overlay-Setup-${String(appUpdate.version).replace(/[^\w.\-]/g, '')}.exe`);
    fs.writeFileSync(f, buf);
    // тихая установка поверх (установщик сам закроет программу и запустит новую версию); не вышло — обычный установщик
    let silent = false;
    if (process.platform === 'win32') {
      try { const cp = require('child_process').spawn(f, ['/S', '/UPDATE'], { detached: true, stdio: 'ignore', windowsHide: false }); cp.on('error', () => {}); cp.unref(); silent = true; } catch (e) { silent = false; }
    }
    if (!silent) await shell.openPath(f);
    setTimeout(() => app.quit(), silent ? 600 : 1500);
    return { ok: true, silent };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}

function state() {
  const p = profile(); const inv = inventory();
  return {
    pack: active ? { version: active.manifest.version, built: active.manifest.built, bundled: active.dir === BUNDLED, source: active.meta && active.meta.source } : null,
    check: lastCheck, repo: CFG.repo || '', app: appUpdate && { ...appUpdate, patchSize: (usablePatch() || {}).size || 0 },
    profile: p ? { uid: p.uid, nickname: p.nickname, level: p.level, fetchedAt: p.fetchedAt, chars: p.chars.length, head: p.head } : null,
    inventory: { relics: inv.relics.length, chars: (inv.chars || []).length, sources: inv.sources || {} },
  };
}

function serve(rel) {
  if (!active) pickActive();
  if (!active || !/^(img\/[\w\-]+\/[\w\-]+\.webp|meta\.json|LICENSE-hsr-optimizer\.txt)$/.test(rel)) return null;
  const f = path.join(active.dir, rel);
  return fs.existsSync(f) ? f : null;
}

function setup(ipcMain, opts) {
  USER = opts.user; PACKS = path.join(USER, 'hsrpack'); HSRDIR = path.join(USER, 'hsr');
  fs.mkdirSync(PACKS, { recursive: true }); fs.mkdirSync(HSRDIR, { recursive: true });
  notify = opts.notify || notify;
  pickActive();
  ipcMain.handle('hsr:state', () => state());
  ipcMain.handle('hsr:meta', () => (active ? active.meta : null));
  // имена персонажей и конусов по id (для «Прыжков» — показываем на языке интерфейса, а не на языке импорта)
  ipcMain.handle('hsr:names', () => { if (!active || !active.meta) return null; const o = {}; for (const k of ['chars', 'lcs']) for (const [id, v] of Object.entries(active.meta[k] || {})) if (v && v.n) o[id] = v.n; return o; });
  ipcMain.handle('hsr:profile', () => profile());
  ipcMain.handle('hsr:inventory', () => inventory());
  ipcMain.handle('hsr:progress', (e, id) => progress(id));
  ipcMain.handle('hsr:fetchUid', (e, uid) => fetchUid(uid));
  ipcMain.handle('hsr:import', (e) => importFile(e.sender));
  ipcMain.handle('hsr:importJson', (e, j) => importJson(j));
  ipcMain.handle('hsr:addRelics', async (e, list) => mergeRelics((await call('augment', list || [])).filter(Boolean), 'screen'));
  ipcMain.handle('hsr:setRelic', (e, id, patch) => setRelic(id, patch));
  ipcMain.handle('hsr:clear', (e, what) => clearData(what));
  ipcMain.handle('hsr:call', (e, op, args) => call(op, args, op === 'analyze'));
  ipcMain.handle('hsr:update', () => checkUpdate(true));
  ipcMain.handle('hsr:installApp', (e) => installAppUpdate(e.sender));
  ipcMain.handle('hsr:openLicense', () => { const f = serve('LICENSE-hsr-optimizer.txt'); if (f) shell.openPath(f); return !!f; });
  setTimeout(() => { checkUpdate(false).catch(() => {}); }, 8000);
  setInterval(() => { checkUpdate(false).catch(() => {}); }, 3600e3);
}

// app.json из подписанного пакета (новая версия, список отозванных ключей)
function appJson() { if (!active) pickActive(); return appJsonRaw; }
module.exports = { setup, serve, call, state, checkUpdate, pickActive, mergeRelics, appJson };
