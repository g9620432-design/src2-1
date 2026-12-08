// Финальные косметические фиксы аудита №3
const fs = require('fs');
const APP = 'C:/Users/oleg/.zcode/workspace/draft-3d55a6d5-cde8-4526-b2c9-ab0f5d2e71aa/app-2-2';
let log = [];

// 1) «вариантов собрано / проверены лучшие N» + guard деления на ноль
let h = fs.readFileSync(APP + '/renderer/hsr-ui.js', 'utf8');
h = h.split("${total} ${T('вариантов собрано, проверены лучшие 6 полным расчётом')}").join("${total} ${T('вариантов собрано')}, ${T('проверены лучшие')} ${Math.min(6, total)}");
h = h.split('best && x.p != null ? ((x.p / best.p) * 100).toFixed(0)').join('best && x.p != null && best.p > 0 ? ((x.p / best.p) * 100).toFixed(0)');
log.push('hsr-ui: min(6,total)=' + h.includes('Math.min(6, total)') + ', NaN-guard=' + h.includes('best.p > 0'));

// 2) run-токен раньше первой записи body.innerHTML в renderOpt
if (!h.includes('if (S.optRun !== run) return;')) {
  h = h.split("      const missing = OPT_PARTS.filter((p) => !(cand[p] || []).length);").join("      if (S.optRun !== run) return;\n      const missing = OPT_PARTS.filter((p) => !(cand[p] || []).length);");
}
log.push('hsr-ui: ранний run-guard=' + h.includes('if (S.optRun !== run) return;'));

// 3) endgame: локальная дата в поле
let e = fs.readFileSync(APP + '/renderer/endgame-ui.js', 'utf8');
if (!e.includes('getTimezoneOffset')) {
  e = e.split('value="${new Date().toISOString().slice(0, 10)}"').join('value="${new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)}"');
  log.push('endgame: локальная дата=true');
} else log.push('endgame: дата уже локальная');
fs.writeFileSync(APP + '/renderer/endgame-ui.js', e);

// 4) relic-batch: same/fail после empty продолжают пустую серию
let b = fs.readFileSync(APP + '/renderer/relic-batch.js', 'utf8');
if (!b.includes("if (emptyStreak) emptyStreak++")) {
  b = b.split("          else if (r.kind === 'empty') { emptyStreak++; if (emptyStreak >= 10) break; }").join("          else if (r.kind === 'empty') { emptyStreak++; if (emptyStreak >= 10) break; }\n          else if (emptyStreak) emptyStreak++;");
}
log.push('relic-batch: soft-streak=' + b.includes('if (emptyStreak) emptyStreak++'));

// 5) renderWarn: кнопка сохранения, когда есть несохранённое
const finishBtn = `data-a="finish">\${T('Готово — свести итог')}</button>`;
if (b.includes(finishBtn) && !b.includes('data-a="save">${T(\'Сохранить собранное')) {
  b = b.split(finishBtn).join(finishBtn + "${collected.length - savedCount > 0 ? `\n      <button class=\"btn small primary\" data-a=\"save\">\${T('Сохранить собранное ({n})', { n: collected.length - savedCount })}</button>` : ''}");
  log.push('relic-batch: save-кнопка в renderWarn=true');
}

fs.writeFileSync(APP + '/renderer/relic-batch.js', b);

// 6) i18n: строка ошибки сохранения
let i = fs.readFileSync(APP + '/renderer/i18n-en.js', 'utf8');
if (!i.includes('Сохранить не получилось')) {
  i = i.replace(/\n\}\);\s*$/, '\n' + JSON.stringify('Сохранить не получилось — собранное осталось. Нажми «Добавить все {n}» ещё раз.') + ': ' + JSON.stringify("Couldn't save — the collected relics are kept. Press “Add all {n}” again.") + ',\n});\n');
  log.push('i18n: save-error=true');
}
fs.writeFileSync(APP + '/renderer/i18n-en.js', i);

for (const l of log) console.log(l);
