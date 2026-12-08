/* Темы оформления HSR Chest Overlay. Цвета задаются CSS-переменными. */
(function () {
  'use strict';
  const base = { mapbg: '#0b0d13', ink: '#1b1405', red: '#ff6b6b', blue: '#6aa8ff', green: '#5fd38a' };
  const THEMES = [
    { id: 'express', name: 'Звёздный экспресс', desc: 'Тёмно-синий с золотом', v: { bg: '#0f1118', bg2: '#161a24', bg3: '#1e2330', bg4: '#252b3b', line: '#2a3142', line2: '#3c4660', text: '#e6e8ee', dim: '#9aa3b5', dimmer: '#6b7387', gold: '#f0c35e', teal: '#45d0bf', title1: '#1a1f2b', title2: '#141824', note: '#1b2131' } },
    { id: 'herta', name: 'Станция «Герта»', desc: 'Фиолетовый и голубой', v: { bg: '#120f1c', bg2: '#1a1528', bg3: '#241d36', bg4: '#2c2442', line: '#352a4e', line2: '#4b3d6c', text: '#ece8f6', dim: '#aba1c6', dimmer: '#786e95', gold: '#c7a0ff', teal: '#6fe0ff', title1: '#231a37', title2: '#171226', note: '#1f1930', ink: '#1a0f2b', mapbg: '#0d0b14' } },
    { id: 'jarilo', name: 'Ярило-VI', desc: 'Лёд и сталь Белобога', v: { bg: '#0c131a', bg2: '#122029', bg3: '#192a36', bg4: '#203445', line: '#263f4f', line2: '#36576b', text: '#e8f3f9', dim: '#9fb7c6', dimmer: '#6b8596', gold: '#8fd6ff', teal: '#e2f4ff', title1: '#182a36', title2: '#101d26', note: '#152430', ink: '#06202e', mapbg: '#0a1015' } },
    { id: 'luofu', name: 'Лофу Сяньчжоу', desc: 'Нефрит и золото', v: { bg: '#0b1512', bg2: '#10201b', bg3: '#172b24', bg4: '#1d352c', line: '#244036', line2: '#33594b', text: '#e8f3ed', dim: '#9fbcad', dimmer: '#6c8b7d', gold: '#e9c46b', teal: '#4fd6a8', title1: '#173029', title2: '#0f1e19', note: '#13251f', ink: '#231804', mapbg: '#09100d' } },
    { id: 'penacony', name: 'Пенакония', desc: 'Розовый неон мира грёз', v: { bg: '#170e1b', bg2: '#201426', bg3: '#2b1b32', bg4: '#34213c', line: '#40294a', line2: '#5a3a67', text: '#f7eaf4', dim: '#c6a7be', dimmer: '#8f7089', gold: '#ff9bd6', teal: '#ffd36e', title1: '#2c1834', title2: '#1c1022', note: '#25172b', ink: '#2b0b1f', mapbg: '#100a12' } },
    { id: 'amphoreus', name: 'Амфореус', desc: 'Светлая: мрамор и бронза', light: true, v: { bg: '#f3efe6', bg2: '#ebe5d8', bg3: '#e0d8c7', bg4: '#d6ccb8', line: '#cdc2ac', line2: '#b5a789', text: '#2a251d', dim: '#655c4d', dimmer: '#8a806c', gold: '#a8741c', teal: '#21808b', title1: '#f8f5ee', title2: '#e8e1d2', note: '#e9e2d3', ink: '#ffffff', mapbg: '#1b1d22', red: '#c83e3e', blue: '#2f6fc9', green: '#2f9a5a' } },
    { id: 'planar', name: 'Двумерния', desc: 'Неон: голубой и пурпурный', v: { bg: '#08091a', bg2: '#0e1024', bg3: '#161a33', bg4: '#1d2240', line: '#252b4d', line2: '#383f6e', text: '#eef0ff', dim: '#a0a6d2', dimmer: '#6b709c', gold: '#ff4fd8', teal: '#3ef0ff', title1: '#141838', title2: '#0b0d22', note: '#121633', ink: '#25041e', mapbg: '#07081a' } },
    { id: 'contrast', name: 'Высокий контраст', desc: 'Чёрный и ярко-жёлтый', v: { bg: '#000000', bg2: '#0b0b0b', bg3: '#171717', bg4: '#222222', line: '#5c5c5c', line2: '#8a8a8a', text: '#ffffff', dim: '#dcdcdc', dimmer: '#ababab', gold: '#ffe600', teal: '#00e5ff', title1: '#111111', title2: '#000000', note: '#121212', ink: '#000000', mapbg: '#000000' } },
  ];
  const hexRgb = (h) => {
    let s = String(h || '').replace('#', '');
    if (s.length === 3) s = s.split('').map(c => c + c).join('');
    const n = parseInt(s, 16);
    return isNaN(n) ? '240,195,94' : `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  };
  const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  function themeById(id) { return THEMES.find(t => t.id === id) || THEMES[0]; }
  function resolve(cfg) {
    cfg = cfg || {};
    const t = themeById(cfg.id);
    const v = { ...base, ...t.v };
    if (isHex(cfg.accent)) v.gold = cfg.accent;
    if (isHex(cfg.accent2)) v.teal = cfg.accent2;
    return { t, v };
  }
  function apply(cfg, root) {
    const { t, v } = resolve(cfg);
    const st = (root || document.documentElement).style;
    for (const [k, val] of Object.entries(v)) st.setProperty('--' + k, val);
    st.setProperty('--gold-rgb', hexRgb(v.gold));
    st.setProperty('--teal-rgb', hexRgb(v.teal));
    st.setProperty('--bg-rgb', hexRgb(v.bg));
    st.setProperty('--bg2-rgb', hexRgb(v.bg2));
    st.setProperty('--uiz', String(Math.min(1.3, Math.max(0.85, Number(cfg && cfg.zoom) || 1))));
    const cl = document.documentElement.classList;
    cl.toggle('theme-light', !!t.light);
    cl.toggle('stars', !(cfg && cfg.stars === false));
    cl.remove('r-sharp', 'r-round');
    if (cfg && (cfg.radius === 'sharp' || cfg.radius === 'round')) cl.add('r-' + cfg.radius);
    document.documentElement.dataset.theme = t.id;
    return { t, v };
  }
  window.HSRThemes = { THEMES, themeById, resolve, apply, hexRgb };
})();
