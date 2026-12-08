'use strict';
const {
  app, BrowserWindow, ipcMain, globalShortcut, protocol, net, screen, Tray, Menu,
  nativeImage, desktopCapturer, session, dialog, clipboard, shell,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { readJson, writeJsonAtomic, deepMerge } = require('./lib/store');
const win32 = require('./lib/win32');
const sitedata = require('./lib/sitedata');
const { decodeMarkers } = require('./lib/decode');
const { localizeData, worldRu, stripVer } = require('./lib/official');
const hsr = require('./lib/hsr');
const license = require('./lib/license');
const syncLib = require('./lib/sync');
const warps = require('./lib/warps');
const planner = require('./lib/planner');
const today = require('./lib/today');
const report = require('./lib/report');
const patch = require('./lib/patch');
const notify = require('./lib/notify');

const APP_NAME = 'HSR Chest Overlay';
const APP_AUTHOR = 'z1kzak';
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('eclipsesoul.hsr-chest-overlay');

// Отдельная папка данных рядом с exe, если пользователь положил файл portable.txt
try {
  const exeDir = path.dirname(process.execPath);
  if (app.isPackaged && fs.existsSync(path.join(exeDir, 'portable.txt'))) {
    app.setPath('userData', path.join(exeDir, 'userdata'));
  }
} catch (e) { /* ignore */ }

const USER = app.getPath('userData');
const CACHE = path.join(USER, 'cache');
const SETTINGS_FILE = path.join(USER, 'settings.json');
const PROGRESS_FILE = path.join(USER, 'progress.json');
const BACKUPS = path.join(USER, 'backups');

const DEFAULTS = {
  bounds: null,
  opacity: 0.96,
  ctOpacity: 0.72,
  alwaysOnTop: true,
  autoHide: false,
  hideFromCapture: true,
  compact: false,
  mini: { on: false, bounds: null },  // 2.1: мини-окно в углу экрана
  sync: { on: false },                // 2.1: облачная синхронизация прогресса между компьютерами
  clickThrough: false,
  lastMid: 50,
  lastSid: null,
  views: {},
  hiddenTypes: null,
  hideFound: false,
  showCrosshair: true,
  showNearestLine: true,
  iconSize: 28,
  iconStyle: 'pin',      // pin — как на сайте, round — круглые
  iconZoomScale: true,   // иконки меньше при отдалении
  tierColors: true,      // цветная обводка ценных и роскошных сундуков
  cluster: true,         // объединять метки в группы при сильном отдалении
  clusterZoom: 9.5,
  hiddenTiers: {},       // {1|2|3: true} — скрытые виды сундуков
  myFilter: null,        // сохранённый «Мой набор»
  mapOffsets: {},        // ручная подстройка изображения карты: {sid: {dx, dy}} в пикселях изображения
  route: { on: false, scope: 'chests', start: 'auto', tp: true }, // start: auto — от персонажа или лучшего якоря, anchor — всегда от якоря
  radar: { enabled: false, size: 160, count: 6, scope: 'chests', dx: 0, dy: 0, onlyGame: true },
  // v1.7: подсказки у мини-карты
  hud: {
    enabled: true,     // окно подсказок у мини-карты (при включённом отслеживании)
    icons: true,       // сундуки прямо на мини-карте игры
    arrow: true,       // стрелка и расстояние до ближайшего
    status: true,      // индикатор «вижу / ищу / потеряла»
    card: true,        // карточка с фото и советом при приближении
    cardDist: 20,      // м
    passed: true,      // напоминание «вы прошли мимо сундука»
    sound: true,       // v2.0: тихий звук, когда подходите к несобранному сундуку
    scope: 'chests',   // chests | collect — что рисовать на мини-карте
    meters: 30,        // примерный радиус мини-карты в метрах (для оценки расстояния)
    size: 1,
    onlyGame: true,
    dbgDx: 0,
  },
  cleanup: { enabled: true, left: 3 }, // режим «Дочистить локацию», когда сундуков осталось мало
  ghostFloors: true,     // сундуки других этажей — полупрозрачные значки со стрелкой ↑/↓
  iconOutline: false,    // контрастная обводка значков (для светлых карт)
  hotkeys: {
    toggleVisible: 'CommandOrControl+Shift+M',
    toggleClickThrough: 'CommandOrControl+Shift+X',
    markNearest: 'CommandOrControl+Shift+F',
    undo: 'CommandOrControl+Shift+Z',
    toggleTracking: 'CommandOrControl+Shift+T',
    toggleFollow: 'CommandOrControl+Shift+L',
    toggleCompact: 'CommandOrControl+Shift+C',
    detectMap: 'CommandOrControl+Shift+D',
    opacityUp: 'CommandOrControl+Shift+Up',
    opacityDown: 'CommandOrControl+Shift+Down',
    toggleRoute: '',
    toggleRadar: '',
    scanRelic: 'CommandOrControl+Shift+R',
    openSummary: '',
    quickFilter: '',
    markLater: '',
    openPortal: 'CommandOrControl+Shift+J',
    toggleHud: '',
    toggleMini: '',
  },
  tracking: {
    enabled: false,
    displayId: null,
    calib: null, // {cx, cy, r} — доли ширины/высоты экрана
    scale: null, // пикселей мини-карты на пиксель карты (последний подобранный вручную/автоматически)
    mapScales: {}, // выученный масштаб мини-карты по картам: mid → k
    userF: null,   // поправка таблицы масштабов под этот компьютер
    fps: 10,       // кадров в секунду, пока персонаж идёт (стоит — реже, сам)
    follow: true,
    autoFloor: true,
    recent: [],    // недавние локации (приоритет при определении карты)
    debug: false,
    minScore: 0.38,
    pauseUnfocused: true,
  },
  autoMark: {
    enabled: true,
    key: 'F',
    radius: 30,       // устар.: радиус в px карты (до v1.8)
    radiusM: 6,       // радиус в метрах (одинаковый на всех картах)
    scope: 'collect', // chests | collect | all
    sound: true,
    walk: false,      // отмечать, когда игрок проходит вплотную (без нажатия клавиши)
    walkRadius: 12,
    walkRadiusM: 2.5,
    confirm: 'key',   // key — сразу по клавише, reward — ждать окно награды на экране
    region: { x1: 0.03, y1: 0.35, x2: 0.30, y2: 0.75 },
    wait: 3.5,
  },
  dataCheckedAt: 0,
  newMaps: {}, // mid → когда карта впервые появилась на сайте (значок «новое»)
  theme: { id: 'express', accent: null, accent2: null, zoom: 1, radius: 'normal', stars: true },
  tips: true, // фото и советы игроков в карточке метки
  firstRun: true,
  lang: 'auto', // 'auto' | 'ru' | 'en'
  launcher: { skip: false, autoDownload: true, gamePath: '', withGame: false, subMaps: false, light: false },
  // v2.1
  lite: null,        // лёгкий режим (null — решает программа: слабый ПК → включён)
  liteAuto: false,   // лёгкий режим включён автоматически
  safeGpu: false,    // видеокарта падала — запуск без аппаратного ускорения
  crashReports: null, // null — спросить, true — отправлять анонимно, false — не отправлять
  notify: { energy: true, energyAt: 230, weekly: true, promo: true, events: true, expiry: true },
  review: { since: 0, later: 0, done: false }, // 2.1: просьба об отзыве на FunPay
};

let settings = deepMerge(DEFAULTS, readJson(SETTINGS_FILE, {}));
// v1.6: у тех, кто обновился со старой версии, интерфейс остаётся русским
{ const raw = readJson(SETTINGS_FILE, null); if (raw && typeof raw === 'object' && !('lang' in raw)) settings.lang = 'ru'; }
// v1.8: слежение чаще (быстрее и легче, чем раньше), радиус автоотметки — в метрах
{
  const raw = readJson(SETTINGS_FILE, null);
  if (raw && typeof raw === 'object' && !raw.v18) {
    if (raw.tracking && raw.tracking.fps === 5) settings.tracking.fps = 10;
    const am = raw.autoMark || {};
    if (am.radiusM == null && am.radius != null && am.radius !== 30) settings.autoMark.radiusM = Math.max(2, Math.min(15, Math.round(am.radius * 0.1875)));
    if (am.walkRadiusM == null && am.walkRadius != null && am.walkRadius !== 12) settings.autoMark.walkRadiusM = Math.max(1, Math.min(6, Math.round(am.walkRadius * 0.1875 * 2) / 2));
  }
  settings.v18 = true;
}
// v2.1: слабый компьютер (≤4 потоков или < 6 ГБ памяти) — лёгкий режим сам при первом запуске
const WEAK_PC = (() => { try { return require('os').cpus().length <= 4 || require('os').totalmem() < 6 * 1073741824; } catch (e) { return false; } })();
if (settings.lite == null) { settings.lite = WEAK_PC; settings.liteAuto = WEAK_PC; }
function uiLang() {
  const l = settings.lang;
  if (l === 'ru' || l === 'en') return l;
  let loc = ''; try { loc = (app.getPreferredSystemLanguages ? app.getPreferredSystemLanguages()[0] : '') || app.getLocale() || ''; } catch (e) { /* */ }
  return /^(ru|uk|be|kk|ky|uz|tg|hy|az|ka|tt|ba|cv|sah|os)\b/i.test(loc) ? 'ru' : 'en';
}
const MAIN_EN = {
  'Клики сквозь окно (в игру)': 'Click-through (to the game)', 'Поверх всех окон': 'Always on top', 'Настройки': 'Settings', 'Открыть лаунчер': 'Open launcher',
  'Сбросить положение окна': 'Reset window position', 'Скрыть оверлей': 'Hide overlay', 'Показать оверлей': 'Show overlay', 'Выход': 'Quit', 'Калибровка мини-карты': 'Minimap calibration', 'Удаление ': 'Uninstall ',
  'Удалить ': 'Uninstall ', ' с компьютера?': ' from this computer?', 'Удалить только программу': 'Remove program only', 'Удалить полностью': 'Remove everything', 'Отмена': 'Cancel',
  '«Только программа» — удаляются файлы программы, ярлыки и запись в «Приложениях»; отметки найденного и настройки остаются для повторной установки.\n\n«Полностью» — дополнительно стираются прогресс, заметки, свои метки, резервные копии, настройки и скачанные карты.\n\nСовет: перед полным удалением можно сохранить прогресс в файл (Настройки → Данные → Экспорт).':
    '“Program only” removes the program files, shortcuts and the “Apps” entry; your collected marks and settings stay for a future reinstall.\n\n“Everything” also erases progress, notes, custom marks, backups, settings and downloaded maps.\n\nTip: before a full removal you can save your progress to a file (Settings → Data → Export).',
  'Это переносная версия (из zip-архива)': 'This is the portable version (from the zip archive)',
  'Её не нужно удалять через «Приложения»: закройте программу и удалите папку с ней.\n\nДанные программы (прогресс, настройки, скачанные карты) хранятся отдельно:\n': 'It does not need to be uninstalled via “Apps”: close the program and delete its folder.\n\nProgram data (progress, settings, downloaded maps) is stored separately:\n',
  'Стереть данные и выйти': 'Erase data and quit', 'Открыть папку программы': 'Open program folder', 'Стереть данные': 'Erase data', 'Стереть все данные программы?': 'Erase all program data?',
  'Отметки найденного, заметки, свои метки, резервные копии и настройки будут удалены без возможности восстановления.': 'Collected marks, notes, custom marks, backups and settings will be deleted permanently.',
  'Окно программы несколько раз аварийно закрылось': 'The program window crashed several times',
  'Обычно помогает лёгкий режим и запуск без ускорения видеокарты. Прогресс и настройки сохранены.': 'Lite mode and starting without GPU acceleration usually help. Your progress and settings are saved.',
  'Перезапустить в лёгком режиме': 'Restart in lite mode', 'Продолжить так': 'Continue as is',
  'Энергия освоения: {v}/{c}': 'Trailblaze Power: {v}/{c}', 'Скоро будет полной — потратьте, чтобы энергия не пропадала': 'Almost full — spend it so it does not go to waste',
  'Неделя заканчивается через {h} ч': 'The week ends in {h} h', 'Не отмечено: {l}': 'Not done: {l}', 'Виртуальная вселенная': 'Simulated Universe', 'Отголоски войны': 'Echo of War',
  'Новый промокод: {c}': 'New promo code: {c}', 'Новые промокоды: {n}': 'New promo codes: {n}', 'Откройте «Сегодня», чтобы активировать в один клик': 'Open “Today” to redeem in one click',
  'Новый баннер: {n}': 'New banner: {n}', 'Прыжки до {d}': 'Warps until {d}', 'Событие заканчивается через {h} ч': 'Event ends in {h} h', '«{n}» — ещё можно забрать звёздный нефрит': '“{n}” — you can still claim Stellar Jade',
  'Ключ закончится через {d} дн': 'Your key expires in {d} days', 'Ключ закончится через {h} ч': 'Your key expires in {h} h', 'Продлите на FunPay — прогресс и настройки сохранятся': 'Renew on FunPay — your progress and settings are kept',
  'Новые локации на карте': 'New locations on the map', 'Уведомления включены': 'Notifications are on', 'Так будут выглядеть напоминания HSR Chest Overlay': 'This is how HSR Chest Overlay reminders look',
  'Стереть': 'Erase', 'Где установлена игра? Выберите StarRail.exe или launcher.exe': 'Where is the game installed? Select StarRail.exe or launcher.exe', 'Программа': 'Program',
};
const L = (ru) => (uiLang() === 'en' && MAIN_EN[ru] != null ? MAIN_EN[ru] : ru);
ipcMain.on('ui:lang', (e) => { try { e.returnValue = uiLang(); } catch (er) { e.returnValue = 'ru'; } });
// v1.0 → v1.1: старый размер иконок по умолчанию
if (settings.iconSize === 26 && !settings.iconStyleMigrated) settings.iconSize = 28;
settings.iconStyleMigrated = true;

const isPlain = (v) => v && typeof v === 'object' && !Array.isArray(v);
function validCustom(c) {
  return isPlain(c) && typeof c.id === 'string' && /^c_[a-z0-9_]{1,40}$/i.test(c.id) && Number.isFinite(c.lat) && Number.isFinite(c.lng) && c.mid != null;
}
function normProgress(p) {
  const o = isPlain(p) ? p : {};
  return {
    found: isPlain(o.found) ? o.found : {},
    later: isPlain(o.later) ? o.later : {},
    notes: isPlain(o.notes) ? o.notes : {},
    custom: Array.isArray(o.custom) ? o.custom.filter(validCustom) : [],
    savedAt: o.savedAt || 0,
    del: isPlain(o.del) ? o.del : {},   // 2.1: снятые отметки (для синхронизации), 180 дней
    mt: isPlain(o.mt) ? o.mt : {},      // 2.1: время изменения заметок и своих меток
    rev: +o.rev || 0,
  };
}
let progress = normProgress(readJson(PROGRESS_FILE, null));
// 2.1: версии прогресса, которые видело окно карты (чтобы правки окна и синхронизация не затирали друг друга)
progress.rev = (progress.rev || 0) + 1;
const progBases = new Map([[progress.rev, syncLib.content(progress)]]);
function commitProgress(p, why) {
  const changed = !syncLib.same(p, progress) || J(p.del || {}) !== J(progress.del || {});
  const rev = changed ? progress.rev + 1 : progress.rev;
  progress = { ...normProgress(p), savedAt: Date.now(), rev };
  if (changed) { progBases.set(rev, syncLib.content(progress)); for (const k of progBases.keys()) if (progBases.size > 8 && k < rev - 7) progBases.delete(k); }
  writeJsonAtomic(PROGRESS_FILE, progress);
  if (changed && why !== 'sync') { try { cloud.changed(); } catch (e) { /* */ } }
  return changed;
}
const J = (v) => JSON.stringify(v);

// ---------- резервные копии прогресса ----------
const pad2 = (n) => String(n).padStart(2, '0');
function dayStamp(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function progressSize(p) { return Object.keys(p.found).length + Object.keys(p.later).length + Object.keys(p.notes).length + p.custom.length; }
function pruneBackups() {
  try {
    const files = fs.readdirSync(BACKUPS).filter(f => /^progress-\d{4}-\d{2}-\d{2}(-[a-z0-9-]+)?\.json$/i.test(f))
      .map(f => ({ f, t: fs.statSync(path.join(BACKUPS, f)).mtimeMs, daily: /^progress-\d{4}-\d{2}-\d{2}\.json$/.test(f) }))
      .sort((a, b) => b.t - a.t);
    const drop = [...files.filter(x => x.daily).slice(14), ...files.filter(x => !x.daily).slice(10)];
    for (const x of drop) fs.unlinkSync(path.join(BACKUPS, x.f));
  } catch (e) { /* ignore */ }
}
function makeBackup(tag) {
  if (!progressSize(progress)) return null;
  const d = new Date();
  const name = `progress-${dayStamp(d)}${tag ? `-${tag}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}` : ''}.json`;
  if (!writeJsonAtomic(path.join(BACKUPS, name), progress)) return null;
  pruneBackups();
  return name;
}
function dailyBackup() {
  const name = `progress-${dayStamp(new Date())}.json`;
  if (!fs.existsSync(path.join(BACKUPS, name))) makeBackup();
}
function listBackups() {
  try {
    return fs.readdirSync(BACKUPS).filter(f => /^progress-.*\.json$/i.test(f)).map(f => {
      const file = path.join(BACKUPS, f);
      const st = fs.statSync(file);
      const p = normProgress(readJson(file, null));
      return { name: f, time: st.mtimeMs, found: Object.keys(p.found).length, later: Object.keys(p.later).length, notes: Object.keys(p.notes).length, custom: p.custom.length };
    }).sort((a, b) => b.time - a.time);
  } catch (e) { return []; }
}

let win = null;
let launcherWin = null;
let overlayStarted = false;
let calibWin = null;
let tray = null;
let quitting = false;
let hiddenByAuto = false;
let gameFocused = false;
let hotkeyErrors = {};

function saveSettings() { writeJsonAtomic(SETTINGS_FILE, settings); }
let saveSettingsTimer = null;
function saveSettingsSoon() { clearTimeout(saveSettingsTimer); saveSettingsTimer = setTimeout(saveSettings, 400); }

function send(ch, ...args) { if (win && !win.isDestroyed()) win.webContents.send(ch, ...args); }
function sendL(ch, ...args) { if (launcherWin && !launcherWin.isDestroyed()) launcherWin.webContents.send(ch, ...args); }

// ---------- данные ----------
function loadBundled(name) { return readJson(path.join(__dirname, 'data', name), null); }
function loadCodes() { return readJson(path.join(CACHE, 'codes.json'), null); }
// Кэш v1.0 хранил координаты в зашифрованном виде сайта — расшифровываем при загрузке
function ensureDecoded(m, persistAs) {
  if (!m || m.decoded) return m;
  try {
    const d = decodeMarkers(m, loadCodes());
    if (persistAs && sitedata.validMarkers(d)) writeJsonAtomic(persistAs, d);
    return d;
  } catch (e) { console.error('decode markers', e); return null; }
}
function loadData() {
  const bundledMaps = loadBundled('maps.json');
  let markers = ensureDecoded(readJson(path.join(CACHE, 'markers.json'), null), path.join(CACHE, 'markers.json'));
  if (!sitedata.validMarkers(markers)) markers = ensureDecoded(loadBundled('markers.json'));
  let names = readJson(path.join(CACHE, 'names.json'), null);
  if (!names || !names.en) names = loadBundled('names.json');
  let maps = readJson(path.join(CACHE, 'maps.json'), null);
  if (!maps || !Array.isArray(maps.maps) || maps.maps.length < (bundledMaps.maps.length * 0.8)) maps = bundledMaps;
  return mergePortals(localizeData({ markers, names, maps }));
}
let DATA = null;

// Вложенные карты (2D-уровни, сны, особые помещения) по данным интерактивной карты HoYoLAB — дополняют данные сайта
let PORTALS = null;
function mergePortals(d) {
  if (!d) return d;
  if (PORTALS === null) PORTALS = loadBundled('portals.json') || false;
  const P = PORTALS;
  if (!P || !Array.isArray(P.maps)) return d;
  try {
    const have = new Set(d.maps.maps.map(m => m.mid));
    for (const m of P.maps) if (!have.has(m.mid)) d.maps.maps.push(JSON.parse(JSON.stringify(m)));
    if (d.markers && Array.isArray(d.markers.data)) {
      const H = d.markers.headers, ix = (n) => H.indexOf(n);
      const ids = new Set(d.markers.data.map(r => String(r[ix('id')])));
      const order = P.headers.map(n => ix(n));
      for (const r of P.data) {
        if (ids.has(String(r[0]))) continue;
        const row = new Array(H.length).fill(null);
        P.headers.forEach((n, i) => { if (order[i] >= 0) row[order[i]] = r[i]; });
        d.markers.data.push(row);
      }
    }
    if (d.names) for (const lang of ['ru', 'en']) { d.names[lang] = d.names[lang] || {}; for (const [k, v] of Object.entries(P.names || {})) if (!d.names[lang][k]) d.names[lang][k] = v; }
    d.portals = { list: P.portals || [], types: P.types || {} };
  } catch (e) { console.error('portals', e); }
  return d;
}

async function refreshData(force) {
  const age = Date.now() - (settings.dataCheckedAt || 0);
  if (!force && age < 6 * 3600 * 1000) return { ok: true, skipped: true };
  const res = { ok: false, updated: [] , errors: [] };
  const bundledMaps = loadBundled('maps.json');
  // JS сайта: таблица расшифровки координат и список карт
  let codes = loadCodes(), appSrc = null;
  try {
    appSrc = await sitedata.fetchAppJs();
    const c = sitedata.parseCodes(appSrc);
    if (c) { codes = c; writeJsonAtomic(path.join(CACHE, 'codes.json'), c); }
  } catch (e) { res.errors.push('site: ' + e.message); }
  try {
    const m = await sitedata.fetchMarkers(codes);
    const pl = sitedata.plausibility(m, DATA.maps);
    if (pl < 0.9) throw new Error('координаты не прошли проверку (' + Math.round(pl * 100) + '%)');
    if (!DATA.markers || m.time !== DATA.markers.time || m.data.length !== DATA.markers.data.filter(r => !/^h\d+$/.test(String(r[0]))).length) res.updated.push('markers');
    DATA.markers = m;
    writeJsonAtomic(path.join(CACHE, 'markers.json'), m);
    try {
      const n = await sitedata.fetchNames(m);
      DATA.names = n; writeJsonAtomic(path.join(CACHE, 'names.json'), n);
    } catch (e) { res.errors.push('names: ' + e.message); }
  } catch (e) { res.errors.push('markers: ' + e.message); }
  if (appSrc) try {
    const mp = sitedata.parseMapsFromAppJs(appSrc, bundledMaps);
    if (mp.maps.length >= bundledMaps.maps.length * 0.8) {
      const had = new Set(DATA.maps.maps.map(x => x.mid));
      const fresh = mp.maps.filter(x => !had.has(x.mid));
      if (fresh.length) {
        res.newMaps = fresh.map(x => x.mid);
        settings.newMaps = { ...(settings.newMaps || {}) };
        for (const x of fresh) settings.newMaps[x.mid] = Date.now();
      }
      if (mp.maps.length !== DATA.maps.maps.filter(x => !x.sub).length || fresh.length) res.updated.push('maps');
      DATA.maps = mp; writeJsonAtomic(path.join(CACHE, 'maps.json'), mp);
    }
  } catch (e) { res.errors.push('maps: ' + e.message); }
  localizeData(DATA);
  mergePortals(DATA);
  res.ok = res.errors.length === 0 || res.errors.every(x => !x.startsWith('markers'));
  if (res.ok) { settings.dataCheckedAt = Date.now(); saveSettingsSoon(); }
  return res;
}

function autoRefresh() {
  refreshData(false).then(r => {
    if (r && !r.skipped && r.updated && r.updated.length) { send('data-updated', DATA, { updated: r.updated, newMaps: r.newMaps || [] }); sendL('launcher-data', dataSummary()); }
    if (r && r.newMaps && r.newMaps.length && DATA && DATA.maps) { try { const nm = r.newMaps.map((mid) => (DATA.maps.maps || []).find((m) => m.mid === +mid)).filter(Boolean).map((m) => (uiLang() === 'en' ? m.name.en : m.name.ru) || ''); notify.newMaps(nm.filter(Boolean)); } catch (e) { /* */ } }
    if (r && !r.skipped && settings.launcher.autoDownload) setTimeout(() => prefetch.start(), 3000);
  }).catch(() => {});
}

// ---------- протокол app:// (интерфейс + кэш изображений CDN) ----------
// программный WebGL, если видеокарта в чёрном списке (нужен только для 3D-сундука в лаунчере)
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
// видеокарта несколько раз падала — запускаемся без аппаратного ускорения (программа работает, только 3D-сундук проще)
if (settings.safeGpu || process.argv.includes('--safe-gpu')) app.disableHardwareAcceleration();
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
};
const inflight = new Map();
const missing = new Set(); // файлы, которых нет на CDN (404) — не запрашиваем повторно

