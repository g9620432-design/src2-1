'use strict';
// Данные для «Прокачки»: материалы для возвышения и следов персонажей (открытые данные StarRailRes).
// Скачиваются один раз и хранятся в кэше; обновляются раз в неделю.
const fs = require('fs');
const path = require('path');

const MIRRORS = ['https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/', 'https://cdn.jsdelivr.net/gh/Mar-7th/StarRailRes@master/'];
const WEEK = 7 * 864e5;
let DIR = null, fetchFn = null;
const mem = {};

function init(cacheDir, opts = {}) { DIR = path.join(cacheDir, 'srres'); fetchFn = opts.fetch || globalThis.fetch; }

async function getBuf(rel, timeout = 60000) {
  let last = null;
  for (const m of MIRRORS) {
    try {
      const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeout);
      const r = await fetchFn(m + rel, { signal: ac.signal }); clearTimeout(t);
      if (!r.ok) { last = new Error('HTTP ' + r.status); continue; }
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { last = e; }
  }
  throw last || new Error('net');
}

const ANCH = { Point01: 'basic', Point02: 'skill', Point03: 'ult', Point04: 'talent', Point19: 'msk', Point20: 'mtl' };
const mats = (l) => (l || []).map((m) => [String(m.id), +m.num]).filter((m) => m[1] > 0);

// книги опыта, очищенный эфир и кредиты — нужны всегда (опыт персонажей и конусов)
const ALWAYS = ['2', '211', '212', '213', '221', '222', '223'];
function build(src) {
  const { characters, character_promotions: prom, character_skill_trees: trees, items } = src;
  const used = new Set(ALWAYS);
  const chars = {};
  for (const c of Object.values(characters)) {
    const p = prom[c.id]; if (!p) continue;
    const asc = (p.materials || []).slice(0, 6).map(mats);
    const tr = {}, major = [], minor = [];
    for (const tid of c.skill_trees || []) {
      const t = trees[tid]; if (!t) continue;
      const lv = (t.levels || []).map((l) => mats(l.materials));
      const k = ANCH[t.anchor];
      if (k) tr[k] = { max: t.max_level, lv, id: String(tid) };
      else if (t.max_level === 1 && lv[0] && lv[0].length) (/^Point0[678]$/.test(t.anchor) ? major : minor).push({ n: t.name || '', m: lv[0], id: String(tid) });
    }
    for (const l of [asc, ...Object.values(tr).map((x) => x.lv), major.map((x) => x.m), minor.map((x) => x.m)]) for (const a of l) for (const [id] of a) used.add(id);
    chars[c.id] = { n: c.name, r: c.rarity, p: c.path, e: c.element, asc, tr, major, minor };
  }
  // световые конусы: материалы возвышения
  const cones = {};
  for (const c of Object.values(src.light_cones || {})) {
    const p = (src.light_cone_promotions || {})[c.id]; if (!p) continue;
    const asc = (p.materials || []).slice(0, 6).map(mats);
    for (const a of asc) for (const [id] of a) used.add(id);
    cones[c.id] = { n: c.name, r: c.rarity, p: c.path, asc };
  }
  const it = {};
  for (const id of used) { const x = items[id]; if (x) it[id] = { n: x.name, r: x.rarity, f: (x.come_from || []).slice(0, 6), t: x.type || '' }; }
  return { v: 2, at: Date.now(), chars, cones, items: it };
}

async function data(lang, force) {
  lang = lang === 'en' ? 'en' : 'ru';
  if (mem[lang] && !force && Date.now() - mem[lang].at < WEEK) return mem[lang];
  const f = path.join(DIR, `planner-${lang}.json`);
  let cached = null;
  try { cached = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { /* */ }
  if (cached && !force && cached.v === 2 && Date.now() - cached.at < WEEK) return (mem[lang] = cached);
  try {
    const src = {};
    for (const n of ['characters', 'character_promotions', 'character_skill_trees', 'items', 'light_cones', 'light_cone_promotions']) src[n] = JSON.parse((await getBuf(`index_min/${lang}/${n}.json`)).toString('utf8'));
    const d = build(src);
    fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(f, JSON.stringify(d));
    return (mem[lang] = d);
  } catch (e) {
    if (cached) return (mem[lang] = cached);
    throw e;
  }
}

// значки предметов и персонажей: app://srres/icon/item/2.png
async function icon(rel) {
  if (!/^icon\/(item|character|light_cone)\/\d+\.png$/.test(rel)) return null;
  const f = path.join(DIR, rel.replace(/\//g, '_'));
  if (fs.existsSync(f)) return f;
  const buf = await getBuf(rel, 30000);
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(f, buf);
  return f;
}

module.exports = { init, data, icon, build };
