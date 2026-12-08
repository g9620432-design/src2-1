/* HSR Chest Overlay 2.0 — «Сегодня» на главной: сброс дня и недели, энергия, ежедневные дела, промокоды (автор: z1kzak) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = window.api, I = window.I18N;
  const T = window.T || ((s, v) => (v ? String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)) : s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // часовой пояс сервера: сброс дня в 04:00 по времени сервера
  const SERVERS = { eu: { n: 'Европа', tz: 1 }, us: { n: 'Америка', tz: -5 }, asia: { n: 'Азия', tz: 8 } };
  const DAILY = [['train', 'Ежедневная тренировка'], ['power', 'Потратить энергию освоения'], ['assign', 'Отправить поручения']];
  const WEEKLY = [['su', 'Виртуальная вселенная — недельные очки'], ['echo', 'Отголоски войны (3 раза)']];
  const ENERGY_MIN = 6; // одна единица энергии — за 6 минут
  let st = null, codes = null, tick = null, showAllCodes = false, adding = false, cal = null, calView = 'list';
  const CH = { moc: 'Зал забвения', pf: 'Чистый вымысел', as: 'Иллюзия конца', peak: 'Испытание', other: 'Испытание' };

  const guessServer = () => { const off = -new Date().getTimezoneOffset() / 60; return off >= 5 ? 'asia' : off <= -3 ? 'us' : 'eu'; };
  const server = () => SERVERS[st && st.server] ? st.server : guessServer();
  // «игровой день»: время сервера минус 4 часа
  function gameDay(t = Date.now()) { const d = new Date(t + SERVERS[server()].tz * 3600e3 - 4 * 3600e3); return d.toISOString().slice(0, 10); }
  function gameWeek(t = Date.now()) { const d = new Date(t + SERVERS[server()].tz * 3600e3 - 4 * 3600e3); const wd = (d.getUTCDay() + 6) % 7; const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - wd)); return m.toISOString().slice(0, 10); }
  function nextReset(t = Date.now()) {
    const tz = SERVERS[server()].tz; const s = new Date(t + tz * 3600e3);
    let r = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate(), 4) - tz * 3600e3; if (r <= t) r += 864e5;
    const sd = new Date(r + tz * 3600e3); const wd = (sd.getUTCDay() + 6) % 7; const w = r + ((7 - wd) % 7) * 864e5;
    return { day: r, week: w };
  }
  const left = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60; return d ? T('{d} д {h} ч', { d, h }) : h ? T('{h} ч {m} мин', { h, m: mm }) : T('{m} мин', { m: mm }); };
  const hhmm = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  function energyNow() { const e = st.energy; if (!e || e.v == null) return null; const cap = +e.cap || 240; const v = Math.min(cap, Math.max(e.v, Math.floor(e.v + (Date.now() - e.at) / (ENERGY_MIN * 60000)))); return { v: e.v >= cap ? e.v : v, cap }; }

  function save(patch) { st = { ...st, ...patch }; api.invoke('today:set', patch).catch(() => {}); }
  function fixDays() {
    const d = gameDay(), w = gameWeek(); const p = {};
    if (!st.daily || st.daily.day !== d) p.daily = { day: d, done: [] };
    if (!st.weekly || st.weekly.week !== w) p.weekly = { week: w, done: [] };
    if (Object.keys(p).length) save(p);
  }
  function chip(id, label, done, kind, custom) { return `<button class="td-c ${done ? 'on' : ''}" data-t="${kind}" data-id="${esc(id)}"><i></i><span>${esc(T(label))}</span>${custom ? `<em data-rm="${esc(id)}" title="${T('Убрать')}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></em>` : ''}</button>`; }

  // награды промокодов приходят на английском — переводим частые предметы (для русского интерфейса)
  const RW = [[/stellar jades?/i, 'Звёздный нефрит'], [/credits?/i, 'Кредиты'], [/traveler[’']?s guides?/i, 'Путеводитель путешественника'], [/adventure logs?/i, 'Журнал приключений'], [/travel encounters?/i, 'Дорожные встречи'], [/condensed aethers?/i, 'Конденсированный эфир'], [/refined aethers?/i, 'Очищенный эфир'], [/lost gold fragments?/i, 'Потерянный золотой фрагмент'], [/lost lightdust/i, 'Потерянная световая пыль'], [/fuels?/i, 'Топливо'], [/bottled sodas?/i, 'Газировка'], [/star rail passe?s?/i, 'Звёздный проездной'], [/star rail special passe?s?/i, 'Особый звёздный проездной'], [/trailblaze exp/i, 'Опыт освоения']];
  const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  function rewards(s) {
    s = String(s || ''); if (!s || document.documentElement.lang === 'en') return s;
    return s.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).filter(Boolean).map((part) => {
      const m = part.trim().match(/^(\d[\d,.]*\s*k?|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(.+)$/i);
      let n = '', name = part.trim();
      if (m) { const w = m[1].toLowerCase().replace(/\s/g, ''); n = NUMW[w] || (/k$/.test(w) ? (parseFloat(w.replace(/,/g, '')) * 1000).toLocaleString('ru-RU') : w); name = m[2]; }
      const hit = RW.find(([re]) => re.test(name)); if (hit) name = hit[1];
      return n && n !== 1 ? `${name} ×${n}` : name;
    }).join(', ');
  }
  // ---------- v2.1: баннеры, испытания и события с таймерами ----------
  // время календаря дано для сервера «Европа» (UTC+1); начало баннера сразу после обновления (02:00 UTC) общее для всех серверов
  function shift(t, isStart) { if (isStart && new Date(t).getUTCHours() === 2) return t; return t + (1 - SERVERS[server()].tz) * 3600e3; }
  const dm = (t) => new Date(t).toLocaleDateString(I && I.lang === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'short' });
  const tleft = (start, end, now) => (now < start ? T('через {l}', { l: left(start - now) }) : T('ещё {l}', { l: left(end - now) }));
  function calHtml() {
    if (cal === null) return `<div class="td-cal"><small>${T('Баннеры и события')}</small><span class="hx-muted"><span class="hx-spin"></span></span></div>`;
    if (!cal) return `<div class="td-cal"><small>${T('Баннеры и события')}</small><span class="hx-muted">${T('Нет связи с календарём — покажем, когда появится интернет')}</span></div>`;
    const now = Date.now();
    const B = (cal.banners || []).map((b) => ({ ...b, s: shift(b.start, true), e: shift(b.end) })).filter((b) => b.e > now).sort((a, b) => a.s - b.s || (a.kind === 'char' ? -1 : 1));
    const cur = B.filter((b) => b.s <= now), next = B.filter((b) => b.s > now);
    const show = [...cur, ...next.filter((b) => !cur.length || b.s - now < 21 * 864e5)].slice(0, 8);
    const C = (cal.challenges || []).map((c) => ({ ...c, s: shift(c.start), e: shift(c.end) })).filter((c) => c.e > now).sort((a, b) => a.e - b.e);
    const E = (cal.events || []).map((e) => ({ ...e, s: shift(e.start, true), e: shift(e.end) })).filter((e) => e.e > now).sort((a, b) => a.e - b.e);
    const ban = show.map((b) => `<div class="td-ban ${b.s > now ? 'soon' : ''}" title="${esc(b.four.join(', '))}">${b.five.map((x) => `<span class="ic">${x.icon ? `<img src="${esc(x.icon)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`).join('')}<div><b data-noi18n>${esc(b.five.map((x) => x.name).join(' · '))}</b><small>${T(b.kind === 'char' ? 'Персонаж' : 'Световой конус')}${b.v ? ' · ' + esc(b.v) : ''} · <em>${tleft(b.s, b.e, now)}</em></small></div></div>`).join('');
    const chal = C.map((c) => `<div class="td-ch"><b>${T(CH[c.kind] || CH.other)}</b><small data-noi18n>${esc(c.name)}</small><em>${tleft(c.s, c.e, now)}</em></div>`).join('');
    let ev = '';
    if (calView === 'list') ev = E.slice(0, 8).map((e) => `<div class="td-ev"><span data-noi18n>${esc(e.name)}</span>${e.jade ? `<i class="jd" title="${T('Звёздный нефрит')}">${e.jade}</i>` : ''}<em>${tleft(e.s, e.e, now)}</em></div>`).join('');
    else {
      // календарь: полосы на 6 недель вперёд, линия — сегодня
      const t0 = now - 3 * 864e5, t1 = now + 39 * 864e5, X = (t) => Math.max(0, Math.min(100, (t - t0) / (t1 - t0) * 100));
      const rows = [...cur.concat(next).filter((b) => b.s < t1).map((b) => ({ n: b.five.map((x) => x.name).join(' · '), s: b.s, e: b.e, k: 'b' })), ...C.map((c) => ({ n: T(CH[c.kind] || CH.other), s: c.s, e: c.e, k: 'c' })), ...E.map((e) => ({ n: e.name, s: e.s, e: e.e, k: 'e', j: e.jade }))].filter((r) => r.e > t0 && r.s < t1);
      const ticks = []; for (let d = 0; d <= 42; d += 7) { const t = t0 + d * 864e5; ticks.push(`<i style="left:${X(t)}%"><span>${dm(t)}</span></i>`); }
      ev = `<div class="td-gantt"><div class="gx">${ticks.join('')}</div>${rows.map((r) => `<div class="gr k${r.k}"><span class="gb" style="left:${X(r.s)}%;width:${Math.max(1.2, X(r.e) - X(r.s))}%" title="${esc(r.n)} · ${dm(r.s)} – ${dm(r.e)}"></span><span class="gn" data-noi18n style="left:${Math.min(X(Math.max(r.s, now)), 75)}%;max-width:${100 - Math.min(X(Math.max(r.s, now)), 75)}%">${esc(r.n)}</span></div>`).join('')}<span class="gnow" style="left:${X(now)}%"></span></div>`;
    }
    return `<div class="td-cal"><small>${T('Баннеры')}${cal.stale ? ' · ' + T('без интернета — данные могли устареть') : ''}</small><div class="td-bans">${ban || `<span class="hx-muted">—</span>`}</div></div>
      ${chal ? `<div class="td-cal"><small>${T('Испытания: до смены')}</small><div class="td-chs">${chal}</div></div>` : ''}
      <div class="td-cal"><small>${T('События')} · <a href="#" id="tdCalV">${calView === 'list' ? T('календарь') : T('списком')}</a></small>${ev || `<span class="hx-muted">${T('Событий сейчас нет')}</span>`}</div>`;
  }
  function render() {
    const box = $('today'); if (!box || !st) return;
    fixDays();
    const r = nextReset(), now = Date.now();
    const e = energyNow();
    const full = e && e.v < e.cap ? now + (e.cap - e.v) * ENERGY_MIN * 60000 : null;
    const dd = st.daily.done || [], wd = st.weekly.done || [];
    const custom = (st.custom || []).filter((c) => c && c.id);
    const hidden = new Set(st.hidden || []);
    const used = new Set(st.used || []);
    const cl = (codes || []).filter((c) => showAllCodes || !used.has(c.code));
    box.innerHTML = `<div class="ch"><div class="st-ic teal"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg></div><div><b>${T('Сегодня')}</b><small>${T('Сервер')}: </small></div><div class="seg td-srv">${Object.entries(SERVERS).map(([k, v]) => `<button data-srv="${k}" class="${server() === k ? 'on' : ''}">${T(v.n)}</button>`).join('')}</div></div>
      <div class="td-t">
        <div><span>${T('Новый день')}</span><b>${left(r.day - now)}</b><small>${T('в {t}', { t: hhmm(r.day) })}</small></div>
        <div><span>${T('Новая неделя')}</span><b>${left(r.week - now)}</b><small>${T('понедельник')}, ${hhmm(r.week)}</small></div>
        <div class="td-e"><span>${T('Энергия освоения')}</span><b><input class="hx-in" id="tdE" type="number" min="0" max="999" value="${e ? e.v : ''}" placeholder="—"> <em>/ ${e ? e.cap : 240}</em></b><small>${e ? (full ? T('полная в {t} (через {l})', { t: hhmm(full), l: left(full - now) }) : T('энергия полная — потратьте!')) : T('впишите, сколько сейчас')}</small></div>
      </div>
      ${planHint ? `<div class="td-plan"><span>${T('Энергию сегодня — на')}</span><b data-noi18n>${esc(planHint.label)}</b><small>${esc(planHint.runsTxt || planHint.runs)} · ${T('{tp} энергии по плану «Прокачки»', { tp: planHint.tp })}</small><a href="#" id="tdPlanGo">${T('открыть план')}</a></div>` : ''}
      ${calHtml()}
      <div class="td-l"><small>${T('Каждый день')}</small>${DAILY.filter(([id]) => !hidden.has(id)).map(([id, l]) => chip(id, l, dd.includes(id), 'd')).join('')}${custom.filter((c) => c.w !== 1).map((c) => chip(c.id, c.n, dd.includes(c.id), 'd', true)).join('')}</div>
      <div class="td-l"><small>${T('Каждую неделю')}</small>${WEEKLY.filter(([id]) => !hidden.has(id)).map(([id, l]) => chip(id, l, wd.includes(id), 'w')).join('')}${custom.filter((c) => c.w === 1).map((c) => chip(c.id, c.n, wd.includes(c.id), 'w', true)).join('')}
        ${adding ? `<span class="td-add"><input class="hx-in" id="tdNew" maxlength="60" placeholder="${T('Своё дело')}"><button class="btn" data-w="0">${T('каждый день')}</button><button class="btn" data-w="1">${T('каждую неделю')}</button></span>` : `<button class="td-c add" id="tdAdd">+ ${T('своё')}</button>`}</div>
      <div class="td-codes"><small>${T('Промокоды')}${codes && codes.length ? ` · <a href="#" id="tdAllC">${showAllCodes ? T('скрыть использованные') : T('показать все')}</a>` : ''}</small>
        ${codes == null ? `<span class="hx-muted"><span class="hx-spin"></span></span>` : cl.length ? cl.slice(0, 8).map((c) => `<div class="td-code ${used.has(c.code) ? 'used' : ''}"><code>${esc(c.code)}</code><span data-noi18n title="${esc(rewards(c.rewards))}">${esc(rewards(c.rewards))}</span><button class="btn sm" data-code="${esc(c.code)}">${T('Активировать')}</button><button class="btn sm" data-copy="${esc(c.code)}" title="${T('Скопировать')}"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg></button></div>`).join('') : `<span class="hx-muted">${codes.length ? T('Все промокоды уже активированы') : T('Новых промокодов пока нет')}</span>`}
      </div>`;
    bind();
  }
  function bind() {
    const box = $('today');
    box.querySelectorAll('[data-srv]').forEach((b) => (b.onclick = () => { save({ server: b.dataset.srv }); render(); }));
    box.querySelectorAll('.td-c[data-id]').forEach((b) => (b.onclick = (ev) => {
      const rm = ev.target.closest('[data-rm]');
      if (rm) { save({ custom: (st.custom || []).filter((c) => c.id !== rm.dataset.rm) }); render(); return; }
      const k = b.dataset.t === 'w' ? 'weekly' : 'daily'; const o = { ...st[k] }; const s = new Set(o.done || []);
      if (s.has(b.dataset.id)) s.delete(b.dataset.id); else s.add(b.dataset.id); o.done = [...s]; save({ [k]: o }); render();
    }));
    const add = $('tdAdd'); if (add) add.onclick = () => { adding = true; render(); const i = $('tdNew'); if (i) i.focus(); };
    box.querySelectorAll('.td-add [data-w]').forEach((b) => (b.onclick = () => { const v = ($('tdNew').value || '').trim(); adding = false; if (v) save({ custom: [...(st.custom || []), { id: 'c' + Date.now().toString(36), n: v, w: +b.dataset.w }] }); render(); }));
    const ni = $('tdNew'); if (ni) ni.onkeydown = (ev) => { if (ev.key === 'Enter') box.querySelector('.td-add [data-w="0"]').click(); if (ev.key === 'Escape') { adding = false; render(); } };
    const ei = $('tdE'); if (ei) ei.onchange = () => { const v = parseInt(ei.value, 10); save({ energy: Number.isFinite(v) ? { v: Math.max(0, v), at: Date.now(), cap: (st.energy && st.energy.cap) || 240 } : null }); render(); };
    box.querySelectorAll('[data-code]').forEach((b) => (b.onclick = () => { const c = b.dataset.code; api.invoke('shell:open', 'https://hsr.hoyoverse.com/gift?code=' + encodeURIComponent(c)); save({ used: [...new Set([...(st.used || []), c])] }); setTimeout(render, 400); }));
    box.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => { api.invoke('clipboard:write', b.dataset.copy); const t = $('toast'); if (t) { t.textContent = T('Скопировано'); t.classList.remove('bad'); t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2000); } }));
    const all = $('tdAllC'); if (all) all.onclick = (ev) => { ev.preventDefault(); showAllCodes = !showAllCodes; render(); };
    const pg = $('tdPlanGo'); if (pg) pg.onclick = (ev) => { ev.preventDefault(); const n = document.querySelector('.nav[data-page="plan"]'); if (n) n.click(); };
    const cv = $('tdCalV'); if (cv) cv.onclick = (ev) => { ev.preventDefault(); calView = calView === 'list' ? 'gantt' : 'list'; render(); };
  }
  let planHint = null, planAt = 0;
  function refreshPlan() {
    if (!window.HSRPlan || !window.HSRPlan.suggest || Date.now() - planAt < 60000) return;
    planAt = Date.now();
    window.HSRPlan.suggest().then((h) => { const was = JSON.stringify(planHint); planHint = h; if (JSON.stringify(h) !== was) render(); }).catch(() => {});
  }
  document.addEventListener('click', (e) => { const n = e.target.closest && e.target.closest('.nav[data-page="home"]'); if (n) { planAt = 0; setTimeout(refreshPlan, 0); } });
  async function init() {
    const home = $('p-home'); if (!home || $('today')) return;
    const box = document.createElement('div'); box.id = 'today'; box.className = 'card glass today';
    home.appendChild(box);
    try { st = await api.invoke('today:get'); } catch (e) { st = {}; }
    st = { daily: { day: '', done: [] }, weekly: { week: '', done: [] }, ...st };
    render();
    api.invoke('today:codes').then((c) => { codes = Array.isArray(c) ? c : []; render(); }).catch(() => { codes = []; render(); });
    setTimeout(refreshPlan, 1500);
    api.invoke('today:calendar').then((c) => { cal = c && typeof c === 'object' ? c : false; render(); }).catch(() => { cal = false; render(); });
    setInterval(() => api.invoke('today:calendar').then((c) => { if (c) { cal = c; render(); } }).catch(() => {}), 3 * 3600e3);
    clearInterval(tick); tick = setInterval(() => { if (!document.activeElement || !box.contains(document.activeElement)) render(); }, 30000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.HSRToday = { render };
})();
