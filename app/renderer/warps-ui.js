/* HSR Chest Overlay 2.1 — «Прыжки»: история круток, гарант, 50/50, удача, копилка нефрита, траты (автор: z1kzak) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = window.api, I = window.I18N;
  const T = window.T || ((s, v) => (v ? String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)) : s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n) => Number(n || 0).toLocaleString(I ? I.locale() : 'ru-RU');
  const pl = (n, a, b, c, e1, e2) => (I ? I.plural(n, a, b, c, e1, e2) : c);
  const NAMES = { 11: 'Событийный прыжок: персонаж', 12: 'Событийный прыжок: световой конус', 21: 'Коллаборация: персонаж', 22: 'Коллаборация: световой конус', 1: 'Стандартный прыжок', 2: 'Прыжок новичка' };
  const SHORT = { 11: 'Персонаж', 12: 'Конус', 21: 'Коллаб: персонаж', 22: 'Коллаб: конус', 1: 'Стандартный', 2: 'Новичка' };
  const REG = { prod_official_eur: 'Европа', prod_official_usa: 'Америка', prod_official_asia: 'Азия', prod_official_cht: 'TW/HK/MO', prod_gf_cn: 'Китай', prod_qd_cn: 'Китай' };
  const SOFT = { 90: 74, 80: 66, 50: 50 };
  const ERR = {
    nourl: 'Ссылка не найдена. Откройте игру → «Прыжки» → «История», дождитесь загрузки и снова нажмите «Обновить». Если игра стоит в необычной папке — укажите её в «Настройках».',
    expired: 'Ссылка устарела (она действует сутки). Откройте в игре «Историю прыжков» ещё раз и нажмите «Обновить».',
    badkey: 'Ссылка не подходит — откройте «Историю прыжков» в игре ещё раз.',
    badurl: 'Это не ссылка на историю прыжков. Скопируйте её целиком.',
    net: 'Нет связи с сервером HoYoverse. Проверьте интернет.',
    server: 'Сервер HoYoverse не ответил — попробуйте чуть позже.',
    file: 'Не получилось прочитать файл — нужен файл UIGF или SRGF (.json).',
  };
  const VIEWS = [['ban', 'Баннеры'], ['luck', 'Удача'], ['plan', 'Копилка'], ['hist', 'Вся история'], ['spent', 'Траты']];
  let st = null, busy = false, prog = '', err = '', showUrl = false, urlVal = '';
  let view = localStorage.getItem('hsro-wview') || 'ban'; if (!VIEWS.some((v) => v[0] === view)) view = 'ban';
  let hist = null, histUid = '', hq = '', hy = '', hr = '', hlim = 150, naming = false, delAsk = false, cal = null;
  let P = {}; try { P = JSON.parse(localStorage.getItem('hsro-wplan') || '{}') || {}; } catch (e) { P = {}; }
  P = { c: 1, l: 0, jade: '', pass: '', star: '', day: 220, sp: false, ...P };
  let NM = null; // id → { ru, en }
  const nm = (x) => { const e = NM && x && NM[x.i]; return (e && (e[(I && I.lang) || 'ru'] || e.ru || e.en)) || (x && x.n) || ''; };
  const saveP = () => { try { localStorage.setItem('hsro-wplan', JSON.stringify(P)); } catch (e) { /* */ } };

  const fmtWhen = (t) => {
    if (!t) return '';
    const d = new Date(t), p = (n) => String(n).padStart(2, '0'), now = new Date();
    const day = d.toDateString() === now.toDateString() ? T('сегодня') : `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
    return `${day} ${T('в {t}', { t: p(d.getHours()) + ':' + p(d.getMinutes()) })}`;
  };
  // время из истории: «2024-05-01 12:34:56» → «01.05.2024 12:34»
  const ft = (t, noTime) => { const m = String(t || '').match(/^(\d{4})-(\d\d)-(\d\d)(?: (\d\d):(\d\d))?/); return m ? `${m[3]}.${m[2]}.${m[1]}${noTime || !m[4] ? '' : ' ' + m[4] + ':' + m[5]}` : esc(t); };
  const dLong = (ms) => new Date(ms).toLocaleDateString(I && I.lang === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' });
  const img = (f) => (f.k === 'lc' ? `app://hsr/img/lc/${encodeURIComponent(f.i)}.webp` : `app://hsr/img/c/${encodeURIComponent(f.i)}.webp`);
  const luck = (n, hard) => (n <= hard * 0.5 ? 'w-good' : n <= hard * 0.8 ? 'w-mid' : 'w-bad');

  // ---------- вероятности (официальные шансы + «мягкий гарант» по данным игроков) ----------
  const HZ = {};
  function hazard(hard) {
    if (HZ[hard]) return HZ[hard];
    const h = new Float64Array(hard + 1);
    for (let k = 1; k <= hard; k++) h[k] = hard === 90 ? (k < 74 ? 0.006 : Math.min(1, 0.006 + 0.06 * (k - 73))) : hard === 80 ? (k < 66 ? 0.008 : Math.min(1, 0.008 + 0.07 * (k - 65))) : (k < hard ? 0.006 : 1);
    h[hard] = 1; return (HZ[hard] = h);
  }
  // вероятность, что следующий 5★ выпадет ровно на n-м прыжке (индекс = n), если счётчик уже pity
  function dist5(hard, pity) {
    const h = hazard(hard); pity = Math.max(0, Math.min(hard - 1, pity | 0));
    const o = new Float64Array(hard - pity + 1); let s = 1;
    for (let k = pity + 1; k <= hard; k++) { o[k - pity] = s * h[k]; s *= 1 - h[k]; }
    return o;
  }
  function conv(a, b) { const o = new Float64Array(a.length + b.length - 1); for (let i = 0; i < a.length; i++) { const x = a[i]; if (x < 1e-12) continue; for (let j = 0; j < b.length; j++) o[i + j] += x * b[j]; } return o; }
  function mix(a, wa, b, wb) { const o = new Float64Array(Math.max(a.length, b.length)); for (let i = 0; i < o.length; i++) o[i] = (a[i] || 0) * wa + (b[i] || 0) * wb; return o; }
  // сколько прыжков нужно на copies ивентовых 5★ (с учётом 50/50 или 75/25 и гаранта)
  function eventDist(hard, win, pity, guar, copies) {
    if (!copies) return Float64Array.of(1);
    const D1 = dist5(hard, pity), D0 = dist5(hard, 0);
    const first = guar ? D1 : mix(D1, win, conv(D1, D0), 1 - win);
    const next = mix(D0, win, conv(D0, D0), 1 - win);
    let r = first; for (let i = 1; i < copies; i++) r = conv(r, next);
    return r;
  }
  function cdf(d) { const c = new Float64Array(d.length); let s = 0; for (let i = 0; i < d.length; i++) { s += d[i]; c[i] = s; } return c; }
  const mean = (d) => d.reduce((s, p, i) => s + p * i, 0);
  const quant = (c, p) => { for (let i = 0; i < c.length; i++) if (c[i] >= p - 1e-9) return i; return c.length - 1; };
  const at = (c, n) => (n < 0 ? 0 : n >= c.length ? 1 : c[n]);
  const AVG = { 90: mean(dist5(90, 0)), 80: mean(dist5(80, 0)), 50: 50 };
  // доля игроков, которым на столько же 5★ понадобилось больше прыжков, чем вам
  function luckPct(groups) {
    let d = Float64Array.of(1), m = 0, v = 0, n = 0, sum = 0;
    for (const g of groups) {
      const one = dist5(g.hard, 0), mu = mean(one), va = one.reduce((s, p, i) => s + p * (i - mu) * (i - mu), 0);
      m += mu * g.pulls.length; v += va * g.pulls.length; n += g.pulls.length; sum += g.pulls.reduce((a, b) => a + b, 0);
      if (n <= 60) for (const _ of g.pulls) d = conv(d, one);
    }
    if (!n) return null;
    if (n <= 60) { let worse = 0; for (let i = sum + 1; i < d.length; i++) worse += d[i]; return Math.round((worse + d[sum] / 2) * 100); }
    const z = (sum - m) / Math.sqrt(v || 1); // нормальное приближение для большого числа звёзд
    return Math.round(100 * (1 - 0.5 * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (z + 0.044715 * z * z * z)))));
  }

  // ---------- шапка, аккаунты, вкладки ----------
  function headHtml(s) {
    const accs = st.accounts || [];
    const accName = (a) => esc(a.name || a.uid);
    const cur = s && accs.find((a) => a.uid === s.uid);
    const reg = s && REG[s.region] ? ' · ' + T(REG[s.region]) : '';
    return `<div class="card glass">
      <div class="ch"><div class="st-ic gold"><svg viewBox="0 0 24 24"><path d="M12 3.5l2.4 5 5.4.6-4 3.7 1.1 5.4L12 15.5l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/></svg></div><div><b>${T('История прыжков')}${s && s.name ? ` · <span data-noi18n>${esc(s.name)}</span>` : ''}</b><small>${s ? `UID ${esc(s.uid)}${reg} · ${T('обновлено')} ${fmtWhen(s.updated)} · ${T(pl(s.total, '{n} прыжок', '{n} прыжка', '{n} прыжков', '{n} warp', '{n} warps'), { n: num(s.total) })} · ≈${num(s.jade)} ${T('звёздного нефрита')}` : T('Гарант, 50/50 и все ваши 5★ — по каждому баннеру.')}</small></div></div>
      <div class="ca wrap"><button class="btn primary" id="wUpd" ${busy ? 'disabled' : ''}>${busy ? `<span class="hx-spin"></span> ${esc(prog || T('Загружаю…'))}` : T('Обновить из игры')}</button><button class="btn" id="wUrlB">${T('Вставить ссылку')}</button><button class="btn" id="wImp">${T('Загрузить файл')}</button>${s ? `<button class="btn" id="wExp">${T('Сохранить в файл')}</button>` : ''}</div>
      ${accs.length ? `<div class="w-acc">${accs.length > 1 ? `<div class="seg" id="wAcc">${accs.map((a) => `<button data-uid="${esc(a.uid)}" class="${s && a.uid === s.uid ? 'on' : ''}" data-tip="${esc('UID ' + a.uid + (REG[a.region] ? ' · ' + T(REG[a.region]) : '') + ' · ' + T('прыжков: {n}', { n: num(a.total) }))}" data-noi18n>${accName(a)}</button>`).join('')}</div>` : ''}
        ${cur ? (naming ? `<span class="td-add"><input class="hx-in" id="wName" maxlength="24" value="${esc(cur.name)}" placeholder="${T('Например: основной')}"><button class="btn" id="wNameOk">${T('Сохранить')}</button></span>` : `<button class="btn sm" id="wNameB">${cur.name ? T('Переименовать') : T('Подписать аккаунт')}</button>`) : ''}
        ${cur ? `<button class="btn sm ${delAsk ? 'danger' : ''}" id="wDel">${delAsk ? T('Точно удалить историю этого UID?') : T('Удалить аккаунт')}</button>` : ''}
        ${accs.length > 1 ? `<small class="hx-muted">${T('Все аккаунты хранятся отдельно — переключайтесь кнопками')}</small>` : `<small class="hx-muted">${T('Второй аккаунт? Войдите в него в игре, откройте «Историю» и нажмите «Обновить»')}</small>`}</div>` : ''}
      ${showUrl ? `<div class="lic-form"><input class="hx-in" id="wUrl" value="${esc(urlVal)}" placeholder="${T('Ссылка на историю прыжков (https://…getGachaLog…)')}" spellcheck="false" style="width:100%"><div class="ca"><button class="btn primary" id="wUrlGo">${T('Загрузить')}</button></div></div>` : ''}
      ${err ? `<p class="lic-p warn">${esc(T(ERR[err] || ERR.server))}</p>` : ''}
    </div>
    <div class="seg w-tabs" id="wView">${VIEWS.map(([k, n]) => `<button data-v="${k}" class="${view === k ? 'on' : ''}">${T(n)}</button>`).join('')}</div>`;
  }
  const howHtml = () => `<div class="card glass"><ol class="steps">
      <li><b>${T('Откройте игру')}</b> — ${T('меню «Прыжки» → кнопка «История» (подождите, пока список загрузится).')}</li>
      <li><b>${T('Нажмите «Обновить из игры»')}</b> — ${T('программа сама найдёт ссылку в кэше игры и скачает историю с сервера HoYoverse.')}</li>
      <li><b>${T('Обновляйте иногда')}</b> — ${T('сервер хранит только последние 6 месяцев, а программа копит всю историю у себя.')}</li>
    </ol><p class="hx-note">${T('Пароль и вход в аккаунт не нужны: ссылка из игры даёт доступ только к истории прыжков и действует сутки.')}</p></div>`;
  const needData = () => `<div class="card glass"><p class="hx-muted">${T('Сначала загрузите историю прыжков — кнопка «Обновить из игры» выше.')}</p></div>`;

  // ---------- баннеры ----------
  function bannerHtml(b) {
    const soft = SOFT[b.hard] || b.hard;
    const pct = Math.min(100, b.pity5 / b.hard * 100);
    const ff = b.type === 12 || b.type === 22 ? '75/25' : '50/50'; // у световых конусов шанс на ивентовый — 75%
    const next = b.ev ? (b.guaranteed ? `<span class="badge ok">${T('следующий 5★ — гарантированно ивентовый')}</span>` : `<span class="badge">${T('следующий 5★ — {f}', { f: ff })}</span>`) : '';
    const fives = b.five.length ? `<div class="wf">${b.five.map((f) => `<div class="wf-i ${luck(f.pulls, b.hard)}" data-tip="${esc(nm(f) + ' · ' + ft(f.t) + (f.lost ? ' · ' + T('проигрыш {f}', { f: ff }) : f.guar ? ' · ' + T('по гаранту') : ''))}"><img src="${img(f)}" alt="" loading="lazy"><b>${f.pulls}</b>${f.lost ? `<i class="wf-l">${ff}</i>` : ''}<span>${esc(nm(f))}</span></div>`).join('')}</div>` : `<p class="hx-muted">${T('5★ здесь пока не выпадали')}</p>`;
    const rec = b.recent.length ? `<details class="wr"><summary>${T('Последние прыжки')}</summary><div class="wr-l">${b.recent.map((x) => `<div class="r${x.r}"><span>${esc(nm(x))}</span><small>${ft(x.t)}</small></div>`).join('')}</div></details>` : '';
    return `<div class="card glass wb">
      <div class="wb-h"><b>${T(NAMES[b.type] || String(b.type))}</b><small>${T('всего {n}', { n: num(b.total) })}</small></div>
      <div class="wb-p"><div class="wb-n ${b.pity5 >= soft ? 'hot' : ''}">${b.pity5}<em>/ ${b.hard}</em></div><div class="wb-pi"><div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div><small>${T('до гарантированного 5★: {n}', { n: Math.max(0, b.hard - b.pity5) })}${b.pity5 >= soft ? ' · ' + T('шанс уже повышен') : ''} · 4★: ${b.pity4}/10</small></div></div>
      ${next ? `<div class="wb-x">${next}</div>` : ''}
      <div class="wb-s"><span>5★: <b>${b.five.length}</b></span><span>4★: <b>${b.four}</b></span>${b.avg != null ? `<span>${T('в среднем')}: <b>${b.avg}</b></span>` : ''}${b.ev && (b.won + b.lost) ? `<span>${ff}: <b>${b.won}</b> ${T('из')} ${b.won + b.lost}</span>` : ''}</div>
      ${fives}${rec}
    </div>`;
  }
  const banView = (s) => `<div class="wgrid">${s.banners.map(bannerHtml).join('')}</div><p class="hx-note">${T('Гарант: 90 прыжков для персонажей и стандартного баннера, 80 — для световых конусов. «50/50» (у конусов — «75/25») — выпал ли на событийном баннере именно ивентовый 5★.')}</p>`;

  // ---------- удача ----------
  function luckWord(p) { return p >= 75 ? ['w-good', 'Очень везёт'] : p >= 55 ? ['w-good', 'Везёт больше среднего'] : p >= 45 ? ['w-mid', 'Обычная удача'] : p >= 25 ? ['w-mid', 'Чуть меньше среднего'] : ['w-bad', 'Не везёт — но гарант всё равно спасёт']; }
  function chartSvg(b) {
    const f = b.five.slice().reverse(), W = 760, H = 190, L = 30, B = 22, n = f.length;
    const bw = Math.max(6, Math.min(34, (W - L - 10) / Math.max(n, 1) - 4)), gap = n > 1 ? Math.min(14, (W - L - 10 - bw * n) / (n - 1)) : 0;
    const y = (v) => H - B - (v / b.hard) * (H - B - 10);
    const avg = AVG[b.hard] || b.hard, my = b.avg;
    const bars = f.map((x, i) => { const X = L + 6 + i * (bw + gap), Y = y(x.pulls); return `<rect class="${luck(x.pulls, b.hard)}" x="${X.toFixed(1)}" y="${Y.toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - B - Y).toFixed(1)}" rx="3" data-tip="${esc(nm(x) + ' · ' + T('на {n}-м прыжке', { n: x.pulls }) + ' · ' + ft(x.t, true) + (x.lost ? ' · ' + T('проигрыш 50/50') : ''))}"/>${x.lost ? `<circle class="lost" cx="${(X + bw / 2).toFixed(1)}" cy="${(Y - 6).toFixed(1)}" r="3"/>` : ''}`; }).join('');
    const grid = [0, Math.round(b.hard / 2), b.hard].map((v) => `<line class="g" x1="${L}" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
    const line = (v, cls, label, left) => `<line class="${cls}" x1="${L}" x2="${W - 4}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="${cls}" x="${left ? L + 4 : W - 6}" y="${(y(v) + (left ? 13 : -4)).toFixed(1)}" text-anchor="${left ? 'start' : 'end'}">${label}</text>`;
    return `<svg class="w-ch" viewBox="0 0 ${W} ${H}">${grid}${bars}${line(avg, 'avg', T('у всех ≈{n}', { n: avg.toFixed(0) }))}${my != null ? line(my, 'me', T('у вас {n}', { n: my }), true) : ''}</svg>`;
  }
  function avgOf(ev, hard) { const p = []; for (const b of ev) if (b.hard === hard) for (const f of b.five) p.push(f.pulls); return p.length ? Math.round(p.reduce((a, c) => a + c, 0) / p.length * 10) / 10 : 0; }
  function luckView(s) {
    const ev = s.banners.filter((b) => b.type !== 2 && b.five.length);
    if (!ev.length) return `<div class="card glass"><p class="hx-muted">${T('5★ пока не выпадали — оценим удачу после первой звезды.')}</p></div>`;
    const all = luckPct(ev.map((b) => ({ hard: b.hard, pulls: b.five.map((f) => f.pulls) })));
    const [cls, word] = luckWord(all);
    const won = ev.reduce((a, b) => a + (b.won || 0), 0), lost = ev.reduce((a, b) => a + (b.lost || 0), 0);
    const top = `<div class="card glass w-luck"><div class="w-lk-big ${cls}"><b>${all}%</b><span>${T('Вам везёт больше, чем {p}% игроков', { p: all })}</span><small>${T(word)}</small></div>
      <div class="w-lk-s"><div><span>${T('Всего 5★')}</span><b>${ev.reduce((a, b) => a + b.five.length, 0)}</b></div><div><span>${T('50/50 выиграно')}</span><b>${won + lost ? `${won} ${T('из')} ${won + lost}` : '—'}</b><small>${won + lost ? T('обычно — половина') : ''}</small></div>
      <div><span>${T('Персонаж в среднем')}</span><b>${avgOf(ev, 90) || '—'}</b><small>${T('у всех ≈{n}', { n: 62 })}</small></div><div><span>${T('Конус в среднем')}</span><b>${avgOf(ev, 80) || '—'}</b><small>${T('у всех ≈{n}', { n: 53 })}</small></div></div></div>
      <p class="hx-note">${T('Считаем по официальным шансам: 0,6% за прыжок, с 74-го шанс растёт, на 90-м — точно. В среднем 5★ выпадает на 62-м прыжке (конус — на 53-м).')}</p>`;
    const cards = ev.map((b) => {
      const p = luckPct([{ hard: b.hard, pulls: b.five.map((f) => f.pulls) }]);
      return `<div class="card glass"><div class="wb-h"><b>${T(NAMES[b.type])}</b><small class="${luckWord(p)[0]}">${T('удачливее {p}% игроков', { p })}</small></div>${chartSvg(b)}
        <div class="wb-s"><span>${T('у вас в среднем')}: <b>${b.avg}</b></span><span>${T('у всех')}: <b>${(AVG[b.hard] || 0).toFixed(1)}</b></span>${b.ev && (b.won + b.lost) ? `<span>${b.type === 12 || b.type === 22 ? '75/25' : '50/50'}: <b>${b.won}</b> ${T('из')} ${b.won + b.lost}</span>` : ''}</div></div>`;
    }).join('');
    return top + cards + `<p class="hx-note">${T('Зелёные столбики — 5★ выпал рано, красные — почти на гаранте. Красная точка — проигранное 50/50.')}</p>`;
  }

  // ---------- копилка нефрита ----------
  function bannerPity(s, type) { const b = s && s.banners.find((x) => x.type === type); return b ? { pity: b.pity5, guar: !!b.guaranteed } : { pity: 0, guar: false }; }
  function planCalc(s) {
    const pc = P.pity != null ? { pity: +P.pity || 0, guar: !!P.guar } : bannerPity(s, 11);
    const pl = P.pityL != null ? { pity: +P.pityL || 0, guar: !!P.guarL } : bannerPity(s, 12);
    let d = eventDist(90, 0.5, pc.pity, pc.guar, +P.c || 0);
    if (+P.l) d = conv(d, eventDist(80, 0.75, pl.pity, pl.guar, +P.l));
    const c = cdf(d);
    const have = Math.floor((+P.jade || 0) / 160) + (+P.pass || 0) + Math.floor((+P.star || 0) / 20);
    const perDay = Math.max(0, +P.day || 0) + (P.sp ? 90 : 0);
    return { pc, pl, d, c, have, perDay, mean: mean(d), q50: quant(c, 0.5), q90: quant(c, 0.9), q99: quant(c, 0.99), chance: at(c, have) };
  }
  function cdfSvg(r) {
    const W = 760, H = 170, L = 34, B = 20, X = Math.max(20, r.q99, r.have) * 1.05;
    const x = (v) => L + (v / X) * (W - L - 8), y = (p) => H - B - p * (H - B - 8);
    let dpath = '', step = Math.max(1, Math.ceil(r.c.length / 300));
    for (let i = 0; i < r.c.length && i <= X; i += step) dpath += (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(r.c[i]).toFixed(1);
    dpath += `L${x(X).toFixed(1)} ${y(1)}`;
    const grid = [0, 0.5, 0.9, 1].map((p) => `<line class="g" x1="${L}" x2="${W - 8}" y1="${y(p)}" y2="${y(p)}"/><text x="${L - 6}" y="${y(p) + 4}" text-anchor="end">${Math.round(p * 100)}%</text>`).join('');
    const ticks = [0.25, 0.5, 0.75, 1].map((f) => Math.round(X * f / 10) * 10).map((v) => `<text x="${x(v)}" y="${H - 5}" text-anchor="middle">${v}</text>`).join('');
    const hv = Math.min(r.have, X);
    return `<svg class="w-ch w-cdf" viewBox="0 0 ${W} ${H}">${grid}${ticks}<path class="cdf" d="${dpath}"/><line class="me" x1="${x(hv)}" x2="${x(hv)}" y1="${y(0)}" y2="${y(1)}"/><circle class="me" cx="${x(hv)}" cy="${y(r.chance)}" r="4"/><text class="me" x="${Math.min(x(hv) + 6, W - 120)}" y="${y(r.chance) + (r.chance > 0.8 ? 16 : -8)}">${T('у вас {n}', { n: r.have })} → ${Math.round(r.chance * 100)}%</text></svg>`;
  }
  function planView(s) {
    const r = planCalc(s);
    const opt = (n, cur, label) => `<option value="${n}" ${+cur === n ? 'selected' : ''}>${label}</option>`;
    const cOpts = [opt(0, P.c, T('не нужен'))].concat([1, 2, 3, 4, 5, 6, 7].map((n) => opt(n, P.c, n === 1 ? T('получить (E0)') : T(pl(n, '{n} копия (E{e})', '{n} копии (E{e})', '{n} копий (E{e})', '{n} copies (E{e})'), { n, e: n - 1 })))).join('');
    const lOpts = [opt(0, P.l, T('не нужен'))].concat([1, 2, 3, 4, 5].map((n) => opt(n, P.l, n === 1 ? T('получить (S1)') : T(pl(n, '{n} копия (S{n})', '{n} копии (S{n})', '{n} копий (S{n})', '{n} copies (S{n})'), { n })))).join('');
    const inp = (id, val, ph, w) => `<input class="hx-in" type="number" min="0" id="${id}" value="${esc(val)}" placeholder="${ph}" style="width:${w || 110}px">`;
    const none = !(+P.c || +P.l);
    let res;
    if (none) res = `<p class="hx-muted">${T('Выберите, что хотите получить.')}</p>`;
    else {
      const lack90 = Math.max(0, r.q90 - r.have), lack50 = Math.max(0, r.q50 - r.have);
      const days = (n) => (r.perDay > 0 ? Math.ceil(n * 160 / r.perDay) : Infinity);
      const when = (n) => (!n ? T('уже хватает') : r.perDay > 0 ? T('≈{d} дн. — к {date}', { d: days(n), date: dLong(Date.now() + days(n) * 864e5) }) : T('укажите доход в день'));
      const tz = s && s.tz != null ? +s.tz : 1;
      const shift = (t, isStart) => (isStart && new Date(t).getUTCHours() === 2 ? t : t + (1 - tz) * 3600e3);
      const now = Date.now();
      const bans = cal && cal.banners ? cal.banners.filter((b) => b.kind === 'char' && shift(b.end) > now).map((b) => ({ ...b, s: shift(b.start, true), e: shift(b.end) })).sort((a, b) => a.e - b.e).slice(0, 4) : [];
      const banRows = bans.map((b) => { const days2 = Math.max(0, (b.e - now) / 864e5), got = r.have + Math.floor(days2 * r.perDay / 160), ch = at(r.c, got); return `<div class="w-pb"><span class="ic">${b.five[0] && b.five[0].icon ? `<img src="${esc(b.five[0].icon)}" alt="" onerror="this.remove()">` : ''}</span><div><b data-noi18n>${esc(b.five.map((x) => x.name).join(', ') || '—')}</b><small>${b.s > now ? T('с {a} по {b}', { a: dLong(b.s), b: dLong(b.e) }) : T('до {b}', { b: dLong(b.e) })}</small></div><em>${T('к концу ≈{n} пр.', { n: got })}</em><i class="${ch >= 0.9 ? 'w-good' : ch >= 0.5 ? 'w-mid' : 'w-bad'}">${Math.round(ch * 100)}%</i></div>`; }).join('');
      res = `<div class="w-pr"><div class="w-pr-big ${r.chance >= 0.9 ? 'w-good' : r.chance >= 0.5 ? 'w-mid' : 'w-bad'}"><b>${Math.round(r.chance * 100)}%</b><span>${T('шанс получить всё уже сейчас')}</span><small>${T('у вас {n} прыжков', { n: num(r.have) })}</small></div>
        <div class="w-lk-s"><div><span>${T('в среднем нужно')}</span><b>${num(Math.round(r.mean))}</b><small>≈${num(Math.round(r.mean) * 160)} ${T('нефрита')}</small></div>
        <div><span>${T('чтобы шанс был 50%')}</span><b>${num(r.q50)}</b><small>${lack50 ? T('не хватает {n}', { n: lack50 }) + ' · ' + when(lack50) : T('уже хватает')}</small></div>
        <div><span>${T('чтобы шанс был 90%')}</span><b>${num(r.q90)}</b><small>${lack90 ? T('не хватает {n}', { n: lack90 }) + ' · ' + when(lack90) : T('уже хватает')}</small></div>
        <div><span>${T('в худшем случае')}</span><b>${num(r.d.length - 1)}</b><small>${T('100% — по гаранту')}</small></div></div></div>
        ${cdfSvg(r)}
        ${banRows ? `<div class="w-pbs"><small>${T('Хватит ли к баннерам (с учётом дохода)')}</small>${banRows}</div>` : ''}`;
    }
    return `<div class="card glass w-plan"><div class="ch"><div class="st-ic gold"><svg viewBox="0 0 24 24"><path d="M5 10h14v9H5zM8 10V7a4 4 0 0 1 8 0v3"/></svg></div><div><b>${T('Копилка: хватит ли на персонажа')}</b><small>${T('Считает шанс по вашему счётчику и гаранту — сколько прыжков нужно и когда накопите')}</small></div></div>
      <div class="w-pf">
        <label><span>${T('Персонаж')}</span><select class="hx-in" id="wpC">${cOpts}</select></label>
        <label><span>${T('Его конус')}</span><select class="hx-in" id="wpL">${lOpts}</select></label>
        <label><span>${T('Звёздный нефрит')}</span>${inp('wpJ', P.jade, '0', 120)}</label>
        <label><span>${T('Особые проездные')}</span>${inp('wpPs', P.pass, '0', 90)}</label>
        <label><span>${T('Звёздный свет')}</span>${inp('wpSt', P.star, '0', 90)}</label>
        <label><span>${T('Нефрита в день')}</span>${inp('wpD', P.day, '220', 90)}</label>
        <label class="w-ck"><input type="checkbox" id="wpSp" ${P.sp ? 'checked' : ''}><span>${T('Пропуск снабжения (+90 в день)')}</span></label>
      </div>
      <div class="w-pf w-pf2">
        <label><span>${T('Счётчик персонажа')}</span>${inp('wpPc', r.pc.pity, '0', 70)}</label><label class="w-ck"><input type="checkbox" id="wpGc" ${r.pc.guar ? 'checked' : ''}><span>${T('гарант')}</span></label>
        <label><span>${T('Счётчик конуса')}</span>${inp('wpPl', r.pl.pity, '0', 70)}</label><label class="w-ck"><input type="checkbox" id="wpGl" ${r.pl.guar ? 'checked' : ''}><span>${T('гарант')}</span></label>
        ${P.pity != null || P.pityL != null ? `<button class="btn sm" id="wpReset">${T('Взять из истории')}</button>` : `<small class="hx-muted">${s ? T('счётчик и гарант — из вашей истории') : T('загрузите историю — счётчик подставится сам')}</small>`}
      </div>
      ${res}
      <p class="hx-note">${T('Без доната в среднем выходит ≈220 нефрита в день вместе с событиями и новыми локациями. 160 нефрита = 1 прыжок, 20 звёздного света = 1 проездной.')}</p></div>`;
  }

  // ---------- вся история ----------
  function histView(s) {
    if (!hist) return `<div class="card glass"><p class="hx-muted"><span class="hx-spin"></span></p></div>`;
    const q = hq.trim().toLowerCase();
    const rows = hist.filter((x) => (!hy || String(x.y) === hy) && (!hr || String(x.r) === hr || (hr === '4' && x.r >= 4)) && (!q || (x.n.toLowerCase().includes(q) || nm(x).toLowerCase().includes(q)) || x.t.includes(q)));
    const types = [...new Set(hist.map((x) => x.y))];
    const list = rows.slice(0, hlim).map((x) => `<div class="r${x.r}"><span class="w-hd">${ft(x.t)}</span><span class="w-hs">${'★'.repeat(x.r)}</span><span class="w-hn">${x.r >= 4 ? `<img src="${img(x)}" alt="" loading="lazy">` : ''}${esc(nm(x))}${x.l ? ` <i class="wf-l">50/50</i>` : ''}</span><span class="w-hb">${T(SHORT[x.y] || '')}</span><span class="w-hp">${x.p ? T('№ {n}', { n: x.p }) : ''}</span></div>`).join('');
    return `<div class="card glass"><div class="hx-row w-hf"><input class="hx-in" id="whQ" placeholder="${T('Поиск: имя или дата (2024-05)')}" value="${esc(hq)}" style="width:240px">
      <select class="hx-in" id="whY"><option value="">${T('Все баннеры')}</option>${types.map((y) => `<option value="${y}" ${hy === String(y) ? 'selected' : ''}>${T(NAMES[y])}</option>`).join('')}</select>
      <div class="seg" id="whR">${[['', 'Все'], ['5', '5★'], ['4', '4★ и 5★']].map(([k, n]) => `<button data-r="${k}" class="${hr === k ? 'on' : ''}">${T(n)}</button>`).join('')}</div>
      <small class="hx-muted">${T('найдено: {n}', { n: num(rows.length) })}</small></div>
      <div class="wr-l w-hl">${list || `<p class="hx-muted">${T('Ничего не найдено')}</p>`}</div>
      ${rows.length > hlim ? `<div class="ca"><button class="btn" id="whMore">${T('Показать ещё ({n})', { n: num(Math.min(300, rows.length - hlim)) })}</button></div>` : ''}
      <p class="hx-note">${T('«№» — на каком прыжке после прошлой звезды той же редкости она выпала. Время — как в игре (время сервера).')}</p></div>`;
  }

  // ---------- траты ----------
  function spentView(s) {
    const bs = s.banners.filter((b) => b.total);
    const tot = bs.map((b) => `<div><span>${T(SHORT[b.type])}</span><b>${num(b.total)}</b><small>≈${num(b.total * 160)} ${T('нефрита')}</small></div>`).join('');
    // по месяцам (последние 18)
    const mon = new Map();
    if (hist) for (const x of hist) { const k = x.t.slice(0, 7); const m = mon.get(k) || { n: 0, f: 0 }; m.n++; if (x.r === 5) m.f++; mon.set(k, m); }
    const months = [...mon.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-18);
    let chart = '';
    if (months.length) {
      const W = 760, H = 150, B = 22, mx = Math.max(...months.map((m) => m[1].n)), bw = Math.min(30, (W - 20) / months.length - 6), gap = months.length > 1 ? (W - 20 - bw * months.length) / (months.length - 1) : 0;
      chart = `<svg class="w-ch" viewBox="0 0 ${W} ${H}">${months.map(([k, m], i) => { const X = 10 + i * (bw + gap), h = (m.n / mx) * (H - B - 18), Y = H - B - h; return `<rect class="mo" x="${X.toFixed(1)}" y="${Y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" data-tip="${esc(k.slice(5) + '.' + k.slice(0, 4) + ': ' + T('прыжков: {n}', { n: m.n }) + ' · ≈' + num(m.n * 160) + ' ' + T('нефрита') + (m.f ? ' · 5★: ' + m.f : ''))}"/>${m.f ? `<text class="gold" x="${(X + bw / 2).toFixed(1)}" y="${(Y - 4).toFixed(1)}" text-anchor="middle">★${m.f > 1 ? m.f : ''}</text>` : ''}<text x="${(X + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${k.slice(5)}.${k.slice(2, 4)}</text>`; }).join('')}</svg>`;
    }
    const groups = [];
    for (const b of bs) if (b.type !== 2) for (const g of b.spent || []) groups.push({ ...g, type: b.type });
    groups.sort((a, b) => (a.to < b.to ? 1 : -1));
    const rows = groups.slice(0, 40).map((g) => `<div class="w-sp"><div><b>${T(SHORT[g.type])}</b><small>${ft(g.from, true)} — ${ft(g.to, true)}</small></div><div class="w-sp-f">${g.five.map((f) => `<span class="ic" data-tip="${esc(nm(f) + (f.lost ? ' · ' + T('проигрыш 50/50') : ''))}"><img src="${img(f)}" alt="" loading="lazy"></span>`).join('') || `<small class="hx-muted">${T('без 5★')}</small>`}</div><em>${T(pl(g.n, '{n} прыжок', '{n} прыжка', '{n} прыжков', '{n} warp', '{n} warps'), { n: num(g.n) })}</em><i>≈${num(g.n * 160)} ${T('нефрита')}</i></div>`).join('');
    return `<div class="card glass"><div class="ch"><div><b>${T('Сколько потрачено')}</b><small>${T('Всего ≈{j} звёздного нефрита — это {n} прыжков', { j: num(s.jade), n: num(s.total) })}</small></div></div><div class="w-lk-s">${tot}</div>${chart ? `<div class="w-mo"><small>${T('Прыжки по месяцам')}</small>${chart}</div>` : ''}</div>
      <div class="card glass"><div class="wb-h"><b>${T('По баннерам')}</b><small>${T('новые сверху')}</small></div><div class="w-sps">${rows || `<p class="hx-muted">${T('Пока нет прыжков на событийных баннерах')}</p>`}</div>
      <p class="hx-note">${T('Каждый прыжок считается как 160 нефрита, даже если он был за проездной.')}</p></div>`;
  }

  function render() {
    const root = $('p-warps'); if (!root || !st) return;
    const s = st.summary;
    if (s && (view === 'hist' || view === 'spent') && (!hist || histUid !== s.uid)) loadHist(s.uid);
    let body;
    if (view === 'plan') body = planView(s);
    else if (!s) body = view === 'ban' ? howHtml() : needData();
    else body = view === 'luck' ? luckView(s) : view === 'hist' ? histView(s) : view === 'spent' ? spentView(s) : banView(s);
    const ae = document.activeElement, fid = ae && root.contains(ae) && ae.id, sel = fid && ae.selectionStart;
    root.innerHTML = headHtml(s) + body;
    if (fid && $(fid)) { const e = $(fid); e.focus(); try { if (sel != null && e.setSelectionRange) e.setSelectionRange(sel, sel); } catch (x) { /* */ } }
    bind();
  }
  async function loadHist(uid) { histUid = uid; hist = null; try { hist = await api.invoke('warps:history', uid); } catch (e) { hist = []; } render(); }

  async function doUpdate(url) {
    if (busy) return; busy = true; err = ''; prog = ''; render();
    const off = api.on('warps-progress', (p) => { if (!p) return; prog = `${T(NAMES[p.type] || '')} — ${num(p.count)}`; const b = $('wUpd'); if (b) b.innerHTML = `<span class="hx-spin"></span> ${esc(prog)}`; });
    let r;
    try { r = await api.invoke('warps:update', url ? { url } : {}); } catch (e) { r = { ok: false, error: 'server' }; }
    off(); busy = false;
    if (r.state) st = r.state;
    hist = null; histUid = '';
    if (r.ok) { showUrl = false; urlVal = ''; toast(r.added ? T('Готово! Новых прыжков: {n}', { n: num(r.added) }) : T('Готово! Новых прыжков нет')); } else err = r.error || 'server';
    render();
  }
  function toast(t, bad) { const el = $('toast'); if (!el) return; el.textContent = t; el.classList.toggle('bad', !!bad); el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3400); }
  let rt = 0; const later = () => { clearTimeout(rt); rt = setTimeout(render, 250); };
  function bind() {
    const u = $('wUpd'); if (u) u.onclick = () => doUpdate();
    const ub = $('wUrlB'); if (ub) ub.onclick = () => { showUrl = !showUrl; render(); const i = $('wUrl'); if (i) i.focus(); };
    const ug = $('wUrlGo'); if (ug) ug.onclick = () => { const v = ($('wUrl').value || '').trim(); urlVal = v; if (v) doUpdate(v); };
    const ui = $('wUrl'); if (ui) ui.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); ug.click(); } };
    const im = $('wImp'); if (im) im.onclick = async () => { const r = await api.invoke('warps:import'); if (r.canceled) return; if (r.state) st = r.state; hist = null; err = r.ok ? '' : (r.error || 'file'); if (r.ok) toast(T('Загружено прыжков: {n}', { n: num(r.added) })); render(); };
    const ex = $('wExp'); if (ex) ex.onclick = async () => { const r = await api.invoke('warps:export'); if (r.ok) toast(T('Сохранено — этот файл открывают и другие программы (формат UIGF)')); };
    const acc = $('wAcc'); if (acc) acc.onclick = async (e) => { const b = e.target.closest('[data-uid]'); if (!b) return; st = await api.invoke('warps:pick', b.dataset.uid); hist = null; delAsk = false; naming = false; P.pity = null; P.pityL = null; saveP(); render(); };
    const nb = $('wNameB'); if (nb) nb.onclick = () => { naming = true; render(); const i = $('wName'); if (i) i.focus(); };
    const nok = $('wNameOk'), nin = $('wName');
    const doName = async () => { st = await api.invoke('warps:rename', { uid: st.summary.uid, name: nin.value }); naming = false; render(); };
    if (nok) nok.onclick = doName; if (nin) nin.onkeydown = (e) => { if (e.key === 'Enter') doName(); if (e.key === 'Escape') { naming = false; render(); } };
    const del = $('wDel'); if (del) del.onclick = async () => { if (!delAsk) { delAsk = true; render(); setTimeout(() => { if (delAsk) { delAsk = false; render(); } }, 5000); return; } delAsk = false; st = await api.invoke('warps:remove', st.summary.uid); hist = null; toast(T('История этого аккаунта удалена')); render(); };
    const vw = $('wView'); if (vw) vw.onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; view = b.dataset.v; localStorage.setItem('hsro-wview', view); render(); };
    // копилка
    const sv = (id, k, f) => { const el = $(id); if (el) el[el.tagName === 'SELECT' || el.type === 'checkbox' ? 'onchange' : 'oninput'] = () => { P[k] = el.type === 'checkbox' ? el.checked : f ? f(el.value) : el.value; saveP(); el.tagName === 'SELECT' || el.type === 'checkbox' ? render() : later(); }; };
    sv('wpC', 'c', (v) => +v); sv('wpL', 'l', (v) => +v); sv('wpJ', 'jade'); sv('wpPs', 'pass'); sv('wpSt', 'star'); sv('wpD', 'day'); sv('wpSp', 'sp');
    const own = (id, k, g) => { const el = $(id); if (!el) return; el[el.type === 'checkbox' ? 'onchange' : 'oninput'] = () => { const r = planCalc(st.summary); if (P.pity == null) { P.pity = r.pc.pity; P.guar = r.pc.guar; } if (P.pityL == null) { P.pityL = r.pl.pity; P.guarL = r.pl.guar; } P[k] = el.type === 'checkbox' ? el.checked : Math.max(0, Math.min(g, +el.value || 0)); saveP(); el.type === 'checkbox' ? render() : later(); }; };
    own('wpPc', 'pity', 89); own('wpGc', 'guar'); own('wpPl', 'pityL', 79); own('wpGl', 'guarL');
    const rs = $('wpReset'); if (rs) rs.onclick = () => { P.pity = null; P.pityL = null; P.guar = null; P.guarL = null; saveP(); render(); };
    // история
    const q = $('whQ'); if (q) q.oninput = () => { hq = q.value; hlim = 150; later(); };
    const y = $('whY'); if (y) y.onchange = () => { hy = y.value; hlim = 150; render(); };
    const rr = $('whR'); if (rr) rr.onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; hr = b.dataset.r; hlim = 150; render(); };
    const mo = $('whMore'); if (mo) mo.onclick = () => { hlim += 300; render(); };
  }
  async function load() {
    try { st = await api.invoke('warps:state'); } catch (e) { st = { accounts: [], summary: null }; }
    render();
    if (!NM) api.invoke('hsr:names').then((m) => { if (m && !NM) { NM = m; render(); } }).catch(() => {});
    if (cal === null) { cal = false; api.invoke('today:calendar').then((c) => { cal = c && typeof c === 'object' ? c : false; if (view === 'plan') render(); }).catch(() => {}); }
  }
  document.addEventListener('click', (e) => { const n = e.target.closest && e.target.closest('.nav[data-page="warps"]'); if (n) setTimeout(load, 0); });
  // картинки, которых нет в пакете данных, — просто прячем
  document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.closest && t.closest('#p-warps')) t.style.visibility = 'hidden'; }, true);
  window.HSRWarps = { load, render };
})();
