'use strict';
const fs = require('fs');
const path = require('path');

function readJson(file, fallback) {
  try {
    const txt = fs.readFileSync(file, 'utf8');
    return JSON.parse(txt);
  } catch (e) {
    return fallback;
  }
}

function writeJsonAtomic(file, obj) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj));
    fs.renameSync(tmp, file);
    return true;
  } catch (e) {
    console.error('writeJsonAtomic failed', file, e);
    return false;
  }
}

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }

// deep merge: defaults <- saved (saved wins), arrays replaced
function deepMerge(base, over) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  if (!isObj(over)) return out;
  for (const k of Object.keys(over)) {
    if (isObj(base && base[k]) && isObj(over[k])) out[k] = deepMerge(base[k], over[k]);
    else out[k] = over[k];
  }
  return out;
}

module.exports = { readJson, writeJsonAtomic, deepMerge, isObj };
