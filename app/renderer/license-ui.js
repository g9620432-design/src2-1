/* HSR Chest Overlay — активация по ключу (магазины — license-config.json / app-release.json). Автор: z1kzak. */
(function () {
  'use strict';
  const api = window.api;
  const $ = (id) => document.getElementById(id);
  const T = window.T || ((s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : '')));
  const I = window.I18N;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FREE = new Set(['home', 'settings', 'about', 'license']);
  let st = null;

  const fmtDay = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };
  const days = (n) => (I && I.lang === 'en' ? `${n} ${n === 1 ? 'day' : 'days'}` : `${n} ${I ? I.plural(n, 'день', 'дня', 'дней') : 'дн.'}`);
  const pick = (o) => (o && typeof o === 'object' ? (I ? I.pick(o) : o.ru) : (o || ''));
  const ERR = {
    format: () => T('Это не похоже на ключ. Скопируйте его целиком — он начинается с HSRO-'),
    signature: () => T('Ключ не подходит. Проверьте, что скопировали его полностью, без лишних символов'),
    expired: (r) => T('Срок этого ключа закончился {d}.', { d: fmtDay(r.expires) }) + buyHint(),
    revoked: () => T('Этот ключ отключён автором.') + buyHint(),
    newer: () => T('Этот ключ для более новой версии программы — скачайте последнюю версию и вставьте ключ снова.'),
    limit: (r) => T('Этот ключ уже активирован на другом компьютере ({n} из {n}). Один ключ — для одного-двух своих компьютеров. Если вы сменили компьютер — напишите продавцу, он сбросит привязку.', { n: r.n || 2 }),
    online: () => T('Не удалось проверить ключ через интернет. Подключитесь к интернету и нажмите «Проверить снова».'),
  };
  // за сколько дней предупреждать, что ключ скоро закончится
  const warnAt = (s) => (s && s.kind === 'days' ? (s.days >= 30 ? 3 : 1) : 5);
  const leftTxt = (s) => (s.daysLeft > 1 || !s.hoursLeft ? T('осталось {n}', { n: days(s.daysLeft) }) : T('осталось меньше {h} ч', { h: s.hoursLeft }));
  const planName = (p) => (p.days ? days(p.days) : T('Навсегда'));
  const I18Ndays = (n) => (I ? I.plural(n, 'день', 'дня', 'дней') : 'дн.');
  function buyHint() { const s = st && st.shops && st.shops[0]; return s ? ' ' + T('Новый ключ можно купить на {s}', { s: s.name }) : ''; }
  function toast(text, bad) { const t = $('toast'); if (!t) return; t.textContent = text; t.classList.toggle('bad', !!bad); t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3800); }

  function go(page) { const b = document.querySelector(`.nav[data-page="${page}"]`); if (b) b.click(); }
  // без активации закрытые разделы и кнопки запуска ведут на страницу «Активация»
  document.addEventListener('click', (e) => {
    if (!st || st.ok) return;
    const nav = e.target.closest && e.target.closest('.nav[data-page]');
    const play = e.target.closest && e.target.closest('#bGame, #bStart');
    if ((nav && !FREE.has(nav.dataset.page)) || play) {
      e.preventDefault(); e.stopPropagation();
      go('license');
      toast(T('Сначала активируйте программу'), true);
    }
  }, true);

  function shopsTxt() {
    const sh = st.shops || [];
    if (!sh.length) return T('Ключи пока не продаются.');
    if (sh.length === 1 && sh[0].plans && sh[0].plans.length) {
      const en = I && I.lang === 'en', d = sh[0].plans.filter((p) => p.days).map((p) => p.days), life = sh[0].plans.some((p) => !p.days);
      const t = en ? (d.length ? 'for ' + d.join(', ') + ' days' : '') + (life ? (d.length ? ' or lifetime' : 'lifetime') : '')
        : (d.length ? 'на ' + d.join(', ') + ' ' + I18Ndays(d[d.length - 1]) : '') + (life ? (d.length ? ' или навсегда' : 'навсегда') : '');
      return T('Ключ продаётся на {s} — {t}. Он придёт сразу после оплаты, автоматически.', { s: esc(sh[0].name), t }) + (d.length ? ' ' + T('Срок считается с момента активации.') : '');
    }
    if (sh.length === 1) return T('Ключ продаётся на {s}: после оплаты он придёт сразу, автоматически. Скопируйте его и вставьте в поле выше.', { s: esc(sh[0].name) });
    return T('Купите ключ в одном из магазинов ниже — он придёт сразу после оплаты.');
  }
  function statusHtml() {
    if (st.ok && st.mode === 'key') {
      const until = st.kind === 'days' ? T('Ключ на {n}', { n: days(st.days) }) + ' · ' + T('действует до {d}', { d: fmtDay(st.expires) + (st.expTime ? ' ' + st.expTime : '') }) + ' · ' + leftTxt(st)
        : st.expires ? T('Действует до {d}', { d: fmtDay(st.expires) }) + (st.daysLeft != null ? ' · ' + T('осталось {n}', { n: days(st.daysLeft) }) : '') : T('Бессрочный ключ');
      return `<div class="ch"><div class="st-ic teal"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div><div><b>${T('Программа активирована')}</b><small>${esc(st.name || '')}${st.name ? ' · ' : ''}${until}</small></div><span class="badge ok">${T('активна')}</span></div>`
        + (st.expires && st.daysLeft != null && st.daysLeft <= warnAt(st) ? `<p class="lic-p warn">${st.kind === 'days' ? T('Ключ скоро закончится. Купите новый и вставьте его ниже — его срок добавится к оставшемуся.') : T('Ключ скоро закончится. Купите новый и вставьте его ниже.')}</p>` : '');
    }
    const why = st.keyError === 'expired' ? T('Срок ключа закончился {d}.', { d: fmtDay(st.keyExpired) }) : st.keyError === 'revoked' ? T('Ключ отключён автором.')
      : st.keyError === 'limit' ? T('Ключ уже активирован на другом компьютере — если это ваш новый компьютер, напишите продавцу.')
      : st.keyError === 'online' ? T('Ключ давно не проверялся через интернет — подключитесь к интернету.') : '';
    return `<div class="ch"><div class="st-ic violet"><svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg></div><div><b>${T('Программа не активирована')}</b><small>${why ? why + ' ' : ''}${T('Карта сундуков, отслеживание и раздел «Персонажи» откроются после активации.')}</small></div></div>`;
  }

  function render() {
    const root = $('p-license'); if (!root || !st) return;
    const form = !(st.ok && st.mode === 'key') || root.dataset.change === '1';
    root.innerHTML = `<div class="card glass lic">${statusHtml()}
      ${form ? `<div class="lic-form">
        <textarea id="licKey" class="lic-in" rows="3" spellcheck="false" placeholder="${T('Вставьте ключ: HSRO-…')}"></textarea>
        <div class="ca"><button class="btn primary" id="licAct">${T('Активировать')}</button>${st.ok && st.mode === 'key' ? `<button class="btn" id="licCancel">${T('Отмена')}</button>` : ''}</div>
      </div>` : `<div class="ca"><button class="btn" id="licChange">${T('Ввести другой ключ')}</button></div>`}
      ${!st.ok && st.keyError === 'online' ? `<div class="ca"><button class="btn primary" id="licSync">${T('Проверить снова')}</button></div>` : ''}
    </div>
    <div class="card glass lic-buy">
      <div class="ch"><div class="st-ic gold"><svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z"/></svg></div><div><b>${T('Где взять ключ')}</b><small>${shopsTxt()}</small></div></div>
      <div class="ca">${(st.shops || []).map((s, i) => (s.plans && s.plans.length
        ? s.plans.map((p, j) => `<button class="btn${p.days ? '' : ' primary'}" data-shop="${i}" data-plan="${j}">${(st.shops.length > 1 ? esc(s.name) + ' · ' : '') + esc(planName(p))}${p.price ? ' — ' + esc(pick(p.price)) : ''}</button>`).join('')
        : `<button class="btn${i ? '' : ' primary'}" data-shop="${i}">${T('Купить на {s}', { s: esc(s.name) })}${s.price ? ' — ' + esc(pick(s.price)) : ''}</button>`)).join('')}</div>
    </div>
    ${st.ok && st.unconfirmed ? `<p class="lic-p warn">${T('Ключ работает, но ещё не подтверждён через интернет — программа проверит его сама, когда появится связь.')}</p>` : ''}
    ${st.ok && st.mode === 'key' && st.id ? `<p class="credits">${T('ID ключа')}: ${esc(st.id)}</p>` : ''}`;
    const act = $('licAct');
    if (act) act.onclick = async () => {
      const key = $('licKey').value.trim(); if (!key) { $('licKey').focus(); return; }
      act.disabled = true;
      const r = await api.invoke('license:activate', key);
      act.disabled = false;
      if (r.ok) { root.dataset.change = ''; apply(r.state); toast(T('Готово! Программа активирована')); }
      else toast((ERR[r.error] || ERR.signature)(r), true);
    };
    const k = $('licKey'); if (k) k.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); act.click(); } };
    if ($('licSync')) $('licSync').onclick = async () => { const b = $('licSync'); b.disabled = true; const s2 = await api.invoke('license:sync'); apply(s2); toast(s2.ok ? T('Готово! Ключ подтверждён') : T('Пока не получилось — проверьте интернет'), !s2.ok); };
    if ($('licChange')) $('licChange').onclick = () => { root.dataset.change = '1'; render(); $('licKey').focus(); };
    if ($('licCancel')) $('licCancel').onclick = () => { root.dataset.change = ''; render(); };
    for (const b of root.querySelectorAll('[data-shop]')) b.onclick = () => api.invoke('license:buy', +b.dataset.shop, b.dataset.plan != null ? +b.dataset.plan : null);
  }

  function renderNote() {
    const n = $('licNote'); if (!n || !st) return;
    let t = '';
    if (!st.ok) t = `${T('Программа не активирована')} — <a href="#" data-lic>${T('активировать')}</a>`;
    else if (st.expires && st.daysLeft != null && st.daysLeft <= warnAt(st)) t = `${st.daysLeft > 1 || !st.hoursLeft ? T('Ключ закончится через {n}', { n: days(st.daysLeft) }) : T('Ключ закончится меньше чем через {h} ч', { h: st.hoursLeft })} · ${(st.shops || []).length ? `<a href="#" data-renew>${T('продлить на FunPay')}</a> · ` : ''}<a href="#" data-lic>${T('ввести новый')}</a>`;
    n.hidden = !t; n.className = 'lic-note' + (st.ok ? '' : ' bad'); n.innerHTML = t;
    const a = n.querySelector('[data-lic]'); if (a) a.onclick = (e) => { e.preventDefault(); go('license'); };
    // 2.1: продление — тот же срок, что у текущего ключа (если такой есть в магазине)
    const rn = n.querySelector('[data-renew]'); if (rn) rn.onclick = (e) => { e.preventDefault(); const pl = ((st.shops[0] || {}).plans || []); const j = pl.findIndex((p) => p.days === st.days); api.invoke('license:buy', 0, j >= 0 ? j : null); };
    const b = $('navLic'); if (b) b.classList.toggle('on', !st.ok || (st.expires && st.daysLeft != null && st.daysLeft <= warnAt(st)));
  }

  function apply(s) {
    const was = st; st = s || st; if (!st) return;
    render(); renderNote(); if (was && was.ok !== st.ok) renderReview();
    // открыта закрытая страница, а активации нет — уводим на «Активацию»
    const cur = document.querySelector('.nav.on');
    if (!st.ok && cur && !FREE.has(cur.dataset.page)) go('license');
    if (!was && !st.ok) go('license');
  }

  // 2.1: просьба об отзыве (один раз; «Позже» — снова через 10 дней)
  function renderReview() {
    const n = $('revNote'); if (!n) return;
    api.invoke('review:state').then((r) => { n.hidden = !(r && r.show); }, () => {});
    const act = (a) => () => { n.hidden = true; api.invoke('review:set', a); };
    $('revGo').onclick = act('open'); $('revLater').onclick = act('later'); $('revNever').onclick = act('never');
  }
  setTimeout(renderReview, 1500);
  api.on('license', (s) => { if (s && s.required) { api.invoke('license:state').then(apply); go('license'); return; } apply(s); });
  api.invoke('license:state').then(apply);
})();
