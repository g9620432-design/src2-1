/* HSR Chest Overlay — интерфейс карты */
(async function () {
  'use strict';
  const api = window.api;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const ICONS = {
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
    follow: '<path d="M3 11l18-8-8 18-2-8-8-2z"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    pointer: '<path d="M4 4l7 17 2.5-7.5L21 11z"/><path d="M14 14l6 6"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    route: '<circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/><path d="M7 19h8.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H17" stroke-dasharray="3 2.5"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  };
  const svg = (n) => `<svg viewBox="0 0 24 24">${ICONS[n]}</svg>`;

  const CDN = 'app://cdn/';
  const HOYO = 'app://hoyo/';
  // адрес картинки: CDN сайта и HoYoLAB — через локальный кэш программы
  function imgUrl(u) {
    u = String(u || '');
    if (/^https:\/\/game-cdn\.appsample\.com\//.test(u)) return CDN + u.replace(/^https:\/\/game-cdn\.appsample\.com\//, '');
    if (/^https:\/\/(act-webstatic|act)\.hoyoverse\.com\//.test(u)) return HOYO + u.replace(/^https:\/\//, '');
    return u;
  }
  const LEVEL_GROUPS = [
    { level: 6, title: 'Собираемое' },
    { level: 5, title: 'Места и объекты' },
    { level: 0, title: 'Противники и боссы' },
  ];
  const HOTKEY_LABELS = {
    toggleVisible: 'Показать / скрыть оверлей',
    toggleClickThrough: 'Клики сквозь окно (в игру)',
    markNearest: 'Отметить ближайшее как «Собрано»',
    undo: 'Отменить последнюю отметку',
    toggleTracking: 'Отслеживание позиции вкл/выкл',
    toggleFollow: 'Карта следует за персонажем',
    toggleCompact: 'Компактный режим',
    detectMap: 'Определить локацию',
    opacityUp: 'Непрозрачность +',
    opacityDown: 'Непрозрачность −',
    toggleRoute: 'Маршрут по сундукам вкл/выкл',
    toggleRadar: 'Радар у мини-карты вкл/выкл',
    toggleHud: 'Подсказки у мини-карты вкл/выкл',
    openSummary: 'Прогресс исследования',
    quickFilter: 'Быстрый фильтр',
    markLater: 'Отложить ближайшую метку',
    openPortal: 'Войти в ближайший 2D-уровень / вернуться назад',
    scanRelic: 'Оценить реликвию на экране',
    toggleMini: 'Мини-окно в углу экрана вкл/выкл',
  };
  // виды сундуков (rawType → вид); неизвестные определяются по названию
  const TIER_OF_RAW = { o659: 1, o665: 1, o17: 1, o669: 1, o666: 2, o660: 2, o670: 2, o19: 2, o667: 3, o661: 3, o671: 3, o20: 3 };
  const TIERS = [null,
    { n: 1, name: 'Обычные', one: 'Обычный сундук', color: '#c9d1de' },
    { n: 2, name: 'Ценные', one: 'Ценный сундук', color: '#6fb6ff' },
    { n: 3, name: 'Роскошные', one: 'Роскошный сундук', color: '#ffc94d' }];
  const PRESETS = [
    { id: 'all', name: 'Всё', title: 'Показать все типы меток, включая противников' },
    { id: 'chests', name: 'Сундуки', title: 'Только сундуки (и ваши метки)' },
    { id: 'collect', name: 'Собираемое', title: 'Сундуки, материалы для чтения, пузыри памяти, головоломки и прочее собираемое' },
    { id: 'poi', name: 'Места', title: 'Пространственные якоря, магазины, NPC и другие места и объекты' },
    { id: 'mine', name: 'Мой набор', title: 'Ваш сохранённый набор фильтров' },
  ];

  const S = {
    settings: null, meta: null, found: {}, data: null,
    markers: [], byMid: new Map(), markerById: new Map(), mapById: new Map(), typeLevel: {},
    cur: { mid: null, sid: null, map: null, overlay: null },
    shown: [], undo: [], player: null, panel: null, hotkeyErrors: {}, gameFocused: false,
    trackStatus: 'off', trackExtra: {}, lastAuto: 0, nearest: null,
    later: {}, notes: {}, custom: [], badImg: new Set(), route: null, lastOkAt: 0, autoMap: null, confirm: null,
  };

  // ---------- инициализация ----------
  const init = await api.invoke('init');
  S.settings = init.settings;
  S.meta = init.meta;
  S.zoom = init.zoom || null; // масштаб мини-карты по картам (по скриншотам игроков)
  function applyTheme() { try { window.HSRThemes && HSRThemes.apply(S.settings.theme); } catch (e) { console.error(e); } document.documentElement.classList.toggle('lite', !!S.settings.lite); }
  applyTheme();
  const P0 = init.progress || {};
  S.found = { ...(P0.found || {}) };
  S.later = { ...(P0.later || {}) };
  S.notes = { ...(P0.notes || {}) };
  S.custom = Array.isArray(P0.custom) ? P0.custom.map(c => ({ ...c })) : [];
  S.progRev = P0.rev || 0;
  S.hotkeyErrors = init.hotkeyErrors || {};
  S.gameFocused = !!init.meta.gameFocused;
  applyData(init.data);

  if (!S.settings.hiddenTypes) {
    const h = {};
    for (const [t, lv] of Object.entries(S.typeLevel)) if (lv === 0) h[t] = true;
    S.settings.hiddenTypes = h;
    api.invoke('settings:set', { hiddenTypes: h });
  }

  function applyData(data) {
    S.data = data;
    const H = data.markers.headers;
    const ix = (n) => H.indexOf(n);
    const I = { id: ix('id'), type: ix('type'), raw: ix('rawType'), mid: ix('mid'), sid: ix('sid'), level: ix('level'), lng: ix('lng'), lat: ix('lat') };
    S.markers = data.markers.data.map(r => ({
      id: String(r[I.id]), type: r[I.type], raw: r[I.raw] || r[I.type], mid: r[I.mid], sid: r[I.sid],
      level: Number(r[I.level]) || 0, lng: Number(r[I.lng]), lat: Number(r[I.lat]), layer: null,
    }));
    S.byMid = new Map();
    S.markerById = new Map();
    S.typeLevel = {};
    for (const m of S.markers) {
      if (!S.byMid.has(m.mid)) S.byMid.set(m.mid, []);
      S.byMid.get(m.mid).push(m);
      S.markerById.set(m.id, m);
      S.typeLevel[m.type] = Math.max(S.typeLevel[m.type] == null ? -1 : S.typeLevel[m.type], m.level);
    }
    S.mapById = new Map(data.maps.maps.map(m => [m.mid, m]));
    // переходы во вложенные карты (2D-уровни, сны, особые помещения)
    S.portalById = new Map(); S.portalsByMid = new Map(); S.subsOf = new Map(); S.entryOf = new Map();
    S.extraIcons = {};
    for (const [t, v] of Object.entries((data.portals && data.portals.types) || {})) if (v && v.icon) S.extraIcons[t] = imgUrl(v.icon);
    for (const p of (data.portals && data.portals.list) || []) {
      const id = String(p.id);
      if (!S.markerById.has(id) || !S.mapById.has(p.to)) continue;
      const q = { ...p, id };
      S.portalById.set(id, q);
      if (!S.portalsByMid.has(q.mid)) S.portalsByMid.set(q.mid, []);
      S.portalsByMid.get(q.mid).push(q);
      if (!S.entryOf.has(q.to)) S.entryOf.set(q.to, q);
    }
    for (const mp of data.maps.maps) {
      if (!mp.sub || mp.sub.parent == null) continue;
      if (!S.subsOf.has(mp.sub.parent)) S.subsOf.set(mp.sub.parent, []);
      S.subsOf.get(mp.sub.parent).push(mp);
    }
    S.typeLevel.custom = 6;
    for (const c of S.custom) indexCustom(c);
  }

  // свои метки живут рядом с метками сайта (тип custom), чтобы работали фильтры, поиск, маршрут и отметки
  function customMarker(c) {
    return { id: c.id, type: 'custom', raw: 'custom', mid: Number(c.mid), sid: c.sid, level: 6, lng: Number(c.lng), lat: Number(c.lat), layer: null, custom: c };
  }
  function indexCustom(c) {
    const m = customMarker(c);
    S.markers.push(m);
    if (!S.byMid.has(m.mid)) S.byMid.set(m.mid, []);
    S.byMid.get(m.mid).push(m);
    S.markerById.set(m.id, m);
    return m;
  }
  function unindexCustom(id) {
    const m = S.markerById.get(id);
    if (!m) return;
    S.markerById.delete(id);
    S.markers = S.markers.filter(x => x !== m);
    const l = S.byMid.get(m.mid);
    if (l) S.byMid.set(m.mid, l.filter(x => x !== m));
  }

  // ---------- имена и иконки ----------
  const UIL = (window.I18N && I18N.lang) === 'en' ? 'en' : 'ru', UIA = UIL === 'en' ? 'ru' : 'en';
  const N = () => S.data.names || { ru: {}, en: {} };
  const TYPE_OVERRIDE = { o17: 'Сундуки (все виды)', custom: 'Мои метки' };
  function tName(t) { return (TYPE_OVERRIDE[t] && (window.T ? T(TYPE_OVERRIDE[t]) : TYPE_OVERRIDE[t])) || N()[UIL][t] || N()[UIA][t] || t; }
  function tierOf(m) {
    if (!m || m.type !== 'o17') return 0;
    if (TIER_OF_RAW[m.raw]) return TIER_OF_RAW[m.raw];
    const en = N().en[m.raw] || '';
    return /precious/i.test(en) ? 3 : /bountiful/i.test(en) ? 2 : 1;
  }
  function mTitle(m) {
    if (m.custom) return m.custom.title || 'Моя метка';
    return m.type === 'o17' ? (N()[UIL][m.raw] || N()[UIA][m.raw] || TIERS[tierOf(m)].one) : tName(m.type);
  }
  function mSub(m) {
    if (m.custom || m.type === 'o17' || m.raw === m.type) return '';
    const n = N()[UIL][m.raw] || N()[UIA][m.raw];
    return n && n !== tName(m.type) ? n : '';
  }
  const CUSTOM_ICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M32 62C22 48 6 38 6 24a26 26 0 0 1 52 0c0 14-16 24-26 38z" fill="#f4f6fb"/><circle cx="32" cy="25" r="20" fill="#7a5cff"/><path d="M32 13l3.6 7.6 8.3 1-6.1 5.7 1.6 8.2L32 31.5l-7.4 4 1.6-8.2-6.1-5.7 8.3-1z" fill="#fff"/></svg>');
  const CUSTOM_ICON_ROUND = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#7a5cff" stroke="#f4f6fb" stroke-width="4"/><path d="M32 16l4.4 9.3 10.2 1.2-7.5 7 2 10.1L32 38.6l-9.1 5 2-10.1-7.5-7 10.2-1.2z" fill="#fff"/></svg>');
  const NOPIN = { o24: 1, o48: 1 };
  const LG = { o1: 1, o17: 1, o41: 1, o54: 1, o50: 1 };
  const pinStyle = () => S.settings.iconStyle !== 'round';
  // варианты картинки по порядку: как на сайте (пин по rawType) → пин типа → обычная иконка
  function iconChain(m, pin) {
    if (m.custom) return [pin ? CUSTOM_ICON : CUSTOM_ICON_ROUND];
    const u = (n) => `${CDN}sr/markers-v3/${n}.png`;
    const t = m.type, r = m.raw || m.type;
    let list;
    if (pin && !NOPIN[t]) list = r !== t ? [u(r + '-pin'), u(t + '-pin'), u(r), u(t)] : [u(t + '-pin'), u(t)];
    else list = r !== t && t === 'o17' ? [u(r), u(t)] : [u(t)];
    if (S.extraIcons && S.extraIcons[t]) list.push(S.extraIcons[t]);
    const ok = list.filter(x => !S.badImg.has(x));
    return ok.length ? ok : [list[list.length - 1]];
  }
  function imgTag(m, pin, extra) {
    const c = iconChain(m, pin);
    return `<img src="${c[0]}"${c.length > 1 ? ` data-fb="${c.slice(1).join('|')}"` : ''} draggable="false" alt=""${extra || ''}>`;
  }
  function iconFor(m) { return iconChain(m, false)[0]; }
  function typeIcon(t) { return t === 'custom' ? CUSTOM_ICON_ROUND : (S.extraIcons && S.extraIcons[t] && S.badImg.has(`${CDN}sr/markers-v3/${t}.png`)) ? S.extraIcons[t] : `${CDN}sr/markers-v3/${t}.png`; }
  function mapName(mp) { return mp ? (mp.name[UIL] || mp.name[UIA]) : ''; }
  // для вложенной карты — с названием локации, из которой в неё попадают
  function mapFullName(mp) { if (!mp) return ''; const par = mp.sub && S.mapById.get(mp.sub.parent); return par ? `${mapName(mp)} · ${mapName(par)}` : mapName(mp); }
  const KIND_NAME = { jump: 'Двухмерный прыжок', dream: 'Мир грёз', room: 'Особое помещение', switch: 'Особая зона', zone: 'Особая зона' };
  function worldName(wid) { const w = S.data.maps.worlds[wid]; return w ? (w[UIL] || w[UIA]) : 'Мир ' + wid; }
  function accLabel(a) { return a ? a.replace(/CommandOrControl/g, 'Ctrl').replace(/\+/g, '+') : '—'; }

  // запасная иконка, если картинки нет
  document.addEventListener('error', (e) => {
    const el = e.target;
    if (!el || el.tagName !== 'IMG') return;
    const bad = el.getAttribute('src');
    if (bad && bad.startsWith(CDN)) S.badImg.add(bad);
    const fb = (el.dataset.fb || '').split('|').filter(Boolean);
    if (fb.length) { el.dataset.fb = fb.slice(1).join('|'); el.src = fb[0]; return; }
    const mk = el.closest('.mk');
    if (mk) mk.classList.add('noimg');
    else el.style.visibility = 'hidden';
  }, true);

  // ---------- состояние «найдено» ----------
  const isFound = (id) => !!S.found[id];
  const isLater = (id) => !!S.later[id];
  const progressObj = () => ({ found: S.found, later: S.later, notes: S.notes, custom: S.custom });
  let progT = null;
  // 2.1: сохраняем вместе с версией, которую видели; если в main есть больше (синхронизация) — берём объединённое
  function saveProgressNow() {
    clearTimeout(progT); progT = null;
    return api.invoke('progress:save', { ...progressObj(), rev: S.progRev }).then((r) => {
      if (r && r.rev) S.progRev = r.rev;
      if (r && r.progress) applyProgress(r.progress, { quiet: true });
    }, () => {});
  }
  function saveProgressSoon() { clearTimeout(progT); progT = setTimeout(saveProgressNow, 300); }
  window.addEventListener('beforeunload', () => { clearTimeout(progT); api.invoke('progress:save', { ...progressObj(), rev: S.progRev }); });
  api.on('sync-progress', (p) => {
    if (!p || (p.rev && p.rev < S.progRev)) return;
    if (progT) { saveProgressNow(); return; } // есть несохранённые отметки — сначала сохраняем их, main объединит
    applyProgress(p, { quiet: true });
    if (p.added > 0) toast(TT('Синхронизация: добавлено отметок с другого компьютера — {n}', { n: p.added }), { kind: 'good', timeout: 4000 });
    else if (p.removed > 0) toast(TT('Синхронизация: прогресс обновлён с другого компьютера'), { timeout: 3500 });
  });
  function afterProgressChange(ids) {
    if (!ids || ids.length > 15 || clustersOn()) renderMarkersSoon();
    else for (const id of ids) refreshMarker(id);
    renderProgress(); renderFloors(); refreshPanelSoon(); saveProgressSoon(); updateNearest(); routeChanged(); radarSoon();
    if (S.cur.map && S.cur.map.sub) renderSubBar();
    S.chipPortal = null;
    if (ids) checkCompleted(ids); else initDoneMaps();
    cleanupCheck();
  }

  function setLater(m, val) {
    const v = typeof val === 'boolean' ? val : !isLater(m.id);
    if (v) { S.later[m.id] = Date.now(); if (isFound(m.id)) delete S.found[m.id]; } else delete S.later[m.id];
    afterProgressChange([m.id]);
    toast(v ? '⏸ Отложено: ' + mTitle(m) : 'Больше не отложено: ' + mTitle(m));
  }
  function setNote(m, text) {
    const t = String(text || '').trim().slice(0, 2000);
    if (t) S.notes[m.id] = t; else delete S.notes[m.id];
    afterProgressChange([m.id]);
  }
  function newCustomId() { return 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function addCustom(ll, title, note) {
    const mp = S.cur.map;
    const c = { id: newCustomId(), mid: mp.mid, sid: mp.overlays.length > 1 ? S.cur.sid : null, lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6), title: String(title || '').trim().slice(0, 120) || 'Моя метка', note: '' };
    S.custom.push(c);
    const m = indexCustom(c);
    if (note) S.notes[c.id] = String(note).trim().slice(0, 2000);
    if (typeHidden('custom')) { const h = { ...S.settings.hiddenTypes }; delete h.custom; S.settings.hiddenTypes = h; saveSettings({ hiddenTypes: h }); }
    afterProgressChange(null);
    toast('Метка добавлена: ' + c.title, { kind: 'good' });
    return m;
  }
  function editCustom(m, title) {
    if (!m.custom) return;
    m.custom.title = String(title || '').trim().slice(0, 120) || 'Моя метка';
    afterProgressChange([m.id]);
  }
  function deleteCustom(m) {
    if (!m.custom) return;
    if (m.layer) markerLayer.removeLayer(m.layer);
    S.custom = S.custom.filter(c => c.id !== m.id);
    delete S.found[m.id]; delete S.later[m.id]; delete S.notes[m.id];
    unindexCustom(m.id);
    afterProgressChange(null);
    toast('Метка удалена');
  }

  function setFound(ids, val, opts) {
    const o = opts || {};
    const prev = {};
    let changed = 0;
    for (const id of ids) {
      const was = isFound(id);
      if (was === val) continue;
      prev[id] = was;
      if (val) { S.found[id] = Date.now(); delete S.later[id]; } else delete S.found[id];
      changed++;
    }
    if (!changed) return 0;
    if (o.record !== false) { S.undo.push(prev); if (S.undo.length > 200) S.undo.shift(); }
    afterProgressChange(Object.keys(prev));
    if (o.toast) toast(o.toast, { undo: o.record !== false, kind: val ? 'good' : '' });
    if (o.sound) ding(val);
    return changed;
  }

  function undo() {
    const prev = S.undo.pop();
    if (!prev) { toast('Нечего отменять'); return; }
    let n = 0;
    for (const [id, was] of Object.entries(prev)) {
      if (was) S.found[id] = S.found[id] || Date.now(); else delete S.found[id];
      n++;
    }
    afterProgressChange(Object.keys(prev));
    toast(n === 1 ? 'Отменено' : `Отменено отметок: ${n}`);
  }

  // ---------- звук ----------
  let actx = null;
  function ding(up) {
    if (!S.settings.autoMark.sound) return;
    try {
      actx = actx || new AudioContext();
      const t = actx.currentTime;
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(up ? 880 : 520, t);
      o.frequency.exponentialRampToValueAtTime(up ? 1480 : 330, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(actx.destination);
      o.start(t); o.stop(t + 0.32);
    } catch (e) { /* ignore */ }
  }

  // ---------- тосты и модальные окна ----------
  function toast(text, opts) {
    const o = opts || {};
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast' + (o.kind ? ' ' + o.kind : '');
    el.innerHTML = `<span>${esc(text)}</span>`;
    if (o.undo) {
      const b = document.createElement('button');
      b.className = 'btn'; b.textContent = 'Отменить';
      b.onclick = () => { undo(); el.remove(); };
      el.appendChild(b);
    }
    if (o.action) {
      const b = document.createElement('button');
      b.className = 'btn'; b.textContent = o.action.label;
      b.onclick = () => { el.remove(); o.action.fn(); };
      el.appendChild(b);
    }
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), o.timeout || (o.undo ? 5000 : 2600));
    return el;
  }

  function modal(html, onMount) {
    const m = $('#modal');
    m.innerHTML = `<div class="mbox">${html}</div>`;
    m.classList.remove('hidden');
    const close = () => { m.classList.add('hidden'); m.innerHTML = ''; };
    m.onclick = (e) => { if (e.target === m) close(); };
    if (onMount) onMount($('.mbox', m), close);
    return close;
  }
  // окно упало и восстановилось — можно ли отправить автору анонимный отчёт
  function crashAsk() {
    modal(`<h3>Окно программы закрылось с ошибкой</h3><p>Программа уже восстановилась сама. Отправить автору анонимный отчёт? В нём только версия программы и Windows и место ошибки — без ключа, ника и файлов.</p>
      <div class="btns"><button class="btn" data-a="never">Не отправлять</button><button class="btn" data-a="once">Отправить сейчас</button><button class="btn primary" data-a="always">Отправлять всегда</button></div>`, (box, close) => {
      box.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; api.invoke('crash:answer', b.dataset.a).catch(() => {}); close(); });
    });
  }
  function confirmBox(title, text, okText, danger) {
    return new Promise((resolve) => {
      modal(`<h3>${esc(title)}</h3><p>${text}</p><div class="btns"><button class="btn" data-a="no">Отмена</button><button class="btn ${danger ? 'danger' : 'primary'}" data-a="yes">${esc(okText || 'OK')}</button></div>`, (box, close) => {
        box.querySelector('[data-a=no]').onclick = () => { close(); resolve(false); };
        box.querySelector('[data-a=yes]').onclick = () => { close(); resolve(true); };
      });
    });
  }

  // ---------- настройки ----------
  function deepAssign(dst, src) {
    for (const [k, v] of Object.entries(src)) {
      if (v && typeof v === 'object' && !Array.isArray(v) && dst[k] && typeof dst[k] === 'object') deepAssign(dst[k], v);
      else dst[k] = v;
    }
  }
  async function saveSettings(patch) {
    deepAssign(S.settings, patch);
    const r = await api.invoke('settings:set', patch);
    S.hotkeyErrors = r.hotkeyErrors || {};
    return r;
  }
  let pendingPatch = {}; let patchT = null;
  function saveSettingsSoon(patch) {
    deepAssign(S.settings, patch);
    deepAssign(pendingPatch, JSON.parse(JSON.stringify(patch)));
    clearTimeout(patchT);
    patchT = setTimeout(() => { const p = pendingPatch; pendingPatch = {}; api.invoke('settings:set', p); }, 600);
  }

  // ---------- карта Leaflet ----------
  const map = L.map('map', {
    crs: L.CRS.Simple, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 100, minZoom: 6, maxZoom: 13.5,
    zoomControl: false, attributionControl: false, boxZoom: false, keyboard: false, doubleClickZoom: true, inertia: true,
  });
  const markerLayer = L.layerGroup().addTo(map);
  map.on('popupopen', () => $('#mapwrap').classList.add('pp-open'));
  map.on('popupclose', () => $('#mapwrap').classList.remove('pp-open'));
  const playerLayer = L.layerGroup().addTo(map);
  let overlayLayer = null;
  let playerMarker = null, playerCircle = null, nearestLine = null;

  // Ручная подстройка: сдвиг изображения карты (в пикселях изображения). Метки остаются на месте,
  // а позиция игрока пересчитывается через те же сдвинутые границы.
  function ovOffset(o) { const v = (S.settings.mapOffsets || {})[o.id]; return v && (v.dx || v.dy) ? v : { dx: 0, dy: 0 }; }
  function ovGeom(o) {
    const [W, H] = o.size.split('x').map(Number);
    const b = o.bounds, off = ovOffset(o);
    const ux = (b.east - b.west) / W, uy = (b.north - b.south) / H;
    return { W, H, ux, uy, north: b.north - off.dy * uy, south: b.south - off.dy * uy, west: b.west + off.dx * ux, east: b.east + off.dx * ux };
  }
  function overlayBounds(o) { const g = ovGeom(o); return L.latLngBounds([g.south, g.west], [g.north, g.east]); }
  function pxToLatLng(o, x, y) { const g = ovGeom(o); return L.latLng(g.north - y * g.uy, g.west + x * g.ux); }
  function latLngToPx(o, lat, lng) { const g = ovGeom(o); return { x: (lng - g.west) / g.ux, y: (g.north - lat) / g.uy }; }
  function unitsPerPx(o) { const [W] = o.size.split('x').map(Number); return (o.bounds.east - o.bounds.west) / W; }

  // размер иконок зависит от масштаба карты (CSS-переменная --zs, масштабирование от точки привязки)
  function applyOutline() { const el = document.getElementById('map'); if (el) el.classList.toggle('hc', !!S.settings.iconOutline); }
  function zoomScale(z) { return S.settings.iconZoomScale === false ? 1 : clamp(Math.pow(2, (z - 10.5) * 0.25), 0.62, 1.25); }
  function applyZoomScale(z) { map.getContainer().style.setProperty('--zs', zoomScale(z == null ? map.getZoom() : z).toFixed(3)); }
  map.on('zoomanim', (e) => applyZoomScale(e.zoom));
  map.on('zoomend', () => {
    applyZoomScale();
    if (S.settings.cluster && (S.lastClustered || map.getZoom() < S.settings.clusterZoom)) renderMarkers();
    routeLabels();
  });
  // правый клик по пустому месту карты — своя метка
  map.on('contextmenu', (e) => {
    if (!S.cur.map) return;
    const el = document.createElement('div');
    el.innerHTML = `<div class="pp-actions"><button class="btn primary" data-a="add">＋ Поставить свою метку</button></div>`;
    const pop = L.popup({ className: 'pp', offset: [0, 0], closeButton: false, autoPan: false }).setLatLng(e.latlng).setContent(el).openOn(map);
    el.querySelector('[data-a=add]').onclick = () => { map.closePopup(pop); customDialog(null, e.latlng); };
  });

  function saveView() {
    if (!S.cur.mid) return;
    const c = map.getCenter();
    S.settings.views[S.cur.mid] = { c: [+c.lat.toFixed(5), +c.lng.toFixed(5)], z: map.getZoom() };
    saveSettingsSoon({ views: { [S.cur.mid]: S.settings.views[S.cur.mid] } });
  }
  map.on('moveend zoomend', () => { saveView(); updateNearest(); });
  map.on('dragstart', () => {
    if (S.settings.tracking.follow && tracker.running && S.player) {
      saveSettingsSoon({ tracking: { follow: false } });
      updateButtons();
      toast('Следование за игроком выключено (кнопка ➤ или Ctrl+Shift+L)');
    }
  });

  function selectMap(mid, opts) {
    const o = opts || {};
    const mp = S.mapById.get(Number(mid)) || S.mapById.get(50) || S.data.maps.maps[0];
    if (S.cur.mid && S.cur.mid !== mp.mid) saveView();
    const prevMid = S.cur.mid;
    S.cur.mid = mp.mid; S.cur.map = mp;
    let sid = o.sid != null ? o.sid : (S.settings.lastMid === mp.mid ? S.settings.lastSid : null);
    if (!mp.overlays.some(x => x.id === sid)) sid = mp.overlays.some(x => x.id === mp.pre) ? mp.pre : mp.overlays[0].id;
    S.cur.sid = sid;
    S.cur.overlay = mp.overlays.find(x => x.id === sid);
    renderOverlay();
    if (prevMid !== mp.mid || !o.keepView) {
      const v = S.settings.views[mp.mid];
      const b = overlayBounds(S.cur.overlay);
      map.setMaxBounds(b.pad(0.6));
      if (v && v.c && !mp.sub) map.setView(v.c, v.z, { animate: false });
      else map.fitBounds(mp.sub ? b : contentBounds(mp, b), { padding: [10, 10], animate: false, maxZoom: 11.5 });
    }
    if (prevMid !== mp.mid) { S.player = null; clearPlayer(); }
    renderMarkers(); renderFloors(); renderProgress(); updateTitle(); renderSubBar();
    saveSettingsSoon({ lastMid: mp.mid, lastSid: sid });
    if (mp.sub) {
      // во вложенной карте мини-карта игры другая — отслеживание продолжает следить за основной локацией
      if (tracker.running && !S.subTrackHint && !o.subAuto) { S.subTrackHint = true; toast('Внутри 2D-уровня точка персонажа не показывается — отмечайте предметы правым кликом по значку', { timeout: 6500 }); }
      if (!S.trackMid && S.mapById.get(mp.sub.parent)) trackMap(S.mapById.get(mp.sub.parent));
      // вход «по-настоящему» (позиция пропала) — по выходу из уровня карта вернётся сама
      S.subAuto = !!o.subAuto || !!(tracker.running && !trackOk(2500));
      S.subLost = false;
    } else {
      // просмотр другой карты, пока персонаж уверенно найден на своей, не сбивает слежение
      const browse = !o.auto && tracker.running && S.trackMid && S.trackMid !== mp.mid && trackOk(4000);
      S.browse = !!browse;
      if (!browse) trackMap(mp, sid, o.seed);
    }
    updateBackChip();
    if (S.panel === 'maps') closePanel();
    else refreshPanelSoon();
    applyZoomScale();
    cleanupCheck();
    routeChanged(); radarSoon(); refreshPop();
  }

  // карта, на которой отслеживается персонаж (может отличаться от просматриваемой)
  function floorInfo(mp) { return mp.overlays.map(x => { const [w, h] = x.size.split('x').map(Number); return { id: x.id, url: imgUrl(x.img), img: x.img, w, h }; }); }
  function trackMap(mp, sid, seed) {
    if (S.trackMid !== mp.mid) S.goodS = 0;
    S.trackMid = mp.mid; S.mainMid = mp.mid;
    const ms = mapScaleFor(mp.mid);
    tracker.setConfig({ mapK: ms.k, scaleMode: ms.mode });
    tracker.setMap(String(mp.mid), floorInfo(mp), sid, seed);
  }
  function trackOk(ms) { return !!(tracker.running && S.lastOkAt && performance.now() - S.lastOkAt < (ms || 2500)); }
  // подсказка «Вернуться к персонажу», пока смотрите другую карту
  function updateBackChip() {
    const el = $('#backChip');
    if (!el) return;
    const tm = S.mapById.get(S.trackMid);
    const show = !!(S.browse && tracker.running && tm && S.trackMid !== S.cur.mid && !(S.cur.map && S.cur.map.sub));
    if (!show) { el.classList.add('hidden'); return; }
    el.innerHTML = `<span>Персонаж — <b>${esc(mapName(tm))}</b></span><button class="btn small primary">Вернуться</button>`;
    el.querySelector('button').onclick = () => backToPlayer();
    el.classList.remove('hidden');
  }
  function backToPlayer() {
    if (!S.trackMid || S.trackMid === S.cur.mid) return false;
    selectMap(S.trackMid, { auto: true });
    if (S.player) map.setView([S.player.lat, S.player.lng], map.getZoom(), { animate: false });
    return true;
  }

  // ---------- вход во вложенную карту и возврат ----------
  function enterSub(mid, portal, auto) {
    const mp = S.mapById.get(Number(mid));
    if (!mp) return;
    const from = S.cur.map && S.cur.map !== mp ? { mid: S.cur.mid, sid: S.cur.sid } : S.subFrom;
    S.subFrom = portal ? { mid: portal.mid, sid: portal.sid, portal: portal.id } : from;
    const sid = portal && portal.to === mp.mid ? portal.toSid : undefined;
    selectMap(mp.mid, { sid, subAuto: !!auto });
  }
  function subBack() {
    const mp = S.cur.map;
    if (!mp || !mp.sub) return false;
    const f = S.subFrom;
    const target = (f && S.mapById.get(f.mid)) ? f : { mid: mp.sub.parent };
    const pm = S.mapById.get(target.mid);
    if (!pm) return false;
    selectMap(pm.mid, { sid: target.sid, auto: pm.mid === S.trackMid });
    // подсветить переход, через который входили
    const pid = f && f.portal ? f.portal : (S.entryOf.get(mp.mid) || {}).id;
    const pmk = pid && S.markerById.get(pid);
    if (pmk && pmk.mid === pm.mid) setTimeout(() => { if (pmk.layer) flashMarker(pmk); else pingAt([pmk.lat, pmk.lng]); }, 120);
    S.subFrom = null;
    return true;
  }
  function renderSubBar() {
    const bar = $('#nestbar');
    if (!bar) return;
    const mp = S.cur.map;
    if (!mp || !mp.sub) { bar.classList.add('hidden'); $('#app').classList.remove('in-sub'); return; }
    $('#app').classList.add('in-sub');
    const back = S.subFrom && S.mapById.get(S.subFrom.mid) || S.mapById.get(mp.sub.parent);
    const st = subStats(mp.mid, false);
    const alt = mp.sub.alt && S.mapById.get(mp.sub.alt);
    const phase = (x) => { const v = x.sub && x.sub.phase; return v ? v[0].toUpperCase() + v.slice(1) : ''; };
    bar.innerHTML = `<button class="sb-back" id="sbBack" title="Вернуться (${esc(accLabel(S.settings.hotkeys.openPortal) || 'Backspace')})"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg><span>${esc(back ? mapName(back) : 'Назад')}</span></button>
      <span class="sb-kind">${esc(KIND_NAME[mp.sub.kind] || 'Вложенная карта')}</span>
      ${alt ? `<span class="sb-alt"><button class="cur">${esc(phase(mp) || 'Этот')}</button><button data-alt="${alt.mid}">${esc(phase(alt) || 'Другой')}</button></span>` : ''}
      <span class="sb-sp"></span>
      ${st.total ? `<span class="sb-prog ${st.left ? '' : 'done'}" title="Собрано в этой карте">${st.left ? `${st.found}/${st.total}` : '✓ ' + st.total}</span>` : '<span class="sb-prog empty">нет предметов</span>'}`;
    $('#sbBack', bar).onclick = () => subBack();
    $$('[data-alt]', bar).forEach(b => { b.onclick = () => selectMap(Number(b.dataset.alt)); });
    bar.classList.remove('hidden');
  }
  // переход рядом с игроком (или с центром карты)
  function nearPortal(maxPx) {
    const list = S.portalsByMid.get(S.cur.mid) || [];
    if (!list.length) return null;
    const useP = tracker.running && playerFresh(2500) && S.player;
    const ref = useP ? L.latLng(S.player.lat, S.player.lng) : map.getCenter();
    let best = null, bd = Infinity;
    for (const p of list) {
      const m = S.markerById.get(p.id);
      if (!m || !onCurFloor(m)) continue;
      const d = useP ? Math.hypot(m.lat - ref.lat, m.lng - ref.lng) / unitsPerPx(S.cur.overlay) : map.latLngToContainerPoint(ref).distanceTo(map.latLngToContainerPoint([m.lat, m.lng]));
      if (d < bd) { bd = d; best = { p, m, d }; }
    }
    return best && bd <= (maxPx || (useP ? 70 : 90)) ? best : null;
  }
  function openPortalKey() {
    if (subBack()) return;
    const n = nearPortal(tracker.running && playerFresh(2500) ? 110 : 140);
    if (!n) { toast('Рядом нет входа в 2D-уровень или особое помещение'); return; }
    enterSub(n.p.to, n.p);
  }
  // подсказка «рядом вход» во время отслеживания
  function updatePortalChip() {
    const el = $('#portalChip');
    if (!el) return;
    let n = null;
    if (!S.cur.map.sub && tracker.running && S.player && playerFresh(2500)) n = nearPortal(70);
    const st = n && portalStats(n.p, false);
    if (!n || !st.left) { if (!el.classList.contains('hidden')) el.classList.add('hidden'); S.chipPortal = null; return; }
    if (S.chipPortal === n.p.id + ':' + st.left) return;
    S.chipPortal = n.p.id + ':' + st.left;
    el.innerHTML = `<img src="${typeIcon(n.m.type)}" alt=""><span><b>${esc(tName(n.m.type))}</b> рядом · внутри ${st.left} ${st.left % 10 === 1 && st.left % 100 !== 11 ? 'предмет' : (st.left % 10 >= 2 && st.left % 10 <= 4 && (st.left % 100 < 12 || st.left % 100 > 14)) ? 'предмета' : 'предметов'}</span><button class="btn small primary">Открыть${S.settings.hotkeys.openPortal ? ' · ' + esc(accLabel(S.settings.hotkeys.openPortal)) : ''}</button>`;
    el.querySelector('button').onclick = () => enterSub(n.p.to, n.p);
    el.classList.remove('hidden');
  }

  // Границы по меткам карты (изображение обычно сильно больше самой локации)
  function contentBounds(mp, fallback) {
    const list = S.byMid.get(mp.mid) || [];
    if (list.length < 2) return fallback;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const m of list) { a = Math.min(a, m.lat); b = Math.min(b, m.lng); c = Math.max(c, m.lat); d = Math.max(d, m.lng); }
    const pad = Math.max(c - a, d - b) * 0.12 + 0.01;
    return L.latLngBounds([a - pad, b - pad], [c + pad, d + pad]);
  }

  function setFloor(sid, fromTracker) {
    const mp = S.cur.map;
    if (!mp || !mp.overlays.some(x => x.id === sid) || sid === S.cur.sid) return;
    S.cur.sid = sid;
    S.cur.overlay = mp.overlays.find(x => x.id === sid);
    if (mp.sub) { const b = overlayBounds(S.cur.overlay); map.setMaxBounds(b.pad(0.6)); map.fitBounds(b, { padding: [10, 10], animate: false, maxZoom: 11.5 }); }
    renderOverlay(); renderMarkers(); renderFloors(); renderProgress(); updateTitle();
    saveSettingsSoon({ lastSid: sid });
    tracker.setFloor(sid);
    if (fromTracker) toast('Этаж: ' + floorLabel(S.cur.overlay, mp.overlays.indexOf(S.cur.overlay)));
    refreshPanelSoon();
    routeChanged(); radarSoon(); refreshPop();
  }

  function renderOverlay() {
    if (overlayLayer) map.removeLayer(overlayLayer);
    const o = S.cur.overlay;
    const url = imgUrl(o.img);
    const kind = S.cur.map && S.cur.map.sub ? ' sub-' + S.cur.map.sub.kind : '';
    overlayLayer = L.imageOverlay(url, overlayBounds(o), { className: 'mapimg' + kind, interactive: false }).addTo(map);
    overlayLayer.bringToBack();
  }

  function floorLabel(o, i) {
    if (o.label) {
      const l = o.label;
      if (/^\d+F$/i.test(l)) return 'Этаж ' + parseInt(l, 10);
      if (/^B\d+$/i.test(l)) return 'Этаж −' + l.slice(1);
      if (/^-\d+$/.test(l)) return 'Этаж ' + l.replace('-', '−');
      if (l === 'SM') return 'Диорама';
      return l;
    }
    return 'Этаж ' + (i + 1);
  }

  function onCurFloor(m) {
    const ov = S.cur.map.overlays;
    return ov.length < 2 || m.sid === S.cur.sid || !ov.some(o => o.id === m.sid);
  }
  const typeHidden = (t) => !!(S.settings.hiddenTypes && S.settings.hiddenTypes[t]);
  const tierHidden = (n) => !!(S.settings.hiddenTiers && S.settings.hiddenTiers[n]);
  // тип и вид сундука проходят фильтр (без учёта «только неотмеченные»)
  const visibleType = (m) => !typeHidden(m.type) && !(m.type === 'o17' && tierHidden(tierOf(m)));
  const markable = (m) => m.level >= 5;
  // ---------- вложенные карты: что внутри и сколько осталось ----------
  const PORTAL_TYPES = { o836: 1, o463: 1, o545: 1, o548: 1, o680: 1 };
  const NOT_ITEM = { o24: 1, o50: 1, o49: 1, o385: 1 };
  const portalOf = (m) => (m && S.portalById) ? S.portalById.get(m.id) : null;
  // «предмет» во вложенной карте: всё, что можно собрать или выполнить (сундуки, эфемеры, шерстяные товары, головоломки…)
  const subItem = (m) => markable(m) && !m.custom && !NOT_ITEM[m.type] && !PORTAL_TYPES[m.type] && !PORTAL_TYPES[m.raw];
  function subStats(mid, onlyVisible) {
    const st = { total: 0, found: 0, chests: 0, chestsFound: 0, left: 0, types: new Map() };
    for (const m of S.byMid.get(mid) || []) {
      if (!subItem(m)) continue;
      if (onlyVisible && !visibleType(m)) continue;
      const f = isFound(m.id);
      st.total++; if (f) st.found++; else st.left++;
      if (isChest(m)) { st.chests++; if (f) st.chestsFound++; }
      const k = isChest(m) ? 'o17' : m.type;
      const e = st.types.get(k) || { t: 0, f: 0 };
      e.t++; if (f) e.f++;
      st.types.set(k, e);
    }
    return st;
  }
  // вложенная карта вместе с вариантом «рассвет / вечная ночь»
  function subGroup(mid) { const mp = S.mapById.get(mid); const alt = mp && mp.sub && mp.sub.alt && S.mapById.get(mp.sub.alt); return alt ? [mid, alt.mid] : [mid]; }
  function portalStats(p, onlyVisible) {
    const st = { total: 0, found: 0, chests: 0, chestsFound: 0, left: 0, types: new Map() };
    for (const mid of subGroup(p.to)) {
      const x = subStats(mid, onlyVisible);
      st.total += x.total; st.found += x.found; st.left += x.left; st.chests += x.chests; st.chestsFound += x.chestsFound;
      for (const [k, v] of x.types) { const e = st.types.get(k) || { t: 0, f: 0 }; e.t += v.t; e.f += v.f; st.types.set(k, e); }
    }
    return st;
  }
  // переход виден, если внутри есть несобранное под текущий фильтр (даже если сам значок перехода скрыт фильтром)
  function portalVisible(m, p) {
    const st = portalStats(p, true);
    if (st.left > 0) return true;
    if (!visibleType(m)) return false;
    if (S.settings.hideFound && (isFound(m.id) || (st.total > 0 && st.left === 0))) return false;
    return true;
  }
  const passes = (m) => { const p = portalOf(m); if (p) return portalVisible(m, p); return visibleType(m) && !(S.settings.hideFound && isFound(m.id)); };

  function zIdx(m, f) { return (f ? 0 : 1000) + 100 * (m.level || 0) + (m.type === 'o17' ? 20 + 10 * tierOf(m) : 0) + (m.custom ? 300 : 0) + (portalOf(m) ? 250 : 0); }

  function makeIcon(m, found) {
    const pin = pinStyle();
    const k = (S.settings.iconSize || 28) / 28;
    const base = pin ? (m.custom ? 30 : LG[m.type] ? 34 : 28) : (m.type === 'o17' ? 29 : m.level === 0 ? 24 : 27);
    const px = Math.round(base * k);
    const tier = S.settings.tierColors !== false ? tierOf(m) : 0;
    const later = isLater(m.id), note = !!S.notes[m.id];
    const cls = ['mk', pin ? 'pin' : 'round'];
    if (found) cls.push('found');
    if (later) cls.push('later');
    if (S.nearest === m.id) cls.push('nearest');
    if (!found && inCleanup(m)) cls.push('cleanup');
    if (tier > 1) cls.push('t' + tier);
    if (m.custom) cls.push('custom');
    const pt = portalOf(m);
    let pb = '';
    if (pt) {
      const st = portalStats(pt, false);
      cls.push('portal');
      if (st.total && !st.left) cls.push('pdone');
      pb = st.left ? `<i class="b-cnt">${st.left > 99 ? '99+' : st.left}</i>` : (st.total ? '<i class="b-pdone"></i>' : '');
    }
    const html = `<div class="in">${tier > 1 ? '<i class="tier"></i>' : ''}${pt ? '<i class="p-ring"></i>' : ''}${imgTag(m, pin)}${note ? '<i class="b-note"></i>' : ''}${later ? '<i class="b-later"></i>' : ''}${found && !pt ? '<i class="b-found"></i>' : ''}${pb}</div>`;
    return L.divIcon({ className: cls.join(' '), html, iconSize: [px, px], iconAnchor: pin ? [px / 2, px] : [px / 2, px / 2] });
  }

  function addMarkerLayer(m) {
    const f = isFound(m.id);
    const note = S.notes[m.id];
    const mk = L.marker([m.lat, m.lng], { icon: makeIcon(m, f), riseOnHover: true, keyboard: false, zIndexOffset: zIdx(m, f), title: mTitle(m) + (note ? ' — ' + note.slice(0, 80) : '') });
    mk.on('click', () => openPopup(m));
    mk.on('contextmenu', (e) => { if (e.originalEvent) e.originalEvent.preventDefault(); toggleFound(m); });
    mk.addTo(markerLayer);
    m.layer = mk;
    return mk;
  }

  function clusterIcon(items) {
    const left = items.filter(m => !isFound(m.id)).length;
    const ch = items.filter(m => m.type === 'o17' && !isFound(m.id)).length;
    const sz = left >= 40 ? 36 : left >= 10 ? 31 : 27;
    return L.divIcon({ className: 'mk cl' + (ch ? ' gold' : '') + (left ? '' : ' done'), html: `<div class="cl-in"><b>${left || '✓'}</b></div>`, iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2] });
  }

  let renderT = null;
  function renderMarkersSoon() { if (renderT) return; renderT = requestAnimationFrame(() => { renderT = null; renderMarkers(); }); }
  const clustersOn = () => !!S.lastClustered;

  function renderMarkers() {
    if (renderT) { cancelAnimationFrame(renderT); renderT = null; }
    markerLayer.clearLayers();
    for (const m of S.markers) m.layer = null;
    const list = S.byMid.get(S.cur.mid) || [];
    const vis = list.filter(m => onCurFloor(m) && (passes(m) || (inCleanup(m) && !isFound(m.id))));
    S.shown = vis;
    const z = map.getZoom();
    const useCl = !!S.settings.cluster && z < (S.settings.clusterZoom || 9.5) && vis.length > 12;
    S.lastClustered = useCl;
    if (!useCl) { addGhosts(list); for (const m of vis) addMarkerLayer(m); return; }
    // группировка по сетке в пикселях текущего масштаба; ближайшая и следующая точка маршрута — всегда отдельно
    const cell = 46;
    const keep = new Set([S.nearest, S.route && S.route.ids[0], ...(S.cleanup && S.cleanup.mid === S.cur.mid ? S.cleanup.ids : [])].filter(Boolean));
    const cells = new Map();
    for (const m of vis) {
      if (keep.has(m.id)) { addMarkerLayer(m); continue; }
      const p = map.project([m.lat, m.lng], z);
      const key = Math.floor(p.x / cell) + ':' + Math.floor(p.y / cell);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(m);
    }
    for (const items of cells.values()) {
      if (items.length < 3) { for (const m of items) addMarkerLayer(m); continue; }
      let la = 0, ln = 0;
      for (const m of items) { la += m.lat; ln += m.lng; }
      const c = L.latLng(la / items.length, ln / items.length);
      const left = items.filter(m => !isFound(m.id));
      const ch = left.filter(m => m.type === 'o17').length;
      const mk = L.marker(c, { icon: clusterIcon(items), keyboard: false, zIndexOffset: 1800 + (ch ? 100 : 0), title: `${items.length} меток${left.length ? `, не отмечено ${left.length}` : ''}${ch ? ` (сундуков: ${ch})` : ''} — нажмите, чтобы приблизить` });
      mk.on('click', () => {
        const b = L.latLngBounds(items.map(m => [m.lat, m.lng]));
        map.flyToBounds(b, { padding: [60, 60], maxZoom: Math.min(map.getMaxZoom(), Math.max((S.settings.clusterZoom || 9.5) + 0.5, map.getZoom() + 2)), duration: 0.45 });
      });
      mk.addTo(markerLayer);
    }
  }

  function refreshMarker(id) {
    const m = S.markerById.get(id);
    if (!m || m.mid !== S.cur.mid) return;
    if (S.lastClustered) { renderMarkersSoon(); return; }
    const f = isFound(id);
    const should = onCurFloor(m) && (passes(m) || (inCleanup(m) && !f));
    if (m.layer && !should) { markerLayer.removeLayer(m.layer); m.layer = null; S.shown = S.shown.filter(x => x !== m); }
    else if (m.layer) { m.layer.setIcon(makeIcon(m, f)); m.layer.setZIndexOffset(zIdx(m, f)); }
    else if (should) { addMarkerLayer(m); if (!S.shown.includes(m)) S.shown.push(m); }
  }

  function flashMarker(m) {
    const el = m.layer && m.layer.getElement();
    if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  }

  // кольцо-указатель (для меток, скрытых фильтром или внутри группы)
  function pingAt(ll) {
    const p = L.marker(ll, { icon: L.divIcon({ className: 'ping', html: '<i></i>', iconSize: [44, 44], iconAnchor: [22, 22] }), interactive: false, keyboard: false, zIndexOffset: 6000 }).addTo(playerLayer);
    setTimeout(() => playerLayer.removeLayer(p), 2600);
  }

  // перейти к метке: карта, этаж, приближение, попап
  function goToMarker(m, opts) {
    const o = opts || {};
    if (m.mid !== S.cur.mid) { const tm = S.mapById.get(m.mid); if (tm && tm.sub) { enterSub(m.mid, null); if (m.sid != null && S.cur.sid !== m.sid) setFloor(m.sid); } else selectMap(m.mid, { sid: m.sid != null ? m.sid : undefined }); }
    else if (m.sid != null && S.cur.map.overlays.length > 1 && m.sid !== S.cur.sid && S.cur.map.overlays.some(x => x.id === m.sid)) setFloor(m.sid);
    if (S.settings.tracking.follow && tracker.running) { saveSettingsSoon({ tracking: { follow: false } }); updateButtons(); }
    const z = Math.max(map.getZoom(), Math.min(12, Math.max(11, (S.settings.clusterZoom || 9.5) + 1)));
    map.flyTo([m.lat, m.lng], z, { duration: 0.5 });
    map.once('moveend', () => {
      setTimeout(() => {
        if (m.layer) { flashMarker(m); if (o.popup !== false) openPopup(m); }
        else pingAt([m.lat, m.lng]);
      }, 60);
    });
  }

  function toggleFound(m) {
    const v = !isFound(m.id);
    setFound([m.id], v, { toast: (v ? '✓ Собрано: ' : 'Не собрано: ') + mTitle(m) });
    map.closePopup();
  }

  function popupOffset(m) {
    if (!pinStyle()) return [0, -4];
    const k = (S.settings.iconSize || 28) / 28, base = m.custom ? 30 : LG[m.type] ? 34 : 28;
    return [0, -Math.round(base * k * zoomScale(map.getZoom()) * 0.9)];
  }

  function floorOf(m) {
    const mp = S.mapById.get(m.mid);
    if (!mp || mp.overlays.length < 2 || m.sid == null) return '';
    const i = mp.overlays.findIndex(o => o.id === m.sid);
    return i >= 0 ? floorLabel(mp.overlays[i], i) : '';
  }

  function openPopup(m) {
    const f = isFound(m.id), lt = isLater(m.id), note = S.notes[m.id] || '';
    const el = document.createElement('div');
    const sub = mSub(m);
    const tier = tierOf(m);
    const fl = floorOf(m);
    const pt = portalOf(m);
    el.innerHTML = `
      <div class="pp-title">${imgTag(m, false)}<span>${esc(mTitle(m))}</span></div>
      <div class="pp-sub">${[tier ? `<i class="tierdot" style="background:${TIERS[tier].color}"></i>${esc(TIERS[tier].one)}` : '', sub ? esc(sub) : '', fl ? esc(fl) : '', m.custom ? 'моя метка' : '', f ? '<span style="color:var(--green)">собрано</span>' : '', lt ? '<span style="color:var(--orange)">отложено</span>' : ''].filter(Boolean).join(' · ') || esc(mapName(S.mapById.get(m.mid)))}</div>
      ${pt ? portalBox(pt) : ''}
      ${!m.custom && !pt && !hoyoMarker(m) && S.settings.tips !== false ? '<div class="pp-media"></div>' : ''}
      ${note ? `<div class="pp-note">${esc(note)}</div>` : ''}
      <div class="pp-actions">
        ${!pt && (markable(m) || f) ? `<button class="btn ${f ? '' : 'primary'}" data-a="toggle">${f ? '↺ Не собрано' : '✓ Собрано'}</button>` : ''}
        ${!pt && !f && markable(m) ? `<button class="btn" data-a="later" title="Нельзя взять сейчас (головоломка, ключ, сюжет) — вернуться позже">${lt ? '▶ Не откладывать' : '⏸ Отложить'}</button>` : ''}
        <button class="btn" data-a="note">${note ? '✎ Заметка' : '＋ Заметка'}</button>
        ${m.custom ? '<button class="btn" data-a="edit">Переименовать</button><button class="btn danger" data-a="del">Удалить</button>' : (hoyoMarker(m) ? '' : '<button class="btn" data-a="site" title="Открыть эту метку на сайте (скриншоты, комментарии)">На сайте ↗</button>')}
      </div>
      <div class="hint" style="margin:8px 0 0"><b>Правый клик</b> по метке — быстро отметить; по пустому месту — новая своя метка.</div>`;
    const on = (a, fn) => { const b = el.querySelector(`[data-a=${a}]`); if (b) b.onclick = fn; };
    on('toggle', () => toggleFound(m));
    on('later', () => { map.closePopup(); setLater(m); });
    on('note', () => { map.closePopup(); noteDialog(m); });
    on('edit', () => { map.closePopup(); customDialog(m); });
    on('del', async () => { map.closePopup(); if (await confirmBox('Удалить метку', `Удалить свою метку «${esc(mTitle(m))}»?`, 'Удалить', true)) deleteCustom(m); });
    on('site', () => api.invoke('shell:open', siteUrl(m)));
    $$('[data-enter]', el).forEach(b => { b.onclick = () => { map.closePopup(); enterSub(Number(b.dataset.enter), pt); }; });
    const pop = L.popup({ offset: popupOffset(m), autoPan: true, maxWidth: 320, className: 'pp' }).setLatLng([m.lat, m.lng]).setContent(el).openOn(map);
    const media = el.querySelector('.pp-media');
    if (media) loadTips(m, media, pop);
  }

  // метки из данных HoYoLAB (во вложенных картах) — у них нет страницы и фото на сайте
  function hoyoMarker(m) { return /^h\d+$/.test(m.id) || !!((S.mapById.get(m.mid) || {}).sub); }
  // блок «что внутри» в карточке перехода
  function portalBox(p) {
    const ids = subGroup(p.to);
    const parts = ids.map(mid => {
      const mp = S.mapById.get(mid), st = subStats(mid, false);
      const ph = mp.sub && mp.sub.phase && ids.length > 1 ? mp.sub.phase : '';
      const types = [...st.types].sort((a, b) => (b[0] === 'o17') - (a[0] === 'o17') || b[1].t - a[1].t).slice(0, 4)
        .map(([t, v]) => `<span class="pt-t${v.f === v.t ? ' done' : ''}"><img src="${typeIcon(t)}" alt="">${esc(t === 'o17' ? 'Сундуки' : tName(t))} <b>${v.f}/${v.t}</b></span>`).join('');
      const label = ph ? (ph[0].toUpperCase() + ph.slice(1)) : 'Перейти к карте';
      return `<div class="pt-part">${types || '<span class="pt-empty">Предметов для сбора нет</span>'}</div>
        <button class="btn primary pt-go" data-enter="${mid}">${esc(label)} ›</button>`;
    }).join('');
    const mp = S.mapById.get(p.to);
    const all = portalStats(p, false);
    return `<div class="pp-portal">
      <div class="pt-h"><span>Внутри: <b>${esc(mapName(mp).replace(/\s*\((рассвет|вечная ночь|другой вариант)\)$/, ''))}</b></span>${all.total ? `<span class="pt-n ${all.left ? '' : 'done'}">${all.left ? 'осталось ' + all.left : '✓ всё собрано'}</span>` : ''}</div>
      ${parts}
      ${ids.length > 1 ? '<div class="pt-hint">Какой вариант откроется — зависит от времени суток в игре (рассвет / вечная ночь).</div>' : ''}
    </div>`;
  }

  // ---------- фото и советы игроков (комментарии со star-rail-map.appsample.com) ----------
  const siteUrl = (m) => `https://star-rail-map.appsample.com/?mid=${m.mid}&id=${m.id}&type=${m.type}`;
  function loadTips(m, box, pop) {
    box.innerHTML = '<div class="pp-photo"><div class="ld">Загрузка фото и советов…</div></div>';
    const done = (r) => {
      if (!box.isConnected) return;
      renderTips(m, box, r, pop);
      if (pop && pop.isOpen && pop.isOpen()) pop.update();
    };
    api.invoke('marker:tips', { type: m.type, id: m.id }).then(done, (e) => done({ error: e && e.message }));
  }
  function renderTips(m, box, r, pop) {
    if (!r || r.error) {
      box.innerHTML = `<div class="hint" style="margin:0 0 6px">Фото и советы сейчас недоступны (нет связи с сайтом).</div>`;
      return;
    }
    const items = r.items || [];
    const photos = items.filter(x => x.img).slice(0, 10);
    const tips = items.filter(x => x.text && x.text.trim().length > 2 && !/^see attached image/i.test(x.text.trim())).slice(0, 2);
    // сначала широкие скриншоты игры (а не картинки-мемы): узнаём размеры, ждём не дольше 2,5 с
    if (photos.length > 1 && !r._sorted) {
      box.innerHTML = '<div class="pp-photo"><div class="ld">Загрузка фото…</div></div>';
      const dims = (p) => new Promise(res => { const im = new Image(); im.onload = () => { p.w = im.naturalWidth; p.h = im.naturalHeight; res(); }; im.onerror = () => { p.bad = true; res(); }; im.src = 'app://photo/' + p.img; });
      Promise.race([Promise.all(photos.map(dims)), new Promise(res => setTimeout(res, 2500))]).then(() => {
        if (!box.isConnected) return;
        const wide = (p) => p.w && p.h >= 300 && p.w / p.h >= 1.25 ? 0 : p.bad ? 2 : 1;
        const order = photos.map((p, i) => [wide(p), i, p]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]).filter(p => !p.bad);
        renderTips(m, box, { ...r, items: [...order, ...items.filter(x => !x.img)], _sorted: true, _tips: tips }, pop);
        if (pop && pop.isOpen && pop.isOpen()) pop.update();
      });
      return;
    }
    if (r._tips) tips.splice(0, tips.length, ...r._tips);
    if (!photos.length && !tips.length) {
      box.innerHTML = `<div class="hint" style="margin:0 0 6px">Фото этой метки пока нет. <button class="lnk" data-x="site">Открыть на сайте ↗</button></div>`;
      box.querySelector('[data-x=site]').onclick = () => api.invoke('shell:open', siteUrl(m));
      return;
    }
    let html = '';
    if (photos.length) {
      html += `<div class="pp-photo"><img class="main" alt="" draggable="false"><div class="cap"><span class="ca"></span><span class="cn"></span></div></div>`;
      if (photos.length > 1) html += `<div class="pp-thumbs">${photos.map((p, i) => `<img data-i="${i}" src="app://photo/${esc(p.img)}" alt="" loading="lazy" draggable="false">`).join('')}</div>`;
    }
    if (tips.length) {
      html += `<div class="tips">${tips.map(t => `<div class="tip"${t.orig ? '' : ' title="Автоматический перевод комментария с сайта"'}>${t.votes ? `<span class="vt">👍 ${t.votes}</span>` : ''}${esc(t.text.trim())}</div>`).join('')}`;
      const more = (r.total || items.length) - tips.length;
      html += `<div class="more">${more > 0 ? `<button class="lnk" data-x="site">ещё ${more} на сайте ↗</button> · ` : ''}фото и советы — от игроков star-rail-map</div></div>`;
    } else html += `<div class="credit" style="margin:-4px 0 6px">Фото — от игроков star-rail-map.appsample.com</div>`;
    box.innerHTML = html;
    const site = box.querySelector('[data-x=site]');
    if (site) site.onclick = () => api.invoke('shell:open', siteUrl(m));
    if (!photos.length) return;
    const img = box.querySelector('.pp-photo .main');
    let cur = 0;
    const show = (i) => {
      cur = (i + photos.length) % photos.length;
      const p = photos[cur];
      img.src = 'app://photo/' + p.img;
      box.querySelector('.ca').textContent = [p.votes ? '👍 ' + p.votes : '', p.author].filter(Boolean).join(' · ');
      box.querySelector('.cn').textContent = photos.length > 1 ? `${cur + 1}/${photos.length}` : '🔍';
      $$('.pp-thumbs img', box).forEach(t => t.classList.toggle('on', Number(t.dataset.i) === cur));
    };
    img.onload = () => { if (pop && pop.isOpen && pop.isOpen()) pop.update(); };
    img.onerror = () => {
      photos.splice(cur, 1);
      if (!photos.length) { const ph = box.querySelector('.pp-photo'); if (ph) ph.innerHTML = '<div class="ld">Не удалось загрузить фото</div>'; const th = box.querySelector('.pp-thumbs'); if (th) th.remove(); return; }
      show(cur);
    };
    img.onclick = () => openLightbox(photos, cur, mTitle(m));
    $$('.pp-thumbs img', box).forEach(t => { t.onclick = () => show(Number(t.dataset.i)); t.onerror = () => t.remove(); });
    show(0);
  }

  // просмотр фото во весь оверлей
  const LB = { list: [], i: 0 };
  function openLightbox(list, i, title) {
    const el = $('#lightbox');
    LB.list = list; LB.title = title || '';
    el.innerHTML = `<button class="lb-x" title="Закрыть (Esc)">${svg('x')}</button>${list.length > 1 ? '<button class="lb-p" title="Назад (←)">‹</button><button class="lb-n" title="Вперёд (→)">›</button>' : ''}<img alt="" draggable="false"><div class="lb-cap"></div><div class="lb-cnt"></div>`;
    el.classList.remove('hidden');
    el.onclick = (e) => { if (e.target === el) closeLightbox(); };
    $('.lb-x', el).onclick = closeLightbox;
    if (list.length > 1) { $('.lb-p', el).onclick = () => lbShow(LB.i - 1); $('.lb-n', el).onclick = () => lbShow(LB.i + 1); }
    lbShow(i || 0);
  }
  function lbShow(i) {
    const el = $('#lightbox');
    LB.i = (i + LB.list.length) % LB.list.length;
    const p = LB.list[LB.i];
    $('img', el).src = 'app://photo/' + p.img;
    $('.lb-cap', el).textContent = [LB.title, p.text && !/^see attached image/i.test(p.text.trim()) ? p.text.trim() : ''].filter(Boolean).join(' — ');
    $('.lb-cnt', el).textContent = [LB.list.length > 1 ? `${LB.i + 1} из ${LB.list.length}` : '', p.votes ? '👍 ' + p.votes : '', p.author ? 'фото: ' + p.author : ''].filter(Boolean).join(' · ');
  }
  function closeLightbox() { const el = $('#lightbox'); el.classList.add('hidden'); el.innerHTML = ''; }
  window.addEventListener('keydown', (e) => {
    const el = $('#lightbox');
    if (!el || el.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowLeft') lbShow(LB.i - 1);
    else if (e.key === 'ArrowRight') lbShow(LB.i + 1);
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  function noteDialog(m) {
    const cur = S.notes[m.id] || '';
    modal(`<h3>Заметка — ${esc(mTitle(m))}</h3>
      <textarea class="inp" id="noteTxt" maxlength="2000" placeholder="Например: нужен ключ / открыть после квеста / головоломка на 2 этаже">${esc(cur)}</textarea>
      <div class="btns">${cur ? '<button class="btn danger" data-a="del">Удалить заметку</button>' : ''}<button class="btn" data-a="no">Отмена</button><button class="btn primary" data-a="ok">Сохранить</button></div>`, (box, close) => {
      const ta = box.querySelector('#noteTxt');
      setTimeout(() => { ta.focus(); ta.selectionStart = ta.value.length; }, 30);
      box.querySelector('[data-a=no]').onclick = close;
      box.querySelector('[data-a=ok]').onclick = () => { close(); setNote(m, ta.value); toast(ta.value.trim() ? 'Заметка сохранена' : 'Заметка удалена'); };
      const d = box.querySelector('[data-a=del]');
      if (d) d.onclick = () => { close(); setNote(m, ''); toast('Заметка удалена'); };
      ta.onkeydown = (e) => { if (e.key === 'Enter' && e.ctrlKey) box.querySelector('[data-a=ok]').click(); };
    });
  }

  // создание (m = null, ll = место) или переименование своей метки
  function customDialog(m, ll) {
    const isNew = !m;
    modal(`<h3>${isNew ? 'Новая метка' : 'Переименовать метку'}</h3>
      <div class="row"><input class="inp" id="cTitle" maxlength="120" style="flex:1" placeholder="Название, например «Сундук за дверью»" value="${esc(m ? m.custom.title : '')}"></div>
      ${isNew ? '<textarea class="inp" id="cNote" maxlength="2000" placeholder="Заметка (необязательно)"></textarea>' : ''}
      <div class="hint">${isNew ? 'Метка появится на текущем этаже. Её можно отмечать как «Собрано», откладывать и искать.' : ''}</div>
      <div class="btns"><button class="btn" data-a="no">Отмена</button><button class="btn primary" data-a="ok">${isNew ? 'Добавить' : 'Сохранить'}</button></div>`, (box, close) => {
      const ti = box.querySelector('#cTitle');
      setTimeout(() => ti.focus(), 30);
      box.querySelector('[data-a=no]').onclick = close;
      box.querySelector('[data-a=ok]').onclick = () => {
        close();
        if (isNew) { const nm = addCustom(ll, ti.value, (box.querySelector('#cNote') || {}).value); setTimeout(() => flashMarker(nm), 50); }
        else editCustom(m, ti.value);
      };
      ti.onkeydown = (e) => { if (e.key === 'Enter') box.querySelector('[data-a=ok]').click(); };
    });
  }

  // ---------- подсчёты ----------
  function counts(mid, fn) {
    let t = 0, f = 0;
    for (const m of S.byMid.get(mid) || []) { if (!fn(m)) continue; t++; if (S.found[m.id]) f++; }
    return [f, t];
  }
  const isChest = (m) => m.type === 'o17';
  const isCollect = (m) => m.level >= 6 && !m.custom;

  const ALL_ICON = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.2l7.1-.6z" fill="#45d0bf" stroke="#0f1118" stroke-width="1.2" stroke-linejoin="round"/></svg>');
  function renderProgress() {
    const mid = S.cur.mid;
    const [cf, ct] = counts(mid, isChest);
    const [af, at] = counts(mid, isCollect);
    const tiers = [1, 2, 3].map(n => { const [f, t] = counts(mid, m => isChest(m) && tierOf(m) === n); return t ? `${TIERS[n].name}: ${f}/${t}` : ''; }).filter(Boolean).join('\n');
    const nLater = (S.byMid.get(mid) || []).filter(m => isLater(m.id)).length;
    const chip = (img, f, t, title) => t ? `<span class="pchip ${f === t ? 'done' : ''}" title="${esc(title)}"><img src="${img}" alt=""><b>${f}</b>/${t}</span>` : '';
    $('#progress').innerHTML = chip(typeIcon('o17'), cf, ct, 'Сундуки в локации\n' + tiers + '\n\nНажмите — прогресс исследования') +
      chip(ALL_ICON, af, at, 'Всё собираемое в локации (сундуки, материалы для чтения, пузыри памяти и т.д.)\n\nНажмите — прогресс исследования') +
      (nLater ? `<span class="pchip later" title="Отложено на этой карте">⏸<b>${nLater}</b></span>` : '') +
      (() => {
        const subs = !S.cur.map.sub && S.subsOf.get(mid);
        if (!subs || !subs.length) return '';
        let f = 0, t = 0;
        for (const x of subs) { const st = subStats(x.mid, false); f += st.found; t += st.total; }
        return t ? `<span class="pchip nest ${f === t ? 'done' : ''}" data-nest="1" title="Предметы в 2D-уровнях и особых помещениях этой локации (${subs.length})\n\nНажмите — список входов"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 14h5v-4h6v-3h5"/></svg><b>${f}</b>/${t}</span>` : '';
      })();
    $('#compactProg').textContent = ct ? `Сундуки ${cf}/${ct}` : '';
  }

  function renderFloors() {
    const mp = S.cur.map;
    const box = $('#floors');
    if (!mp || mp.overlays.length < 2) { box.innerHTML = `<span style="color:var(--dimmer);font-size:12px">${esc(mp && mp.sub ? mapName(S.mapById.get(mp.sub.parent)) + ' · ' + worldName(mp.wid) : worldName(mp.wid))}</span>`; return; }
    box.innerHTML = '';
    const all = S.byMid.get(mp.mid) || [];
    const info = mp.overlays.map((o) => {
      const mine = all.filter(m => m.sid === o.id && markable(m) && visibleType(m));
      return { o, total: mine.length, left: mine.filter(m => !isFound(m.id)).length, ch: mine.filter(m => isChest(m) && !isFound(m.id) && !isLater(m.id)).length };
    });
    const curCh = (info.find(x => x.o.id === S.cur.sid) || {}).ch || 0;
    info.forEach(({ o, total, left, ch }, i) => {
      const rel = floorRel(mp, S.cur.sid, o.id);
      const b = document.createElement('button');
      b.className = 'floor' + (o.id === S.cur.sid ? ' cur' : '') + (total && !left ? ' done' : '') + (!curCh && ch && o.id !== S.cur.sid ? ' hint' : '');
      b.innerHTML = (rel === 1 ? '<i class="fa">↑</i>' : rel === -1 ? '<i class="fa">↓</i>' : '') + esc(floorLabel(o, i)) + (left ? `<span class="n ${ch ? 'gold' : ''}">${left}</span>` : (total ? '<span class="ok">✓</span>' : ''));
      b.title = (o.name[UIL] || o.name[UIA] || '') + (left ? ` — ${TT('не отмечено: {n}', { n: left })}${ch ? `, ${TT('сундуков: {n}', { n: ch })}` : ''}` : (total ? ' — ' + TT('всё собрано') : '')) + (rel === 1 ? ' · ' + TT('этаж выше') : rel === -1 ? ' · ' + TT('этаж ниже') : '');
      b.onclick = () => setFloor(o.id);
      box.appendChild(b);
    });
  }

  function updateTitle() {
    $('#mapName').textContent = mapName(S.cur.map);
    $('#compactName').textContent = mapName(S.cur.map) + (S.cur.map.overlays.length > 1 ? ' · ' + floorLabel(S.cur.overlay, S.cur.map.overlays.indexOf(S.cur.overlay)) : '');
  }

  // ---------- игрок и ближайшая метка ----------
  function playerFresh(ms) { return S.player && performance.now() - S.player.at < (ms || 1500); }

  function clearPlayer() {
    motionReset();
    playerLayer.clearLayers();
    playerMarker = playerCircle = nearestLine = null;
    setNearest(null);
    { const el = $('#portalChip'); if (el) el.classList.add('hidden'); S.chipPortal = null; }
  }

  function drawPlayer() {
    const p = S.player;
    if (!p) return clearPlayer();
    const ll = playerLL();
    const unsure = !playerFresh(1500);
    if (!playerMarker) {
      playerMarker = L.marker(ll, { icon: L.divIcon({ className: 'player-wrap', html: '<div class="player"><i class="pl-dir"></i></div>', iconSize: [22, 22], iconAnchor: [11, 11] }), interactive: false, zIndexOffset: 5000, keyboard: false }).addTo(playerLayer);
    } else playerMarker.setLatLng(ll);
    const el = playerMarker.getElement();
    if (el && el.firstChild) {
      el.firstChild.classList.toggle('unsure', unsure);
      // направление персонажа (по стрелке на мини-карте)
      const hasDir = p.heading != null;
      el.firstChild.classList.toggle('has-dir', hasDir);
      if (hasDir) {
        // угол без скачка 359°→0° (плавный поворот через CSS)
        const h0 = MOT.hd == null ? p.heading : MOT.hd, dh = ((p.heading - h0 + 540) % 360) - 180;
        MOT.hd = h0 + dh;
        el.firstChild.style.setProperty('--hd', MOT.hd.toFixed(1) + 'deg');
      } else MOT.hd = null;
    }
    const rUnits = amRadiusPx() * unitsPerPx(S.cur.overlay);
    if (S.settings.autoMark.enabled) {
      if (!playerCircle) playerCircle = L.circle(ll, { radius: rUnits, className: 'player-radius', interactive: false, weight: 1.5 }).addTo(playerLayer);
      else { playerCircle.setLatLng(ll); playerCircle.setRadius(rUnits); }
    } else if (playerCircle) { playerLayer.removeLayer(playerCircle); playerCircle = null; }
  }

  // ---------- плавное движение точки персонажа ----------
  // Позиция приходит ~10 раз в секунду и с небольшой задержкой (захват экрана + распознавание).
  // Между кадрами точка движется сама: по скорости персонажа предсказываем, где он сейчас,
  // и плавно ведём туда точку и карту (не чаще 30 кадров/с; персонаж стоит — ничего не перерисовывается).
  const MOT = { has: false, mid: null, floor: null, x: 0, y: 0, t: 0, vx: 0, vy: 0, dx: 0, dy: 0, raf: 0, drawAt: 0, endAt: 0, hd: null };
  const MOT_TAU = 60, MOT_H = 300;
  function motionReset() { MOT.has = false; MOT.mid = null; MOT.vx = MOT.vy = 0; MOT.hd = null; if (MOT.raf) { cancelAnimationFrame(MOT.raf); MOT.raf = 0; } }
  function motionFix(fix, x, y, floor, tCap) {
    const k = curK(), rad = k ? 1 / k : 150;
    const same = MOT.has && MOT.mid === S.cur.mid && MOT.floor === floor && tCap > MOT.t && tCap - MOT.t < 1500;
    let snap = !same;
    if (same) {
      const dt = tCap - MOT.t, vx = (x - MOT.x) / dt, vy = (y - MOT.y) / dt;
      // кадр «без изменений»: один такой посреди движения (игра не успела обновить кадр) лишь притормаживает точку,
      // два подряд — персонаж действительно стоит
      MOT.still = fix.mode === 'static' ? (MOT.still || 0) + 1 : 0;
      if (MOT.still && (MOT.still >= 2 || !MOT.hist || MOT.hist.length < 2)) { MOT.vx = 0; MOT.vy = 0; MOT.hist = []; }
      else if (Math.hypot(vx, vy) * 1000 > rad * 2.5) { MOT.vx = 0; MOT.vy = 0; MOT.hist = []; snap = true; } // скачок (телепорт) — без «полёта» через карту
      else {
        // скорость — по прямой через позиции за последние ~0.4 с (меньше дрожит, чем по двум кадрам)
        const H = (MOT.hist || []).filter(h => tCap - h.t <= 420);
        H.push({ t: tCap, x, y });
        MOT.hist = H.slice(-6);
        if (MOT.hist.length >= 3) {
          const n = MOT.hist.length; let st = 0, sx = 0, sy = 0;
          for (const h of MOT.hist) { st += h.t; sx += h.x; sy += h.y; }
          const mt = st / n, mx = sx / n, my = sy / n;
          let stt = 0, stx = 0, sty = 0;
          for (const h of MOT.hist) { const d = h.t - mt; stt += d * d; stx += d * (h.x - mx); sty += d * (h.y - my); }
          if (stt > 0) { MOT.vx = stx / stt; MOT.vy = sty / stt; }
        } else { MOT.vx += (vx - MOT.vx) * 0.5; MOT.vy += (vy - MOT.vy) * 0.5; }
      }
    } else { MOT.vx = 0; MOT.vy = 0; MOT.hist = [{ t: tCap, x, y }]; }
    if (snap) MOT.hist = [{ t: tCap, x, y }];
    MOT.x = x; MOT.y = y; MOT.t = tCap; MOT.floor = floor; MOT.mid = S.cur.mid;
    if (snap || !MOT.has || Math.hypot(MOT.dx - x, MOT.dy - y) > rad * 0.5) { MOT.dx = x; MOT.dy = y; }
    MOT.has = true;
  }
  // позиция без продолжения движения (потеряли персонажа, меню) — точка останавливается
  function motionStop() { if (MOT.has) { const T = motionTarget(performance.now()); MOT.x = T.x; MOT.y = T.y; MOT.t = performance.now(); MOT.vx = 0; MOT.vy = 0; } }
  function motionTarget(now) {
    const h = Math.max(0, Math.min(MOT_H, now - MOT.t)), lead = h >= MOT_H ? 0 : MOT_TAU;
    return { x: MOT.x + MOT.vx * (h + lead), y: MOT.y + MOT.vy * (h + lead) };
  }
  function motionOn() { return MOT.has && S.player && !S.player.seed && MOT.mid === S.cur.mid && MOT.floor === S.player.floor; }
  function playerOverlay() { const p = S.player, mp = S.cur.map; return (p && mp && mp.overlays.find(o => o.id === p.floor)) || S.cur.overlay; }
  // где рисовать точку персонажа сейчас (плавная позиция), в координатах карты Leaflet
  function playerLL() { const p = S.player; if (!p) return null; return motionOn() ? pxToLatLng(playerOverlay(), MOT.dx, MOT.dy) : L.latLng(p.lat, p.lng); }
  // текущая позиция персонажа с учётом задержки распознавания (для автоотметки)
  function playerNow() {
    const p = S.player; if (!p) return null;
    if (!motionOn()) return { x: p.x, y: p.y, lat: p.lat, lng: p.lng };
    // только поправка на задержку кадра (без «упреждения» для плавности), не больше 0.25 с
    const h = clamp(performance.now() - MOT.t, 0, 250), x = MOT.x + MOT.vx * h, y = MOT.y + MOT.vy * h, ll = pxToLatLng(playerOverlay(), x, y);
    return { x, y, lat: ll.lat, lng: ll.lng };
  }
  function motionKick() { if (!MOT.raf && motionOn()) MOT.raf = requestAnimationFrame(motionFrame); }
  function motionFrame() {
    MOT.raf = 0;
    if (!motionOn() || !playerMarker) return;
    const now = performance.now();
    if (now - MOT.drawAt < 30) { MOT.raf = requestAnimationFrame(motionFrame); return; } // не чаще 30 кадров/с
    const dtf = Math.min(100, now - MOT.drawAt);
    MOT.drawAt = now;
    const T = motionTarget(now), a = 1 - Math.exp(-dtf / MOT_TAU);
    MOT.dx += (T.x - MOT.dx) * a; MOT.dy += (T.y - MOT.dy) * a;
    placePlayer(now);
    // ещё движется — следующий кадр; остановился и точка на месте — цикл засыпает до новой позиции
    const spp = unitsPerPx(playerOverlay()) * Math.pow(2, map.getZoom()); // экранных px на px карты
    const moving = (MOT.vx || MOT.vy) && now - MOT.t < MOT_H;
    if (moving || Math.hypot(T.x - MOT.dx, T.y - MOT.dy) * spp > 0.3) MOT.raf = requestAnimationFrame(motionFrame);
    else if (MOT.panned) { MOT.panned = false; MOT.endAt = now; map.fire('moveend'); }
  }
  // точка, круг радиуса, линия к ближайшей и сама карта (если включено следование) — без анимаций Leaflet
  function placePlayer(now) {
    const ll = playerLL();
    if (!ll || !playerMarker) return;
    playerMarker.setLatLng(ll);
    if (playerCircle) playerCircle.setLatLng(ll);
    if (nearestLine) { const pts = nearestLine.getLatLngs(); if (pts.length === 2) nearestLine.setLatLngs([ll, pts[1]]); }
    if (S.settings.tracking.follow && !S.browse && !map._animatingZoom && !(map.dragging && map.dragging._draggable && map.dragging._draggable._moving)) followTo(ll, now);
  }
  function followTo(ll, now) {
    const pt = map.latLngToContainerPoint(ll), sz = map.getSize();
    const off = L.point(pt.x - sz.x / 2, pt.y - sz.y / 2);
    if (Math.abs(off.x) < 0.5 && Math.abs(off.y) < 0.5) return;
    if (Math.abs(off.x) > sz.x * 0.6 || Math.abs(off.y) > sz.y * 0.6) { map.setView(ll, map.getZoom(), { animate: false }); MOT.endAt = now; return; }
    map._rawPanBy(L.point(Math.round(off.x), Math.round(off.y)));
    map.fire('move');
    MOT.panned = true;
    // «moveend» (сохранение вида, ближайшая метка, перерисовка линий) — не на каждом кадре
    if (now - MOT.endAt > 300) { MOT.endAt = now; MOT.panned = false; map.fire('moveend'); }
  }

  function setNearest(id) {
    if (S.nearest === id) return;
    const old = S.nearest && S.markerById.get(S.nearest);
    S.nearest = id;
    if (old && old.layer && old.layer.getElement()) old.layer.getElement().classList.remove('nearest');
    const m = id && S.markerById.get(id);
    if (m && m.layer && m.layer.getElement()) m.layer.getElement().classList.add('nearest');
    else if (m && S.lastClustered) renderMarkersSoon(); // ближайшая была внутри группы — показать отдельно
    radarSoon();
  }

  function nearestTo(ll, filter, maxUnits, withLater) {
    let best = null, bd = Infinity;
    for (const m of S.shown) {
      if (isFound(m.id) || !markable(m) || (!withLater && isLater(m.id)) || (filter && !filter(m))) continue;
      const d = Math.hypot(m.lat - ll.lat, m.lng - ll.lng);
      if (d < bd) { bd = d; best = m; }
    }
    return best && (maxUnits == null || bd <= maxUnits) ? { m: best, d: bd } : null;
  }

  function updateNearest() {
    if (!S.player || !S.settings.showNearestLine || !tracker.running) {
      if (nearestLine) { playerLayer.removeLayer(nearestLine); nearestLine = null; }
      setNearest(null);
      return;
    }
    const ll = L.latLng(S.player.lat, S.player.lng);
    const n = nearestTo(ll, (m) => m.level >= 6 || m.type === 'o17');
    if (!n) { if (nearestLine) { playerLayer.removeLayer(nearestLine); nearestLine = null; } setNearest(null); return; }
    const pts = [playerLL() || ll, L.latLng(n.m.lat, n.m.lng)];
    if (!nearestLine) nearestLine = L.polyline(pts, { className: 'nearest-line', interactive: false }).addTo(playerLayer);
    else nearestLine.setLatLngs(pts);
    setNearest(n.m.id);
  }

  // ---------- действия ----------
  function scopeFilter(m) {
    const sc = S.settings.autoMark.scope;
    if (sc === 'chests') return m.type === 'o17';
    if (sc === 'collect') return m.level >= 5 && m.type !== 'o50';
    return m.level >= 5;
  }

  function markNearest() {
    const useP = tracker.running && playerFresh(2500);
    let n = null;
    if (useP) {
      const maxU = Math.max(amRadiusPx() * 2.5, 40) * unitsPerPx(S.cur.overlay);
      const pn = playerNow();
      n = nearestTo(L.latLng(pn.lat, pn.lng), null, maxU, true);
    } else {
      const c = map.getCenter();
      const cand = nearestTo(c, null, null, true);
      if (cand) {
        const p1 = map.latLngToContainerPoint(c), p2 = map.latLngToContainerPoint([cand.m.lat, cand.m.lng]);
        if (p1.distanceTo(p2) <= 60) n = cand;
      }
    }
    if (!n) { toast(useP ? 'Рядом с персонажем нет несобранных меток' : 'Рядом с прицелом (центр карты) нет несобранных меток'); return; }
    setFound([n.m.id], true, { toast: '✓ Собрано: ' + mTitle(n.m), sound: true });
    flashMarker(n.m);
  }

  function markLaterNearest() {
    const useP = tracker.running && playerFresh(2500);
    const ll = useP ? L.latLng(S.player.lat, S.player.lng) : map.getCenter();
    const n = nearestTo(ll, null, null, true);
    if (!n) { toast('Рядом нет несобранных меток'); return; }
    const d = map.latLngToContainerPoint(ll).distanceTo(map.latLngToContainerPoint([n.m.lat, n.m.lng]));
    if (!useP && d > 60) { toast('Рядом с прицелом (центр карты) нет несобранных меток'); return; }
    setLater(n.m);
  }

  // радиус автоотметки задаётся в метрах (одинаково на всех картах) и переводится в px карты по масштабу мини-карты
  function mToPx(mt) { const k = curK(), r = (S.settings.hud && S.settings.hud.meters) || 30; return k && mt > 0 ? mt / (k * r) : null; }
  function amRadiusPx() { const am = S.settings.autoMark; return mToPx(am.radiusM) || am.radius || 30; }
  function amWalkPx() { const am = S.settings.autoMark; return mToPx(am.walkRadiusM) || am.walkRadius || 12; }

  function onGameKey() {
    if (tracker.running && playerFresh(1500) && S.cur.map && !S.cur.map.sub && S.cur.mid === S.trackMid) {
      const k = curK();
      const np = nearPortal(Math.max(50, k ? 0.8 / k : 70));
      S.lastKey = { at: performance.now(), portal: np ? np.p : null };
    }
    const am = S.settings.autoMark;
    if (!am.enabled || !tracker.running) return;
    if (performance.now() - S.lastAuto < 700) return;
    // позиция чуть устарела (кадр ещё обрабатывается, мини-карту на миг закрыло) — отметим по следующей позиции
    if (!playerFresh(700)) { if (S.player && S.cur.mid === S.trackMid) S.keyWait = { at: performance.now() }; return; }
    S.keyWait = null;
    autoMarkNow();
  }
  // нажатие ждёт свежую позицию (не дольше 2 с)
  function keyWaitTick() {
    const w = S.keyWait;
    if (!w) return;
    S.keyWait = null;
    if (performance.now() - w.at < 2000) autoMarkNow();
  }
  function autoMarkNow() {
    const am = S.settings.autoMark;
    if (!S.player || S.player.seed || S.player.score < (S.settings.tracking.minScore || 0.38)) return;
    const mp = S.cur.map;
    if (!mp || mp.sub || S.cur.mid !== S.trackMid) return;
    const pos = playerNow(); // с поправкой на задержку распознавания
    const upp = unitsPerPx(S.cur.overlay);
    const rU = amRadiusPx() * upp;
    const cands = [];
    for (const m of S.byMid.get(mp.mid) || []) {
      if (isFound(m.id) || !visibleType(m) || !scopeFilter(m)) continue;
      if (mp.overlays.length > 1 && mp.overlays.some(o => o.id === m.sid) && m.sid !== S.player.floor) continue;
      const d = Math.hypot(m.lat - pos.lat, m.lng - pos.lng);
      if (d <= rU) cands.push({ m, d });
    }
    if (!cands.length) return;
    cands.sort((a, b) => a.d - b.d);
    // несколько меток рядом: персонаж обычно смотрит на ту, которую открывает — учитываем направление стрелки
    let best = cands[0];
    const hd = S.player.heading;
    if (cands.length > 1 && hd != null) {
      const lim = Math.max(best.d * 1.8, best.d + rU * 0.3);
      const sc = (c) => { const a = Math.atan2(c.m.lng - pos.lng, c.m.lat - pos.lat) * 180 / Math.PI; const da = Math.abs(((a - hd + 540) % 360) - 180); return c.d / rU + 0.45 * da / 180 * Math.min(1, c.d / (rU * 0.15)); };
      for (const c of cands) if (c.d <= lim && sc(c) < sc(best)) best = c;
    }
    const alt = cands.find(c => c !== best) || null;
    S.lastAuto = performance.now();
    if (am.confirm === 'reward' && tracker.video) { watchReward(best.m); return; }
    setFound([best.m.id], true, { sound: true });
    flashMarker(best.m);
    toast('✓ Авто: ' + mTitle(best.m), { undo: true, kind: 'good', timeout: alt ? 7000 : 5000, action: alt ? { label: TT('Не тот — соседний'), fn: () => { setFound([best.m.id], false, { record: false }); setFound([alt.m.id], true, { toast: '✓ Собрано: ' + mTitle(alt.m) }); flashMarker(alt.m); } } : null });
  }

  // ---------- «ждать окно награды»: после нажатия клавиши следим за областью экрана ----------
  const rewardCv = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(64, 48) : null;
  async function grayOf(src, sx, sy, sw, sh, w, h) {
    const bmp = await createImageBitmap(src, sx, sy, sw, sh, { resizeWidth: w, resizeHeight: h, resizeQuality: 'low' });
    rewardCv.width = w; rewardCv.height = h;
    const ctx = rewardCv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0); bmp.close && bmp.close();
    const d = ctx.getImageData(0, 0, w, h).data;
    const g = new Float32Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
    return g;
  }
  async function grabRewardSample() {
    const v = tracker.video;
    if (!v || !v.videoWidth || !rewardCv) return null;
    const W = v.videoWidth, H = v.videoHeight;
    const r = S.settings.autoMark.region || { x1: 0.03, y1: 0.35, x2: 0.3, y2: 0.75 };
    const sx = Math.round(clamp(Math.min(r.x1, r.x2), 0, 0.98) * W), sy = Math.round(clamp(Math.min(r.y1, r.y2), 0, 0.98) * H);
    const sw = Math.max(8, Math.round(Math.abs(r.x2 - r.x1) * W)), sh = Math.max(8, Math.round(Math.abs(r.y2 - r.y1) * H));
    const reg = await grayOf(v, sx, sy, Math.min(sw, W - sx), Math.min(sh, H - sy), 48, 40);
    const glob = await grayOf(v, 0, 0, W, H, 64, 36);
    return { reg, glob };
  }
  const meanAbs = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
  async function watchReward(m) {
    if (S.confirm) S.confirm.cancel = true;
    const job = { m, cancel: false, t0: performance.now() };
    S.confirm = job;
    renderStatus();
    try {
      const base = await grabRewardSample();
      if (!base) { setFound([m.id], true, { toast: '✓ Авто: ' + mTitle(m), sound: true }); return; }
      const wait = clamp(S.settings.autoMark.wait || 3.5, 1, 10) * 1000;
      let hits = 0;
      while (!job.cancel && performance.now() - job.t0 < wait) {
        await new Promise(r => setTimeout(r, 180));
        if (job.cancel) break;
        const cur = await grabRewardSample();
        if (!cur) break;
        const dr = meanAbs(cur.reg, base.reg), dg = meanAbs(cur.glob, base.glob);
        S.confirmDbg = { dr: +dr.toFixed(1), dg: +dg.toFixed(1) };
        // в области награды заметное изменение, а весь кадр меняется гораздо меньше (не поворот камеры)
        if (dr > 12 && dr > dg * 1.7) hits++; else hits = 0;
        if (hits >= 2) {
          setFound([m.id], true, { toast: '✓ Получено: ' + mTitle(m), sound: true });
          flashMarker(m);
          return;
        }
      }
      if (!job.cancel) toast('Окно награды не появилось — не отмечено: ' + mTitle(m), { timeout: 5000, action: { label: 'Отметить', fn: () => { setFound([m.id], true, { toast: '✓ Собрано: ' + mTitle(m) }); flashMarker(m); } } });
    } catch (e) {
      console.error('reward watch', e);
    } finally {
      if (S.confirm === job) S.confirm = null;
      renderStatus();
    }
  }

  function setCompact(on) {
    const v = typeof on === 'boolean' ? on : !S.settings.compact;
    saveSettingsSoon({ compact: v });
    $('#app').classList.toggle('compact', v);
    setTimeout(() => map.invalidateSize(), 50);
  }

  // 2.1: мини-окно — маленькая карта в углу экрана (компактный вид + следование за игроком)
  async function setMini(on) {
    const want = typeof on === 'boolean' ? on : !(S.settings.mini && S.settings.mini.on);
    let v = want;
    try { v = !!(await api.invoke('win:action', want ? 'mini' : 'miniOff')); } catch (e) { }
    S.settings.mini = { ...(S.settings.mini || {}), on: v };
    $('#app').classList.toggle('mini', v);
    $('#app').classList.toggle('compact', v || !!S.settings.compact);
    if (v && !S.settings.tracking.follow) { saveSettingsSoon({ tracking: { follow: true } }); updateButtons(); }
    setTimeout(() => { map.invalidateSize(); if (v && S.player) map.panTo([S.player.lat, S.player.lng]); }, 80);
    if (on !== 'quiet') toast(v ? TT('Мини-окно: карта в углу экрана. Вернуть обычный вид — кнопка справа вверху') : TT('Обычный размер окна'), { timeout: 3500 });
    return v;
  }

  function toggleFollow() {
    if (S.browse && backToPlayer()) { if (!S.settings.tracking.follow) { saveSettingsSoon({ tracking: { follow: true } }); updateButtons(); } return; }
    const v = !S.settings.tracking.follow;
    saveSettingsSoon({ tracking: { follow: v } });
    if (v && S.player) map.panTo([S.player.lat, S.player.lng]);
    updateButtons();
    toast(v ? 'Следование за игроком: вкл' : 'Следование за игроком: выкл');
  }

  // ---------- масштаб мини-карты: у каждой карты свой ----------
  // k — пикселей мини-карты на пиксель изображения карты, делённое на радиус мини-карты в кадре (не зависит от разрешения)
  function mapScaleFor(mid) {
    const t = S.settings.tracking;
    const learned = t.mapScales && t.mapScales[mid];
    if (learned > 0) return { k: learned, mode: 'fixed', src: 'learned' };
    const z = S.zoom && S.zoom.maps && S.zoom.maps[mid];
    const uf = t.userF > 0 ? t.userF : 1;
    if (z) return { k: z / 95 * uf, mode: 'table', src: 'table' };
    // карты нет в таблице: масштаб, найденный при определении локации, или примерная оценка — уточнится сам при слежении
    if (S.detK && S.detK[mid] > 0) return { k: S.detK[mid], mode: 'table', src: 'detected' };
    const mp = S.mapById.get(Number(mid));
    return { k: zoomOf(mp) / 95 * uf, mode: 'loose', src: 'guess' };
  }
  function zoomOf(mp) { const z = S.zoom || {}; return (mp && z.maps && z.maps[mp.mid]) || (mp && z.worlds && z.worlds[mp.wid]) || 1.1; }
  function curK() { const r = mapScaleFor(S.trackMid || S.cur.mid); return (tracker.lastFix && tracker.lastFix.k && tracker.lastFix.mapKey === String(S.trackMid)) ? tracker.lastFix.k : r.k; }
  function hasAnyScale() { return !!(S.settings.tracking.scale || (S.zoom && S.zoom.maps)); }
  // выученный масштаб: копим уверенные кадры, сохраняем изредка
  const kLearn = new Map();
  function learnScale(mid, k, score) {
    if (!(k > 0) || score < (S.settings.tracking.minScore || 0.38) + 0.12) return;
    let a = kLearn.get(mid);
    if (!a) { a = { v: k, n: 0, saved: 0 }; kLearn.set(mid, a); }
    a.v = a.n ? a.v * 0.9 + k * 0.1 : k; a.n++;
    const t = S.settings.tracking, cur = t.mapScales && t.mapScales[mid];
    if (a.n >= 12 && (!cur || Math.abs(a.v / cur - 1) > 0.012) && performance.now() - a.saved > 20000) {
      a.saved = performance.now();
      const ms = { ...(t.mapScales || {}), [mid]: +a.v.toFixed(6) };
      // поправка «под этот компьютер» относительно таблицы (медиана по выученным картам)
      const z = S.zoom && S.zoom.maps, rat = [];
      if (z) for (const [m, v] of Object.entries(ms)) if (z[m]) rat.push(v / (z[m] / 95));
      rat.sort((x, y) => x - y);
      const patch = { mapScales: ms };
      if (rat.length) patch.userF = +rat[rat.length >> 1].toFixed(4);
      S.settings.tracking.mapScales = ms; // deepMerge в main сохраняет и старые ключи
      saveSettingsSoon({ tracking: patch });
    }
  }

  // ---------- трекинг ----------
  const tracker = new window.Tracker({
    onFix: onFix,
    onStatus: (s, extra) => { S.trackStatus = s; S.trackExtra = extra || {}; renderStatus(); },
    debugCanvas: null,
  });
  tracker.onScale = (r) => {
    if (r && r.ok && r.k) {
      saveSettings({ tracking: { scale: r.k, mapScales: { ...(S.settings.tracking.mapScales || {}), [S.trackMid || S.cur.mid]: +r.k.toFixed(6) } } });
      tracker.setConfig({ scaleK: r.k, mapK: r.k, scaleMode: 'fixed' });
      refreshPanelSoon();
    }
  };
  // размер картинки захвата: старые настройки мини-карты дополняем соотношением сторон,
  // при смене разрешения место мини-карты пересчитывается само (tracker._geom)
  tracker.onVideoSize = (d, first) => {
    const c = S.settings.tracking.calib;
    if (!c || !d.w || !d.h) return;
    if (!(c.aspect > 0)) {
      const calib = { ...c, aspect: +(d.w / d.h).toFixed(4) };
      S.settings.tracking.calib = calib; tracker.setConfig({ calib });
      saveSettingsSoon({ tracking: { calib } });
    } else if (!first && Math.abs(d.w / d.h / c.aspect - 1) > 0.02) toast(TT('Разрешение экрана изменилось — положение мини-карты пересчитано'), { timeout: 5000 });
  };
  // долго не удаётся найти персонажа, хотя мини-карта меняется — проверяем, на месте ли круг мини-карты
  async function ringCheckTick() {
    if (!tracker.running || tracker.paused || S.ringHinted || AD.busy) return;
    const now = performance.now();
    if (lostFor() < 40000 || now - (AD.movedAt || 0) > 5000 || now - (S.ringAt || 0) < 30000) return;
    S.ringAt = now;
    const sc = await tracker.ringCheck().catch(() => null);
    S.ringLog = (S.ringLog || []).concat([{ at: Math.round(now), sc }]).slice(-10);
    if (sc == null || sc >= 6) { S.ringLow = 0; return; }
    if (++S.ringLow < 2) return;
    S.ringHinted = true;
    toast(TT('Похоже, мини-карта сместилась (другой размер окна игры?). Откройте настройку мини-карты — круг найдётся сам.'), { timeout: 12000, action: { label: TT('Настроить'), fn: () => startCalibration() } });
  }
  // патч: автоподбор масштаба внутри трекера сообщает результат сюда
  const origFind = tracker.findScale.bind(tracker);
  tracker.findScale = async (auto) => { const r = await origFind(auto); if (auto) tracker.onScale(r); return r; };

  function trackerCfg() {
    const t = S.settings.tracking;
    const ms = mapScaleFor(S.trackMid || S.cur.mid);
    const lite = !!S.settings.lite;
    return { calib: t.calib, mapK: ms.k, scaleMode: ms.mode, fps: lite ? Math.min(t.fps || 10, 7) : t.fps, minScore: t.minScore, autoFloor: t.autoFloor, debug: t.debug, displayId: t.displayId, detThreads: lite ? 1 : 0 };
  }

  // качество слежения за последние секунды: доля найденных кадров и уверенность совпадения
  const QL = [];
  function trackQuality() {
    const now = performance.now();
    while (QL.length && now - QL[0].t > 6000) QL.shift();
    const n = QL.filter(q => q.c).length;
    if (n < 4) return null;
    const ok = QL.filter(q => q.c && q.ok), r = ok.length / n, sc = ok.length ? ok.reduce((a, q) => a + q.s, 0) / ok.length : 0;
    return { r, sc, lvl: r >= 0.85 && sc >= 0.6 ? 'high' : r >= 0.6 && sc >= 0.48 ? 'mid' : 'low' };
  }
  function onFix(fix) {
    // мини-карта меняется (персонаж идёт) — неподвижный кадр бывает и у меню/окна игры поверх неё
    if (fix.mv != null && fix.mv > 1.5) AD.movedAt = performance.now();
    QL.push({ t: performance.now(), ok: !!fix.ok, s: fix.score || 0, c: fix.reason !== 'flat' && fix.reason !== 'noarrow' && fix.reason !== 'loading' });
    if (QL.length > 120) QL.shift();
    arrowLearn(fix);
    if (!fix.ok) {
      motionStop();
      if (S.player) drawPlayer();
      if (S.cur.map && S.cur.map.sub && fix.reason !== 'flat' && fix.reason !== 'loading') S.subLost = true;
      autoMapCheck(fix);
      radarSoon();
      return;
    }
    if (fix.mapKey !== String(S.trackMid)) return;
    if (fix.k) learnScale(S.trackMid, fix.k, fix.score);
    S.lastOkAt = performance.now();
    // совпадение вдруг стало слабым — возможно, карта сменилась, а слежение держится за похожее место
    if (fix.score >= 0.6) S.goodS = S.goodS ? S.goodS * 0.9 + fix.score * 0.1 : fix.score;
    AD.weak = S.goodS && fix.score < Math.min(0.55, S.goodS * 0.62) ? (AD.weak || 0) + 1 : 0;
    // после загрузочного экрана слабое совпадение — сразу проверяем, не другая ли это локация
    const wk1 = AD.afterFlat && S.goodS && fix.score < Math.min(0.6, S.goodS * 0.7);
    if (AD.afterFlat && !wk1) AD.afterFlat = false;
    if ((AD.weak >= 3 || wk1) && !AD.busy && !AD.probe && S.lastOkAt > (AD.weakNext || 0) && !(S.cur.map && S.cur.map.sub)) { AD.afterFlat = false; AD.weakNext = S.lastOkAt + 2500; runDetect(false, true); }
    AD.fails = 0; AD.hist = []; AD.nonFlat = 0; AD.lostSince = 0;
    AD.lastPos = { mid: S.trackMid, x: fix.x, y: fix.y, floor: fix.floor, at: S.lastOkAt };
    // подтверждением карты считаем только уверенное совпадение (слабое бывает и на похожем месте чужой карты)
    const sure = fix.score >= 0.5;
    // новая карта подтверждается, когда персонаж прошёл немного и место продолжает совпадать (или долго совпадает на месте)
    if (AD.pend && AD.pend.mid === S.trackMid && sure) {
      const pd = AD.pend, k = curK();
      if (!pd.p0) pd.p0 = { x: fix.x, y: fix.y, floor: fix.floor };
      else if (pd.p0.floor === fix.floor) pd.dist = Math.max(pd.dist || 0, Math.hypot(fix.x - pd.p0.x, fix.y - pd.p0.y));
      pd.ok = (pd.ok || 0) + 1;
      if ((pd.ok >= 2 && (pd.dist || 0) >= (k ? 0.1 / k : 30)) || pd.ok >= 10 || (pd.ok >= 2 && fix.score >= 0.8)) AD.pend = null;
    }
    if (sure) AD.hidN = 0;
    // тихая проверка кандидата подтвердилась слежением — показываем эту карту
    // (без загрузочного экрана нужно больше кадров и чтобы персонаж прошёл немного — похожее место на чужой карте так не совпадёт)
    if (AD.probe && !sure) probeTick(fix, S.lastOkAt);
    if (AD.probe && AD.probe.mid === S.trackMid && sure && fix.score >= (AD.probe.minS || 0.5)) {
      const pr = AD.probe;
      if (!pr.p0) pr.p0 = { x: fix.x, y: fix.y, floor: fix.floor };
      else if (pr.p0.floor === fix.floor) pr.dist = Math.max(pr.dist || 0, Math.hypot(fix.x - pr.p0.x, fix.y - pr.p0.y));
      pr.ok++;
    }
    if (AD.probe && AD.probe.mid === S.trackMid && AD.probe.ok >= (AD.probe.need || 2) && (AD.probe.dist || 0) >= (AD.probe.moveNeed || 0)) {
      const pr = AD.probe; AD.probe = null;
      S.subFrom = null; S.subAuto = false;
      selectMap(pr.mid, { sid: fix.floor, auto: true });
      toast(`Вы в локации «${mapName(S.mapById.get(pr.mid))}»`, { kind: 'good' });
    }
    if (AD.probe && AD.probe.mid === S.trackMid) { updateBackChip(); return; }
    if (AD.okMid !== S.trackMid) { AD.okMid = S.trackMid; pushRecent(S.trackMid); warmDetector(); } // новая локация — заранее готовим её мир к поиску
    // персонаж снова на основной карте — выходим из 2D-уровня сами
    if (S.cur.map && S.cur.map.sub && (S.subAuto || S.subLost)) leaveSubAuto();
    if (fix.mapKey !== String(S.cur.mid)) { updateBackChip(); return; } // смотрите другую карту
    const mp = S.cur.map;
    if (fix.floor !== S.cur.sid && S.settings.tracking.autoFloor && mp.overlays.some(o => o.id === fix.floor)) setFloor(fix.floor, true);
    const o = mp.overlays.find(x => x.id === fix.floor) || S.cur.overlay;
    // позиция точная (доли пикселя), поэтому сглаживаем только мелкое дрожание на месте;
    // плавность движения даёт предсказание между кадрами (motionFrame)
    let fx = fix.x, fy = fix.y, heading = fix.heading != null ? fix.heading : null;
    const pp = S.player, now = performance.now();
    // момент захвата кадра (позиция «из прошлого» на время обработки)
    const tCap = fix.t ? now - Math.max(0, Math.min(1000, Date.now() - fix.t)) : now;
    if (pp && pp.floor === fix.floor && now - pp.at < 800 && !pp.seed) {
      const k = curK(), rad = k ? 1 / k : 150; // радиус мини-карты в px карты
      const d = Math.hypot(fx - pp.x, fy - pp.y);
      if (d < rad * 0.012) { fx = pp.x + (fx - pp.x) * 0.5; fy = pp.y + (fy - pp.y) * 0.5; }
      if (heading != null && pp.heading != null) { const dh = ((heading - pp.heading + 540) % 360) - 180; heading = (pp.heading + dh * (Math.abs(dh) > 60 ? 1 : 0.6) + 360) % 360; }
    }
    const ll = pxToLatLng(o, fx, fy);
    const wasSeed = !pp || pp.seed;
    S.player = { lat: ll.lat, lng: ll.lng, x: fx, y: fy, floor: fix.floor, score: fix.score, at: now, t: tCap, heading, headingAt: heading != null ? now : (pp && pp.headingAt) };
    if (heading == null && pp && pp.heading != null && now - (pp.headingAt || 0) < 2000) S.player.heading = pp.heading;
    motionFix(fix, fx, fy, fix.floor, tCap);
    if (wasSeed) { MOT.dx = fx; MOT.dy = fy; }
    // стрелку не разглядеть (иконка поверх, эффекты) — направление по движению персонажа
    if (fix.heading == null) {
      const k = curK(), rad = k ? 1 / k : 150, sp = Math.hypot(MOT.vx, MOT.vy) * 1000;
      if (sp > rad * 0.12 && !(pp && pp.heading != null && now - (pp.headingAt || 0) < 400)) { S.player.heading = (Math.atan2(MOT.vx, -MOT.vy) * 180 / Math.PI + 360) % 360; S.player.headingAt = now; }
    }
    drawPlayer();
    motionKick();
    if (S.keyWait) keyWaitTick();
    // вход рядом — запоминаем: если позиция сейчас пропадёт, вероятно, это вход во 2D-уровень
    { const k = curK(), np = nearPortal(Math.max(40, k ? 0.5 / k : 50)); AD.portal = np ? { p: np.p, at: now, mid: mp.mid } : (AD.portal && now - AD.portal.at < 1500 ? AD.portal : null); }
    // следование за персонажем — в motionFrame (плавно, без анимаций); персонаж за краем экрана — сразу туда
    if (S.settings.tracking.follow && !map._animatingZoom) {
      const pt = map.latLngToContainerPoint(ll), sz = map.getSize();
      if (pt.x < 0 || pt.y < 0 || pt.x > sz.x || pt.y > sz.y) map.setView(ll, map.getZoom(), { animate: false });
    }
    updateNearest();
    updatePortalChip();
    walkMark();
    passTick();
    if (S.cleanup && now - (S.cleanCardAt || 0) > 700) { S.cleanCardAt = now; renderCleanCard(); }
    if (S.route && !S.route.fromPlayer && (S.settings.route.start || 'auto') !== 'anchor' && (S.route.from === 'center' || S.route.from === 'anchor')) computeRoute(true);
    radarSoon();
  }

  // ---------- определение локации ----------
  // Позиция потеряна (телепорт, вход в здание, смена локации) → сразу ищем, на какой карте персонаж.
  // Порядок поиска: текущая и недавние карты → тот же мир → все карты. Ничего настраивать не нужно.
  const AD = { busy: false, next: 0, nonFlat: 0, hist: [], black: new Map(), pend: null, fails: 0, portal: null, okMid: null, log: [] };
  S.detK = {};
  function lostFor() { return performance.now() - Math.max(S.lastOkAt || 0, S.trackStartedAt || 0, S.mapSwitchAt || 0); }
  function recentMids() { const r = S.settings.tracking.recent; return Array.isArray(r) ? r.filter(m => S.mapById.has(m) && !S.mapById.get(m).sub) : []; }
  function pushRecent(mid) {
    const cur = recentMids();
    const r = [mid, ...cur.filter(m => m !== mid)].slice(0, 8);
    if (r.join() === cur.join()) return;
    S.settings.tracking.recent = r;
    saveSettingsSoon({ tracking: { recent: r } });
  }
  function detCands() {
    const now = performance.now();
    const tm = S.mapById.get(S.trackMid);
    const g0 = new Set();
    if (tm) g0.add(tm.mid);
    const rec = recentMids();
    for (const m of rec.slice(0, 6)) g0.add(m);
    // порядок поиска: текущая и недавние карты → тот же мир → недавние и самые новые миры → остальные
    const wids = [...new Set(S.data.maps.maps.filter(m => !m.sub).map(m => +m.wid))].sort((a, b) => b - a);
    const g2w = new Set([...rec.map(m => +S.mapById.get(m).wid), ...wids.slice(0, 3)]);
    const out = [];
    for (const mp of S.data.maps.maps) {
      if (mp.sub) continue;
      if ((AD.black.get(mp.mid) || 0) > now) continue; // только что не подтвердилась — пока пропускаем
      const ms = mapScaleFor(mp.mid);
      const group = g0.has(mp.mid) ? 0 : (tm && mp.wid === tm.wid) ? 1 : g2w.has(+mp.wid) ? 2 : 3;
      out.push({ mid: mp.mid, w: mp.wid, k: ms.k, z: zoomOf(mp), mode: ms.mode, group, floors: floorInfo(mp) });
    }
    return out;
  }
  function warmDetector() { if (S.data && S.settings.tracking.calib) tracker.warmDetector(detCands()); }

  // тихая проверка кандидата: не подтвердилась слежением — следующий вариант или возврат на прежнюю карту
  function probeTick(fix, now) {
    const pr = AD.probe;
    if (!pr) return;
    if (!pr.readyAt && tracker.mapReadyKey === String(pr.mid)) pr.readyAt = now;
    else if (pr.readyAt && fix.reason !== 'confirm' && !(fix.ok && fix.score >= 0.5)) pr.nf++;
    // слежение начинает с найденного места, поэтому верная карта подтверждается за 1–2 кадра
    // персонаж стоит, а место совпадает — ждём, пока пройдёт немного (дольше); не совпадает — сразу дальше
    const waitMove = pr.moveNeed && pr.ok >= 1;
    if ((pr.readyAt && (pr.nf >= 6 || (!waitMove && now - pr.readyAt > 2500))) || now - pr.at > (waitMove ? 15000 : 9000)) {
      const next = pr.rest.find(c => c.mid === pr.mid || (AD.black.get(c.mid) || 0) < now);
      if (!next || next.mid !== pr.mid) AD.black.set(pr.mid, now + 20000);
      AD.probe = null;
      if (next && next.mid !== pr.back) probe(next, pr.rest.filter(c => c !== next), pr.back, { need: pr.need, minS: Math.max(0.5, (next.score || 0.6) - 0.12), moveNeed: pr.moveNeed });
      else {
        const back = S.mapById.get(pr.back);
        if (back) trackMap(back, S.cur.map && S.cur.map.mid === back.mid ? S.cur.sid : undefined, next ? { x: next.x, y: next.y, floor: next.floor } : undefined);
      }
    }
  }

  // Стрелка персонажа в центре мини-карты: если на уверенных кадрах она видна почти всегда,
  // кадры без неё (меню, диалоги, заставки) не используются — ни для слежения, ни для смены карты.
  const AR = { n: 0, y: 0, on: false, miss: 0 };
  function arrowLearn(fix) {
    if (fix.ar == null) return;
    if (fix.ok && fix.score >= 0.6) {
      AR.n++; if (fix.ar >= 0.015) AR.y++;
      AR.miss = 0;
      if (AR.n > 200) { AR.n /= 2; AR.y /= 2; }
    } else if (AR.on && fix.reason === 'noarrow' && fix.mv > 1.5 && ++AR.miss >= 40) {
      AR.n = 0; AR.y = 0; AR.miss = 0; // картинка меняется, а стрелки нет долго — видимо, стрелка выглядит иначе: выключаем проверку
    }
    const on = AR.n >= 15 && AR.y / AR.n >= 0.85;
    if (on !== AR.on) { AR.on = on; tracker.setConfig({ arrowGate: on }); }
  }

  function autoMapCheck(fix) {
    if (!tracker.running || tracker.paused) return;
    const now = performance.now();
    // мини-карта скрыта (загрузочный экран, меню, бой): запоминаем — после этого смена локации ожидаема
    if (fix.reason === 'noarrow' || fix.reason === 'flat') {
      if (!AD.hidN || (AD.hidTo || 0) < (S.lastOkAt || 0)) { AD.hidN = 0; AD.hidFrom = now; }
      AD.hidN++; AD.hidTo = now;
    }
    if (fix.reason === 'noarrow') { AD.nonFlat = 0; AD.lostSince = 0; AD.afterFlat = true; return; }
    if (fix.reason === 'flat' || fix.reason === 'loading' || fix.reason === 'nomap') { AD.nonFlat = 0; AD.afterFlat = true; AD.lostSince = 0; return; } // мини-карты нет (бой, меню, загрузка)
    AD.nonFlat++;
    if (fix.mv != null) AD.mvAcc = (AD.mvAcc || 0) + fix.mv;
    ringCheckTick();
    const lost = lostFor();
    if (!AD.lostSince) AD.lostSince = now;
    // тихая проверка кандидата не подтвердилась — возвращаем слежение на прежнюю карту
    probeTick(fix, now);
    // персонаж, скорее всего, недалеко от последнего места (катсцена, диалог, вход/выход) — проверяем там
    const lp = AD.lastPos;
    if (lp && lp.mid === S.trackMid && !AD.probe && now - lp.at > 2000 && now - lp.at < 120000 && now - (AD.reseedAt || 0) > 2500) {
      AD.reseedAt = now;
      tracker.seedPos(lp.x, lp.y, lp.floor);
    }
    // карта, выбранная по определению, не подтвердилась слежением — ищем дальше без неё
    if (AD.pend) {
      if (!AD.pend.readyAt && tracker.mapReadyKey === String(AD.pend.mid)) AD.pend.readyAt = now;
      if (AD.pend.readyAt && now - AD.pend.readyAt > 4500 && AD.nonFlat >= 4) {
        // новая карта так и не подтвердилась слежением — возвращаем прежнюю (там персонаж был наверняка)
        const pd = AD.pend; AD.black.set(pd.mid, now + 20000); AD.pend = null;
        const back = pd.back && S.mapById.get(pd.back);
        if (back && pd.back !== pd.mid && S.cur.mid === pd.mid && !pd.manual) {
          selectMap(back.mid, { auto: true, sid: pd.backSid });
          toast(TT('Локация не подтвердилась — вернула карту «{name}»', { name: mapName(back) }), { timeout: 5000 });
        }
      }
    }
    maybeEnterSub(now);
    // мини-карта только что появилась (после загрузки) — ищем сразу, иначе — после короткой паузы
    if (AD.busy || fix.reason === 'confirm' || now < AD.next) return;
    const fresh = AD.afterFlat && AD.nonFlat >= 1;
    if (!fresh && (AD.nonFlat < 2 || lost < (loadedSinceOk() ? 700 : 1500))) return;
    // без загрузочного экрана (вошли в помещение, катсцена) повторяем поиск, только когда мини-карта заметно изменилась:
    // стоять в незнакомой комнате или бою — почти без нагрузки на процессор
    if (!fresh && AD.fails >= 2 && (AD.mvAcc || 0) < 4 && now - (AD.detAt || 0) < 10000) return;
    AD.afterFlat = false;
    runDetect(false);
  }

  // позиция пропала рядом со входом во 2D-уровень / помещение, и на обычных картах её нет — значит, вошли внутрь
  function maybeEnterSub(now) {
    const pp = AD.portal;
    const base = AD.probe ? AD.probe.back : S.trackMid; // во время проверки другой карты слежение временно на ней
    if (!pp || S.browse || !S.cur.map || S.cur.map.sub || pp.mid !== base || now - pp.at > 15000) return;
    const key = portalKey(now);
    if (AD.probe && !key) return;
    // сколько мини-карта видна, но не совпадает с картой (без учёта загрузочного экрана)
    const lost = AD.lostSince ? now - AD.lostSince : 0;
    if (lost < (key ? 1200 : 3000) || (!key && AD.fails < 1)) return;
    AD.portal = null;
    const to = S.mapById.get(pp.p.to);
    if (!to) return;
    if (AD.probe) { AD.probe = null; const b = S.mapById.get(base); if (b) trackMap(b); }
    enterSub(to.mid, pp.p, true);
    const hint = S.subTrackHint ? '' : ' Отмечайте предметы правым кликом по значку.';
    S.subTrackHint = true;
    toast(`Вы вошли: «${mapName(to)}» — по выходу карта вернётся сама.${hint}`, { timeout: hint ? 7000 : 5000 });
  }
  // нажали «взаимодействие» рядом со входом во 2D-уровень — ждём входа, а не ищем другие карты
  function portalKey(now) {
    const pp = AD.portal;
    return !!(pp && S.lastKey && now - S.lastKey.at < 15000 && now - pp.at < 15000 && S.lastKey.portal && S.lastKey.portal.id === pp.p.id);
  }
  function leaveSubAuto() {
    S.subFrom = null; S.subAuto = false; S.subLost = false;
    const tm = S.mapById.get(S.trackMid);
    if (!tm) return;
    selectMap(tm.mid, { auto: true });
  }

  async function runDetect(manual, weak) {
    if (!tracker.running) { if (manual) toast('Определение локации работает при включённом отслеживании позиции'); return null; }
    if (AD.busy) return null;
    AD.busy = true; S.detecting = true; renderStatus();
    AD.detAt = performance.now(); AD.mvAcc = 0;
    let r = null, done = false;
    try {
      const t0 = performance.now();
      r = await tracker.detectMap(detCands(), { early: { score: 0.75, margin: 0.12 } });
      await refreshPos(r);
      done = handleDetect(r, manual, weak);
      // журнал последних попыток (для диагностики)
      AD.log.push({ at: Math.round(t0), ms: Math.round(performance.now() - t0), wms: r && r.ms, top: r && r.top && { mid: r.top.mid, f: r.top.floor, s: +r.top.score.toFixed(3), g: r.top.group }, sec: r && r.second && { mid: r.second.mid, f: r.second.floor, s: +r.second.score.toFixed(3), d: r.top ? Math.round(Math.hypot(r.second.x - r.top.x, r.second.y - r.top.y)) : null }, m: r && +(r.margin || 0).toFixed(3), sd: r && r.sd && +r.sd.toFixed(1), ok: done, n: r && r.scanned, early: r && r.early, prof: r && r.prof });
      if (AD.log.length > 40) AD.log.shift();
      if (!done && !weak) AD.fails++;
      if (manual && !done) toast('Не получилось уверенно определить локацию. Пройдите немного в игре и повторите — или выберите карту в списке.', { kind: 'bad', timeout: 6000 });
    } catch (e) { if (manual) toast(e.message, { kind: 'bad' }); }
    finally {
      AD.busy = false; S.detecting = false;
      const lost = lostFor(), inSub = S.cur.map && S.cur.map.sub;
      // пока позиция потеряна — пробуем на каждом новом кадре почти без пауз, потом реже (экономия CPU)
      const back = AD.fails >= 3 ? Math.min(6000, 700 * Math.pow(1.6, AD.fails - 2)) : 0; // много неудач подряд — реже
      AD.next = performance.now() + Math.max(back, inSub ? 1500 : lost < 20000 ? 700 : lost < 60000 ? 2000 : 4000);
      renderStatus();
    }
    return r;
  }
  // долгий поиск по всем картам: персонаж успел отойти — уточняем место на свежем кадре (только по найденной карте)
  async function refreshPos(r) {
    if (!r || !r.top || r.ms < 900) return;
    const j = judge(r);
    if (!j || j.top.score < 0.58) return;
    const t = j.top;
    const cands = detCands().filter(c => c.mid === t.mid).map(c => ({ ...c, group: 0 }));
    if (!cands.length) return;
    const r2 = await tracker.detectMap(cands, {}).catch(() => null);
    const n = r2 && r2.top;
    if (n && n.mid === t.mid && n.floor === t.floor && n.score >= Math.max(0.58, t.score - 0.12) && near(n, t, 1.2)) { t.x = n.x; t.y = n.y; }
  }
  // одинаковая местность на двух картах (разные этапы сюжета одной локации)
  function sameSize(a, b) {
    const fa = (S.mapById.get(a.mid) || { overlays: [] }).overlays.find(o => o.id === a.floor), fb = (S.mapById.get(b.mid) || { overlays: [] }).overlays.find(o => o.id === b.floor);
    return !!(fa && fb && fa.size === fb.size);
  }
  function near(a, b, f) { return Math.hypot(a.x - b.x, a.y - b.y) < (a.D0 || 200) * f; }
  function judge(r) {
    if (!r || !r.top || (r.sd != null && r.sd < 10)) return null; // мини-карта почти однотонная — по ней не определить
    if (r.sd != null && r.sd > 72) return null; // слишком контрастно для мини-карты — скорее всего, меню или окно игры
    let top = r.top, margin = r.margin;
    const sec = r.second;
    if (sec && sec.mid !== top.mid && top.score - sec.score < 0.05 && near(top, sec, 0.4) && sameSize(top, sec)) {
      const alt = (r.results || []).find(x => !((x.mid === top.mid || x.mid === sec.mid) && near(x, top, 0.5)));
      margin = top.score - (alt ? alt.score : 0);
      const rec = recentMids(), pr = (x) => x.mid === S.trackMid ? -1 : (rec.indexOf(x.mid) >= 0 ? rec.indexOf(x.mid) : 99);
      if (pr(sec) < pr(top)) top = sec;
    }
    return { top, margin };
  }
  // был ли загрузочный экран (мини-карта скрыта) после последней уверенной позиции
  function loadedSinceOk() { return !!(AD.hidN >= 2 && (AD.hidTo || 0) > (S.lastOkAt || 0) && AD.hidTo - (AD.hidFrom || 0) >= 300); }
  // насколько правдоподобна смена карты: после загрузочного экрана — обычное дело (телепорт),
  // без него персонаж почти всегда там же (вошёл в помещение, 2D-уровень, катсцена) — чужую карту только после проверки
  function plaus(top, margin) {
    const now = performance.now();
    const tm = S.mapById.get(AD.probe ? AD.probe.back : S.trackMid), mp = S.mapById.get(top.mid);
    const known = tm && S.lastOkAt && S.lastOkAt > (S.trackStartedAt || 0) && now - S.lastOkAt < 90000;
    const strong = top.score >= 0.65 && margin >= 0.07;
    const k = (top.k > 0 ? top.k : mapScaleFor(top.mid).k) || 0.006;
    if (!known) return { direct: strong, need: 2, minS: 0.5, moveNeed: 0 }; // где персонаж был — неизвестно (только включили слежение)
    const sameW = !!(mp && tm.wid === mp.wid), recent = recentMids().includes(top.mid);
    if (loadedSinceOk()) return { direct: strong && (sameW || recent || (top.score >= 0.72 && margin >= 0.1)), need: strong ? 2 : 3, minS: 0.5, moveNeed: strong ? 0 : 0.06 / k, loaded: true };
    const nearP = !!(AD.portal && now - AD.portal.at < 15000);
    return { direct: false, hold: nearP, need: sameW || recent ? 3 : 4, minS: Math.max(0.55, top.score - 0.12), moveNeed: 0.12 / k };
  }
  function handleDetect(r, manual, weak) {
    const j = judge(r);
    if (!j) return false;
    const { top, margin } = j, now = performance.now();
    // пока искали, слежение снова нашло персонажа — ответ устарел
    if (!manual && !weak && (S.lastOkAt || 0) > (AD.detAt || 0) && trackOk(1500)) return false;
    const strong = top.score >= 0.65 && margin >= 0.07;
    const other = top.mid !== S.trackMid;
    const pl = other ? plaus(top, margin) : null;
    if (other) AD.log.push({ at: Math.round(now), pl: { d: pl.direct, h: !!pl.hold, n: pl.need, l: !!pl.loaded, mid: top.mid, s: +top.score.toFixed(3), m: +margin.toFixed(3) } });
    // слежение ещё идёт (слабо) — вмешиваемся только при уверенном ответе: другая карта или другое место
    if (weak) {
      const lp = AD.lastPos;
      if (!strong || (!other && lp && lp.floor === top.floor && near(top, lp, 0.6))) return false;
      if (!other || pl.direct) { switchTo(top); return true; }
      if (!AD.probe && !pl.hold && top.score >= 0.75 && margin >= 0.12) { probe(top, [], undefined, pl); return true; }
      return false;
    }
    // средняя уверенность — нужен второй кадр с тем же ответом после того, как персонаж сдвинулся
    const medium = top.score >= 0.58 && margin >= 0.04;
    AD.hist = AD.hist.filter(h => now - h.at < 9000);
    const prev = medium && AD.hist.find(h => h.mid === top.mid && h.floor === top.floor && near(h, top, 0.9) && !near(h, top, 0.03));
    if (medium) AD.hist.push({ at: now, mid: top.mid, floor: top.floor, x: top.x, y: top.y, D0: top.D0 });
    if (strong || (prev && top.score >= 0.62)) {
      if (!other || pl.direct || (manual && strong)) { switchTo(top, manual); return true; }
      // другая карта без загрузочного экрана — сначала тихо проверяем слежением (карта на экране не меняется)
      if (!AD.probe && !pl.hold) { probe(top, closeAlts(r, top), undefined, pl); return true; }
      return false;
    }
    // несколько карт подходят почти одинаково хорошо — проверим их слежением по очереди
    const close = new Set((r.results || []).filter(x => x.score >= top.score - 0.06).map(x => x.mid));
    const moving = now - (AD.movedAt || 0) < 2500;
    const alts = !medium && moving && top.score >= 0.8 && close.size <= 3 && !(r.sd != null && (r.sd < 20 || r.sd > 65)) ? closeAlts(r, top) : null;
    if (!medium && !alts) return false;
    // та же карта — просто подсказываем слежению, где искать (оно само проверит точно)
    if (!other) { tracker.seedPos(top.x, top.y, top.floor); AD.reseedAt = now; return true; }
    // другая карта, но уверенность средняя — сначала тихо проверяем слежением, карту на экране пока не меняем
    if (other && !AD.probe && moving && !portalKey(now) && !pl.hold) { probe(top, alts || closeAlts(r, top), undefined, pl); return true; }
    return false;
  }
  // другие места с почти таким же совпадением (другие карты или другое место той же карты)
  function closeAlts(r, top) {
    const out = [], now = performance.now();
    for (const x of r.results || []) {
      if (x === top || x.score < top.score - 0.06 || x.score < 0.6) continue;
      if (x.mid === top.mid ? (x.floor === top.floor && near(x, top, 0.35)) : (AD.black.get(x.mid) || 0) > now) continue;
      if (out.some(o => o.mid === x.mid && o.floor === x.floor && near(o, x, 0.35))) continue;
      out.push(x);
      if (out.length >= 2) break;
    }
    return out;
  }
  function probe(top, rest, back, pl) {
    const mp = S.mapById.get(top.mid);
    if (!mp || !S.trackMid) return;
    if (top.k > 0 && mapScaleFor(top.mid).src === 'guess') S.detK[top.mid] = top.k;
    for (const c of rest || []) if (c.k > 0 && mapScaleFor(c.mid).src === 'guess') S.detK[c.mid] = c.k;
    const q = pl || plaus(top, 0.1);
    AD.probe = { mid: top.mid, at: performance.now(), readyAt: 0, nf: 0, back: back || S.trackMid, ok: 0, rest: rest || [], need: q.need || 2, minS: q.minS || 0.5, moveNeed: q.moveNeed || 0 };
    trackMap(mp, top.floor, { x: top.x, y: top.y, floor: top.floor });
  }
  function switchTo(top, manual) {
    const mp = S.mapById.get(top.mid);
    if (!mp) return;
    AD.hist = []; AD.fails = 0;
    if (top.k > 0 && mapScaleFor(top.mid).src === 'guess') S.detK[top.mid] = top.k;
    const seed = { x: top.x, y: top.y, floor: top.floor };
    if (top.mid === S.trackMid && !(S.cur.map && S.cur.map.sub)) {
      // та же карта (телепорт внутри локации) — сразу ставим позицию
      const ms = mapScaleFor(top.mid); tracker.setConfig({ mapK: ms.k, scaleMode: ms.mode });
      tracker.seedPos(top.x, top.y, top.floor); AD.reseedAt = performance.now();
      if (S.cur.mid === top.mid) showSeed(top);
      return;
    }
    S.subFrom = null; S.subAuto = false;
    // прежняя смена ещё не подтвердилась — «вернуться» нужно на карту, где персонаж был до неё
    const back = AD.pend && AD.pend.back ? AD.pend.back : AD.probe ? AD.probe.back : S.trackMid;
    AD.probe = null;
    AD.pend = { mid: top.mid, at: performance.now(), readyAt: 0, back, backSid: S.cur.mid === back ? S.cur.sid : undefined, manual: !!manual };
    selectMap(top.mid, { sid: top.floor, seed, auto: true });
    S.mapSwitchAt = performance.now();
    showSeed(top);
    toast(`Вы в локации «${mapName(mp)}»`, { kind: 'good' });
  }
  // персонаж на месте, найденном при определении локации (пока слежение не подтвердит — полупрозрачный)
  function showSeed(top) {
    if (S.cur.mid !== top.mid) return;
    if (top.floor !== S.cur.sid && S.cur.map.overlays.some(o => o.id === top.floor)) setFloor(top.floor);
    const ll = pxToLatLng(S.cur.overlay, top.x, top.y);
    S.player = { lat: ll.lat, lng: ll.lng, x: top.x, y: top.y, floor: top.floor, score: top.score, at: performance.now() - 1450, heading: null, seed: true };
    drawPlayer();
    if (S.settings.tracking.follow) map.setView(ll, map.getZoom(), { animate: false });
  }

  // «Прошёл вплотную» — отметка без нажатия клавиши (по желанию, выключено по умолчанию)
  function walkMark() {
    const am = S.settings.autoMark;
    if (!am.enabled || !am.walk || !S.player) return;
    if (S.player.score < (S.settings.tracking.minScore || 0.38) + 0.1) return;
    const mp = S.cur.map, upp = unitsPerPx(S.cur.overlay);
    const rU = amWalkPx() * upp;
    for (const m of S.byMid.get(mp.mid) || []) {
      if (isFound(m.id) || !visibleType(m) || !scopeFilter(m)) continue;
      if (mp.overlays.length > 1 && mp.overlays.some(o => o.id === m.sid) && m.sid !== S.player.floor) continue;
      if (Math.hypot(m.lat - S.player.lat, m.lng - S.player.lng) > rU) continue;
      // требуем 2 подряд кадра рядом с меткой, чтобы не срабатывать на «прыжках» позиции
      if (S.walkCand !== m.id) { S.walkCand = m.id; return; }
      S.walkCand = null;
      setFound([m.id], true, { toast: '✓ Пройдено: ' + mTitle(m), sound: true });
      flashMarker(m);
      return;
    }
    S.walkCand = null;
  }

  async function setTracking(on) {
    const v = typeof on === 'boolean' ? on : !tracker.running;
    if (v) {
      saveSettingsSoon({ tracking: { enabled: true } });
      if (!S.settings.tracking.calib) {
        updateButtons();
        showCalibIntro();
        return;
      }
      tracker.setConfig(trackerCfg());
      try {
        await tracker.start();
        S.trackStartedAt = performance.now();
        AD.fails = 0; AD.hist = []; AD.next = 0;
        warmDetector();
        tracker.paused = !!(S.meta.win32 && !S.gameFocused && S.settings.tracking.pauseUnfocused);
        toast('Отслеживание позиции включено');
      } catch (e) {
        toast('Не удалось запустить захват экрана: ' + e.message, { kind: 'bad', timeout: 5000 });
        saveSettingsSoon({ tracking: { enabled: false } });
      }
    } else {
      tracker.stop();
      tracker.resetDetector(); // освобождаем память поиска локации
      AD.busy = false; AD.probe = null; AD.pend = null;
      S.player = null; clearPlayer();
      saveSettingsSoon({ tracking: { enabled: false } });
      toast('Отслеживание позиции выключено');
    }
    updateButtons(); renderStatus(); refreshPanelSoon(); radarSoon();
  }

  function showCalibIntro() {
    modal(`<h3>Настройка отслеживания позиции</h3>
      <p>Программа будет смотреть на <b>мини-карту игры</b> (левый верхний угол экрана), находить ваше место на карте и сама отмечать сундук, когда вы нажмёте <kbd>${esc(S.settings.autoMark.key)}</kbd> рядом с ним.</p>
      <ul>
        <li>Игра должна быть в режиме <b>«Оконный»</b> или <b>«Полноэкранный без рамки»</b> на выбранном мониторе.</li>
        <li>Нажмите «Сделать снимок» — через 3 секунды будет сделан снимок экрана. Переключитесь в игру, чтобы мини-карта была видна.</li>
        <li>Затем обведите кругом мини-карту и нажмите Enter.</li>
      </ul>
      <div class="btns"><button class="btn" data-a="no">Позже</button><button class="btn primary" data-a="yes">Сделать снимок через 3 с</button></div>`, (box, close) => {
      box.querySelector('[data-a=no]').onclick = close;
      box.querySelector('[data-a=yes]').onclick = () => { close(); startCalibration(); };
    });
  }

  function startCalibration() {
    toast('Снимок экрана через 3 секунды — переключитесь в игру', { timeout: 3000 });
    api.invoke('calib:open', { displayId: S.settings.tracking.displayId, delay: 3000 });
  }

  async function findScaleNow() {
    if (!tracker.running) { toast('Сначала включите отслеживание позиции'); return; }
    toast('Подбор масштаба… (несколько секунд)', { timeout: 4000 });
    try {
      const r = await tracker.findScale(false);
      if (r.ok) {
        await saveSettings({ tracking: { scale: r.k, mapScales: { ...(S.settings.tracking.mapScales || {}), [S.trackMid || S.cur.mid]: +r.k.toFixed(6) } } });
        tracker.setConfig({ scaleK: r.k, mapK: r.k, scaleMode: 'fixed' });
        toast(`Масштаб найден (уверенность ${(r.score * 100).toFixed(0)}%)`, { kind: 'good' });
      } else {
        toast('Не удалось уверенно подобрать масштаб. Встаньте в игре рядом со стенами/поворотами и повторите.', { kind: 'bad', timeout: 6000 });
      }
    } catch (e) { toast(e.message, { kind: 'bad' }); }
    refreshPanelSoon();
  }

  // «Определить локацию» вручную (меню ⋯ / горячая клавиша)
  function detectMap() { return runDetect(true); }

  // ---------- маршрут по неотмеченным меткам текущего этажа ----------
  const routeLayer = L.layerGroup().addTo(map);
  const routeNumLayer = L.layerGroup().addTo(map);
  function routeCandidates() {
    const sc = (S.settings.route && S.settings.route.scope) || 'chests';
    const base = S.shown.filter(m => !isFound(m.id) && !isLater(m.id) && markable(m) && (sc === 'chests' ? m.type === 'o17' : (m.level >= 6 || m.custom)));
    // «дочистить локацию» — маршрут только по оставшимся сундукам
    if (S.cleanup && S.cleanup.mid === S.cur.mid) { const c = base.filter(m => S.cleanup.ids.has(m.id)); if (c.length) return c; }
    return base;
  }
  // длина жадного пути (для выбора стартового якоря)
  function nnLen(st, pts) {
    const left = pts.slice(); let cur = st, L = 0;
    while (left.length) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < left.length; i++) { const d = (left[i].lat - cur.lat) ** 2 + (left[i].lng - cur.lng) ** 2; if (d < bd) { bd = d; bi = i; } }
      L += Math.sqrt(bd); cur = left.splice(bi, 1)[0];
    }
    return L;
  }
  // лучший пространственный якорь для начала маршрута (телепортироваться — и сразу по пути)
  const ANCHOR_TYPE = 'o24';
  function bestAnchor(cands) {
    if (!cands.length) return null;
    const anchors = (S.byMid.get(S.cur.mid) || []).filter(m => m.type === ANCHOR_TYPE && onCurFloor(m));
    let best = null;
    for (const a of anchors) { const L = nnLen(a, cands); if (!best || L < best.L) best = { a, L }; }
    return best && best.a;
  }
  // 2.1: телепорт к якорю ≈ 120 м бега (меню + загрузка ≈ 10 с); без известного масштаба — 6% размера этажа
  const TP_METERS = 120;
  function metersPerUnit() {
    try {
      const k = S.cur.mid === S.trackMid ? curK() : mapScaleFor(S.cur.mid).k; if (!(k > 0)) return null;
      const ov = S.cur.map.overlays, o = ov.find(x => x.id === S.cur.sid) || ov[0]; if (!o) return null;
      const a = latLngToPx(o, 0, 0), b = latLngToPx(o, 0, 1);
      const v = Math.hypot(b.x - a.x, b.y - a.y) * k * (hudCfg().meters || 30);
      return v > 0 ? v : null;
    } catch (e) { return null; }
  }
  function routeTpCtx(cands) {
    if (!S.cur.map || (S.settings.route && S.settings.route.tp === false) || cands.length < 2) return null;
    const anchors = (S.byMid.get(S.cur.mid) || []).filter(m => m.type === ANCHOR_TYPE && onCurFloor(m));
    if (!anchors.length) return null;
    const mpu = metersPerUnit();
    let T = mpu ? TP_METERS / mpu : 0;
    if (!(T > 0)) { const b = overlayBounds(S.cur.overlay); T = 0.06 * Math.hypot(b.getNorth() - b.getSouth(), b.getEast() - b.getWest()); }
    const near = new Map();
    for (const m of cands) {
      let ba = null, bd = Infinity;
      for (const a of anchors) { const d = Math.hypot(a.lat - m.lat, a.lng - m.lng); if (d < bd) { bd = d; ba = a; } }
      near.set(m, { a: ba, d: bd });
    }
    return { T, near };
  }
  // ближайший сосед + улучшение 2-opt (путь с фиксированным началом, без возврата);
  // с tp: переход к точке = min(пешком, телепорт к ближайшему к ней якорю + пешком от него)
  function solveRoute(st, pts, tp) {
    const n = pts.length;
    if (!n) return [];
    const D = (a, b) => Math.hypot(a.lat - b.lat, a.lng - b.lng);
    const E = tp ? (a, b) => { const x = tp.near.get(b), d = D(a, b); return x ? Math.min(d, tp.T + x.d) : d; } : D;
    const P = [{ lat: st.lat, lng: st.lng }];
    const left = pts.slice();
    let cur = P[0];
    while (left.length) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < left.length; i++) { const d = E(cur, left[i]); if (d < bd) { bd = d; bi = i; } }
      cur = left.splice(bi, 1)[0];
      P.push(cur);
    }
    // префиксные суммы: F — путь в прямом направлении, B — тот же участок задом наперёд (с телепортами стоимость несимметрична)
    let F, B;
    const pre = () => { F = [0]; B = [0]; for (let t = 0; t < P.length - 1; t++) { F.push(F[t] + E(P[t], P[t + 1])); B.push(B[t] + E(P[t + 1], P[t])); } };
    pre();
    const t0 = performance.now();
    let improved = true;
    while (improved && performance.now() - t0 < 80) {
      improved = false;
      for (let i = 0; i < P.length - 2; i++) {
        const a = P[i], b = P[i + 1], eab = E(a, b);
        for (let j = i + 2; j < P.length; j++) {
          const c = P[j], d = P[j + 1];
          const delta = E(a, c) + (d ? E(b, d) - E(c, d) : 0) - eab + (tp ? (B[j] - B[i + 1]) - (F[j] - F[i + 1]) : 0);
          if (delta < -1e-9) {
            for (let x = i + 1, y = j; x < y; x++, y--) { const tmp = P[x]; P[x] = P[y]; P[y] = tmp; }
            if (tp) pre();
            improved = true;
            break;
          }
        }
      }
    }
    return P.slice(1);
  }
  // какие переходы маршрута быстрее через телепорт: [якорь | null] для каждой точки
  function routeLegs(st, order, tp) {
    if (!tp) return order.map(() => null);
    let prev = st;
    return order.map(m => { const x = tp.near.get(m), d = Math.hypot(m.lat - prev.lat, m.lng - prev.lng); prev = m; return x && tp.T + x.d < d - 1e-9 ? x.a : null; });
  }
  // 2.1: другие этажи текущей локации, где маршруту ещё есть что собирать
  function routeOk(m) {
    const sc = (S.settings.route && S.settings.route.scope) || 'chests';
    return !isFound(m.id) && !isLater(m.id) && markable(m) && (sc === 'chests' ? m.type === 'o17' : ((m.level >= 6 || m.custom) && visibleType(m)));
  }
  function routeNextFloors() {
    const mp = S.cur.map;
    if (!mp || mp.overlays.length < 2) return [];
    const cnt = new Map();
    for (const m of S.byMid.get(S.cur.mid) || []) if (m.sid != null && m.sid !== S.cur.sid && routeOk(m)) cnt.set(m.sid, (cnt.get(m.sid) || 0) + 1);
    const lc = floorLevel(mp, S.cur.sid), ci = mp.overlays.findIndex(o => o.id === S.cur.sid);
    return mp.overlays.map((o, i) => ({ sid: o.id, i, n: cnt.get(o.id) || 0, name: floorLabel(o, i), gap: (() => { const l = floorLevel(mp, o.id); return lc != null && l != null ? Math.abs(l - lc) : Math.abs(i - ci); })() }))
      .filter(x => x.n && x.sid !== S.cur.sid).sort((a, b) => a.gap - b.gap || b.n - a.n);
  }
  // v2.0: примерное время на маршрут (бег ≈7 м/с + ≈6 с на каждый сундук); нужен известный масштаб мини-карты
  function routeEta() {
    try {
      const r = S.route; if (!r || !r.pts.length || !S.cur.map) return '';
      const k = S.cur.mid === S.trackMid ? curK() : mapScaleFor(S.cur.mid).k; if (!(k > 0)) return '';
      const ov = S.cur.map.overlays, o = ov.find(x => x.id === S.cur.sid) || ov[0]; if (!o) return '';
      let px = 0, prev = latLngToPx(o, r.start.lat, r.start.lng), ntp = 0;
      r.pts.forEach((m, i) => { const a = r.legs && r.legs[i]; if (a) { prev = latLngToPx(o, a.lat, a.lng); ntp++; } const p = latLngToPx(o, m.lat, m.lng); px += Math.hypot(p.x - prev.x, p.y - prev.y); prev = p; });
      const meters = px * k * (hudCfg().meters || 30);
      const min = Math.max(1, Math.round((meters / 7 + r.pts.length * 6 + ntp * 12) / 60));
      return ' · ' + TT('≈{n} мин', { n: min });
    } catch (e) { return ''; }
  }
  let routeT = null;
  function routeChanged() { if (!S.settings.route || !S.settings.route.on) return; clearTimeout(routeT); routeT = setTimeout(() => computeRoute(true), 120); }
  function computeRoute(quiet) {
    routeLayer.clearLayers(); routeNumLayer.clearLayers();
    if (!S.settings.route || !S.settings.route.on || !S.cur.map) { S.route = null; renderStatus(); return; }
    const rs = S.settings.route.start || 'auto';
    const tracking = !!(tracker.running && playerFresh(5000) && S.player);
    const cands = routeCandidates();
    let st, from = 'center', anchor = null;
    if (tracking && rs !== 'anchor') { st = L.latLng(S.player.lat, S.player.lng); from = 'player'; }
    else {
      anchor = rs !== 'center' ? bestAnchor(cands) : null;
      if (anchor) { st = L.latLng(anchor.lat, anchor.lng); from = 'anchor'; }
      else if (tracking) { st = L.latLng(S.player.lat, S.player.lng); from = 'player'; }
      else st = map.getCenter();
    }
    const fromPlayer = from === 'player';
    const tp = routeTpCtx(cands);
    const order = solveRoute(st, cands, tp);
    const legs = routeLegs(st, order, tp);
    const prev = S.route;
    const prevFirst = prev && prev.ids[0];
    const next = routeNextFloors();
    S.route = { ids: order.map(m => m.id), pts: order, legs, fromPlayer, from, anchor: anchor && anchor.id, start: st, next, mid: S.cur.mid, sid: S.cur.sid };
    if (order.length) {
      // пешие участки — пунктиром; телепорт — значок «ТП» на якоре и новый участок от него
      let seg = [st];
      const segs = [];
      order.forEach((m, i) => { if (legs[i]) { segs.push(seg); seg = [[legs[i].lat, legs[i].lng]]; } seg.push([m.lat, m.lng]); });
      segs.push(seg);
      for (const g of segs) if (g.length > 1) L.polyline(g, { className: 'route-line', interactive: false }).addTo(routeLayer);
      L.polyline([legs[0] ? [legs[0].lat, legs[0].lng] : st, [order[0].lat, order[0].lng]], { className: 'route-first', interactive: false }).addTo(routeLayer);
      const seen = new Set();
      legs.forEach((a, i) => {
        if (!a || seen.has(a.id)) return; seen.add(a.id);
        L.marker([a.lat, a.lng], { icon: L.divIcon({ className: 'route-tp' + (i === 0 ? ' first' : ''), html: `<i></i><b>${esc(TT('ТП'))} → ${i + 1}</b>`, iconSize: [34, 34], iconAnchor: [17, 17] }), interactive: false, keyboard: false, zIndexOffset: 4400 }).addTo(routeLayer);
      });
      if (anchor) L.marker(st, { icon: L.divIcon({ className: 'route-start', html: `<i></i><b>${esc(TT('старт'))}</b>`, iconSize: [40, 40], iconAnchor: [20, 20] }), interactive: false, keyboard: false, zIndexOffset: 4500 }).addTo(routeLayer);
    }
    routeLabels();
    renderStatus();
    if (S.lastClustered && prevFirst !== S.route.ids[0]) renderMarkersSoon();
    const goNext = next.length ? { label: TT('Перейти: {f}', { f: next[0].name }), fn: () => setFloor(next[0].sid) } : null;
    if (!quiet) {
      const n = order.length, ch = S.settings.route.scope === 'chests';
      const what = ch ? PL(n, 'сундук', 'сундука', 'сундуков', 'chest', 'chests') : PL(n, 'метка', 'метки', 'меток', 'marker', 'markers');
      const fromTxt = from === 'player' ? TT('от вашей позиции') : from === 'anchor' ? TT('от пространственного якоря (отмечен «старт») — телепортируйтесь к нему') : TT('от центра карты');
      const ntp = legs.filter(Boolean).length;
      const tail = (ntp ? ' · ' + TT('телепортов по пути: {n}', { n: ntp }) : '') + (n && next.length ? ' · ' + TT('потом: {f}', { f: next[0].name }) : '');
      if (n) toast(TT('Маршрут: {n} {w} {from}', { n, w: what, from: fromTxt }) + tail, { timeout: from === 'anchor' || ntp ? 5500 : 2600 });
      else if (goNext) toast(TT('На этом этаже всё собрано. Дальше: {f} — ещё {n}', { f: next[0].name, n: next[0].n }), { kind: 'good', timeout: 8000, action: goNext });
      else toast('На этом этаже всё собрано — маршрут пуст', { kind: 'good' });
    } else if (!order.length && goNext && prev && prev.ids.length && prev.mid === S.cur.mid && prev.sid === S.cur.sid) {
      // этаж только что дочищен — предлагаем следующий
      toast(TT('Этаж собран! Дальше: {f} — ещё {n}', { f: next[0].name, n: next[0].n }), { kind: 'good', timeout: 9000, action: goNext });
    }
  }
  function routeLabels() {
    routeNumLayer.clearLayers();
    if (!S.route || !S.route.pts.length) return;
    const z = map.getZoom();
    const lim = z >= (S.settings.clusterZoom || 9.5) ? 400 : 12;
    S.route.pts.slice(0, lim).forEach((m, i) => {
      L.marker([m.lat, m.lng], { icon: L.divIcon({ className: 'route-num' + (i === 0 ? ' first' : ''), html: String(i + 1), iconSize: [18, 14], iconAnchor: [-5, 22] }), interactive: false, keyboard: false, zIndexOffset: 4000 - i }).addTo(routeNumLayer);
    });
  }
  function toggleRoute(on) {
    const v = typeof on === 'boolean' ? on : !(S.settings.route && S.settings.route.on);
    saveSettingsSoon({ route: { on: v } });
    computeRoute(false);
    if (!v) toast('Маршрут выключен');
    updateButtons(); refreshPanelSoon();
  }

  // ---------- v1.7: подсказки у мини-карты (HUD) ----------
  const TT = (s, v) => (window.T ? window.T(s, v) : String(s).replace(/\{(\w+)\}/g, (x, k) => (v && v[k] != null ? v[k] : x)));
  const PL = (n, a, b, c, e1, e2) => (window.I18N ? I18N.plural(n, a, b, c, e1, e2) : a);
  const hudCfg = () => S.settings.hud || {};
  // этажи: какой выше, какой ниже (по подписи 1F / 2F / B1 / -1; диорама и прочее — без направления)
  function floorLevel(mp, sid) {
    const i = mp.overlays.findIndex(o => o.id === sid);
    if (i < 0) return null;
    const l = mp.overlays[i].label || '';
    let r;
    if ((r = /^(\d+)F$/i.exec(l))) return +r[1];
    if ((r = /^B(\d+)$/i.exec(l))) return -r[1];
    if ((r = /^-(\d+)$/.exec(l))) return -r[1];
    if (l) return null;
    return i + 1;
  }
  // 1 — этаж b выше a, -1 — ниже, 2 — другой этаж без понятного направления
  function floorRel(mp, a, b) {
    if (!mp || a == null || b == null || a === b || mp.overlays.length < 2) return 0;
    if (!mp.overlays.some(o => o.id === b)) return 0;
    const la = floorLevel(mp, a), lb = floorLevel(mp, b);
    if (la == null || lb == null || la === lb) return 2;
    return lb > la ? 1 : -1;
  }
  function floorRelText(rel) { return rel === 1 ? TT('↑ этажом выше') : rel === -1 ? TT('↓ этажом ниже') : rel === 2 ? TT('⇅ на другом этаже') : ''; }
  // расстояние: в радиусах мини-карты (точно) и в метрах (примерно: радиус мини-карты ≈ hud.meters м)
  function mmFrac(dpx) { const k = curK(); return k ? dpx * k : null; }
  function metersOf(dpx) { const f = mmFrac(dpx); return f == null ? null : f * (hudCfg().meters || 30); }
  function fmtM(m) { if (m == null) return ''; if (m < 3) return TT('рядом'); return TT('≈{n} м', { n: m < 100 ? Math.round(m) : Math.round(m / 10) * 10 }); }
  const hudColor = (m) => isChest(m) ? TIERS[tierOf(m) || 1].color : (m.custom ? '#9d86ff' : '#45d0bf');
  function hudScope(m) { const sc = hudCfg().scope || 'chests'; return sc === 'chests' ? isChest(m) : (isChest(m) || m.custom || (m.level >= 6 && !NOT_ITEM[m.type] && !PORTAL_TYPES[m.type])); }
  // позиция персонажа для подсказок — на карте, где он отслеживается (даже если в оверлее открыта другая)
  function hudPos() {
    if (!tracker.running || AD.probe) return null;
    if (S.player && playerFresh(2500) && S.cur.mid === S.trackMid && S.cur.map && !S.cur.map.sub) return { mid: S.cur.mid, x: S.player.x, y: S.player.y, floor: S.player.floor };
    const lp = AD.lastPos;
    if (lp && performance.now() - lp.at < 2500 && lp.mid === S.trackMid && !(S.cur.map && S.cur.map.sub && S.cur.mid === lp.mid)) return { mid: lp.mid, x: lp.x, y: lp.y, floor: lp.floor };
    return null;
  }
  const inCleanup = (m) => !!(S.cleanup && S.cleanup.mid === m.mid && S.cleanup.ids.has(m.id));
  // кандидаты рядом с персонажем: смещение в px карты, этаж относительно персонажа
  function hudCands(pos, filter) {
    const mp = S.mapById.get(pos.mid);
    if (!mp) return [];
    const o = mp.overlays.find(x => x.id === pos.floor) || mp.overlays[0];
    const out = [];
    for (const m of S.byMid.get(pos.mid) || []) {
      if (isFound(m.id) || isLater(m.id) || !markable(m)) continue;
      if (!(visibleType(m) || inCleanup(m))) continue;
      if (filter ? !filter(m) : !hudScope(m)) continue;
      const p = latLngToPx(o, m.lat, m.lng);
      const dx = p.x - pos.x, dy = p.y - pos.y;
      out.push({ m, dx, dy, d: Math.hypot(dx, dy), rel: floorRel(mp, pos.floor, m.sid) });
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  }
  // цель стрелки: следующая точка маршрута, иначе ближайшая на этом этаже, иначе — на другом
  function hudTarget(pos, cands) {
    if (S.route && S.route.fromPlayer && S.route.ids.length && S.cur.mid === pos.mid) {
      const c = cands.find(x => x.m.id === S.route.ids[0]);
      if (c) return c;
    }
    return cands.find(x => !x.rel) || cands[0] || null;
  }

  // карточка с фото и советом при приближении к сундуку
  const tipCache = new Map();
  const CARD = { id: null, at: 0, seen: new Map() };
  function loadTip(m) {
    const old = tipCache.get(m.id);
    if (old && !(old.fail && performance.now() - old.at > 20000)) return;
    tipCache.set(m.id, { pending: true });
    const fail = () => tipCache.set(m.id, { fail: true, at: performance.now() });
    api.invoke('marker:tips', { type: m.type, id: m.id }).then((r) => {
      if (!r || r.error) return fail();
      const items = (r && r.items) || [];
      const ph = items.find(x => x.img);
      const tp = items.find(x => x.text && x.text.trim().length > 2 && !/^see attached image/i.test(x.text.trim()));
      tipCache.set(m.id, { img: ph ? 'app://photo/' + ph.img : null, photos: items.filter(x => x.img), tip: tp ? tp.text.trim().replace(/\s+/g, ' ').slice(0, 240) : null });
      radarSoon();
      if (S.panel === 'left') PANELS.left.tip(m.id);
    }, fail);
  }
  function hudCard(tg) {
    const h = hudCfg(), now = performance.now();
    if (!h.card || S.settings.tips === false) { CARD.id = null; return null; }
    const lim = (h.cardDist || 20) / (h.meters || 30); // в радиусах мини-карты
    const f = tg && !tg.rel ? mmFrac(tg.d) : null;
    if (CARD.id && (!tg || CARD.id !== tg.m.id || isFound(CARD.id) || f == null || f > lim * 1.8 || now - CARD.at > 45000)) CARD.id = null;
    if (!CARD.id && tg && f != null && f <= lim && !tg.m.custom && !hoyoMarker(tg.m) && !(CARD.seen.get(tg.m.id) > now - 600000)) {
      CARD.id = tg.m.id; CARD.at = now; CARD.seen.set(tg.m.id, now); loadTip(tg.m);
    }
    if (!CARD.id) return null;
    if (tg && tg.m.id === CARD.id) loadTip(tg.m);
    const r = tipCache.get(CARD.id);
    if (!r || r.pending || (!r.img && !r.tip)) return null;
    const m = tg.m, tier = tierOf(m);
    return { title: tier ? TT(TIERS[tier].one) : mTitle(m), c: hudColor(m), sub: [floorOf(m), fmtM(metersOf(tg.d))].filter(Boolean).join(' · '), img: r.img, tip: r.tip, credit: TT('фото и советы — игроки star-rail-map') };
  }

  // v2.0: тихий звук, когда подходите к несобранному сундуку (один раз на сундук за 10 минут)
  const NEAR = new Map();
  function nearChime(tg) {
    const h = hudCfg();
    if (h.sound === false || !tg || tg.rel || !isChest(tg.m) || isFound(tg.m.id)) return;
    const f = mmFrac(tg.d); if (f == null) return;
    const lim = (h.cardDist || 20) / (h.meters || 30), now = performance.now();
    if (f > lim || NEAR.get(tg.m.id) > now - 600000) return;
    NEAR.set(tg.m.id, now);
    if (NEAR.size > 300) NEAR.delete(NEAR.keys().next().value);
    try {
      actx = actx || new AudioContext();
      const t0 = actx.currentTime;
      [[1319, 0], [1760, 0.12]].forEach(([fq, dt]) => {
        const o = actx.createOscillator(), g = actx.createGain(), t = t0 + dt;
        o.type = 'sine'; o.frequency.setValueAtTime(fq, t);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.5);
      });
    } catch (e) { /* ignore */ }
  }

  // «вы прошли мимо сундука»: были рядом с несобранным сундуком и ушли, не отметив
  const PASS = new Map(), PASS_DONE = new Set();
  function passTick() {
    const h = hudCfg();
    if (!h.passed) { PASS.clear(); return; }
    const pos = hudPos(), k = curK();
    if (!pos || !k) return;
    const now = performance.now();
    const cands = hudCands(pos, (m) => isChest(m));
    for (const c of cands) {
      if (c.rel || PASS_DONE.has(c.m.id)) continue;
      const f = c.d * k;
      if (f > 0.9) break;
      if (f < 0.2) { const e = PASS.get(c.m.id) || { n: 0 }; e.n++; e.at = now; PASS.set(c.m.id, e); }
    }
    for (const [id, e] of PASS) {
      const m = S.markerById.get(id);
      const c = cands.find(x => x.m.id === id);
      if (!m || isFound(id) || isLater(id) || m.mid !== pos.mid || now - e.at > 180000) { PASS.delete(id); continue; }
      if (!c || c.rel) continue;
      const f = c.d * k;
      if (f < 0.2) continue;
      if (f > 0.75 && e.n >= 2) { PASS.delete(id); PASS_DONE.add(id); remindPassed(m); }
    }
  }
  function remindPassed(m) {
    const now = performance.now();
    S.hudMsg = { kind: 'passed', id: m.id, text: TT('Вы прошли мимо сундука'), until: now + 9000 };
    ding(false);
    toast(TT('Прошли мимо: {name} — его можно ещё забрать', { name: mTitle(m) }), { timeout: 9000, action: { label: TT('✓ Уже собран'), fn: () => setFound([m.id], true, { toast: '✓ Собрано: ' + mTitle(m) }) } });
    radarSoon();
  }

  // индикатор отслеживания: вижу / ищу / потеряла / пауза
  function hudStatus() {
    const s = S.trackStatus, now = performance.now();
    let r;
    if (tracker.paused) r = { k: 'pause', text: TT('Пауза') };
    else if (S.cur.map && S.cur.map.sub && S.cur.mid !== S.trackMid) r = { k: 'pause', text: TT('Внутри уровня') };
    else if (s === 'hidden') r = { k: 'pause', text: TT('Мини-карта скрыта') };
    else if (s === 'error' || s === 'nocalib') r = { k: 'lost', text: TT('Ошибка'), hint: TT('откройте оверлей') };
    else if (hudPos() && trackOk(2000)) r = { k: 'see', text: TT('Вижу') };
    else {
      const lf = lostFor();
      r = lf > 8000 ? { k: 'lost', text: TT('Потеряла'), hint: lf > 20000 ? TT('пройдите немного') : TT('ищу снова…') } : { k: 'search', text: AD.busy ? TT('Ищу локацию…') : TT('Ищу…') };
    }
    if (r.k === 'see') { if (!S.seeSince) S.seeSince = now; r.calm = now - S.seeSince > 6000; } else S.seeSince = 0;
    return r;
  }

  // ---------- окно у мини-карты (подсказки + радар) ----------
  let radarT = null, radarOffSent = false;
  function radarSoon() { if (radarT) return; radarT = setTimeout(() => { radarT = null; sendRadar(); }, 30); }
  function onFloorSid(m, sid) {
    const ov = (S.mapById.get(m.mid) || S.cur.map).overlays;
    return ov.length < 2 || m.sid === sid || !ov.some(o => o.id === m.sid);
  }
  function sendRadar() {
    const h = hudCfg(), r = S.settings.radar || {};
    if (!h.enabled && !r.enabled) { if (!radarOffSent) { radarOffSent = true; api.invoke('hud:update', { visible: false }); } return; }
    radarOffSent = false;
    const visible = !!(tracker.running && S.settings.tracking.calib);
    if (!visible) { api.invoke('hud:update', { visible: false }); return; }
    const pos = hudPos(), k = curK(), now = performance.now();
    const ok = !!(pos && k);
    const out = { visible, ok };
    const tr = window.HSRThemes ? HSRThemes.resolve(S.settings.theme) : null, tv = tr && tr.v;
    out.theme = tv ? { gold: tv.gold, teal: tv.teal, bg: tr.t.light ? null : tv.bg } : null;
    if (h.enabled && h.status !== false) out.st = hudStatus();
    if (S.hudMsg && S.hudMsg.until < now) S.hudMsg = null;
    if (ok) {
      // движение персонажа: окно у мини-карты само плавно сдвигает значки между обновлениями
      const fromP = !!(S.player && S.cur.mid === pos.mid && motionOn() && pos.x === S.player.x && pos.y === S.player.y);
      out.mo = { p: [pos.x * k, pos.y * k], v: fromP ? [MOT.vx * k, MOT.vy * k] : [0, 0], t: Math.round(Date.now() - (fromP ? now - MOT.t : 0)), key: pos.mid + ':' + pos.floor };
      const cands = h.enabled ? hudCands(pos) : [];
      const tg = h.enabled ? hudTarget(pos, cands) : null;
      if (h.enabled && h.icons !== false) {
        out.mm = { items: cands.filter(c => c.d * k < 1.6 || (tg && c === tg)).slice(0, 48).map(c => ({ x: +(c.dx * k).toFixed(4), y: +(c.dy * k).toFixed(4), c: hudColor(c.m), k: isChest(c.m) ? 'c' : 'd', n: tg && c === tg ? 1 : 0, cl: inCleanup(c.m) ? 1 : 0, fl: c.rel })) };
      }
      if (tg && h.arrow !== false) {
        const mt = metersOf(tg.d), f = tg.d * k;
        out.nav = { ang: Math.atan2(tg.dy, tg.dx) * 180 / Math.PI, dist: fmtM(mt), fl: floorRelText(tg.rel), title: (tierOf(tg.m) ? TT(TIERS[tierOf(tg.m)].one) : mTitle(tg.m)) + (S.route && S.route.ids[0] === tg.m.id ? ' · ' + TT(S.route.legs && S.route.legs[0] ? 'маршрут: быстрее телепортом' : 'маршрут') : ''), c: hudColor(tg.m), near: f < 0.2 && !tg.rel };
      }
      if (h.enabled) out.card = hudCard(tg);
      if (h.enabled) nearChime(tg);
      if (S.hudMsg && S.hudMsg.id) {
        const c = cands.find(x => x.m.id === S.hudMsg.id);
        if (!c || isFound(S.hudMsg.id)) S.hudMsg = null;
        else out.msg = { kind: S.hudMsg.kind, text: S.hudMsg.text, sub: [fmtM(metersOf(c.d)), mTitle(c.m)].filter(Boolean).join(' · '), ang: Math.atan2(c.dy, c.dx) * 180 / Math.PI };
      }
      if (h.enabled && S.cleanup && S.cleanup.mid === pos.mid) {
        const rows = hudCands(pos, (m) => S.cleanup.ids.has(m.id)).slice(0, 5);
        out.clean = { title: TT('Дочистить локацию: осталось {n}', { n: S.cleanup.ids.size }), rows: rows.map(c => ({ c: hudColor(c.m), ang: c.rel ? null : Math.atan2(c.dy, c.dx) * 180 / Math.PI, d: c.rel ? floorRelText(c.rel).split(' ')[0] + ' ' + (floorOf(c.m) || '') : fmtM(metersOf(c.d)), t: tierOf(c.m) ? TT(TIERS[tierOf(c.m)].one) : mTitle(c.m) })) };
      }
      if (r.enabled) {
        const mp = S.mapById.get(pos.mid), o = mp.overlays.find(x => x.id === pos.floor) || mp.overlays[0];
        const sc = r.scope || 'chests';
        const items = (S.byMid.get(pos.mid) || [])
          .filter(m => onFloorSid(m, pos.floor) && !isFound(m.id) && !isLater(m.id) && visibleType(m) && markable(m) && (sc === 'chests' ? m.type === 'o17' : (m.level >= 6 || m.custom)))
          .map(m => { const p = latLngToPx(o, m.lat, m.lng); return { m, dx: p.x - pos.x, dy: p.y - pos.y }; })
          .sort((a, b) => (a.dx * a.dx + a.dy * a.dy) - (b.dx * b.dx + b.dy * b.dy))
          .slice(0, clamp(r.count || 6, 1, 20))
          .map(x => ({ dx: Math.round(x.dx), dy: Math.round(x.dy), color: hudColor(x.m) }));
        out.radar = { edge: 1 / k, items, north: UIL === 'en' ? 'N' : 'С' };
      }
    } else if (r.enabled) out.radar = { edge: 160, items: [], north: UIL === 'en' ? 'N' : 'С' };
    if (S.hudMsg && !S.hudMsg.id && !out.msg) out.msg = { kind: S.hudMsg.kind, text: S.hudMsg.text, sub: S.hudMsg.sub, icon: S.hudMsg.icon };
    S.hudOut = out;
    api.invoke('hud:update', out);
  }
  function toggleRadar(on) {
    const v = typeof on === 'boolean' ? on : !(S.settings.radar && S.settings.radar.enabled);
    saveSettings({ radar: { enabled: v } }).then(() => sendRadar());
    toast(v ? (tracker.running ? 'Радар включён (рядом с мини-картой)' : 'Радар включён — появится при включённом отслеживании позиции') : 'Радар выключен');
    refreshPanelSoon();
  }
  function toggleHud(on) {
    const v = typeof on === 'boolean' ? on : !hudCfg().enabled;
    saveSettings({ hud: { enabled: v } }).then(() => sendRadar());
    toast(v ? (tracker.running ? TT('Подсказки у мини-карты включены') : TT('Подсказки у мини-карты включены — появятся при включённом отслеживании позиции')) : TT('Подсказки у мини-карты выключены'));
    refreshPanelSoon();
  }

  // ---------- «Дочистить локацию»: когда сундуков осталось мало ----------
  S.cleanup = null; S.cleanHidden = {}; S.cleanToasted = {};
  function cleanupCheck() {
    const c = S.settings.cleanup || {};
    const mp = S.cur.map;
    let next = null;
    if (c.enabled !== false && mp && !mp.sub) {
      const all = (S.byMid.get(mp.mid) || []).filter(m => isChest(m) && markable(m));
      const left = all.filter(m => !isFound(m.id) && !isLater(m.id));
      if (all.length >= 5 && left.length >= 1 && left.length <= (c.left || 3)) next = { mid: mp.mid, ids: new Set(left.map(m => m.id)) };
    }
    const key = (x) => (x ? x.mid + ':' + [...x.ids].sort().join(',') : '');
    if (key(S.cleanup) === key(next)) { renderCleanCard(); return; }
    const was = S.cleanup;
    S.cleanup = next;
    if (next && (!was || was.mid !== next.mid) && !S.cleanToasted[next.mid]) {
      S.cleanToasted[next.mid] = true;
      const n = next.ids.size;
      toast(TT('Осталось {n} {w} — включён режим «Дочистить локацию»', { n, w: PL(n, 'сундук', 'сундука', 'сундуков', 'chest', 'chests') }), { timeout: 4500 });
    }
    renderMarkersSoon(); renderCleanCard(); routeChanged(); radarSoon();
  }
  let cleanHtml = '';
  function renderCleanCard() {
    let el = $('#cleanCard');
    const cl = S.cleanup;
    if (!cl || cl.mid !== S.cur.mid || S.cleanHidden[cl.mid] || S.settings.compact) { if (el) { el.remove(); cleanHtml = ''; } return; }
    if (!el) { el = document.createElement('div'); el.id = 'cleanCard'; $('#mapwrap').appendChild(el); }
    const pos = hudPos();
    const rows = [...cl.ids].map(id => S.markerById.get(id)).filter(Boolean).map(m => {
      let d = '', rel = 0;
      if (pos && pos.mid === m.mid) {
        const c = hudCands(pos, (x) => x.id === m.id)[0];
        if (c) { rel = c.rel; d = rel ? floorRelText(rel).split(' ')[0] : fmtM(metersOf(c.d)); }
      }
      return { m, d, rel };
    });
    const html = `<div class="cc-h"><span class="ic">🧹</span><b>${esc(TT('Дочистить локацию'))}</b><span class="n">${esc(TT('осталось {n}', { n: cl.ids.size }))}</span><button class="x" data-x="1" title="${esc(TT('Скрыть'))}">×</button></div>` +
      rows.map(r => `<button class="cc-r" data-id="${esc(r.m.id)}" title="${esc(TT('Показать на карте'))}"><img src="${typeIcon('o17')}" alt=""><span class="nm" style="color:${hudColor(r.m)}">${esc(tierOf(r.m) ? TT(TIERS[tierOf(r.m)].one) : mTitle(r.m))}</span>${floorOf(r.m) ? `<span class="fl">${esc(floorOf(r.m))}</span>` : ''}${r.d ? `<span class="d">${esc(r.d)}</span>` : ''}</button>`).join('') +
      (S.settings.route && S.settings.route.on ? `<div class="cc-f">${esc(TT('Маршрут ведёт только по ним'))}</div>` : `<div class="cc-f"><button class="lnk" data-route="1">${esc(TT('Построить маршрут по ним'))}</button></div>`);
    if (html === cleanHtml) return;
    cleanHtml = html;
    el.innerHTML = html;
    el.querySelector('[data-x]').onclick = () => { S.cleanHidden[cl.mid] = true; renderCleanCard(); };
    $$('.cc-r', el).forEach(b => { b.onclick = () => { const m = S.markerById.get(b.dataset.id); if (m) goToMarker(m); }; });
    const rb = el.querySelector('[data-route]'); if (rb) rb.onclick = () => toggleRoute(true);
  }

  // ---------- локация зачищена: праздник и следующая локация ----------
  S.doneMaps = new Set();
  function initDoneMaps() {
    S.doneMaps = new Set();
    for (const mp of S.data.maps.maps) { if (mp.sub) continue; const [f, t] = counts(mp.mid, isChest); if (t && f === t) S.doneMaps.add(mp.mid); }
  }
  function nextLocation(mp) {
    let best = null;
    for (const x of S.data.maps.maps) {
      if (x.sub || x.mid === mp.mid || x.wid !== mp.wid) continue;
      const [f, t] = counts(x.mid, isChest);
      const left = t - f;
      if (!t || !left) continue;
      if (!best || left < best.left) best = { mp: x, left };
    }
    return best;
  }
  function checkCompleted(ids) {
    const mids = new Set();
    for (const id of ids || []) { const m = S.markerById.get(id); if (m && isChest(m)) mids.add(m.mid); }
    for (const mid of mids) {
      const mp = S.mapById.get(mid);
      if (!mp || mp.sub) continue;
      const [f, t] = counts(mid, isChest);
      const done = t > 0 && f === t;
      if (done && !S.doneMaps.has(mid)) { S.doneMaps.add(mid); if (t >= 3 && ids.length <= 3) celebrate(mp); }
      else if (!done) S.doneMaps.delete(mid);
    }
  }
  function fanfare() {
    if (!S.settings.autoMark.sound) return;
    try {
      actx = actx || new AudioContext();
      const t0 = actx.currentTime;
      [523, 659, 784, 1047].forEach((fq, i) => {
        const o = actx.createOscillator(), g = actx.createGain(), t = t0 + i * 0.11;
        o.type = 'triangle'; o.frequency.setValueAtTime(fq, t);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + (i === 3 ? 0.7 : 0.25));
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.75);
      });
    } catch (e) { /* ignore */ }
  }
  function confetti() {
    const wrap = $('#mapwrap');
    const cv = document.createElement('canvas');
    cv.className = 'confetti';
    const W = cv.width = wrap.clientWidth, H = cv.height = wrap.clientHeight;
    wrap.appendChild(cv);
    const g = cv.getContext('2d');
    const cols = ['#f0c35e', '#45d0bf', '#ff7a90', '#9d86ff', '#ffffff', '#6fb6ff'];
    const P = Array.from({ length: 140 }, () => ({ x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.42, vx: (Math.random() - 0.5) * 11, vy: -Math.random() * 11 - 3, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4, s: 4 + Math.random() * 5, c: cols[(Math.random() * cols.length) | 0] }));
    const t0 = performance.now();
    const step = (t) => {
      const e = t - t0;
      g.clearRect(0, 0, W, H);
      g.globalAlpha = e > 1900 ? Math.max(0, 1 - (e - 1900) / 700) : 1;
      for (const p of P) { p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); }
      if (e < 2600) requestAnimationFrame(step); else cv.remove();
    };
    requestAnimationFrame(step);
  }
  function celebrate(mp) {
    const nx = nextLocation(mp);
    confetti(); fanfare();
    const name = mapName(mp);
    S.hudMsg = { kind: 'done', icon: '🎉', text: TT('Локация зачищена!'), sub: nx ? TT('Дальше: «{name}» — осталось {n}', { name: mapName(nx.mp), n: nx.left }) : TT('Все сундуки этого мира собраны!'), until: performance.now() + 10000 };
    toast(TT('«{name}»: все сундуки собраны! 🎉', { name }), { kind: 'good', timeout: 10000, action: nx ? { label: TT('Дальше: {name} ({n})', { name: mapName(nx.mp), n: nx.left }), fn: () => selectMap(nx.mp.mid) } : null });
    radarSoon();
  }

  // сундуки других этажей — полупрозрачные значки со стрелкой ↑/↓ (нажмите — перейти на этаж)
  function addGhosts(list) {
    const mp = S.cur.map;
    if (S.settings.ghostFloors === false || !mp || mp.overlays.length < 2) return;
    for (const m of list) {
      if (!isChest(m) || onCurFloor(m) || isFound(m.id) || isLater(m.id) || !(visibleType(m) || inCleanup(m))) continue;
      const rel = floorRel(mp, S.cur.sid, m.sid);
      const fl = floorOf(m);
      const mk = L.marker([m.lat, m.lng], {
        icon: L.divIcon({ className: 'mk ghost' + (inCleanup(m) ? ' cleanup' : ''), html: `<div class="in"><img src="${typeIcon('o17')}" alt="" draggable="false"><i class="b-fl">${rel === 1 ? '↑' : rel === -1 ? '↓' : '⇅'}</i></div>`, iconSize: [18, 18], iconAnchor: [9, 9] }),
        keyboard: false, zIndexOffset: -500, title: TT('Сундук на другом этаже: {fl} — нажмите, чтобы перейти', { fl: fl || '?' }),
      });
      mk.on('click', () => { setFloor(m.sid); setTimeout(() => { if (m.layer) { flashMarker(m); openPopup(m); } }, 80); });
      mk.addTo(markerLayer);
    }
  }

  // общая реакция на изменение фильтров
  function filtersChanged() {
    renderMarkers(); renderFloors(); renderProgress(); updateNearest(); routeChanged(); radarSoon(); refreshPanelSoon(); refreshPop();
  }

  // ---------- статус-бар и кнопки ----------
  function renderStatus() {
    const s = S.trackStatus, x = S.trackExtra || {};
    const T = {
      off: ['', 'Отслеживание выключено'],
      starting: ['mid', 'Запуск захвата экрана…'],
      loading: ['mid', 'Загружаю карту…'],
      nocalib: ['bad', 'Нужна настройка мини-карты (⚙ → Отслеживание)'],
      noscale: ['mid', 'Подбираю масштаб мини-карты…'],
      searching: ['mid', 'Ищу персонажа на карте…'],
      tracking: ['ok', (() => { const q = trackQuality(); return q ? TT('Персонаж на карте · точность {q}', { q: TT(q.lvl === 'high' ? 'высокая' : q.lvl === 'mid' ? 'средняя' : 'низкая') }) : `Персонаж на карте · ${Math.round((x.score || 0) * 100)}%`; })()],
      unsure: ['mid', 'Уточняю позицию…'],
      lost: ['mid', x.reason === 'confirm' ? 'Уточняю позицию…' : (lostFor() > 15000 ? 'Ищу, где вы… пройдите немного в игре' : 'Ищу, где вы…')],
      hidden: ['mid', 'Мини-карта не видна'],
      paused: ['', 'Пауза: игра не активна'],
      error: ['bad', x.message || 'Ошибка отслеживания'],
    };
    let [cls, text] = T[s] || ['', s];
    if (tracker.running && tracker.paused) { cls = ''; text = 'Пауза: игра не активна'; }
    if (tracker.running && S.cur.map && S.cur.map.sub && s !== 'tracking' && !tracker.paused) { cls = 'mid'; text = 'Внутри уровня — отмечайте кликом'; }
    else if (tracker.running && AD.probe) { cls = 'mid'; text = 'Уточняю локацию…'; }
    else if (tracker.running && S.browse && S.trackMid !== S.cur.mid && s === 'tracking') text = 'Персонаж на другой карте';
    if (S.confirm) text = 'Жду окно награды…';
    $('#stTrack').innerHTML = `<i class="dot ${cls}"></i>${esc(text)}`;
    $('#stTrack').title = (accLabel(S.settings.hotkeys.toggleTracking) || 'Горячая клавиша') + ' — включить/выключить отслеживание позиции';
    let hint = S.settings.clickThrough ? 'Клики сквозь окно: ' + accLabel(S.settings.hotkeys.toggleClickThrough) : (S.meta.win32 ? (S.gameFocused ? 'Игра активна' : 'ПКМ по метке — отметить') : 'ПКМ по метке — отметить');
    if (S.route && S.settings.route && S.settings.route.on) {
      const nx = S.route.next && S.route.next[0];
      hint = S.route.ids.length ? `Маршрут: ${S.route.ids.length}` + routeEta() + (nx ? ' · ' + TT('потом: {f}', { f: nx.name }) : '') : nx ? TT('Этаж собран → {f} ({n})', { f: nx.name, n: nx.n }) : 'Маршрут: всё собрано';
    }
    $('#stInfo').textContent = hint;
    const dbg = $('#dbgInfo');
    if (dbg) dbg.textContent = `${text}${x.ms != null ? ` · ${x.ms} мс` : ''}`;
  }

  function updateButtons() {
    $('#btnTrack').classList.toggle('on', tracker.running);
    $('#btnTrack').classList.toggle('warn', !tracker.running && S.settings.tracking.enabled);
    $('#btnFollow').classList.toggle('on', !!S.settings.tracking.follow);
    $('#btnFollow').style.display = tracker.running ? '' : 'none';
    $('#btnCT').classList.toggle('on', !!S.settings.clickThrough);
    $('#app').classList.toggle('ct', !!S.settings.clickThrough);
    $('#app').classList.toggle('crosshair', !!S.settings.showCrosshair);
    $('#app').classList.toggle('following', !!(tracker.running && S.settings.tracking.follow && S.player));
    $('#btnFilter').classList.toggle('on', S.panel === 'filters' || popOpen);
    $('#btnFilter').classList.toggle('active', !!(activePreset() !== 'all' && activePreset() !== 'collect') || !!S.settings.hideFound);
    $('#btnSettings').classList.toggle('on', S.panel === 'settings');
    $('#btnRoute').classList.toggle('on', !!(S.settings.route && S.settings.route.on));
    $('#btnMore').classList.toggle('on', S.panel === 'summary' || !!$('#menu:not(.hidden)'));
  }

  // ---------- панели ----------
  let panelRefreshT = null;
  function refreshPanelSoon() { clearTimeout(panelRefreshT); panelRefreshT = setTimeout(() => { if (S.panel && PANELS[S.panel] && PANELS[S.panel].refresh) PANELS[S.panel].refresh(); }, 120); }
  function openPanel(name) {
    if (S.panel === name) { closePanel(); return; }
    if (popOpen) togglePop(false);
    S.panel = name;
    const p = PANELS[name];
    $('#panelTitle').textContent = p.title;
    $('#panel').classList.remove('hidden');
    $('#panelBody').scrollTop = 0;
    p.render($('#panelBody'));
    updateButtons();
  }
  function closePanel() {
    if (S.panel === 'settings') { hkStopRecording(); tracker.debugCanvas = null; }
    S.panel = null;
    $('#panel').classList.add('hidden');
    $('#panelBody').innerHTML = '';
    updateButtons();
  }

  const PANELS = {};
  const NEW_MAP_DAYS = 14;
  function isNewMap(mid) {
    const t = S.settings.newMaps && S.settings.newMaps[mid];
    return !!(t && Date.now() - t < NEW_MAP_DAYS * 864e5);
  }
  // новые локации, появившиеся на сайте (main уже сохранил отметки времени в настройках)
  function newMapsArrived(mids) {
    const list = (Array.isArray(mids) ? mids : Object.keys(mids || {})).map(Number);
    S.settings.newMaps = { ...(S.settings.newMaps || {}) };
    for (const mid of list) if (!S.settings.newMaps[mid]) S.settings.newMaps[mid] = Date.now();
    const maps = list.map(mid => S.mapById.get(mid)).filter(Boolean);
    if (!maps.length) { toast('Данные карты обновлены с сайта'); return; }
    const names = maps.slice(0, 3).map(mp => '«' + mapName(mp) + '»').join(', ') + (maps.length > 3 ? ` и ещё ${maps.length - 3}` : '');
    toast(`Новые локации с сайта: ${names}`, { kind: 'good', timeout: 9000, action: { label: 'Открыть', fn: () => selectMap(maps[0].mid) } });
    if (S.panel === 'maps') PANELS.maps.list();
  }

  // --- выбор карты ---
  PANELS.maps = {
    title: 'Навигация',
    render(body) {
      body.innerHTML = `<input class="search" id="mapSearch" placeholder="Поиск локации или мира…" autocomplete="off"><div id="mapList"></div>`;
      const inp = $('#mapSearch', body);
      inp.oninput = () => this.list();
      inp.onkeydown = (e) => { if (e.key === 'Enter') { const r = $('.maprow', body); if (r) r.click(); } };
      this.list();
      setTimeout(() => inp.focus(), 30);
    },
    list() {
      const q = ($('#mapSearch') ? $('#mapSearch').value : '').trim().toLowerCase();
      const box = $('#mapList');
      if (!box) return;
      const byW = new Map();
      for (const mp of S.data.maps.maps) {
        if (mp.sub && (!q || q.length < 3)) continue; // вложенные карты — под своей локацией (и в поиске)
        const hay = (mp.name.ru + ' ' + mp.name.en + ' ' + worldName(mp.wid) + ' ' + (mp.sub ? mapName(S.mapById.get(mp.sub.parent)) + ' ' + (KIND_NAME[mp.sub.kind] || '') : mp.overlays.map(o => o.name.ru).join(' '))).toLowerCase();
        if (q && !hay.includes(q)) continue;
        if (!byW.has(mp.wid)) byW.set(mp.wid, []);
        byW.get(mp.wid).push(mp);
      }
      const wids = Object.keys(S.data.maps.worlds).map(Number).filter(w => byW.has(w));
      for (const w of byW.keys()) if (!wids.includes(w)) wids.push(w);
      let html = '';
      for (const w of wids) {
        const list = byW.get(w);
        let wf = 0, wt = 0;
        const rows = list.map(mp => {
          const [f, t] = counts(mp.mid, isChest);
          wf += f; wt += t;
          const pct = t ? Math.round(f / t * 100) : 0;
          let row = `<div class="maprow ${mp.mid === S.cur.mid ? 'cur' : ''}${mp.sub ? ' nested' : ''}" data-mid="${mp.mid}"><span class="nm">${esc(mapName(mp))}${mp.sub ? `<small>${esc(KIND_NAME[mp.sub.kind] || '')} · ${esc(mapName(S.mapById.get(mp.sub.parent)))}</small>` : ''}${isNewMap(mp.mid) ? ' <span class="badge-new" title="Новая локация: недавно появилась на сайте">новое</span>' : ''}</span>${t ? `<span class="pg">${f}/${t}</span><span class="bar ${f === t ? 'done' : ''}"><i style="width:${pct}%"></i></span>` : '<span class="pg">—</span>'}</div>`;
          const subs = !mp.sub && S.subsOf.get(mp.mid);
          if (subs && subs.length && !q) {
            let sf = 0, stt = 0;
            for (const x of subs) { const [a, b] = counts(x.mid, isChest); sf += a; stt += b; }
            wf += sf; wt += stt;
            const kinds = [...new Set(subs.map(x => x.sub.kind))];
            const label = kinds.length === 1 && kinds[0] === 'jump' ? 'Двухмерные прыжки' : kinds.length === 1 && kinds[0] === 'dream' ? 'Сны и вложенные зоны' : kinds.every(k => k === 'room') ? 'Особые помещения' : '2D-уровни и особые зоны';
            row += `<div class="maprow subrow ${S.cur.map && S.cur.map.sub && S.cur.map.sub.parent === mp.mid ? 'cur' : ''}" data-portals="${mp.mid}" title="Список входов с прогрессом"><span class="nm">↳ ${esc(label)} <span class="cnt">${subs.length}</span></span>${stt ? `<span class="pg">${sf}/${stt}</span><span class="bar ${sf === stt ? 'done' : ''}"><i style="width:${Math.round(sf / stt * 100)}%"></i></span>` : '<span class="pg">—</span>'}</div>`;
          }
          return row;
        }).join('');
        const wpc = wt ? Math.floor(wf / wt * 100) : 0;
        html += `<div class="world${wt && wf === wt ? ' done' : ''}"><span>${esc(worldName(w))}</span><span class="wp">сундуки ${wf}/${wt}</span>${wt ? `<b class="wpct">${wf === wt ? '✓ ' : ''}${wpc}%</b>` : ''}</div>${wt ? `<div class="bar wide wbar ${wf === wt ? 'done' : ''}"><i style="width:${wpc}%"></i></div>` : ''}${rows}`;
      }
      box.innerHTML = html || '<div class="hint">Ничего не найдено</div>';
      $$('.maprow[data-mid]', box).forEach(r => { r.onclick = () => { const mp = S.mapById.get(Number(r.dataset.mid)); if (mp && mp.sub) enterSub(mp.mid, S.entryOf.get(mp.mid)); else selectMap(Number(r.dataset.mid)); }; });
      $$('.maprow[data-portals]', box).forEach(r => { r.onclick = () => { const mid = Number(r.dataset.portals); if (S.cur.mid !== mid) selectMap(mid); openPanel('portals'); }; });
      const cur = $('.maprow.cur', box);
      if (cur && !q) cur.scrollIntoView({ block: 'center' });
    },
    refresh() { this.list(); },
  };

  // --- 2D-уровни, сны и особые помещения текущей локации ---
  const numOf = (mp) => { const m = /№\s*(\d+)/.exec(mapName(mp)); return m ? Number(m[1]) : 0; };
  PANELS.portals = {
    title: '2D-уровни и особые помещения',
    render(body) { this.body = body; this.left = this.left || false; this.refresh(); },
    refresh() {
      const body = this.body || $('#panelBody');
      if (!body || S.panel !== 'portals') return;
      const scroll = body.scrollTop;
      const base = S.cur.map.sub ? S.mapById.get(S.cur.map.sub.parent) : S.cur.map;
      const all = (base && S.subsOf.get(base.mid)) || [];
      // вариант «вечная ночь» без своего входа показываем вместе с основным
      const subs = all.filter(mp => !(mp.sub.alt && !S.entryOf.has(mp.mid) && S.entryOf.has(mp.sub.alt)));
      const useP = tracker.running && S.player && playerFresh(5000) && !S.cur.map.sub;
      const rows = subs.map(mp => {
        const entry = S.entryOf.get(mp.mid) || (mp.sub.alt && S.entryOf.get(mp.sub.alt));
        const st = entry ? portalStats(entry, false) : subStats(mp.mid, false);
        const em = entry && S.markerById.get(entry.id);
        const d = useP && em && em.mid === base.mid ? Math.hypot(em.lat - S.player.lat, em.lng - S.player.lng) : null;
        return { mp, entry, em, st, d };
      }).filter(r => !this.left || r.st.left > 0);
      rows.sort((a, b) => (a.d != null && b.d != null ? a.d - b.d : 0) || (a.st.left ? 0 : 1) - (b.st.left ? 0 : 1) || numOf(a.mp) - numOf(b.mp) || a.mp.mid - b.mp.mid);
      let tf = 0, tt = 0;
      for (const mp of all) { const x = subStats(mp.mid, false); tf += x.found; tt += x.total; }
      const bar = (f, t) => `<span class="bar ${t && f === t ? 'done' : ''}"><i style="width:${t ? Math.round(f / t * 100) : 0}%"></i></span>`;
      const typesLine = (st) => [...st.types].sort((a, b) => (b[0] === 'o17') - (a[0] === 'o17') || b[1].t - a[1].t).slice(0, 3).map(([t, v]) => `${t === 'o17' ? 'сундуки' : tName(t).toLowerCase()} ${v.f}/${v.t}`).join(' · ');
      const html = rows.map(r => {
        const fl = r.em ? floorOf(r.em) : '';
        const icon = r.em ? imgTag(r.em, false) : `<img src="${typeIcon('o836')}" alt="">`;
        const inSub = r.entry && r.entry.mid !== base.mid ? S.mapById.get(r.entry.mid) : null;
        return `<div class="prow ${r.st.total && !r.st.left ? 'done' : ''} ${S.cur.mid === r.mp.mid ? 'cur' : ''}" data-sub="${r.mp.mid}">${icon}<span class="nm">${esc(mapName(r.mp).replace(/\s*\((рассвет|вечная ночь)\)$/, ''))}<small>${esc([r.st.total ? typesLine(r.st) : 'предметов нет', fl, inSub ? 'вход внутри «' + mapName(inSub) + '»' : '', r.d != null && r.d / unitsPerPx(S.cur.overlay) < 120 ? 'рядом с вами' : ''].filter(Boolean).join(' · '))}</small></span><span class="pg">${r.st.total ? (r.st.left ? `${r.st.found}/${r.st.total}` : '✓') : '—'}</span>${r.em && r.em.mid === base.mid ? `<button class="ib sm" data-show="${esc(r.em.id)}" title="Показать вход на карте">${svg('target')}</button>` : ''}</div>`;
      }).join('');
      // другие локации с 2D-уровнями
      const others = [];
      for (const [pmid, list] of S.subsOf) {
        if (base && pmid === base.mid) continue;
        const pm = S.mapById.get(pmid); if (!pm) continue;
        let f = 0, t = 0;
        for (const x of list) { const st = subStats(x.mid, false); f += st.found; t += st.total; }
        others.push({ pm, n: list.length, f, t });
      }
      others.sort((a, b) => a.pm.wid - b.pm.wid || (b.t - b.f) - (a.t - a.f));
      body.innerHTML = `
        ${subs.length ? `<div class="hint">«${esc(mapName(base))}»: ${subs.length} ${subs.length % 10 === 1 && subs.length % 100 !== 11 ? 'вход' : 'входов'} · собрано ${tf}/${tt}</div><div class="bar wide ${tt && tf === tt ? 'done' : ''}"><i style="width:${tt ? Math.round(tf / tt * 100) : 0}%"></i></div>
        <div class="chips" style="margin:8px 0 6px"><button class="chip ${this.left ? '' : 'on'}" data-left="0">Все</button><button class="chip ${this.left ? 'on' : ''}" data-left="1">Только незавершённые</button></div>
        <div class="plist">${html || '<div class="note ok">Всё собрано 🎉</div>'}</div>` : `<div class="hint">В «${esc(mapName(base))}» нет 2D-уровней и особых помещений. Они есть в Двумернии и Звездограде (двухмерные прыжки), Пенаконии (сны) и Амфореусе (особые помещения).</div>`}
        <div class="hint" style="margin-top:8px">Значок входа показывает, сколько предметов внутри ещё не собрано. Нажмите на вход — откроется карта уровня со всеми сундуками и предметами${S.settings.hotkeys.openPortal ? `, или нажмите <kbd>${esc(accLabel(S.settings.hotkeys.openPortal))}</kbd> рядом со входом` : ''}.</div>
        ${others.length ? `<div class="sec"><span>Другие локации</span></div>${others.map(o => `<div class="srow sub" data-other="${o.pm.mid}"><span class="nm">${esc(mapName(o.pm))}<small>${esc(worldName(o.pm.wid))} · ${o.n}</small></span><span class="pg">${o.t ? `${o.f}/${o.t}` : '—'}</span>${bar(o.f, o.t)}</div>`).join('')}` : ''}`;
      body.scrollTop = scroll;
      $$('[data-left]', body).forEach(b => { b.onclick = () => { this.left = b.dataset.left === '1'; this.refresh(); }; });
      $$('[data-sub]', body).forEach(r => { r.onclick = (e) => { if (e.target.closest('[data-show]')) return; const mid = Number(r.dataset.sub); closePanel(); enterSub(mid, S.entryOf.get(mid) || null); }; });
      $$('[data-show]', body).forEach(b => { b.onclick = () => { const m = S.markerById.get(b.dataset.show); if (m) goToMarker(m); }; });
      $$('[data-other]', body).forEach(r => { r.onclick = () => { selectMap(Number(r.dataset.other)); this.refresh(); }; });
    },
  };

  // --- 2.1: «Что осталось» — несобранное в текущей локации по этажам, с фото от игроков ---
  PANELS.left = {
    title: 'Что осталось собрать',
    render(body) { this.body = body; this.mode = this.mode || 'chests'; this.refresh(); },
    refresh() {
      const body = this.body || $('#panelBody');
      if (!body || S.panel !== 'left' || !S.cur.map) return;
      const scroll = body.scrollTop;
      const mp = S.cur.map, mid = S.cur.mid;
      const fn = this.mode === 'all' ? (m => isChest(m) || isCollect(m)) : isChest;
      const all = (S.byMid.get(mid) || []).filter(m => !m.custom && fn(m));
      const left = all.filter(m => !isFound(m.id));
      const pos = hudPos();
      const o0 = pos && pos.mid === mid ? (mp.overlays.find(x => x.id === pos.floor) || mp.overlays[0]) : null;
      const dist = (m) => { if (!o0) return null; const p = latLngToPx(o0, m.lat, m.lng); return Math.hypot(p.x - pos.x, p.y - pos.y); };
      // группы по этажам: текущий этаж первым
      const multi = mp.overlays.length > 1;
      const groups = new Map();
      for (const m of left) {
        const k = multi && m.sid != null ? m.sid : '_';
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push({ m, d: dist(m), later: isLater(m.id) });
      }
      const order = [...groups.keys()].sort((a, b) => (b === S.cur.sid) - (a === S.cur.sid) || mp.overlays.findIndex(o => o.id === a) - mp.overlays.findIndex(o => o.id === b));
      const row = (r) => {
        const m = r.m, t = tierOf(m), tc = tipCache.get(m.id);
        const ph = tc && tc.img ? `<img class="lf-ph" src="${esc(tc.img)}" alt="" data-ph="${esc(m.id)}">` : `<span class="lf-ph empty" data-ph="${esc(m.id)}">${imgTag(m, false)}</span>`;
        const sub = [r.d != null ? fmtM(metersOf(r.d)) : '', r.later ? '⏸ ' + TT('отложено') : '', tc && tc.tip ? tc.tip : ''].filter(Boolean).join(' · ');
        return `<div class="lf-row${r.later ? ' later' : ''}" data-go="${esc(m.id)}">${ph}<span class="nm"><b style="color:${t ? TIERS[t].color : 'var(--teal)'}">${esc(t ? TT(TIERS[t].one) : mTitle(m))}</b><small data-tp="${esc(m.id)}">${esc(sub)}</small></span><button class="ib sm lf-ok" data-ok="${esc(m.id)}" title="${esc(TT('Отметить как собранное'))}">✓</button></div>`;
      };
      let html = '';
      for (const k of order) {
        const list = groups.get(k);
        list.sort((a, b) => (a.later - b.later) || (a.d != null && b.d != null ? a.d - b.d : 0) || b.m.lat - a.m.lat);
        if (multi) { const i = mp.overlays.findIndex(o => o.id === k); html += `<div class="sec lf-fl" data-fl="${esc(k)}"><span>${esc(i >= 0 ? floorLabel(mp.overlays[i], i) : TT('Без этажа'))}${k === S.cur.sid ? ' · ' + TT('сейчас') : ''}</span><span class="cnt">${list.length}</span></div>`; }
        html += list.map(row).join('');
      }
      // 2D-уровни и другие локации мира
      let extra = '';
      const subs = !mp.sub && S.subsOf.get(mid);
      if (subs && subs.length) {
        let n = 0; for (const x of subs) { const [f, t] = counts(x.mid, isChest); n += t - f; }
        if (n) extra += `<div class="srow nest" data-portals="1"><span class="nm">↳ ${esc(TT('В 2D-уровнях и помещениях ещё {n}', { n }))}</span></div>`;
      }
      const others = S.data.maps.maps.filter(x => !x.sub && x.wid === mp.wid && x.mid !== mid).map(x => { const [f, t] = counts(x.mid, isChest); return { x, n: t - f }; }).filter(r => r.n > 0).sort((a, b) => b.n - a.n).slice(0, 6);
      if (others.length) extra += `<div class="sec"><span>${esc(TT('Ещё в этом мире'))}</span></div>` + others.map(r => `<div class="srow sub" data-omap="${r.x.mid}"><span class="nm">${esc(mapName(r.x))}</span><span class="pg">${TT('осталось {n}', { n: r.n })}</span></div>`).join('');
      const [cf, ct] = [all.length - left.length, all.length];
      body.innerHTML = `<div class="hint">${esc(TT('«{m}»: осталось {n} из {t}', { m: mapName(mp), n: left.length, t: ct }))}${o0 ? ' · ' + esc(TT('ближайшие сверху')) : ''}</div><div class="bar wide ${ct && cf === ct ? 'done' : ''}"><i style="width:${ct ? Math.round(cf / ct * 100) : 0}%"></i></div>
        <div class="chips" style="margin:8px 0 6px"><button class="chip ${this.mode === 'chests' ? 'on' : ''}" data-md="chests">${esc(TT('Сундуки'))}</button><button class="chip ${this.mode === 'all' ? 'on' : ''}" data-md="all">${esc(TT('Всё собираемое'))}</button></div>
        <div class="lf-list">${html || `<div class="note ok">${esc(TT('Здесь всё собрано 🎉'))}</div>`}</div>${extra}
        <div class="hint" style="margin-top:8px">${esc(TT('Нажмите на строку — карта покажет место. Фото и советы — от игроков star-rail-map.'))}</div>`;
      body.scrollTop = scroll;
      $$('[data-md]', body).forEach(b => { b.onclick = () => { this.mode = b.dataset.md; this.refresh(); }; });
      $$('[data-ok]', body).forEach(b => { b.onclick = (e) => { e.stopPropagation(); const m = S.markerById.get(b.dataset.ok); if (m) setFound([m.id], true, { toast: '✓ Собрано: ' + mTitle(m) }); }; });
      $$('[data-go]', body).forEach(r => { r.onclick = (e) => { const m = S.markerById.get(r.dataset.go); if (!m) return; if (e.target.closest('img.lf-ph')) { const tc = tipCache.get(m.id); if (tc && tc.photos && tc.photos.length) { openLightbox(tc.photos, 0, mTitle(m)); return; } } goToMarker(m); }; });
      $$('[data-fl]', body).forEach(r => { r.onclick = () => { if (r.dataset.fl !== '_') setFloor(isNaN(+r.dataset.fl) ? r.dataset.fl : +r.dataset.fl); }; });
      $$('[data-portals]', body).forEach(r => { r.onclick = () => openPanel('portals'); });
      $$('[data-omap]', body).forEach(r => { r.onclick = () => selectMap(Number(r.dataset.omap)); });
      // фото подгружаем, только когда строка видна
      if (this.io) this.io.disconnect();
      this.io = new IntersectionObserver((ents) => {
        for (const en of ents) {
          if (!en.isIntersecting) continue;
          this.io.unobserve(en.target);
          const m = S.markerById.get(en.target.dataset.go);
          if (m && !tipCache.has(m.id)) loadTip(m);
        }
      }, { root: body, rootMargin: '120px' });
      $$('.lf-row', body).forEach(r => this.io.observe(r));
    },
    tip(id) {
      const body = this.body; if (!body || S.panel !== 'left') return;
      const tc = tipCache.get(id); if (!tc || tc.pending) return;
      const ph = body.querySelector(`[data-ph="${CSS.escape(id)}"]`);
      if (ph && tc.img && ph.tagName !== 'IMG') { const im = document.createElement('img'); im.className = 'lf-ph'; im.src = tc.img; im.alt = ''; im.dataset.ph = id; im.onerror = () => im.remove(); ph.replaceWith(im); }
      const tp = body.querySelector(`[data-tp="${CSS.escape(id)}"]`);
      if (tp && tc.tip && !tp.textContent.includes(tc.tip.slice(0, 20))) tp.textContent = [tp.textContent, tc.tip].filter(Boolean).join(' · ');
    },
  };

  // ---------- фильтры: пресеты, виды сундуков, поиск ----------
  function presetHidden(id) {
    const h = {};
    for (const t of Object.keys(S.typeLevel)) {
      const lv = S.typeLevel[t];
      let show = true;
      if (id === 'chests') show = t === 'o17' || t === 'custom';
      else if (id === 'collect') show = lv >= 6;
      else if (id === 'poi') show = lv === 5 || t === 'custom';
      if (!show) h[t] = true;
    }
    return h;
  }
  const keyset = (o) => Object.keys(o || {}).filter(k => o[k]).sort().join(',');
  function activePreset() {
    const h = keyset(S.settings.hiddenTypes), ti = keyset(S.settings.hiddenTiers);
    const mf = S.settings.myFilter;
    if (mf && h === keyset(mf.hiddenTypes) && ti === keyset(mf.hiddenTiers) && !!mf.hideFound === !!S.settings.hideFound) return 'mine';
    if (ti) return null;
    for (const p of ['all', 'chests', 'collect', 'poi']) if (h === keyset(presetHidden(p))) return p;
    return null;
  }
  function setFilters(patch) {
    if (patch.hiddenTypes) S.settings.hiddenTypes = patch.hiddenTypes;
    if (patch.hiddenTiers) S.settings.hiddenTiers = patch.hiddenTiers;
    if ('hideFound' in patch) S.settings.hideFound = !!patch.hideFound;
    if ('myFilter' in patch) S.settings.myFilter = patch.myFilter;
    api.invoke('settings:set', patch);
    filtersChanged();
  }
  function applyPreset(id) {
    if (id === 'mine') {
      const mf = S.settings.myFilter;
      if (!mf) { toast('«Мой набор» пока не сохранён: настройте фильтры и нажмите «Сохранить как мой набор» (Фильтры → внизу)', { timeout: 5000 }); return; }
      setFilters({ hiddenTypes: { ...(mf.hiddenTypes || {}) }, hiddenTiers: { ...(mf.hiddenTiers || {}) }, hideFound: !!mf.hideFound });
    } else setFilters({ hiddenTypes: presetHidden(id), hiddenTiers: {} });
    const p = PRESETS.find(x => x.id === id);
    if (p) toast('Фильтр: ' + p.name);
  }
  function saveMyFilter() {
    setFilters({ myFilter: { hiddenTypes: { ...(S.settings.hiddenTypes || {}) }, hiddenTiers: { ...(S.settings.hiddenTiers || {}) }, hideFound: !!S.settings.hideFound } });
    toast('Текущие фильтры сохранены как «Мой набор»', { kind: 'good' });
  }
  function toggleTier(n) {
    const h = { ...(S.settings.hiddenTiers || {}) };
    if (h[n]) delete h[n]; else h[n] = true;
    const ht = { ...(S.settings.hiddenTypes || {}) };
    if (!h[n]) delete ht.o17; // включили вид сундуков — значит, сундуки должны быть видны
    if ([1, 2, 3].every(x => h[x])) { ht.o17 = true; for (const x of [1, 2, 3]) delete h[x]; }
    setFilters({ hiddenTiers: h, hiddenTypes: ht });
  }
  function tierCounts(mid) {
    return [1, 2, 3].map(n => { const [f, t] = counts(mid, m => isChest(m) && tierOf(m) === n); return { n, f, t }; });
  }
  function presetChips() {
    const cur = activePreset();
    return `<div class="chips">${PRESETS.map(p => `<button class="chip ${cur === p.id ? 'on' : ''}" data-preset="${p.id}" title="${esc(p.title)}">${esc(p.name)}</button>`).join('')}</div>`;
  }
  function tierChips(mid) {
    const chHidden = typeHidden('o17');
    return `<div class="chips">${tierCounts(mid).filter(x => x.t).map(x => {
      const off = chHidden || tierHidden(x.n);
      return `<button class="chip tier ${off ? '' : 'on'}" data-tier="${x.n}" title="${esc(TIERS[x.n].name)} сундуки: собрано ${x.f} из ${x.t}"><i class="tierdot" style="background:${TIERS[x.n].color}"></i>${esc(TIERS[x.n].name)} <span class="ct">${x.f}/${x.t}</span></button>`;
    }).join('') || '<span class="hint">На этой карте нет сундуков</span>'}</div>`;
  }
  function bindChips(root) {
    $$('[data-preset]', root).forEach(b => { b.onclick = () => applyPreset(b.dataset.preset); });
    $$('[data-tier]', root).forEach(b => { b.onclick = () => toggleTier(Number(b.dataset.tier)); });
  }

  // поиск меток по названию, виду, заметке (на текущей карте или на всех)
  function searchMarkers(q, all) {
    q = String(q || '').trim().toLowerCase();
    if (q.length < 2 && !/^\d+$/.test(q)) return { list: [], total: 0 };
    const pool = all ? S.markers : (S.byMid.get(S.cur.mid) || []);
    const c = map.getCenter();
    const ref = (tracker.running && S.player) ? L.latLng(S.player.lat, S.player.lng) : c;
    const out = [];
    for (const m of pool) {
      if (m.id === q) { out.push(m); continue; }
      const hay = (mTitle(m) + ' ' + mSub(m) + ' ' + tName(m.type) + ' ' + (S.notes[m.id] || '') + (m.type === 'o17' ? ' ' + TIERS[tierOf(m)].one + ' сундук' : '') + (isLater(m.id) ? ' отложено' : '')).toLowerCase();
      if (hay.includes(q)) out.push(m);
    }
    const sc = (m) => (m.mid === S.cur.mid ? 0 : 1e6) + (isFound(m.id) ? 1e5 : 0) + (m.mid === S.cur.mid ? Math.hypot(m.lat - ref.lat, m.lng - ref.lng) * 1000 : 0);
    out.sort((a, b) => sc(a) - sc(b));
    return { list: out.slice(0, 60), total: out.length };
  }
  function resultRows(res, max) {
    if (!res.total) return '<div class="hint">Ничего не найдено</div>';
    const rows = res.list.slice(0, max || 60).map(m => {
      const mp = S.mapById.get(m.mid);
      const where = [m.mid !== S.cur.mid ? mapFullName(mp) : '', floorOf(m)].filter(Boolean).join(' · ');
      const note = S.notes[m.id];
      return `<div class="rrow ${isFound(m.id) ? 'f' : ''}" data-go="${esc(m.id)}">${imgTag(m, false)}<span class="nm">${esc(mTitle(m))}${where ? `<small>${esc(where)}</small>` : ''}${note ? `<small class="nt">${esc(note.slice(0, 70))}</small>` : ''}</span><span class="st">${isFound(m.id) ? '✓' : isLater(m.id) ? '⏸' : ''}</span></div>`;
    }).join('');
    const more = res.total > (max || 60) ? `<div class="hint">Показаны ближайшие ${max || 60} из ${res.total}</div>` : '';
    return rows + more;
  }
  function bindResults(root, after) {
    $$('[data-go]', root).forEach(r => { r.onclick = () => { const m = S.markerById.get(r.dataset.go); if (!m) return; if (after) after(); goToMarker(m); }; });
  }

  // --- быстрый фильтр (выпадающее окно под кнопкой) ---
  let popOpen = false;
  function togglePop(force) {
    const v = typeof force === 'boolean' ? force : !popOpen;
    popOpen = v;
    const el = $('#pop');
    el.classList.toggle('hidden', !v);
    if (v) { if (S.panel) closePanel(); renderPop(); setTimeout(() => { const i = $('#popSearch'); if (i) i.focus(); }, 30); }
    else el.innerHTML = '';
    updateButtons();
  }
  function renderPop() {
    const el = $('#pop');
    const q = $('#popSearch') ? $('#popSearch').value : '';
    const rOn = !!(S.settings.route && S.settings.route.on);
    el.innerHTML = `
      <div class="pop-search"><span class="ico">${svg('search')}</span><input id="popSearch" class="search" placeholder="Поиск меток на карте…" autocomplete="off" value="${esc(q)}"></div>
      <div id="popRes"></div>
      <div class="pop-sec">Показывать</div>
      ${presetChips()}
      <div class="pop-sec">Сундуки</div>
      ${tierChips(S.cur.mid)}
      <div class="row"><input type="checkbox" id="pHide" ${S.settings.hideFound ? 'checked' : ''}><label for="pHide">Только несобранное</label></div>
      <div class="row"><input type="checkbox" id="pRoute" ${rOn ? 'checked' : ''}><label for="pRoute">Маршрут по ${S.settings.route && S.settings.route.scope === 'visible' ? 'видимым меткам' : 'сундукам'}</label></div>
      <div class="pop-foot"><button class="lnk" id="pAll">Все фильтры и типы меток…</button><button class="lnk" id="pSum">Прогресс исследования…</button></div>`;
    bindChips(el);
    $('#pHide', el).onchange = (e) => setFilters({ hideFound: e.target.checked });
    $('#pRoute', el).onchange = (e) => toggleRoute(e.target.checked);
    $('#pAll', el).onclick = () => { togglePop(false); openPanel('filters'); };
    $('#pSum', el).onclick = () => { togglePop(false); openPanel('summary'); };
    const inp = $('#popSearch', el);
    const upd = () => { const box = $('#popRes', el); const v = inp.value.trim(); box.innerHTML = v ? `<div class="rlist">${resultRows(searchMarkers(v, false), 8)}</div>` : ''; bindResults(box, () => togglePop(false)); };
    inp.oninput = upd;
    inp.onkeydown = (e) => { if (e.key === 'Enter') { const r = $('[data-go]', el); if (r) r.click(); } if (e.key === 'Escape') togglePop(false); };
    if (q) upd();
  }
  function refreshPop() {
    if (!popOpen) return;
    const a = document.activeElement, focused = a && a.id === 'popSearch', pos = focused ? a.selectionStart : 0;
    renderPop();
    if (focused) { const i = $('#popSearch'); i.focus(); i.selectionStart = i.selectionEnd = pos; }
  }
  document.addEventListener('mousedown', (e) => {
    if (!popOpen) return;
    if (e.target.closest('#pop') || e.target.closest('#btnFilter') || e.target.closest('#modal')) return;
    togglePop(false);
  }, true);

  // --- полная панель фильтров ---
  PANELS.filters = {
    title: 'Фильтры и метки',
    render(body) { this.body = body; this.refresh(true); },
    refresh(first) {
      const body = this.body || $('#panelBody');
      if (!body || S.panel !== 'filters') return;
      const scroll = body.scrollTop;
      const q = $('#fSearch', body) ? $('#fSearch', body).value : '';
      const allMaps = $('#fAllMaps', body) ? $('#fAllMaps', body).checked : false;
      const mp = S.cur.map;
      const list = S.byMid.get(mp.mid) || [];
      const byType = new Map();
      for (const m of list) {
        if (!byType.has(m.type)) byType.set(m.type, { t: m.type, n: 0, f: 0, level: S.typeLevel[m.type] });
        const e = byType.get(m.type); e.n++; if (isFound(m.id)) e.f++;
      }
      if (!byType.has('custom')) byType.set('custom', { t: 'custom', n: 0, f: 0, level: 6 });
      const st = S.settings;
      const off = ovOffset(S.cur.overlay);
      let html = `
        <div class="pop-search"><span class="ico">${svg('search')}</span><input class="search" id="fSearch" placeholder="Поиск: «роскошный», «книга», текст заметки…" autocomplete="off" value="${esc(q)}"></div>
        <div class="row" style="margin-top:-2px"><input type="checkbox" id="fAllMaps" ${allMaps ? 'checked' : ''}><label for="fAllMaps">Искать во всех локациях</label></div>
        <div id="fRes" class="rlist"></div>
        <div class="sec"><span>Показывать</span></div>
        ${presetChips()}
        <div class="sec"><span>Виды сундуков</span></div>
        ${tierChips(mp.mid)}
        <div class="row"><input type="checkbox" id="fHideFound" ${st.hideFound ? 'checked' : ''}><label for="fHideFound">Только несобранное (скрыть «Собрано»)</label></div>
        <div class="row"><input type="checkbox" id="fCross" ${st.showCrosshair ? 'checked' : ''}><label for="fCross">Прицел в центре карты (для «Отметить ближайшую»)</label></div>
        <div class="row"><input type="checkbox" id="fLine" ${st.showNearestLine ? 'checked' : ''}><label for="fLine">Линия к ближайшему сундуку (при отслеживании позиции)</label></div>`;
      for (const g of LEVEL_GROUPS) {
        const types = [...byType.values()].filter(e => (e.level >= 6 ? 6 : e.level >= 5 ? 5 : 0) === g.level).sort((a, b) => (b.t === 'o17') - (a.t === 'o17') || (a.t === 'custom') - (b.t === 'custom') || b.n - a.n);
        if (!types.length) continue;
        html += `<div class="sec"><span>${g.title}</span><span class="links"><button class="lnk" data-all="${g.level}">все</button><button class="lnk" data-none="${g.level}">ничего</button></span></div>`;
        for (const e of types) {
          const hid = typeHidden(e.t);
          html += `<label class="trow ${hid ? 'off' : ''}"><input type="checkbox" data-type="${e.t}" ${hid ? '' : 'checked'}><img src="${typeIcon(e.t)}" alt=""><span class="nm">${esc(tName(e.t))}</span><span class="ct">${g.level ? `${e.f}/${e.n}` : e.n}</span></label>`;
        }
      }
      html += `<div class="btns" style="margin-top:10px"><button class="btn small" id="fSaveMine">Сохранить как «Мой набор»</button></div>
        <div class="sec"><span>Эта карта</span></div>
        <div class="hint">Если в игре зона уже пройдена на 100%, можно отметить всё сразу.</div>
        <div class="btns"><button class="btn small" id="fMarkChests">Отметить все сундуки</button><button class="btn small" id="fMarkVisible">Отметить все видимые</button><button class="btn small danger" id="fClearMap">Снять отметки на карте</button></div>
        <div class="sec"><span>Подстройка карты</span></div>
        <div class="hint">Если иконки стоят чуть мимо объектов на изображении — сдвиньте изображение этого этажа. Позиция игрока сдвигается вместе с ним.</div>
        <div class="nudge">
          <button class="btn small" data-nudge="-1,0" title="Влево">←</button><button class="btn small" data-nudge="0,-1" title="Вверх">↑</button><button class="btn small" data-nudge="0,1" title="Вниз">↓</button><button class="btn small" data-nudge="1,0" title="Вправо">→</button>
          <select id="fStep" title="Шаг, пикселей изображения"><option value="1">1 px</option><option value="4" selected>4 px</option><option value="16">16 px</option></select>
          <span class="v" id="fOff">${off.dx || off.dy ? `сдвиг ${off.dx}, ${off.dy}` : 'без сдвига'}</span>
          <button class="lnk" id="fOffReset">сброс</button>
        </div>`;
      body.innerHTML = html;
      bindChips(body);
      const fs = $('#fSearch', body), fa = $('#fAllMaps', body);
      const upd = () => { const box = $('#fRes', body); const v = fs.value.trim(); box.innerHTML = v ? resultRows(searchMarkers(v, fa.checked), 40) : ''; bindResults(box, () => closePanel()); };
      fs.oninput = upd; fa.onchange = upd;
      fs.onkeydown = (e) => { if (e.key === 'Enter') { const r = $('[data-go]', body); if (r) r.click(); } };
      if (q) upd();
      if (first) setTimeout(() => fs.focus(), 30);
      $('#fHideFound', body).onchange = (e) => setFilters({ hideFound: e.target.checked });
      $('#fCross', body).onchange = (e) => { saveSettingsSoon({ showCrosshair: e.target.checked }); updateButtons(); };
      $('#fLine', body).onchange = (e) => { saveSettingsSoon({ showNearestLine: e.target.checked }); updateNearest(); };
      $$('input[data-type]', body).forEach(cb => {
        cb.onchange = () => {
          const h = { ...S.settings.hiddenTypes };
          if (cb.checked) delete h[cb.dataset.type]; else h[cb.dataset.type] = true;
          setFilters({ hiddenTypes: h });
        };
      });
      const setGroup = (level, visible) => {
        const h = { ...S.settings.hiddenTypes };
        for (const e of byType.values()) {
          const lv = e.level >= 6 ? 6 : e.level >= 5 ? 5 : 0;
          if (lv !== level) continue;
          if (visible) delete h[e.t]; else h[e.t] = true;
        }
        setFilters({ hiddenTypes: h });
      };
      $$('[data-all]', body).forEach(b => { b.onclick = (e) => { e.preventDefault(); setGroup(Number(b.dataset.all), true); }; });
      $$('[data-none]', body).forEach(b => { b.onclick = (e) => { e.preventDefault(); setGroup(Number(b.dataset.none), false); }; });
      $('#fSaveMine', body).onclick = saveMyFilter;
      $('#fMarkChests', body).onclick = async () => {
        const ids = list.filter(m => m.type === 'o17' && !isFound(m.id)).map(m => m.id);
        if (!ids.length) { toast('Все сундуки уже отмечены'); return; }
        if (await confirmBox('Отметить сундуки', `Отметить как «Собрано» все сундуки в локации «${esc(mapName(mp))}» (${ids.length} шт., все этажи)?`, 'Отметить')) setFound(ids, true, { toast: `Отмечено сундуков: ${ids.length}` });
      };
      $('#fMarkVisible', body).onclick = async () => {
        const ids = list.filter(m => markable(m) && visibleType(m) && !isFound(m.id)).map(m => m.id);
        if (!ids.length) { toast('Нечего отмечать'); return; }
        if (await confirmBox('Отметить всё видимое', `Отметить как «Собрано» все видимые типы меток в локации «${esc(mapName(mp))}» (${ids.length} шт., все этажи)?`, 'Отметить')) setFound(ids, true, { toast: `Отмечено: ${ids.length}` });
      };
      $('#fClearMap', body).onclick = async () => {
        const ids = list.filter(m => isFound(m.id)).map(m => m.id);
        if (!ids.length) { toast('На этой карте нет отметок'); return; }
        if (await confirmBox('Снять отметки', `Снять все отметки (${ids.length}) в локации «${esc(mapName(mp))}»? Это можно отменить кнопкой «Отменить».`, 'Снять', true)) setFound(ids, false, { toast: `Снято отметок: ${ids.length}` });
      };
      const stepSel = $('#fStep', body);
      if (this.step) stepSel.value = this.step;
      stepSel.onchange = () => { this.step = stepSel.value; };
      $$('[data-nudge]', body).forEach(b => {
        b.onclick = () => {
          const [ax, ay] = b.dataset.nudge.split(',').map(Number), k = Number(stepSel.value);
          const o = ovOffset(S.cur.overlay);
          setMapOffset(S.cur.overlay, { dx: clamp(o.dx + ax * k, -400, 400), dy: clamp(o.dy + ay * k, -400, 400) });
          const v = ovOffset(S.cur.overlay);
          $('#fOff', body).textContent = v.dx || v.dy ? `сдвиг ${v.dx}, ${v.dy}` : 'без сдвига';
        };
      });
      $('#fOffReset', body).onclick = () => { setMapOffset(S.cur.overlay, { dx: 0, dy: 0 }); $('#fOff', body).textContent = 'без сдвига'; };
      body.scrollTop = scroll;
    },
  };

  function setMapOffset(o, v) {
    S.settings.mapOffsets = { ...(S.settings.mapOffsets || {}), [o.id]: v };
    saveSettingsSoon({ mapOffsets: { [o.id]: v } });
    const b = overlayBounds(o);
    if (overlayLayer && o === S.cur.overlay) overlayLayer.setBounds(b);
    // позиция игрока: пересчитываем из пикселей изображения
    if (S.player) { const ll = pxToLatLng(o, S.player.x, S.player.y); S.player.lat = ll.lat; S.player.lng = ll.lng; drawPlayer(); updateNearest(); }
  }

  // --- сводка прогресса ---
  // ---------- статистика: сегодня / неделя / всё время ----------
  function statsData(all) {
    const DAY = 864e5;
    const d0 = new Date(); d0.setHours(0, 0, 0, 0);
    const today = d0.getTime();
    const dayIdx = (v) => { const d = new Date(v); d.setHours(0, 0, 0, 0); return Math.round((today - d.getTime()) / DAY); };
    // массовые отметки (импорт, перенос с сайта) — одно и то же время у многих меток; в «сегодня/неделю» их не считаем
    const byTs = new Map();
    for (const v of Object.values(S.found)) if (typeof v === 'number') byTs.set(v, (byTs.get(v) || 0) + 1);
    const st = { cT: 0, cW: 0, aT: 0, aW: 0, days: new Array(14).fill(0), best: null, cAll: 0, cTot: 0, bulk: 0 };
    const perDay = new Map();
    for (const m of all) {
      const ch = isChest(m);
      if (ch) st.cTot++;
      const v = S.found[m.id];
      if (!v) continue;
      if (ch) st.cAll++;
      if (typeof v !== 'number' || v < 1e12 || byTs.get(v) > 5) { st.bulk++; continue; }
      const di = dayIdx(v);
      if (isCollect(m)) { if (di === 0) st.aT++; if (di < 7) st.aW++; }
      if (!ch) continue;
      if (di === 0) st.cT++;
      if (di < 7) st.cW++;
      if (di >= 0 && di < 14) st.days[di]++;
      const dk = new Date(v).toDateString();
      perDay.set(dk, (perDay.get(dk) || 0) + 1);
    }
    for (const [k, n] of perDay) if (!st.best || n > st.best.n) st.best = { k, n };
    let lt = 0, ld = 0;
    for (const mp of S.data.maps.maps) { if (mp.sub) continue; const [f, t] = counts(mp.mid, isChest); if (!t) continue; lt++; if (f === t) ld++; }
    st.locDone = ld; st.locTot = lt;
    return st;
  }
  function statsHtml(all) {
    const st = statsData(all);
    const loc = UIL === 'en' ? 'en-GB' : 'ru-RU';
    const mx = Math.max(1, ...st.days);
    const bars = st.days.slice().reverse().map((n, i) => {
      const d = new Date(); d.setDate(d.getDate() - (13 - i));
      const lbl = d.toLocaleDateString(loc, { day: 'numeric', month: 'short' });
      return `<span class="sbar ${i === 13 ? 'today' : ''}" title="${esc(lbl)}: ${n}"><i style="height:${n ? Math.max(8, Math.round(n / mx * 100)) : 0}%"></i></span>`;
    }).join('');
    const tile = (n, a, b) => `<div class="stile"><b>${n}</b><span>${esc(a)}</span>${b ? `<small>${esc(b)}</small>` : ''}</div>`;
    return `<div class="sec"><span>${esc(TT('Статистика'))}</span></div>
      <div class="stiles">${tile(st.cT, PL(st.cT, 'сундук сегодня', 'сундука сегодня', 'сундуков сегодня', 'chest today', 'chests today'), st.aT ? TT('всего предметов: {n}', { n: st.aT }) : '')}${tile(st.cW, TT('за 7 дней'), st.aW ? TT('всего предметов: {n}', { n: st.aW }) : '')}${tile(st.cAll, TT('за всё время'), TT('из {n}', { n: st.cTot }))}</div>
      <div class="sbars" title="${esc(TT('Сундуки по дням, последние 2 недели'))}">${bars}</div><div class="scap"><span>${esc(TT('2 недели назад'))}</span><span>${esc(TT('сегодня'))}</span></div>
      <div class="srow"><span class="nm"><b>${esc(TT('Зачищено локаций'))}</b> <small>${esc(TT('все сундуки собраны'))}</small></span><span class="pg">${st.locDone}/${st.locTot}</span><span class="bar ${st.locTot && st.locDone === st.locTot ? 'done' : ''}"><i style="width:${st.locTot ? Math.round(st.locDone / st.locTot * 100) : 0}%"></i></span></div>
      ${st.best && st.best.n > 1 ? `<div class="hint">${esc(TT('Лучший день: {n} {w} ({d})', { n: st.best.n, w: PL(st.best.n, 'сундук', 'сундука', 'сундуков', 'chest', 'chests'), d: new Date(st.best.k).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }) }))}</div>` : ''}
      ${st.bulk ? `<div class="hint">${esc(TT('Отметки из импорта и переноса с сайта ({n}) входят только в «за всё время».', { n: st.bulk }))}</div>` : ''}`;
  }

  PANELS.summary = {
    title: 'Прогресс исследования',
    render(body) { this.body = body; this.open = this.open || {}; this.refresh(); this.loadBackups(); },
    async loadBackups() {
      this.backups = await api.invoke('backup:list').catch(() => []);
      if (S.panel === 'summary') this.refresh();
    },
    refresh() {
      const body = this.body || $('#panelBody');
      if (!body || S.panel !== 'summary') return;
      const scroll = body.scrollTop;
      const all = S.markers.filter(m => !m.custom);
      const cnt = (fn) => { let f = 0, t = 0; for (const m of all) if (fn(m)) { t++; if (isFound(m.id)) f++; } return [f, t]; };
      const bar = (f, t) => `<span class="bar ${t && f === t ? 'done' : ''}"><i style="width:${t ? Math.round(f / t * 100) : 0}%"></i></span>`;
      const pct = (f, t) => t ? Math.round(f / t * 100) + '%' : '—';
      const [cf, ct] = cnt(isChest), [af, at] = cnt(isCollect);
      const tiers = [1, 2, 3].map(n => { const [f, t] = cnt(m => isChest(m) && tierOf(m) === n); return `<div class="srow"><i class="tierdot" style="background:${TIERS[n].color}"></i><span class="nm">${TIERS[n].name}</span><span class="pg">${f}/${t}</span>${bar(f, t)}</div>`; }).join('');
      // по мирам
      const worlds = new Map();
      const byMain = new Map();
      for (const mp of S.data.maps.maps) {
        if (mp.sub) continue;
        if (!worlds.has(mp.wid)) worlds.set(mp.wid, []);
        const [f, t] = counts(mp.mid, isChest), [f2, t2] = counts(mp.mid, isCollect);
        const r = { mp, f, t, f2, t2, sf: 0, st: 0, sn: 0 };
        worlds.get(mp.wid).push(r); byMain.set(mp.mid, r);
      }
      for (const mp of S.data.maps.maps) {
        if (!mp.sub) continue;
        const r = byMain.get(mp.sub.parent); if (!r) continue;
        const [f, t] = counts(mp.mid, isChest);
        r.sf += f; r.st += t; r.sn++;
      }
      let wh = '';
      for (const [wid, rows] of worlds) {
        const f = rows.reduce((a, r) => a + r.f + r.sf, 0), t = rows.reduce((a, r) => a + r.t + r.st, 0);
        if (!t) continue;
        const open = this.open[wid];
        wh += `<div class="srow world-row" data-w="${wid}"><span class="caret2 ${open ? 'open' : ''}"></span><span class="nm"><b>${esc(worldName(wid))}</b></span><span class="pg">${f}/${t} · ${pct(f, t)}</span>${bar(f, t)}</div>`;
        if (open) wh += rows.filter(r => r.t || r.t2 || r.st).map(r => `<div class="srow sub ${r.mp.mid === S.cur.mid ? 'cur' : ''}" data-mid="${r.mp.mid}"><span class="nm">${esc(mapName(r.mp))}</span><span class="pg" title="Сундуки">${r.t ? `${r.f}/${r.t}` : '—'}</span>${bar(r.f, r.t)}</div>` +
          (r.st ? `<div class="srow sub nest" data-portals="${r.mp.mid}"><span class="nm">↳ 2D-уровни и помещения <small>${r.sn}</small></span><span class="pg" title="Сундуки">${r.sf}/${r.st}</span>${bar(r.sf, r.st)}</div>` : '')).join('');
      }
      // осталось на этой карте
      const mp = S.cur.map;
      const leftHere = (S.byMid.get(mp.mid) || []).filter(m => isChest(m) && !isFound(m.id));
      const byFloor = new Map();
      for (const m of leftHere) { const k = floorOf(m) || ''; byFloor.set(k, (byFloor.get(k) || 0) + 1); }
      const leftTypes = new Map();
      for (const m of (S.byMid.get(mp.mid) || [])) { if (!isCollect(m) || isFound(m.id) || isChest(m)) continue; leftTypes.set(m.type, (leftTypes.get(m.type) || 0) + 1); }
      const later = S.markers.filter(m => isLater(m.id));
      const custom = S.markers.filter(m => m.custom);
      const notes = Object.keys(S.notes).length;
      const bk = this.backups || [];
      const fmtD = (t) => new Date(t).toLocaleString(UIL === 'en' ? 'en-GB' : 'ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const stx = statsHtml(all);
      body.innerHTML = `
        ${stx}
        <div class="sec"><span>Всего</span></div>
        <div class="srow"><img src="${typeIcon('o17')}" alt=""><span class="nm"><b>Сундуки</b></span><span class="pg">${cf}/${ct} · ${pct(cf, ct)}</span>${bar(cf, ct)}</div>
        ${tiers}
        <div class="srow"><img src="${ALL_ICON}" alt=""><span class="nm"><b>Всё собираемое</b></span><span class="pg">${af}/${at} · ${pct(af, at)}</span>${bar(af, at)}</div>
        <div class="hint">Отложено: ${later.length} · моих меток: ${custom.length} · заметок: ${notes}</div>
        <div class="sec"><span>По мирам</span><span class="links"><button class="lnk" id="sOpenAll">${Object.keys(this.open).length ? 'свернуть' : 'развернуть'}</button></span></div>
        ${wh}
        <div class="sec"><span>Осталось в этой локации</span></div>
        <div class="hint">«${esc(mapName(mp))}»: сундуков ${leftHere.length}${byFloor.size > 1 ? ' (' + [...byFloor].map(([k, n]) => `${esc(k)}: ${n}`).join(', ') + ')' : ''}.</div>
        <div class="chips">${[...leftTypes].sort((a, b) => b[1] - a[1]).map(([t, n]) => `<span class="chip static"><img src="${typeIcon(t)}" alt="">${esc(tName(t))} <span class="ct">${n}</span></span>`).join('')}</div>
        ${leftHere.length ? `<div class="rlist">${resultRows({ list: leftHere.slice().sort((a, b) => tierOf(b) - tierOf(a)).slice(0, 12), total: leftHere.length }, 12)}</div>` : '<div class="note ok">Все сундуки этой локации собраны 🎉</div>'}
        <div class="sec"><span>Отложено (${later.length})</span></div>
        ${later.length ? `<div class="rlist">${resultRows({ list: later.slice(0, 40), total: later.length }, 40)}</div>` : '<div class="hint">Кнопка «⏸ Отложить» в описании метки — для сундуков, которые пока нельзя взять (головоломка, ключ, сюжет).</div>'}
        <div class="sec"><span>Мои метки (${custom.length})</span></div>
        ${custom.length ? `<div class="rlist">${resultRows({ list: custom.slice(0, 40), total: custom.length }, 40)}</div>` : '<div class="hint">Правый клик по пустому месту карты → «Поставить свою метку».</div>'}
        <div class="sec"><span>Экспорт</span></div>
        <div class="btns"><button class="btn small" id="sCsv">Таблица CSV (Excel)</button><button class="btn small" id="sJson">Резервный файл JSON</button></div>
        <div class="sec"><span>Резервные копии</span><span class="links"><button class="lnk" id="sBkFolder">папка</button></span></div>
        <div class="hint">Копия прогресса делается автоматически раз в день (хранятся последние 14), а также перед восстановлением.</div>
        ${bk.length ? bk.slice(0, 20).map(b => `<div class="srow bk"><span class="nm">${esc(fmtD(b.time))}${/-manual-/.test(b.name) ? ' · вручную' : /-before-restore-/.test(b.name) ? ' · до восстановления' : ''}<small>отмечено ${b.found}${b.later ? `, отложено ${b.later}` : ''}${b.custom ? `, своих ${b.custom}` : ''}${b.notes ? `, заметок ${b.notes}` : ''}</small></span><button class="btn small" data-restore="${esc(b.name)}">Восстановить</button></div>`).join('') : '<div class="hint">Копий пока нет.</div>'}
        <div class="btns"><button class="btn small" id="sBkNow">Создать копию сейчас</button></div>
        <div class="sec"><span>Обновления</span></div>
        <div class="hint">Новые метки и локации появляются сами. Новую версию программы просто установите поверх старой — прогресс сохранится.</div>`;
      body.scrollTop = scroll;
      $$('.world-row', body).forEach(r => { r.onclick = () => { const w = r.dataset.w; if (this.open[w]) delete this.open[w]; else this.open[w] = true; this.refresh(); }; });
      $$('[data-mid]', body).forEach(r => { r.onclick = () => { selectMap(Number(r.dataset.mid)); this.refresh(); }; });
      $$('[data-portals]', body).forEach(r => { r.onclick = () => { selectMap(Number(r.dataset.portals)); openPanel('portals'); }; });
      $('#sOpenAll', body).onclick = () => { if (Object.keys(this.open).length) this.open = {}; else for (const w of worlds.keys()) this.open[w] = true; this.refresh(); };
      bindResults(body, () => closePanel());
      $('#sCsv', body).onclick = exportCsv;
      $('#sJson', body).onclick = exportProgress;
      $('#sBkFolder', body).onclick = () => api.invoke('backup:open');
      $('#sBkNow', body).onclick = async () => { const n = await api.invoke('backup:create'); toast(n ? 'Резервная копия создана' : 'Нечего сохранять — прогресс пуст', { kind: n ? 'good' : '' }); this.loadBackups(); };
      $$('[data-restore]', body).forEach(b => {
        b.onclick = async () => {
          if (!(await confirmBox('Восстановить прогресс', 'Заменить текущий прогресс копией? Текущее состояние будет сохранено отдельной копией «до восстановления».', 'Восстановить', true))) return;
          const p = await api.invoke('backup:restore', b.dataset.restore);
          if (!p) { toast('Не удалось прочитать копию', { kind: 'bad' }); return; }
          applyProgress(p);
          toast('Прогресс восстановлен', { kind: 'good' });
          this.loadBackups();
        };
      });
    },
  };

  // заменить весь прогресс (восстановление из копии)
  function applyProgress(p, o) {
    if (p && p.rev) S.progRev = p.rev;
    if (o && o.quiet) {
      const J = (v) => JSON.stringify(v);
      if (J(p.found || {}) === J(S.found) && J(p.later || {}) === J(S.later) && J(p.notes || {}) === J(S.notes) && J(p.custom || []) === J(S.custom)) return;
    }
    for (const c of S.custom) unindexCustom(c.id);
    S.found = { ...(p.found || {}) }; S.later = { ...(p.later || {}) }; S.notes = { ...(p.notes || {}) };
    S.custom = Array.isArray(p.custom) ? p.custom.map(c => ({ ...c })) : [];
    for (const c of S.custom) indexCustom(c);
    S.undo = [];
    afterProgressChange(null);
  }

  function csvCell(v) { const s = String(v == null ? '' : v); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function exportCsv() {
    const rows = [['Мир', 'Локация', 'Этаж', 'Тип', 'Название', 'ID', 'Статус', 'Дата отметки', 'Заметка']];
    const list = S.markers.filter(m => markable(m) || m.custom);
    const order = new Map(S.data.maps.maps.map((m, i) => [m.mid, i]));
    list.sort((a, b) => (order.get(a.mid) - order.get(b.mid)) || String(a.sid).localeCompare(String(b.sid)) || a.type.localeCompare(b.type));
    for (const m of list) {
      const mp = S.mapById.get(m.mid);
      if (!mp) continue;
      const st = isFound(m.id) ? 'собрано' : isLater(m.id) ? 'отложено' : 'не собрано';
      const dt = isFound(m.id) && typeof S.found[m.id] === 'number' ? new Date(S.found[m.id]).toLocaleString(UIL === 'en' ? 'en-GB' : 'ru-RU') : '';
      rows.push([worldName(mp.wid), mapName(mp), floorOf(m), m.type === 'o17' ? TIERS[tierOf(m)].one : tName(m.type), mTitle(m), m.custom ? 'моя метка' : m.id, st, dt, S.notes[m.id] || '']);
    }
    const text = rows.map(r => r.map(csvCell).join(';')).join('\r\n');
    api.invoke('file:export', { text, kind: 'csv', name: `hsr-progress-${new Date().toISOString().slice(0, 10)}.csv` }).then(p => { if (p) toast('Таблица сохранена: ' + (rows.length - 1) + ' строк', { kind: 'good' }); });
  }

  // --- настройки ---
  let hkRec = null;
  function hkStopRecording() {
    if (!hkRec) return;
    hkRec.el.classList.remove('rec');
    hkRec.el.value = accLabel(S.settings.hotkeys[hkRec.action]);
    window.removeEventListener('keydown', hkRec.fn, true);
    hkRec = null;
    api.invoke('hotkeys:pause', false).then(e => { S.hotkeyErrors = e || {}; refreshPanelSoon(); });
  }
  function codeToKey(code) {
    let m;
    if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
    if ((m = /^Digit(\d)$/.exec(code))) return m[1];
    if ((m = /^Numpad(\d)$/.exec(code))) return 'num' + m[1];
    if (/^F\d{1,2}$/.test(code)) return code;
    const map = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Space: 'Space', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backquote: '`', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Backslash: '\\', Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', NumpadAdd: 'numadd', NumpadSubtract: 'numsub', NumpadMultiply: 'nummult', NumpadDivide: 'numdiv', Tab: 'Tab' };
    return map[code] || null;
  }
  function hkStartRecording(el, action, single) {
    hkStopRecording();
    el.classList.add('rec');
    el.value = single ? 'Нажмите клавишу…' : 'Нажмите сочетание…';
    const fn = (e) => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { hkStopRecording(); return; }
      if (!single && (e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        const a = action; hkStopRecording(); saveSettings({ hotkeys: { [a]: '' } }).then(() => refreshPanelSoon()); return;
      }
      const key = codeToKey(e.code);
      if (!key) return;
      if (single) {
        if (!/^[A-Z0-9]$/.test(key) && !/^F\d+$/.test(key) && key !== 'Space') return;
        const a = action; hkStopRecording();
        saveSettings({ autoMark: { key: key === 'Space' ? 'SPACE' : key } }).then(() => refreshPanelSoon());
        return;
      }
      const mods = [];
      if (e.ctrlKey) mods.push('CommandOrControl');
      if (e.altKey) mods.push('Alt');
      if (e.shiftKey) mods.push('Shift');
      if (!mods.length && !/^F\d+$/.test(key)) { el.value = 'Нужен Ctrl / Alt / Shift'; return; }
      const acc = [...mods, key].join('+');
      const a = action; hkStopRecording();
      saveSettings({ hotkeys: { [a]: acc } }).then(r => { refreshPanelSoon(); if (r.hotkeyErrors && r.hotkeyErrors[a]) toast('Сочетание ' + accLabel(acc) + ': ' + r.hotkeyErrors[a], { kind: 'bad' }); });
    };
    hkRec = { el, action, fn };
    window.addEventListener('keydown', fn, true);
    api.invoke('hotkeys:pause', true);
  }

  PANELS.settings = {
    title: 'Настройки',
    async render(body) {
      this.body = body;
      this.displays = await api.invoke('capture:displays').catch(() => []);
      this.refresh();
    },
    refresh() {
      const body = this.body || $('#panelBody');
      if (!body || S.panel !== 'settings') return;
      const st = S.settings, t = st.tracking, am = st.autoMark;
      const scroll = body.scrollTop;
      const pct = (v) => Math.round(v * 100) + '%';
      const msc = mapScaleFor(S.trackMid || S.cur.mid);
      const kNorm = (msc.k || 1.1 / 95) * 95;
      const kSrc = { learned: 'выучен на этом ПК', table: 'по скриншотам игроков', detected: 'найден автоматически', guess: 'примерно, уточнится сам' }[msc.src] || '';
      const calibTxt = t.calib ? `настроена (радиус ${(t.calib.r * 100).toFixed(1)}% высоты экрана)` : '<b style="color:var(--red)">не настроена</b>';
      const hkRows = Object.keys(HOTKEY_LABELS).map(a => `<div class="row"><label>${HOTKEY_LABELS[a]}${S.hotkeyErrors[a] ? ` <span style="color:var(--red)">(${esc(S.hotkeyErrors[a])})</span>` : ''}</label><input class="inp hk ${S.hotkeyErrors[a] ? 'err' : ''}" readonly data-hk="${a}" value="${esc(accLabel(st.hotkeys[a]))}"></div>`).join('');
      const disp = (this.displays || []).map(d => `<option value="${d.id}" ${String(t.displayId || (this.displays.find(x => x.primary) || {}).id) === d.id ? 'selected' : ''}>${esc(d.label)}</option>`).join('');
      const T = HSRThemes, thc = st.theme || {}, thr = T.resolve(thc);
      const tab = this.tab || 'view';
      const TABS = [['view', 'Вид'], ['keys', 'Клавиши'], ['track', 'Отслеживание'], ['mark', 'Авто-отметка'], ['extra', 'Мини-карта и маршрут'], ['data', 'Данные'], ['about', 'О программе']];
      const thCards = T.THEMES.map(th => {
        const v = { ...th.v };
        const stars = [[12, 18], [30, 26], [58, 16], [76, 30], [90, 20], [46, 34]].map(([x, y]) => `<i class="st" style="left:${x}%;top:${y}px;${th.light ? 'background:' + v.dimmer : ''}"></i>`).join('');
        return `<button class="thcard ${thr.t.id === th.id ? 'on' : ''}" data-theme="${th.id}" title="${esc(th.desc)}"><span class="pv" style="background:${v.bg}"><span class="tb" style="background:linear-gradient(${v.title1},${v.title2});border-bottom:1px solid ${v.line}"></span>${stars}<i class="a1" style="background:${v.gold}"></i><i class="a2" style="background:${v.teal}"></i><i class="ln" style="background:linear-gradient(90deg,${v.gold},${v.teal})"></i></span><span class="nm">${esc(th.name)}</span><span class="ds">${esc(th.desc)}</span></button>`;
      }).join('');
      const P = {};
      P.view = `
        <div class="sec"><span>Тема оформления</span><span class="links"><button class="lnk" id="thReset">сбросить</button></span></div>
        <div class="themes">${thCards}</div>
        <div class="row"><label>Основной цвет</label><input type="color" id="thAcc" value="${thr.v.gold}">${thc.accent ? '<button class="lnk" data-threset="accent">как в теме</button>' : ''}</div>
        <div class="row"><label>Второй цвет (позиция, маршрут)</label><input type="color" id="thAcc2" value="${thr.v.teal}">${thc.accent2 ? '<button class="lnk" data-threset="accent2">как в теме</button>' : ''}</div>
        <div class="row"><label>Масштаб интерфейса</label><input type="range" id="thZoom" min="85" max="130" step="5" value="${Math.round((thc.zoom || 1) * 100)}"><span class="v" id="thZoomV">${Math.round((thc.zoom || 1) * 100)}%</span></div>
        <div class="row"><label>Углы кнопок и окон</label><select id="thRadius"><option value="sharp" ${thc.radius === 'sharp' ? 'selected' : ''}>Строгие</option><option value="normal" ${!thc.radius || thc.radius === 'normal' ? 'selected' : ''}>Стандартные</option><option value="round" ${thc.radius === 'round' ? 'selected' : ''}>Скруглённые</option></select></div>
        <div class="row"><input type="checkbox" id="thStars" ${thc.stars !== false ? 'checked' : ''}><label for="thStars">Звёздный узор на фоне панелей</label></div>

        <div class="sec"><span>Окно</span></div>
        <div class="row"><label>Непрозрачность</label><input type="range" id="sOp" min="20" max="100" value="${Math.round(st.opacity * 100)}"><span class="v" id="sOpV">${pct(st.opacity)}</span></div>
        <div class="row"><label>Непрозрачность при кликах сквозь окно</label><input type="range" id="sCtOp" min="20" max="100" value="${Math.round(st.ctOpacity * 100)}"><span class="v" id="sCtOpV">${pct(st.ctOpacity)}</span></div>
        <div class="row"><input type="checkbox" id="sTop" ${st.alwaysOnTop ? 'checked' : ''}><label for="sTop">Поверх всех окон (поверх игры)</label></div>
        <div class="row"><input type="checkbox" id="sLite" ${st.lite ? 'checked' : ''}><label for="sLite" title="Без анимаций и размытия, слежение реже и в один поток — для слабых ПК и ноутбуков">Лёгкий режим (слабый ПК)${st.lite && st.liteAuto ? ' — включён сам' : ''}</label></div>
        <div class="row"><input type="checkbox" id="sCompact" ${st.compact ? 'checked' : ''}><label for="sCompact">Компактный режим (только карта)</label></div>
        ${S.meta.win32 ? `<div class="row"><input type="checkbox" id="sAutoHide" ${st.autoHide ? 'checked' : ''}><label for="sAutoHide">Прятать, когда игра не активна (Alt+Tab в браузер и т.п.)</label></div>` : ''}
        <div class="row"><input type="checkbox" id="sCap" ${st.hideFromCapture ? 'checked' : ''}><label for="sCap">Скрывать окно от записи экрана (OBS, Discord, отслеживание)</label></div>
        <div class="hint">«Клики сквозь окно» — мышь управляет игрой, а оверлей только показывает карту. Включается кнопкой <kbd>⇲</kbd> или <kbd>${esc(accLabel(st.hotkeys.toggleClickThrough))}</kbd>.</div>

        <div class="sec"><span>Метки на карте</span></div>
        <div class="row"><label>Размер иконок</label><input type="range" id="sIcon" min="16" max="44" value="${st.iconSize}"><span class="v" id="sIconV">${st.iconSize}px</span></div>
        <div class="row"><label>Вид иконок</label><select id="sStyle"><option value="pin" ${st.iconStyle !== 'round' ? 'selected' : ''}>Булавки, как на сайте</option><option value="round" ${st.iconStyle === 'round' ? 'selected' : ''}>Круглые значки</option></select></div>
        <div class="row"><input type="checkbox" id="sZoomSc" ${st.iconZoomScale !== false ? 'checked' : ''}><label for="sZoomSc">Иконки меньше при отдалении карты</label></div>
        <div class="row"><input type="checkbox" id="sTierC" ${st.tierColors !== false ? 'checked' : ''}><label for="sTierC">Цветная обводка: <span style="color:${TIERS[2].color}">ценные</span> и <span style="color:${TIERS[3].color}">роскошные</span> сундуки</label></div>
        <div class="row"><label>Собранные метки</label><select id="sFound"><option value="dim" ${!st.hideFound ? 'selected' : ''}>Тусклые, с галочкой</option><option value="hide" ${st.hideFound ? 'selected' : ''}>Скрывать</option></select></div>
        <div class="row"><input type="checkbox" id="sOutline" ${st.iconOutline ? 'checked' : ''}><label for="sOutline">Контрастная обводка значков (лучше видно на светлых картах)</label></div>
        <div class="row"><input type="checkbox" id="sGhost" ${st.ghostFloors !== false ? 'checked' : ''}><label for="sGhost">Сундуки других этажей — полупрозрачные значки со стрелкой ↑ / ↓</label></div>
        <div class="row"><input type="checkbox" id="sCl" ${st.cluster ? 'checked' : ''}><label for="sCl">Группировать метки при отдалении (число — сколько не собрано)</label></div>
        <div class="row"><label>Группировать, пока масштаб меньше</label><input type="range" id="sClZ" min="70" max="120" step="5" value="${Math.round((st.clusterZoom || 9.5) * 10)}" ${st.cluster ? '' : 'disabled'}><span class="v" id="sClZV">${(st.clusterZoom || 9.5).toFixed(1)}</span></div>
        <div class="row"><input type="checkbox" id="stTips" ${st.tips !== false ? 'checked' : ''}><label for="stTips">Фото и советы игроков в карточке метки (нужен интернет)</label></div>
        <div class="hint">Фото — скриншоты игроков с сайта star-rail-map.appsample.com: где лежит сундук и как к нему пройти. Есть не у всех меток. Нажмите на фото, чтобы открыть его крупно.</div>`;
      P.keys = `
        <div class="sec"><span>Горячие клавиши</span><span class="links"><button class="lnk" id="hkReset">по умолчанию</button></span></div>
        <div class="hint">Нажмите на поле и затем сочетание. <kbd>Backspace</kbd> — отключить, <kbd>Esc</kbd> — отмена. Работают и в игре.</div>
        ${hkRows}`;
      P.track = `
        <div class="sec"><span>Отслеживание позиции</span></div>
        <div class="hint">Программа находит персонажа по мини-карте на экране — только читает изображение экрана, ничего не меняет в игре.</div>
        <div class="row"><input type="checkbox" id="tOn" ${tracker.running ? 'checked' : ''}><label for="tOn">Включить отслеживание позиции</label></div>
        <div class="row"><label>Монитор с игрой</label><select id="tDisp">${disp}</select></div>
        <div class="row"><label>Мини-карта: ${calibTxt}</label><button class="btn small" id="tCalib">Настроить…</button></div>
        <div class="row"><input type="checkbox" id="tFollow" ${t.follow ? 'checked' : ''}><label for="tFollow">Карта следует за персонажем</label></div>
        <div class="row"><input type="checkbox" id="tFloor" ${t.autoFloor ? 'checked' : ''}><label for="tFloor">Автоматически переключать этаж</label></div>
        <div class="hint">Локация определяется сама: после телепорта, входа в здание или 2D-уровень карта переключится автоматически. Можно спокойно смотреть другие карты — слежение не собьётся, а кнопка «Вернуться» вернёт к персонажу.</div>
        <details class="adv" ${this.adv ? 'open' : ''}><summary>Дополнительно</summary>
        <div class="row"><label>Масштаб мини-карты здесь: ${'×' + kNorm.toFixed(2) + ' <span class="dim">(' + kSrc + ')</span>'}</label><button class="btn small" id="tScale">Подобрать</button></div>
        <div class="row"><label>Масштаб вручную</label><input type="range" id="tScaleR" min="0" max="1000" value="${kNorm ? Math.round(Math.log(kNorm / 0.3) / Math.log(4 / 0.3) * 1000) : 500}" ${kNorm ? '' : 'disabled'}><span class="v" id="tScaleV">${kNorm ? '×' + kNorm.toFixed(2) : '—'}</span></div>
        <div class="row"><label>Порог уверенности</label><input type="range" id="tMin" min="20" max="70" value="${Math.round(t.minScore * 100)}"><span class="v" id="tMinV">${Math.round(t.minScore * 100)}%</span></div>
        <div class="row"><label>Кадров в секунду (пока персонаж идёт; стоит — реже, само)</label><input type="range" id="tFps" min="2" max="15" value="${t.fps}"><span class="v" id="tFpsV">${t.fps}</span></div>
        ${S.meta.win32 ? `<div class="row"><input type="checkbox" id="tPause" ${t.pauseUnfocused ? 'checked' : ''}><label for="tPause">Пауза, когда игра не в фокусе (экономия CPU)</label></div>` : ''}
        <div class="row"><input type="checkbox" id="tDbg" ${t.debug ? 'checked' : ''}><label for="tDbg">Показать, что видит программа</label></div>
        <div class="dbgwrap" style="${t.debug ? '' : 'display:none'}"><canvas id="dbg" width="120" height="120"></canvas><div class="dbginfo" id="dbgInfo">—</div></div>
        <div class="btns"><button class="btn small" id="tDiag" title="Записать 15 кадров мини-карты и результаты распознавания в папку — их можно отправить автору, если позиция находится плохо">Записать диагностику</button><button class="btn small" id="tResetK" title="Забыть масштабы, выученные на этом компьютере">Сбросить масштабы</button></div>
        </details>
        <div class="hint">В открытом поле без ориентиров (вода, пустые площади) позиция может находиться не сразу — пройдите немного рядом со стенами, углами, лестницами.</div>`;
      P.mark = `
        <div class="sec"><span>Авто-отметка «Собрано»</span></div>
        <div class="row"><input type="checkbox" id="aOn" ${am.enabled ? 'checked' : ''}><label for="aOn">Отмечать метку как «Собрано», когда я нажимаю клавишу взаимодействия рядом с ней (нужно отслеживание позиции)</label></div>
        <div class="row"><label>Клавиша взаимодействия</label><input class="inp hk" readonly id="aKey" value="${esc(am.key)}" style="width:90px"></div>
        <div class="row"><label>Радиус</label><input type="range" id="aRad" min="2" max="15" step="0.5" value="${am.radiusM || 6}"><span class="v" id="aRadV">${TT('≈{n} м', { n: am.radiusM || 6 })}</span></div>
        <div class="row"><label>Что отмечать</label><select id="aScope">
          <option value="chests" ${am.scope === 'chests' ? 'selected' : ''}>Только сундуки</option>
          <option value="collect" ${am.scope === 'collect' ? 'selected' : ''}>Всё собираемое (сундуки, материалы для чтения, пузыри памяти…)</option>
          <option value="all" ${am.scope === 'all' ? 'selected' : ''}>Все видимые метки</option></select></div>
        <div class="row"><input type="checkbox" id="aSnd" ${am.sound ? 'checked' : ''}><label for="aSnd">Звук при отметке</label></div>
        <div class="row"><input type="checkbox" id="aWalk" ${am.walk ? 'checked' : ''}><label for="aWalk">${TT('Отмечать и без клавиши, если пройти вплотную (≈{n} м) — может ошибаться', { n: am.walkRadiusM || 2.5 })}</label></div>
        <div class="row"><label>Когда отмечать</label><select id="aConfirm">
          <option value="key" ${am.confirm !== 'reward' ? 'selected' : ''}>Сразу по нажатию клавиши</option>
          <option value="reward" ${am.confirm === 'reward' ? 'selected' : ''}>Ждать окно наград (эксперимент)</option></select></div>
        <div class="reward-opts" style="${am.confirm === 'reward' ? '' : 'display:none'}">
          <div class="hint">После нажатия <kbd>${esc(am.key)}</kbd> рядом с сундуком программа ${(am.wait || 3.5).toFixed(1)} с следит за областью экрана, где появляется список полученных предметов. Отметка ставится, только если область заметно изменилась (а не вся картинка, как при повороте камеры).</div>
          <div class="row"><label>Область, % экрана: слева, сверху, справа, снизу</label></div>
          <div class="row region"><input class="inp num" id="rX1" type="number" min="0" max="100" value="${Math.round(am.region.x1 * 100)}"><input class="inp num" id="rY1" type="number" min="0" max="100" value="${Math.round(am.region.y1 * 100)}"><input class="inp num" id="rX2" type="number" min="0" max="100" value="${Math.round(am.region.x2 * 100)}"><input class="inp num" id="rY2" type="number" min="0" max="100" value="${Math.round(am.region.y2 * 100)}"><button class="btn small" id="rShow">Показать</button><button class="lnk" id="rReset">сброс</button></div>
          <div class="row"><label>Ждать, секунд</label><input type="range" id="aWait" min="10" max="80" value="${Math.round((am.wait || 3.5) * 10)}"><span class="v" id="aWaitV">${(am.wait || 3.5).toFixed(1)} с</span></div>
        </div>
        ${S.meta.win32 ? '' : '<div class="note warn">Чтение клавиши взаимодействия доступно только в Windows.</div>'}
        <div class="hint">Отмечаются только видимые типы меток на текущем этаже. Ошибочную отметку отменяет <kbd>${esc(accLabel(st.hotkeys.undo))}</kbd>.</div>`;
      const hd = st.hud || {}, cl = st.cleanup || {};
      P.extra = `
        <div class="sec"><span>Подсказки у мини-карты</span></div>
        <div class="hint">Прозрачное окно поверх мини-карты игры: сундуки прямо на мини-карте, стрелка и расстояние до ближайшего, индикатор отслеживания, карточка с фото при приближении. Клики проходят сквозь него, в запись экрана оно не попадает. Нужно отслеживание позиции.</div>
        ${S.meta.hudMinimap === false && S.meta.win32 ? '<div class="note warn">В этой версии Windows значки поверх мини-карты помешали бы отслеживанию, поэтому они не рисуются — стрелка, статус и карточка показываются справа от мини-карты. Значки на мини-карте работают в Windows 10 (версия 2004 и новее) и Windows 11.</div>' : ''}
        <div class="row"><input type="checkbox" id="hOn" ${hd.enabled ? 'checked' : ''}><label for="hOn">Показывать подсказки у мини-карты</label></div>
        <div class="row"><input type="checkbox" id="hIcons" ${hd.icons !== false ? 'checked' : ''}><label for="hIcons">Сундуки прямо на мини-карте игры (в настоящем масштабе)</label></div>
        <div class="row"><label>Что показывать на мини-карте</label><select id="hScope"><option value="chests" ${hd.scope !== 'collect' ? 'selected' : ''}>Сундуки</option><option value="collect" ${hd.scope === 'collect' ? 'selected' : ''}>Всё собираемое</option></select></div>
        <div class="row"><input type="checkbox" id="hArrow" ${hd.arrow !== false ? 'checked' : ''}><label for="hArrow">Стрелка и расстояние до ближайшего (и подсказка «этажом выше / ниже»)</label></div>
        <div class="row"><input type="checkbox" id="hStatus" ${hd.status !== false ? 'checked' : ''}><label for="hStatus">Индикатор отслеживания: «вижу / ищу / потеряла»</label></div>
        <div class="row"><input type="checkbox" id="hCard" ${hd.card !== false ? 'checked' : ''}><label for="hCard">Карточка с фото и советом, когда подходите к сундуку</label></div>
        <div class="row"><input type="checkbox" id="hSound" ${hd.sound !== false ? 'checked' : ''}><label for="hSound">Тихий звук, когда подходите к несобранному сундуку</label></div>
        <div class="row"><label>Карточка и звук ближе, чем</label><input type="range" id="hCardDist" min="8" max="40" value="${hd.cardDist || 20}"><span class="v" id="hCardDistV">${hd.cardDist || 20} м</span></div>
        <div class="row"><input type="checkbox" id="hPassed" ${hd.passed !== false ? 'checked' : ''}><label for="hPassed">Напоминать, если прошли мимо несобранного сундука</label></div>
        <div class="row"><label>Радиус мини-карты игры, примерно</label><input type="range" id="hMeters" min="15" max="80" value="${hd.meters || 30}"><span class="v" id="hMetersV">${hd.meters || 30} м</span></div>
        <div class="hint">Метры — примерная оценка: игра не сообщает расстояние. Если кажется, что «≈20 м» на деле ближе или дальше — подстройте радиус.</div>
        <div class="row"><label>Размер подписей</label><input type="range" id="hSize" min="80" max="160" step="10" value="${Math.round((hd.size || 1) * 100)}"><span class="v" id="hSizeV">${Math.round((hd.size || 1) * 100)}%</span></div>
        ${S.meta.win32 ? `<div class="row"><input type="checkbox" id="hGame" ${hd.onlyGame !== false ? 'checked' : ''}><label for="hGame">Только когда игра активна</label></div>` : ''}

        <div class="sec"><span>Дочистить локацию</span></div>
        <div class="row"><input type="checkbox" id="clOn" ${cl.enabled !== false ? 'checked' : ''}><label for="clOn">Когда в локации осталось мало сундуков — крупные пульсирующие метки, список с расстояниями и маршрут только по ним</label></div>
        <div class="row"><label>Включать, когда осталось не больше</label><input type="range" id="clLeft" min="1" max="6" value="${cl.left || 3}"><span class="v" id="clLeftV">${cl.left || 3}</span></div>
        <div class="hint">Когда собран последний сундук локации — небольшой праздник и подсказка, какую локацию этого мира проще всего дочистить следующей.</div>

        <div class="sec"><span>Радар</span></div>
        <div class="hint">Дополнительный круг справа от мини-карты: направление на ближайшие сундуки и дальность в радиусах мини-карты (ближние разнесены, дальние прижаты к краю).</div>
        <div class="row"><input type="checkbox" id="rdOn" ${st.radar.enabled ? 'checked' : ''}><label for="rdOn">Показывать радар</label></div>
        <div class="row"><label>Размер</label><input type="range" id="rdSize" min="100" max="300" step="10" value="${st.radar.size}"><span class="v" id="rdSizeV">${st.radar.size}px</span></div>
        <div class="row"><label>Сколько ближайших</label><input type="range" id="rdCount" min="1" max="12" value="${st.radar.count}"><span class="v" id="rdCountV">${st.radar.count}</span></div>
        <div class="row"><label>Что показывать</label><select id="rdScope"><option value="chests" ${st.radar.scope !== 'collect' ? 'selected' : ''}>Сундуки</option><option value="collect" ${st.radar.scope === 'collect' ? 'selected' : ''}>Всё собираемое</option></select></div>

        <div class="sec"><span>Маршрут</span></div>
        <div class="row"><input type="checkbox" id="roOn" ${st.route.on ? 'checked' : ''}><label for="roOn">Показывать маршрут по несобранным меткам этажа</label></div>
        <div class="row"><label>По каким меткам</label><select id="roScope"><option value="chests" ${st.route.scope !== 'visible' ? 'selected' : ''}>Только сундуки</option><option value="visible" ${st.route.scope === 'visible' ? 'selected' : ''}>Всё видимое собираемое</option></select></div>
        <div class="row"><label>Начало маршрута</label><select id="roStart"><option value="auto" ${!st.route.start || st.route.start === 'auto' ? 'selected' : ''}>От персонажа или якоря</option><option value="anchor" ${st.route.start === 'anchor' ? 'selected' : ''}>Всегда от якоря</option><option value="center" ${st.route.start === 'center' ? 'selected' : ''}>От персонажа или центра</option></select></div>
        <div class="row"><input type="checkbox" id="roTp" ${st.route.tp !== false ? 'checked' : ''}><label for="roTp">Телепорты к якорям, если так быстрее (значок «ТП» на карте)</label></div>
        <div class="hint">«От персонажа или якоря»: при отслеживании маршрут идёт от вашей позиции, без него — от лучшего пространственного якоря этажа (с него путь по всем сундукам самый короткий): телепортируйтесь к нему и идите по номерам. Маршрут пересчитывается после каждой отметки, отложенные метки в него не входят. Когда этаж собран, маршрут предложит следующий этаж.</div>`;
      const newList = Object.entries(st.newMaps || {}).filter(([mid]) => isNewMap(Number(mid)) && S.mapById.get(Number(mid))).map(([mid]) => S.mapById.get(Number(mid)));
      P.data = `
        <div class="sec"><span>Данные карты</span></div>
        <div class="hint">${(() => { const nm = S.data.maps.maps.filter(m => !m.sub).length, ns = S.data.maps.maps.length - nm, pl = (n, a, b, c) => { const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : (d >= 2 && d <= 4 && (h < 12 || h > 14) ? b : c); }; return `На карте ${nm} ${pl(nm, 'локация', 'локации', 'локаций')} и ${ns} ${pl(ns, '2D-уровень', '2D-уровня', '2D-уровней')} и помещений. Собрано всего: ${Object.keys(S.found).length}.`; })()}</div>
        <div class="hint">Новые локации и метки появляются сами — в «Навигации» они помечены <span class="badge-new">новое</span>.</div>
        ${newList.length ? `<div class="note ok">Недавно добавлены: ${newList.map(mp => `<button class="lnk" data-go-map="${mp.mid}">${esc(mapName(mp))}</button>`).join(', ')}</div>` : ''}
        <div class="btns"><button class="btn small" id="dRefresh">Проверить обновления сейчас</button></div>
        <div class="sec"><span>Прогресс</span></div>
        <div class="btns"><button class="btn small" id="dExport">Экспорт прогресса</button><button class="btn small" id="dImport">Импорт прогресса</button></div>
        <div class="btns"><button class="btn small" id="dFromSite">Перенести прогресс с сайта…</button><button class="btn small" id="dToSite">Отправить прогресс на сайт…</button></div>
        <div class="btns"><button class="btn small" id="dSummary">Прогресс исследования, CSV и резервные копии…</button></div>
        <div class="btns"><button class="btn small" id="dFolder">Папка с данными</button>${S.meta.win32 ? '<button class="btn small" id="dAdmin">Перезапустить от администратора</button>' : ''}<button class="btn small danger" id="dReset">Сбросить весь прогресс</button></div>`;
      P.about = `
        <div class="about"><img src="icon.png" alt=""><div><div class="t1">HSR Chest Overlay</div><div class="t2">Версия ${esc(S.meta.version)} · карта сундуков Honkai: Star Rail поверх игры</div><div class="t2">Автор: <span class="auth">${esc(S.meta.author || 'z1kzak')}</span></div></div></div>
        <div class="hint">Неофициальная программа, не связана с HoYoverse. Не читает память игры и ничего в неё не внедряет — только смотрит на изображение экрана (если включено отслеживание позиции).</div>
        <div class="sec"><span>Благодарности</span></div>
        <div class="credit">• Метки, карты и фото игроков: <b>star-rail-map.appsample.com</b><br>• 2D-уровни, сны и особые помещения: <b>интерактивная карта HoYoLAB</b><br>• Названия — официальные, как в игре<br>• Honkai: Star Rail © HoYoverse</div>
        <div class="sec"><span>Обновления</span></div>
        <div class="hint">Метки и новые локации обновляются сами. Новую версию программы установите поверх старой — прогресс и настройки сохранятся.</div>
        <div class="sec"><span>Запуск и удаление</span></div>
        <div class="row"><input type="checkbox" id="aLauncher" ${S.settings.launcher && S.settings.launcher.skip ? '' : 'checked'}><label for="aLauncher">Показывать лаунчер при запуске программы</label></div>
        <div class="hint">В лаунчере — запуск игры вместе с оверлеем, загрузка карт для работы без интернета и удаление программы. Его можно открыть и из меню значка в трее.</div>
        <div class="btns"><button class="btn small" id="aHelp">Краткая справка</button><button class="btn small" id="aOpenL">Открыть лаунчер</button></div>`;
      body.innerHTML = `<div class="tabs">${TABS.map(([id, nm]) => `<button class="tab ${tab === id ? 'on' : ''}" data-tab="${id}">${nm}</button>`).join('')}</div>${P[tab] || P.view}`;
      body.scrollTop = scroll;
      this.bind(body);
    },
    bind(body) {
      const on = (sel, ev, fn) => { const el = $(sel, body); if (el) el[ev] = fn; };
      { const adv = $('details.adv', body); if (adv) adv.ontoggle = () => { this.adv = adv.open; }; }
      $$('[data-tab]', body).forEach(b => { b.onclick = () => { if (this.tab === b.dataset.tab) return; hkStopRecording(); this.tab = b.dataset.tab; body.scrollTop = 0; this.refresh(); body.scrollTop = 0; }; });
      const setTheme = (patch, rerender) => { const th = { ...(S.settings.theme || {}), ...patch }; S.settings.theme = th; applyTheme(); saveSettingsSoon({ theme: patch }); radarSoon(); renderMarkersSoon(); if (rerender) this.refresh(); };
      $$('[data-theme]', body).forEach(b => { b.onclick = () => setTheme({ id: b.dataset.theme, accent: null, accent2: null }, true); });
      on('#thAcc', 'oninput', (e) => setTheme({ accent: e.target.value }));
      on('#thAcc', 'onchange', () => this.refresh());
      on('#thAcc2', 'oninput', (e) => setTheme({ accent2: e.target.value }));
      on('#thAcc2', 'onchange', () => this.refresh());
      $$('[data-threset]', body).forEach(b => { b.onclick = () => setTheme({ [b.dataset.threset]: null }, true); });
      on('#thZoom', 'oninput', (e) => { $('#thZoomV').textContent = e.target.value + '%'; setTheme({ zoom: Number(e.target.value) / 100 }); });
      on('#thRadius', 'onchange', (e) => setTheme({ radius: e.target.value }));
      on('#thStars', 'onchange', (e) => setTheme({ stars: e.target.checked }));
      on('#thReset', 'onclick', () => setTheme({ id: 'express', accent: null, accent2: null, zoom: 1, radius: 'normal', stars: true }, true));
      on('#stTips', 'onchange', (e) => saveSettingsSoon({ tips: e.target.checked }));
      on('#sLite', 'onchange', (e) => { S.settings.lite = e.target.checked; S.settings.liteAuto = false; document.documentElement.classList.toggle('lite', e.target.checked); saveSettingsSoon({ lite: e.target.checked, liteAuto: false }); tracker.setConfig(trackerCfg()); });
      $$('[data-go-map]', body).forEach(b => { b.onclick = () => selectMap(Number(b.dataset.goMap)); });
      on('#sOp', 'oninput', (e) => { const v = e.target.value / 100; $('#sOpV').textContent = e.target.value + '%'; saveSettings({ opacity: v }); });
      on('#sCtOp', 'oninput', (e) => { const v = e.target.value / 100; $('#sCtOpV').textContent = e.target.value + '%'; saveSettings({ ctOpacity: v }); });
      on('#sIcon', 'oninput', (e) => { $('#sIconV').textContent = e.target.value + 'px'; S.settings.iconSize = Number(e.target.value); renderMarkers(); saveSettingsSoon({ iconSize: Number(e.target.value) }); });
      on('#sStyle', 'onchange', (e) => { saveSettingsSoon({ iconStyle: e.target.value }); renderMarkers(); });
      on('#sZoomSc', 'onchange', (e) => { saveSettingsSoon({ iconZoomScale: e.target.checked }); applyZoomScale(); });
      on('#sTierC', 'onchange', (e) => { saveSettingsSoon({ tierColors: e.target.checked }); renderMarkers(); });
      on('#sCl', 'onchange', (e) => { saveSettingsSoon({ cluster: e.target.checked }); $('#sClZ', body).disabled = !e.target.checked; renderMarkers(); });
      on('#sClZ', 'oninput', (e) => { const z = e.target.value / 10; $('#sClZV').textContent = z.toFixed(1); saveSettingsSoon({ clusterZoom: z }); renderMarkersSoon(); routeLabels(); });
      on('#sTop', 'onchange', (e) => saveSettings({ alwaysOnTop: e.target.checked }));
      on('#sCompact', 'onchange', (e) => setCompact(e.target.checked));
      on('#sAutoHide', 'onchange', (e) => saveSettings({ autoHide: e.target.checked }));
      on('#sCap', 'onchange', (e) => saveSettings({ hideFromCapture: e.target.checked }));
      $$('[data-hk]', body).forEach(el => { el.onclick = () => hkStartRecording(el, el.dataset.hk, false); });
      on('#hkReset', 'onclick', async () => { const r = await api.invoke('settings:resetHotkeys'); S.settings = r.settings; S.hotkeyErrors = r.hotkeyErrors; this.refresh(); });
      on('#tOn', 'onchange', (e) => setTracking(e.target.checked));
      on('#tDisp', 'onchange', async (e) => {
        await saveSettings({ tracking: { displayId: e.target.value } });
        if (tracker.running) { tracker.stop(); tracker.setConfig(trackerCfg()); setTracking(true); }
      });
      on('#tCalib', 'onclick', () => startCalibration());
      on('#tScale', 'onclick', () => findScaleNow());
      on('#tScaleR', 'oninput', (e) => {
        const kn = 0.3 * Math.pow(4 / 0.3, e.target.value / 1000);
        $('#tScaleV').textContent = '×' + kn.toFixed(2);
        const k = kn / 95;
        const ms = { ...(S.settings.tracking.mapScales || {}), [S.trackMid || S.cur.mid]: +k.toFixed(6) };
        S.settings.tracking.mapScales = ms;
        saveSettingsSoon({ tracking: { mapScales: ms } });
        tracker.setConfig({ mapK: k, scaleMode: 'fixed' });
      });
      on('#tMin', 'oninput', (e) => { $('#tMinV').textContent = e.target.value + '%'; const v = e.target.value / 100; saveSettingsSoon({ tracking: { minScore: v } }); tracker.setConfig({ minScore: v }); });
      on('#tFps', 'oninput', (e) => { $('#tFpsV').textContent = e.target.value; const v = Number(e.target.value); saveSettingsSoon({ tracking: { fps: v } }); tracker.setConfig({ fps: v }); });
      on('#tFollow', 'onchange', (e) => { saveSettingsSoon({ tracking: { follow: e.target.checked } }); updateButtons(); });
      on('#tFloor', 'onchange', (e) => { saveSettingsSoon({ tracking: { autoFloor: e.target.checked } }); tracker.setConfig({ autoFloor: e.target.checked }); });
      on('#tPause', 'onchange', (e) => { saveSettingsSoon({ tracking: { pauseUnfocused: e.target.checked } }); tracker.paused = !!(e.target.checked && S.meta.win32 && !S.gameFocused); renderStatus(); });
      on('#tDbg', 'onchange', (e) => { saveSettingsSoon({ tracking: { debug: e.target.checked } }); tracker.setConfig({ debug: e.target.checked }); $('.dbgwrap', body).style.display = e.target.checked ? '' : 'none'; tracker.debugCanvas = e.target.checked ? $('#dbg', body) : null; });
      tracker.debugCanvas = S.settings.tracking.debug ? $('#dbg', body) : null;
      on('#tDiag', 'onclick', async (e) => {
        const b = e.target; if (b.disabled) return;
        if (!tracker.running) { toast('Сначала включите отслеживание позиции'); return; }
        b.disabled = true;
        try {
          toast('Запись диагностики: 6 секунд, играйте как обычно…', { timeout: 6500 });
          const d = await tracker.recordDiag(15, 400, (i) => { b.textContent = `Запись… ${i}/15`; });
          const r = await api.invoke('diag:save', { frames: d.frames, info: { fixes: d.fixes, status: d.status, cfg: d.cfg, params: d.params, map: { mid: S.cur.mid, sid: S.cur.sid, name: mapName(S.cur.map) }, scaleInfo: mapScaleFor(S.cur.mid) } });
          if (r && r.ok) toast('Диагностика сохранена — папка открыта. Её можно заархивировать и отправить автору.', { kind: 'good', timeout: 6000 });
        } catch (err) { toast(err.message, { kind: 'bad' }); }
        b.disabled = false; b.textContent = 'Записать диагностику';
      });
      on('#tResetK', 'onclick', async () => {
        const ms = { ...(S.settings.tracking.mapScales || {}) };
        for (const k of Object.keys(ms)) ms[k] = 0;
        S.settings.tracking.mapScales = ms; kLearn.clear();
        await saveSettings({ tracking: { mapScales: ms, userF: 1 } });
        const sc = mapScaleFor(S.trackMid || S.cur.mid); tracker.setConfig({ mapK: sc.k, scaleMode: sc.mode });
        toast('Выученные масштабы сброшены — используется таблица по скриншотам игроков');
        refreshPanelSoon();
      });
      on('#aOn', 'onchange', (e) => { saveSettings({ autoMark: { enabled: e.target.checked } }); drawPlayer(); });
      on('#aKey', 'onclick', (e) => hkStartRecording(e.target, 'autoMarkKey', true));
      on('#aRad', 'oninput', (e) => { const v = Number(e.target.value); $('#aRadV').textContent = TT('≈{n} м', { n: v }); S.settings.autoMark.radiusM = v; saveSettingsSoon({ autoMark: { radiusM: v } }); drawPlayer(); });
      on('#aScope', 'onchange', (e) => saveSettings({ autoMark: { scope: e.target.value } }));
      on('#aSnd', 'onchange', (e) => { saveSettings({ autoMark: { sound: e.target.checked } }); if (e.target.checked) ding(true); });
      on('#aWalk', 'onchange', (e) => saveSettings({ autoMark: { walk: e.target.checked } }));
      on('#aConfirm', 'onchange', (e) => { saveSettings({ autoMark: { confirm: e.target.value } }); $('.reward-opts', body).style.display = e.target.value === 'reward' ? '' : 'none'; });
      const regionFromInputs = () => {
        const g = (id) => clamp(Number($(id, body).value) || 0, 0, 100) / 100;
        const r = { x1: g('#rX1'), y1: g('#rY1'), x2: g('#rX2'), y2: g('#rY2') };
        if (Math.abs(r.x2 - r.x1) < 0.03 || Math.abs(r.y2 - r.y1) < 0.03) return null;
        return { x1: Math.min(r.x1, r.x2), y1: Math.min(r.y1, r.y2), x2: Math.max(r.x1, r.x2), y2: Math.max(r.y1, r.y2) };
      };
      $$('.region input', body).forEach(i => { i.onchange = () => { const r = regionFromInputs(); if (r) saveSettingsSoon({ autoMark: { region: r } }); else toast('Слишком маленькая область', { kind: 'bad' }); }; });
      on('#rReset', 'onclick', () => { saveSettings({ autoMark: { region: { x1: 0.03, y1: 0.35, x2: 0.30, y2: 0.75 } } }).then(() => this.refresh()); });
      on('#rShow', 'onclick', () => showRegionPreview());
      on('#aWait', 'oninput', (e) => { const v = e.target.value / 10; $('#aWaitV').textContent = v.toFixed(1) + ' с'; saveSettingsSoon({ autoMark: { wait: v } }); });
      on('#rdOn', 'onchange', (e) => toggleRadar(e.target.checked));
      const rdSlider = (id, key, fmt) => on(id, 'oninput', (e) => { const v = Number(e.target.value); $(id + 'V').textContent = fmt ? fmt(v) : v; saveSettingsSoon({ radar: { [key]: v } }); clearTimeout(this.rdT); this.rdT = setTimeout(() => { api.invoke('settings:set', { radar: { [key]: v } }); sendRadar(); }, 150); });
      rdSlider('#rdSize', 'size', v => v + 'px'); rdSlider('#rdCount', 'count');
      const hSet = (patch) => { S.settings.hud = { ...(S.settings.hud || {}), ...patch }; clearTimeout(this.hT); this.hT = setTimeout(() => { saveSettings({ hud: patch }).then(() => sendRadar()); }, 120); };
      on('#hOn', 'onchange', (e) => toggleHud(e.target.checked));
      for (const [id, key] of [['#hIcons', 'icons'], ['#hArrow', 'arrow'], ['#hStatus', 'status'], ['#hCard', 'card'], ['#hPassed', 'passed'], ['#hSound', 'sound'], ['#hGame', 'onlyGame']]) on(id, 'onchange', (e) => hSet({ [key]: e.target.checked }));
      on('#hScope', 'onchange', (e) => hSet({ scope: e.target.value }));
      on('#hCardDist', 'oninput', (e) => { $('#hCardDistV').textContent = e.target.value + ' м'; hSet({ cardDist: Number(e.target.value) }); });
      on('#hMeters', 'oninput', (e) => { $('#hMetersV').textContent = e.target.value + ' м'; hSet({ meters: Number(e.target.value) }); });
      on('#hSize', 'oninput', (e) => { $('#hSizeV').textContent = e.target.value + '%'; hSet({ size: Number(e.target.value) / 100 }); });
      on('#clOn', 'onchange', (e) => { S.settings.cleanup = { ...(S.settings.cleanup || {}), enabled: e.target.checked }; saveSettingsSoon({ cleanup: { enabled: e.target.checked } }); cleanupCheck(); });
      on('#clLeft', 'oninput', (e) => { const v = Number(e.target.value); $('#clLeftV').textContent = v; S.settings.cleanup = { ...(S.settings.cleanup || {}), left: v }; saveSettingsSoon({ cleanup: { left: v } }); cleanupCheck(); });
      on('#roStart', 'onchange', (e) => { S.settings.route.start = e.target.value; saveSettingsSoon({ route: { start: e.target.value } }); computeRoute(!S.settings.route.on); });
      on('#sFound', 'onchange', (e) => { S.settings.hideFound = e.target.value === 'hide'; saveSettingsSoon({ hideFound: S.settings.hideFound }); filtersChanged(); });
      on('#sOutline', 'onchange', (e) => { S.settings.iconOutline = e.target.checked; saveSettingsSoon({ iconOutline: e.target.checked }); applyOutline(); });
      on('#sGhost', 'onchange', (e) => { S.settings.ghostFloors = e.target.checked; saveSettingsSoon({ ghostFloors: e.target.checked }); renderMarkers(); });
      on('#rdScope', 'onchange', (e) => { saveSettings({ radar: { scope: e.target.value } }).then(sendRadar); });
      on('#roOn', 'onchange', (e) => toggleRoute(e.target.checked));
      on('#roScope', 'onchange', (e) => { saveSettingsSoon({ route: { scope: e.target.value } }); computeRoute(true); });
      on('#roTp', 'onchange', (e) => { S.settings.route.tp = e.target.checked; saveSettingsSoon({ route: { tp: e.target.checked } }); computeRoute(true); });
      on('#dSummary', 'onclick', () => openPanel('summary'));
      on('#dRefresh', 'onclick', async (e) => {
        e.target.disabled = true; e.target.textContent = 'Обновление…';
        const r = await api.invoke('data:refresh', true).catch(err => ({ ok: false, errors: [err.message] }));
        if (r.data) { applyData(r.data); selectMap(S.cur.mid, { sid: S.cur.sid, keepView: true }); }
        if (r.newMaps && Object.keys(r.newMaps).length) newMapsArrived(r.newMaps);
        else toast(r.ok ? 'Данные обновлены' + (r.updated && r.updated.length ? '' : ' — всё актуально') : 'Не удалось обновить: ' + (r.errors || []).join('; '), { kind: r.ok ? 'good' : 'bad', timeout: 5000 });
        this.refresh();
      });
      on('#dExport', 'onclick', exportProgress);
      on('#dImport', 'onclick', importProgress);
      on('#dFromSite', 'onclick', fromSiteDialog);
      on('#dToSite', 'onclick', toSiteDialog);
      on('#dFolder', 'onclick', () => api.invoke('shell:openUserData'));
      on('#dAdmin', 'onclick', () => api.invoke('admin:relaunch'));
      on('#dReset', 'onclick', async () => {
        const ids = Object.keys(S.found);
        if (!ids.length) { toast('Отметок нет'); return; }
        if (await confirmBox('Сбросить прогресс', `Удалить все отметки (${ids.length})? Рекомендуется сначала сделать экспорт.`, 'Удалить всё', true)) { setFound(ids, false, { toast: 'Прогресс сброшен' }); this.refresh(); }
      });
      on('#aHelp', 'onclick', showHelp);
      on('#aOpenL', 'onclick', () => api.invoke('launcher:show'));
      on('#aLauncher', 'onchange', (e) => { S.settings.launcher = { ...(S.settings.launcher || {}), skip: !e.target.checked }; api.invoke('launcher:set', { skip: !e.target.checked }); });
    },
  };

  async function showRegionPreview() {
    let url = null;
    const v = tracker.video;
    if (v && v.videoWidth) {
      const c = document.createElement('canvas');
      c.width = 640; c.height = Math.round(640 * v.videoHeight / v.videoWidth);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      url = c.toDataURL('image/jpeg', 0.85);
    } else {
      const r = await api.invoke('capture:screenshot', S.settings.tracking.displayId).catch(() => null);
      url = r && r.dataUrl;
    }
    const r = S.settings.autoMark.region;
    modal(`<h3>Область окна награды</h3>
      ${url ? `<div class="regprev"><img src="${url}" alt=""><i style="left:${r.x1 * 100}%;top:${r.y1 * 100}%;width:${(r.x2 - r.x1) * 100}%;height:${(r.y2 - r.y1) * 100}%"></i></div>` : '<p>Не удалось получить снимок экрана.</p>'}
      <p>Рамка должна охватывать место, где после открытия сундука появляется список полученных предметов (в HSR — слева посередине). ${tracker.running ? '' : 'Снимок сделан без трекинга — включите трекинг, чтобы увидеть кадр игры.'}</p>
      <div class="btns"><button class="btn primary" data-a="ok">OK</button></div>`, (box, close) => { box.querySelector('[data-a=ok]').onclick = close; });
  }

  // ---------- импорт / экспорт / сайт ----------
  function exportProgress() {
    const ids = Object.keys(S.found);
    const text = JSON.stringify({ app: 'hsr-chest-overlay', version: S.meta.version, exportedAt: new Date().toISOString(), markerIds: ids, found: S.found, later: S.later, notes: S.notes, custom: S.custom }, null, 1);
    api.invoke('file:export', { text, name: `hsr-progress-${new Date().toISOString().slice(0, 10)}.json` }).then(p => { if (p) toast('Сохранено: ' + ids.length + ' отметок' + (S.custom.length ? `, моих меток ${S.custom.length}` : ''), { kind: 'good' }); });
  }
  function parseIds(text) {
    let ids = [];
    try {
      const j = JSON.parse(text);
      if (Array.isArray(j)) ids = j;
      else if (j && Array.isArray(j.markerIds)) ids = j.markerIds;
      else if (j && j.found && typeof j.found === 'object') ids = Object.keys(j.found);
      else if (j && Array.isArray(j.ids)) ids = j.ids;
    } catch (e) {
      ids = (String(text).match(/\d+/g) || []);
    }
    return [...new Set(ids.map(String).filter(id => S.markerById.has(id)))];
  }
  async function importIds(ids, source) {
    const fresh = ids.filter(id => !isFound(id));
    if (!ids.length) { toast('В файле не найдено подходящих отметок', { kind: 'bad' }); return; }
    if (!fresh.length) { toast('Все отметки из файла уже есть'); return; }
    if (await confirmBox('Импорт прогресса', `${source || 'В файле'}: ${ids.length} отметок, новых — ${fresh.length}. Добавить их к текущим?`, 'Добавить')) {
      setFound(fresh, true, { toast: `Импортировано: ${fresh.length}` });
    }
  }
  async function importProgress() {
    const text = await api.invoke('file:import');
    if (text == null) return;
    // файл этой программы: кроме отметок, переносим «отложено», заметки и свои метки
    let j = null;
    try { j = JSON.parse(text); } catch (e) { j = null; }
    if (j && j.app === 'hsr-chest-overlay' && (j.later || j.notes || (Array.isArray(j.custom) && j.custom.length))) {
      const have = new Set(S.custom.map(c => c.id));
      const custom = (j.custom || []).filter(c => c && typeof c.id === 'string' && /^c_[a-z0-9_]+$/i.test(c.id) && !have.has(c.id) && Number.isFinite(+c.lat) && Number.isFinite(+c.lng) && S.mapById.has(Number(c.mid)));
      for (const c of custom) { const cc = { id: c.id, mid: Number(c.mid), sid: c.sid == null ? null : c.sid, lat: +c.lat, lng: +c.lng, title: String(c.title || 'Моя метка').slice(0, 120), note: '' }; S.custom.push(cc); indexCustom(cc); }
      let nl = 0, nn = 0;
      for (const [id, v] of Object.entries(j.later || {})) if (S.markerById.has(id) && !S.later[id] && !isFound(id)) { S.later[id] = v || Date.now(); nl++; }
      for (const [id, v] of Object.entries(j.notes || {})) if (S.markerById.has(id) && typeof v === 'string' && !S.notes[id]) { S.notes[id] = v.slice(0, 2000); nn++; }
      if (custom.length || nl || nn) { afterProgressChange(null); toast(`Добавлено: моих меток ${custom.length}, отложенных ${nl}, заметок ${nn}`, { kind: 'good', timeout: 4000 }); }
    }
    importIds(parseIds(text), 'В файле');
  }

  const SITE_AUTH = `const db=await new Promise((ok,no)=>{const r=indexedDB.open('firebaseLocalStorageDb');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});const rows=await new Promise((ok,no)=>{const q=db.transaction('firebaseLocalStorage','readonly').objectStore('firebaseLocalStorage').getAll();q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});const u=rows.map(x=>x&&x.value).find(v=>v&&v.uid&&v.stsTokenManager);`;
  function fromSiteScript() {
    return `(async()=>{try{${SITE_AUTH}let ids=[];if(u){let tok=u.stsTokenManager.accessToken;if(!tok||Date.now()>u.stsTokenManager.expirationTime-60000){const r=await fetch('https://securetoken.googleapis.com/v1/token?key='+u.apiKey,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=refresh_token&refresh_token='+encodeURIComponent(u.stsTokenManager.refreshToken)});tok=(await r.json()).id_token}for(const c of ['sr-users','users']){const r=await fetch('https://firestore.googleapis.com/v1/projects/hotgames-gg/databases/(default)/documents/'+c+'/'+u.uid,{headers:{Authorization:'Bearer '+tok}});if(r.ok){const j=await r.json();const v=(j.fields&&j.fields.markerIds&&j.fields.markerIds.arrayValue&&j.fields.markerIds.arrayValue.values)||[];const a=v.map(x=>x.stringValue||x.integerValue);if(a.length){ids=a;break}}}}try{const l=JSON.parse(localStorage.getItem('gim-local-markers')||'null');if(l&&Array.isArray(l.markerIds))ids=ids.concat(l.markerIds)}catch(e){}ids=[...new Set(ids.map(String))];if(!ids.length){alert(u?'Отметок в аккаунте не найдено.':'Сначала войдите в аккаунт на сайте.');return}const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({source:'star-rail-map.appsample.com',markerIds:ids})],{type:'application/json'}));a.download='hsr-found.json';document.body.appendChild(a);a.click();alert('Готово: '+ids.length+' отметок сохранено в файл hsr-found.json. Импортируйте его в оверлее.')}catch(e){alert('Ошибка: '+e.message)}})()`;
  }
  function toSiteScript(ids) {
    return `(async()=>{const ids=${JSON.stringify(ids)};if(typeof window._markAsFound!=='function'){alert('Откройте карту star-rail-map.appsample.com и войдите в аккаунт.');return}if(!confirm('Отметить на сайте '+ids.length+' меток как найденные?'))return;let i=0;for(const id of ids){try{window._markAsFound(id)}catch(e){}i++;document.title='Отправка '+i+'/'+ids.length;await new Promise(r=>setTimeout(r,250))}alert('Готово! Отправлено '+ids.length+'. Обновите страницу.')})()`;
  }
  function fromSiteDialog() {
    modal(`<h3>Перенос прогресса с сайта (эксперимент)</h3>
      <p>Если вы отмечали сундуки на <b>star-rail-map.appsample.com</b> под своим аккаунтом:</p>
      <ul><li>Откройте сайт в своём браузере и войдите в аккаунт.</li>
      <li>Нажмите <kbd>F12</kbd> → вкладка <b>Console</b>, вставьте скопированный скрипт и нажмите <kbd>Enter</kbd> (Chrome может попросить сначала ввести <i>allow pasting</i>).</li>
      <li>Скачается файл <b>hsr-found.json</b> — импортируйте его кнопкой ниже.</li></ul>
      <p>Скрипт только читает ваш список собранных меток и сохраняет его в файл.</p>
      <div class="btns"><button class="btn" data-a="copy">Скопировать скрипт</button><button class="btn" data-a="paste">Вставить список из буфера</button><button class="btn primary" data-a="file">Импорт файла…</button><button class="btn" data-a="close">Закрыть</button></div>`, (box, close) => {
      box.querySelector('[data-a=copy]').onclick = () => { api.invoke('clipboard:write', fromSiteScript()); toast('Скрипт скопирован'); };
      box.querySelector('[data-a=file]').onclick = () => { close(); importProgress(); };
      box.querySelector('[data-a=paste]').onclick = async () => { const t = await api.invoke('clipboard:read'); close(); importIds(parseIds(t), 'В буфере обмена'); };
      box.querySelector('[data-a=close]').onclick = close;
    });
  }
  function toSiteDialog() {
    const ids = Object.keys(S.found);
    if (!ids.length) { toast('Нет отметок для отправки'); return; }
    modal(`<h3>Отправить прогресс на сайт (эксперимент)</h3>
      <p>Скрипт отметит на сайте ваши ${ids.length} собранных меток через функцию самого сайта.</p>
      <ul><li>Откройте <b>star-rail-map.appsample.com</b> в браузере и войдите в аккаунт.</li>
      <li><kbd>F12</kbd> → <b>Console</b> → вставьте скрипт → <kbd>Enter</kbd>. Отправка идёт ~4 метки в секунду.</li></ul>
      <div class="btns"><button class="btn" data-a="close">Закрыть</button><button class="btn primary" data-a="copy">Скопировать скрипт</button></div>`, (box, close) => {
      box.querySelector('[data-a=copy]').onclick = () => { api.invoke('clipboard:write', toSiteScript(ids)); toast('Скрипт скопирован'); };
      box.querySelector('[data-a=close]').onclick = close;
    });
  }

  function showHelp() {
    const h = S.settings.hotkeys;
    modal(`<h3>HSR Chest Overlay — коротко</h3>
      <ul>
        <li><b>Клик по метке</b> — карточка: фото игроков (где лежит сундук), советы, кнопки «✓ Собрано», «⏸ Отложить», заметка. <b>Правый клик</b> по метке — сразу отметить/снять, по пустому месту — <b>своя метка</b>.</li>
        <li>Кнопка <b>фильтра</b> — быстрые наборы («Сундуки», «Собираемое»…), виды сундуков (обычные / ценные / роскошные), «только несобранное» и поиск по названию.</li>
        <li>Кнопка <b>маршрута</b> строит путь по несобранным сундукам этажа. Меню <b>⋯</b> — прогресс исследования, радар у мини-карты, резервные копии, CSV.</li>
        <li><kbd>${esc(accLabel(h.toggleVisible))}</kbd> — показать/скрыть оверлей, <kbd>${esc(accLabel(h.toggleClickThrough))}</kbd> — клики сквозь окно (мышь управляет игрой).</li>
        <li><kbd>${esc(accLabel(h.markNearest))}</kbd> — отметить ближайшую метку к персонажу (при отслеживании позиции) или к прицелу в центре карты.</li>
        <li><kbd>${esc(accLabel(h.undo))}</kbd> — отменить последнюю отметку. <kbd>${esc(accLabel(h.toggleCompact))}</kbd> — компактный режим.</li>
        <li><b>2D-уровни, сны и особые помещения</b> — их входы на карте обведены пунктирным кольцом, цифра — сколько предметов внутри ещё не собрано. Клик по входу → «Перейти к карте», назад — кнопкой ‹ вверху или <kbd>Backspace</kbd>.${h.openPortal ? ` <kbd>${esc(accLabel(h.openPortal))}</kbd> — открыть уровень, рядом с которым вы стоите.` : ''}</li>
        <li><b>Отслеживание позиции</b> (кнопка ◎): программа видит мини-карту, показывает персонажа на карте и сама отмечает метку, когда вы жмёте <kbd>${esc(S.settings.autoMark.key)}</kbd> рядом с ней.</li>
        <li><b>Подсказки у мини-карты</b> (при отслеживании позиции): сундуки прямо на мини-карте игры, стрелка и примерное расстояние до ближайшего, «этажом выше / ниже», индикатор «вижу / ищу / потеряла», карточка с фото, когда подходите к сундуку, и напоминание, если прошли мимо. Настройки — <b>⚙ → Мини-карта и маршрут</b>.</li>
        <li>Когда в локации остаётся 1–3 сундука, включается режим <b>«Дочистить локацию»</b>: крупные метки и список с расстояниями. Статистика (сегодня, неделя, зачищенные локации) — в «Прогрессе исследования».</li>
        <li><b>⚙ → Вид</b> — темы оформления, цвета и масштаб интерфейса. Новые локации с сайта появляются сами и помечаются «новое».</li>
        <li>Игра должна быть в режиме «Оконный» или «Без рамки». Если горячие клавиши/авто-отметка не срабатывают в игре — запустите программу от имени администратора.</li>
      </ul>
      <div class="credit" style="margin-top:6px">Автор программы: <b>${esc(S.meta.author || 'z1kzak')}</b> · версия ${esc(S.meta.version)}</div>
      <div class="btns"><button class="btn primary" data-a="ok">Понятно</button></div>`, (box, close) => {
      box.querySelector('[data-a=ok]').onclick = () => { close(); if (S.settings.firstRun) saveSettingsSoon({ firstRun: false }); };
    });
  }

  // ---------- кнопки ----------
  $('#btnTrack').innerHTML = svg('target');
  $('#btnFollow').innerHTML = svg('follow');
  $('#btnFilter').innerHTML = svg('filter');
  $('#btnSettings').innerHTML = svg('gear');
  $('#btnCT').innerHTML = svg('pointer');
  $('#btnHide').innerHTML = svg('minus');
  $('#btnClose').innerHTML = svg('x');
  $('#panelClose').innerHTML = svg('x');
  $('#btnMap').onclick = () => openPanel('maps');
  $('#btnFilter').onclick = () => togglePop();
  $('#btnRoute').innerHTML = svg('route');
  $('#btnMore').innerHTML = svg('more');
  $('#btnRoute').onclick = () => toggleRoute();
  $('#btnMore').onclick = () => toggleMenu();
  $('#progress').onclick = (e) => { if (e.target.closest('[data-nest]')) { if (S.panel !== 'portals') openPanel('portals'); } else openPanel('summary'); };
  // меню «ещё»
  function toggleMenu(force) {
    const el = $('#menu');
    const v = typeof force === 'boolean' ? force : el.classList.contains('hidden');
    if (!v) { el.classList.add('hidden'); el.innerHTML = ''; updateButtons(); return; }
    if (popOpen) togglePop(false);
    const rd = !!(S.settings.radar && S.settings.radar.enabled), ro = !!(S.settings.route && S.settings.route.on);
    const hk = (a) => S.settings.hotkeys[a] ? `<kbd>${esc(accLabel(S.settings.hotkeys[a]))}</kbd>` : '';
    el.innerHTML = `
      <button data-m="summary">Прогресс исследования ${hk('openSummary')}</button>
      <button data-m="filters">Фильтры и поиск</button>
      <button data-m="route" class="${ro ? 'chk' : ''}">Маршрут по сундукам ${hk('toggleRoute')}</button>
      <button data-m="hud" class="${S.settings.hud && S.settings.hud.enabled ? 'chk' : ''}">Подсказки у мини-карты ${hk('toggleHud')}</button>
      <button data-m="radar" class="${rd ? 'chk' : ''}">Радар у мини-карты ${hk('toggleRadar')}</button>
      <button data-m="detect">Определить локацию ${hk('detectMap')}</button>
      <button data-m="portals">2D-уровни и особые помещения ${hk('openPortal')}</button>
      <button data-m="relic">Оценить реликвию на экране ${hk('scanRelic')}</button>
      <button data-m="left">Что осталось собрать (с фото)</button>
      <button data-m="mini" class="${S.settings.mini && S.settings.mini.on ? 'chk' : ''}">Мини-окно в углу экрана ${hk('toggleMini')}</button>
      <hr>
      <button data-m="backups">Резервные копии и CSV</button>
      <button data-m="help">Краткая справка</button>`;
    el.classList.remove('hidden');
    $$('[data-m]', el).forEach(b => {
      b.onclick = () => {
        toggleMenu(false);
        const a = b.dataset.m;
        if (a === 'summary' || a === 'backups') { if (S.panel !== 'summary') openPanel('summary'); if (a === 'backups') setTimeout(() => { const x = $$('#panelBody .sec').find(e => /Резервные|Backups/.test(e.textContent)); if (x) x.scrollIntoView(); }, 80); }
        else if (a === 'filters') { if (S.panel !== 'filters') openPanel('filters'); }
        else if (a === 'route') toggleRoute();
        else if (a === 'radar') toggleRadar();
        else if (a === 'hud') toggleHud();
        else if (a === 'detect') detectMap();
        else if (a === 'portals') { if (S.panel !== 'portals') openPanel('portals'); }
        else if (a === 'relic') { if (window.RelicScan) window.RelicScan.scan(); }
        else if (a === 'left') { if (S.panel !== 'left') openPanel('left'); }
        else if (a === 'mini') setMini();
        else if (a === 'help') showHelp();
      };
    });
    updateButtons();
  }
  document.addEventListener('mousedown', (e) => {
    const el = $('#menu');
    if (el.classList.contains('hidden') || e.target.closest('#menu') || e.target.closest('#btnMore')) return;
    toggleMenu(false);
  }, true);
  $('#btnSettings').onclick = () => openPanel('settings');
  $('#panelClose').onclick = closePanel;
  $('#btnTrack').onclick = () => setTracking();
  $('#btnFollow').onclick = toggleFollow;
  $('#btnCT').onclick = () => api.invoke('win:action', 'clickThrough');
  $('#btnHide').onclick = () => api.invoke('win:action', 'hide');
  $('#btnClose').onclick = () => api.invoke('win:action', 'quit');
  const cb = document.createElement('button');
  cb.className = 'ib'; cb.style.cssText = '-webkit-app-region:no-drag;width:20px;height:18px'; cb.title = 'Выйти из компактного режима';
  cb.innerHTML = svg('expand');
  cb.onclick = () => { if (S.settings.mini && S.settings.mini.on) setMini(false); else setCompact(false); };
  $('#compactBar').appendChild(cb);

  document.addEventListener('keydown', (e) => {
    if (hkRec) return;
    const tag = (e.target && e.target.tagName) || '';
    if (e.key === 'Escape') {
      if (!$('#modal').classList.contains('hidden')) { $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; }
      else if (!$('#menu').classList.contains('hidden')) toggleMenu(false);
      else if (popOpen) togglePop(false);
      else closePanel();
      return;
    }
    if (e.ctrlKey && !e.shiftKey && e.code === 'KeyZ' && tag !== 'INPUT' && tag !== 'TEXTAREA') { e.preventDefault(); undo(); }
    if (e.ctrlKey && e.code === 'KeyF') { e.preventDefault(); if (S.panel !== 'maps') openPanel('maps'); else $('#mapSearch') && $('#mapSearch').focus(); }
    if (e.key === 'Backspace' && !e.ctrlKey && tag !== 'INPUT' && tag !== 'TEXTAREA' && $('#modal').classList.contains('hidden') && S.cur.map && S.cur.map.sub) { e.preventDefault(); subBack(); }
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- события главного процесса ----------
  const ACTIONS = {
    markNearest, undo, toggleTracking: () => setTracking(), toggleFollow, toggleCompact: () => { if (S.settings.mini && S.settings.mini.on) setMini(false); else setCompact(); }, toggleMini: () => setMini(),
    detectMap: () => detectMap(), openSettings: () => { if (S.panel !== 'settings') openPanel('settings'); },
    toggleRoute: () => toggleRoute(), toggleRadar: () => toggleRadar(), toggleHud: () => toggleHud(), openSummary: () => openPanel('summary'),
    openPortal: () => openPortalKey(),
    quickFilter: () => togglePop(), markLater: markLaterNearest,
    scanRelic: () => { if (window.RelicScan) window.RelicScan.scan(); },
  };
  api.on('hotkey', (a) => { if (ACTIONS[a]) ACTIONS[a](); });
  api.on('game-key', onGameKey);
  api.on('game-focus', (f) => {
    S.gameFocused = f;
    tracker.paused = !!(S.meta.win32 && !f && S.settings.tracking.pauseUnfocused && tracker.running);
    renderStatus();
  });
  api.on('toast', (t) => toast(t.text, t));
  api.on('state', (st) => { S.settings.clickThrough = st.clickThrough; S.settings.opacity = st.opacity; S.settings.ctOpacity = st.ctOpacity; updateButtons(); renderStatus(); if (S.panel === 'settings') { const a = $('#sOp'), b = $('#sCtOp'); if (a) { a.value = Math.round(st.opacity * 100); $('#sOpV').textContent = a.value + '%'; } if (b) { b.value = Math.round(st.ctOpacity * 100); $('#sCtOpV').textContent = b.value + '%'; } } });
  api.on('settings-changed', (st) => {
    S.settings.tracking = st.tracking;
    if ('lite' in st) { S.settings.lite = st.lite; document.documentElement.classList.toggle('lite', !!st.lite); }
    tracker.setConfig(trackerCfg());
    refreshPanelSoon(); renderStatus(); radarSoon();
    if (st.tracking.enabled && !tracker.running && st.tracking.calib) setTracking(true);
  });
  api.on('crash:ask', () => crashAsk());
  api.on('data-updated', (data, extra) => {
    applyData(data); initDoneMaps(); selectMap(S.cur.mid, { sid: S.cur.sid, keepView: true });
    const nm = extra && extra.newMaps;
    if (nm && nm.length) newMapsArrived(nm); else toast('Данные карты обновлены с сайта');
    refreshPanelSoon();
  });

  // ---------- старт ----------
  $('#app').classList.toggle('compact', !!S.settings.compact || !!(S.settings.mini && S.settings.mini.on));
  $('#app').classList.toggle('mini', !!(S.settings.mini && S.settings.mini.on));
  if (S.settings.tracking.pauseUnfocused == null) S.settings.tracking.pauseUnfocused = true;
  if (!S.settings.hiddenTiers) S.settings.hiddenTiers = {};
  if (!S.settings.mapOffsets) S.settings.mapOffsets = {};
  initDoneMaps();
  applyOutline();
  selectMap(S.settings.lastMid || 50, { sid: S.settings.lastSid });
  setTimeout(() => { if (S.settings.tracking.enabled) warmDetector(); }, 1500); // заранее готовим определение локации (атлас карт)
  applyZoomScale();
  if (S.settings.route && S.settings.route.on) computeRoute(true);
  radarSoon();
  updateButtons();
  renderStatus();
  tracker.setConfig(trackerCfg());
  if (S.settings.tracking.enabled && S.settings.tracking.calib) setTracking(true);
  if (S.settings.firstRun) setTimeout(showHelp, 400);
  // после обновления до 1.4 — одна подсказка про 2D-уровни
  if (!S.settings.firstRun && S.settings.seen14 !== true && S.portalById && S.portalById.size) {
    setTimeout(() => toast('Новое в 1.4: на карте появились входы в 2D-уровни и сны — нажмите на вход, чтобы открыть его карту', { kind: 'good', timeout: 9000, action: { label: 'Список', fn: () => openPanel('portals') } }), 1500);
  }
  if (S.settings.seen14 !== true) saveSettingsSoon({ seen14: true });
  // после обновления до 1.7 — одна подсказка про подсказки у мини-карты
  if (!S.settings.firstRun && S.settings.seen17 !== true) {
    setTimeout(() => toast(TT('Новое в 1.7: сундуки прямо на мини-карте игры, стрелка с расстоянием, карточка с фото при приближении, режим «Дочистить локацию» и статистика'), { kind: 'good', timeout: 10000, action: { label: TT('Настроить'), fn: () => { openPanel('settings'); PANELS.settings.tab = 'extra'; PANELS.settings.refresh(); } } }), 3500);
  }
  if (S.settings.seen17 !== true) saveSettingsSoon({ seen17: true });
  window.__app = { S, AD, AR, map, selectMap, setFound, setTracking, tracker, markNearest, onGameKey, backToPlayer, enterSub, openPanel, setFloor, detectMap, findScaleNow,
    applyPreset, toggleTier, searchMarkers, goToMarker, setLater, setNote, addCustom, deleteCustom, toggleRoute, computeRoute, toggleRadar, sendRadar, toggleHud, cleanupCheck, celebrate, hudCands, hudPos, passTick, floorRel, floorLevel, metersOf, nextLocation, renderFloors,
    togglePop, toggleMenu, renderMarkers, setMapOffset, exportCsv, applyProgress, solveRoute, tierOf, activePreset, watchReward,
    setMini, routeTpCtx, routeNextFloors, PANELS, openPopup, openLightbox, applyTheme, newMapsArrived, isNewMap, showHelp, enterSub, subBack, portalStats, subStats, openPortalKey, updatePortalChip, MOT, playerLL, playerNow, amRadiusPx, plaus, loadedSinceOk, handleDetect };
})().catch((e) => {
  console.error(e);
  document.body.innerHTML = `<div style="padding:20px;color:#f88;font:13px sans-serif">Ошибка запуска интерфейса: ${String(e && e.message || e)}</div>`;
});
