// Активация HSR Chest Overlay (автор: z1kzak).
// Ключ — подписанная строка «HSRO-…» (Ed25519), проверяется без интернета.
//  • формат 1: бессрочный ключ или ключ до даты (как раньше);
//  • формат 2: ключ на N дней — срок идёт с первой активации на этом компьютере.
// Отзыв утёкших ключей — списком "revoked" в app-release.json репозитория данных (приходит вместе с пакетом, подписан).
// v2.0: если в app-release.json указан "licenseServer", ключ ещё и привязывается к компьютерам (не больше 2 на ключ)
// через бесплатный сервер автора (Cloudflare Worker). Без сервера всё работает как раньше — полностью без интернета.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { readJson, writeJsonAtomic } = require('./store');

const PUBKEY = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAfOUY6DmdaCSBfLyiMMEu3Tuo26UZ5zhEcwQRTbt5c3Y=\n-----END PUBLIC KEY-----\n';
const EPOCH = Date.UTC(2024, 0, 1);
const DAY = 864e5;
const KINDS = { 1: 'sub', 2: 'personal', 3: 'days' };
// где ещё запоминается дата первой активации ключа на N дней (переустановка программы её не сбрасывает)
const REG = 'HKCU\\Software\\z1kzak\\HSRO';
const MARK = () => path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'), 'z1kzak', 'hsro.dat');

let FILE = null, CFG = {}, remote = () => null, data = { key: '', lastSeen: 0, acts: {}, online: {} }, appVer = '', fetchFn = globalThis.fetch;
// сколько дней ключ работает без подтверждения сервером (нет интернета или сайт недоступен);
// "licenseServer": { "url": "…", "grace": 0 } — никогда не отключать из-за отсутствия связи
const graceMs = () => { const r = remote(); const s = r && r.licenseServer; const g = s && typeof s === 'object' && s.grace != null ? +s.grace : 14; return Number.isFinite(g) && g > 0 ? g * 864e5 : Infinity; };