function fileResponse(file) {
  const buf = fs.readFileSync(file);
  return new Response(buf, { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'access-control-allow-origin': '*' } });
}

async function cdnFetch(rel) {
  const file = path.join(CACHE, 'cdn', rel);
  if (fs.existsSync(file)) return file;
  if (missing.has(rel)) { const e = new Error('HTTP 404'); e.status = 404; throw e; }
  if (inflight.has(rel)) return inflight.get(rel);
  const p = (async () => {
    const r = await net.fetch(sitedata.CDN + rel);
    if (r.status === 404 || r.status === 403) missing.add(rel);
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    const buf = Buffer.from(await r.arrayBuffer());
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.part', buf);
    fs.renameSync(file + '.part', file);
    return file;
  })();
  inflight.set(rel, p);
  try { return await p; } finally { inflight.delete(rel); }
}

// изображения вложенных карт и значков с CDN HoYoLAB (2D-уровни, сны, особые помещения)
const HOYO_RE = /^(act-webstatic|act)\.hoyoverse\.com\/[A-Za-z0-9_\-/.]+\.(png|jpe?g|webp)$/i;
function hoyoRel(url) { const r = String(url || '').replace(/^https:\/\//, ''); return HOYO_RE.test(r) && !r.includes('..') ? r : null; }
async function hoyoFetch(rel) {
  const file = path.join(CACHE, 'hoyo', rel);
  if (fs.existsSync(file)) return file;
  if (missing.has('h:' + rel)) { const e = new Error('HTTP 404'); e.status = 404; throw e; }
  if (inflight.has('h:' + rel)) return inflight.get('h:' + rel);
  const p = (async () => {
    const r = await net.fetch('https://' + rel);
    if (r.status === 404 || r.status === 403) missing.add('h:' + rel);
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    const buf = Buffer.from(await r.arrayBuffer());
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.part', buf);
    fs.renameSync(file + '.part', file);
    return file;
  })();
  inflight.set('h:' + rel, p);
  try { return await p; } finally { inflight.delete('h:' + rel); }
}

// ---------- фото и советы игроков к метке (комментарии сайта) ----------
const TIPS_DIR = () => path.join(CACHE, 'tips');
const PHOTO_DIR = () => path.join(CACHE, 'photos');
const tipsMem = new Map();
const TIPS_TTL = 24 * 3600 * 1000;
async function markerTips(type, id) {
  if (!/^[a-z]\d{1,5}$/i.test(String(type)) || !/^\d{1,7}$/.test(String(id))) return null;
  const key = `${type}-${id}` + (uiLang() === 'en' ? '-en' : '');
  const mem = tipsMem.get(key);
  if (mem && Date.now() - mem.at < TIPS_TTL) return mem.v;
  const file = path.join(TIPS_DIR(), key + '.json');
  const disk = readJson(file, null);
  if (disk && Date.now() - (disk.at || 0) < TIPS_TTL) { tipsMem.set(key, disk); return disk.v; }
  try {
    const TL = uiLang();
    const url = `https://cache-v2.lemonapi.com/comments/v2?app=sr&ttl=7000&collection=${type}&docId=${id}&sort=&page=1&pageSize=100&lang=${TL}`;
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 12000);
    const r = await net.fetch(url, { signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const list = (j && j.data && Array.isArray(j.data.comments)) ? j.data.comments : [];
    const items = list.map(c => ({
      img: typeof c.image === 'string' && /^\/sr\/comments\/[A-Za-z0-9_\-/.]+\.(jpe?g|png|webp)$/i.test(c.image) && !c.image.includes('..') ? c.image.slice(1) : '',
      text: String((c.trans && typeof c.trans === 'object' && c.trans[TL]) || c.content || '').replace(/^\s*see attached image:?\)?\s*/i, '').slice(0, 600),
      orig: (TL === 'ru' ? (c.lang === 'ru' || c.lang === 'uk') : c.lang === 'en') || !(c.trans && c.trans[TL]),
      votes: Number(c.vote) || 0,
      author: String(c.aname || '').slice(0, 40),
      time: c.time || '',
    })).filter(x => x.img || (x.text && x.text.length > 2 && !/^see attached image/i.test(x.text)));
    items.sort((a, b) => b.votes - a.votes);
    const v = { items: items.slice(0, 40), total: list.length, summary: String((j.data.summary && j.data.summary.content) || '').slice(0, 600) };
    const rec = { at: Date.now(), v };
    tipsMem.set(key, rec);
    try { writeJsonAtomic(file, rec); } catch (e) { /* ignore */ }
    return v;
  } catch (e) {
    if (disk) return disk.v; // устаревший кэш лучше, чем ничего
    return { error: String(e && e.message || e) };
  }
}
async function photoFetch(rel) {
  const file = path.join(PHOTO_DIR(), rel.replace(/^sr\/comments\//, '').replace(/\//g, '_'));
  if (fs.existsSync(file)) return file;
  if (inflight.has('p:' + rel)) return inflight.get('p:' + rel);
  const p = (async () => {
    const r = await net.fetch(sitedata.CDN + rel + '?height=720&quality=85');
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    const buf = Buffer.from(await r.arrayBuffer());
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.part', buf);
    fs.renameSync(file + '.part', file);
    return file;
  })();
  inflight.set('p:' + rel, p);
  try { return await p; } finally { inflight.delete('p:' + rel); }
}
// кэш фото не должен расти бесконечно: держим ~150 МБ, старые удаляем
function prunePhotos() {
  try {
    const dir = PHOTO_DIR();
    if (!fs.existsSync(dir)) return;
    const files = fs.readdirSync(dir).map(n => { const f = path.join(dir, n); const st = fs.statSync(f); return { f, size: st.size, t: st.mtimeMs }; }).sort((a, b) => b.t - a.t);
    let sum = 0;
    for (const x of files) { sum += x.size; if (sum > 150 * 1024 * 1024) fs.unlinkSync(x.f); }
  } catch (e) { /* ignore */ }
}

function setupProtocol() {
  protocol.handle('app', async (req) => {
    try {
      const u = new URL(req.url);
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      if (u.host === 'ui') {
        const base = path.join(__dirname, 'renderer');
        const file = path.normalize(path.join(base, rel || 'index.html'));
        if (!file.startsWith(base) || !fs.existsSync(file)) return new Response('not found', { status: 404 });
        return fileResponse(file);
      }
      if (u.host === 'photo') {
        if (!/^sr\/comments\/[A-Za-z0-9_\-/.]+\.(jpe?g|png|webp)$/i.test(rel) || rel.includes('..')) return new Response('bad', { status: 400 });
        return fileResponse(await photoFetch(rel));
      }
      if (u.host === 'hoyo') {
        if (!HOYO_RE.test(rel) || rel.includes('..')) return new Response('bad', { status: 400 });
        return fileResponse(await hoyoFetch(rel));
      }
      if (u.host === 'srres') {
        const f = await planner.icon(rel);
        return f ? fileResponse(f) : new Response('bad', { status: 400 });
      }
      if (u.host === 'hsr') {
        const f = hsr.serve(rel);
        return f ? fileResponse(f) : new Response('not found', { status: 404 });
      }
      if (u.host === 'cdn') {
        if (!/^sr\/[A-Za-z0-9_\-/.]+$/.test(rel) || rel.includes('..')) return new Response('bad', { status: 400 });
        const file = await cdnFetch(rel);
        return fileResponse(file);
      }
      return new Response('not found', { status: 404 });
    } catch (e) {
      return new Response(String(e && e.message || e), { status: e && e.status === 404 ? 404 : 502 });
    }
  });
}

// ---------- окно ----------
function iconPath(name) { return path.join(__dirname, 'assets', name); }

function validBounds(b) {
  if (!b || !(b.width > 100) || !(b.height > 100)) return false;
  return screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return b.x + 60 < a.x + a.width && b.x + b.width - 60 > a.x && b.y + 20 < a.y + a.height && b.y > a.y - 20;
  });
}

function applyWindowState() {
  if (!win) return;
  win.setAlwaysOnTop(!!settings.alwaysOnTop, 'screen-saver');
  try { win.setContentProtection(!!settings.hideFromCapture); } catch (e) { /* ignore */ }
  const ct = !!settings.clickThrough;
  win.setIgnoreMouseEvents(ct);
  if (process.platform === 'win32') { try { win.setFocusable(!ct); } catch (e) { /* ignore */ } }
  win.setOpacity(Math.max(0.15, Math.min(1, ct ? settings.ctOpacity : settings.opacity)));
  send('state', { clickThrough: ct, opacity: settings.opacity, ctOpacity: settings.ctOpacity });
  updateTray();
}

// ---------- самовосстановление окон ----------
// окно упало или зависло — перезагружаем его само (не чаще 3 раз за 3 минуты), данные не теряются: всё уже сохранено
const healTimes = new Map();
let crashPending = null; // последний сбой для анонимного отчёта (с согласия)
function noteCrash(where, msg) {
  crashPending = { at: Date.now(), where, msg: String(msg || '').slice(0, 300), v: app.getVersion() };
  try { writeJsonAtomic(path.join(USER, 'last-crash.json'), crashPending); } catch (e) { /* */ }
  sendCrash();
}
function guardWindow(w, name, onGiveUp) {
  if (!w) return;
  const wc = w.webContents;
  let hangT = null;
  const heal = (why) => {
    if (quitting || w.isDestroyed()) return;
    const now = Date.now(), arr = (healTimes.get(name) || []).filter((t) => now - t < 180e3);
    arr.push(now); healTimes.set(name, arr);
    report.log('warn', 'heal', `${name}: ${why} → перезагрузка окна (${arr.length})`);
    noteCrash(name, why);
    if (arr.length > 3) { report.log('error', 'heal', `${name}: падает слишком часто`); if (onGiveUp) onGiveUp(); return; }
    setTimeout(() => { if (!w.isDestroyed()) { try { wc.reload(); } catch (e) { /* */ } } }, 600);
  };
  wc.on('render-process-gone', (e, d) => { if (d && d.reason !== 'clean-exit' && d.reason !== 'killed-by-app') heal('упало: ' + d.reason); });
  w.on('unresponsive', () => {
    clearTimeout(hangT);
    hangT = setTimeout(() => { if (w.isDestroyed()) return; try { wc.forcefullyCrashRenderer(); } catch (e) { /* */ } heal('зависло'); }, 25000);
  });
  w.on('responsive', () => clearTimeout(hangT));
  w.on('closed', () => clearTimeout(hangT));
}
// окно падает снова и снова — предлагаем перезапуск в лёгком режиме без ускорения видеокарты
async function offerSafeRestart() {
  if (quitting) return;
  const r = await dialog.showMessageBox({
    type: 'warning', noLink: true, defaultId: 0, cancelId: 1, title: APP_NAME,
    message: L('Окно программы несколько раз аварийно закрылось'),
    detail: L('Обычно помогает лёгкий режим и запуск без ускорения видеокарты. Прогресс и настройки сохранены.'),
    buttons: [L('Перезапустить в лёгком режиме'), L('Продолжить так')],
  }).catch(() => ({ response: 1 }));
  if (r.response !== 0) return;
  settings.lite = true; settings.safeGpu = true; saveSettings();
  try { app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--hidden') }); } catch (e) { /* */ }
  quitting = true; app.exit(0);
}
// анонимный отчёт о сбое: версия, Windows, где и что упало (без ключа, ников и путей) — только с согласия
let crashAsked = false;
async function sendCrash() {
  const c = crashPending; if (!c) return;
  const url = reportUrl();
  if (!url || settings.crashReports === false) return;
  if (settings.crashReports !== true) {
    if (crashAsked) return; crashAsked = true;
    send('crash:ask', c); sendL('crash:ask', c); // спросит интерфейс («Отправить / Не отправлять / Всегда»)
    return;
  }
  crashPending = null;
  try { fs.unlinkSync(path.join(USER, 'last-crash.json')); } catch (e) { /* */ }
  const os = require('os');
  const body = { v: c.v, os: `${os.release()} ${os.arch()}`, cores: os.cpus().length, ram: Math.round(os.totalmem() / 1073741824), lite: !!settings.lite, gpu: !!settings.safeGpu, lang: uiLang(), where: c.where, msg: c.msg.replace(/[A-Z]:\\[^\s'"]+/gi, '<path>'), log: report.tail(30).map((l) => l.replace(/[A-Z]:\\[^\s'"]+/gi, '<path>')).join('\n').slice(-4000) };
  try { await net.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); report.log('info', 'report', 'отчёт о сбое отправлен'); } catch (e) { /* нет сети — не страшно */ }
}
function reportUrl() {
  const j = hsr.appJson() || {};
  const u = j.reportUrl || (j.licenseServer && (typeof j.licenseServer === 'string' ? j.licenseServer : j.licenseServer.url));
  return /^https:\/\//.test(u || '') ? String(u).replace(/\/+$/, '').replace(/\/report$/, '') + '/report' : '';
}

// окно карты по умолчанию: справа сверху, но не больше рабочей области (1366×768 со 150% — всего ~910×512)
function defBounds() {
  const wa = screen.getPrimaryDisplay().workArea;
  const w = Math.min(440, wa.width - 24), h = Math.min(680, wa.height - 24);
  return { width: w, height: h, x: wa.x + wa.width - w - 20, y: wa.y + Math.max(8, Math.min(60, wa.height - h - 12)) };
}
// сохранённое окно выше/шире экрана (сменили разрешение или масштаб) — ужимаем
function fitBounds(b) {
  const d = screen.getDisplayMatching(b), a = d.workArea, o = { ...b };
  if (o.height > a.height) o.height = Math.max(160, a.height - 16);
  if (o.width > a.width) o.width = Math.max(220, a.width - 16);
  if (o.y + o.height > a.y + a.height) o.y = Math.max(a.y, a.y + a.height - o.height);
  if (o.x + o.width > a.x + a.width) o.x = Math.max(a.x, a.x + a.width - o.width);
  return o;
}
function createWindow() {
  const def = defBounds();
  const mini = settings.mini && settings.mini.on && validBounds(settings.mini.bounds) ? settings.mini.bounds : null;
  const b = fitBounds(mini || (validBounds(settings.bounds) ? settings.bounds : def));
  win = new BrowserWindow({
    ...b,
    minWidth: 220, minHeight: 160,
    frame: false, transparent: false, backgroundColor: '#10121a', show: false,
    alwaysOnTop: !!settings.alwaysOnTop, title: APP_NAME, icon: iconPath('icon.png'),
    fullscreenable: false, maximizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false, spellcheck: false,
    },
  });
  win.setMenu(null);
  guardWindow(win, 'оверлей', offerSafeRestart);
  win.loadURL('app://ui/index.html');
  win.once('ready-to-show', () => { win.showInactive(); applyWindowState(); });
  const saveBounds = () => { if (win && !win.isDestroyed() && !win.isMinimized()) { if (settings.mini && settings.mini.on) settings.mini = { ...settings.mini, bounds: win.getBounds() }; else settings.bounds = win.getBounds(); saveSettingsSoon(); } };
  win.on('moved', saveBounds);
  win.on('resized', saveBounds);
  win.on('close', (e) => {
    if (!quitting) { saveBounds(); }
  });
  win.on('closed', () => { win = null; if (!quitting) app.quit(); });
  win.on('show', () => send('visible', true));
  win.on('hide', () => send('visible', false));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) e.preventDefault(); });
  if (process.env.HSR_DEVTOOLS) win.webContents.openDevTools({ mode: 'detach' });
}

function toggleVisible(force) {
  if (!win) return;
  const show = typeof force === 'boolean' ? force : !win.isVisible();
  hiddenByAuto = false;
  if (show) { win.showInactive(); win.setAlwaysOnTop(!!settings.alwaysOnTop, 'screen-saver'); win.moveTop(); }
  else win.hide();
  updateTray();
}

function setClickThrough(on) {
  settings.clickThrough = typeof on === 'boolean' ? on : !settings.clickThrough;
  saveSettingsSoon();
  applyWindowState();
  if (win && !win.isVisible()) toggleVisible(true);
}

function changeOpacity(delta) {
  const key = settings.clickThrough ? 'ctOpacity' : 'opacity';
  settings[key] = Math.round(Math.max(0.2, Math.min(1, settings[key] + delta)) * 100) / 100;
  saveSettingsSoon();
  applyWindowState();
  send('toast', { text: 'Прозрачность: ' + Math.round(settings[key] * 100) + '%' });
}

// ---------- подсказки у мини-карты (HUD): сундуки на мини-карте, стрелка, статус, карточка, радар ----------
// Прозрачное окно поверх мини-карты и справа от неё. Клики проходят сквозь него, в захват экрана оно не попадает.
let hudWin = null;
let hudWant = false;   // интерфейс просит показать (трекинг работает)
let hudLast = null;
// рисовать прямо на мини-карте можно, только если окно исключается из захвата экрана (Windows 10 2004+),
// иначе отслеживание увидело бы наши значки вместо мини-карты
function hudOnMinimap() {
  const h = settings.hud || {};
  if (h.dbgDx) return true;
  if (process.platform !== 'win32') return false;
  const b = Number(String(require('os').release()).split('.')[2]) || 0;
  return b >= 19041;
}
function hudLayout() {
  const h = settings.hud || {}, r = settings.radar || {};
  const c = settings.tracking && settings.tracking.calib;
  if (!c) return null;
  const d = trackDisplay(), B = d.bounds;
  const sc = Math.max(0.8, Math.min(1.6, h.size || 1));
  const cx = B.x + c.cx * B.width, cy = B.y + c.cy * B.height, rr = c.r * B.height;
  const mm = hudOnMinimap();
  const M = Math.round(rr * 0.12 + 10);
  const colW = Math.round(310 * sc);
  const radarS = r.enabled ? Math.round(Math.max(90, Math.min(300, r.size || 160))) : 0;
  let x = mm ? cx - rr - M : cx + rr + 10;
  let y = cy - rr - M;
  const colX0 = cx + rr + 14;
  let width = Math.round(colX0 - x + colW);
  let height = Math.round(Math.max(2 * rr + 2 * M, rr + M + 64 * sc + (radarS ? radarS + 10 : 0) + 250 * sc));
  const dbg = Math.round(h.dbgDx || 0);
  x = Math.round(Math.max(B.x, Math.min(B.x + B.width - width, x))) + dbg;
  y = Math.round(Math.max(B.y, Math.min(B.y + B.height - height, y)));
  return {
    bounds: { x, y, width, height },
    lay: { cx: cx - x + dbg, cy: cy - y, r: rr, mm, colX: colX0 - x + dbg, colY: Math.max(4, cy - rr - y), colW, sc, radarS },
  };
}
function ensureHud() {
  if (hudWin && !hudWin.isDestroyed()) return hudWin;
  const L = hudLayout();
  hudWin = new BrowserWindow({
    ...(L ? L.bounds : { x: 0, y: 0, width: 400, height: 300 }), frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, focusable: false, skipTaskbar: true, hasShadow: false,
    show: false, alwaysOnTop: true, title: 'HSR HUD',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  hudWin.setMenu(null);
  hudWin.setIgnoreMouseEvents(true);
  hudWin.setAlwaysOnTop(true, 'screen-saver');
  try { hudWin.setContentProtection(true); } catch (e) { /* ignore */ }
  guardWindow(hudWin, 'подсказки');
  hudWin.loadURL('app://ui/hud.html');
  hudWin.webContents.on('did-finish-load', () => sendHud());
  hudWin.on('closed', () => { hudWin = null; });
  return hudWin;
}
function hudOn() { const h = settings.hud || {}, r = settings.radar || {}; return !!(h.enabled || r.enabled); }
function sendHud() {
  if (!hudWin || hudWin.isDestroyed() || !hudLast) return;
  const L = hudLayout();
  hudWin.webContents.send('hud-data', { ...hudLast, lay: L && L.lay });
}
function updateHudVisibility() {
  const h = settings.hud || {};
  const L = hudLayout();
  const show = !!(hudOn() && hudWant && L && (!h.onlyGame || process.platform !== 'win32' || !win32.available() || gameFocused));
  if (!show) { if (hudWin && !hudWin.isDestroyed() && hudWin.isVisible()) hudWin.hide(); if (!hudOn() && hudWin && !hudWin.isDestroyed()) hudWin.close(); return; }
  const w = ensureHud();
  const b = L.bounds, cur = w.getBounds();
  if (b.x !== cur.x || b.y !== cur.y || b.width !== cur.width || b.height !== cur.height) { w.setBounds(b); sendHud(); }
  if (!w.isVisible()) { w.showInactive(); w.setAlwaysOnTop(true, 'screen-saver'); }
}
const updateRadarVisibility = updateHudVisibility;

// ---------- горячие клавиши ----------
function handleHotkey(action) {
  switch (action) {
    case 'toggleVisible': return toggleVisible();
    case 'toggleClickThrough': return setClickThrough();
    case 'opacityUp': return changeOpacity(+0.08);
    case 'opacityDown': return changeOpacity(-0.08);
    default:
      if (action === 'toggleCompact' || action === 'toggleMini' || action === 'detectMap' || action === 'markNearest' || action === 'openPortal' || action === 'scanRelic') { if (win && !win.isVisible()) toggleVisible(true); }
      send('hotkey', action);
  }
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  hotkeyErrors = {};
  for (const [action, acc] of Object.entries(settings.hotkeys || {})) {
    if (!acc) continue;
    try {
      const ok = globalShortcut.register(acc, () => handleHotkey(action));
      if (!ok) hotkeyErrors[action] = 'занято другой программой';
    } catch (e) {
      hotkeyErrors[action] = 'неверное сочетание';
    }
  }
  return hotkeyErrors;
}

// ---------- трей ----------
function updateTray() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: (win && win.isVisible()) ? L('Скрыть оверлей') : L('Показать оверлей'), click: () => toggleVisible() },
    { label: L('Клики сквозь окно (в игру)'), type: 'checkbox', checked: !!settings.clickThrough, click: () => setClickThrough() },
    { label: L('Поверх всех окон'), type: 'checkbox', checked: !!settings.alwaysOnTop, click: () => { settings.alwaysOnTop = !settings.alwaysOnTop; saveSettingsSoon(); applyWindowState(); } },
    { type: 'separator' },
    { label: L('Настройки'), click: () => { toggleVisible(true); if (settings.clickThrough) setClickThrough(false); send('hotkey', 'openSettings'); } },
    { label: L('Открыть лаунчер'), click: () => createLauncher() },
    { label: L('Сбросить положение окна'), click: () => { win && win.setBounds(defBounds()); setClickThrough(false); toggleVisible(true); } },
    { type: 'separator' },
    { label: `${APP_NAME} ${app.getVersion()} · автор: ${APP_AUTHOR}`, enabled: false },
    { label: L('Выход'), click: () => { quitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(APP_NAME + ' · автор: ' + APP_AUTHOR + (settings.clickThrough ? '\nКлики сквозь окно' : ''));
}

function createTray() {
  try {
    const img = nativeImage.createFromPath(iconPath(process.platform === 'win32' ? 'tray.png' : 'tray.png'));
    tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
    tray.on('click', () => toggleVisible());
    tray.on('double-click', () => { toggleVisible(true); if (settings.clickThrough) setClickThrough(false); });
    updateTray();
  } catch (e) { console.error('tray', e); }
}

// ---------- WinAPI: активное окно игры, клавиша взаимодействия ----------
let pollTimer = null;
let keyWasDown = false;
let lastGameRectKey = '';
function startPolling() {
  if (pollTimer || process.platform !== 'win32') return;
  if (!win32.available()) { console.warn('win32 helpers unavailable', win32.error()); return; }
  let tick = 0;
  pollTimer = setInterval(() => {
    tick++;
    const fg = win32.foreground();
    const isGame = win32.isGame(fg);
    const isSelf = fg && fg.pid === process.pid;
    // если пользователь кликнул по самому оверлею — считаем, что игра всё ещё «активна»
    const eff = isGame || (isSelf && gameFocused);
    if (eff !== gameFocused) {
      gameFocused = eff;
      send('game-focus', eff);
      updateRadarVisibility();
      if (isGame && win && win.isVisible() && settings.alwaysOnTop) { win.setAlwaysOnTop(true, 'screen-saver'); win.moveTop(); }
    }
    if (settings.autoHide && win && fg) {
      if (isGame || isSelf) {
        if (hiddenByAuto) { hiddenByAuto = false; win.showInactive(); win.setAlwaysOnTop(!!settings.alwaysOnTop, 'screen-saver'); }
      } else if (win.isVisible() && !(calibWin && !calibWin.isDestroyed())) {
        hiddenByAuto = true; win.hide();
      }
    }
    if (isGame && tick % 30 === 0) {
      const r = win32.clientRect(fg.hwnd);
      const k = r ? `${r.x},${r.y},${r.width},${r.height}` : '';
      if (k !== lastGameRectKey) { lastGameRectKey = k; send('game-rect', r); }
    }
    // клавиша взаимодействия: авто-отметка и вход во 2D-уровни при отслеживании
    if ((settings.autoMark && settings.autoMark.enabled) || (settings.tracking && settings.tracking.enabled)) {
      const vk = win32.keyToVk((settings.autoMark && settings.autoMark.key) || 'F');
      const down = isGame && win32.isKeyDown(vk);
      if (down && !keyWasDown) send('game-key', { key: (settings.autoMark && settings.autoMark.key) || 'F', t: Date.now() });
      keyWasDown = down;
    }
  }, 35);
}

// ---------- захват экрана ----------
function displayList() {
  const prim = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({
    id: String(d.id), index: i + 1, primary: d.id === prim, bounds: d.bounds, scaleFactor: d.scaleFactor,
    size: { width: Math.round(d.bounds.width * d.scaleFactor), height: Math.round(d.bounds.height * d.scaleFactor) },
    label: `Монитор ${i + 1}${d.id === prim ? ' (основной)' : ''} — ${Math.round(d.bounds.width * d.scaleFactor)}×${Math.round(d.bounds.height * d.scaleFactor)}`,
  }));
}

function trackDisplay() {
  const all = screen.getAllDisplays();
  const id = settings.tracking && settings.tracking.displayId;
  return all.find(d => String(d.id) === String(id)) || screen.getPrimaryDisplay();
}

async function sourceForDisplay(display, thumb) {
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: thumb || { width: 1, height: 1 } });
  return sources.find(s => String(s.display_id) === String(display.id)) || sources[0];
}

