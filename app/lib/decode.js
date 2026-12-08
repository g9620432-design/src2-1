'use strict';
// Декодирование координат меток так же, как это делает сайт star-rail-map.appsample.com:
// цифры 1–9 в lat/lng переставлены по таблице, выбираемой полем `code`.
const DEFAULT_CODES = {
  1: [4463, 127, 3, 3, 2, 31],
  2: [2, 3, 3, 3, 7, 11, 67, 773],
  3: [3, 3, 3, 7, 11, 67, 773],
};

function rowsOf(raw) {
  if (raw.compressionVersion !== 1) return raw.data;
  const t = raw.data, ids = t.id || [], out = [];
  let acc = 0;
  for (let n = 0; n < ids.length; n++) out.push(raw.headers.map(h => (h === 'id' ? (acc += ids[n]) : t[h][n])));
  return out;
}

function decodeMarkers(raw, codes) {
  if (!raw || raw.decoded) return raw;
  const table = { ...DEFAULT_CODES, ...(codes || {}) };
  const code = raw.code || 0;
  let perm = [];
  if (code) {
    const f = table[code];
    if (!f) throw new Error('неизвестный код шифрования координат: ' + code);
    perm = ('0' + f.reduce((a, b) => a * b)).split('');
  }
  const dec = perm.length ? (v) => Number(String(v).replace(/[1-9]/g, d => String(perm.indexOf(d)))) : (v) => Number(v);
  const H = raw.headers;
  const iLat = H.indexOf('lat'), iLng = H.indexOf('lng');
  const data = rowsOf(raw).map(r => {
    const x = r.slice();
    x[iLat] = dec(r[iLat]);
    x[iLng] = dec(r[iLng]);
    return x;
  });
  return { time: raw.time, code: 0, decoded: true, sourceCode: code, headers: H, data };
}

// таблица кодов из JS сайта: codes:()=>rK});var rK={1:[...],2:[...]}
function parseCodes(src) {
  const m = /codes:\(\)=>([\w$]+)\}\);var\s+\1=(\{[0-9:,\[\]\s]+\})/.exec(src);
  if (!m) return null;
  try { return JSON.parse(m[2].replace(/(\d+):/g, '"$1":')); } catch (e) { return null; }
}

module.exports = { decodeMarkers, parseCodes, DEFAULT_CODES };
