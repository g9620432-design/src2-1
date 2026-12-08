/* HSR Chest Overlay 2.1 — «Прокачка»: материалы, опыт, конусы и энергия на персонажей (автор: z1kzak) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = window.api, I = window.I18N;
  const T = window.T || ((s, v) => (v ? String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)) : s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n) => Number(n || 0).toLocaleString(I ? I.locale() : 'ru-RU');
  const CAP = [20, 30, 40, 50, 60, 70, 80];
  const TR = [['basic', 'Базовая атака'], ['skill', 'Навык'], ['ult', 'Суперспособность'], ['talent', 'Талант'], ['msk', 'Навык спутника'], ['mtl', 'Талант спутника']];
  const EL = { Physical: 'Физический', Fire: 'Огонь', Ice: 'Лёд', Thunder: 'Электричество', Lightning: 'Электричество', Wind: 'Ветер', Quantum: 'Квант', Imaginary: 'Мнимость' };
  // опыт до следующего уровня (уровни 1→2 … 79→80): персонажи и световые конусы 3★/4★/5★ (данные игры)
  const CEXP = [200,300,500,600,1050,1670,2320,3060,3860,4740,5710,6730,7830,9000,10240,11550,12920,14360,15870,16580,16840,17100,17370,17640,17910,18190,18480,18760,19040,19340,19630,19930,20220,20530,20840,21140,21450,21760,22080,22390,25550,29140,32830,36600,40470,44430,48480,52630,56870,61190,65620,70130,74740,79450,84240,89120,94110,99190,104350,106240,111830,117530,123320,129210,135200,141290,147480,153780,160170,179260,199920,220920,242260,263930,285950,308300,331000,354040,377420];
  const LEXP = {
    3: [40,60,100,160,220,300,380,480,580,700,820,950,1090,1240,1390,1560,1730,1910,2090,2170,2260,2350,2430,2520,2620,2710,2800,2900,2990,3100,3200,3300,3400,3510,3620,3730,3830,3950,4060,4170,4580,4840,5110,5380,5660,5950,6230,6530,6830,7140,7450,7760,8090,8410,8750,9080,9430,9770,10130,10480,10970,11560,12160,12760,13370,13990,14620,15260,15910,16570,18490,20230,22000,23790,25610,27450,29320,31220,33140],
    4: [50,80,140,210,300,400,510,640,780,930,1090,1260,1460,1650,1860,2080,2300,2540,2790,2900,3010,3130,3240,3360,3490,3610,3740,3860,3990,4130,4260,4400,4540,4680,4820,4970,5110,5260,5410,5560,6100,6450,6810,7180,7550,7930,8310,8710,9110,9520,9940,10350,10780,11220,11660,12110,12570,13030,13500,13980,14630,15420,16210,17010,17830,18660,19500,20350,21220,22100,24650,26970,29330,31720,34140,36600,39100,41620,44180],
    5: [60,100,170,260,370,500,640,800,970,1160,1360,1580,1820,2060,2320,2600,2880,3180,3490,3620,3760,3910,4050,4200,4360,4510,4670,4830,4990,5160,5330,5500,5670,5850,6030,6210,6390,6580,6760,6950,7630,8060,8510,8970,9440,9910,10390,10890,11390,11900,12420,12940,13480,14020,14580,15140,15710,16290,16880,17470,18290,19270,20260,21260,22290,23320,24370,25440,26520,27620,30810,33710,36660,39650,42680,45750,48870,52030,55230],
  };
  const expSum = (tbl, a, b) => { let s = 0; for (let l = Math.max(1, a); l < Math.min(80, b); l++) s += tbl[l - 1] || 0; return s; };
  // «уровень + возвышение»: 20 — до возвышения, 20✦ — уже возвышен (потолок 30)
  const STEPS = [[1, 0], [10, 0], [20, 0], [20, 1], [30, 1], [30, 2], [40, 2], [40, 3], [50, 3], [50, 4], [60, 4], [60, 5], [70, 5], [70, 6], [75, 6], [80, 6]];
  // сколько даёт один забег (уровень Равновесия 6, по данным игроков): опыт/кредиты — за 10 энергии, материалы — штук «фиолетового» эквивалента
  const YIELD = { exp: 80000, aether: 29000, credit: 50000, calyx: 1.6, shadow: 3.2, echo: 1.5 };
  const COST = { exp: 10, aether: 10, credit: 10, calyx: 10, shadow: 30, echo: 30 };
  let D = null, store = null, view = 'list', edit = null, q = '', loadErr = false, loading = false, progNote = '';

  const cname = (id) => { const c = D.chars[id]; if (!c) return id; if (/\{NICKNAME\}/.test(c.n)) return T('Первопроходец') + ' · ' + T(EL[c.e] || c.e); return c.n; };
  const cimg = (id) => `app://hsr/img/c/${encodeURIComponent(id)}.webp`;
  const iimg = (id) => `app://srres/icon/item/${encodeURIComponent(id)}.png`;
  function defPlan(id) {
    const c = D.chars[id]; const p = { id, asc: [0, 6], lv: [1, 80], major: true, minor: true, done: [] };
    for (const [k] of TR) if (c.tr[k]) p[k] = [1, c.tr[k].max];
    return p;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v | 0));
  // план «от текущего до максимума» по данным профиля (UID) или файла сканера
  function planFrom(id, pr) {
    const c = D.chars[id], p = defPlan(id);
    if (!pr) return p;
    p.lv = [clamp(pr.lv || 1, 1, 80), 80]; p.asc = [clamp(pr.asc, 0, 6), 6];
    const SK = { basic: 'basic', skill: 'skill', ult: 'ult', talent: 'talent' };
    for (const [k] of TR) {
      const t = c.tr[k]; if (!t) continue;
      let cur = pr.trees && t.id ? pr.trees[t.id] : null;
      if (cur == null && pr.skills && SK[k]) cur = pr.skills[SK[k]];
      if (cur == null && pr.ms) cur = k === 'msk' ? pr.ms.skill : k === 'mtl' ? pr.ms.talent : null;
      p[k] = [clamp(cur || 1, 1, t.max), t.max];
    }
    const done = [];
    if (pr.trees) { for (const m of [...c.major, ...c.minor]) if (m.id && pr.trees[m.id] >= 1) done.push(m.id); } else if (pr.traces) {
      c.major.forEach((m, i) => { if (pr.traces['ability_' + (i + 1)]) done.push(m.id || 'M' + i); });
      c.minor.forEach((m, i) => { if (pr.traces['stat_' + (i + 1)]) done.push(m.id || 'm' + i); });
    }
    p.done = done;
    p.major = c.major.some((m, i) => !done.includes(m.id || 'M' + i));
    p.minor = c.minor.some((m, i) => !done.includes(m.id || 'm' + i));
    if (pr.lc && D.cones && D.cones[pr.lc.id]) p.lc = { id: pr.lc.id, lv: [clamp(pr.lc.lv || 1, 1, 80), 80], asc: [clamp(pr.lc.asc, 0, 6), 6] };
    return p;
  }
  const lvOf = (p) => p.lv || [p.asc[0] ? CAP[p.asc[0] - 1] : 1, CAP[p.asc[1]]];
  function addMats(acc, list) { for (const [id, n] of list || []) acc[id] = (acc[id] || 0) + n; }
  function need(p) {
    const c = D.chars[p.id]; const acc = {}; if (!c) return acc;
    for (let i = p.asc[0]; i < p.asc[1]; i++) addMats(acc, c.asc[i]);
    for (const [k] of TR) { const t = c.tr[k]; if (!t || !p[k]) continue; for (let l = p[k][0]; l < p[k][1]; l++) addMats(acc, t.lv[l]); }
    const done = new Set(p.done || []);
    if (p.major) c.major.forEach((m, i) => { if (!done.has(m.id || 'M' + i)) addMats(acc, m.m); });
    if (p.minor) c.minor.forEach((m, i) => { if (!done.has(m.id || 'm' + i)) addMats(acc, m.m); });
    // опыт: считаем в «Путеводителях путешественника» (20 000 опыта), кредиты — 20% от опыта
    const lv = lvOf(p), ex = expSum(CEXP, lv[0], lv[1]);
    if (ex > 0) { addMats(acc, [['213', Math.ceil(ex / 20000)], ['2', Math.round(ex * 0.2)]]); }
    // световой конус: возвышение + очищенный эфир (6000 опыта), кредиты — 50% от опыта
    const lc = p.lc && D.cones && D.cones[p.lc.id];
    if (lc) {
      for (let i = p.lc.asc[0]; i < p.lc.asc[1]; i++) addMats(acc, lc.asc[i]);
      const le = expSum(LEXP[lc.r] || LEXP[5], p.lc.lv[0], p.lc.lv[1]);
      if (le > 0) addMats(acc, [['223', Math.ceil(le / 6000)], ['2', Math.round(le * 0.5)]]);
    }
    return acc;
  }
  // ---------- энергия освоения ----------
  function kindOf(id) {
    if (id === '2') return 'credit';
    if (id === '211' || id === '212' || id === '213') return 'exp';
    if (id === '221' || id === '222' || id === '223') return 'aether';
    if (/^110[1-3]\d\d$/.test(id)) return 'calyx';
    if (/^1104\d\d$/.test(id)) return 'shadow';
    if (/^1105\d\d$/.test(id)) return 'echo';
    return '';
  }
  const KN = { exp: 'Золотой чашелист — опыт персонажей', aether: 'Золотой чашелист — опыт конусов', credit: 'Золотой чашелист — кредиты', calyx: 'Багровый чашелист', shadow: 'Застойная тень', echo: 'Эхо войны' };
  const where = (id) => { const f = ((D.items[id] || {}).f || []).find((x) => /^(Чашелист|Застойная тень|Эхо войны|Calyx|Stagnant Shadow|Echo of War)/i.test(x)); return f || ''; };
  function energy(total) {
    const have = (store && store.have) || {};
    const rows = new Map();
    const add = (key, label, item, runs, kind) => { if (runs <= 0) return; const r = rows.get(key) || { key, label, item, runs: 0, kind }; r.runs += runs; rows.set(key, r); };
    const eq = {};
    for (const [id, n] of Object.entries(total)) {
      const k = kindOf(id); if (!k) continue;
      const left = Math.max(0, n - (+have[id] || 0)); 
      if (k === 'calyx') { const g = id.slice(0, 5); const r = (D.items[id] || {}).r || 2; const w = r >= 4 ? 1 : r === 3 ? 1 / 3 : 1 / 9; eq[g] = eq[g] || { need: 0, have: 0, id }; eq[g].need += n * w; eq[g].have += (+have[id] || 0) * w; if (r >= 4) eq[g].id = id; continue; }
      if (!left) continue;
      if (k === 'exp') add('exp', T(KN.exp), '213', left * 20000 / YIELD.exp, k);
      else if (k === 'aether') add('aether', T(KN.aether), '223', left * 6000 / YIELD.aether, k);
      else if (k === 'credit') add('credit', T(KN.credit), '2', left / YIELD.credit, k);
      else add(id, where(id) || T(KN[k]), id, left / YIELD[k], k);
    }
    for (const g of Object.values(eq)) { const l = g.need - g.have; if (l > 0.01) add(g.id, where(g.id) || T(KN.calyx), g.id, l / YIELD.calyx, 'calyx'); }
    const list = [...rows.values()].map((r) => ({ ...r, runs: Math.ceil(r.runs - 1e-9), tp: Math.ceil(r.runs - 1e-9) * COST[r.kind] })).sort((a, b) => b.tp - a.tp);
    const tp = list.reduce((s, r) => s + r.tp, 0);
    const echoRuns = list.filter((r) => r.kind === 'echo').reduce((s, r) => s + r.runs, 0);
    return { list, tp, days: Math.ceil(tp / 240), echoWeeks: Math.ceil(echoRuns / 3) };
  }
  function allTotal() { const total = {}; for (const p of (store.plans || []).filter((x) => D.chars[x.id])) addMats(total, Object.entries(need(p))); return total; }
  const runsTxt = (n) => T(I ? I.plural(n, '{r} забег', '{r} забега', '{r} забегов', '{r} run', '{r} runs') : '{r} забегов', { r: num(n) });
  function energyHtml(total) {
    const e = energy(total); if (!e.list.length) return '';
    const top = e.list[0];
    return `<div class="card glass pl-en"><div class="ch"><div class="st-ic teal"><svg viewBox="0 0 24 24"><path d="M13 3 5 14h6l-1 7 8-11h-6z"/></svg></div><div><b>${T('Энергия освоения')}</b><small>${T('Всего ≈{tp} энергии — это ≈{d} дн. (240 энергии в день)', { tp: num(e.tp), d: num(e.days) })}${e.echoWeeks > 1 ? ' · ' + T('«Эхо войны» — не больше 3 раз в неделю: ≈{w} нед.', { w: e.echoWeeks }) : ''}</small></div></div>
      <div class="pl-today"><span>${T('Сегодня лучше всего потратить энергию на')}</span><b data-noi18n>${esc(top.label)}</b><small>${runsTxt(top.runs)} · ${T('{tp} энергии', { tp: num(top.tp) })}</small></div>
      <div class="pl-en-l">${e.list.map((r) => `<div><img src="${iimg(r.item)}" alt="" loading="lazy"><span data-noi18n>${esc(r.label)}</span><em>${runsTxt(r.runs)}</em><b>${num(r.tp)}</b></div>`).join('')}</div>
      <p class="hx-note">${T('Примерно, для уровня Равновесия 6: чашелист — 10 энергии, тень и эхо войны — 30. Материалы врагов (ядра, детали и т. п.) падают с противников и в энергию не входят.')}</p></div>`;
  }
  const sortIds = (ids) => ids.sort((a, b) => (a === '2' ? -1 : b === '2' ? 1 : 0) || ((D.items[b] || {}).r || 0) - ((D.items[a] || {}).r || 0) || a.localeCompare(b));
  function matsHtml(acc, withHave) {
    const ids = sortIds(Object.keys(acc)); if (!ids.length) return `<p class="hx-muted">${T('Ничего не нужно — всё уже прокачано')}</p>`;
    const have = (store && store.have) || {};
    return `<div class="pm">${ids.map((id) => {
      const it = D.items[id] || { n: id, r: 2, f: [] }; const h = +have[id] || 0; const left = Math.max(0, acc[id] - h);
      const tip = `<b>${esc(it.n)}</b>` + (it.f && it.f.length ? '<br>' + T('Где взять') + ': ' + it.f.map(esc).join('; ') : '');
      return `<div class="pm-i r${it.r || 2} ${withHave && !left ? 'done' : ''}" data-tip="${esc(tip)}"><img src="${iimg(id)}" alt="" loading="lazy"><div><span>${esc(it.n)}</span><b>${num(withHave ? left : acc[id])}${withHave && h ? ` <em>${T('из')} ${num(acc[id])}</em>` : ''}</b></div>${withHave ? `<input class="hx-in pm-h" type="number" min="0" data-have="${esc(id)}" value="${h || ''}" placeholder="${T('есть')}">` : ''}</div>`;
    }).join('')}</div>`;
  }
  const lvTxt = (p) => { const l = lvOf(p); return `${T('ур.')} ${l[0]}→${l[1]}`; };
  const lcTxt = (p) => (p.lc && D.cones && D.cones[p.lc.id] ? ` · ${T('конус')} «${esc(D.cones[p.lc.id].n)}» ${p.lc.lv[0]}→${p.lc.lv[1]}` : '');
  const trTxt = (p) => TR.filter(([k]) => p[k]).map(([k]) => `${p[k][0]}→${p[k][1]}`).join(' · ');

  function listView(root) {
    const plans = (store.plans || []).filter((p) => D.chars[p.id]);
    const total = {}; for (const p of plans) addMats(total, Object.entries(need(p)));
    root.innerHTML = `<div class="card glass">
      <div class="ch"><div class="st-ic violet"><svg viewBox="0 0 24 24"><path d="M5 19V9M10 19V5M15 19v-7M20 19V8"/></svg></div><div><b>${T('План прокачки')}</b><small>${T('Добавьте персонажей — программа посчитает все материалы для возвышения и следов, и где их взять.')}</small></div></div>
      <div class="ca"><button class="btn primary" id="plAdd">${T('Добавить персонажа')}</button></div>
    </div>
    ${plans.length ? `<div class="pl">${plans.map((p, i) => `<div class="card glass pl-c" data-i="${i}"><img class="r${D.chars[p.id].r}" src="${cimg(p.id)}" alt=""><div><b>${esc(cname(p.id))}</b><small>${lvTxt(p)} · ${T('следы')} ${trTxt(p)}${lcTxt(p)}</small></div><button class="btn" data-ed="${i}">${T('Изменить')}</button><button class="btn" data-del="${i}" title="${T('Убрать из плана')}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`).join('')}</div>
    <div class="card glass"><div class="ch"><div><b>${T('Всего нужно')}</b><small>${T('Впишите, сколько у вас уже есть, — покажем, сколько осталось добыть. Наведите на материал, чтобы увидеть, где его взять.')}</small></div></div>${matsHtml(total, true)}</div>` : `<div class="card glass"><p class="hx-muted">${T('План пока пуст.')}</p></div>`}
    ${plans.length ? energyHtml(total) : ''}
    <p class="hx-note">${T('Опыт считается в «Путеводителях путешественника» (20 000 опыта), опыт конусов — в «Очищенном эфире» (6 000). Кредиты — вместе с повышением уровня. Данные: StarRailRes.')}</p>`;
    $('plAdd').onclick = () => { view = 'pick'; render(); };
    root.querySelectorAll('[data-ed]').forEach((b) => (b.onclick = () => { edit = { ...plans[+b.dataset.ed], _i: +b.dataset.ed }; view = 'edit'; render(); }));
    root.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { const all = store.plans.filter((p) => D.chars[p.id]); all.splice(+b.dataset.del, 1); save({ plans: all }); render(); }));
    root.querySelectorAll('[data-have]').forEach((inp) => (inp.onchange = () => { const h = { ...(store.have || {}) }; const v = Math.max(0, parseInt(inp.value, 10) || 0); if (v) h[inp.dataset.have] = v; else delete h[inp.dataset.have]; save({ have: h }); render(); }));
  }
  function pickView(root) {
    const ids = Object.keys(D.chars).filter((id) => !q || cname(id).toLowerCase().includes(q.toLowerCase())).sort((a, b) => (D.chars[b].r - D.chars[a].r) || cname(a).localeCompare(cname(b)));
    root.innerHTML = `<div class="hx-row"><button class="back" id="plBack">← ${T('Назад')}</button><input class="hx-in" id="plQ" placeholder="${T('Поиск по имени')}" value="${esc(q)}"></div>
      <div class="cgrid">${ids.map((id) => `<button class="cc" data-c="${esc(id)}"><div class="av r${D.chars[id].r}"><img class="p" src="${cimg(id)}" alt="" loading="lazy"></div><div class="nm">${esc(cname(id))}</div></button>`).join('')}</div>`;
    $('plBack').onclick = () => { view = 'list'; render(); };
    const qi = $('plQ'); qi.oninput = () => { q = qi.value; const pos = qi.selectionStart; pickView(root); const n = $('plQ'); n.focus(); n.setSelectionRange(pos, pos); };
    root.querySelector('.cgrid').onclick = (e) => { const b = e.target.closest('.cc'); if (!b) return; edit = defPlan(b.dataset.c); edit._i = -1; view = 'edit'; render(); };
  }
  const opts = (from, to, sel, fmt) => { let h = ''; for (let i = from; i <= to; i++) h += `<option value="${i}" ${i === sel ? 'selected' : ''}>${fmt ? fmt(i) : i}</option>`; return h; };
  // выбор «уровень + возвышение» одним списком
  function stepOpts(lv, asc) {
    const list = STEPS.slice(); if (!list.some((x) => x[0] === lv && x[1] === asc)) list.push([lv, asc]);
    list.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    return list.map(([l, a]) => `<option value="${l}:${a}" ${l === lv && a === asc ? 'selected' : ''}>${l}${a > 0 && CAP[a - 1] === l ? ' ✦' : ''}</option>`).join('');
  }
  const lvRow = (label, key, o, hint) => `<div class="row"><div><b>${T(label)}</b>${hint ? `<small>${T(hint)}</small>` : ''}</div><div class="pe-r"><select class="hx-in" data-lv="${key}" data-j="0">${stepOpts(o.lv[0], o.asc[0])}</select><span>→</span><select class="hx-in" data-lv="${key}" data-j="1">${stepOpts(o.lv[1], o.asc[1])}</select></div></div>`;
  function editView(root) {
    const c = D.chars[edit.id]; const p = edit;
    if (!p.lv) p.lv = lvOf(p);
    if (!p.done) p.done = [];
    const row = (label, key, max) => `<div class="row"><div><b>${T(label)}</b></div><div class="pe-r"><select class="hx-in" data-k="${key}" data-j="0">${opts(1, max, p[key][0])}</select><span>→</span><select class="hx-in" data-k="${key}" data-j="1">${opts(1, max, p[key][1])}</select></div></div>`;
    const left = (arr, pre) => arr.filter((m, i) => !p.done.includes(m.id || pre + i)).length;
    const cones = D.cones ? Object.entries(D.cones).filter(([, x]) => x.p === c.p).sort((x, y) => y[1].r - x[1].r || x[1].n.localeCompare(y[1].n)) : [];
    const lc = p.lc && D.cones && D.cones[p.lc.id];
    root.innerHTML = `<div class="hx-row"><button class="back" id="plBack">← ${T('Назад')}</button></div>
      <div class="card glass pe"><div class="cd-top"><div class="av r${c.r}"><img src="${cimg(p.id)}" alt=""></div><div><h2>${esc(cname(p.id))}</h2><small class="hx-muted">${T('Сейчас → цель')}${progNote ? ' · ' + T(progNote) : ''}</small></div></div>
        <div class="rows">
          ${lvRow('Уровень', 'char', p, '✦ — уже возвышен')}
          ${TR.filter(([k]) => c.tr[k]).map(([k, l]) => row(l, k, c.tr[k].max)).join('')}
          <div class="row"><div><b>${T('Основные следы')}</b><small>${T('осталось открыть: {n} из {m}', { n: left(c.major, 'M'), m: c.major.length })}</small></div><label class="sw"><input type="checkbox" id="peMaj" ${p.major ? 'checked' : ''}><i></i><span>${T('ещё открыть')}</span></label></div>
          <div class="row"><div><b>${T('Бонусы характеристик')}</b><small>${T('осталось открыть: {n} из {m}', { n: left(c.minor, 'm'), m: c.minor.length })}</small></div><label class="sw"><input type="checkbox" id="peMin" ${p.minor ? 'checked' : ''}><i></i><span>${T('ещё открыть')}</span></label></div>
          ${cones.length ? `<div class="row"><div><b>${T('Световой конус')}</b><small>${T('того же пути')}</small></div><div class="pe-r"><select class="hx-in" id="peLc" style="width:300px;max-width:100%"><option value="">${T('не прокачивать')}</option>${cones.map(([id, x]) => `<option value="${id}" ${p.lc && p.lc.id === id ? 'selected' : ''}>${esc(x.n)} · ${x.r}★</option>`).join('')}</select></div></div>` : ''}
          ${lc ? lvRow('Уровень конуса', 'lc', p.lc) : ''}
        </div>
        <div class="ca"><button class="btn primary" id="peSave">${p._i >= 0 ? T('Сохранить') : T('Добавить в план')}</button></div>
      </div>
      <div class="card glass"><div class="ch"><div><b>${T('Нужно для этого персонажа')}</b></div></div><div id="peMats">${matsHtml(need(p), false)}</div></div>`;
    $('plBack').onclick = () => { view = edit._i >= 0 ? 'list' : 'pick'; progNote = ''; render(); };
    const upd = () => { $('peMats').innerHTML = matsHtml(need(p), false); };
    root.querySelectorAll('select[data-k]').forEach((s) => (s.onchange = () => {
      const k = s.dataset.k, j = +s.dataset.j; p[k][j] = +s.value;
      if (p[k][0] > p[k][1]) { if (j === 0) p[k][1] = p[k][0]; else p[k][0] = p[k][1]; editView(root); return; }
      upd();
    }));
    root.querySelectorAll('select[data-lv]').forEach((s) => (s.onchange = () => {
      const o = s.dataset.lv === 'lc' ? p.lc : p, j = +s.dataset.j; const [l, a] = s.value.split(':').map(Number);
      o.lv[j] = l; o.asc[j] = a;
      if (o.lv[0] > o.lv[1] || o.asc[0] > o.asc[1]) { const k = j === 0 ? 1 : 0; o.lv[k] = o.lv[j]; o.asc[k] = o.asc[j]; }
      editView(root);
    }));
    $('peMaj').onchange = (e) => { p.major = e.target.checked; upd(); };
    $('peMin').onchange = (e) => { p.minor = e.target.checked; upd(); };
    const lcs = $('peLc'); if (lcs) lcs.onchange = () => { p.lc = lcs.value ? { id: lcs.value, lv: [1, 80], asc: [0, 6] } : null; editView(root); };
    $('peSave').onclick = () => {
      const all = (store.plans || []).filter((x) => D.chars[x.id]); const clean = { ...p }; delete clean._i;
      if (p._i >= 0) all[p._i] = clean; else all.push(clean);
      save({ plans: all }); view = 'list'; progNote = ''; render();
    };
  }
  async function save(patch) { store = { ...store, ...patch }; try { store = await api.invoke('today:set', patch); } catch (e) { /* */ } }
  function render() {
    const root = $('p-plan'); if (!root) return;
    if (!D) {
      root.innerHTML = loading ? `<div class="card glass"><p class="hx-muted"><span class="hx-spin"></span> ${T('Загружаю данные о материалах…')}</p></div>` : `<div class="card glass"><p class="lic-p warn">${T('Не получилось скачать данные о материалах. Проверьте интернет и откройте раздел ещё раз.')}</p><div class="ca"><button class="btn" id="plRetry">${T('Повторить')}</button></div></div>`;
      const r = $('plRetry'); if (r) r.onclick = () => load(true);
      return;
    }
    if (view === 'pick') pickView(root); else if (view === 'edit' && edit) editView(root); else listView(root);
  }
  async function load(force) {
    if (D && !force) { render(); return; }
    loading = true; render();
    try {
      const [r, s] = await Promise.all([api.invoke('plan:data'), api.invoke('today:get')]);
      store = s || {}; if (r && r.ok) D = r.data; loadErr = !(r && r.ok);
    } catch (e) { loadErr = true; }
    loading = false; render();
  }
  // нет картинки в пакете «Персонажей» — берём значок из открытых данных
  document.addEventListener('error', (e) => { const t = e.target; if (!t || t.tagName !== 'IMG' || !t.closest || !t.closest('#p-plan')) return; const m = /app:\/\/hsr\/img\/c\/(\d+)\.webp/.exec(t.src); if (m) t.src = `app://srres/icon/character/${m[1]}.png`; else t.style.visibility = 'hidden'; }, true);
  document.addEventListener('click', (e) => { const n = e.target.closest && e.target.closest('.nav[data-page="plan"]'); if (n) setTimeout(() => load(), 0); });
  // «В план прокачки» из раздела «Персонажи»: от текущего уровня и следов до максимума
  async function addFor(id) {
    id = String(id);
    await load();
    if (!D || !D.chars[id]) return false;
    let pr = null; try { pr = await api.invoke('hsr:progress', id); } catch (e) { /* */ }
    const all = (store.plans || []).filter((x) => D.chars[x.id]);
    const i = all.findIndex((x) => x.id === id);
    edit = { ...planFrom(id, pr), _i: i };
    progNote = pr ? (pr.src === 'scan' ? 'текущий уровень и следы — из файла сканера' : 'текущий уровень и следы — из профиля по UID') : 'нет данных о прокачке — считаем с 1 уровня';
    view = 'edit';
    const n = document.querySelector('.nav[data-page="plan"]'); if (n) n.click(); else render();
    return true;
  }
  // подсказка для «Сегодня»: куда лучше потратить энергию по плану прокачки
  async function suggest() {
    try {
      store = (await api.invoke('today:get')) || store || {};
      if (!(store.plans || []).length) return null; // без плана данные о материалах не качаем
      if (!D) { const r = await api.invoke('plan:data'); if (r && r.ok) D = r.data; }
      if (!D) return null;
      const e = energy(allTotal()); if (!e.list.length) return null;
      return { label: e.list[0].label, runs: e.list[0].runs, runsTxt: runsTxt(e.list[0].runs), tp: e.list[0].tp, total: e.tp, days: e.days };
    } catch (err) { return null; }
  }
  window.HSRPlan = { load, render, addFor, suggest };
})();
