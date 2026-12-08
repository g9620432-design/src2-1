'use strict';
// v2.1: уведомления Windows — энергия почти полная, неделя заканчивается, новые промокоды, новый баннер,
// событие с нефритом заканчивается, срок ключа, новые локации. Каждое — один раз (отметки в today.json).
const { Notification } = require('electron');

let O = null, timer = null, codesAt = 0, calAt = 0, cal = null;
const WEEKLY = [['su', 'Виртуальная вселенная'], ['echo', 'Отголоски войны']];

function init(opts) {
  O = opts; // { settings(), today, license, L(ru), lang(), appJson(), icon, onClick(page) }
  clearInterval(timer);
  timer = setInterval(() => tick().catch(() => {}), 60e3);
  setTimeout(() => tick().catch(() => {}), 20e3);
}
const cfg = () => ({ energy: true, energyAt: 230, weekly: true, promo: true, events: true, expiry: true, maps: true, ...((O.settings() || {}).notify || {}) });
function once(key) {
  const st = O.today.get(); const n = { ...(st.notified || {}) };
  if (n[key]) return false;
  n[key] = Date.now(); O.today.set({ notified: n }); return true;
}
function show(title, body, page) {
  try {
    if (!Notification.isSupported()) return false;
    const n = new Notification({ title, body, icon: O.icon, silent: false });
    n.on('click', () => { try { O.onClick(page); } catch (e) { /* */ } });
    n.show(); return true;
  } catch (e) { return false; }
}
const L = (s, v) => { let t = O.L(s); if (v) t = t.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)); return t; };
const hrs = (ms) => Math.max(1, Math.round(ms / 3600e3));

async function tick() {
  if (!O) return;
  const c = cfg(), st = O.today.get(), now = Date.now();
  // энергия освоения
  if (c.energy) {
    const e = O.today.energyNow();
    const at = Math.min(+c.energyAt || 230, e ? e.cap : 240);
    if (e && e.v >= at && e.at && now - e.at < 3 * 864e5 && once('e:' + e.at)) show(L('Энергия освоения: {v}/{c}', { v: e.v, c: e.cap }), L('Скоро будет полной — потратьте, чтобы энергия не пропадала'), 'home');
  }
  // неделя: меньше суток до сброса, а недельные дела не отмечены
  if (c.weekly) {
    const r = O.today.nextReset(), wk = O.today.gameWeek();
    const hidden = new Set(st.hidden || []);
    const done = new Set((st.weekly && st.weekly.week === wk && st.weekly.done) || []);
    const left = WEEKLY.filter(([id]) => !hidden.has(id) && !done.has(id)).map(([, n]) => L(n));
    if (left.length && r.week - now < 20 * 3600e3 && r.week - now > 60e3 && once('w:' + wk)) show(L('Неделя заканчивается через {h} ч', { h: hrs(r.week - now) }), L('Не отмечено: {l}', { l: left.join(', ') }), 'home');
  }
  // промокоды (раз в 3 часа)
  if (c.promo && now - codesAt > 3 * 3600e3) {
    codesAt = now;
    try {
      const list = (await O.today.codes(O.appJson())).map((x) => x.code);
      const seen = O.today.get().seenCodes;
      if (Array.isArray(seen)) {
        const used = new Set(st.used || []), s = new Set(seen);
        const fresh = list.filter((x) => !s.has(x) && !used.has(x));
        if (fresh.length) show(fresh.length === 1 ? L('Новый промокод: {c}', { c: fresh[0] }) : L('Новые промокоды: {n}', { n: fresh.length }), L('Откройте «Сегодня», чтобы активировать в один клик'), 'home');
      }
      O.today.set({ seenCodes: [...new Set([...(Array.isArray(seen) ? seen : []), ...list])].slice(-200) }); // первый раз — без уведомления
    } catch (e) { /* */ }
  }
  // баннеры и события (календарь — раз в 3 часа)
  if (c.events) {
    if (!cal || now - calAt > 3 * 3600e3) { calAt = now; try { cal = await O.today.calendar(O.lang()); } catch (e) { /* */ } }
    if (cal) {
      const sh = O.today.calShift();
      for (const b of cal.banners || []) {
        const start = b.start + (new Date(b.start).getUTCHours() === 2 ? 0 : sh);
        if (now >= start && now - start < 6 * 3600e3 && once('b:' + b.id)) show(L('Новый баннер: {n}', { n: b.five.map((x) => x.name).join(', ') }), L('Прыжки до {d}', { d: new Date(b.end + sh).toLocaleDateString(O.lang() === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' }) }), 'home');
      }
      for (const ev of cal.events || []) {
        const end = ev.end + sh;
        if (ev.jade > 0 && end - now < 24 * 3600e3 && end > now && once('ev:' + ev.id)) show(L('Событие заканчивается через {h} ч', { h: hrs(end - now) }), L('«{n}» — ещё можно забрать звёздный нефрит', { n: ev.name }), 'home');
      }
    }
  }
  // срок ключа: за 2 дня
  if (c.expiry) {
    try {
      const ls = O.license.state();
      if (ls && ls.ok && ls.mode === 'key' && (ls.hoursLeft != null || ls.daysLeft != null)) {
        const h = ls.hoursLeft != null ? ls.hoursLeft : ls.daysLeft * 24;
        if (h > 0 && h <= 48 && once('k:' + ls.id + ':' + ls.expires)) show(h > 24 ? L('Ключ закончится через {d} дн', { d: Math.ceil(h / 24) }) : L('Ключ закончится через {h} ч', { h }), L('Продлите на FunPay — прогресс и настройки сохранятся'), 'license');
      }
    } catch (e) { /* */ }
  }
}
// новые локации на сайте (вызывает main после обновления данных)
function newMaps(names) {
  if (!O || !cfg().maps || !names || !names.length) return;
  show(L('Новые локации на карте'), names.slice(0, 3).join(', ') + (names.length > 3 ? ' …' : ''), 'home');
}
module.exports = { init, tick, newMaps, show };
