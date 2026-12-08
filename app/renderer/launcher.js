/* Лаунчер HSR Chest Overlay 1.4 (автор: z1kzak) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = window.api;
  let info = null, cache = null, data = null, game = null, gameSearching = false, prog = null;
  const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c); };
  const num = (n) => Number(n || 0).toLocaleString(window.I18N ? I18N.locale() : 'ru-RU');
  const fmtDate = (t) => {
    if (!t) return 'ещё не проверялись';
    const d = new Date(t), p = (n) => String(n).padStart(2, '0'), now = new Date();
    const day = d.toDateString() === now.toDateString() ? 'сегодня' : (new Date(now - 864e5).toDateString() === d.toDateString() ? 'вчера' : `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`);
    return `${day} в ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const keyName = (acc) => String(acc || '').replace(/CommandOrControl|CmdOrCtrl/g, 'Ctrl').replace(/\bUp\b/, '↑').replace(/\bDown\b/, '↓');
  const approxMB = (b) => { const mb = b / 1048576; return mb >= 100 ? Math.round(mb / 10) * 10 : Math.max(1, Math.round(mb)); };
  let toastT = null;
  function toast(text, bad) { const t = $('toast'); t.textContent = text; t.classList.toggle('bad', !!bad); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3400); }

  // звёзды
  (function stars() {
    const box = $('stars'); let h = '';
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) h += `<i class="${rnd() > .85 ? 'b' : ''}" style="left:${(rnd() * 100).toFixed(2)}%;top:${(rnd() * 100).toFixed(2)}%;animation-delay:${(rnd() * 4).toFixed(2)}s;animation-duration:${(3 + rnd() * 4).toFixed(2)}s"></i>`;
    box.innerHTML = h;
  })();

  // страницы
  function go(page) {
    for (const b of document.querySelectorAll('.nav')) b.classList.toggle('on', b.dataset.page === page);
    for (const p of document.querySelectorAll('.page')) p.classList.toggle('on', p.id === 'p-' + page);
    const pg = $('p-' + page);
    $('pageTitle').textContent = (pg && pg.dataset.title) || '';
  }
  for (const b of document.querySelectorAll('.nav')) b.onclick = () => go(b.dataset.page);

  // 3D-сундук (WebGL); если не получилось — остаётся рисованный
  // v2.1: загружается после показа окна (лаунчер открывается быстрее); в лёгком режиме не загружается
  let chest3d = null;
  function mount3d() {
    try {
      if (window.HSRChest3D && !chest3d) {
        chest3d = window.HSRChest3D.mount($('c3d'), { onLost: () => $('heroR').classList.remove('has3d') });
        if (chest3d) { $('heroR').classList.add('has3d'); chest3d.setLight(document.documentElement.classList.contains('light')); }
      }
    } catch (e) { chest3d = null; }
  }
  function load3d() {
    if (window.HSRChest3D) { mount3d(); return; }
    const sc = document.createElement('script'); sc.src = 'vendor/chest3d.js'; sc.onload = mount3d; document.body.appendChild(sc);
  }
  function setLite(on) {
    document.documentElement.classList.toggle('lite', !!on); $('cLite').checked = !!on;
    if (on && chest3d) { try { chest3d.destroy && chest3d.destroy(); } catch (e) { /* */ } chest3d = null; $('heroR').classList.remove('has3d'); }
    else if (!on && !chest3d) setTimeout(load3d, 350);
  }
  function setLight(on) { document.documentElement.classList.toggle('light', !!on); $('cLight').checked = !!on; if (chest3d) chest3d.setLight(on); }

  function renderProgress(p) {
    prog = p || prog; if (!prog) return;
    const pct = prog.chests ? Math.min(100, prog.chestsFound / prog.chests * 100) : 0;
    $('stChests').innerHTML = `${num(prog.chestsFound)} <em>из ${num(prog.chests)}</em>`;
    $('stChestsBar').style.width = pct.toFixed(1) + '%';
    $('spNum').textContent = `${Math.floor(pct)}%`;
    $('spBar').style.width = pct.toFixed(1) + '%';
  }
  function renderData(d) {
    data = d;
    $('stMaps').textContent = num(d.maps);
    $('stWorlds').textContent = `в ${d.worlds} ${plural(d.worlds, 'мире', 'мирах', 'мирах')}`;
    $('stSubs').textContent = num(d.subs || 0);
    $('dataTxt').textContent = `На карте ${num(d.maps)} ${plural(d.maps, 'локация', 'локации', 'локаций')} и ${num(d.subs || 0)} ${plural(d.subs || 0, '2D-уровень', '2D-уровня', '2D-уровней')}, сундуков — ${num(d.chests)}. Проверено ${fmtDate(d.checkedAt)}.`;
    const age = Date.now() - (d.checkedAt || 0), st = $('dataSt');
    if (d.checkedAt && age < 3 * 864e5) { st.textContent = 'актуально'; st.className = 'badge ok'; }
    else { st.textContent = d.checkedAt ? 'давно не проверялось' : 'не проверялось'; st.className = 'badge warn'; }
    health();
  }
  function renderCache(c) {
    cache = c;
    const all = c.total + (c.icons || 0), got = c.have + (c.iconsHave || 0);
    const pct = all ? Math.min(100, Math.floor(got / all * 100)) : 0;
    const mainDone = c.mapsDone && c.iconsHave >= c.icons;
    $('cacheBar').style.width = pct + '%';
    $('cacheBar').parentNode.classList.toggle('run', !!c.running && !mainDone);
    const st = $('cacheSt');
    if (mainDone) { st.textContent = 'всё скачано'; st.className = 'badge ok'; }
    else if (c.running) { st.innerHTML = '<span class="spin"></span> ' + pct + '%'; st.className = 'badge warn'; }
    else { st.textContent = pct + '%'; st.className = 'badge' + (c.have ? ' warn' : ''); }
    let t;
    if (mainDone) t = `Все ${c.total} ${plural(c.total, 'карта', 'карты', 'карт')} уже на компьютере — интернет не нужен.`;
    else if (c.running) t = `Скачано ${c.have} из ${c.total} ${plural(c.total, 'карты', 'карт', 'карт')}. Можно уже играть — загрузка продолжится в фоне.`;
    else t = `Скачано ${c.have} из ${c.total} ${plural(c.total, 'карты', 'карт', 'карт')}. Остальные загрузятся, когда вы их откроете.`;
    if (c.failed && !c.running) t += ' Часть карт не скачалась — попробуйте позже.';
    $('cacheTxt').textContent = t;
    $('bCache').textContent = c.running ? 'Пауза' : (mainDone ? 'Проверить' : (c.have ? 'Докачать' : 'Скачать все карты'));
    // 2D-уровни
    const sp = c.subTotal ? Math.min(100, Math.floor(c.subHave / c.subTotal * 100)) : 0;
    const size = approxMB(Math.max(0, (c.subEst || 0)));
    $('subBar').style.width = sp + '%';
    $('subBar').parentNode.classList.toggle('run', !!(c.running && c.subMaps && !c.subsDone));
    $('subBarW').style.display = c.subMaps || c.subHave ? '' : 'none';
    const ss = $('subSt');
    if (c.subsDone) { ss.textContent = 'всё скачано'; ss.className = 'badge ok'; }
    else if (c.subMaps && c.running) { ss.innerHTML = '<span class="spin"></span> ' + sp + '%'; ss.className = 'badge warn'; }
    else if (c.subMaps) { ss.textContent = sp + '%'; ss.className = 'badge warn'; }
    else { ss.textContent = 'по мере открытия'; ss.className = 'badge'; }
    $('subTxt').textContent = c.subsDone ? 'Карты всех 2D-уровней сохранены на компьютере.'
      : (c.subMaps ? `Скачано ${c.subHave} из ${c.subTotal} частей.${c.running ? '' : ' Нажмите «Докачать» выше, чтобы продолжить.'}`
        : `Каждый уровень скачивается при первом входе. Можно скачать все сразу — около ${size} МБ.`);
    $('cSubsTxt').textContent = 'скачать заранее';
    $('cSubs2Txt').textContent = `Около ${size} МБ. Иначе каждый уровень загрузится при первом открытии`;
    $('cSubs').checked = $('cSubs2').checked = !!c.subMaps;
    health();
  }
  function renderTrack(tr) {
    const st = $('trackSt');
    if (tr.calibrated) { st.textContent = 'настроено'; st.className = 'badge ok'; $('trackTxt').textContent = 'Мини-карта уже найдена. Включайте отслеживание кнопкой в оверлее — и карта поедет за вами.'; }
    else { st.textContent = 'не настроено'; st.className = 'badge'; $('trackTxt').textContent = 'Настраивается один раз, за пару секунд:'; }
  }
  function renderKeys(hk, markKey) {
    hk = hk || {};
    const rows = [
      ['Показать / скрыть оверлей', hk.toggleVisible], ['Клики сквозь окно', hk.toggleClickThrough],
      ['Отслеживание позиции', hk.toggleTracking], ['Отметить ближайший сундук', hk.markNearest],
      ['Отменить отметку', hk.undo], ['Открыть 2D-уровень рядом', hk.openPortal],
      ['Карта следует за персонажем', hk.toggleFollow], ['Компактный режим', hk.toggleCompact],
      ['Оценить реликвию на экране', hk.scanRelic],
    ].filter(r => r[1]);
    $('keys').innerHTML = rows.map(([n, k]) => `<div class="key"><span>${esc(n)}</span><span class="kbd">${esc(keyName(k))}</span></div>`).join('');
    if (hk.toggleTracking) $('hkTrack').textContent = keyName(hk.toggleTracking);
    $('hkMark').textContent = markKey || 'F';
  }
  function renderGame(g, searching) {
    game = g; gameSearching = !!searching;
    const el = $('gameTxt'), el2 = $('gameTxt2');
    if (searching) { el.innerHTML = '<span class="spin"></span> Ищем игру…'; el2.textContent = 'Ищем игру…'; }
    else if (g) {
      const name = g.kind === 'launcher' ? 'HoYoPlay' : 'Star Rail';
      el.innerHTML = `${name}: <b title="${esc(g.path)}">${esc(g.path)}</b>`; el2.textContent = g.path; el2.title = g.path;
      $('gamePick').textContent = 'изменить';
    } else {
      el.textContent = 'Игра не найдена автоматически —'; el2.textContent = 'Не найдена — укажите StarRail.exe или лаунчер HoYoPlay';
      $('gamePick').textContent = 'указать путь';
    }
    health();
  }
  // строка состояния + индикатор на главной
  function health() {
    const h = $('health'), t = $('healthTxt'), r = $('ready');
    let txt = 'Все системы в порядке', warn = false, run = false, target = '';
    const mainDone = cache && cache.mapsDone && cache.iconsHave >= cache.icons;
    if (cache && cache.running) {
      const all = cache.total + cache.icons + (cache.subMaps ? cache.subTotal : 0), got = cache.have + cache.iconsHave + (cache.subMaps ? cache.subHave : 0);
      txt = `Скачиваем карты… ${all ? Math.floor(got / all * 100) : 0}%`; warn = true; run = true; target = 'maps';
    } else if (!gameSearching && !game) { txt = 'Игра не найдена — укажите путь'; warn = true; target = 'game'; }
    else if (cache && !mainDone) { txt = 'Скачаны не все карты'; warn = true; target = 'maps'; }
    h.className = 'health' + (warn ? ' warn' : '') + (run ? ' run' : '');
    t.textContent = txt; h.dataset.target = target;
    $('navMaps').classList.toggle('on', !!(cache && !mainDone && !cache.running));
    r.classList.remove('warn');
    $('readyTxt').textContent = cache && cache.running && !mainDone ? 'Готов к запуску · карты догружаются' : 'Готов к запуску';
  }

  async function init() {
    info = await api.invoke('launcher:info');
    setLight(info.launcher && info.launcher.light);
    setLite(!!info.lite);
    const nf = info.notify || {};
    for (const c of document.querySelectorAll('#notifCard [data-n]')) c.checked = nf[c.dataset.n] !== false;
    $('nAt').value = String(nf.energyAt || 230);
    if (info.lite && info.liteAuto) $('cLiteTxt').textContent = 'Включён сам: компьютер слабый (мало ядер или памяти). Можно выключить';
    $('ver').textContent = info.version; $('ver2').textContent = info.version; $('ver3').textContent = info.version.replace(/\.0$/, '');
    document.title = info.name + ' ' + info.version;
    $('cSkip').checked = !!info.launcher.skip;
    $('cAuto').checked = $('cAuto2').checked = info.launcher.autoDownload !== false;
    for (const b of document.querySelectorAll('#langSeg button')) b.classList.toggle('on', b.dataset.lang === (info.lang || 'auto'));
    if (info.uiLang && window.I18N && info.uiLang !== I18N.lang) location.reload();
    renderData(info.data); renderCache(info.cache); renderTrack(info.tracking); renderProgress(info.progress); renderKeys(info.hotkeys, info.markKey);
    if (info.updated) setTimeout(() => toast((window.T ? T('Готово! Программа обновлена до версии {v}', { v: info.version }) : 'Готово! Программа обновлена до версии ' + info.version)), 900);
    if (info.game) renderGame(info.game);
    else { renderGame(null, true); const r = await api.invoke('launcher:detectGame'); renderGame(r.found[0] || r.current || null); }
  }

  const minimize = () => api.invoke('launcher:win', 'min'), close = () => api.invoke('launcher:win', 'close');
  $('bMin').onclick = $('bMin2').onclick = minimize;
  $('bClose').onclick = $('bClose2').onclick = close;
  async function start(withGame) {
    $('bStart').disabled = $('bGame').disabled = true;
    const r = await api.invoke('launcher:start', { game: withGame });
    if (!r.ok) {
      $('bStart').disabled = $('bGame').disabled = false;
      if (r.license) toast('Сначала активируйте программу', true);
      else if (r.game && r.game.reason === 'notfound') { toast('Игра не найдена — укажите StarRail.exe или лаунчер HoYoPlay', true); pickGame(); }
      else toast('Не удалось запустить игру: ' + ((r.game && r.game.error) || 'ошибка'), true);
    }
  }
  $('bStart').onclick = () => start(false);
  $('bGame').onclick = () => start(true);
  async function pickGame() { const g = await api.invoke('launcher:pickGame'); if (g) { renderGame(g); toast('Путь к игре сохранён'); } }
  $('gamePick').onclick = (e) => { e.preventDefault(); pickGame(); };
  $('bPick').onclick = pickGame;
  $('bDetect').onclick = async () => {
    renderGame(null, true);
    const r = await api.invoke('launcher:detectGame');
    const g = r.found[0] || null;
    if (g) { await api.invoke('launcher:set', { gamePath: g.path }); renderGame(g); toast('Игра найдена'); }
    else { renderGame(r.current || null); toast('Не нашли игру — укажите путь вручную', true); }
  };
  $('cSkip').onchange = (e) => { api.invoke('launcher:set', { skip: e.target.checked }); if (e.target.checked) toast('Лаунчер можно открыть из меню значка в трее или ярлыком в «Пуске»'); };
  const setAuto = (on) => { $('cAuto').checked = $('cAuto2').checked = on; api.invoke('launcher:set', { autoDownload: on }); if (on && cache && !cache.complete && !cache.running) api.invoke('launcher:prefetch', true); };
  $('cAuto').onchange = (e) => setAuto(e.target.checked);
  $('cAuto2').onchange = (e) => setAuto(e.target.checked);
  const setSubs = async (on) => {
    $('cSubs').checked = $('cSubs2').checked = on;
    await api.invoke('launcher:set', { subMaps: on });
    let c;
    if (on) c = await api.invoke('launcher:prefetch', true);
    else if (cache && cache.running) {
      // остановить загрузку 2D-уровней; обычные карты докачаются заново без них
      c = await api.invoke('launcher:prefetch', false);
      const mainDone = cache.mapsDone && cache.iconsHave >= cache.icons;
      if (!mainDone && $('cAuto').checked) setTimeout(async () => renderCache(await api.invoke('launcher:prefetch', true)), 2500);
    } else c = await api.invoke('launcher:cache');
    renderCache(c);
    if (on) toast('2D-уровни скачиваются в фоне — можно играть');
  };
  $('cSubs').onchange = (e) => setSubs(e.target.checked);
  $('cSubs2').onchange = (e) => setSubs(e.target.checked);
  const toggleLight = (on) => { setLight(on); api.invoke('launcher:set', { light: on }); };
  $('cLight').onchange = (e) => toggleLight(e.target.checked);
  $('langSeg').onclick = async (e) => {
    const b = e.target.closest('button[data-lang]'); if (!b || b.classList.contains('on')) return;
    for (const x of document.querySelectorAll('#langSeg button')) x.classList.toggle('on', x === b);
    await api.invoke('launcher:set', { lang: b.dataset.lang });
    const i = await api.invoke('launcher:info');
    if (i.uiLang !== (window.I18N && I18N.lang)) location.reload();
  };
  for (const c of document.querySelectorAll('#notifCard [data-n]')) c.onchange = () => api.invoke('launcher:set', { notify: { [c.dataset.n]: c.checked } });
  $('nAt').onchange = () => api.invoke('launcher:set', { notify: { energyAt: +$('nAt').value } });
  // 2.1: синхронизация прогресса между компьютерами
  const TL = (s, v) => (window.T ? T(s, v) : String(s).replace(/\{(\w+)\}/g, (x, k) => (v && v[k] != null ? v[k] : x)));
  function syncText(st) {
    if (!st.key) return TL('Нужен активированный ключ (страница «Активация»)');
    if (!st.on) return TL('Выключена');
    if (st.state === 'busy') return TL('Синхронизация…');
    if (st.state === 'error') return st.err === 'net' ? TL('Нет связи с сервером — повторим позже') : st.err === 'key' || st.err === 'revoked' ? TL('Сервер не подтвердил ключ на этом компьютере') : st.err === 'size' ? TL('Прогресс слишком большой для облака') : TL('Сервер синхронизации пока недоступен — повторим позже');
    if (st.at) return TL('Готово · {t}', { t: new Date(st.at).toLocaleTimeString(window.I18N ? I18N.locale() : 'ru-RU', { hour: '2-digit', minute: '2-digit' }) }) + (st.dirty ? ' · ' + TL('новые отметки отправятся в течение 15 минут') : '');
    return TL('Включена — первая синхронизация через несколько секунд');
  }
  function renderSync(st) {
    if (!st) return;
    $('syncCard').classList.toggle('hidden', !st.server);
    $('cSync').checked = !!st.on; $('cSync').disabled = !st.key && !st.on;
    $('bSyncNow').disabled = !(st.on && st.key) || st.state === 'busy';
    $('syncSt').textContent = syncText(st);
  }
  api.invoke('sync:state').then(renderSync, () => {});
  api.on('sync-state', renderSync);
  api.on('license', () => api.invoke('sync:state').then(renderSync, () => {}));
  $('cSync').onchange = async (e) => renderSync(await api.invoke('sync:set', e.target.checked));
  $('bSyncNow').onclick = async () => { $('bSyncNow').disabled = true; const st = await api.invoke('sync:now'); renderSync(st); if (st.state === 'ok') toast(TL('Прогресс синхронизирован')); else if (st.state === 'error') toast(syncText(st), true); };
  $('nTest').onclick = async () => { const ok = await api.invoke('notify:test').catch(() => false); if (!ok) toast('Windows не показал уведомление — проверьте «Уведомления» в параметрах Windows', true); };
  api.on('notify-open', (page) => { if (page) go(page); });
  $('cLite').onchange = (e) => { setLite(e.target.checked); api.invoke('launcher:set', { lite: e.target.checked }); };
  $('bMoon').onclick = () => toggleLight(!document.documentElement.classList.contains('light'));
  $('bCache').onclick = async () => { const c = await api.invoke('launcher:prefetch', !(cache && cache.running)); renderCache(c); };
  $('bCheck').onclick = async () => {
    const b = $('bCheck'); b.disabled = true; $('dataRes').innerHTML = '<span class="spin"></span> проверяем…';
    try {
      const r = await api.invoke('launcher:checkData');
      renderData(r.data);
      if (!r.ok) $('dataRes').textContent = 'Сайт недоступен — пока работают сохранённые метки';
      else if (r.updated.length) $('dataRes').textContent = 'Метки обновлены' + (r.newMaps ? ` · новых локаций: ${r.newMaps}` : '');
      else $('dataRes').textContent = 'Всё актуально — новых меток нет';
    } catch (e) { $('dataRes').textContent = 'Не получилось проверить, попробуйте позже'; }
    b.disabled = false;
  };
  for (const a of document.querySelectorAll('[data-open]')) a.onclick = async (e) => {
    e.preventDefault();
    const r = await api.invoke('launcher:open', a.dataset.open);
    if (r === 'nofile') toast('Файл инструкции не найден', true);
    else if (r && typeof r === 'string' && r.length > 3) toast('Не удалось открыть папку', true);
  };
  $('bUninst').onclick = async (e) => { e.preventDefault(); await api.invoke('launcher:uninstall'); };
  $('lnkNews').onclick = (e) => { e.preventDefault(); go('about'); setTimeout(() => $('news').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); };
  $('health').onclick = (e) => { e.preventDefault(); const t = e.currentTarget.dataset.target; if (t === 'maps') go('maps'); else if (t === 'game') pickGame(); };
  api.on('launcher-cache', renderCache);
  api.on('launcher-data', renderData);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.repeat && (document.activeElement === document.body || !document.activeElement)) start(false);
    if (e.key === 'Escape') minimize();
  });
  setInterval(async () => {
    if (!cache || !cache.running) { const c = await api.invoke('launcher:cache'); if (c.have !== (cache && cache.have) || c.running !== (cache && cache.running) || c.subHave !== (cache && cache.subHave)) renderCache(c); }
  }, 5000);
  window.addEventListener('focus', async () => { try { renderProgress(await api.invoke('launcher:progress')); } catch (e) { /* ignore */ } });
  window.__launcher = { go, toast, setLight, chest3d: () => chest3d };
  init().catch(() => toast('Что-то пошло не так при запуске — перезапустите программу', true));
})();
