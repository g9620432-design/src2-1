'use strict';
// Загрузка и обновление данных карты с публичных адресов star-rail-map.appsample.com.
const { net } = require('electron');
const { decodeMarkers, parseCodes } = require('./decode');

const SITE = 'https://star-rail-map.appsample.com';
const MARKER_URLS = [
  'https://game-data.lemonapi.com/sr/markers_all.v2.json',
  'https://game-data.b-cdn.net/sr/markers_all.v2.json',
];
const NAMES_URL = SITE + '/api/markerNames.json?ver=1';
const CDN = 'https://game-cdn.appsample.com/';

async function fetchText(url, timeoutMs = 20000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await net.fetch(url, { signal: ac.signal, headers: { 'Cache-Control': 'no-cache' } });
    if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
    return await r.text();
  } finally { clearTimeout(t); }
}

function validMarkers(m) {
  return !!(m && m.decoded && Array.isArray(m.headers) && Array.isArray(m.data) && m.headers.includes('id') &&
    m.headers.includes('lng') && m.headers.includes('lat') && m.data.length > 500 &&
    m.data.slice(0, 50).every(r => Number.isFinite(r[m.headers.indexOf('lat')])));
}

// Сырые данные сайта: координаты зашифрованы перестановкой цифр (поле code) — расшифровываем сразу
async function fetchMarkers(codes) {
  let lastErr;
  for (const u of MARKER_URLS) {
    try {
      const raw = JSON.parse(await fetchText(u + '?t=' + Date.now()));
      const m = decodeMarkers(raw, codes);
      if (validMarkers(m)) return m;
      lastErr = new Error('bad markers format');
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('markers fetch failed');
}

async function fetchNames(markers) {
  const all = JSON.parse(await fetchText(NAMES_URL));
  const used = new Set();
  const H = markers.headers;
  const it = H.indexOf('type'), ir = H.indexOf('rawType');
  for (const r of markers.data) { used.add(r[it]); used.add(r[ir]); }
  const names = { ru: {}, en: {} };
  for (const lang of ['ru', 'en']) {
    const src = all[lang] || {};
    for (const t of used) if (src[t]) names[lang][t] = src[t];
  }
  if (!names.ru.o1) names.ru.o1 = 'Книги и записки';
  if (Object.keys(names.en).length < 50) throw new Error('bad names');
  return names;
}

// Разбор JS-строки в одинарных кавычках без eval
function unescapeJs(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== '\\') { out += c; continue; }
    const n = s[++i];
    switch (n) {
      case 'n': out += '\n'; break;
      case 't': out += '\t'; break;
      case 'r': out += '\r'; break;
      case 'b': out += '\b'; break;
      case 'f': out += '\f'; break;
      case 'v': out += '\v'; break;
      case '0': out += '\0'; break;
      case 'u': out += String.fromCharCode(parseInt(s.substr(i + 1, 4), 16)); i += 4; break;
      case 'x': out += String.fromCharCode(parseInt(s.substr(i + 1, 2), 16)); i += 2; break;
      default: out += n;
    }
  }
  return out;
}

function boundsForSize(size) {
  const [w, h] = size.split('x').map(Number);
  const ex = w / 1024 * 0.35, ny = h / 1024 * 0.35;
  return { north: ny, south: -ny, west: -ex, east: ex };
}

const STRIP_FLOOR = /\s*(этаж\s*-?\d+|Этаж\s*-?\d+|\d+F|F\d+|B\d+|Lt\.\s*\d+)\s*$/i;

