'use strict';
// Обновление «маленьким патчем» (2.1+): вместо установщика (~100 МБ) скачиваются только изменённые файлы (обычно 1–3 МБ).
// Патч собирается от версии установщика (base). Папка программы не меняется: новая версия раскладывается
// в папку данных (patch/<версия>) и запускается через boot.js. Целостность: sha256 патча — в подписанном app.json,
// sha256 каждого файла — внутри патча.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const MAGIC = 'HSRPATCH1';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const SKIP = /^(node_modules|test|\.git)(\/|$)|^package-lock\.json$|^build\.js$|\.map$|^\.ok$/;
function walk(dir, rel = '', out = []) {
  for (const n of fs.readdirSync(rel ? path.join(dir, rel) : dir)) {
    const r = rel ? rel + '/' + n : n;
    if (SKIP.test(r)) continue;
    const st = fs.statSync(path.join(dir, r));
    if (st.isDirectory()) walk(dir, r, out); else out.push(r);
  }
  return out;
}
const pkg = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
const depsSig = (p) => JSON.stringify(p.dependencies || {});
const safeRel = (r) => typeof r === 'string' && r.length < 300 && !r.split('/').includes('..') && !path.isAbsolute(r) && /^[\w\-. /()+]+$/.test(r) && !SKIP.test(r);

// сборка (для автора): node tools/make-patch.js <папка старой версии> <папка новой> <файл>
function build(baseDir, newDir, outFile) {
  const bp = pkg(baseDir), np = pkg(newDir);
  if (depsSig(bp) !== depsSig(np)) throw new Error('изменились библиотеки (dependencies) — нужен полный установщик');
  const bfiles = walk(baseDir), nfiles = walk(newDir), nset = new Set(nfiles);
  const bsha = new Map(bfiles.map((r) => [r, sha(fs.readFileSync(path.join(baseDir, r)))]));
  const files = [], bufs = [];
  for (const r of nfiles) {
    const b = fs.readFileSync(path.join(newDir, r)), h = sha(b);
    if (bsha.get(r) !== h) { files.push({ p: r, size: b.length, sha256: h }); bufs.push(b); }
  }
  const remove = bfiles.filter((r) => !nset.has(r));
  const head = { format: 1, base: bp.version, version: np.version, files, remove, deps: depsSig(np), built: new Date().toISOString() };
  const gz = zlib.gzipSync(Buffer.concat([Buffer.from(MAGIC + '\n' + JSON.stringify(head) + '\n'), ...bufs]), { level: 9 });
  fs.writeFileSync(outFile, gz);
  return { base: head.base, version: head.version, files: files.length, remove: remove.length, size: gz.length, sha256: sha(gz) };
}

function parse(gz) {
  const raw = zlib.gunzipSync(gz, { maxOutputLength: 400 * 1048576 });
  const n1 = raw.indexOf(10);
  if (raw.subarray(0, n1).toString() !== MAGIC) throw new Error('not a patch');
  const n2 = raw.indexOf(10, n1 + 1);
  const head = JSON.parse(raw.subarray(n1 + 1, n2).toString('utf8'));
  if (head.format !== 1 || !Array.isArray(head.files)) throw new Error('format');
  let off = n2 + 1; const out = [];
  for (const f of head.files) {
    if (!safeRel(f.p)) throw new Error('bad path ' + f.p);
    const b = raw.subarray(off, off + f.size); off += f.size;
    if (b.length !== f.size || sha(b) !== f.sha256) throw new Error('hash ' + f.p);
    out.push([f.p, b]);
  }
  return { head, out };
}

// установка: копия установленной версии + изменённые файлы → patch/<версия>; запустится при следующем старте
function apply(gz, baseDir, patchRoot) {
  const { head, out } = parse(gz);
  const bp = pkg(baseDir);
  if (head.base !== bp.version) throw new Error('base');
  if (head.deps && head.deps !== depsSig(bp)) throw new Error('deps');
  const ver = String(head.version).replace(/[^\w.-]/g, '');
  fs.mkdirSync(patchRoot, { recursive: true });
  const tmp = path.join(patchRoot, ver + '.tmp'), fin = path.join(patchRoot, ver);
  fs.rmSync(tmp, { recursive: true, force: true });
  const rm = new Set(head.remove || []);
  for (const r of walk(baseDir)) {
    if (rm.has(r)) continue;
    const d = path.join(tmp, r); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(path.join(baseDir, r), d);
  }
  for (const [r, b] of out) { const d = path.join(tmp, r); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, b); }
  if (pkg(tmp).version !== head.version) throw new Error('version');
  fs.writeFileSync(path.join(tmp, '.ok'), new Date().toISOString());
  fs.rmSync(fin, { recursive: true, force: true });
  fs.renameSync(tmp, fin);
  fs.writeFileSync(path.join(patchRoot, 'current.json'), JSON.stringify({ base: head.base, version: head.version, fails: 0, at: Date.now() }));
  // старые патчи больше не нужны
  for (const n of fs.readdirSync(patchRoot)) if (n !== ver && n !== 'current.json') { try { fs.rmSync(path.join(patchRoot, n), { recursive: true, force: true }); } catch (e) { /* */ } }
  return { version: head.version, files: out.length };
}

// программа открылась — патч рабочий (счётчик неудачных запусков обнуляется)
function bootOk(patchRoot) {
  if (!process.env.HSRO_PATCH_DIR) return;
  try { const f = path.join(patchRoot, 'current.json'); const c = JSON.parse(fs.readFileSync(f, 'utf8')); if (c.fails) { c.fails = 0; fs.writeFileSync(f, JSON.stringify(c)); } } catch (e) { /* */ }
}
// установлена новая полная версия — патчи от старой удаляются
function cleanup(patchRoot, baseVersion) {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(patchRoot, 'current.json'), 'utf8'));
    if (c.base === baseVersion && !(c.fails >= 2)) return;
  } catch (e) { if (!fs.existsSync(patchRoot)) return; }
  if (process.env.HSRO_PATCH_DIR) return;
  try { fs.rmSync(patchRoot, { recursive: true, force: true }); } catch (e) { /* */ }
}
const baseDir = () => process.env.HSRO_BASE_DIR || path.join(__dirname, '..');
const baseVersion = () => { try { return pkg(baseDir()).version; } catch (e) { return null; } };

module.exports = { build, parse, apply, bootOk, cleanup, baseDir, baseVersion, walk };
