// HSR Chest Overlay — сервер привязки ключей к компьютерам (автор: z1kzak).
// Бесплатно работает на Cloudflare Workers. Нужно: KV-хранилище с именем привязки LIC и секрет ADMIN_TOKEN (пароль для страницы /admin).
// Необязательно: переменная LIMIT — на скольких компьютерах можно активировать один ключ (по умолчанию 2).
// Программа обращается сюда, только если в app-release.json есть "licenseServer": "https://….workers.dev".

const DAY = 864e5;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const okId = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(s);
const limitOf = (env) => Math.max(1, Math.min(20, parseInt(env.LIMIT, 10) || 2));
async function getRec(env, id) { const r = await env.LIC.get('k:' + id, 'json'); return r && typeof r === 'object' ? r : null; }
async function putRec(env, id, rec) { await env.LIC.put('k:' + id, JSON.stringify(rec)); }

async function activate(req, env) {
  let b; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  const id = b && b.id, m = b && b.m;
  if (!okId(id) || !okId(m)) return json({ ok: false, error: 'bad' }, 400);
  const now = Date.now(), LIMIT = limitOf(env);
  let rec = await getRec(env, id);
  if (rec && rec.revoked) return json({ ok: false, error: 'revoked' });
  if (!rec) rec = { m: [], first: 0, at: now };
  const days = b.kind === 'days';
  let changed = false;
  if (!rec.m.includes(m)) {
    if (rec.m.length >= LIMIT) return json({ ok: false, error: 'limit', n: LIMIT });
    rec.m.push(m); rec.last = now; changed = true;
  }
  if (days && !rec.first) {
    // ключ на N дней: срок идёт с первой активации (или с конца прежнего ключа, если его продлевают)
    const s = +b.start || 0;
    rec.first = s > now && s < now + 366 * DAY ? s : now; changed = true;
  }
  if (changed && b.v) rec.v = String(b.v).slice(0, 12);
  if (changed) await putRec(env, id, rec);
  return json({ ok: true, first: days ? rec.first : 0, n: rec.m.length, limit: LIMIT });
}

// ---------- 2.1: облачная синхронизация прогресса между компьютерами одного ключа ----------
// Хранится сжатый прогресс под ключом 's:'+t, где t — хэш от самого ключа (сервер ключ не знает и прочитать данные чужого ключа нельзя).
const SYNC_MAX = 900 * 1024;
async function sync(req, env) {
  let b; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  const id = b && b.id, m = b && b.m, t = b && b.t;
  if (!okId(id) || !okId(m) || typeof t !== 'string' || !/^[A-Za-z0-9_-]{24,64}$/.test(t)) return json({ ok: false, error: 'bad' }, 400);
  const rec = await getRec(env, id);
  if (!rec || !Array.isArray(rec.m) || !rec.m.includes(m)) return json({ ok: false, error: 'key' }, 403);
  if (rec.revoked) return json({ ok: false, error: 'revoked' }, 403);
  const cur = await env.LIC.get('s:' + t, 'json');
  if (b.op === 'get') return json({ ok: true, z: cur ? cur.z : null, at: cur ? cur.at : 0 });
  if (b.op !== 'put' || typeof b.z !== 'string') return json({ ok: false, error: 'bad' }, 400);
  if (b.z.length > SYNC_MAX) return json({ ok: false, error: 'size' }, 413);
  // кто-то успел записать раньше — клиент объединит и повторит
  if (cur && b.prev != null && +b.prev !== +cur.at) return json({ ok: false, error: 'conflict', z: cur.z, at: cur.at });
  const at = Date.now();
  await env.LIC.put('s:' + t, JSON.stringify({ z: b.z, at, m }));
  return json({ ok: true, at });
}

