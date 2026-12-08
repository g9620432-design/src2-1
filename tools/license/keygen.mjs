// Создание ключа активации HSR Chest Overlay (для автора).
// node keygen.mjs --key license-private.pem --name "Подписчики Boosty" [--kind sub|personal] [--until 2026-12-10 | --forever | --days 7]
// --days N — ключ на N дней с первой активации (формат 2, нужна программа 1.9+)
import fs from 'node:fs';
import crypto from 'node:crypto';
const a = Object.fromEntries(process.argv.slice(2).reduce((r, x, i, all) => { if (x.startsWith('--')) r.push([x.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]); return r; }, []));
const EPOCH = Date.UTC(2024, 0, 1), DAY = 864e5;
const day = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - EPOCH) / DAY);
const today = new Date().toISOString().slice(0, 10);
let nm = ''; for (const ch of String(a.name || '').trim()) { if (Buffer.byteLength(nm + ch) > 48) break; nm += ch; }
const name = Buffer.from(nm, 'utf8');
const p = Buffer.alloc(6 + name.length);
const days = +a.days | 0;
if (days) { p[0] = 2; p[1] = 3; p.writeUInt16BE(days, 2); }
else { p[0] = 1; p[1] = a.kind === 'sub' ? 1 : 2; p.writeUInt16BE(a.forever || !a.until ? 0 : day(a.until), 2); }
p.writeUInt16BE(day(a.issued || today), 4);
name.copy(p, 6);
const sig = crypto.sign(null, p, crypto.createPrivateKey(fs.readFileSync(a.key || 'license-private.pem')));
const key = 'HSRO-' + Buffer.concat([p, sig]).toString('base64url');
const id = crypto.createHash('sha256').update(sig).digest('base64url').slice(0, 8);
console.log(a.json ? JSON.stringify({ key, id }) : `${key}\nID: ${id}`);
