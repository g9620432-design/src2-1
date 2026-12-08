'use strict';
// «Сегодня»: промокоды (от автора из app.json + открытый список), отметки ежедневных дел.
const fs = require('fs');
const path = require('path');

let FILE = null, CODES = null, CACHE = null, fetchFn = null;
let st = { server: '', daily: { day: '', done: [] }, weekly: { week: '', done: [] }, custom: [], hidden: [], used: [], energy: null, plans: [], have: {}, tour: 0, seenCodes: null, notified: {}, spent: null };

function init(userDir, cacheDir, opts = {}) {
  FILE = path.join(userDir, 'today.json'); CODES = path.join(cacheDir, 'codes.json'); CACHE = cacheDir;
  fetchFn = opts.fetch || globalThis.fetch;
  try { st = { ...st, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch (e) { /* */ }
}
function save() { try { fs.writeFileSync(FILE, JSON.stringify(st)); } catch (e) { /* */ } }
function get() { return st; }
function set(patch) {
  if (!patch || typeof patch !== 'object') return st;
  for (const k of ['server', 'daily', 'weekly', 'custom', 'hidden', 'used', 'energy', 'plans', 'have', 'tour', 'seenCodes', 'notified', 'spent']) if (k in patch) st[k] = patch[k];
  if (st.notified && typeof st.notified === 'object') { const e = Object.entries(st.notified); if (e.length > 300) st.notified = Object.fromEntries(e.sort((a, b) => b[1] - a[1]).slice(0, 200)); }
  if (Array.isArray(st.used) && st.used.length > 300) st.used = st.used.slice(-300);
  save(); return st;
}

const CODE_RE = /^[A-Z0-9]{6,20}$/;
async function codes(appJson) {
  const out = [], seen = new Set();
  const add = (c, rewards, src) => { const k = String(c || '').trim().toUpperCase(); if (!CODE_RE.test(k) || seen.has(k)) return; seen.add(k); out.push({ code: k, rewards: rewards ? String(rewards).slice(0, 200) : '', src }); };
  // от автора: "codes": [{ "code": "...", "ru": "60 звёздного нефрита", "en": "...", "until": "2026-12-01" }]
  const now = new Date().toISOString().slice(0, 10);
  for (const c of (appJson && Array.isArray(appJson.codes) ? appJson.codes : [])) if (c && (!c.until || String(c.until) >= now)) add(c.code, c.ru || c.rewards || '', 'author');
  let web = null;
  try { const j = JSON.parse(fs.readFileSync(CODES, 'utf8')); if (Date.now() - j.at < 3 * 3600e3) web = j.list; } catch (e) { /* */ }
  if (!web) {
    try {
      const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 12000);
      const r = await fetchFn('https://hoyo-codes.seria.moe/codes?game=hkrpg', { signal: ac.signal }); clearTimeout(t);
      const j = await r.json();
      web = (j && Array.isArray(j.codes) ? j.codes : []).filter((c) => !c.status || c.status === 'OK').map((c) => ({ code: c.code, rewards: c.rewards || '' })).slice(0, 30);
      try { fs.writeFileSync(CODES, JSON.stringify({ at: Date.now(), list: web })); } catch (e) { /* */ }
    } catch (e) { try { web = JSON.parse(fs.readFileSync(CODES, 'utf8')).list; } catch (e2) { web = []; } }
  }
  for (const c of web || []) add(c.code, c.rewards, 'web');
  return out;
}

// ---------- календарь: баннеры, события, испытания (открытый API ennead.cc, данные HoYoLAB) ----------
// время в ответе — для сервера «Европа»; для Америки и Азии интерфейс сдвигает «серверное» время сам
const CH_KIND = { ChallengeTypeChasm: 'moc', ChallengeTypeStory: 'pf', ChallengeTypeBoss: 'as', ChallengeTypePeak: 'peak' };
function normCal(j) {
  const t = (x) => (+x > 1e9 ? +x * 1000 : 0);
  const img = (u) => (typeof u === 'string' && /^https:\/\/act-webstatic\.hoyoverse\.com\/[\w\-/.]+\.(png|jpe?g|webp)$/i.test(u) ? 'app://hoyo/' + u.slice(8) : '');
  const jade = (rw) => (Array.isArray(rw) ? rw.filter((r) => r && +r.id === 1).reduce((a, r) => a + (+r.amount || 0), 0) : 0);
  const str = (x, n) => String(x == null ? '' : x).slice(0, n || 120);
  const items = (b) => [...(b.characters || []), ...(b.light_cones || [])].filter((x) => x && x.name);
  return {
    events: (Array.isArray(j.events) ? j.events : []).map((e) => ({ id: e.id, name: str(e.name), type: str(e.type_name, 40), start: t(e.start_time), end: t(e.end_time), jade: jade(e.rewards) })).filter((e) => e.name && e.end),
    banners: (Array.isArray(j.banners) ? j.banners : []).map((b) => ({
      id: b.id, v: str(b.version, 8), start: t(b.start_time), end: t(b.end_time), kind: (b.characters || []).length ? 'char' : 'lc',
      five: items(b).filter((x) => +x.rarity === 5).map((x) => ({ name: str(x.name, 60), icon: img(x.icon) })),
      four: items(b).filter((x) => +x.rarity === 4).map((x) => str(x.name, 60)),
    })).filter((b) => b.end && b.five.length),
    challenges: (Array.isArray(j.challenges) ? j.challenges : []).map((c) => ({ id: c.id, kind: CH_KIND[c.type_name] || 'other', name: str(c.name), start: t(c.start_time), end: t(c.end_time), jade: jade(c.rewards) })).filter((c) => c.end),
  };
}
async function calendar(lang, force) {
  lang = lang === 'en' ? 'en' : 'ru';
  const f = path.join(CACHE, `calendar-${lang}.json`);
  let c = null; try { c = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { /* */ }
  if (c && !force && Date.now() - c.at < 3 * 3600e3) return { ...c.data, at: c.at };
  try {
    const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 15000);
    const r = await fetchFn('https://api.ennead.cc/mihoyo/starrail/calendar?lang=' + lang, { signal: ac.signal }); clearTimeout(tm);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = normCal(await r.json());
    if (data.banners.length || data.events.length) { const at = Date.now(); try { fs.writeFileSync(f, JSON.stringify({ at, data })); } catch (e) { /* */ } return { ...data, at }; }
  } catch (e) { /* нет сети — из кэша */ }
  return c ? { ...c.data, at: c.at, stale: true } : null;
}

// ---------- время сервера (для уведомлений в main; та же логика, что в интерфейсе) ----------
const TZ = { eu: 1, us: -5, asia: 8 };
function serverKey() { if (TZ[st.server] != null) return st.server; const off = -new Date().getTimezoneOffset() / 60; return off >= 5 ? 'asia' : off <= -3 ? 'us' : 'eu'; }
function nextReset(t = Date.now()) {
  const tz = TZ[serverKey()]; const s = new Date(t + tz * 3600e3);
  let r = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate(), 4) - tz * 3600e3; if (r <= t) r += 864e5;
  const sd = new Date(r + tz * 3600e3); const wd = (sd.getUTCDay() + 6) % 7; const w = r + ((7 - wd) % 7) * 864e5;
  return { day: r, week: w };
}
function gameWeek(t = Date.now()) { const d = new Date(t + TZ[serverKey()] * 3600e3 - 4 * 3600e3); const wd = (d.getUTCDay() + 6) % 7; return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - wd)).toISOString().slice(0, 10); }
// сдвиг «серверного» времени из календаря (дано для Европы)
function calShift() { return (1 - TZ[serverKey()]) * 3600e3; }
function energyNow() { const e = st.energy; if (!e || e.v == null) return null; const cap = +e.cap || 240; const v = e.v >= cap ? e.v : Math.min(cap, Math.floor(e.v + (Date.now() - e.at) / 360000)); return { v, cap, at: e.at }; }

module.exports = { init, get, set, codes, calendar, normCal, nextReset, gameWeek, calShift, energyNow, serverKey };
