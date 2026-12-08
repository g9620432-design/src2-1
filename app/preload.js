'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const allowed = new Set(['hotkey', 'game-key', 'game-focus', 'game-rect', 'settings-changed', 'data-updated', 'toast', 'state', 'visible', 'radar-data', 'hud-data', 'launcher-cache', 'launcher-data', 'hsr-updated', 'hsr-data', 'hsr-relic', 'license', 'warps-progress', 'update-progress', 'crash:ask', 'sync-state', 'sync-progress', 'notify-open']);
let lang = 'ru';
try { lang = ipcRenderer.sendSync('ui:lang') === 'en' ? 'en' : 'ru'; } catch (e) { /* */ }
contextBridge.exposeInMainWorld('api', {
  lang,
  invoke: (ch, ...args) => ipcRenderer.invoke(ch, ...args),
  on: (ch, fn) => {
    if (!allowed.has(ch)) return () => {};
    const h = (e, ...a) => fn(...a);
    ipcRenderer.on(ch, h);
    return () => ipcRenderer.removeListener(ch, h);
  },
});
