/* HSR Chest Overlay — переводы интерфейса.
   Русский — основной язык прямо в коде, английский — словарь в i18n-en.js.
   При английском языке MutationObserver переводит появляющийся текст и подсказки:
   сначала целиком по словарю, затем по правилам с числами, затем по известным фразам внутри строки. */
(function () {
  'use strict';
  let lang = 'ru';
  try { if (window.api && window.api.lang === 'en') lang = 'en'; } catch (e) { /* */ }
  const EN = Object.create(null);
  const RULES = []; // [RegExp, replacement] для строк с числами
  let PHRASE = null; // общий RegExp по всем фразам словаря
  const CY = /[А-Яа-яЁё]/;
  function add(dict) { for (const k in dict) EN[k] = dict[k]; PHRASE = null; }
  function rule(re, rep) { RULES.push([re, rep]); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function phrases(t) {
    if (!PHRASE) {
      const ks = Object.keys(EN).filter((k) => CY.test(k)).sort((a, b) => b.length - a.length);
      const LET = /[А-Яа-яЁёA-Za-z0-9]/;
      // границы слова проверяем только там, где фраза начинается/заканчивается буквой или цифрой
      const alt = ks.map((k) => (LET.test(k[0]) ? '(?<![А-Яа-яЁёA-Za-z0-9])' : '') + escRe(k) + (LET.test(k[k.length - 1]) ? '(?![А-Яа-яЁёA-Za-z0-9])' : ''));
      PHRASE = alt.length ? new RegExp(alt.join('|'), 'g') : /$^/;
    }
    return t.replace(PHRASE, (m) => EN[m]);
  }
  const cache = new Map();
  function tr(s) {
    if (lang !== 'en' || s == null) return s;
    const k = String(s);
    if (!CY.test(k)) return k;
    if (EN[k] != null) return EN[k];
    const c = cache.get(k); if (c != null) return c;
    const t = k.trim();
    let r;
    if (t && EN[t] != null) r = k.replace(t, EN[t]);
    else {
      let u = t;
      for (const [re, rep] of RULES) { re.lastIndex = 0; if (re.test(u)) { re.lastIndex = 0; u = u.replace(re, rep); } }
      if (CY.test(u)) u = phrases(u);
      r = k.replace(t, u);
      if (r !== k) r = r.replace(/«/g, '“').replace(/»/g, '”');
    }
    if (cache.size > 5000) cache.clear();
    cache.set(k, r);
    return r;
  }
  function T(s, vars) {
    let r = tr(s);
    if (vars) r = String(r).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
    return r;
  }
  const ATTRS = ['title', 'placeholder', 'data-title', 'data-tip', 'aria-label', 'label'];
  function applyNode(n) {
    if (lang !== 'en' || !n) return;
    if (n.nodeType === 3) {
      const v = n.nodeValue; if (!v || !CY.test(v)) return;
      const p = n.parentNode; if (p && (p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE' || p.nodeName === 'TEXTAREA' || (p.closest && p.closest('[data-noi18n]')))) return;
      const r = tr(v); if (r !== v) n.nodeValue = r;
      return;
    }
    if (n.nodeType !== 1) return;
    if (n.closest && n.closest('[data-noi18n]')) return;
    for (const a of ATTRS) { const v = n.getAttribute && n.getAttribute(a); if (v && CY.test(v)) { const r = tr(v); if (r !== v) n.setAttribute(a, r); } }
    if (n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.tagName === 'TEXTAREA') return;
    if ((n.tagName === 'INPUT' && (n.type === 'button' || n.type === 'submit')) && CY.test(n.value)) n.value = tr(n.value);
    for (let c = n.firstChild; c; c = c.nextSibling) applyNode(c);
  }
  let obs = null;
  function watch(root) {
    if (lang !== 'en' || obs) return;
    root = root || document.documentElement;
    applyNode(root);
    if (document.title && CY.test(document.title)) document.title = tr(document.title);
    obs = new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'characterData') applyNode(m.target);
        else if (m.type === 'attributes') applyNode(m.target);
        else for (const n of m.addedNodes) applyNode(n);
      }
    });
    obs.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function set(l) { lang = l === 'en' ? 'en' : 'ru'; document.documentElement.lang = lang; cache.clear(); }
  function pick(o) { if (!o || typeof o !== 'object') return o; return o[lang] || o.ru || o.en || ''; }
  function plural(n, a, b, c, en1, en2) {
    if (lang === 'en') return Math.abs(n) === 1 ? (en1 || a) : (en2 || en1 || a);
    const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c);
  }
  const confirmOrig = window.confirm, alertOrig = window.alert;
  if (lang === 'en') { window.confirm = (m) => confirmOrig.call(window, tr(m)); window.alert = (m) => alertOrig.call(window, tr(m)); }
  window.I18N = { T, tr, add, rule, set, watch, apply: applyNode, pick, plural, get lang() { return lang; }, locale: () => (lang === 'en' ? 'en-US' : 'ru-RU') };
  window.T = T;
  document.documentElement.lang = lang;
  // словарь подключается следующим скриптом; наблюдение включаем, когда страница разобрана
  if (lang === 'en') {
    const go = () => watch();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else setTimeout(go, 0);
  }
})();
