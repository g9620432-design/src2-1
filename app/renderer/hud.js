/* Подсказки у мини-карты: сундуки прямо на мини-карте игры, стрелка и расстояние до ближайшего,
   индикатор отслеживания, карточка с фото при приближении, напоминания, радар.
   Окно прозрачное, клики проходят сквозь него; всё считает основное окно, здесь — только рисование. */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const cv = $('#c'), ctx = cv.getContext('2d');
  const rcv = $('#radar'), rctx = rcv.getContext('2d');
  let data = null, lay = null, raf = 0, lastKey = {};
  // движение персонажа между обновлениями: значки сдвигаются сами (предсказание по скорости),
  // а расхождение с новой точной позицией плавно гасится — без рывков, не чаще 30 кадров/с
  let mo = null, rsd = [0, 0], lastDraw = 0, fullClear = true, layKey = '', navAng = null;
  function moOff() {
    if (!mo) return [0, 0];
    const h = Math.max(0, Math.min(400, Date.now() - mo.t));
    return [mo.v[0] * h, mo.v[1] * h];
  }
  function setMotion(nm) {
    if (nm && mo && nm.key === mo.key) {
      const o0 = moOff(), p0 = [mo.p[0] + o0[0], mo.p[1] + o0[1]];
      mo = nm;
      const o1 = moOff(), p1 = [mo.p[0] + o1[0], mo.p[1] + o1[1]];
      rsd = [rsd[0] + p1[0] - p0[0], rsd[1] + p1[1] - p0[1]];
      if (Math.hypot(rsd[0], rsd[1]) > 0.3) rsd = [0, 0]; // скачок (телепорт) — сразу на место
    } else { mo = nm; rsd = [0, 0]; }
  }
  // сдвиг значков сейчас (в радиусах мини-карты)
  function shift() { const o = moOff(); return [rsd[0] - o[0], rsd[1] - o[1]]; }
  const rgb = (h, def) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); if (!m) return def; const n = parseInt(m[1], 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ARROW = '<svg viewBox="0 0 24 24"><path d="M3 12h13M11 6l6 6-6 6"/></svg>';

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // значок сундука: корпус + крышка, цвет — вид сундука
  function chest(g, x, y, s, color, alpha, hollow) {
    g.save();
    g.globalAlpha = alpha;
    g.translate(x, y);
    const w = s * 1.9, h = s * 1.35;
    g.beginPath();
    g.moveTo(-w / 2, -h * 0.1);
    g.quadraticCurveTo(-w / 2, -h * 0.62, 0, -h * 0.62);
    g.quadraticCurveTo(w / 2, -h * 0.62, w / 2, -h * 0.1);
    g.lineTo(w / 2, h * 0.5); g.lineTo(-w / 2, h * 0.5); g.closePath();
    g.lineWidth = Math.max(1.4, s * 0.32); g.strokeStyle = 'rgba(0,0,0,.85)'; g.stroke();
    if (hollow) { g.lineWidth = Math.max(1.2, s * 0.22); g.strokeStyle = color; g.stroke(); }
    else {
      g.fillStyle = color; g.fill();
      g.beginPath(); g.moveTo(-w / 2, -h * 0.08); g.lineTo(w / 2, -h * 0.08);
      g.lineWidth = Math.max(1, s * 0.18); g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke();
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(-s * 0.18, -h * 0.2, s * 0.36, s * 0.42);
    }
    g.restore();
  }
  function dot(g, x, y, s, color, alpha) {
    g.save(); g.globalAlpha = alpha;
    g.beginPath(); g.arc(x, y, s * 0.75, 0, Math.PI * 2);
    g.fillStyle = color; g.fill(); g.lineWidth = Math.max(1.2, s * 0.3); g.strokeStyle = 'rgba(0,0,0,.8)'; g.stroke();
    g.restore();
  }
  function floorBadge(g, x, y, s, up) {
    g.save();
    g.translate(x + s * 1.15, y - s * 0.9);
    g.beginPath(); g.arc(0, 0, s * 0.62, 0, Math.PI * 2); g.fillStyle = 'rgba(10,12,18,.9)'; g.fill();
    g.beginPath();
    const a = s * 0.36;
    if (up) { g.moveTo(-a, a * 0.45); g.lineTo(0, -a * 0.6); g.lineTo(a, a * 0.45); }
    else { g.moveTo(-a, -a * 0.45); g.lineTo(0, a * 0.6); g.lineTo(a, -a * 0.45); }
    g.lineWidth = Math.max(1.2, s * 0.2); g.strokeStyle = '#7fe3d6'; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
    g.restore();
  }

  function drawMinimap(t) {
    const W = innerWidth, H = innerHeight;
    const lk = lay ? [lay.cx, lay.cy, lay.r, lay.sc].join() : '';
    if (lk !== layKey) { layKey = lk; fullClear = true; }
    if (fullClear || !lay) { ctx.clearRect(0, 0, W, H); fullClear = false; }
    else { const m = lay.r * 1.25 + 30; ctx.clearRect(lay.cx - m, lay.cy - m, 2 * m, 2 * m); } // перерисовываем только область мини-карты
    if (!data || !lay || !lay.mm || !data.mm || !data.ok) return false;
    const { cx, cy, r } = lay;
    const sh = shift();
    const items = (data.mm.items || []).map(it => ({ ...it, x: it.x + sh[0], y: it.y + sh[1] }));
    const s = Math.max(4.5, r * 0.062) * (lay.sc || 1);
    let anim = false;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.985, 0, Math.PI * 2); ctx.clip();
    // дальние (другой этаж) — снизу, ближайший — сверху
    const order = items.slice().sort((a, b) => (a.n - b.n) || ((b.fl ? 1 : 0) - (a.fl ? 1 : 0)));
    for (const it of order) {
      const d = Math.hypot(it.x, it.y);
      if (d > 0.93) continue;
      const x = cx + it.x * r, y = cy + it.y * r;
      const big = it.n || it.cl;
      const sz = s * (it.cl ? 1.35 : it.n ? 1.2 : 1);
      if (big) {
        anim = true;
        const ph = ((t / 1300) + (it.cl ? 0.5 : 0)) % 1;
        ctx.beginPath(); ctx.arc(x, y, sz * (1.2 + ph * 1.9), 0, Math.PI * 2);
        ctx.lineWidth = 2; ctx.strokeStyle = `rgba(${it.cl ? '255,236,160' : '255,255,255'},${(1 - ph) * 0.9})`; ctx.stroke();
      }
      if (it.k === 'c') chest(ctx, x, y, sz, it.c, it.fl ? 0.55 : 1, !!it.fl);
      else dot(ctx, x, y, sz, it.c, it.fl ? 0.5 : 1);
      if (it.fl === 1 || it.fl === -1) floorBadge(ctx, x, y, sz, it.fl > 0);
    }
    ctx.restore();
    // за краем мини-карты — стрелки на ободке (только несколько ближайших)
    let rim = 0;
    for (const it of items) {
      const d = Math.hypot(it.x, it.y);
      if (d <= 0.93 || it.fl || rim >= 4) continue;
      rim++;
      const a = Math.atan2(it.y, it.x);
      const rr = r * 1.0 + s * 0.2;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      const q = s * (it.n ? 1.25 : 0.95);
      ctx.beginPath(); ctx.moveTo(q * 1.1, 0); ctx.lineTo(-q * 0.7, -q * 0.85); ctx.lineTo(-q * 0.25, 0); ctx.lineTo(-q * 0.7, q * 0.85); ctx.closePath();
      ctx.fillStyle = it.c; ctx.globalAlpha = it.n ? 1 : 0.8; ctx.fill();
      ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.stroke();
      ctx.restore();
      if (it.n) anim = true;
    }
    return anim;
  }

  // радар: логарифмическая шкала, рядом с мини-картой (по желанию)
  function radR(d, edge, R) { const d0 = edge * 0.5, dMax = edge * 6; return R * Math.min(1, Math.log(1 + d / d0) / Math.log(1 + dMax / d0)); }
  function drawRadar() {
    const rd = data && data.radar;
    if (!rd || !lay || !lay.radarS) { rcv.classList.add('hidden'); return; }
    rcv.classList.remove('hidden');
    const S = lay.radarS, dpr = window.devicePixelRatio || 1;
    if (rcv.width !== Math.round(S * dpr)) { rcv.width = Math.round(S * dpr); rcv.height = Math.round(S * dpr); rcv.style.width = S + 'px'; rcv.style.height = S + 'px'; }
    const g = rctx; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, S, S);
    const th = data.theme || {};
    const G = rgb(th.gold, '240,195,94'), Tq = rgb(th.teal, '69,208,191'), B = rgb(th.bg, '12,14,20');
    const cx = S / 2, cy = S / 2, R = S / 2 - 8, ok = !!data.ok, edge = rd.edge || 150;
    g.save(); g.globalAlpha = ok ? 1 : 0.55;
    g.beginPath(); g.arc(cx, cy, R + 6, 0, Math.PI * 2); g.fillStyle = `rgba(${B},.55)`; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = `rgba(${G},.55)`; g.stroke();
    for (const d of [edge * 0.25, edge, edge * 3]) {
      const r = radR(d, edge, R);
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.setLineDash(d === edge ? [] : [2, 3]);
      g.strokeStyle = d === edge ? `rgba(${Tq},.55)` : 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.stroke(); g.setLineDash([]);
    }
    g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '700 10px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center';
    g.fillText(rd.north || 'С', cx, cy - R + 4);
    g.beginPath(); g.arc(cx, cy, 4, 0, Math.PI * 2); g.fillStyle = ok ? `rgb(${Tq})` : '#888'; g.fill();
    if (ok) {
      const items = (rd.items || []).slice().reverse();
      items.forEach((it, idx) => {
        const ang = Math.atan2(it.dy, it.dx), d = Math.hypot(it.dx, it.dy), r = Math.max(9, radR(d, edge, R));
        const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r, first = idx === items.length - 1;
        g.beginPath();
        if (d > edge * 6) { g.save(); g.translate(x, y); g.rotate(ang); g.moveTo(6, 0); g.lineTo(-5, -5); g.lineTo(-2, 0); g.lineTo(-5, 5); g.closePath(); g.restore(); }
        else g.arc(x, y, first ? 6 : 4.5, 0, Math.PI * 2);
        g.fillStyle = it.color || '#f0c35e'; g.fill();
        g.lineWidth = first ? 2 : 1.2; g.strokeStyle = first ? '#fff' : 'rgba(0,0,0,.75)'; g.stroke();
      });
    }
    g.restore();
  }

  function setHtml(el, key, html) { if (lastKey[key] === html) return; lastKey[key] = html; el.innerHTML = html; }
  function rot(deg) { return `transform:rotate(${Math.round(deg)}deg)`; }

  function renderCol() {
    const col = $('#col');
    if (!lay) return;
    col.style.left = lay.colX + 'px'; col.style.top = lay.colY + 'px'; col.style.width = lay.colW + 'px';
    document.documentElement.style.setProperty('--sc', lay.sc || 1);
    const th = (data && data.theme) || {};
    if (th.gold) document.documentElement.style.setProperty('--gold', th.gold);
    if (th.teal) document.documentElement.style.setProperty('--teal', th.teal);
    if (th.bg) document.documentElement.style.setProperty('--bg', rgb(th.bg, '12,14,20'));
    const d = data || {};
    // статус
    const st = $('#st');
    if (d.st) {
      st.classList.remove('hidden');
      st.className = 'pill ' + d.st.k + (d.st.calm ? ' calm' : '');
      setHtml(st.querySelector('span'), 'st', esc(d.st.text) + (d.st.hint ? ` <small>· ${esc(d.st.hint)}</small>` : ''));
    } else st.classList.add('hidden');
    // стрелка к ближайшему
    const nav = $('#nav');
    if (d.nav && d.ok) {
      nav.classList.remove('hidden');
      nav.classList.toggle('near', !!d.nav.near);
      nav.querySelector('.ar svg').style.transform = `rotate(${Math.round(d.nav.ang)}deg)`;
      nav.querySelector('.ar').style.borderColor = d.nav.c || '';
      nav.querySelector('.ar svg').style.stroke = d.nav.c || '';
      nav.querySelector('.d').textContent = d.nav.dist || '';
      nav.querySelector('.fl').textContent = d.nav.fl || '';
      nav.querySelector('.t').textContent = d.nav.title || '';
    } else nav.classList.add('hidden');
    drawRadar();
    // сообщение (прошли мимо / локация зачищена)
    const msg = $('#msg');
    if (d.msg) {
      msg.classList.remove('hidden');
      msg.className = 'box ' + (d.msg.kind || '');
      setHtml(msg, 'msg', (d.msg.ang != null ? `<div class="ar2" style="${rot(d.msg.ang)}">${ARROW}</div>` : `<div class="ic">${esc(d.msg.icon || '🎉')}</div>`) + `<div><b>${esc(d.msg.text)}</b>${d.msg.sub ? `<small>${esc(d.msg.sub)}</small>` : ''}</div>`);
    } else { msg.classList.add('hidden'); lastKey.msg = null; }
    // «дочистить локацию»
    const cl = $('#clean');
    if (d.clean && d.clean.rows && d.clean.rows.length) {
      cl.classList.remove('hidden');
      setHtml(cl, 'clean', `<div class="h">${esc(d.clean.title)}</div>` + d.clean.rows.map(r => `<div class="r"><i style="background:${esc(r.c)}"></i>${r.ang != null ? `<span class="a" style="${rot(r.ang)}">${ARROW}</span>` : ''}<b>${esc(r.d || '')}</b><span>${esc(r.t)}</span></div>`).join(''));
    } else { cl.classList.add('hidden'); lastKey.clean = null; }
    // карточка
    const cd = $('#card');
    if (d.card) {
      cd.classList.remove('hidden');
      setHtml(cd, 'card', `${d.card.img ? `<img src="${esc(d.card.img)}" alt="">` : ''}<div class="b"><div class="tt"><i style="background:${esc(d.card.c || '#ccc')}"></i>${esc(d.card.title)}</div>${d.card.sub ? `<div class="sb">${esc(d.card.sub)}</div>` : ''}${d.card.tip ? `<div class="tp">${esc(d.card.tip)}</div>` : ''}${d.card.credit ? `<div class="cr">${esc(d.card.credit)}</div>` : ''}</div>`);
      const im = cd.querySelector('img'); if (im) im.onerror = () => im.remove();
    } else { cd.classList.add('hidden'); lastKey.card = null; }
  }

  // стрелка к цели поворачивается вместе со сдвигом значков
  function updNav() {
    if (!data || !data.nav || !data.ok || !data.mm) return;
    const tg = (data.mm.items || []).find(it => it.n);
    if (!tg) return;
    const sh = shift(), a = Math.atan2(tg.y + sh[1], tg.x + sh[0]) * 180 / Math.PI;
    if (navAng != null && Math.abs(((a - navAng + 540) % 360) - 180) < 0.7) return;
    navAng = a;
    const el = document.querySelector('#nav .ar svg');
    if (el) el.style.transform = `rotate(${a.toFixed(1)}deg)`;
  }
  let busyAnim = true;
  function loop() {
    raf = 0;
    const now = performance.now();
    // не чаще 30 кадров/с; если только пульсирует цель (персонаж стоит) — 20 кадров/с
    if (now - lastDraw < (busyAnim ? 30 : 48)) { raf = requestAnimationFrame(loop); return; }
    const dt = Math.min(100, now - lastDraw);
    lastDraw = now;
    const dec = Math.exp(-dt / 120); rsd[0] *= dec; rsd[1] *= dec;
    const anim = drawMinimap(now);
    updNav();
    const moving = !!(mo && (mo.v[0] || mo.v[1]) && Date.now() - mo.t < 400), settling = Math.abs(rsd[0]) + Math.abs(rsd[1]) > 0.0015;
    busyAnim = moving || settling;
    if (anim || busyAnim) raf = requestAnimationFrame(loop);
  }
  function kick() { busyAnim = true; if (!raf) raf = requestAnimationFrame(loop); }

  window.addEventListener('resize', () => { resize(); fullClear = true; kick(); });
  window.api.on('hud-data', (d) => { setMotion(d && d.ok && d.mo ? d.mo : null); data = d; lay = d && d.lay; navAng = null; renderCol(); kick(); });
  resize();
})();