const b64u = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const dayNum = (t) => { const d = new Date(t); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / DAY); };
const dayIso = (n) => new Date(EPOCH + n * DAY).toISOString().slice(0, 10);
const localIso = (t) => { const d = new Date(t); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const hhmm = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

function parseKey(str) {
  const raw = String(str || '');
  const tok = raw.match(/HSRO-([A-Za-z0-9_-]{90,})/i); // ключ внутри сообщения («Ваш товар: HSRO-…»)
  const s = tok ? tok[1] : raw.replace(/\s+/g, '').replace(/^HSRO-/i, '');
  if (s.length < 90 || !/^[A-Za-z0-9_-]+$/.test(s)) return { ok: false, error: 'format' };
  const buf = b64u(s);
  if (buf.length < 6 + 64) return { ok: false, error: 'format' };
  if (buf[0] > 2) return { ok: false, error: 'newer' };
  if (buf[0] < 1) return { ok: false, error: 'format' };
  const payload = buf.subarray(0, buf.length - 64), sig = buf.subarray(buf.length - 64);
  let good = false;
  try { good = crypto.verify(null, payload, crypto.createPublicKey(PUBKEY), sig); } catch (e) { good = false; }
  if (!good) return { ok: false, error: 'signature' };
  const v2 = payload[0] === 2;
  const n = payload.readUInt16BE(2), iss = payload.readUInt16BE(4);
  const k = {
    ok: true,
    id: crypto.createHash('sha256').update(sig).digest('base64url').slice(0, 8),
    kind: v2 ? 'days' : (KINDS[payload[1]] || 'personal'),
    issued: dayIso(iss),
    name: payload.subarray(6).toString('utf8').slice(0, 48),
  };
  if (v2) { if (!n) return { ok: false, error: 'format' }; k.days = n; k.expires = ''; k.expDay = 0; }
  else { k.expires = n ? dayIso(n) : ''; k.expDay = n; }
  return k;
}

function now() { return Math.max(Date.now(), data.lastSeen || 0); } // перевод часов назад не продлевает ключ
function touch() { const t = Date.now(); if (t > (data.lastSeen || 0) + 3600e3) { data.lastSeen = t; save(); } }
function save() { try { writeJsonAtomic(FILE, data); } catch (e) { /* */ } }
function revoked() { const r = remote(); return new Set(Array.isArray(r && r.revoked) ? r.revoked.map(String) : []); }
function buyUrl() { const r = remote(); const u = (r && r.buyUrl) || CFG.buyUrl || ''; return /^https:\/\//.test(u) ? u : ''; }
const https = (u) => /^https:\/\//.test(String(u || ''));
// где купить ключ: "shops" из app-release.json (меняется без новой версии) или из license-config.json.
// У магазина может быть список сроков "plans": [{ days: 7, price, url? }, … { days: 0 — навсегда }]
function shops() {
  const r = remote();
  let list = (r && Array.isArray(r.shops) && r.shops) || (Array.isArray(CFG.shops) && CFG.shops) || null;
  if (!list) { const u = buyUrl(); list = u ? [{ name: /boosty/i.test(u) ? 'Boosty' : 'FunPay', url: u, price: CFG.price }] : []; }
  return list.filter((s) => s && https(s.url)).slice(0, 4)
    .map((s) => ({
      name: String(s.name || 'Shop').slice(0, 30), url: String(s.url), price: s.price || null,
      plans: (Array.isArray(s.plans) ? s.plans : []).filter((p) => p && Number.isFinite(+p.days) && +p.days >= 0).slice(0, 6)
        .map((p) => ({ days: Math.round(+p.days), price: p.price || null, url: https(p.url) ? String(p.url) : String(s.url) })),
    }));
}

// ---------- дата первой активации ключа на N дней ----------
function regRead() {
  if (process.platform !== 'win32') return {};
  try {
    const out = require('child_process').execFileSync('reg.exe', ['query', REG], { windowsHide: true, timeout: 4000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const o = {};
    for (const m of String(out).matchAll(/^\s+([A-Za-z0-9_-]{8})\s+REG_SZ\s+(\d{10,})\s*$/gm)) o[m[1]] = +m[2];
    return o;
  } catch (e) { return {}; }
}
function regWrite(id, t) {
  if (process.platform !== 'win32') return;
  try { require('child_process').execFile('reg.exe', ['add', REG, '/v', id, '/t', 'REG_SZ', '/d', String(t), '/f'], { windowsHide: true, timeout: 4000 }, () => {}); } catch (e) { /* */ }
}
function markRead() { try { const o = JSON.parse(fs.readFileSync(MARK(), 'utf8')); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function markWrite(o) { try { fs.mkdirSync(path.dirname(MARK()), { recursive: true }); fs.writeFileSync(MARK(), JSON.stringify(o)); } catch (e) { /* */ } }
let ext = null; // всё, что нашлось вне license.json (читается один раз)
function extActs() { if (!ext) { ext = {}; for (const src of [regRead(), markRead()]) for (const [id, t] of Object.entries(src)) if (+t > 0 && (!ext[id] || +t < ext[id])) ext[id] = +t; } return ext; }
function firstUse(id) {
  const a = (data.acts || {})[id], b = extActs()[id], c = ((data.online || {})[id] || {}).first;
  const t = [a, b, c].filter((x) => +x > 0);
  return t.length ? Math.min(...t) : 0;
}
function remember(id, t) {
  data.acts = data.acts || {};
  let changed = false;
  if (data.acts[id] !== t) { data.acts[id] = t; changed = true; }
  if (changed) save();
  const e = extActs();
  if (e[id] !== t) { e[id] = t; const m = markRead(); m[id] = t; markWrite(m); regWrite(id, t); }
}

function check(key, activating) {
  const k = parseKey(key);
  if (!k.ok) return k;
  if (revoked().has(k.id)) return { ...k, ok: false, error: 'revoked' };
  if (server()) {
    const o = (data.online || {})[k.id];
    if (o && o.err) return { ...k, ok: false, error: o.err, n: o.n || 0 };
    if (!activating && !(o && o.ok) && o && o.pend && Date.now() - o.pend > graceMs()) return { ...k, ok: false, error: 'online' };
  }
  if (k.kind === 'days') {
    let first = firstUse(k.id);
    if (!first && activating) first = Date.now();
    const end = (first || Date.now()) + k.days * DAY;
    const out = { ...k, first, endAt: end, expires: localIso(end), expTime: hhmm(end) };
    const left = end - now();
    if (left <= 0) return { ...out, ok: false, error: 'expired', daysLeft: 0 };
    return { ...out, daysLeft: Math.ceil(left / DAY), hoursLeft: Math.ceil(left / 3600e3) };
  }
  if (k.expDay) {
    const left = k.expDay - dayNum(now());
    if (left < 0) return { ...k, ok: false, error: 'expired', daysLeft: left };
    return { ...k, daysLeft: left + 1 };
  }
  return { ...k, daysLeft: null };
}

function state() {
  touch();
  const sh = shops();
  const base = { shops: sh.map(({ name, price, plans }) => ({ name, price, plans: plans.map(({ days, price: p }) => ({ days, price: p })) })) };
  if (data.key) {
    const k = check(data.key);
    if (k.ok) {
      if (k.kind === 'days' && !firstUse(k.id) && k.first === 0) remember(k.id, Date.now());
      const o = server() ? (data.online || {})[k.id] : null;
      return { ...base, ok: true, mode: 'key', name: k.name, kind: k.kind, days: k.days || 0, expires: k.expires, expTime: k.expTime || '', daysLeft: k.daysLeft, hoursLeft: k.hoursLeft || null, id: k.id, unconfirmed: !!(o && !o.ok && o.pend) };
    }
    base.keyError = k.error; base.keyExpired = k.expires || ''; base.keyKind = k.kind || ''; base.keyDays = k.days || 0; base.keyN = k.n || 0;
  }
  return { ...base, ok: false, mode: base.keyError ? 'bad' : 'none' };
}
const ok = () => state().ok;

async function activate(key) {
  let k = parseKey(key);
  if (k.ok && server()) {
    // привязка к компьютеру на сервере автора; повторная активация на этом же компьютере — всегда можно
    const o = (data.online || {})[k.id];
    if (o && o.err) { delete data.online[k.id]; save(); }
    const cur = data.key ? check(data.key) : null;
    const start = k.kind === 'days' && !firstUse(k.id) && cur && cur.ok && cur.kind === 'days' && cur.id !== k.id && cur.endAt > Date.now() ? cur.endAt : 0;
    const r = await online(k, start);
    if (!r.ok) return { ok: false, error: r.error, n: r.n || 0, state: state() };
  }
  k = check(key, true);
  if (!k.ok && k.error !== 'expired') return { ok: false, error: k.error, expires: k.expires || '', n: k.n || 0, state: state() };
  if (k.kind === 'days' && !firstUse(k.id)) {
    // новый ключ на N дней, пока действует прежний ключ на N дней, — его срок добавляется к оставшемуся
    const cur = data.key ? check(data.key) : null;
    const start = cur && cur.ok && cur.kind === 'days' && cur.id !== k.id && cur.endAt > Date.now() ? cur.endAt : Date.now();
    remember(k.id, start);
    k = check(key, false);
  }
  else if (k.kind === 'days' && !(data.acts || {})[k.id]) remember(k.id, firstUse(k.id));
  if (!k.ok) return { ok: false, error: k.error, expires: k.expires || '', state: state() };
  data.key = String(key).replace(/\s+/g, '');
  const tok = data.key.match(/HSRO-[A-Za-z0-9_-]{90,}/i); if (tok) data.key = tok[0];
  save();
  return { ok: true, state: state() };
}
function removeKey() { data.key = ''; save(); return state(); }

// ---------- сервер привязки ключей (необязательный) ----------
function server() { const r = remote(); const s = r && r.licenseServer; const u = s && (typeof s === 'string' ? s : s.url); return https(u) ? String(u).replace(/\/+$/, '') : ''; }
let mid = null;
function machineId() {
  if (mid) return mid;
  let raw = '';
  if (process.platform === 'win32') {
    try {
      const out = require('child_process').execFileSync('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { windowsHide: true, timeout: 4000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const m = String(out).match(/MachineGuid\s+REG_SZ\s+([0-9a-f-]{20,})/i); if (m) raw = m[1].toLowerCase();
    } catch (e) { /* */ }
  }
  if (!raw) raw = [os.hostname(), os.userInfo().username, (os.cpus()[0] || {}).model, os.totalmem()].join('|');
  mid = crypto.createHash('sha256').update('hsro|' + raw).digest('base64url').slice(0, 22);
  return mid;
}
async function online(k, start) {
  const u = server(); if (!u) return { ok: true };
  data.online = data.online || {};
  const o = data.online[k.id] || {};
  try {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 12000);
    const r = await fetchFn(u + '/activate', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ac.signal, body: JSON.stringify({ id: k.id, m: machineId(), kind: k.kind, days: k.days || 0, start: start || 0, v: appVer }) });
    clearTimeout(t);
    const j = await r.json().catch(() => null);
    if (j && j.ok) { data.online[k.id] = { ok: 1, at: Date.now(), first: k.kind === 'days' ? (+j.first || 0) : 0 }; save(); return { ok: true }; }
    if (j && (j.error === 'limit' || j.error === 'revoked')) { data.online[k.id] = { ok: 0, at: Date.now(), err: j.error, n: +j.n || 0 }; save(); return { ok: false, error: j.error, n: +j.n || 0 }; }
  } catch (e) { /* нет интернета или сервер недоступен */ }
  if (!o.ok && !o.pend) { data.online[k.id] = { ...o, pend: Date.now() }; save(); }
  return { ok: true, offline: true };
}
// раз в сутки подтверждаем ключ (и узнаём, если автор сбросил привязку); без интернета — до 14 дней (настраивается) можно не подтверждать
async function sync(force) {
  if (!data.key || !server()) return false;
  const k = parseKey(data.key); if (!k.ok) return false;
  const o = (data.online || {})[k.id] || {};
  if (!force && o.ok && Date.now() - (o.at || 0) < 864e5) return false;
  const before = JSON.stringify(o);
  await online(k, 0);
  return JSON.stringify((data.online || {})[k.id] || {}) !== before;
}

function setup(opts) {
  FILE = path.join(opts.user, 'license.json');
  CFG = readJson(path.join(opts.appDir, 'license-config.json'), {}) || {};
  if (typeof opts.remote === 'function') remote = opts.remote;
  if (opts.version) appVer = String(opts.version);
  if (typeof opts.fetch === 'function') fetchFn = opts.fetch;
  const d = readJson(FILE, null);
  if (d && typeof d === 'object') data = { key: String(d.key || ''), lastSeen: +d.lastSeen || 0, acts: d.acts && typeof d.acts === 'object' ? d.acts : {}, online: d.online && typeof d.online === 'object' ? d.online : {} };
  // активированный ключ на N дней: дата первой активации есть во всех местах
  try { const k = data.key && parseKey(data.key); if (k && k.ok && k.kind === 'days') { const f = firstUse(k.id); if (f) remember(k.id, f); } } catch (e) { /* */ }
}

// 2.1: данные для облачной синхронизации прогресса: только для активированного ключа и при настроенном сервере
function syncAuth() {
  const u = server(); if (!u || !data.key) return null;
  const k = check(data.key); if (!k.ok) return null;
  return { url: u, id: k.id, m: machineId(), t: crypto.createHash('sha256').update('hsro-sync|' + String(data.key).trim()).digest('base64url').slice(0, 32) };
}
const hasServer = () => !!server();

module.exports = { setup, state, ok, activate, removeKey, parseKey, shops, sync, machineId, syncAuth, hasServer };
