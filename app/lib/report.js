'use strict';
// Журнал ошибок и «Сообщить о проблеме»: один текстовый файл на рабочий стол, который игрок отправляет автору.
const fs = require('fs');
const path = require('path');
const os = require('os');

let LOG = null;
const ring = [];
const pad = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

function init(userDir) {
  const dir = path.join(userDir, 'logs');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* */ }
  LOG = path.join(dir, 'app.log');
  try { if (fs.statSync(LOG).size > 1024 * 1024) fs.renameSync(LOG, LOG + '.old'); } catch (e) { /* */ }
  process.on('uncaughtException', (e) => log('error', 'main', e && e.stack || String(e)));
  process.on('unhandledRejection', (e) => log('warn', 'main', 'unhandled: ' + (e && e.stack || String(e))));
}
function log(level, where, msg) {
  const line = `${stamp()} [${level}] ${where}: ${String(msg).replace(/authkey=[^&\s]+/g, 'authkey=***').slice(0, 2000)}`;
  ring.push(line); if (ring.length > 400) ring.shift();
  if (LOG) { try { fs.appendFileSync(LOG, line + '\n'); } catch (e) { /* */ } }
}
// ошибки из окон программы
function watch(wc, name) {
  try {
    wc.on('console-message', (e, level, message, line, src) => {
      const lv = typeof level === 'number' ? level : (e && e.level === 'error' ? 3 : e && e.level === 'warning' ? 2 : 0);
      const msg = typeof message === 'string' ? message : (e && e.message) || '';
      if (lv >= 3) log('error', name, `${msg}${src ? ` (${String(src).replace(/^app:\/\/ui\//, '')}:${line})` : ''}`);
    });
    wc.on('render-process-gone', (e, d) => log('error', name, 'окно упало: ' + (d && d.reason)));
    wc.on('unresponsive', () => log('warn', name, 'окно не отвечает'));
  } catch (e) { /* */ }
}
function tail(n = 250) {
  let lines = [];
  try { lines = fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean); } catch (e) { lines = ring.slice(); }
  return lines.slice(-n);
}

function write(desktop, info) {
  const d = new Date();
  const name = `HSR Chest Overlay — отчёт ${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}-${pad(d.getMinutes())}.txt`;
  const sys = {
    os: `${os.type()} ${os.release()} (${os.arch()})`, cpu: (os.cpus()[0] || {}).model || '', cores: os.cpus().length,
    ram: Math.round(os.totalmem() / 1073741824) + ' ГБ', free: Math.round(os.freemem() / 1073741824 * 10) / 10 + ' ГБ', uptime: Math.round(os.uptime() / 3600) + ' ч',
  };
  const body = [
    'HSR Chest Overlay — отчёт о проблеме',
    'Отправьте этот файл автору программы (z1kzak), например в чат FunPay. Ключа активации и паролей в нём нет.',
    '',
    'Что случилось (можно дописать своими словами):',
    (info && info.text ? String(info.text).slice(0, 3000) : '—'),
    '',
    '== Программа ==', JSON.stringify(info && info.app || {}, null, 2),
    '', '== Компьютер ==', JSON.stringify(sys, null, 2),
    '', '== Настройки ==', JSON.stringify(info && info.settings || {}, null, 2),
    '', '== Журнал (последние записи) ==', ...tail(),
  ].join('\r\n');
  let dir = desktop;
  try { fs.accessSync(dir, fs.constants.W_OK); } catch (e) { dir = os.tmpdir(); }
  const f = path.join(dir, name);
  fs.writeFileSync(f, '\ufeff' + body, 'utf8');
  return f;
}

module.exports = { init, log, watch, write, tail };
