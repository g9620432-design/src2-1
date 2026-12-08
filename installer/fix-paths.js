// Замена мёртвых путей /data/sr/... на реальные, с обратными слешами для NSIS
const fs = require('fs');
const path = require('path');
const BASE = 'C:\\Users\\oleg\\.zcode\\workspace\\draft-3d55a6d5-cde8-4526-b2c9-ab0f5d2e71aa';
let s = fs.readFileSync(path.join(__dirname, 'installer.nsi.bak'), 'utf8');
if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
const KIT = BASE + '\\src-2-1\\installer\\';
const APP = BASE + '\\app-2-2\\assets\\';
const DIST = BASE + '\\dist\\';
s = s.split('/data/sr/installer/').join(KIT);
s = s.split('/data/sr/app/assets/').join(APP);
s = s.split('/data/sr/app/').join(APP + 'assets\\');
s = s.split('/data/sr/release/').join(DIST);
// версия и SRC/OUTDIR вшиваются прямо (командные /D ломаются об MSYS)
s = s.replace('!define APPVER "2.1.0"', '!define APPVER "3.0.0"');
s = s.replace('!define SRC "/data/sr/pkg/HSR Chest Overlay"', '!define SRC "' + BASE + '\\dist\\HSR Chest Overlay-win32-x64"');
s = s.replace('!define OUTDIR "/data/sr/release"', '!define OUTDIR "' + BASE + '\\dist"');
s = s.split('${SRC}/*.*').join('${SRC}\\*.*');
const left = (s.match(/\/data\/sr\//g) || []).length;
console.log('осталось /data/sr/:', left);
fs.writeFileSync(path.join(__dirname, 'installer-build.nsi'), '\uFEFF' + s, 'utf8');
