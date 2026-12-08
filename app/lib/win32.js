'use strict';
// Минимальные вызовы WinAPI через koffi (без инъекций в игру — только чтение
// активного окна и состояния клавиши). Всё обёрнуто в try/catch: если что-то
// не загрузится, приложение работает без этих функций.
let api = null;
let lastErr = null;
let tried = false;

function init() {
  if (api || tried || process.platform !== 'win32') return api;
  tried = true;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const kernel32 = koffi.load('kernel32.dll');
    const RECT = koffi.struct('HSR_RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
    const POINT = koffi.struct('HSR_POINT', { x: 'int32', y: 'int32' });
    api = {
      GetForegroundWindow: user32.func('void * __stdcall GetForegroundWindow()'),
      GetWindowThreadProcessId: user32.func('uint32 __stdcall GetWindowThreadProcessId(void *hWnd, _Out_ uint32 *pid)'),
      GetWindowTextW: user32.func('int __stdcall GetWindowTextW(void *hWnd, _Out_ uint8_t *buf, int max)'),
      GetAsyncKeyState: user32.func('int16 __stdcall GetAsyncKeyState(int vKey)'),
      GetClientRect: user32.func('int __stdcall GetClientRect(void *hWnd, _Out_ HSR_RECT *r)'),
      ClientToScreen: user32.func('int __stdcall ClientToScreen(void *hWnd, _Inout_ HSR_POINT *p)'),
      IsIconic: user32.func('int __stdcall IsIconic(void *hWnd)'),
      OpenProcess: kernel32.func('void * __stdcall OpenProcess(uint32 access, int inherit, uint32 pid)'),
      CloseHandle: kernel32.func('int __stdcall CloseHandle(void *h)'),
      QueryFullProcessImageNameW: kernel32.func('int __stdcall QueryFullProcessImageNameW(void *h, uint32 flags, _Out_ uint8_t *buf, _Inout_ uint32 *size)'),
      koffi,
    };
  } catch (e) {
    lastErr = String(e && e.message || e);
    api = null;
  }
  return api;
}

function addr(h) {
  try { return h ? String(api.koffi.address(h)) : '0'; } catch (e) { return String(h); }
}

const exeCache = new Map();
function exeOfPid(pid) {
  if (!pid) return '';
  if (exeCache.has(pid)) return exeCache.get(pid);
  let name = '';
  try {
    const h = api.OpenProcess(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, 0, pid);
    if (h) {
      const buf = Buffer.alloc(1040);
      const size = [520];
      if (api.QueryFullProcessImageNameW(h, 0, buf, size)) {
        name = buf.toString('utf16le', 0, size[0] * 2);
      }
      api.CloseHandle(h);
    }
  } catch (e) { /* ignore */ }
  if (exeCache.size > 200) exeCache.clear();
  exeCache.set(pid, name);
  return name;
}

let lastHwnd = null;
let lastInfo = null;
function foreground() {
  if (!init()) return null;
  try {
    const h = api.GetForegroundWindow();
    const key = addr(h);
    if (lastInfo && key === lastHwnd) return lastInfo;
    const pidOut = [0];
    api.GetWindowThreadProcessId(h, pidOut);
    const pid = pidOut[0] >>> 0;
    const tb = Buffer.alloc(512);
    const n = api.GetWindowTextW(h, tb, 255);
    const title = n > 0 ? tb.toString('utf16le', 0, n * 2) : '';
    const exe = exeOfPid(pid);
    lastHwnd = key;
    lastInfo = { hwnd: h, key, pid, title, exe: exe.split(/[\\/]/).pop() || '' };
    return lastInfo;
  } catch (e) {
    lastErr = String(e && e.message || e);
    return null;
  }
}

function clientRect(h) {
  if (!init() || !h) return null;
  try {
    if (api.IsIconic(h)) return null;
    const r = {};
    if (!api.GetClientRect(h, r)) return null;
    const p = { x: 0, y: 0 };
    if (!api.ClientToScreen(h, p)) return null;
    return { x: p.x, y: p.y, width: r.right - r.left, height: r.bottom - r.top };
  } catch (e) { return null; }
}

function isKeyDown(vk) {
  if (!init() || !vk) return false;
  // 0x8000 — клавиша зажата сейчас, 0x0001 — была нажата после прошлого опроса (короткое нажатие)
  try { return (api.GetAsyncKeyState(vk) & 0x8001) !== 0; } catch (e) { return false; }
}

const GAME_EXE = /^(starrail|honkaistarrail)\.exe$/i;
const GAME_TITLE = /(Honkai:?\s*Star\s*Rail|崩坏：星穹铁道|崩壞：星穹鐵道|붕괴: 스타레일|崩壊：スターレイル)/i;
function isGame(info) {
  if (!info) return false;
  return GAME_EXE.test(info.exe || '') || GAME_TITLE.test(info.title || '');
}

function keyToVk(key) {
  if (!key) return 0;
  const k = String(key).trim().toUpperCase();
  if (/^[A-Z0-9]$/.test(k)) return k.charCodeAt(0);
  const map = { SPACE: 0x20, ENTER: 0x0D, TAB: 0x09, SHIFT: 0x10, CTRL: 0x11, ALT: 0x12, MOUSE4: 0x05, MOUSE5: 0x06, MMB: 0x04 };
  if (map[k]) return map[k];
  const f = /^F(\d{1,2})$/.exec(k);
  if (f) return 0x6F + Number(f[1]);
  return 0;
}

module.exports = {
  available: () => !!init(),
  error: () => lastErr,
  foreground, isGame, isKeyDown, keyToVk, clientRect,
};
