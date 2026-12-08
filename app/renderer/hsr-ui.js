/* HSR Chest Overlay 1.6 — «Персонажи», «Реликвии», «Калькулятор», «Мета».
   Расчёты: движок HSR Optimizer (MIT License, (c) Fribbels). Автор приложения: z1kzak. */
(function () {
  'use strict';
  const api = window.api;
  const $ = (id) => document.getElementById(id);
  const I = window.I18N, T = window.T;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const L = () => I.lang;
  const P = (o) => I.pick(o);
  const IMG = {
    c: (id) => `app://hsr/img/c/${id}.webp`, lc: (id) => `app://hsr/img/lc/${id}.webp`, set: (id) => `app://hsr/img/set/${id}.webp`,
    el: (e) => `app://hsr/img/element/${e}.webp`, path: (p) => `app://hsr/img/path/${p}.webp`, part: (p) => `app://hsr/img/part/${p}.webp`,
  };
  const PARTS = ['Head', 'Hands', 'Body', 'Feet', 'PlanarSphere', 'LinkRope'];
  const PARTN = { Head: ['Голова', 'Head'], Hands: ['Руки', 'Hands'], Body: ['Тело', 'Body'], Feet: ['Ноги', 'Feet'], PlanarSphere: ['Сфера', 'Planar Sphere'], LinkRope: ['Канат', 'Link Rope'] };
  const ELS = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'];
  const PATHS = ['Destruction', 'Hunt', 'Erudition', 'Harmony', 'Nihility', 'Preservation', 'Abundance', 'Remembrance', 'Elation'];
  const KIND = { dps: 'Урон', buffer: 'Поддержка', heal: 'Лечение', shield: 'Щит' };
  const ABIL = { BASIC: 'Базовая атака', SKILL: 'Навык', ULT: 'Суперспособность', FUA: 'Доп. атака', DOT: 'Периодический урон', BREAK: 'Урон пробития', MEMO_SKILL: 'Навык спутника', MEMO_TALENT: 'Талант спутника', ELATION_SKILL: 'Навык радости', SUPER_BREAK: 'Суперпробитие', ADDITIONAL: 'Доп. урон' };
  const COMBAT = ['HP', 'ATK', 'DEF', 'SPD', 'CRIT Rate', 'CRIT DMG', 'Break Effect', 'Effect Hit Rate', 'Effect RES', 'Energy Regeneration Rate', 'Outgoing Healing Boost'];
  const ERR = { bad_uid: 'UID — это 9 или 10 цифр', not_found: 'Игрок с таким UID не найден', maintenance: 'В игре техобслуживание — попробуйте позже', rate_limit: 'Слишком много запросов — подождите минуту', network: 'Нет соединения с сервером профилей', server: 'Сервер профилей временно недоступен', canceled: '', bad_file: 'Файл не читается — нужен JSON', unknown_format: 'Формат файла не поддерживается', parse: 'Не удалось разобрать файл' };

  const S = {
    meta: null, st: null, prof: null, inv: null, builds: new Map(), setk: {}, rel: [], rs: new Map(), rsKey: '',
    dps: (() => { try { return JSON.parse(localStorage.getItem('hsr.dps') || '{}'); } catch (e) { return {}; } })(),
    an: new Map(), page: '', cd: null, cdTab: 'build',
    cf: { q: '', el: '', path: '', own: false },
    rf: { part: '', set: '', main: '', who: '', sort: 'score', page: 0, q: '' },
    calc: { id: '', lc: '', s: 1, e: 0, team: null, swap: {}, base: null, res: null, busy: false, an: null },
    mf: { own: false, el: '' },
  };
  const toast = (t, bad) => { const el = $('toast'); if (!el || !t) return; el.textContent = t; el.classList.toggle('bad', !!bad); el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3600); };
  const call = (op, args) => api.invoke('hsr:call', op, args);
  const ch = (id) => S.meta && S.meta.chars[id];
  const cname = (id) => { const c = ch(id); if (!c) return String(id || '—'); return P(/^80\d\d/.test(id) ? c.ln : c.n); };
  const lcname = (id) => { const l = S.meta && S.meta.lcs[id]; return l ? P(l.n) : (id ? String(id) : T('без конуса')); };
  const setId = (key) => S.setk[key];
  const setname = (key) => { const id = setId(key); return id ? P(S.meta.sets[id].n) : key; };
  const statname = (k, short) => { const s = S.meta && S.meta.i18n.stats[k]; if (!s) return k; return short ? (L() === 'en' ? s.sen : s.sru) : (L() === 'en' ? s.en : s.ru); };
  const partname = (p) => { const x = PARTN[p]; return x ? x[L() === 'en' ? 1 : 0] : p; };
  const isPct = (k) => k !== 'SPD' && k !== 'HP' && k !== 'ATK' && k !== 'DEF';
  const fmtRel = (k, v) => (isPct(k) ? (+v).toFixed(1) + '%' : (k === 'SPD' ? (+v).toFixed(1) : String(Math.round(v))));
  const fmtComb = (k, v) => { if (v == null || !isFinite(v)) return '—'; return isPct(k) ? (v * 100).toFixed(1) + '%' : (k === 'SPD' ? (+v).toFixed(1) : Math.round(v).toLocaleString(I.locale())); };
  const num = (n) => Math.round(n || 0).toLocaleString(I.locale());
  const order = (id) => { const n = parseInt(id, 10); return (n >= 8000 ? 0 : Math.floor(n / 100)) * 1000 + (n % 100); };
  const visible = (id) => { const c = ch(id); return c && !c.old && !c.un; };
  const stars = (r) => `<span class="stars${r}">${'★'.repeat(r)}</span>`;
  const fmtAgo = (t) => { if (!t) return '—'; const m = Math.round((Date.now() - t) / 60000); if (m < 1) return T('только что'); if (m < 60) return T('{n} мин назад', { n: m }); const h = Math.round(m / 60); if (h < 24) return T('{n} ч назад', { n: h }); return new Date(t).toLocaleDateString(I.locale()); };
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  const rkey = (r) => [r.set, r.part, r.grade, r.enhance, r.main && r.main.stat, ...(r.substats || []).map((s) => s.stat + ':' + Math.round(s.value * 10))].join('|');
  const bkey = (b) => hash(JSON.stringify([b.id, b.form.characterEidolon, b.form.lightCone, b.form.lightConeSuperimposition, PARTS.map((p) => b.equipped && b.equipped[p] ? rkey(b.equipped[p]) : '')]));

  // ---------- подсказки ----------
  const tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip);
  document.addEventListener('mouseover', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.classList.remove('on'); return; }
    tip.innerHTML = t.getAttribute('data-tip'); tip.classList.add('on');
    const r = t.getBoundingClientRect(); const w = Math.min(340, tip.offsetWidth || 300);
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
    const below = r.bottom + 8 + tip.offsetHeight < innerHeight;
    tip.style.top = (below ? r.bottom + 8 : r.top - tip.offsetHeight - 8) + 'px';
  });

  // ---------- данные ----------
  async function load(what) {
    S.st = await api.invoke('hsr:state');
    if (!what || what === 'meta' || !S.meta) {
      S.meta = await api.invoke('hsr:meta');
      S.setk = {}; if (S.meta) for (const [id, s] of Object.entries(S.meta.sets)) S.setk[s.key] = id;
    }
    S.prof = await api.invoke('hsr:profile');
    S.inv = await api.invoke('hsr:inventory');
    builds();
    S.rel = allRelics();
    renderUpdate();
  }
  function builds() {
    S.builds = new Map();
    if (!S.meta) return;
    const inv = S.inv || { relics: [], chars: [] };
    const eq = new Map();
    for (const r of inv.relics || []) if (r.equippedBy) { if (!eq.has(r.equippedBy)) eq.set(r.equippedBy, {}); eq.get(r.equippedBy)[r.part] = r; }
    for (const f of inv.chars || []) {
      if (!f || !f.characterId || !ch(f.characterId)) continue;
      S.builds.set(f.characterId, { id: f.characterId, src: 'scan', level: f.characterLevel || 80, form: { characterId: f.characterId, characterEidolon: f.characterEidolon | 0, lightCone: f.lightCone || null, lightConeSuperimposition: f.lightConeSuperimposition || 1 }, equipped: eq.get(f.characterId) || {} });
    }
    const pt = (S.prof && S.prof.fetchedAt) || 0; const it = Math.max(0, ...Object.values(inv.sources || {}));
    for (const c of (S.prof && S.prof.chars) || []) if (ch(c.id) && (!S.builds.has(c.id) || pt >= it)) S.builds.set(c.id, { ...c, src: 'uid' });
  }
  function allRelics() {
    const seen = new Set(), out = [];
    for (const r of (S.inv && S.inv.relics) || []) { const k = rkey(r); if (!seen.has(k)) { seen.add(k); out.push(r); } }
    for (const c of (S.prof && S.prof.chars) || []) for (const r of Object.values(c.equipped || {})) { const k = rkey(r); if (!seen.has(k)) { seen.add(k); out.push({ ...r, equippedBy: c.id, src: 'uid' }); } }
    return out;
  }
  const ownIds = () => [...S.builds.keys()];
  function scoreChars() { const o = ownIds(); return o.length ? o : Object.keys(S.meta.chars).filter(visible); }

  // ---------- оценка билда (в фоне) ----------
  const dpsQ = []; let dpsBusy = false;
  function dpsOf(b) { const k = bkey(b); return S.dps[b.id] && S.dps[b.id].k === k ? S.dps[b.id] : null; }
  function queueDps() {
    for (const b of S.builds.values()) { const c = ch(b.id); if (!c || !c.kinds.length || dpsOf(b) || dpsQ.includes(b.id)) continue; dpsQ.push(b.id); }
    runDps();
  }
  async function runDps() {
    if (dpsBusy) return; dpsBusy = true;
    while (dpsQ.length) {
      const id = dpsQ.shift(); const b = S.builds.get(id); if (!b || dpsOf(b)) continue;
      const c = ch(id);
      try {
        const a = await call('analyze', { ch: b, ct: c.kinds[0], up: false });
        S.dps[id] = { k: bkey(b), p: a ? a.percent : null, ct: c.kinds[0], at: Date.now() };
        try { localStorage.setItem('hsr.dps', JSON.stringify(S.dps)); } catch (e) { /* */ }
        if (S.page === 'chars' && !S.cd) { const el = document.querySelector(`.cc[data-c="${id}"] .sc`); if (el) el.outerHTML = dpsBadge(id); else fillGrid(); }
      } catch (e) { S.dps[id] = { k: bkey(b), p: null, err: true, at: Date.now() }; }
    }
    dpsBusy = false;
  }
  const pctTxt = (p) => (p == null || !isFinite(p) ? '—' : Math.max(0, Math.round(p * 100)) + '%');
  function dpsClass(p) { return p >= 1.2 ? 's-ss' : p >= 1 ? 's-s' : p >= 0.8 ? 's-a' : p >= 0.6 ? 's-b' : 's-c'; }
  function dpsWord(p) { return p >= 1.2 ? T('Идеально') : p >= 1 ? T('Отлично') : p >= 0.8 ? T('Хорошо') : p >= 0.6 ? T('Неплохо') : p >= 0.4 ? T('Средне') : T('Слабо'); }
  function dpsBadge(id) { const b = S.builds.get(id); if (!b) return ''; const d = dpsOf(b); if (!d) return dpsQ.includes(id) || dpsBusy ? '<span class="sc"><span class="hx-spin" style="width:10px;height:10px"></span></span>' : ''; if (d.p == null) return ''; return `<span class="sc ${dpsClass(d.p)}" data-tip="${esc(T('Оценка билда: насколько он близок к хорошему (100%)'))}">${pctTxt(d.p)}</span>`; }

  // ---------- общий шаблон ----------
  function noPack(root) {
    root.innerHTML = `<div class="card glass hx-empty"><b>${T('Данные персонажей не загружены')}</b>${T('Подключитесь к интернету — данные скачаются автоматически.')}<div class="ca" style="justify-content:center"><button class="btn primary" id="hxUpd">${T('Проверить обновления')}</button></div></div>`;
    $('hxUpd').onclick = async () => { $('hxUpd').disabled = true; await api.invoke('hsr:update'); await load('meta'); render(); };
  }
  function accountCard() {
    const p = S.prof; const n = S.builds.size; const inv = S.st && S.st.inventory;
    const ic = '<div class="st-ic violet"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6"/><path d="M4.8 20c.7-3.9 3.6-6 7.2-6s6.5 2.1 7.2 6"/></svg></div>';
    if (!p) {
      return `<div class="card glass acc">${ic}<div class="acc-b"><b>${T('Загрузите свой аккаунт')}</b><small>${T('Введите UID — персонажи с витрины профиля и их реликвии загрузятся сами. Пароль не нужен.')}</small></div>
        <input class="hx-in" id="uidIn" placeholder="${esc(T('UID, например 700123456'))}" maxlength="10" inputmode="numeric"><button class="btn primary" id="uidGo">${T('Загрузить')}</button><button class="btn" id="impGo" data-tip="${esc(T('Файл из HSR-Scanner, Reliquary Archiver или сохранение HSR Optimizer — все персонажи и реликвии сразу'))}">${T('Файл сканера…')}</button></div>`;
    }
    const scan = inv && inv.relics ? T('· реликвий в инвентаре: {n}', { n: num(inv.relics) }) : '';
    return `<div class="card glass acc">${ic}<div class="acc-b"><b>${esc(p.nickname || T('Игрок'))} <span class="hx-muted">· UID ${esc(p.uid)} · ${T('ур.')} ${p.level}</span></b><small>${T('Персонажей: {n}', { n })} ${scan} · ${T('обновлено')} ${fmtAgo(p.fetchedAt)}</small></div>
      <button class="btn" id="uidRe">${T('Обновить')}</button><button class="btn" id="impGo">${T('Файл сканера…')}</button><button class="btn" id="uidOut" data-tip="${esc(T('Забыть аккаунт на этом компьютере'))}">${T('Выйти')}</button></div>`;
  }
  function bindAccount(root) {
    const go = async (uid) => {
      const b = root.querySelector('#uidGo') || root.querySelector('#uidRe'); if (b) { b.disabled = true; b.innerHTML = '<span class="hx-spin"></span>'; }
      const r = await api.invoke('hsr:fetchUid', uid);
      if (!r.ok) { toast(T(ERR[r.error] || 'Не удалось загрузить профиль'), true); if (b) { b.disabled = false; b.textContent = T(S.prof ? 'Обновить' : 'Загрузить'); } return; }
      await load(); queueDps();
      const n = r.profile.chars.length;
      toast(n ? T('Загружено персонажей: {n}', { n }) : T('Витрина пуста — добавьте персонажей на витрину профиля в игре'), !n);
      render();
    };
    const inp = root.querySelector('#uidIn');
    if (inp) { inp.onkeydown = (e) => { if (e.key === 'Enter') go(inp.value); }; root.querySelector('#uidGo').onclick = () => go(inp.value); }
    const re = root.querySelector('#uidRe'); if (re) re.onclick = () => go(S.prof.uid);
    const out = root.querySelector('#uidOut'); if (out) out.onclick = async () => { await api.invoke('hsr:clear', 'profile'); await load(); render(); };
    const imp = root.querySelector('#impGo'); if (imp) imp.onclick = importFile;
  }
  async function importFile() {
    const r = await api.invoke('hsr:import');
    if (!r.ok) { if (r.error !== 'canceled') toast(T(ERR[r.error] || 'Не удалось импортировать файл'), true); return; }
    await load(); queueDps();
    toast(T('Импортировано: реликвий {a} (новых {b}), персонажей {c}', { a: num(r.total), b: num(r.added), c: r.chars || 0 }));
    render();
  }

  // ---------- ПЕРСОНАЖИ ----------
  function renderChars(root) {
    if (S.cd) return renderCharDetail(root);
    const f = S.cf; const own = S.builds.size;
    root.innerHTML = accountCard() + `
      <div class="hx-row">
        <input class="hx-in" id="cfQ" placeholder="${esc(T('Поиск персонажа'))}" value="${esc(f.q)}" style="width:200px">
        <div class="hx-chips" id="cfEl">${ELS.map((e) => `<button class="hx-chip ${f.el === e ? 'on' : ''}" data-v="${e}" data-tip="${esc(P(S.meta.i18n.elements[e]) || e)}"><img src="${IMG.el(e)}" alt=""></button>`).join('')}</div>
        <div class="hx-chips" id="cfPath">${PATHS.map((p) => `<button class="hx-chip ${f.path === p ? 'on' : ''}" data-v="${p}" data-tip="${esc(P(S.meta.i18n.paths[p]) || p)}"><img class="inv" src="${IMG.path(p)}" alt=""></button>`).join('')}</div>
        <span class="hx-sp"></span>
        ${own ? `<label class="sw"><input type="checkbox" id="cfOwn" ${f.own ? 'checked' : ''}><i></i><span>${T('Только мои')}</span></label>` : ''}
      </div>
      <div class="cgrid" id="cgrid"></div>`;
    bindAccount(root);
    $('cfQ').oninput = (e) => { f.q = e.target.value; fillGrid(); };
    for (const [box, key] of [['cfEl', 'el'], ['cfPath', 'path']]) $(box).onclick = (e) => { const b = e.target.closest('.hx-chip'); if (!b) return; f[key] = f[key] === b.dataset.v ? '' : b.dataset.v; for (const x of $(box).children) x.classList.toggle('on', x.dataset.v === f[key]); fillGrid(); };
    if ($('cfOwn')) $('cfOwn').onchange = (e) => { f.own = e.target.checked; fillGrid(); };
    fillGrid();
    queueDps();
  }
  function fillGrid() {
    const g = $('cgrid'); if (!g) return;
    const f = S.cf; const q = f.q.trim().toLowerCase();
    let ids = Object.keys(S.meta.chars).filter((id) => visible(id) || S.builds.has(id));
    ids = ids.filter((id) => { const c = ch(id); if (f.el && c.e !== f.el) return false; if (f.path && c.p !== f.path) return false; if (f.own && !S.builds.has(id)) return false; if (q && !(c.n.ru + ' ' + c.n.en + ' ' + c.ln.ru + ' ' + c.ln.en).toLowerCase().includes(q)) return false; return true; });
    ids.sort((a, b) => (S.builds.has(b) - S.builds.has(a)) || (order(b) - order(a)));
    g.innerHTML = ids.map((id) => { const c = ch(id); return `<button class="cc ${S.builds.has(id) ? 'own' : ''}" data-c="${id}"><div class="av r${c.r}"><img class="p" src="${IMG.c(id)}" alt="" loading="lazy"><img class="el" src="${IMG.el(c.e)}" alt=""></div>${dpsBadge(id)}<div class="nm">${esc(cname(id))}</div></button>`; }).join('') || `<div class="hx-muted">${T('Никого не нашли')}</div>`;
    g.onclick = (e) => { const b = e.target.closest('.cc'); if (!b) return; S.cd = b.dataset.c; S.cdTab = S.builds.has(S.cd) ? 'mine' : 'build'; render(); };
  }
  function setRow(list, best) {
    if (list.length > 2) return `<div class="set ${best ? 'best' : ''}"><div style="display:flex;gap:2px">${list.slice(0, 4).map((k) => `<img src="${IMG.set(setId(k))}" alt="" data-tip="${esc('<b>' + setname(k) + '</b><br>' + setDesc(k))}" style="width:28px;height:28px">`).join('')}</div><div><div class="sn">${T('Любые 2 + 2 из этих')}</div><div class="sd">${list.map(setname).map(esc).join(', ')}</div></div></div>`;
    const [a, b] = list; const four = a === b;
    const one = (k, pc) => `<div class="set ${best ? 'best' : ''}" data-tip="${esc('<b>' + setname(k) + '</b><br>' + setDesc(k))}"><img src="${IMG.set(setId(k))}" alt=""><div><div class="sn">${esc(setname(k))}</div><div class="sd">${esc(setShort(k, four))}</div></div><span class="pc">${pc}</span></div>`;
    return four ? one(a, T('4 шт.')) : `<div class="setl">${one(a, T('2 шт.'))}${one(b, T('2 шт.'))}</div>`;
  }
  function setDesc(k) { const s = S.meta.sets[setId(k)]; if (!s) return ''; return `<b>2:</b> ${esc(P(s.d2))}` + (s.d4 ? `<br><b>4:</b> ${esc(P(s.d4))}` : ''); }
  function setShort(k, four) { const s = S.meta.sets[setId(k)]; if (!s) return ''; const t = four && s.d4 ? P(s.d4) : P(s.d2); return t.length > 110 ? t.slice(0, 108) + '…' : t; }
  function roleTags(c) { return c.kinds.map((k) => `<span class="tag">${T(KIND[k] || k)}</span>`).join(''); }
  function charHead(id) {
    const c = ch(id); const b = S.builds.get(id);
    const tabs = [['build', T('Сборка')], ...(b ? [['mine', T('Мой билд')]] : []), ['teams', T('Команды')]];
    return `<div class="hx-row"><button class="back" id="cdBack"><svg viewBox="0 0 24 24"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>${T('Все персонажи')}</button><span class="hx-sp"></span><div class="tabs" id="cdTabs">${tabs.map(([k, n]) => `<button data-t="${k}" class="${S.cdTab === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="card glass cd-top"><div class="av r${c.r}"><img src="${IMG.c(id)}" alt=""></div><div style="flex:1;min-width:0"><h2>${esc(cname(id))}</h2>
      <div class="cd-tags">${stars(c.r)}<span class="tag"><img src="${IMG.el(c.e)}" alt="">${esc(P(S.meta.i18n.elements[c.e]) || c.e)}</span><span class="tag"><img class="inv" src="${IMG.path(c.p)}" alt="">${esc(P(S.meta.i18n.paths[c.p]) || c.p)}</span>${roleTags(c)}${b ? `<span class="tag" style="color:var(--green)">${T('Есть у вас')} · E${b.form.characterEidolon}</span>` : ''}</div></div>
      <div class="cd-btns"><button class="btn" id="cdPlan" data-tip="${esc(T('Посчитать материалы, опыт и энергию — от текущей прокачки до максимума'))}">${T('В план прокачки')}</button>${b ? `<button class="btn" id="cdCalc">${T('В калькулятор')}</button>` : ''}</div></div>`;
  }
  function renderCharDetail(root) {
    const id = S.cd; const c = ch(id);
    if (!c) { S.cd = null; return renderChars(root); }
    if (S.cdTab === 'mine' && !S.builds.has(id)) S.cdTab = 'build';
    root.innerHTML = charHead(id) + '<div id="cdBody"></div>';
    $('cdBack').onclick = () => { S.cd = null; render(); };
    $('cdTabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.cdTab = b.dataset.t; render(); };
    if ($('cdCalc')) $('cdCalc').onclick = () => { calcOpen(id); };
    $('cdPlan').onclick = async () => { const ok = window.HSRPlan && (await window.HSRPlan.addFor(id)); if (!ok) toast(T('Не получилось открыть «Прокачку» — проверьте интернет'), true); };
    const body = $('cdBody');
    if (S.cdTab === 'build') body.innerHTML = buildGuide(id);
    else if (S.cdTab === 'teams') body.innerHTML = teamsBlock(id);
    else renderMine(body, id);
    root.scrollTop = 0;
  }
  function buildGuide(id) {
    const c = ch(id);
    const w = Object.entries(c.w || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const mains = ['Body', 'Feet', 'PlanarSphere', 'LinkRope'].map((p) => `<span>${partname(p)}</span><b>${(c.mains[p] || []).map((s, i) => (i ? `<i> / </i>` : '') + esc(statname(s))).join('') || '—'}</b>`).join('');
    const lc = c.lc ? `<div class="lcrow"><img src="${IMG.lc(c.lc)}" alt=""><div><b>${esc(lcname(c.lc))}</b><div class="hx-muted">${stars(S.meta.lcs[c.lc] ? S.meta.lcs[c.lc].r : 5)} · ${T('лучший вариант')}</div></div></div>` : `<div class="hx-muted">—</div>`;
    const sets = (c.sets || []).map((s, i) => setRow(s, i === 0)).join('') || `<div class="hx-muted">${T('Нет рекомендаций')}</div>`;
    const orn = (c.orn || []).slice(0, 4).map((k, i) => `<div class="set ${i === 0 ? 'best' : ''}" data-tip="${esc('<b>' + setname(k) + '</b><br>' + setDesc(k))}"><img src="${IMG.set(setId(k))}" alt=""><div><div class="sn">${esc(setname(k))}</div><div class="sd">${esc(setShort(k, false))}</div></div></div>`).join('') || `<div class="hx-muted">—</div>`;
    const subs = w.length ? w.map(([k, v]) => `<div class="w"><span>${esc(statname(k))}</span><div class="bar thin"><i style="width:${Math.round(v * 100)}%"></i></div><em>${v >= 1 ? '★★★' : v >= 0.75 ? '★★' : v >= 0.5 ? '★' : '·'}</em></div>`).join('') : `<div class="hx-muted">—</div>`;
    return `<div class="cols">
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="card glass blk"><b>${T('Комплекты реликвий')}</b><div class="setl">${sets}</div></div>
        <div class="card glass blk"><b>${T('Планарные украшения')}</b><div class="setl">${orn}</div></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="card glass blk"><b>${T('Основные характеристики')}</b><div class="mains">${mains}</div></div>
        <div class="card glass blk"><b>${T('Доп. характеристики — что ценнее')}</b><div class="wl">${subs}</div></div>
        <div class="card glass blk"><b>${T('Световой конус')}</b>${lc}</div>
        <p class="hx-note">${T('Сборки и оценки обновляются автоматически вместе с данными игры.')}</p>
      </div></div>`;
  }
  function teamHtml(t, selfId, big) {
    const all = [selfId, ...t.map((m) => m.c)].filter(Boolean);
    const have = all.filter((x) => S.builds.has(x)).length;
    const mem = (x) => `<div class="tm r${(ch(x) || {}).r || 4} ${S.builds.size && !S.builds.has(x) ? 'miss' : ''}" data-c="${x}" data-tip="${esc(cname(x))}"><img src="${IMG.c(x)}" alt=""></div>`;
    return `<div class="team ${big ? 'big' : ''}">${all.map((x, i) => `${i === 1 ? '<span class="tmp">+</span>' : ''}${big ? `<div class="mem">${mem(x)}<span>${esc(cname(x))}</span></div>` : mem(x)}`).join('')}
      ${S.builds.size ? `<span class="own-n ${have === all.length ? 'full' : ''}" data-tip="${esc(T('Сколько участников команды есть у вас'))}">${have}/${all.length}</span>` : ''}</div>`;
  }
  function teamsBlock(id) {
    const c = ch(id);
    const ts = c.teams || [];
    const as = Object.keys(S.meta.chars).filter((x) => visible(x) && x !== id && (ch(x).teams || []).some((t) => t.some((m) => m.c === id)));
    return `<div class="card glass blk"><b>${T('Лучшие команды')}</b><div class="teams">${ts.map((t) => teamHtml(t, id, true)).join('') || `<div class="hx-muted">${T('Для этого персонажа команды не указаны')}</div>`}</div></div>
      ${as.length ? `<div class="card glass blk"><b>${T('Усиливает этих персонажей')}</b><div class="hx-chips">${as.slice(0, 24).map((x) => `<button class="hx-chip" data-c="${x}" style="height:44px;padding:3px" data-tip="${esc(cname(x))}"><img src="${IMG.c(x)}" style="width:36px;height:36px;border-radius:8px" alt=""></button>`).join('')}</div></div>` : ''}
      <p class="hx-note">${T('Цифра справа — сколько участников команды есть у вас; зелёная — собрана вся команда. Нажмите на героя, чтобы открыть его.')}</p>`;
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('#p-chars .hx-chip[data-c], #p-chars .tm[data-c], #p-meta [data-c], #p-calc .tm[data-c]'); if (!b) return; S.cd = b.dataset.c; S.cdTab = S.builds.has(S.cd) ? 'mine' : 'build'; go('chars'); });

  async function renderMine(body, id) {
    const b = S.builds.get(id); const c = ch(id);
    const k = bkey(b);
    const cached = S.an.get(id);
    body.innerHTML = `<div class="cols"><div style="display:flex;flex-direction:column;gap:12px"><div class="card glass blk" id="mScore"><b>${T('Оценка билда')}</b>${c.kinds.length ? `<div class="hx-muted"><span class="hx-spin"></span> ${T('Считаем… это займёт несколько секунд')}</div>` : `<div class="hx-muted">${T('Для этого персонажа оценка пока недоступна')}</div>`}</div><div class="card glass blk" id="mStats"><b>${T('Характеристики в бою')}</b><div class="hx-muted"><span class="hx-spin"></span></div></div></div>
      <div style="display:flex;flex-direction:column;gap:12px"><div class="card glass blk" id="mDmg"><b>${T('Урон')}</b><div class="hx-muted"><span class="hx-spin"></span></div></div><div class="card glass blk"><b>${T('Реликвии')}</b><div class="rgrid" id="mRel"></div></div><div class="card glass blk" id="mUp"><b>${T('Что улучшить')}</b><div class="hx-muted"><span class="hx-spin"></span></div></div></div></div>`;
    // реликвии сразу
    const rel = PARTS.map((p) => b.equipped && b.equipped[p]).filter(Boolean);
    $('mRel').innerHTML = rel.length ? `<div class="hx-muted"><span class="hx-spin"></span></div>` : `<div class="hx-muted">${T('Реликвии не надеты')}</div>`;
    if (rel.length) call('scoreRelics', { relics: rel, chars: [id], top: 1 }).then((sc) => { if (S.cd !== id) return; $('mRel').innerHTML = rel.map((r, i) => relicCard(r, sc[i], id)).join(''); }).catch(() => {});
    if (!c.kinds.length) { const s = await call('simulate', { ch: b, ct: 'dps' }).catch(() => null); fillMine(id, { original: s }); return; }
    let a = cached && cached.k === k ? cached.a : null;
    if (!a) {
      try { a = await call('analyze', { ch: b, ct: c.kinds[0], up: true }); } catch (e) { a = null; }
      S.an.set(id, { k, a });
      if (a) { S.dps[id] = { k, p: a.percent, ct: c.kinds[0], at: Date.now() }; try { localStorage.setItem('hsr.dps', JSON.stringify(S.dps)); } catch (e) { /* */ } }
    }
    if (S.cd !== id || S.cdTab !== 'mine') return;
    fillMine(id, a);
  }
  function statsList(cs, el) {
    if (!cs) return `<div class="hx-muted">—</div>`;
    const keys = [...COMBAT, el ? el + ' DMG Boost' : null].filter(Boolean);
    return `<div class="stl">${keys.map((k) => `<div><span>${esc(statname(k))}</span><b>${fmtComb(k, cs[k])}</b></div>`).join('')}</div>`;
  }
  function dmgList(ad, base) {
    if (!ad) return `<div class="hx-muted">—</div>`;
    const ent = Object.entries(ad).filter(([, v]) => v > 0);
    if (!ent.length) return `<div class="hx-muted">${T('Персонаж не наносит урон — смотрите оценку поддержки')}</div>`;
    return `<div class="dmg">${ent.map(([k, v]) => { const d = base && base[k] ? (v / base[k] - 1) * 100 : null; return `<span>${T(ABIL[k] || k)}</span><b>${num(v)}</b><em class="${d > 0.05 ? 'up' : d < -0.05 ? 'down' : 'hx-muted'}">${d == null ? '' : (d > 0 ? '+' : '') + d.toFixed(1) + '%'}</em>`; }).join('')}</div><p class="hx-note" style="margin:8px 0 0">${T('Средний урон с учётом крита по одной цели 95 уровня, с командой из раздела «Команды».')}</p>`;
  }
  function fillMine(id, a) {
    const c = ch(id); const b = S.builds.get(id);
    const ms = $('mScore'); if (!ms) return;
    if (a && a.percent != null && c.kinds.length) {
      const p = a.percent; const fill = Math.max(0, Math.min(100, p * 100 / 1.5 * 1));
      const spd = a.spdBenchmark ? ` · ${T('цель')} ${(+a.spdBenchmark).toFixed(1)}` : '';
      ms.innerHTML = `<b>${T('Оценка билда')}</b><div class="gauge"><div class="ring" style="--p:${fill.toFixed(1)};--rc:${p >= 1 ? 'var(--gold)' : p >= 0.7 ? 'var(--acc)' : 'var(--amber)'}"><div><div><b>${pctTxt(p)}</b><small>${T('из 100%')}</small></div></div></div>
        <div><div class="grade ${dpsClass(p)}" style="background:none;padding:0">${dpsWord(p)}</div><div class="hx-note">${T('100% — хорошо собранный персонаж с реликвиями +15, 150%+ — почти идеал.')}</div><div class="hx-muted">${T('Скорость')} ${a.spd ? (+a.spd).toFixed(1) : '—'}${spd} · E${b.form.characterEidolon} · ${esc(lcname(b.form.lightCone))} S${b.form.lightConeSuperimposition}</div></div></div>`;
    } else if (c.kinds.length) ms.innerHTML = `<b>${T('Оценка билда')}</b><div class="hx-muted">${T('Не удалось посчитать оценку для этого билда')}</div>`;
    const o = a && a.original;
    $('mStats').innerHTML = `<b>${T('Характеристики в бою')}</b>` + statsList(o && o.combat, c.e);
    $('mDmg').innerHTML = `<b>${T('Урон')}</b>` + dmgList(o && o.actionDamage);
    const up = $('mUp');
    const lines = [];
    if (a) {
      const base = a.percent || 0;
      for (const u of (a.substatUpgrades || []).slice().sort((x, y) => y.pct - x.pct).slice(0, 4)) if (u.pct - base > 0.003) lines.push(`<div><span>${T('+1 улучшение')}: <b>${esc(statname(u.stat))}</b></span><b class="up">+${((u.pct - base) * 100).toFixed(1)}%</b></div>`);
      for (const u of (a.mainUpgrades || []).slice().sort((x, y) => y.pct - x.pct).slice(0, 3)) if (u.pct - base > 0.003) lines.push(`<div><span>${partname(u.part)}: <b>${esc(statname(u.stat))}</b> ${T('основной')}</span><b class="up">+${((u.pct - base) * 100).toFixed(1)}%</b></div>`);
      for (const u of (a.setUpgrades || []).slice().sort((x, y) => y.pct - x.pct).slice(0, 2)) if (u.pct - base > 0.003 && u.set) lines.push(`<div><span>${T('Комплект')}: <b>${esc(u.set.s1 === u.set.s2 ? setname(u.set.s1) + ' ×4' : setname(u.set.s1) + ' + ' + setname(u.set.s2))}</b>${u.set.o ? ' · ' + esc(setname(u.set.o)) : ''}</span><b class="up">+${((u.pct - base) * 100).toFixed(1)}%</b></div>`);
    }
    up.innerHTML = `<b>${T('Что улучшить')}</b>` + (lines.length ? `<div class="upl">${lines.join('')}</div><p class="hx-note" style="margin:8px 0 0">${T('Сколько процентов оценки даст каждое изменение.')}</p>` : `<div class="hx-muted">${a ? T('Билд уже близок к лучшему — явных улучшений нет') : '—'}</div>`);
  }

  // ---------- карточка реликвии ----------
  function scoreCls(p) { return p >= 60 ? 's-ss' : p >= 50 ? 's-s' : p >= 40 ? 's-a' : p >= 25 ? 's-b' : 's-c'; }
  function verdict(r, s) {
    if (!s) return null;
    const best = s.top && s.top[0];
    if (r.grade < 5) return ['v-fodder', T('В корм')];
    if (!best) return ['v-fodder', T('В корм')];
    if (r.enhance >= 15) return best.pct >= 40 ? ['v-keep', T('Оставить')] : best.pct >= 25 ? ['v-maybe', T('Средне')] : ['v-fodder', T('В корм')];
    return best.avg >= 40 ? ['v-keep', T('Качать')] : (best.best >= 45 && best.avg >= 25) ? ['v-maybe', T('Попробовать')] : ['v-fodder', T('В корм')];
  }
  function relicCard(r, s, focus) {
    const id = setId(r.set); const w = focus && ch(focus) ? ch(focus).w : null;
    const pick = focus && s ? (s.own && s.own.c === focus ? s.own : (s.top || []).find((x) => x.c === focus) || s.own) : (s && s.top && s.top[0]);
    const v = verdict(r, s);
    const subs = (r.substats || []).map((x) => `<span class="${w && w[x.stat] > 0 ? 'g' : ''}">${esc(statname(x.stat, true))}</span><b>${fmtRel(x.stat, x.value)}</b>`).join('');
    const eq = r.equippedBy && ch(r.equippedBy) && !focus ? `<span class="eq" data-tip="${esc(T('Надета') + ': ' + cname(r.equippedBy))}"><img src="${IMG.c(r.equippedBy)}" alt=""></span>` : '';
    return `<div class="rc" data-r="${esc(r.id || '')}"><div class="rh"><img src="${IMG.set(id)}" alt=""><div><b data-tip="${esc(setname(r.set))}">${esc(setname(r.set))}</b><small>${partname(r.part)} · ${'★'.repeat(r.grade || 5)}</small></div>${eq}<span class="lv">+${r.enhance | 0}</span></div>
      <div class="mn"><span>${esc(statname(r.main.stat))}</span><span>${fmtRel(r.main.stat, r.main.value)}</span></div>
      <div class="subs">${subs}</div>
      <div class="rf">${pick ? `${focus ? '' : `<img src="${IMG.c(pick.c)}" alt="" data-tip="${esc(cname(pick.c))}">`}<span class="who"><b>${focus ? T('для этого персонажа') : esc(cname(pick.c))}</b>${r.enhance < 15 ? `<small>${T('потенциал')} ${Math.round(pick.avg)}%</small>` : ''}</span><span class="score ${scoreCls(pick.pct)}" data-tip="${esc(T('Оценка реликвии: 100% — идеальная для персонажа'))}">${Math.round(pick.pct)}%</span>` : `<span class="who hx-muted">${s === undefined ? '<span class="hx-spin"></span>' : (focus || S.rf.who ? T('Не подходит этому персонажу') : T('Не подходит никому'))}</span>`}${v && !focus ? `<span class="verd ${v[0]}">${v[1]}</span>` : ''}</div></div>`;
  }

  // ---------- РЕЛИКВИИ ----------
  const PAGE = 90;
  async function ensureScores() {
    const chars = S.rf.who ? [S.rf.who] : scoreChars();
    const key = chars.join(',') + '|' + S.rel.length;
    if (S.rsKey === key) return;
    S.rsKey = key; S.rs = new Map();
    const list = S.rel;
    for (let i = 0; i < list.length; i += 150) {
      const part = list.slice(i, i + 150);
      let sc; try { sc = await call('scoreRelics', { relics: part, chars, top: 3 }); } catch (e) { sc = []; }
      if (S.rsKey !== key) return;
      part.forEach((r, j) => S.rs.set(rkey(r), sc[j] || null));
      if (S.page === 'relics') fillRelics();
    }
  }
  function renderRelics(root) {
    const f = S.rf; const inv = S.st && S.st.inventory;
    const sets = [...new Set(S.rel.map((r) => r.set))].sort((a, b) => setname(a).localeCompare(setname(b)));
    const mains = [...new Set(S.rel.map((r) => r.main && r.main.stat))].filter(Boolean);
    const owners = ownIds().sort((a, b) => cname(a).localeCompare(cname(b)));
    root.innerHTML = `<div class="card glass acc"><div class="st-ic gold"><svg viewBox="0 0 24 24"><path d="M12 3.5 19 8v8l-7 4.5L5 16V8z"/><path d="M12 3.5V12m0 0 7-4M12 12l-7-4M12 12v8.5"/></svg></div>
        <div class="acc-b"><b>${S.rel.length ? T('Реликвий: {n}', { n: num(S.rel.length) }) : T('Реликвий пока нет')}</b><small>${S.rel.length ? T('Из профиля по UID и файлов сканера. Оценка — для ваших персонажей.') : T('Загрузите аккаунт по UID или файл сканера. А в игре откройте реликвию и нажмите Ctrl+Shift+R — оверлей оценит её прямо с экрана.')}</small></div>
        <button class="btn" id="impGo">${T('Файл сканера…')}</button>${inv && inv.relics ? `<button class="btn danger" id="rClr" data-tip="${esc(T('Удалить реликвии, добавленные из файлов и с экрана'))}">${T('Очистить')}</button>` : ''}</div>
      ${S.rel.length ? `<div class="hx-row">
        <div class="hx-chips" id="rfPart"><button class="hx-chip ${!f.part ? 'on' : ''}" data-v="">${T('Все')}</button>${PARTS.map((p) => `<button class="hx-chip ${f.part === p ? 'on' : ''}" data-v="${p}" data-tip="${esc(partname(p))}"><img class="inv" src="${IMG.part(p)}" alt=""></button>`).join('')}</div>
        <select class="hx-in" id="rfSet"><option value="">${T('Все комплекты')}</option>${sets.map((s) => `<option value="${esc(s)}" ${f.set === s ? 'selected' : ''}>${esc(setname(s))}</option>`).join('')}</select>
        <select class="hx-in" id="rfMain"><option value="">${T('Любой основной')}</option>${mains.map((s) => `<option value="${esc(s)}" ${f.main === s ? 'selected' : ''}>${esc(statname(s))}</option>`).join('')}</select>
        <select class="hx-in" id="rfWho"><option value="">${owners.length ? T('Для моих персонажей') : T('Для всех персонажей')}</option>${(owners.length ? owners : Object.keys(S.meta.chars).filter(visible).sort((a, b) => cname(a).localeCompare(cname(b)))).map((c) => `<option value="${c}" ${f.who === c ? 'selected' : ''}>${esc(cname(c))}</option>`).join('')}</select>
        <span class="hx-sp"></span>
        <select class="hx-in" id="rfSort"><option value="score" ${f.sort === 'score' ? 'selected' : ''}>${T('Сначала лучшие')}</option><option value="pot" ${f.sort === 'pot' ? 'selected' : ''}>${T('По потенциалу')}</option><option value="worst" ${f.sort === 'worst' ? 'selected' : ''}>${T('Сначала худшие')}</option><option value="new" ${f.sort === 'new' ? 'selected' : ''}>${T('Сначала новые')}</option></select>
      </div><div class="rgrid" id="rgrid"></div><div class="pager" id="rpg"></div>` : ''}`;
    $('impGo').onclick = importFile;
    if ($('rClr')) $('rClr').onclick = async () => { if (!confirm(T('Удалить реликвии из файлов и с экрана? Профиль по UID останется.'))) return; await api.invoke('hsr:clear', 'inventory'); await load(); render(); };
    if (!S.rel.length) return;
    $('rfPart').onclick = (e) => { const b = e.target.closest('.hx-chip'); if (!b) return; f.part = b.dataset.v; f.page = 0; for (const x of $('rfPart').children) x.classList.toggle('on', x.dataset.v === f.part); fillRelics(); };
    $('rfSet').onchange = (e) => { f.set = e.target.value; f.page = 0; fillRelics(); };
    $('rfMain').onchange = (e) => { f.main = e.target.value; f.page = 0; fillRelics(); };
    $('rfSort').onchange = (e) => { f.sort = e.target.value; f.page = 0; fillRelics(); };
    $('rfWho').onchange = (e) => { f.who = e.target.value; f.page = 0; S.rsKey = ''; fillRelics(); ensureScores(); };
    fillRelics(); ensureScores();
  }
  function relSortVal(r) { const s = S.rs.get(rkey(r)); const b = s && (S.rf.who ? (s.top || [])[0] : (s.top || [])[0]); return b || { pct: -1, avg: -1 }; }
  function fillRelics() {
    const g = $('rgrid'); if (!g) return;
    const f = S.rf;
    let list = S.rel.filter((r) => (!f.part || r.part === f.part) && (!f.set || r.set === f.set) && (!f.main || (r.main && r.main.stat === f.main)));
    if (f.sort === 'new') list = list.slice().reverse();
    else list = list.slice().sort((a, b) => { const x = relSortVal(a), y = relSortVal(b); return f.sort === 'pot' ? (y.avg - x.avg) : f.sort === 'worst' ? (x.pct - y.pct) : (y.pct - x.pct) || (y.avg - x.avg); });
    const pages = Math.max(1, Math.ceil(list.length / PAGE)); f.page = Math.min(f.page, pages - 1);
    const sl = list.slice(f.page * PAGE, f.page * PAGE + PAGE);
    g.innerHTML = sl.map((r) => relicCard(r, S.rs.has(rkey(r)) ? S.rs.get(rkey(r)) : undefined, f.who || null)).join('') || `<div class="hx-muted">${T('Ничего не нашли')}</div>`;
    const pg = $('rpg');
    pg.innerHTML = pages > 1 ? `<button class="btn" id="rpPrev" ${f.page ? '' : 'disabled'}>‹</button><span class="hx-muted">${f.page + 1} / ${pages} · ${num(list.length)}</span><button class="btn" id="rpNext" ${f.page < pages - 1 ? '' : 'disabled'}>›</button>` : `<span class="hx-muted">${num(list.length)}</span>`;
    if ($('rpPrev')) { $('rpPrev').onclick = () => { f.page--; fillRelics(); $('p-relics').scrollTop = 0; }; $('rpNext').onclick = () => { f.page++; fillRelics(); $('p-relics').scrollTop = 0; }; }
  }

  // ---------- КАЛЬКУЛЯТОР ----------
  function calcOpen(id) { S.calc = { id, lc: '', s: 1, e: 0, team: null, swap: {}, base: null, res: null, busy: false, an: null }; go('calc'); }
  function calcBuild() {
    const C = S.calc; const own = S.builds.get(C.id); const c = ch(C.id);
    const form = own ? { ...own.form } : { characterId: C.id, characterEidolon: 0, lightCone: c.lc, lightConeSuperimposition: 1 };
    if (C.lc) form.lightCone = C.lc;
    if (C.lcS) form.lightConeSuperimposition = C.lcS;
    if (C.eSet) form.characterEidolon = C.e;
    const eq = { ...(own ? own.equipped : {}) };
    for (const [p, rid] of Object.entries(C.swap)) { const r = S.rel.find((x) => (x.id || rkey(x)) === rid); if (r) eq[p] = r; else if (rid === '-') delete eq[p]; }
    return { id: C.id, form, equipped: eq };
  }
  function defTeam(id) { const t = (ch(id).teams || [])[0] || []; return t.map((m) => ({ characterId: m.c, lightCone: m.lc, characterEidolon: m.e | 0, lightConeSuperimposition: m.s || 1 })); }
  function renderCalc(root) {
    const C = S.calc;
    const ownL = ownIds().sort((a, b) => cname(a).localeCompare(cname(b)));
    const allL = Object.keys(S.meta.chars).filter((x) => visible(x) && !S.builds.has(x) && ch(x).kinds.includes('dps')).sort((a, b) => cname(a).localeCompare(cname(b)));
    if (!C.id) C.id = ownL.find((x) => ch(x).kinds.includes('dps')) || ownL[0] || allL[0];
    const c = ch(C.id); const own = S.builds.get(C.id);
    if (!C.team) C.team = defTeam(C.id);
    const b = calcBuild();
    const lcs = Object.entries(S.meta.lcs).filter(([, l]) => l.p === c.p && !l.un).sort((x, y) => (y[1].r - x[1].r) || P(x[1].n).localeCompare(P(y[1].n)));
    const tmOpts = (sel) => Object.keys(S.meta.chars).filter(visible).sort((a, b) => (S.builds.has(b) - S.builds.has(a)) || cname(a).localeCompare(cname(b))).map((x) => `<option value="${x}" ${x === sel ? 'selected' : ''}>${esc(cname(x))}${S.builds.has(x) ? ' ✓' : ''}</option>`).join('');
    const slots = PARTS.map((p) => {
      const cur = b.equipped[p]; const alts = S.rel.filter((r) => r.part === p).slice(0, 400);
      return `<div class="slot"><img src="${IMG.part(p)}" class="inv" alt="" data-tip="${esc(partname(p))}"><select class="hx-in" data-p="${p}"><option value="">${cur ? esc(`${setname(cur.set)} · ${statname(cur.main.stat, true)} +${cur.enhance}`) : T('— не надета —')}</option>${alts.filter((r) => r !== cur && rkey(r) !== (cur && rkey(cur))).map((r) => `<option value="${esc(r.id || rkey(r))}" ${C.swap[p] === (r.id || rkey(r)) ? 'selected' : ''}>${esc(`${setname(r.set)} · ${statname(r.main.stat, true)} +${r.enhance}`)}${r.equippedBy && ch(r.equippedBy) ? ' · ' + esc(cname(r.equippedBy)) : ''}</option>`).join('')}${cur ? `<option value="-" ${C.swap[p] === '-' ? 'selected' : ''}>${T('— снять —')}</option>` : ''}</select></div>`;
    }).join('');
    root.innerHTML = `<div class="calc">
      <div class="card glass blk">
        <div class="fl"><span>${T('Персонаж')}</span><select class="hx-in" id="kC">${ownL.length ? `<optgroup label="${esc(T('Мои'))}">${ownL.map((x) => `<option value="${x}" ${x === C.id ? 'selected' : ''}>${esc(cname(x))}</option>`).join('')}</optgroup>` : ''}<optgroup label="${esc(T('Все'))}">${allL.map((x) => `<option value="${x}" ${x === C.id ? 'selected' : ''}>${esc(cname(x))}</option>`).join('')}</optgroup></select></div>
        <div class="fl2"><div class="fl"><span>${T('Эйдолон')}</span><select class="hx-in" id="kE">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option ${n === b.form.characterEidolon ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="fl"><span>${T('Наложение')}</span><select class="hx-in" id="kS">${[1, 2, 3, 4, 5].map((n) => `<option ${n === b.form.lightConeSuperimposition ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
        <div class="fl"><span>${T('Световой конус')}</span><select class="hx-in" id="kL"><option value="">${T('без конуса')}</option>${lcs.map(([id, l]) => `<option value="${id}" ${id === b.form.lightCone ? 'selected' : ''}>${'★'.repeat(l.r)} ${esc(P(l.n))}${id === c.lc ? ' ⟵ ' + T('лучший') : ''}</option>`).join('')}</select></div>
        <div class="fl"><span>${T('Команда')}</span>${[0, 1, 2].map((i) => `<div class="slot"><img src="${IMG.c((C.team[i] || {}).characterId)}" alt=""><select class="hx-in" data-t="${i}">${tmOpts((C.team[i] || {}).characterId)}</select></div>`).join('')}<button class="back" id="kTeam" style="align-self:flex-start">${T('Вернуть мету')}</button></div>
        <div class="fl"><span>${own ? T('Реликвии (можно заменить на свои из инвентаря)') : T('Реликвии — этого персонажа нет в вашем аккаунте')}</span>${slots}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="card glass blk" id="kOut"><b>${T('Урон')}</b><div class="hx-muted"><span class="hx-spin"></span></div></div>
        <div class="card glass blk" id="kStats"><b>${T('Характеристики в бою')}</b></div>
        <div class="card glass blk" id="kScore"><b>${T('Оценка билда')}</b><div class="ca" style="margin-top:4px"><button class="btn primary" id="kAn">${T('Посчитать оценку')}</button><span class="hx-muted">${T('2–6 секунд')}</span></div></div>
      </div></div>`;
    const re = () => { S.calc.res = null; S.calc.an = null; renderCalc(root); };
    $('kC').onchange = (e) => { S.calc = { id: e.target.value, lc: '', s: 1, e: 0, team: null, swap: {}, base: null, res: null, busy: false, an: null }; renderCalc(root); };
    $('kE').onchange = (e) => { C.e = +e.target.value; C.eSet = true; re(); };
    $('kS').onchange = (e) => { C.lcS = +e.target.value; re(); };
    $('kL').onchange = (e) => { C.lc = e.target.value || null; if (!C.lc) C.lc = ''; re(); };
    for (const s of root.querySelectorAll('select[data-t]')) s.onchange = (e) => { const i = +e.target.dataset.t; const id = e.target.value; const t0 = ((ch(id).teams || [])[0] || []); C.team[i] = { characterId: id, lightCone: ch(id).lc, characterEidolon: 0, lightConeSuperimposition: 1, ...(t0.length ? {} : {}) }; re(); };
    $('kTeam').onclick = () => { C.team = defTeam(C.id); re(); };
    for (const s of root.querySelectorAll('select[data-p]')) s.onchange = (e) => { const p = e.target.dataset.p; if (e.target.value) C.swap[p] = e.target.value; else delete C.swap[p]; re(); };
    $('kAn').onclick = async () => { $('kAn').disabled = true; $('kAn').innerHTML = '<span class="hx-spin"></span>'; let a = null; try { a = await call('analyze', { ch: calcBuild(), ct: ch(C.id).kinds[0] || 'dps', up: false, team: C.team }); } catch (e) { /* */ } if (S.page !== 'calc') return; const el = $('kScore'); el.innerHTML = `<b>${T('Оценка билда')}</b>` + (a && a.percent != null ? `<div class="gauge"><div class="ring" style="--p:${Math.max(0, Math.min(100, a.percent * 100 / 1.5)).toFixed(1)}"><div><div><b>${pctTxt(a.percent)}</b><small>${T('из 100%')}</small></div></div></div><div><div class="grade ${dpsClass(a.percent)}" style="background:none;padding:0">${dpsWord(a.percent)}</div><div class="hx-muted">${T('Скорость')} ${a.spd ? (+a.spd).toFixed(1) : '—'}</div></div></div>` : `<div class="hx-muted">${T('Не удалось посчитать')}</div>`); };
    // расчёт
    const isBase = !Object.keys(C.swap).length && !C.lc && !C.lcS && !C.eSet && JSON.stringify(C.team) === JSON.stringify(defTeam(C.id));
    call('simulate', { ch: b, ct: (c.kinds[0] || 'dps'), team: C.team }).then((r) => {
      if (S.page !== 'calc' || S.calc !== C) return;
      if (isBase || !C.base) C.base = r;
      $('kOut').innerHTML = `<b>${T('Урон')}</b>` + dmgList(r && r.actionDamage, isBase ? null : C.base && C.base.actionDamage) + (isBase ? '' : `<p class="hx-note cmp">${T('Проценты — разница с исходным билдом.')}</p>`);
      $('kStats').innerHTML = `<b>${T('Характеристики в бою')}</b>` + statsList(r && r.combat, c.e);
    }).catch(() => { const el = $('kOut'); if (el) el.innerHTML = `<b>${T('Урон')}</b><div class="hx-muted">${T('Не удалось посчитать')}</div>`; });
  }

  // ---------- МЕТА ----------
  function renderMeta(root) {
    const f = S.mf;
    let ids = Object.keys(S.meta.chars).filter((id) => visible(id) && ch(id).kinds[0] === 'dps' && (ch(id).teams || []).length);
    if (f.el) ids = ids.filter((id) => ch(id).e === f.el);
    const own = S.builds.size;
    const have = (id, t) => [id, ...t.map((m) => m.c)].filter((x) => S.builds.has(x)).length;
    if (f.own && own) ids = ids.filter((id) => S.builds.has(id));
    ids.sort((a, b) => (f.own ? Math.max(...(ch(b).teams).map((t) => have(b, t))) - Math.max(...(ch(a).teams).map((t) => have(a, t))) : 0) || order(b) - order(a));
    const pk = S.st && S.st.pack;
    root.innerHTML = `<div class="hx-row"><div class="hx-chips" id="mfEl"><button class="hx-chip ${!f.el ? 'on' : ''}" data-v="">${T('Все')}</button>${ELS.map((e) => `<button class="hx-chip ${f.el === e ? 'on' : ''}" data-v="${e}" data-tip="${esc(P(S.meta.i18n.elements[e]) || e)}"><img src="${IMG.el(e)}" alt=""></button>`).join('')}</div><span class="hx-sp"></span>
      ${own ? `<label class="sw"><input type="checkbox" id="mfOwn" ${f.own ? 'checked' : ''}><i></i><span>${T('Подбор из моих персонажей')}</span></label>` : `<span class="hx-muted">${T('Загрузите аккаунт в «Персонажах», чтобы подобрать команды из своих героев')}</span>`}</div>
      <div style="display:flex;flex-direction:column;gap:8px">${ids.map((id) => { const c = ch(id); const ts = c.teams.slice(0, 3).sort((a, b) => have(id, b) - have(id, a)); return `<div class="card glass mrow"><div class="who" data-c="${id}"><img class="r${c.r}" src="${IMG.c(id)}" alt=""><div><b>${esc(cname(id))}</b><small>${esc(P(S.meta.i18n.elements[c.e]) || '')} · ${esc(P(S.meta.i18n.paths[c.p]) || '')}${S.builds.has(id) ? ` · <span class="hx-ok">${T('есть')}</span>` : ''}</small></div></div><div class="teams">${ts.map((t) => teamHtml(t, id, true)).join('')}</div></div>`; }).join('') || `<div class="hx-muted">${T('Ничего не нашли')}</div>`}</div>
      <p class="hx-note">${T('Команды — лучшие связки по расчётам сообщества; обновляются автоматически.')}${pk ? ' ' + T('Данные: {v}', { v: esc(pk.version) }) : ''}</p>`;
    $('mfEl').onclick = (e) => { const b = e.target.closest('.hx-chip'); if (!b) return; f.el = b.dataset.v; renderMeta(root); };
    if ($('mfOwn')) $('mfOwn').onchange = (e) => { f.own = e.target.checked; renderMeta(root); };
  }

  // ---------- обновление программы ----------
  function renderUpdate() {
    const old = $('hxAppUpd'); if (old) old.remove();
    const u = S.st && S.st.app; if (!u) return;
    const home = $('p-home'); if (!home) return;
    const d = document.createElement('div'); d.id = 'hxAppUpd'; d.className = 'card glass upd';
    d.innerHTML = `<div class="st-ic teal"><svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4 16.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2.5"/></svg></div><b>${T('Доступна новая версия {v}', { v: esc(u.version) })}${u.notes ? `<small style="display:block;font-weight:400;color:var(--dim)">${esc(P(u.notes))}</small>` : ''}</b><button class="btn primary" id="hxAppGo">${T('Обновить')}${u.patchSize ? ' · ' + (u.patchSize < 1048576 ? '<1' : Math.round(u.patchSize / 1048576)) + ' ' + T('МБ') : ''}</button>`;
    home.prepend(d);
    $('hxAppGo').onclick = async () => {
      const b = $('hxAppGo'); b.disabled = true; b.innerHTML = '<span class="hx-spin"></span> ' + T('Скачиваем…');
      const off = api.on('update-progress', (p) => { if (!p) return; b.innerHTML = '<span class="hx-spin"></span> ' + (p.done ? T('Устанавливаем…') : p.total ? T('Скачиваем… {p}%', { p: Math.floor(p.got / p.total * 100) }) : T('Скачиваем…')); });
      const r = await api.invoke('hsr:installApp'); off();
      if (!r.ok) { toast(r.error === 'hash' ? T('Файл обновления повреждён — попробуйте ещё раз') : T('Не удалось скачать обновление'), true); b.disabled = false; b.textContent = T('Обновить'); }
      else b.innerHTML = '<span class="hx-spin"></span> ' + (r.patch ? T('Готово — программа перезапускается…') : T('Устанавливаем… программа перезапустится сама'));
    };
  }

  // ---------- навигация ----------
  const PAGES = { chars: renderChars, relics: renderRelics, calc: renderCalc, meta: renderMeta };
  function render() {
    const fn = PAGES[S.page]; if (!fn) return;
    const root = $('p-' + S.page); if (!root) return;
    if (!S.meta) return noPack(root);
    fn(root);
  }
  function go(page) { const b = document.querySelector(`.nav[data-page="${page}"]`); if (b) b.click(); }
  for (const b of document.querySelectorAll('.nav')) b.addEventListener('click', () => { const p = b.dataset.page; const was = S.page; S.page = p; if (PAGES[p]) { if (p === 'chars' && was === 'chars' && S.cd) S.cd = null; render(); } });
  api.on('hsr-data', async () => { await load(); S.rsKey = ''; render(); });
  api.on('hsr-updated', async () => { await load('meta'); S.rsKey = ''; render(); });
  document.addEventListener('click', (e) => { if (e.target.closest('#lnkLic')) { e.preventDefault(); api.invoke('hsr:openLicense'); } });
  window.HSRUI = { S, load, render, go, calcOpen };
  load().then(() => { render(); if (S.builds.size) setTimeout(queueDps, 4000); }).catch((e) => console.error(e));
})();
