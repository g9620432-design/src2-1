/* HSR Chest Overlay 2.0 — короткое обучение при первом запуске и «Сообщить о проблеме» (автор: z1kzak) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = window.api;
  const T = window.T || ((s, v) => (v ? String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)) : s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TOUR_V = 2; // номер обучения: новое обучение показывается один раз и тем, кто обновился
  const STEPS = [
    { t: 'Добро пожаловать!', d: 'Коротко покажем, что где. Это займёт полминуты.' },
    { s: '.nav[data-page="license"]', t: 'Активация', d: 'Вставьте ключ с FunPay — откроются карта сундуков, отслеживание и разделы с персонажами.', need: 'nolic' },
    { s: '#bGame', t: 'Играть', d: 'Запускает игру вместе с оверлеем — картой сундуков поверх игры. «Только оверлей» — если игра уже открыта.' },
    { s: '.nav[data-page="maps"]', t: 'Карты', d: 'Скачайте все карты заранее — тогда программа работает и без интернета.' },
    { s: '.nav[data-page="track"]', t: 'Отслеживание', d: 'Карта сама едет за персонажем, а сундуки рисуются прямо на мини-карте игры.' },
    { s: '.nav[data-page="warps"]', t: 'Прыжки', d: 'История круток: сколько до гаранта, выиграли ли 50/50 и все ваши 5★.' },
    { s: '.nav[data-page="plan"]', t: 'Прокачка', d: 'Сколько материалов нужно на персонажа — и где их взять.' },
    { s: '#today .td-t', t: 'Сегодня', d: 'Сколько до нового дня и недели, когда восполнится энергия, ежедневные дела и свежие промокоды.' },
    { s: '.nav[data-page="settings"]', t: 'Настройки', d: 'Язык, светлая тема, папка игры. Горячие клавиши — в шестерёнке оверлея.' },
    { t: 'Готово!', d: 'Приятной игры. Обучение можно открыть снова: «О программе» → «Показать обучение».' },
  ];
  let i = 0, steps = [], box = null;
  function place() {
    const s = steps[i]; if (!s) return end();
    const hl = box.querySelector('.tour-hl'), b = box.querySelector('.tour-b'), dim = box.querySelector('.tour-dim');
    const el = s.s && document.querySelector(s.s);
    b.innerHTML = `<small>${i + 1} / ${steps.length}</small><b>${esc(T(s.t))}</b><p>${esc(T(s.d))}</p><div class="ca"><button class="btn" data-x="skip">${i === steps.length - 1 ? T('Закрыть') : T('Пропустить')}</button>${i < steps.length - 1 ? `<button class="btn primary" data-x="next">${i ? T('Далее') : T('Показать')}</button>` : `<button class="btn primary" data-x="skip">${T('Начать')}</button>`}</div>`;
    if (el && el.getBoundingClientRect().width) {
      el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect(), pad = 6;
      Object.assign(hl.style, { display: 'block', left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
      // затемнение с «окошком» вокруг подсвеченного элемента
      const x1 = r.left - pad, y1 = r.top - pad, x2 = r.right + pad, y2 = r.bottom + pad, R = 14;
      dim.style.clipPath = `path(evenodd, 'M0 0H${innerWidth}V${innerHeight}H0Z M${x1 + R} ${y1}H${x2 - R}A${R} ${R} 0 0 1 ${x2} ${y1 + R}V${y2 - R}A${R} ${R} 0 0 1 ${x2 - R} ${y2}H${x1 + R}A${R} ${R} 0 0 1 ${x1} ${y2 - R}V${y1 + R}A${R} ${R} 0 0 1 ${x1 + R} ${y1}Z')`;
      const bw = 330, vw = innerWidth, vh = innerHeight;
      let x = r.right + 18, y = r.top - 4;
      if (x + bw > vw - 12) { x = Math.max(12, Math.min(vw - bw - 12, r.left)); y = r.bottom + 14; }
      const bh = b.offsetHeight || 170; if (y + bh > vh - 12) y = Math.max(12, r.top - bh - 14);
      Object.assign(b.style, { left: x + 'px', top: y + 'px', transform: 'none' });
    } else {
      hl.style.display = 'none'; dim.style.clipPath = 'none';
      Object.assign(b.style, { left: '50%', top: '42%', transform: 'translate(-50%,-50%)' });
    }
    const n = b.querySelector('[data-x="next"]') || b.querySelector('[data-x="skip"]'); if (n) n.focus();
  }
  function end() { if (box) { box.remove(); box = null; } document.removeEventListener('keydown', key, true); window.removeEventListener('resize', place); api.invoke('today:set', { tour: TOUR_V }).catch(() => {}); }
  function key(e) { if (!box) return; if (e.key === 'Escape') { e.preventDefault(); end(); } else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next(); } else if (e.key === 'ArrowLeft' && i > 0) { i--; place(); } }
  function next() { i++; if (i >= steps.length) end(); else place(); }
  async function start() {
    if (box) return;
    let lic = null; try { lic = await api.invoke('license:state'); } catch (e) { /* */ }
    steps = STEPS.filter((s) => !(s.need === 'nolic' && lic && lic.ok)).filter((s) => !s.s || document.querySelector(s.s));
    // на главную, чтобы было видно «Играть» и «Сегодня»
    const home = document.querySelector('.nav[data-page="home"]'); if (home && !home.classList.contains('on')) home.click();
    i = 0; box = document.createElement('div'); box.className = 'tour'; box.innerHTML = '<div class="tour-dim"></div><div class="tour-hl"></div><div class="tour-b"></div>';
    box.addEventListener('click', (e) => { const x = e.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'next') next(); else end(); });
    document.body.appendChild(box); document.addEventListener('keydown', key, true); window.addEventListener('resize', place);
    place();
  }

  // ---------- окно «Сообщить о проблеме» ----------
  function modal(html) {
    const m = document.createElement('div'); m.className = 'hmodal'; m.innerHTML = `<div class="hm-b card glass">${html}</div>`;
    m.addEventListener('mousedown', (e) => { if (e.target === m) m.remove(); });
    document.body.appendChild(m); return m;
  }
  function reportDialog() {
    const m = modal(`<div class="ch"><div class="st-ic violet"><svg viewBox="0 0 24 24"><path d="M12 3.5 21 19H3z"/><path d="M12 10v4.5M12 17v.2"/></svg></div><div><b>${T('Сообщить о проблеме')}</b><small>${T('Программа сохранит отчёт на рабочий стол — отправьте этот файл автору, например в чат FunPay. Ключа и паролей в нём нет.')}</small></div></div>
      <textarea class="lic-in" id="repTxt" rows="5" placeholder="${T('Что случилось? Например: «карта не едет за персонажем в Пенаконии»')}"></textarea>
      <div class="ca"><button class="btn primary" id="repGo">${T('Сохранить отчёт')}</button><button class="btn" id="repNo">${T('Отмена')}</button></div>`);
    m.querySelector('#repTxt').focus();
    m.querySelector('#repNo').onclick = () => m.remove();
    m.querySelector('#repGo').onclick = async () => {
      const b = m.querySelector('#repGo'); b.disabled = true;
      let r = null; try { r = await api.invoke('report:save', m.querySelector('#repTxt').value); } catch (e) { r = null; }
      m.remove();
      const t = $('toast'); if (t) { t.textContent = r && r.ok ? T('Отчёт сохранён на рабочем столе — отправьте файл автору') : T('Не получилось сохранить отчёт'); t.classList.toggle('bad', !(r && r.ok)); t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 5000); }
    };
  }
  function aboutButtons() {
    const row = document.querySelector('#p-about .ca.wrap'); if (!row || $('bReport')) return;
    const a = document.createElement('button'); a.className = 'btn'; a.id = 'bReport'; a.textContent = T('Сообщить о проблеме'); a.onclick = reportDialog;
    const b = document.createElement('button'); b.className = 'btn'; b.id = 'bTour'; b.textContent = T('Показать обучение'); b.onclick = start;
    row.insertBefore(b, row.firstChild); row.insertBefore(a, row.firstChild);
  }
  // окно программы упало — спрашиваем, можно ли отправить автору анонимный отчёт (один раз; «Всегда» — больше не спрашивать)
  function crashAsk() {
    if (document.querySelector('.hmodal.crash')) return;
    const m = modal(`<div class="ch"><div class="st-ic violet"><svg viewBox="0 0 24 24"><path d="M12 3.5 21 19H3z"/><path d="M12 10v4.5M12 17v.2"/></svg></div><div><b>${T('Окно программы закрылось с ошибкой')}</b><small>${T('Программа уже восстановилась сама. Отправить автору анонимный отчёт? В нём только версия программы и Windows и место ошибки — без ключа, ника и файлов.')}</small></div></div>
      <div class="ca"><button class="btn primary" data-a="always">${T('Отправлять всегда')}</button><button class="btn" data-a="once">${T('Отправить сейчас')}</button><button class="btn" data-a="never">${T('Не отправлять')}</button></div>`);
    m.classList.add('crash');
    m.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; api.invoke('crash:answer', b.dataset.a).catch(() => {}); m.remove(); });
  }
  async function init() {
    aboutButtons();
    api.on('crash:ask', crashAsk);
    let s = null; try { s = await api.invoke('today:get'); } catch (e) { /* */ }
    if (!s || (+s.tour || 0) < TOUR_V) setTimeout(start, 1400);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.HSRTour = { start, report: reportDialog };
})();
