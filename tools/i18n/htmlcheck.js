// Русские строки из HTML (текст и подсказки), которые английский словарь не переводит полностью.
// node htmlcheck.js ../../app/renderer/launcher.html ../../app/renderer/index.html
const fs = require('fs'), vm = require('vm'), path = require('path');
const R = path.join(__dirname, '../../app/renderer');
const ctx = { window: { api: { lang: 'en' }, confirm() {}, alert() {} }, document: { readyState: 'complete', documentElement: {}, addEventListener() {} }, setTimeout: () => 0, MutationObserver: function () {}, console };
ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(R + '/i18n.js', 'utf8').replace(/window\.(I18N|T)\s*=/g, 'window.$1 ='), ctx);
vm.runInContext(fs.readFileSync(R + '/i18n-en.js', 'utf8'), ctx);
const tr = ctx.window.I18N.tr, CY = /[А-Яа-яЁё]/;
const seen = new Set();
for (const f of process.argv.slice(2)) {
  let h = fs.readFileSync(f, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const items = [];
  for (const m of h.matchAll(/(?:title|placeholder|data-tip|aria-label|label)="([^"]*)"/g)) items.push(m[1]);
  for (const m of h.replace(/<[^>]+>/g, '\n').split('\n')) items.push(m);
  for (let t of items) {
    t = t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
    if (!t || !CY.test(t) || seen.has(t)) continue; seen.add(t);
    const r = tr(t); if (CY.test(r)) console.log(path.basename(f) + ': ' + t + '   →   ' + r);
  }
}
