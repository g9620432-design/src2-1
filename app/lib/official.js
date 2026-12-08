'use strict';
// Официальные русские названия из текстов игры поверх названий сайта (миры, некоторые карты и типы меток).
const path = require('path');
const fs = require('fs');
let OFF = { worlds: {}, worldsByEn: {}, maps: {}, types: {}, fix: [] };
try { OFF = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'official-ru.json'), 'utf8')); } catch (e) { /* без словаря */ }

const stripVer = (s) => String(s || '').replace(/^\s*v?\d+(\.\d+)*\s+/i, '').trim();
function worldRu(wid, en) {
  return OFF.worlds[wid] || OFF.worldsByEn[stripVer(en).toLowerCase()] || null;
}
function fix(s) {
  if (!s) return s;
  for (const [a, b] of OFF.fix || []) s = s.split(a).join(b);
  return s;
}
function localizeData(d) {
  if (!d) return d;
  if (d.names && d.names.ru) for (const [k, v] of Object.entries(OFF.types || {})) d.names.ru[k] = v;
  if (d.maps && d.maps.worlds) {
    for (const [wid, w] of Object.entries(d.maps.worlds)) { const r = worldRu(wid, w.en); if (r) w.ru = r; }
  }
  if (d.maps && Array.isArray(d.maps.maps)) {
    for (const m of d.maps.maps) {
      if (!m.name) m.name = { en: m.key, ru: m.key };
      if (OFF.maps[m.mid]) m.name.ru = OFF.maps[m.mid];
      m.name.ru = fix(m.name.ru);
      for (const o of m.overlays || []) if (o.name) o.name.ru = fix(o.name.ru);
    }
  }
  return d;
}
module.exports = { localizeData, worldRu, stripVer };