// ---------- 2.1: отчёты о сбоях (только с согласия пользователя), хранятся 30 дней ----------
const hits = new Map();
async function report(req, env) {
  const ip = req.headers.get('cf-connecting-ip') || '?', now = Date.now();
  const h = hits.get(ip) || { n: 0, at: now };
  if (now - h.at > 3600e3) { h.n = 0; h.at = now; }
  if (++h.n > 5) return json({ ok: false, error: 'often' }, 429);
  hits.set(ip, h); if (hits.size > 5000) hits.clear();
  const text = await req.text();
  if (text.length > 16000) return json({ ok: false, error: 'size' }, 413);
  let b; try { b = JSON.parse(text); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  const clean = (v, n) => String(v == null ? '' : v).slice(0, n);
  const r = { v: clean(b.v, 16), os: clean(b.os, 60), cores: +b.cores || 0, ram: +b.ram || 0, lite: !!b.lite, gpu: !!b.gpu, lang: clean(b.lang, 5), where: clean(b.where, 60), msg: clean(b.msg, 600), log: clean(b.log, 4000), at: now };
  await env.LIC.put('r:' + (9999999999999 - now) + ':' + Math.random().toString(36).slice(2, 6), JSON.stringify(r), { expirationTtl: 30 * 86400 });
  return json({ ok: true });
}

// ---------- страница автора: /admin ----------
async function admin(req, env) {
  let b; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  if (!env.ADMIN_TOKEN || !b || b.token !== env.ADMIN_TOKEN) return json({ ok: false, error: 'token' }, 403);
  if (b.action === 'list') {
    const l = await env.LIC.list({ prefix: 'k:', limit: 1000 });
    const out = [];
    for (const k of l.keys.slice(-60)) { const r = await getRec(env, k.name.slice(2)); if (r) out.push({ id: k.name.slice(2), n: r.m.length, first: r.first || 0, at: r.at || 0, last: r.last || 0, revoked: !!r.revoked }); }
    out.sort((a, b2) => (b2.last || b2.at) - (a.last || a.at));
    return json({ ok: true, list: out, total: l.keys.length, limit: limitOf(env) });
  }
  if (b.action === 'reports') {
    const l = await env.LIC.list({ prefix: 'r:', limit: 50 });
    const out = [];
    for (const k of l.keys) { const r = await env.LIC.get(k.name, 'json'); if (r) out.push(r); }
    return json({ ok: true, reports: out });
  }
  const id = b.id; if (!okId(id)) return json({ ok: false, error: 'id' }, 400);
  let rec = await getRec(env, id);
  if (b.action === 'reset') { if (rec) { rec.m = []; await putRec(env, id, rec); } }
  else if (b.action === 'revoke') { rec = rec || { m: [], first: 0, at: Date.now() }; rec.revoked = 1; await putRec(env, id, rec); }
  else if (b.action === 'unrevoke') { if (rec) { delete rec.revoked; await putRec(env, id, rec); } }
  else if (b.action !== 'show') return json({ ok: false, error: 'action' }, 400);
  rec = await getRec(env, id);
  return json({ ok: true, id, found: !!rec, n: rec ? rec.m.length : 0, first: rec ? rec.first || 0 : 0, at: rec ? rec.at || 0 : 0, revoked: !!(rec && rec.revoked), limit: limitOf(env) });
}

const PAGE = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ключи HSR Chest Overlay</title>
<style>body{margin:0;font:15px/1.5 system-ui,Segoe UI,Arial;background:#120c33;color:#f3f0ff}main{max-width:720px;margin:0 auto;padding:28px 18px}
h1{font-size:22px;margin:0 0 4px}p{color:#cfc6f5}input,textarea{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid #4a3d8f;background:#1d1550;color:#fff;font:inherit;margin:6px 0 12px}
button{padding:10px 16px;border-radius:10px;border:0;background:#7c5cff;color:#fff;font:600 14px system-ui;cursor:pointer;margin:0 6px 8px 0}button.g{background:#2c2470}button.r{background:#c23b58}
.box{background:#1a1347;border:1px solid #3a2f80;border-radius:14px;padding:14px 16px;margin-top:14px;white-space:pre-wrap}table{width:100%;border-collapse:collapse;font-size:13.5px}td,th{padding:6px 8px;border-bottom:1px solid #2c2470;text-align:left}</style></head>
<body><main><h1>Ключи HSR Chest Overlay</h1><p>Здесь можно посмотреть, на скольких компьютерах активирован ключ, сбросить привязку (если покупатель сменил компьютер) или отключить ключ.</p>
<label>Пароль (ADMIN_TOKEN)<input id="t" type="password" autocomplete="current-password"></label>
<label>Ключ покупателя (HSRO-…) или его ID<textarea id="k" rows="3" spellcheck="false"></textarea></label>
<button onclick="go('show')">Показать</button><button class="g" onclick="go('reset')">Сбросить компьютеры</button><button class="r" onclick="go('revoke')">Отключить ключ</button><button class="g" onclick="go('unrevoke')">Включить снова</button><button class="g" onclick="go('list')">Последние активации</button><button class="g" onclick="go('reports')">Отчёты о сбоях</button>
<div class="box" id="o">—</div></main>
<script>
const $=(i)=>document.getElementById(i);$('t').value=sessionStorage.t||'';
const d=(t)=>t?new Date(t).toLocaleString('ru-RU'):'—';
async function keyId(s){s=s.trim();const m=s.match(/HSRO-([A-Za-z0-9_-]{90,})/i);if(!m)return s.replace(/\\s+/g,'');
const b=atob(m[1].replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((m[1].length+3)%4));const u=Uint8Array.from(b,(c)=>c.charCodeAt(0));
const h=new Uint8Array(await crypto.subtle.digest('SHA-256',u.slice(u.length-64)));return btoa(String.fromCharCode(...h)).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'').slice(0,8);}
async function go(action){const token=$('t').value;sessionStorage.t=token;const id=action==='list'||action==='reports'?'':await keyId($('k').value);
if(action!=='list'&&action!=='reports'&&!id){$('o').textContent='Вставьте ключ или ID';return}
if((action==='reset'||action==='revoke')&&!confirm(action==='reset'?'Сбросить привязку ключа '+id+' ко всем компьютерам?':'Отключить ключ '+id+'? Программа у покупателя перестанет работать.'))return;
$('o').textContent='…';const r=await fetch('/admin',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,id,action})}).then((x)=>x.json()).catch(()=>({ok:false,error:'net'}));
if(!r.ok){$('o').textContent=r.error==='token'?'Неверный пароль':'Ошибка: '+r.error;return}
if(action==='reports'){const e=(x)=>String(x).replace(/[&<>]/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);$('o').innerHTML=r.reports.length?'Отчёты за 30 дней (новые сверху):'+r.reports.map((x)=>'<details><summary>'+d(x.at)+' · v'+e(x.v)+' · '+e(x.where)+' · '+e(x.msg.slice(0,90))+'</summary><pre style="white-space:pre-wrap;font-size:12px">'+e('Windows '+x.os+' · ядер '+x.cores+' · ОЗУ '+x.ram+' ГБ'+(x.lite?' · лёгкий режим':'')+(x.gpu?' · без видеокарты':'')+'\n'+x.msg+'\n\n'+x.log)+'</pre></details>').join(''):'Отчётов нет — всё работает 🙂';return}
if(action==='list'){$('o').innerHTML='Всего ключей: '+r.total+' (показаны последние)<table><tr><th>ID</th><th>Компьютеров</th><th>Первая активация</th><th></th></tr>'+r.list.map((x)=>'<tr><td>'+x.id+'</td><td>'+x.n+' из '+r.limit+'</td><td>'+d(x.first||x.at)+'</td><td>'+(x.revoked?'отключён':'')+'</td></tr>').join('')+'</table>';return}
$('o').textContent=!r.found?'Ключ '+r.id+' ещё ни разу не активировали.':'Ключ '+r.id+'\\nКомпьютеров: '+r.n+' из '+r.limit+'\\nПервая активация: '+d(r.first||r.at)+(r.revoked?'\\nКЛЮЧ ОТКЛЮЧЁН':'')+(action==='reset'?'\\n\\nПривязка сброшена — покупатель может активировать ключ заново.':'');}
</script></body></html>`;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/activate' && req.method === 'POST') return await activate(req, env);
      if (url.pathname === '/admin' && req.method === 'POST') return await admin(req, env);
      if (url.pathname === '/sync' && req.method === 'POST') return await sync(req, env);
      if (url.pathname === '/report' && req.method === 'POST') return await report(req, env);
      if (url.pathname === '/admin') return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
      if (url.pathname === '/' || url.pathname === '/health') return json({ ok: true, service: 'hsro-license', kv: !!env.LIC, v: 2 });
      return json({ ok: false, error: 'not found' }, 404);
    } catch (e) {
      return json({ ok: false, error: 'server' }, 500);
    }
  },
};
