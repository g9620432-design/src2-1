/* HSR Chest Overlay — оценка реликвии с экрана (бета).
   Снимок экрана → правая часть (панель реликвии) → распознавание текста (Tesseract, офлайн, rus+eng) →
   комплект, тип, уровень, основная и доп. характеристики → оценка движком HSR Optimizer → карточка. */
(function () {
  'use strict';
  const api = window.api;
  const T = window.T || ((s) => s);
  const I = window.I18N || { lang: 'ru', pick: (o) => (o && (o.ru || o.en)) || '' };
  const L = () => (I.lang === 'en' ? 'en' : 'ru');
  const P = (o) => (o && typeof o === 'object' ? o[L()] || o.ru || o.en || '' : o || '');
  const BASE = new URL('vendor/ocr/', location.href).href;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let meta = null, owned = null, worker = null, workerP = null, busy = false, last = null;

  // ---------- словари для распознавания ----------
  // одинаковые на вид кириллица и латиница сводятся к одной букве (OCR путает «НР» и «HP»)
  const LAT = { а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i' };
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-zа-яё0-9%]+/g, '').replace(/[авеёкмнорстухі]/g, (c) => LAT[c]);
  const STAT_NAMES = {
    'HP': ['HP', 'ОЗ', 'Здоровье'], 'ATK': ['Сила атаки', 'Атака', 'ATK'], 'DEF': ['Защита', 'DEF'], 'SPD': ['Скорость', 'SPD'],
    'CRIT Rate': ['Шанс крит. попадания', 'Шанс крит попадания', 'Крит. шанс', 'Шанс крита', 'CRIT Rate'],
    'CRIT DMG': ['Крит. урон', 'Критический урон', 'Крит урон', 'CRIT DMG'],
    'Effect Hit Rate': ['Шанс попадания эффектов', 'Шанс эффектов', 'Effect Hit Rate'],
    'Effect RES': ['Сопротивление эффектам', 'Сопр. эффектам', 'Effect RES'],
    'Break Effect': ['Эффект пробития', 'Эффект разрушения', 'Break Effect'],
    'Energy Regeneration Rate': ['Скорость восстановления энергии', 'Восстановление энергии', 'Восст. энергии', 'Energy Regeneration Rate'],
    'Outgoing Healing Boost': ['Бонус лечения', 'Бонус исцеления', 'Исходящее исцеление', 'Outgoing Healing Boost'],
    'Physical DMG Boost': ['Бонус физического урона', 'Physical DMG Boost'], 'Fire DMG Boost': ['Бонус огненного урона', 'Fire DMG Boost'],
    'Ice DMG Boost': ['Бонус ледяного урона', 'Ice DMG Boost'], 'Lightning DMG Boost': ['Бонус электрического урона', 'Lightning DMG Boost'],
    'Wind DMG Boost': ['Бонус ветряного урона', 'Wind DMG Boost'], 'Quantum DMG Boost': ['Бонус квантового урона', 'Quantum DMG Boost'],
    'Imaginary DMG Boost': ['Бонус мнимого урона', 'Imaginary DMG Boost'],
  };
  const PART_NAMES = {
    Head: ['Голова', 'Head'], Hands: ['Руки', 'Hands'], Body: ['Тело', 'Туловище', 'Body'], Feet: ['Ноги', 'Feet'],
    PlanarSphere: ['Планарная сфера', 'Planar Sphere'], LinkRope: ['Соединительная веревка', 'Связующая веревка', 'Соединительный канат', 'Link Rope'],
  };
  const PARTN = { Head: ['Голова', 'Head'], Hands: ['Руки', 'Hands'], Body: ['Тело', 'Body'], Feet: ['Ноги', 'Feet'], PlanarSphere: ['Сфера', 'Planar Sphere'], LinkRope: ['Канат', 'Link Rope'] };
  const PCT_ONLY = new Set(['CRIT Rate', 'CRIT DMG', 'Effect Hit Rate', 'Effect RES', 'Break Effect', 'Energy Regeneration Rate', 'Outgoing Healing Boost', 'Physical DMG Boost', 'Fire DMG Boost', 'Ice DMG Boost', 'Lightning DMG Boost', 'Wind DMG Boost', 'Quantum DMG Boost', 'Imaginary DMG Boost']);
  const MAINS = {
    Head: ['HP'], Hands: ['ATK'], Body: ['HP%', 'ATK%', 'DEF%', 'CRIT Rate', 'CRIT DMG', 'Outgoing Healing Boost', 'Effect Hit Rate'],
    Feet: ['HP%', 'ATK%', 'DEF%', 'SPD'], PlanarSphere: ['HP%', 'ATK%', 'DEF%', 'Physical DMG Boost', 'Fire DMG Boost', 'Ice DMG Boost', 'Lightning DMG Boost', 'Wind DMG Boost', 'Quantum DMG Boost', 'Imaginary DMG Boost'],
    LinkRope: ['HP%', 'ATK%', 'DEF%', 'Break Effect', 'Energy Regeneration Rate'],
  };
  // основная характеристика 5★: значение на +0 и прибавка за уровень (у 4★ — 80% от этого)
  const MAIN5 = { 'HP': [112.896, 39.5136], 'ATK': [56.448, 19.7568], 'HP%': [6.912, 2.4192], 'ATK%': [6.912, 2.4192], 'DEF%': [8.64, 3.024], 'CRIT Rate': [5.184, 1.8144], 'CRIT DMG': [10.368, 3.6288], 'Outgoing Healing Boost': [5.5296, 1.9354], 'Effect Hit Rate': [6.912, 2.4192], 'SPD': [4.032, 1.4], 'Break Effect': [10.368, 3.6288], 'Energy Regeneration Rate': [3.1104, 1.0886] };
  const ELEM5 = [6.2208, 2.1773];

  function lev(a, b) {
    if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
    let prev = new Array(b.length + 1); for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  const sim = (a, b) => { if (!a || !b) return 0; return 1 - lev(a, b) / Math.max(a.length, b.length); };
  function bestOf(text, table, min) {
    const t = norm(text); if (t.length < 2) return null;
    let best = null;
    for (const [k, names] of Object.entries(table)) for (const n of names) { const s = sim(t, norm(n)); if (!best || s > best.s) best = { k, s }; }
    return best && best.s >= (min || 0.72) ? best : null;
  }

  // ---------- строки из распознанных слов ----------
  function rowsFrom(data) {
    const words = [];
    const walk = (o) => { if (!o) return; if (Array.isArray(o)) { o.forEach(walk); return; } if (o.words) o.words.forEach((w) => { if (w.text && w.text.trim() && w.confidence > 20) words.push(w); }); else { walk(o.paragraphs); walk(o.lines); } };
    walk(data.blocks || []);
    if (!words.length && data.words) data.words.forEach((w) => words.push(w));
    words.sort((a, b) => (a.bbox.y0 + a.bbox.y1) - (b.bbox.y0 + b.bbox.y1));
    const rows = [];
    for (const w of words) {
      const cy = (w.bbox.y0 + w.bbox.y1) / 2, h = w.bbox.y1 - w.bbox.y0;
      const r = rows.find((x) => Math.abs(x.cy - cy) < Math.max(h, x.h) * 0.55);
      if (r) { r.w.push(w); r.cy = (r.cy * (r.w.length - 1) + cy) / r.w.length; r.h = Math.max(r.h, h); } else rows.push({ cy, h, w: [w] });
    }
    for (const r of rows) {
      r.w.sort((a, b) => a.bbox.x0 - b.bbox.x0);
      // разрыв по горизонтали делит строку на «левую» и «правую» части (название — значение)
      const parts = [[r.w[0]]];
      for (let i = 1; i < r.w.length; i++) { const gap = r.w[i].bbox.x0 - r.w[i - 1].bbox.x1; if (gap > r.h * 3.2) parts.push([]); parts[parts.length - 1].push(r.w[i]); }
      r.parts = parts.map((p) => ({ text: p.map((w) => w.text).join(' '), x0: p[0].bbox.x0, x1: p[p.length - 1].bbox.x1 }));
      r.text = r.parts.map((p) => p.text).join('   ');
    }
    rows.sort((a, b) => a.cy - b.cy);
    return rows;
  }

  // ---------- разбор реликвии ----------
  function setTable() {
    const t = {};
    for (const s of Object.values(meta.sets)) t[s.key] = [s.n.ru, s.n.en].filter(Boolean);
    return t;
  }
  function parseValue(s) {
    const m = String(s).replace(/[Оо]/g, '0').replace(/[lI|]/g, '1').match(/(\d{1,4}(?:[.,]\d{1,3})?)\s*(%?)\s*$/);
    if (!m) return null;
    return { v: parseFloat(m[1].replace(',', '.')), pct: !!m[2] || /[.,]/.test(m[1]), dec: /[.,]/.test(m[1]) };
  }
  function statLine(row) {
    // «Название ... значение»: значение — в конце строки
    const txt = row.text.replace(/\s+/g, ' ').trim();
    const m = txt.match(/^(.*?)[\s:]*\+?\s*(\d{1,4}(?:[.,]\d{1,3})?\s*%?)\s*$/);
    if (!m || !m[1]) return null;
    const name = m[1].replace(/^[^A-Za-zА-Яа-яЁё]+/, '');
    const st = bestOf(name, STAT_NAMES, 0.74);
    if (!st) return null;
    const val = parseValue(m[2]); if (!val || !(val.v > 0)) return null;
    let stat = st.k;
    if (stat === 'HP' || stat === 'ATK' || stat === 'DEF') { if (val.pct) stat += '%'; }
    else if (stat === 'SPD' && /%/.test(m[2])) stat = 'SPD%';
    return { stat, value: val.v, s: st.s, cy: row.cy };
  }
  function guessGrade(main, lvl) {
    if (lvl > 12) return 5;
    const t = MAIN5[main.stat] || (/DMG Boost/.test(main.stat) ? ELEM5 : null);
    if (!t) return 5;
    const v5 = t[0] + t[1] * lvl, v4 = v5 * 0.8;
    return Math.abs(main.value - v4) < Math.abs(main.value - v5) ? 4 : 5;
  }
  function parse(rows) {
    const stats = []; let level = null, part = null, set = null, levelCy = -1;
    const sets = setTable();
    for (const r of rows) {
      const sl = statLine(r);
      if (sl) { if (stats.length < 5) stats.push(sl); continue; }
      if (!stats.length) {
        const lm = r.text.match(/(?:^|\s)\+\s?(\d{1,2})(?!\d)/); if (lm && +lm[1] <= 15) { level = +lm[1]; levelCy = r.cy; }
        if (!part) for (const p of r.parts) { const b = bestOf(p.text, PART_NAMES, 0.8); if (b) { part = b.k; break; } }
      }
    }
    // комплект: ищем по отдельным строкам и по парам соседних строк (длинные названия переносятся)
    let best = null;
    for (let i = 0; i < rows.length; i++) {
      const cands = [rows[i].text, ...rows[i].parts.map((p) => p.text)];
      if (i + 1 < rows.length) cands.push(rows[i].text + ' ' + rows[i + 1].text);
      for (const c of cands) {
        const t = norm(c.replace(/\(\d\)|\d\s*(?:шт|pc)\.?/gi, '')); if (t.length < 6) continue;
        for (const [k, names] of Object.entries(sets)) for (const n of names) {
          const nn = norm(n); if (Math.abs(nn.length - t.length) > nn.length * 0.45) continue;
          const s = sim(t, nn); if (!best || s > best.s) best = { k, s };
        }
      }
    }
    if (best && best.s >= 0.78) set = best.k;
    if (!stats.length) return { ok: false, reason: 'nostats', rows };
    const main = stats[0], subs = stats.slice(1);
    const isOrn = set ? !!(Object.values(meta.sets).find((s) => s.key === set) || {}).orn : null;
    // тип по основной характеристике, если надпись не распознана
    let parts = Object.keys(MAINS).filter((p) => MAINS[p].includes(main.stat));
    if (isOrn != null) parts = parts.filter((p) => ((p === 'PlanarSphere' || p === 'LinkRope') === isOrn));
    if (!part || !parts.includes(part)) part = parts.length === 1 ? parts[0] : (parts.includes(part) ? part : null);
    if (level == null) level = 15;
    const grade = guessGrade(main, level);
    return {
      ok: !!(set && part), set, part, parts, level, grade, rows,
      relic: { set, part, grade, enhance: level, main: { stat: main.stat, value: main.value }, substats: subs.map((x) => ({ stat: x.stat, value: x.value })), verified: false },
    };
  }

  // ---------- распознавание ----------
  function loadScript(src) { return new Promise((res, rej) => { if (window.Tesseract) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(s); }); }
  async function getWorker(onProg) {
    if (worker) return worker;
    if (workerP) return workerP;
    workerP = (async () => {
      await loadScript(BASE + 'tesseract.min.js');
      const w = await window.Tesseract.createWorker(['rus', 'eng'], 1, {
        workerPath: BASE + 'worker.min.js', corePath: BASE + 'tesseract-core-simd-lstm.wasm.js', langPath: BASE.replace(/\/$/, ''),
        workerBlobURL: false, gzip: true, cacheMethod: 'none', logger: (m) => { if (onProg) onProg(m); },
      });
      await w.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1', user_defined_dpi: '300' });
      worker = w; return w;
    })();
    try { return await workerP; } finally { workerP = null; }
  }
  async function loadImage(src) { const im = new Image(); im.src = src; await im.decode(); return im; }
  // правая часть экрана, увеличенная и инвертированная (тёмный текст на светлом — так OCR точнее)
  function prepare(im, region) {
    const W = im.naturalWidth, H = im.naturalHeight;
    const r = region || (() => { const w = Math.min(W * 0.46, H * 0.82); return { x: W - w, y: H * 0.06, w, h: H * 0.9 }; })();
    const scale = Math.max(1, Math.min(2, 1500 / r.h));
    const c = document.createElement('canvas'); c.width = Math.round(r.w * scale); c.height = Math.round(r.h * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(im, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const l = Math.max(p[i], p[i + 1], p[i + 2]); // золотой и белый текст одинаково светлые
      const v = 255 - Math.min(255, Math.max(0, (l - 70) * 1.6));
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    ctx.putImageData(d, 0, 0);
    return c;
  }
  async function recognize(src, onProg) {
    const w = await getWorker(onProg);
    const im = await loadImage(src);
    const c = prepare(im);
    const t0 = performance.now();
    const r = await w.recognize(c, {}, { blocks: true, text: true });
    return { rows: rowsFrom(r.data), text: r.data.text, ms: Math.round(performance.now() - t0) };
  }

  // ---------- оценка ----------
  async function ensureMeta() {
    if (!meta) meta = await api.invoke('hsr:meta');
    if (!meta) throw new Error('nometa');
    if (!owned) { try { const p = await api.invoke('hsr:profile'); const inv = await api.invoke('hsr:inventory'); owned = [...new Set([...((p && p.chars) || []).map((c) => c.id), ...((inv && inv.chars) || []).map((c) => c.id)])]; } catch (e) { owned = []; } }
  }
  const visible = (id) => { const c = meta.chars[id]; return c && !c.old && !c.un; };
  async function score(relic) {
    const chars = owned && owned.length ? owned : Object.keys(meta.chars).filter(visible);
    const r = await api.invoke('hsr:call', 'scoreRelics', { relics: [relic], chars, top: 3 });
    return r && r[0];
  }
  function verdict(r, s) {
    const best = s && s.top && s.top[0];
    if (!best || r.grade < 5) return ['v-fodder', T('В корм')];
    if (r.enhance >= 15) return best.pct >= 40 ? ['v-keep', T('Оставить')] : best.pct >= 25 ? ['v-maybe', T('Средне')] : ['v-fodder', T('В корм')];
    return best.avg >= 40 ? ['v-keep', T('Качать')] : (best.best >= 45 && best.avg >= 25) ? ['v-maybe', T('Попробовать')] : ['v-fodder', T('В корм')];
  }

  // ---------- карточка ----------
  const isPct = (k) => k !== 'SPD' && k !== 'HP' && k !== 'ATK' && k !== 'DEF';
  const fmt = (k, v) => (isPct(k) ? (+v).toFixed(1) + '%' : (k === 'SPD' ? (+v).toFixed(1) : String(Math.round(v))));
  const statname = (k) => { const s = meta && meta.i18n.stats[k]; return s ? (L() === 'en' ? s.en : s.ru) : k; };
  const cname = (id) => { const c = meta.chars[id]; if (!c) return id; return P(/^80\d\d/.test(id) ? c.ln : c.n); };
  const setInfo = (key) => { for (const [id, s] of Object.entries(meta.sets)) if (s.key === key) return { id, s }; return null; };
  function el() {
    let d = document.getElementById('relicScan');
    if (!d) { d = document.createElement('div'); d.id = 'relicScan'; d.className = 'rs-card hidden'; document.getElementById('app').appendChild(d); }
    return d;
  }
  function show(html) { const d = el(); d.innerHTML = `<button class="rs-x" data-a="close" title="${esc(T('Закрыть'))}">×</button>` + html; d.classList.remove('hidden'); }
  function hide() { el().classList.add('hidden'); }
  function cls(p) { return p >= 60 ? 's-ss' : p >= 50 ? 's-s' : p >= 40 ? 's-a' : p >= 25 ? 's-b' : 's-c'; }
  function renderResult(res, sc) {
    const r = res.relic; const si = setInfo(r.set);
    const best = sc && sc.top && sc.top[0];
    const w = best && meta.chars[best.c] ? meta.chars[best.c].w || {} : {};
    const v = verdict(r, sc);
    const tops = sc && sc.top && sc.top.length ? sc.top.map((x) => `<div class="rs-who"><img src="app://hsr/img/c/${esc(x.c)}.webp" alt=""><span>${esc(cname(x.c))}${r.enhance < 15 ? `<small>${T('потенциал')} ${Math.round(x.avg)}%</small>` : ''}</span><b class="${cls(x.pct)}">${Math.round(x.pct)}%</b></div>`).join('') : `<div class="rs-dim">${T('Не подходит никому')}</div>`;
    const partBtns = res.parts && res.parts.length > 1 ? `<div class="rs-parts">${res.parts.map((p) => `<button class="${p === r.part ? 'on' : ''}" data-part="${p}">${esc(PARTN[p][L() === 'en' ? 1 : 0])}</button>`).join('')}</div>` : '';
    show(`<div class="rs-h">${si ? `<img src="app://hsr/img/set/${si.id}.webp" alt="">` : ''}<div><b>${esc(si ? P(si.s.n) : r.set)}</b><small>${esc(PARTN[r.part] ? PARTN[r.part][L() === 'en' ? 1 : 0] : '?')} · ${'★'.repeat(r.grade)} · +${r.enhance}</small></div>${v ? `<span class="rs-v ${v[0]}">${v[1]}</span>` : ''}</div>
      ${partBtns}
      <div class="rs-main"><span>${esc(statname(r.main.stat))}</span><span>${fmt(r.main.stat, r.main.value)}</span></div>
      <div class="rs-subs">${r.substats.map((x) => `<span class="${w[x.stat] > 0 ? 'g' : ''}">${esc(statname(x.stat))}</span><b>${fmt(x.stat, x.value)}</b>`).join('') || `<span class="rs-dim">${T('Доп. характеристики не распознаны')}</span>`}</div>
      <div class="rs-top"><div class="rs-lbl">${owned && owned.length ? T('Лучше всего подходит (из ваших героев)') : T('Лучше всего подходит')}</div>${tops}</div>
      <div class="rs-btns"><button class="btn small primary" data-a="save">${T('Сохранить в «Реликвии»')}</button><button class="btn small" data-a="again">${T('Сканировать снова')}</button></div>
      <div class="rs-note">${T('Бета: проверьте, что характеристики распознаны верно.')}</div>`);
  }
  function renderFail(res) {
    const raw = (res && res.rows ? res.rows.map((r) => r.text).join('\n') : '').slice(0, 1200);
    show(`<div class="rs-h"><div><b>${T('Реликвия не распознана')}</b><small>${T('Откройте реликвию в инвентаре или в экипировке героя так, чтобы её характеристики были видны в правой части экрана, и повторите.')}</small></div></div>
      ${raw ? `<details class="rs-raw"><summary>${T('Что удалось прочитать')}</summary><pre data-noi18n>${esc(raw)}</pre></details>` : ''}
      <div class="rs-btns"><button class="btn small primary" data-a="again">${T('Сканировать снова')}</button></div>`);
  }
  el().addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || !last) { if (b && b.dataset.a === 'close') hide(); return; }
    if (b.dataset.a === 'close') return hide();
    if (b.dataset.a === 'again') return scan();
    if (b.dataset.part) { last.res.relic.part = b.dataset.part; last.res.ok = true; last.sc = await score(last.res.relic); return renderResult(last.res, last.sc); }
    if (b.dataset.a === 'save') {
      b.disabled = true;
      try { const r = await api.invoke('hsr:addRelics', [last.res.relic]); b.textContent = r && r.added ? T('Сохранено') : T('Уже есть в списке'); } catch (er) { b.disabled = false; }
    }
  });

  async function analyzeImage(src, onProg) {
    await ensureMeta();
    const o = await recognize(src, onProg);
    const res = parse(o.rows);
    res.ms = o.ms; res.text = o.text;
    let sc = null;
    if (res.relic && res.set && res.part) { try { sc = await score(res.relic); } catch (e) { sc = null; } }
    return { res, sc };
  }
  async function scan(src) {
    if (busy) return; busy = true;
    try {
      const first = !worker;
      show(`<div class="rs-h"><div><b><span class="rs-spin"></span>${first ? T('Готовим распознавание…') : T('Читаем реликвию с экрана…')}</b><small>${first ? T('Первый запуск — несколько секунд, дальше быстрее.') : ''}</small></div></div>`);
      if (!src) {
        const shot = await api.invoke('capture:screenshot', null);
        src = shot && shot.dataUrl; if (!src) throw new Error('noshot');
      }
      const { res, sc } = await analyzeImage(src);
      last = { res, sc };
      if (res.relic && res.set && (res.part || (res.parts && res.parts.length))) { if (!res.part) res.relic.part = res.parts[0]; renderResult(res, sc || (res.part ? null : await score(res.relic))); } else renderFail(res);
    } catch (e) {
      console.error('[relic-scan]', e);
      show(`<div class="rs-h"><div><b>${T('Не получилось оценить реликвию')}</b><small>${esc(e && e.message === 'nometa' ? T('Данные персонажей ещё не загружены — откройте лаунчер, раздел «Персонажи».') : T('Попробуйте ещё раз.'))}</small></div></div>`);
    } finally { busy = false; }
  }
  api.on('hsr-data', () => { owned = null; });
  api.on('hsr-updated', () => { meta = null; });
  window.RelicScan = { scan, analyzeImage, parse, rowsFrom, hide };
})();
