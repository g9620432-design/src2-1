/* Радар: направление и относительное расстояние до ближайших сундуков (рисуется рядом с мини-картой) */
(function () {
  'use strict';
  const cv = document.getElementById('c');
  const ctx = cv.getContext('2d');
  let data = null;
  const rgb = (h, def) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); if (!m) return def; const n = parseInt(m[1], 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  // логарифмическая шкала: близкие метки разнесены, дальние прижаты к краю
  function rad(d, edge, R) {
    const d0 = edge * 0.5, dMax = edge * 6;
    return R * Math.min(1, Math.log(1 + d / d0) / Math.log(1 + dMax / d0));
  }

  function draw() {
    const W = innerWidth, H = innerHeight;
    ctx.clearRect(0, 0, W, H);
    if (!data) return;
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 10;
    const ok = !!data.ok;
    const th = data.theme || {};
    const G = rgb(th.gold, '240,195,94'), Tq = rgb(th.teal, '69,208,191'), B = rgb(th.bg, '12,14,20');
    ctx.save();
    ctx.globalAlpha = ok ? 1 : 0.55;
    // фон
    ctx.beginPath(); ctx.arc(cx, cy, R + 6, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${B},.55)`; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = `rgba(${G},.55)`; ctx.stroke();
    const edge = data.edge || 150;
    // кольца: «рядом» и «край мини-карты»
    const rings = [[edge * 0.25, 'рядом'], [edge, 'край мини-карты'], [edge * 3, '×3']];
    ctx.font = '600 9px "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'center';
    for (const [d, label] of rings) {
      const r = rad(d, edge, R);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.setLineDash(d === edge ? [] : [2, 3]);
      ctx.strokeStyle = d === edge ? `rgba(${Tq},.55)` : 'rgba(255,255,255,.18)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.setLineDash([]);
      if (R > 60 && d === edge) { ctx.fillStyle = `rgba(${Tq},.75)`; ctx.fillText(label, cx, cy - r - 2); }
    }
    // север
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '700 10px "Segoe UI", Arial, sans-serif';
    ctx.fillText('С', cx, cy - R + 4);
    // игрок
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fillStyle = ok ? `rgb(${Tq})` : '#888'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.stroke();
    if (!ok) {
      ctx.fillStyle = '#e6e8ee'; ctx.font = '600 11px "Segoe UI", Arial, sans-serif';
      ctx.fillText('нет позиции', cx, cy + 18);
      ctx.restore();
      return;
    }
    const items = (data.items || []).slice().reverse(); // ближайший рисуем последним (сверху)
    items.forEach((it, idx) => {
      const ang = Math.atan2(it.dy, it.dx);
      const d = Math.hypot(it.dx, it.dy);
      const r = Math.max(9, rad(d, edge, R));
      const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
      const first = idx === items.length - 1;
      const far = d > edge * 6;
      ctx.beginPath();
      if (far) {
        // стрелка на краю
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.moveTo(6, 0); ctx.lineTo(-5, -5); ctx.lineTo(-2, 0); ctx.lineTo(-5, 5); ctx.closePath();
        ctx.restore();
      } else ctx.arc(x, y, first ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = it.color || '#f0c35e'; ctx.fill();
      ctx.lineWidth = first ? 2 : 1.2; ctx.strokeStyle = first ? '#fff' : 'rgba(0,0,0,.75)'; ctx.stroke();
      if (first) {
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y);
        ctx.setLineDash([3, 3]); ctx.strokeStyle = `rgba(${G},.7)`; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
      }
    });
    // подпись ближайшего
    const n = data.items && data.items[0];
    if (n && R > 55) {
      const d = Math.hypot(n.dx, n.dy) / edge;
      const txt = d < 0.25 ? 'рядом' : d < 1 ? 'на мини-карте' : `×${d.toFixed(1)} мини-карты`;
      ctx.font = '600 10px "Segoe UI", Arial, sans-serif'; ctx.fillStyle = '#e6e8ee';
      ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 3;
      ctx.strokeText(txt, cx, cy + R - 4); ctx.fillText(txt, cx, cy + R - 4);
    }
    ctx.restore();
  }

  window.addEventListener('resize', resize);
  window.api.on('radar-data', (d) => { data = d; draw(); });
  resize();
})();
