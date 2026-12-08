'use strict';
// HSR Chest Overlay — запуск (автор: z1kzak).
// v2.1: обновление «маленьким патчем». Если скачан и проверен патч новой версии (папка данных → patch\<версия>),
// программа запускается из него, иначе — установленная версия. Патч, который дважды не смог запуститься, пропускается.
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

function verGT(a, b) { const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); } return false; }
function userDir() {
  app.setName('HSR Chest Overlay');
  try { const exeDir = path.dirname(process.execPath); if (app.isPackaged && fs.existsSync(path.join(exeDir, 'portable.txt'))) app.setPath('userData', path.join(exeDir, 'userdata')); } catch (e) { /* */ }
  return app.getPath('userData');
}

let target = __dirname, ver = null;
try {
  if (!process.argv.includes('--no-patch') && !process.env.HSRO_NO_PATCH) {
    const PD = path.join(userDir(), 'patch'), CJ = path.join(PD, 'current.json');
    const cur = JSON.parse(fs.readFileSync(CJ, 'utf8'));
    const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version;
    const dir = path.join(PD, String(cur.version).replace(/[^\w.-]/g, ''));
    if (cur.base === base && verGT(cur.version, base) && !(cur.fails >= 2) && fs.existsSync(path.join(dir, '.ok')) && fs.existsSync(path.join(dir, 'main.js'))) {
      cur.fails = (cur.fails || 0) + 1; // main.js обнулит, когда окно программы откроется
      fs.writeFileSync(CJ, JSON.stringify(cur));
      target = dir; ver = cur.version;
    }
  }
} catch (e) { target = __dirname; }

if (target !== __dirname) {
  process.env.HSRO_PATCH_DIR = target; process.env.HSRO_BASE_DIR = __dirname;
  // библиотеки (node_modules) остаются в установленной версии
  const Module = require('module');
  process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
  Module._initPaths();
  try { app.setVersion(ver); } catch (e) { /* */ }
  try { require(path.join(target, 'main.js')); }
  catch (e) {
    // патч не запустился — отключаем его и перезапускаемся установленной версией
    try { const CJ = path.join(path.dirname(target), 'current.json'); const cur = JSON.parse(fs.readFileSync(CJ, 'utf8')); cur.fails = 9; cur.error = String(e && e.message || e).slice(0, 300); fs.writeFileSync(CJ, JSON.stringify(cur)); } catch (er) { /* */ }
    try { app.relaunch(); } catch (er) { /* */ }
    app.exit(0);
  }
} else {
  require('./main.js');
}
