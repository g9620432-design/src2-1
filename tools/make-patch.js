// Патч обновления: node tools/make-patch.js <папка app версии установщика> <папка app новой версии> <выходной файл>
// Печатает строку для app-release.json ("patch": {...}).
const P = require('../app/lib/patch.js');
const [base, nw, out, url] = process.argv.slice(2);
if (!base || !nw || !out) { console.error('usage: make-patch.js <base app dir> <new app dir> <out.hsrpatch> [url]'); process.exit(1); }
const r = P.build(base, nw, out);
console.error(`patch ${r.base} -> ${r.version}: ${r.files} files changed, ${r.remove} removed, ${(r.size / 1048576).toFixed(2)} MB`);
console.log(JSON.stringify({ base: r.base, version: r.version, url: url || '', sha256: r.sha256, size: r.size }));