function parseMapsFromAppJs(src, bundled) {
  // названия зон/этажей на разных языках: JSON.parse('{"zh":{...},"en":{...},"ru":{...}}')
  let names = null;
  const re = /JSON\.parse\('((?:[^'\\]|\\.)*)'\)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[1].length < 5000) continue;
    try {
      const o = JSON.parse(unescapeJs(m[1]));
      if (o && o.en && o.ru && o.en['38']) { names = o; break; }
    } catch (e) { /* skip */ }
  }
  const mapRe = /(\d+):\{mid:(\d+),wid:(\d+),(?:urlPrefetch:\[[^\]]*\],)?key:"([a-z_0-9]+)"(?:,overlayPreSelect:(\d+))?,overlays:\[([^\]]*)\]/g;
  const maps = [];
  while ((m = mapRe.exec(src))) {
    const ov = [];
    const r2 = /b\((\d+),"(\d+x\d+)"(?:,"([^"]*)")?(?:,"([^"]*)")?\)/g;
    let o;
    while ((o = r2.exec(m[6]))) ov.push({ id: +o[1], size: o[2], label: o[3] || '', suffix: o[4] || 'a' });
    if (!ov.length) continue;
    maps.push({ mid: +m[2], wid: +m[3], key: m[4], pre: +(m[5] || m[2]), overlays: ov });
  }
  if (maps.length < 40) throw new Error('maps parse: too few maps (' + maps.length + ')');
  const bundledByMid = new Map((bundled && bundled.maps || []).map(x => [x.mid, x]));
  const ru = (names && names.ru) || {}, en = (names && names.en) || {};
  for (const mp of maps) {
    const multi = mp.overlays.length > 1;
    const b = bundledByMid.get(mp.mid);
    const strip = s => (s ? s.replace(STRIP_FLOOR, '').trim() : s);
    const nru = multi ? strip(ru[mp.mid]) : ru[mp.mid];
    const nen = multi ? strip(en[mp.mid]) : en[mp.mid];
    mp.name = {
      en: (b && b.name && b.name.en) || nen || mp.key,
      ru: nru || (b && b.name && b.name.ru) || nen || mp.key,
    };
    for (const o of mp.overlays) {
      o.name = { en: en[o.id] || '', ru: ru[o.id] || '' };
      o.bounds = boundsForSize(o.size);
      o.img = `${CDN}sr/map/overlay-v2/${o.id}${o.suffix}-${o.size}.png`;
    }
  }
  const worlds = { ...((bundled && bundled.worlds) || {}) };
  // названия миров на сайте: world:{1:"Herta Space Station",...} (первое вхождение — английский)
  let siteWorlds = {};
  const wm = /world:\{((?:\d+:"[^"]*",?)+)\}/.exec(src);
  if (wm) for (const x of wm[1].matchAll(/(\d+):"([^"]*)"/g)) siteWorlds[x[1]] = unescapeJs(x[2]).replace(/^\s*v?\d+(\.\d+)*\s+/i, '').trim();
  for (const mp of maps) {
    if (worlds[mp.wid]) continue;
    const en = siteWorlds[mp.wid] || ('World ' + mp.wid);
    worlds[mp.wid] = { en, ru: siteWorlds[mp.wid] || ('Мир ' + mp.wid) };
  }
  return { worlds, maps };
}

async function fetchAppJs() {
  const html = await fetchText(SITE + '/');
  const mm = /\/_next\/static\/chunks\/pages\/_app-[a-z0-9]+\.js/.exec(html);
  if (!mm) throw new Error('app js not found');
  return fetchText(SITE + mm[0]);
}

// Доля меток, попадающих в границы изображений своих карт (проверка, что расшифровка верна)
function plausibility(markers, maps) {
  const H = markers.headers, iM = H.indexOf('mid'), iLat = H.indexOf('lat'), iLng = H.indexOf('lng');
  const byMid = new Map((maps.maps || []).map(m => [m.mid, m]));
  let n = 0, ok = 0;
  for (const r of markers.data) {
    const mp = byMid.get(r[iM]);
    if (!mp) continue;
    n++;
    if (mp.overlays.some(o => r[iLat] <= o.bounds.north && r[iLat] >= o.bounds.south && r[iLng] >= o.bounds.west && r[iLng] <= o.bounds.east)) ok++;
  }
  return n ? ok / n : 0;
}

module.exports = { fetchMarkers, fetchNames, fetchAppJs, parseCodes, plausibility, validMarkers, parseMapsFromAppJs, boundsForSize, CDN };