async function screenshot(displayId) {
  const d = screen.getAllDisplays().find(x => String(x.id) === String(displayId)) || trackDisplay();
  const size = { width: Math.round(d.bounds.width * d.scaleFactor), height: Math.round(d.bounds.height * d.scaleFactor) };
  const wasVisible = win && win.isVisible() && !settings.hideFromCapture;
  if (wasVisible) win.hide();
  await new Promise(r => setTimeout(r, wasVisible ? 250 : 30));
  try {
    const src = await sourceForDisplay(d, size);
    return { dataUrl: src ? src.thumbnail.toDataURL() : null, size, displayId: String(d.id) };
  } finally {
    if (wasVisible) win.showInactive();
  }
}

let calibShot = null;
async function openCalibration(displayId, delay) {
  const d = screen.getAllDisplays().find(x => String(x.id) === String(displayId)) || trackDisplay();
  if (calibWin && !calibWin.isDestroyed()) calibWin.close();
  if (delay) await new Promise(r => setTimeout(r, delay));
  calibShot = await screenshot(String(d.id));
  calibWin = new BrowserWindow({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
    frame: false, transparent: false, backgroundColor: '#000000', show: false, alwaysOnTop: true,
    skipTaskbar: true, resizable: false, movable: false, fullscreenable: false, title: L('Калибровка мини-карты'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  calibWin.setMenu(null);
  calibWin.setAlwaysOnTop(true, 'screen-saver');
  calibWin.setBounds({ x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height });
  guardWindow(calibWin, 'калибровка');
  calibWin.loadURL('app://ui/calib.html');
  calibWin.once('ready-to-show', () => { calibWin.show(); calibWin.focus(); });
  calibWin.on('closed', () => { calibWin = null; calibShot = null; });
}

// ---------- IPC ----------
function setupIpc() {
  ipcMain.handle('init', () => ({
    settings, progress, data: DATA, hotkeyErrors, zoom: loadBundled('minimap-zoom.json'),
    meta: {
      version: app.getVersion(), author: APP_AUTHOR, platform: process.platform, win32: process.platform === 'win32' && win32.available(),
      win32Error: win32.error(), userData: USER, gameFocused, hudMinimap: hudOnMinimap(),
    },
  }));
  ipcMain.handle('settings:set', (e, patch) => {
    const prevHot = JSON.stringify(settings.hotkeys);
    settings = deepMerge(settings, patch || {});
    if (patch && patch.hotkeys) settings.hotkeys = { ...settings.hotkeys, ...patch.hotkeys };
    for (const k of ['hiddenTypes', 'hiddenTiers', 'myFilter']) {
      if (patch && Object.prototype.hasOwnProperty.call(patch, k)) settings[k] = patch[k] || (k === 'myFilter' ? null : {});
    }
    saveSettingsSoon();
    if (JSON.stringify(settings.hotkeys) !== prevHot) registerHotkeys();
    applyWindowState();
    if (patch && (patch.radar || patch.tracking || patch.hud)) { updateHudVisibility(); sendHud(); }
    return { settings, hotkeyErrors };
  });
  ipcMain.handle('settings:resetHotkeys', () => { settings.hotkeys = { ...DEFAULTS.hotkeys }; saveSettingsSoon(); registerHotkeys(); return { settings, hotkeyErrors }; });
  ipcMain.handle('hotkeys:pause', (e, pause) => { if (pause) globalShortcut.unregisterAll(); else registerHotkeys(); return hotkeyErrors; });
  ipcMain.handle('progress:save', (e, p) => {
    if (!p || typeof p !== 'object') return true;
    const next = normProgress(p);
    // правку окна применяем относительно версии, которую окно видело; если её нет — только добавляем
    const base = p.rev == null ? progress : (+p.rev === progress.rev ? progress : progBases.get(+p.rev) || null);
    const merged = syncLib.applyEdit(progress, base, next, Date.now());
    commitProgress(merged, 'ui');
    dailyBackup();
    return syncLib.same(progress, next) ? { rev: progress.rev } : { rev: progress.rev, progress: { ...syncLib.content(progress), rev: progress.rev } };
  });
  ipcMain.handle('backup:list', () => listBackups());
  ipcMain.handle('backup:create', () => makeBackup('manual'));
  ipcMain.handle('backup:open', () => { fs.mkdirSync(BACKUPS, { recursive: true }); return shell.openPath(BACKUPS); });
  ipcMain.handle('backup:restore', (e, name) => {
    if (typeof name !== 'string' || !/^progress-[a-z0-9-]+\.json$/i.test(name)) return null;
    const file = path.join(BACKUPS, name);
    if (!fs.existsSync(file)) return null;
    const p = normProgress(readJson(file, null));
    makeBackup('before-restore');
    commitProgress(syncLib.applyEdit(progress, progress, p, Date.now()), 'restore');
    return { ...syncLib.content(progress), rev: progress.rev };
  });
  // 2.1: облачная синхронизация
  ipcMain.handle('sync:state', () => syncState());
  ipcMain.handle('sync:set', (e, on) => { settings.sync = { ...(settings.sync || {}), on: !!on }; saveSettingsSoon(); if (on) cloud.run(true); return syncState(); });
  ipcMain.handle('sync:now', async () => { await cloud.run(true); return syncState(); });
  ipcMain.handle('hud:update', (e, payload) => {
    hudWant = !!(payload && payload.visible);
    hudLast = payload || null;
    updateHudVisibility();
    if (hudWin && !hudWin.isDestroyed() && hudWin.isVisible()) sendHud();
    return true;
  });
  ipcMain.handle('win:action', (e, a) => {
    if (!win) return;
    if (a === 'minimize') win.minimize();
    else if (a === 'hide') toggleVisible(false);
    else if (a === 'quit') { quitting = true; app.quit(); }
    else if (a === 'clickThrough') setClickThrough();
    else if (a === 'focusGame') win.blur();
    else if (a === 'mini' || a === 'miniOff') {
      // мини-окно: маленькая карта в углу экрана (обычный размер запоминаем и возвращаем)
      const m = { on: false, bounds: null, ...(settings.mini || {}) };
      if (a === 'mini' && !m.on) {
        settings.bounds = win.getBounds();
        const wa = screen.getDisplayMatching(win.getBounds()).workArea;
        const w = Math.min(360, Math.round(wa.width * 0.24)), h = Math.min(360, Math.round(wa.height * 0.36));
        const nb = validBounds(m.bounds) ? m.bounds : { width: w, height: h, x: wa.x + wa.width - w - 12, y: wa.y + Math.round(wa.height * 0.3) };
        m.on = true; settings.mini = m; win.setBounds(nb);
      } else if (a === 'miniOff' && m.on) {
        m.bounds = win.getBounds(); m.on = false; settings.mini = m;
        if (validBounds(settings.bounds)) win.setBounds(settings.bounds);
      }
      saveSettingsSoon();
      return !!settings.mini.on;
    }
  });
  ipcMain.handle('marker:tips', (e, a) => markerTips(a && a.type, a && a.id));
  ipcMain.handle('data:refresh', async (e, force) => {
    const r = await refreshData(!!force);
    return { ...r, data: DATA };
  });
  ipcMain.handle('capture:displays', () => displayList());
  ipcMain.handle('capture:screenshot', (e, displayId) => screenshot(displayId));
  ipcMain.handle('capture:prepare', (e, displayId) => {
    if (displayId) { settings.tracking.displayId = String(displayId); saveSettingsSoon(); }
    const d = trackDisplay();
    return { displayId: String(d.id), size: { width: Math.round(d.bounds.width * d.scaleFactor), height: Math.round(d.bounds.height * d.scaleFactor) } };
  });
  ipcMain.handle('calib:open', async (e, opts) => {
    const o = opts || {};
    if (o.displayId) { settings.tracking.displayId = String(o.displayId); saveSettingsSoon(); }
    await openCalibration(o.displayId || (settings.tracking && settings.tracking.displayId), o.delay || 0);
    return true;
  });
  ipcMain.handle('calib:done', (e, res) => {
    if (res && res.calib) {
      const prev = settings.tracking.calib;
      settings.tracking.calib = res.calib;
      settings.tracking.displayId = String(res.displayId);
      // масштаб k нормирован на радиус круга: при другом радиусе пересчитываем выученные значения
      const f = prev && prev.r > 0 && res.calib.r > 0 ? prev.r / res.calib.r : 1;
      if (Math.abs(f - 1) > 0.005 && f > 0.5 && f < 2) {
        if (settings.tracking.scale) settings.tracking.scale *= f;
        const ms = settings.tracking.mapScales || {};
        for (const k of Object.keys(ms)) if (ms[k] > 0) ms[k] = +(ms[k] * f).toFixed(6);
        if (settings.tracking.userF > 0) settings.tracking.userF = +(settings.tracking.userF * f).toFixed(4);
      }
      saveSettings();
      send('settings-changed', settings);
      send('toast', { text: 'Мини-карта откалибрована' });
      updateRadarVisibility();
    }
    if (calibWin && !calibWin.isDestroyed()) calibWin.close();
    return true;
  });
  ipcMain.handle('calib:get', () => ({ calib: settings.tracking.calib, shot: calibShot }));
  ipcMain.handle('file:export', async (e, { text, name, kind }) => {
    const csv = kind === 'csv';
    const r = await dialog.showSaveDialog(win, { defaultPath: name || (csv ? 'hsr-progress.csv' : 'hsr-progress.json'), filters: [csv ? { name: 'CSV (Excel)', extensions: ['csv'] } : { name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return false;
    fs.writeFileSync(r.filePath, (csv ? '\uFEFF' : '') + text, 'utf8');
    return r.filePath;
  });
  ipcMain.handle('file:import', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'JSON / TXT', extensions: ['json', 'txt'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    return fs.readFileSync(r.filePaths[0], 'utf8');
  });
  ipcMain.handle('clipboard:write', (e, text) => { clipboard.writeText(String(text || '')); return true; });
  ipcMain.handle('clipboard:read', () => clipboard.readText());
  ipcMain.handle('shell:open', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return true; });
  ipcMain.handle('shell:openUserData', () => shell.openPath(USER));
  ipcMain.handle('diag:save', async (e, d) => {
    if (!d || !Array.isArray(d.frames)) return { ok: false };
    const st = new Date(), stamp = `${dayStamp(st)}_${pad2(st.getHours())}-${pad2(st.getMinutes())}-${pad2(st.getSeconds())}`;
    const dir = path.join(USER, 'diagnostics', stamp);
    fs.mkdirSync(dir, { recursive: true });
    d.frames.slice(0, 60).forEach((ab, i) => { try { fs.writeFileSync(path.join(dir, `frame_${String(i).padStart(2, '0')}.png`), Buffer.from(ab)); } catch (err) { /* ignore */ } });
    const info = { app: APP_NAME, version: app.getVersion(), author: APP_AUTHOR, when: st.toISOString(), tracking: settings.tracking, display: (() => { try { const ds = screen.getAllDisplays().map(x => ({ id: x.id, size: x.size, scale: x.scaleFactor })); return ds; } catch (err) { return null; } })(), ...(d.info || {}) };
    fs.writeFileSync(path.join(dir, 'info.json'), JSON.stringify(info, null, 2));
    shell.openPath(dir);
    return { ok: true, dir };
  });
  ipcMain.handle('admin:relaunch', () => {
    if (process.platform !== 'win32') return false;
    const { spawn } = require('child_process');
    const exe = process.execPath;
    const args = app.isPackaged ? [] : [app.getAppPath()];
    const argList = args.length ? ` -ArgumentList '${args.map(a => '"' + a.replace(/'/g, "''") + '"').join(',')}'` : '';
    app.releaseSingleInstanceLock();
    const ps = spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', `try { Start-Process -FilePath '${exe.replace(/'/g, "''")}'${argList} -Verb RunAs -ErrorAction Stop; exit 0 } catch { exit 1 }`], { stdio: 'ignore', windowsHide: true });
    ps.on('exit', (code) => {
      if (code === 0) { quitting = true; app.quit(); }
      else { app.requestSingleInstanceLock(); send('toast', { text: 'Запуск от имени администратора отменён', kind: 'bad' }); }
    });
    ps.on('error', () => { app.requestSingleInstanceLock(); });
    return true;
  });
}

// ---------- лаунчер: окно запуска, загрузка карт, запуск игры, удаление ----------
const EXE_DIR = path.dirname(process.execPath);
const UNINSTALLER = path.join(EXE_DIR, 'Uninstall.exe');
function isInstalled() { return app.isPackaged && fs.existsSync(UNINSTALLER); }

function cdnRel(url) { return String(url || '').replace(/^https:\/\/game-cdn\.appsample\.com\//, ''); }
// все файлы, нужные оверлею без интернета: изображения этажей всех карт + иконки меток
function prefetchList() {
  const maps = [], icons = [], subs = [];
  const seen = new Set();
  let subEst = 0;
  for (const mp of (DATA && DATA.maps && DATA.maps.maps) || []) for (const o of mp.overlays || []) {
    if (mp.sub) { const h = hoyoRel(o.img); if (h && !seen.has(h)) { seen.add(h); subs.push(h); subEst += o.bytes || 1200000; } continue; }
    const rel = cdnRel(o.img); if (/^sr\//.test(rel) && !seen.has(rel)) { seen.add(rel); maps.push(rel); }
  }
  for (const t of Object.values((DATA && DATA.portals && DATA.portals.types) || {})) { const h = hoyoRel(t.icon); if (h && !seen.has(h)) { seen.add(h); icons.push('hoyo:' + h); } }
  try {
    const h = DATA.markers.headers, it = h.indexOf('type');
    const types = new Set();
    for (const r of DATA.markers.data) if (r[it]) types.add(String(r[it]));
    for (const t of types) if (/^[\w-]+$/.test(t)) for (const n of [t, t + '-pin']) { const rel = 'sr/markers-v3/' + n + '.png'; if (!seen.has(rel)) { seen.add(rel); icons.push(rel); } }
  } catch (e) { /* ignore */ }
  return { maps, icons, subs, subEst };
}
const cacheFile = (rel) => rel.startsWith('hoyo:') ? path.join(CACHE, 'hoyo', rel.slice(5)) : path.join(CACHE, 'cdn', rel);
const isMissing = (rel) => rel.startsWith('hoyo:') ? missing.has('h:' + rel.slice(5)) : missing.has(rel);
function cacheSummary() {
  const { maps, icons, subs, subEst } = prefetchList();
  let have = 0, bytes = 0, iconsHave = 0, subHave = 0, subBytes = 0;
  for (const rel of maps) { try { const st = fs.statSync(path.join(CACHE, 'cdn', rel)); have++; bytes += st.size; } catch (e) { /* нет */ } }
  for (const rel of icons) if (fs.existsSync(cacheFile(rel)) || isMissing(rel)) iconsHave++;
  for (const rel of subs) { try { const st = fs.statSync(path.join(CACHE, 'hoyo', rel)); subHave++; subBytes += st.size; } catch (e) { /* нет */ } }
  const est = have ? Math.round(bytes / have * maps.length) : 60 * 1024 * 1024;
  const withSubs = !!settings.launcher.subMaps;
  const subsDone = subHave >= subs.length;
  return {
    total: maps.length, have, bytes, est, icons: icons.length, iconsHave, running: prefetch.running, paused: prefetch.paused, failed: prefetch.failed,
    subTotal: subs.length, subHave, subBytes, subEst, subMaps: withSubs, subsDone,
    mapsDone: have >= maps.length, complete: have >= maps.length && iconsHave >= icons.length && (!withSubs || subsDone),
  };
}
const prefetch = {
  running: false, paused: false, failed: 0, lastSent: 0,
  async start() {
    if (this.running) return;
    this.running = true; this.paused = false; this.failed = 0;
    sendL('launcher-cache', cacheSummary());
    const { maps, icons, subs } = prefetchList();
    const extra = settings.launcher.subMaps ? subs.map(r => 'hoyo:' + r) : [];
    const queue = [...maps, ...icons, ...extra].filter(rel => !fs.existsSync(cacheFile(rel)) && !isMissing(rel));
    const worker = async () => {
      while (queue.length && !this.paused) {
        const rel = queue.shift();
        try { if (rel.startsWith('hoyo:')) await hoyoFetch(rel.slice(5)); else await cdnFetch(rel); }
        catch (e) { if (!(e && e.status === 404) && (rel.includes('/map/') || extra.includes(rel))) this.failed++; }
        const now = Date.now();
        if (now - this.lastSent > 400) { this.lastSent = now; sendL('launcher-cache', cacheSummary()); }
      }
    };
    try { await Promise.all([worker(), worker(), worker(), worker()]); } finally {
      this.running = false;
      sendL('launcher-cache', cacheSummary());
    }
  },
  pause() { this.paused = true; },
};

function dataSummary() {
  const all = (DATA && DATA.maps && DATA.maps.maps) || [];
  const maps = all.filter(m => !m.sub);
  const worlds = new Set(maps.map(m => m.wid));
  let markers = 0, chests = 0, subChests = 0;
  const subIds = new Set(all.filter(m => m.sub).map(m => m.mid));
  try {
    markers = DATA.markers.data.length;
    const it = DATA.markers.headers.indexOf('type'), im = DATA.markers.headers.indexOf('mid');
    for (const r of DATA.markers.data) if (r[it] === 'o17') { chests++; if (subIds.has(r[im])) subChests++; }
  } catch (e) { /* ignore */ }
  const jumps = all.filter(m => m.sub && m.sub.kind === 'jump').length;
  return { maps: maps.length, subs: subIds.size, jumps, worlds: worlds.size, markers, chests, subChests, checkedAt: settings.dataCheckedAt || 0, markersTime: (DATA && DATA.markers && DATA.markers.time) || 0 };
}
// сколько сундуков уже собрано (для лаунчера)
function progressSummary() {
  let chests = 0, chestsFound = 0, found = 0;
  try {
    const h = DATA.markers.headers, ii = h.indexOf('id'), it = h.indexOf('type');
    const f = progress.found || {};
    found = Object.keys(f).length;
    for (const r of DATA.markers.data) if (r[it] === 'o17') { chests++; if (f[r[ii]]) chestsFound++; }
  } catch (e) { /* ignore */ }
  return { chests, chestsFound, found };
}

// поиск установленной игры: реестр HoYoPlay/старого лаунчера + типичные папки на дисках C–H
function regQuery(args) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve('');
    require('child_process').execFile('reg.exe', args, { windowsHide: true, timeout: 4000, encoding: 'utf8' }, (err, out) => resolve(err ? '' : String(out || '')));
  });
}
function regValues(out, name) {
  const res = [];
  for (const line of out.split(/\r?\n/)) { const m = line.match(new RegExp('^\\s*' + name + '\\s+REG_(?:EXPAND_)?SZ\\s+(.+?)\\s*$', 'i')); if (m) res.push(m[1]); }
  return res;
}
async function detectGame() {
  const found = [];
  const add = (p, kind) => { try { if (p && fs.existsSync(p) && !found.some(f => f.path.toLowerCase() === p.toLowerCase())) found.push({ path: p, kind }); } catch (e) { /* ignore */ } };
  if (process.platform === 'win32') {
    for (const key of ['HKCU\\Software\\Cognosphere\\HYP', 'HKCU\\Software\\miHoYo\\HYP']) {
      const out = await regQuery(['query', key, '/s', '/v', 'GameInstallPath']);
      for (const v of regValues(out, 'GameInstallPath')) add(path.join(v, 'StarRail.exe'), 'game');
    }
    for (const key of ['HYP_1_0_global', 'HYP_1_1_global', 'HYP_1_1_cn', 'HYP_1_0_cn', 'Star Rail', 'Honkai: Star Rail']) {
      for (const hive of ['HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\', 'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\']) {
        const out = await regQuery(['query', hive + key, '/v', 'InstallPath']);
        for (const v of regValues(out, 'InstallPath')) { add(path.join(v, 'games', 'Star Rail Games', 'StarRail.exe'), 'game'); add(path.join(v, 'Games', 'StarRail.exe'), 'game'); add(path.join(v, 'launcher.exe'), 'launcher'); }
      }
    }
    for (const d of 'CDEFGH') {
      const r = d + ':\\';
      for (const base of [r + 'Program Files', r + 'Program Files (x86)', r + 'Games', r]) {
        add(path.join(base, 'HoYoPlay', 'games', 'Star Rail Games', 'StarRail.exe'), 'game');
        add(path.join(base, 'Star Rail Games', 'StarRail.exe'), 'game');
        add(path.join(base, 'Star Rail', 'Games', 'StarRail.exe'), 'game');
        add(path.join(base, 'Star Rail', 'Game', 'StarRail.exe'), 'game');
        add(path.join(base, 'Epic Games', 'HonkaiStarRail', 'Games', 'StarRail.exe'), 'game');
        add(path.join(base, 'Epic Games', 'HonkaiStarRail', 'StarRail.exe'), 'game');
        add(path.join(base, 'HoYoPlay', 'launcher.exe'), 'launcher');
        add(path.join(base, 'Star Rail', 'launcher.exe'), 'launcher');
      }
    }
  }
  found.sort((a, b) => (a.kind === 'game' ? 0 : 1) - (b.kind === 'game' ? 0 : 1));
  return found;
}
async function gameInfo(detect) {
  const p = settings.launcher.gamePath;
  if (p && fs.existsSync(p)) return { path: p, kind: /launcher\.exe$/i.test(p) ? 'launcher' : 'game', manual: true };
  if (!detect) return null;
  const f = await detectGame();
  return f[0] || null;
}
async function launchGame() {
  const g = await gameInfo(true);
  if (!g) return { ok: false, reason: 'notfound' };
  const err = await shell.openPath(g.path); // ShellExecute: Windows сам запросит права администратора, если игре они нужны
  return err ? { ok: false, reason: 'error', error: err, path: g.path } : { ok: true, path: g.path, kind: g.kind };
}

function launcherSize() {
  const wa = screen.getPrimaryDisplay().workAreaSize;
  const b = settings.launcher && settings.launcher.size;
  // маленький экран (1366×768 со 125–150%) — окно не больше рабочей области
  const minW = Math.min(980, wa.width - 16), minH = Math.min(640, wa.height - 16);
  const w = Math.min(wa.width - 24, Math.max(980, (b && b.width) || 1180)), h = Math.min(wa.height - 24, Math.max(640, (b && b.height) || 760));
  return { width: Math.max(minW, w), height: Math.max(minH, h), minWidth: minW, minHeight: minH };
}
function createLauncher() {
  if (launcherWin && !launcherWin.isDestroyed()) { if (launcherWin.isMinimized()) launcherWin.restore(); launcherWin.show(); launcherWin.focus(); return; }
  const th = settings.launcher && settings.launcher.light ? '#e9e4fb' : '#1a1140';
  launcherWin = new BrowserWindow({
    ...launcherSize(), center: true,
    frame: false, backgroundColor: th, show: false, title: APP_NAME, icon: iconPath('icon.png'),
    maximizable: true, fullscreenable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  launcherWin.setMenu(null);
  guardWindow(launcherWin, 'лаунчер', offerSafeRestart);
  launcherWin.loadURL('app://ui/launcher.html');
  launcherWin.once('ready-to-show', () => { launcherWin.show(); launcherWin.focus(); });
  launcherWin.on('resized', () => { if (launcherWin && !launcherWin.isMaximized()) { const [width, height] = launcherWin.getSize(); settings.launcher.size = { width, height }; saveSettingsSoon(); } });
  launcherWin.on('closed', () => { launcherWin = null; if (!overlayStarted && !quitting) { quitting = true; app.quit(); } });
  launcherWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  launcherWin.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) e.preventDefault(); });
  if (process.env.HSR_DEVTOOLS) launcherWin.webContents.openDevTools({ mode: 'detach' });
}

function startOverlay() {
  if (!license.ok()) { createLauncher(); sendL('license', { required: true }); return false; } // без ключа — только лаунчер с активацией
  if (overlayStarted) { if (win) { toggleVisible(true); if (settings.clickThrough) setClickThrough(false); } return; }
  overlayStarted = true;
  createWindow();
  createTray();
  registerHotkeys();
  startPolling();
}

function safeDataDir(p) {
  const n = path.resolve(p);
  const base = path.basename(n).toLowerCase();
  return (base === APP_NAME.toLowerCase() || base === 'userdata') && n.split(path.sep).length >= 3;
}
async function uninstallFlow(parent) {
  const { spawn } = require('child_process');
  if (isInstalled()) {
    const r = await dialog.showMessageBox(parent, {
      type: 'question', title: L('Удаление ') + APP_NAME, noLink: true, defaultId: 0, cancelId: 2,
      message: L('Удалить ') + APP_NAME + L(' с компьютера?'),
      detail: L('«Только программа» — удаляются файлы программы, ярлыки и запись в «Приложениях»; отметки найденного и настройки остаются для повторной установки.\n\n«Полностью» — дополнительно стираются прогресс, заметки, свои метки, резервные копии, настройки и скачанные карты.\n\nСовет: перед полным удалением можно сохранить прогресс в файл (Настройки → Данные → Экспорт).'),
      buttons: [L('Удалить только программу'), L('Удалить полностью'), L('Отмена')],
    });
    if (r.response === 2) return { ok: false };
    try {
      spawn(UNINSTALLER, r.response === 1 ? ['/DATA'] : [], { detached: true, stdio: 'ignore', cwd: EXE_DIR }).unref();
    } catch (e) { return { ok: false, error: String(e.message || e) }; }
    quitting = true; setTimeout(() => app.quit(), 250);
    return { ok: true };
  }
  const r = await dialog.showMessageBox(parent, {
    type: 'info', title: L('Удаление ') + APP_NAME, noLink: true, defaultId: 2, cancelId: 2,
    message: L('Это переносная версия (из zip-архива)'),
    detail: L('Её не нужно удалять через «Приложения»: закройте программу и удалите папку с ней.\n\nДанные программы (прогресс, настройки, скачанные карты) хранятся отдельно:\n') + USER + '\n\nИх можно стереть сейчас — программа закроется. Для обычной установки с ярлыками и удалением используйте HSR-Chest-Overlay-Setup.exe.',
    buttons: [L('Стереть данные и выйти'), L('Открыть папку программы'), L('Отмена')],
  });
  if (r.response === 1) { shell.openPath(EXE_DIR); return { ok: false }; }
  if (r.response !== 0) return { ok: false };
  const c = await dialog.showMessageBox(parent, { type: 'warning', title: L('Стереть данные'), noLink: true, defaultId: 1, cancelId: 1, message: L('Стереть все данные программы?'), detail: L('Отметки найденного, заметки, свои метки, резервные копии и настройки будут удалены без возможности восстановления.'), buttons: [L('Стереть'), L('Отмена')] });
  if (c.response !== 0) return { ok: false };
  if (process.platform === 'win32' && safeDataDir(USER)) {
    spawn('cmd.exe', ['/d', '/c', `ping -n 3 127.0.0.1 >nul & rmdir /s /q "${USER}"`], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref();
  }
  quitting = true; setTimeout(() => app.quit(), 250);
  return { ok: true };
}

function setupLauncherIpc() {
  // после обновления в один клик установщик запускает программу с --updated — показываем это один раз
  let updShown = false;
  const justUpdated = () => { if (updShown || !process.argv.includes('--updated')) return false; updShown = true; return true; };
  ipcMain.handle('launcher:info', async () => ({
    version: app.getVersion(), author: APP_AUTHOR, name: APP_NAME, updated: justUpdated(),
    installed: isInstalled(), packaged: app.isPackaged, portable: USER.toLowerCase().startsWith(EXE_DIR.toLowerCase()),
    exeDir: EXE_DIR, userDir: USER, platform: process.platform,
    data: dataSummary(), cache: cacheSummary(), progress: progressSummary(),
    hotkeys: settings.hotkeys, markKey: (settings.autoMark && settings.autoMark.key) || 'F',
    tracking: { calibrated: !!(settings.tracking && settings.tracking.calib), scale: settings.tracking && settings.tracking.scale, enabled: !!(settings.tracking && settings.tracking.enabled) },
    launcher: settings.launcher, theme: settings.theme, overlay: overlayStarted, notify: { ...DEFAULTS.notify, maps: true, ...(settings.notify || {}) }, lite: !!settings.lite, liteAuto: !!settings.liteAuto, safeGpu: !!settings.safeGpu, lang: settings.lang || 'auto', uiLang: uiLang(),
    game: await gameInfo(false),
  }));
  ipcMain.handle('launcher:set', (e, patch) => {
    if (patch && typeof patch === 'object') {
      const L = settings.launcher;
      if ('skip' in patch) L.skip = !!patch.skip;
      if ('autoDownload' in patch) L.autoDownload = !!patch.autoDownload;
      if ('withGame' in patch) L.withGame = !!patch.withGame;
      if ('gamePath' in patch) L.gamePath = typeof patch.gamePath === 'string' ? patch.gamePath : '';
      if ('subMaps' in patch) L.subMaps = !!patch.subMaps;
      if ('light' in patch) L.light = !!patch.light;
      if ('lite' in patch) { settings.lite = !!patch.lite; settings.liteAuto = false; }
      if (patch.notify && typeof patch.notify === 'object') { const n = settings.notify = { ...(settings.notify || {}) }; for (const k of ['energy', 'weekly', 'promo', 'events', 'expiry', 'maps']) if (k in patch.notify) n[k] = !!patch.notify[k]; if ('energyAt' in patch.notify) n.energyAt = Math.max(60, Math.min(300, +patch.notify.energyAt || 230)); }
      if ('lang' in patch && ['auto', 'ru', 'en'].includes(patch.lang) && patch.lang !== settings.lang) {
        settings.lang = patch.lang;
        // остальные окна перезагружаются с новым языком, лаунчер перезагрузит себя сам
        for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed() && w.webContents !== e.sender) w.webContents.reload();
        try { updateTray(); } catch (er) { /* */ }
      }
      saveSettingsSoon();
      send('settings-changed', settings);
    }
    return settings.launcher;
  });
  ipcMain.handle('launcher:prefetch', (e, on) => { if (on) prefetch.start(); else prefetch.pause(); return cacheSummary(); });
  ipcMain.handle('launcher:cache', () => cacheSummary());
  ipcMain.handle('launcher:progress', () => progressSummary());
  ipcMain.handle('launcher:checkData', async () => {
    const r = await refreshData(true);
    if (r.updated && r.updated.length) send('data-updated', DATA, { updated: r.updated, newMaps: r.newMaps || [] });
    if (settings.launcher.autoDownload) setTimeout(() => prefetch.start(), 500);
    return { ok: r.ok, updated: r.updated || [], newMaps: (r.newMaps || []).length, errors: r.errors || [], data: dataSummary() };
  });
  ipcMain.handle('launcher:detectGame', async () => ({ found: await detectGame(), current: await gameInfo(false) }));
  ipcMain.handle('launcher:pickGame', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: L('Где установлена игра? Выберите StarRail.exe или launcher.exe'), properties: ['openFile'],
      filters: [{ name: L('Программа'), extensions: ['exe'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    settings.launcher.gamePath = r.filePaths[0]; saveSettingsSoon();
    return gameInfo(false);
  });
  ipcMain.handle('launcher:start', async (e, opts) => {
    if (!license.ok()) { sendL('license', license.state()); return { ok: false, license: true }; }
    let game = null;
    if (opts && opts.game) { game = await launchGame(); if (!game.ok) return { ok: false, game }; }
    startOverlay();
    setTimeout(() => { if (launcherWin && !launcherWin.isDestroyed()) launcherWin.close(); }, 350);
    return { ok: true, game };
  });
  ipcMain.handle('launcher:open', (e, what) => {
    if (what === 'app') return shell.openPath(EXE_DIR);
    if (what === 'data') { fs.mkdirSync(USER, { recursive: true }); return shell.openPath(USER); }
    if (what === 'readme') { const f = path.join(EXE_DIR, 'README.txt'); if (fs.existsSync(f)) return shell.openPath(f); return 'nofile'; }
    return 'bad';
  });
  ipcMain.handle('launcher:uninstall', (e) => uninstallFlow(BrowserWindow.fromWebContents(e.sender)));
  ipcMain.handle('launcher:win', (e, a) => {
    const w = BrowserWindow.fromWebContents(e.sender); if (!w) return;
    if (a === 'min') w.minimize(); else if (a === 'close') w.close(); else if (a === 'max') { if (w.isMaximized()) w.unmaximize(); else w.maximize(); }
  });
  ipcMain.handle('launcher:show', () => { createLauncher(); return true; });
  // активация
  ipcMain.handle('license:state', () => license.state());
  ipcMain.handle('license:activate', async (e, key) => { const r = await license.activate(key); sendL('license', r.state); return r; });
  ipcMain.handle('license:sync', async () => { await license.sync(true).catch(() => {}); const st = license.state(); sendL('license', st); return st; });
  ipcMain.handle('license:remove', () => { const st = license.removeKey(); sendL('license', st); return st; });
  setupExtraIpc();
  // 2.1: просьба оставить отзыв — один раз, через 3+ дня пользования и 30+ отметок
  ipcMain.handle('review:state', () => {
    const r = settings.review || {}, now = Date.now();
    if (r.done || !license.ok()) return { show: false };
    if (!r.since) { settings.review = { ...r, since: now }; saveSettingsSoon(); return { show: false }; }
    const marks = Object.keys(progress.found || {}).length;
    return { show: now - r.since > 3 * 864e5 && marks >= 30 && (!r.later || now - r.later > 10 * 864e5), marks };
  });
  ipcMain.handle('review:set', (e, a) => {
    const r = settings.review = { ...(settings.review || {}) };
    if (a === 'open') { r.done = true; shell.openExternal(uiLang() === 'en' ? 'https://funpay.com/en/orders/' : 'https://funpay.com/orders/'); }
    else if (a === 'never') r.done = true;
    else r.later = Date.now();
    saveSettingsSoon(); return true;
  });
  ipcMain.handle('license:buy', (e, i, j) => { const s = license.shops()[i | 0]; if (!s) return false; const p = j != null && s.plans[j | 0]; shell.openExternal(p ? p.url : s.url); return true; });
}

// ---------- 2.0: прыжки, прокачка, «Сегодня», отчёт о проблеме ----------
function setupExtraIpc() {
  const gameExes = async () => { const l = [settings.launcher.gamePath]; try { l.push(...(await detectGame()).map((f) => f.path)); } catch (e) { /* */ } return l.filter(Boolean); };
  ipcMain.handle('warps:state', () => warps.state());
  ipcMain.handle('warps:update', async (e, opts) => {
    const r = await warps.update({ url: opts && opts.url, gameExes: await gameExes(), lang: uiLang() }, (p) => { try { e.sender.send('warps-progress', p); } catch (err) { /* */ } });
    if (!r.ok) report.log('warn', 'warps', 'обновление: ' + r.error);
    return { ...r, state: warps.state() };
  });
  ipcMain.handle('warps:pick', (e, uid) => warps.pick(String(uid)));
  ipcMain.handle('warps:remove', (e, uid) => warps.remove(String(uid)));
  ipcMain.handle('warps:history', (e, uid) => warps.history(uid ? String(uid) : ''));
  ipcMain.handle('warps:rename', (e, a) => warps.rename(String((a && a.uid) || ''), a && a.name));
  ipcMain.handle('warps:export', async (e) => {
    const j = warps.exportUigf(null, app.getVersion()); if (!j) return { ok: false };
    const r = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), { defaultPath: path.join(app.getPath('documents'), `HSR прыжки ${j.hkrpg[0].uid}.json`), filters: [{ name: 'UIGF JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(r.filePath, JSON.stringify(j, null, 1)); return { ok: true, file: r.filePath };
  });
  ipcMain.handle('warps:import', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile'], filters: [{ name: 'JSON (UIGF / SRGF)', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    try { const res = warps.importJson(JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8').replace(/^\uFEFF/, ''))); return { ...res, state: warps.state() }; } catch (err) { return { ok: false, error: 'file' }; }
  });
  ipcMain.handle('plan:data', async () => { try { return { ok: true, data: await planner.data(uiLang()) }; } catch (err) { report.log('warn', 'planner', String(err && err.message || err)); return { ok: false, error: 'net' }; } });
  ipcMain.handle('today:get', () => today.get());
  ipcMain.handle('today:set', (e, patch) => today.set(patch));
  ipcMain.handle('today:codes', async () => { try { return await today.codes(hsr.appJson()); } catch (err) { return []; } });
  ipcMain.handle('today:calendar', async (e, force) => { try { return await today.calendar(uiLang(), !!force); } catch (err) { return null; } });
  ipcMain.handle('notify:test', () => notify.show(L('Уведомления включены'), L('Так будут выглядеть напоминания HSR Chest Overlay'), 'home'));
  ipcMain.handle('report:save', (e, text) => {
    const st = license.state();
    const safe = JSON.parse(JSON.stringify(settings)); delete safe.bounds; delete safe.views; if (safe.launcher) delete safe.launcher.size;
    const f = report.write(app.getPath('desktop'), {
      text, settings: safe,
      app: { version: app.getVersion(), packaged: app.isPackaged, user: USER, overlay: overlayStarted, lang: uiLang(), license: { ok: st.ok, mode: st.mode, kind: st.kind || '', id: st.id || '', error: st.keyError || '' }, hsr: (() => { try { const h = hsr.appJson(); return h ? { appJson: h.version } : null; } catch (err) { return null; } })() },
    });
    shell.showItemInFolder(f);
    return { ok: true, file: f };
  });
}

// ---------- старт ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  // возможно, это перезапуск от имени администратора — подождём старый процесс
  setTimeout(() => {
    if (!app.requestSingleInstanceLock()) app.quit();
    else start();
  }, 1800);
} else {
  app.whenReady().then(start);
}
const ARGV = process.argv.slice(1);
if (ARGV.includes('--quit') && gotLock) { app.exit(0); }
app.on('second-instance', (e, argv) => {
  argv = argv || [];
  if (argv.includes('--quit')) { quitting = true; app.quit(); return; } // установщик/удаление просят закрыться
  if (!started) return;
  if (argv.includes('--launcher')) { createLauncher(); return; }
  if (overlayStarted || argv.includes('--overlay')) { startOverlay(); return; }
  createLauncher();
});

let started = false;
async function start() {
  if (started) return; started = true;
  report.init(USER);
  app.on('web-contents-created', (ev, wc) => report.watch(wc, 'окно'));
  await app.whenReady();
  report.log('info', 'main', `запуск ${app.getVersion()} ${process.platform} ${ARGV.filter((a) => a.startsWith('--')).join(' ')}`);
  if (ARGV.includes('--quit')) { app.exit(0); return; }
  Menu.setApplicationMenu(null);
  DATA = loadData();
  setupProtocol();
  setupIpc();
  setupLauncherIpc();
  hsr.setup(ipcMain, { user: USER, notify: (ch, d) => { send(ch, d); sendL(ch, d); if (ch === 'hsr-updated') sendL('license', license.state()); } });
  license.setup({ user: USER, appDir: __dirname, remote: () => hsr.appJson(), version: app.getVersion(), fetch: (u, o) => net.fetch(u, o) });
  warps.init(USER, { fetch: (u, o) => net.fetch(u, o), testHosts: !!process.env.HSRO_TEST_WARPS });
  planner.init(CACHE, { fetch: (u, o) => net.fetch(u, o) });
  today.init(USER, CACHE, { fetch: (u, o) => net.fetch(u, o) });
  notify.init({ settings: () => settings, today, license, L, lang: uiLang, appJson: () => hsr.appJson(), icon: iconPath('icon.png'),
    onClick: (page) => { createLauncher(); setTimeout(() => sendL('notify-open', page), 900); } });
  // ключ подтверждается сервером привязки (если автор его включил) — при запуске и раз в 6 часов
  const lsync = () => license.sync().then((ch) => { if (ch) sendL('license', license.state()); }).catch(() => {});
  setTimeout(lsync, 12000); setInterval(lsync, 6 * 3600e3);
  // срок ключа закончился, пока программа открыта — оверлей закрывается, открывается лаунчер с «Активацией»
  setInterval(() => {
    if (!overlayStarted || quitting || license.ok()) return;
    try { saveSettings(); } catch (e) { /* */ }
    try { app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--hidden' && a !== '--overlay').concat('--launcher') }); } catch (e) { /* */ }
    quitting = true; app.exit(0);
  }, 5 * 60e3);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['media', 'display-capture', 'clipboard-sanitized-write', 'clipboard-read'].includes(perm)));
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      const src = await sourceForDisplay(trackDisplay());
      callback(src ? { video: src } : {});
    } catch (e) { callback({}); }
  });
  // процесс видеокарты падает — после двух падений следующий запуск без аппаратного ускорения
  let gpuCrashes = 0;
  app.on('child-process-gone', (e, d) => {
    if (!d || d.reason === 'clean-exit') return;
    report.log('warn', 'main', `процесс ${d.type} завершился: ${d.reason}`);
    if (d.type === 'GPU' && ++gpuCrashes >= 2 && !settings.safeGpu) { settings.safeGpu = true; saveSettings(); report.log('warn', 'main', 'следующий запуск — без ускорения видеокарты'); }
  });
  // сбой в прошлый раз (окно/программа упали) — отчёт (если игрок согласен)
  { const lc = readJson(path.join(USER, 'last-crash.json'), null); if (lc && lc.at && Date.now() - lc.at < 7 * 864e5) { crashPending = lc; setTimeout(sendCrash, 15000); } }
  ipcMain.handle('crash:answer', (e, a) => {
    if (a === 'always') settings.crashReports = true; else if (a === 'never') settings.crashReports = false;
    saveSettingsSoon();
    if (a === 'once' || a === 'always') { const keep = settings.crashReports; settings.crashReports = true; sendCrash().finally(() => { if (a === 'once') settings.crashReports = keep === true ? true : null; }); }
    else { crashPending = null; try { fs.unlinkSync(path.join(USER, 'last-crash.json')); } catch (er) { /* */ } }
    return settings.crashReports;
  });
  // патч обновления: окно открылось — патч рабочий; установлена новая полная версия — старые патчи удаляются
  { const PR = path.join(USER, 'patch'); setTimeout(() => patch.bootOk(PR), 8000); setTimeout(() => patch.cleanup(PR, patch.baseVersion()), 30000); if (process.env.HSRO_PATCH_DIR) report.log('info', 'main', 'запуск из патча ' + app.getVersion() + ' (установлена ' + patch.baseVersion() + ')'); }
  dailyBackup();
  setTimeout(prunePhotos, 20000);
  // лаунчер при запуске; сразу оверлей — если так выбрано или передан ключ --overlay (ярлык «сразу оверлей»)
  const direct = ARGV.includes('--overlay') || (settings.launcher.skip && !ARGV.includes('--launcher')) || !!process.env.HSR_NO_LAUNCHER;
  if (direct) startOverlay(); else createLauncher();
  autoRefresh();
  cloud.start();
  if (settings.launcher.autoDownload) setTimeout(() => prefetch.start(), direct ? 20000 : 1500);
  setInterval(autoRefresh, 60 * 60 * 1000); // программа может быть открыта часами — проверяем сайт раз в час (запрос — не чаще раза в 6 ч)
  screen.on('display-metrics-changed', () => { try { updateHudVisibility(); sendHud(); } catch (e) { /* */ } });
  screen.on('display-removed', () => { if (win && !validBounds(win.getBounds())) { win.setBounds(defBounds()); } });
}

// ---------- 2.1: облачная синхронизация прогресса ----------
const cloud = syncLib.create({
  enabled: () => !!(settings.sync && settings.sync.on),
  auth: () => license.syncAuth(),
  get: () => progress,
  set: (p, info) => {
    commitProgress(p, 'sync');
    if (win && !win.isDestroyed()) win.webContents.send('sync-progress', { ...syncLib.content(progress), rev: progress.rev, added: info && info.added, removed: info && info.removed });
  },
  fetch: (u, o) => net.fetch(u, o),
  log: (m) => { try { report.log('warn', 'sync', m); } catch (e) { /* */ } },
  onState: () => { const x = syncState(); sendL('sync-state', x); },
});
function syncState() { return { ...cloud.status(), server: license.hasServer(), key: !!license.syncAuth() }; }
let syncFlushed = false;
app.on('before-quit', (e) => {
  if (syncFlushed || !(settings.sync && settings.sync.on) || !cloud.status().dirty) return;
  e.preventDefault(); syncFlushed = true;
  cloud.flush(3000).finally(() => app.quit());
});

app.on('will-quit', () => { globalShortcut.unregisterAll(); saveSettings(); });
app.on('before-quit', () => { quitting = true; if (win && !win.isDestroyed()) { if (settings.mini && settings.mini.on) settings.mini = { ...settings.mini, bounds: win.getBounds() }; else settings.bounds = win.getBounds(); } });
app.on('window-all-closed', () => app.quit());
