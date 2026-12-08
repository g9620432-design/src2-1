# Сборка data/portals.json: вложенные карты (2D-уровни, сны, особые помещения) и переходы к ним
import json, os, re, math, collections, struct, urllib.request, concurrent.futures as cf
os.chdir(os.path.dirname(os.path.abspath(__file__)))
ROOTS = {502: 8, 938: 9, 138: 6, 329: 7}
U = 0.7 / 1024
tree = json.load(open('tree.json'))
MP = json.load(open('../app/data/maps.json'))
MK = json.load(open('../app/data/markers.json'))
NAMES = json.load(open('../app/data/names.json'))
lt = json.load(open('label_tree_502.json'))['data']['tree']
LBL, TOP, LICON = {}, {}, {}
def lwalk(x, top):
    LBL[x['id']] = x['name']; TOP[x['id']] = top; LICON[x['id']] = x.get('icon') or ''
    for c in x.get('children') or []: lwalk(c, top)
for t in lt: lwalk(t, t['id'])

nodes = {}
def walk(x, parent=None):
    x['_p'] = parent; nodes[x['id']] = x
    for c in x.get('children') or []: walk(c, x['id'])
for t in tree: walk(t)
def root_of(i):
    a = nodes[i]
    while a['_p']: a = nodes[a['_p']]
    return a['id']
def info(i):
    try: return json.load(open(f'info_{i}.json'))['data']['info']
    except Exception: return None
def points(i):
    try: return (json.load(open(f'point_list_{i}.json')).get('data') or {}).get('point_list') or []
    except Exception: return []

ov2 = {}  # overlay id -> (map, overlay)
for m in MP['maps']:
    for o in m['overlays']: ov2[o['id']] = (m, o)

# тип метки сайта для официального label
raw2type = {}
typeLevel = {}
for r in MK['data']:
    raw2type.setdefault(r[2], r[1]); typeLevel[r[1]] = max(typeLevel.get(r[1], -1), r[5])
ruName2type = {}
for t, n in NAMES['ru'].items():
    if t in typeLevel and t not in ('o17', 'o1'): ruName2type.setdefault(n.strip().lower(), t)
CHEST_TOPS = {656, 657, 658, 16}
newTypes = {}
def map_type(label):
    raw = 'o%d' % label
    if raw in raw2type: return raw2type[raw], raw, typeLevel[raw2type[raw]]
    name = LBL.get(label, raw)
    if TOP.get(label) == 1: return 'o1', raw, 6
    if TOP.get(label) in CHEST_TOPS and re.search(r'сундук', name, re.I): return 'o17', raw, 6
    t = ruName2type.get(name.strip().lower())
    if t: return t, raw, typeLevel[t]
    lv = 0 if TOP.get(label) in (21, 18) else 6 if TOP.get(label) in CHEST_TOPS else 5
    newTypes[raw] = {'name': name, 'level': lv, 'icon': LICON.get(label, '')}
    return raw, raw, lv

# размеры превью через частичную загрузку (Range)
DIMS_FILE = 'dims.json'
DIMS = json.load(open(DIMS_FILE)) if os.path.exists(DIMS_FILE) else {}
def jpeg_dims(url):
    if url in DIMS: return DIMS[url]
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Range': 'bytes=0-65535'})
    r = urllib.request.urlopen(req, timeout=30)
    b = r.read(); total = int((r.headers.get('Content-Range') or '/0').split('/')[-1] or 0)
    if b[:8] == b'\x89PNG\r\n\x1a\n':
        w, h = struct.unpack('>II', b[16:24]); DIMS[url] = [w, h, total]; return DIMS[url]
    i = 2
    while i < len(b) - 9:
        if b[i] != 0xFF: i += 1; continue
        mk = b[i + 1]
        if mk in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack('>HH', b[i + 5:i + 9]); DIMS[url] = [w, h, total]; return DIMS[url]
        if mk in (0xD8, 0x01) or 0xD0 <= mk <= 0xD7: i += 2; continue
        L = struct.unpack('>H', b[i + 2:i + 4])[0]; i += 2 + L
    raise Exception('no SOF ' + url)

# ---------- вложенные группы ----------
groups = []
for nid, n in nodes.items():
    if n['node_type'] != 1 or not n['_p'] or root_of(nid) not in ROOTS: continue
    lv = [c for c in n.get('children') or [] if c['node_type'] == 2]
    if not lv or any(c['id'] in ov2 for c in lv): continue
    groups.append(n)
leaf2group = {c['id']: g['id'] for g in groups for c in g['children'] if c['node_type'] == 2}

# все переходы (точки с related_jump_id → лист вложенной карты)
jumps = []
for nid, n in nodes.items():
    if n['node_type'] != 2 or root_of(nid) not in ROOTS: continue
    for p in points(nid):
        j = int(p.get('related_jump_id') or 0)
        if j and j in leaf2group: jumps.append((nid, p, j))
incoming = collections.defaultdict(list)
for src, p, j in jumps: incoming[leaf2group[j]].append((src, p, j))

def main_of(leaf):  # наша основная карта, на которой лежит лист (или через родителя-вложенную)
    if leaf in ov2: return ov2[leaf][0]['mid']
    g = leaf2group.get(leaf)
    return None if g is None else ('g', g)

# ---------- данные листов ----------
leafGeo = {}
need = []
for g in groups:
    for c in g['children']:
        if c['node_type'] != 2: continue
        d = info(c['id'])
        if not d or not d.get('detail'): continue
        det = json.loads(d['detail'])
        leafGeo[c['id']] = {'det': det, 'preview': d.get('preview') or '', 'name': (c['name'] or '').strip()}
        if d.get('preview'): need.append(d['preview'])
with cf.ThreadPoolExecutor(12) as ex:
    for u, r in zip(need, ex.map(lambda u: (jpeg_dims(u) if u not in DIMS else DIMS[u]), need)): pass
json.dump(DIMS, open(DIMS_FILE, 'w'))

def leaf_overlay(lid, gname, idx, nleaves):
    G = leafGeo[lid]; det = G['det']
    W, H = det['total_size']; px, py = det.get('padding') or [0, 0]
    west0, north0 = -W / 2 * U, H / 2 * U
    name = G['name']
    if nleaves == 1: label = ''
    elif not name or name == gname or re.match(r'^\d+$', name) or gname.startswith(name): label = 'Часть %d' % (idx + 1)
    else:
        mm = re.match(r'^\s*этаж\s*(-?\d+)\s*$', name, re.I)
        label = (mm.group(1) + 'F' if not mm.group(1).startswith('-') else mm.group(1)) if mm else name
    if G['preview']:
        pw, ph, sz = DIMS[G['preview']]
        b = {'west': round(west0 + px * U, 6), 'east': round(west0 + (px + pw) * U, 6), 'north': round(north0 - py * U, 6), 'south': round(north0 - (py + ph) * U, 6)}
        img, size = G['preview'], f'{pw}x{ph}'
    else:
        sz = 0
        b = {'west': round(west0, 6), 'east': round(-west0, 6), 'north': round(north0, 6), 'south': round(-north0, 6)}
        img, size = det['slices'][0][0]['url'], f'{W}x{H}'
    nm = gname + (' · ' + (label if not re.match(r'^-?\d+F?$', label) else name) if label else '')
    return {'id': lid, 'size': size, 'label': label, 'suffix': '', 'name': {'ru': nm, 'en': nm}, 'bounds': b, 'img': img, 'bytes': sz}

def to_ll(lid, x, y):
    """точка официальной карты → lng/lat в системе координат нашей карты (лист основной или вложенной)"""
    det = json.loads(info(lid)['detail']) if lid not in leafGeo else leafGeo[lid]['det']
    W, H = det['total_size']; ox, oy = det['origin']
    X, Y = ox + x, oy + y
    if lid in leafGeo:
        return round(-W / 2 * U + X * U, 5), round(H / 2 * U - Y * U, 5)
    m, o = ov2[lid]; b = o['bounds']
    return round(b['west'] + X / W * (b['east'] - b['west']), 5), round(b['north'] - Y / H * (b['north'] - b['south']), 5)

KIND = {836: 'jump', 463: 'dream', 680: 'room', 545: 'switch', 548: 'switch'}
# --- родители и названия ---
sub = {}
for g in groups:
    gid = g['id']; inc = incoming.get(gid, [])
    kind = KIND.get(inc[0][1]['label_id'], 'switch') if inc else 'zone'
    parent = None
    for src, p, j in inc:
        mo = main_of(src)
        if isinstance(mo, int): parent = mo; break
    if parent is None and inc: parent = main_of(inc[0][0])
    if parent is None:  # по региону-родителю (related_id) — первая наша карта в нём
        rel = int(g.get('related_id') or 0)
        if rel in nodes:
            for c in nodes[rel].get('children') or []:
                if c['id'] in ov2: parent = ov2[c['id']][0]['mid']; break
    entry = inc[0][2] if inc else next(c['id'] for c in g['children'] if c['node_type'] == 2)
    sub[gid] = {'g': g, 'kind': kind, 'parent': parent, 'entry': entry, 'inc': inc}
# вложенные родители → основная карта деда
for gid, s in sub.items():
    p = s['parent']; seen = 0
    s['via'] = None
    while isinstance(p, tuple) and seen < 5:
        s['via'] = s['via'] or p[1]
        p = sub[p[1]]['parent'] if p[1] in sub else None; seen += 1
    s['main'] = p if isinstance(p, int) else None
# Амфореус: варианты помещения «рассвет» / «вечная ночь» (вход один — какой откроется, зависит от времени суток в игре)
PH_RE = re.compile(r'\s*\((рассвет|вечная ночь)\)\s*$', re.I)
for gid, s in sub.items():
    g = s['g']; nm = (g['name'] or '').strip()
    m = PH_RE.search(nm)
    ph = m.group(1).lower() if m else None
    if not ph:
        dn = collections.Counter(p.get('day_night_status') for c in g['children'] for p in points(c['id']) if p.get('day_night_status') in (1, 2))
        if dn: ph = 'рассвет' if dn.most_common(1)[0][0] == 1 else 'вечная ночь'
    s['phase'] = ph if root_of(gid) == 329 else None
    s['base'] = PH_RE.sub('', nm)
    s['alt'] = None
fl = lambda g: min(c['id'] for c in sub[g]['g']['children'])
OPP = {'рассвет': 'вечная ночь', 'вечная ночь': 'рассвет'}
for gid, s in sorted(sub.items()):
    if root_of(gid) != 329 or s['inc'] or s['alt']: continue
    best = None
    for hid, t in sub.items():
        if not t['inc'] or t['alt'] or t['g'].get('related_id') != s['g'].get('related_id') or t['base'] != s['base']: continue
        if s['phase'] and t['phase'] == s['phase']: continue
        if best is None or abs(fl(hid) - fl(gid)) < abs(fl(best) - fl(gid)): best = hid
    if best is None: continue
    t = sub[best]; s['alt'] = best; t['alt'] = gid
    if not s['phase'] and t['phase']: s['phase'] = OPP[t['phase']]
    if not t['phase'] and s['phase']: t['phase'] = OPP[s['phase']]
    if not s['phase']: s['phase'] = 'другой вариант'
for gid, s in sub.items():
    if s['alt'] and not s['inc']:
        t = sub[s['alt']]; s['kind'] = t['kind']; s['parent'] = t['parent']
for gid, s in sub.items():
    p = s['parent']; seen = 0
    s['via'] = None
    while isinstance(p, tuple) and seen < 5:
        s['via'] = s['via'] or p[1]
        p = sub[p[1]]['parent'] if p[1] in sub else None; seen += 1
    s['main'] = p if isinstance(p, int) else None
# нумерация «Двухмерный прыжок №N» по родительской карте
cnt = collections.defaultdict(int)
mapById = {m['mid']: m for m in MP['maps']}
for gid in sorted(sub):
    s = sub[gid]; g = s['g']; gname = (g['name'] or '').strip()
    generic = (not gname) or gname == 'Особое помещение'
    if s.get('name') or (s['alt'] and not s['inc']): continue
    if generic:
        base = {'jump': 'Двухмерный прыжок', 'dream': 'Сон', 'room': 'Особое помещение', 'switch': 'Особое помещение', 'zone': 'Особое помещение'}[s['kind']]
        key = (s['main'], base); cnt[key] += 1
        s['name'] = f'{base} №{cnt[key]}'
    else:
        s['name'] = s['base'] if s['phase'] else gname
    nm = s['name']
    if s['phase']: s['name'] = f"{nm} ({s['phase']})"
    if s['alt']: t = sub[s['alt']]; t['name'] = f"{nm} ({t['phase']})" if t['phase'] else nm
        

# ---------- метки во вложенных картах ----------
rows = []
WORLD = {}
for gid, s in sub.items():
    WORLD[gid] = ROOTS[root_of(gid)]
for gid, s in sub.items():
    for c in s['g']['children']:
        if c['node_type'] != 2 or c['id'] not in leafGeo: continue
        for p in points(c['id']):
            if int(p.get('display_state', 1)) == 0: continue
            t, raw, lv = map_type(p['label_id'])
            lng, lat = to_ll(c['id'], p['x_pos'], p['y_pos'])
            row = ['h%d' % p['id'], t, raw, gid, c['id'], lv, lng, lat]
            rows.append(row)

# ---------- переходы: сопоставляем с метками сайта ----------
site = collections.defaultdict(list)
for r in MK['data']:
    if r[2] in ('o836', 'o463', 'o545', 'o548', 'o680'): site[(r[4], r[2])].append(r)
portals = []
used = set(); dists = []; unmatched = 0
for src, p, j in jumps:
    gid = leaf2group[j]
    if src in leafGeo:
        mid = leaf2group[src]; marker = 'h%d' % p['id']
        lng, lat = to_ll(src, p['x_pos'], p['y_pos'])
    else:
        mid = ov2[src][0]['mid']
        lng, lat = to_ll(src, p['x_pos'], p['y_pos'])
        raw = 'o%d' % p['label_id']
        best, bd = None, 1e9
        for r in site.get((src, raw), []):
            if r[0] in used: continue
            d = math.hypot(r[6] - lng, r[7] - lat)
            if d < bd: best, bd = r, d
        if best is not None and bd < 45 * U:
            used.add(best[0]); marker = best[0]; dists.append(bd / U)
            lng, lat = best[6], best[7]
        else:
            unmatched += 1
            t, raw2, lv = map_type(p['label_id'])
            marker = 'h%d' % p['id']
            rows.append([marker, t, raw2, mid, src, lv, lng, lat])
    portals.append({'id': marker, 'mid': mid, 'sid': src, 'to': gid, 'toSid': j, 'kind': KIND.get(p['label_id'], 'switch')})

submaps = []
for gid in sorted(sub):
    s = sub[gid]; g = s['g']
    lv = [c for c in g['children'] if c['node_type'] == 2 and c['id'] in leafGeo]
    if not lv: continue
    ovs = [leaf_overlay(c['id'], s['name'], i, len(lv)) for i, c in enumerate(lv)]
    submaps.append({'mid': gid, 'wid': WORLD[gid], 'key': 'hoyo_%d' % gid, 'pre': s['entry'], 'overlays': ovs,
                    'name': {'ru': s['name'], 'en': s['name']},
                    'sub': {'parent': s['main'], 'via': s['via'], 'kind': s['kind'], 'alt': s['alt'], 'phase': s['phase'], 'src': 'hoyolab'}})
okIds = {m['mid'] for m in submaps}
rows = [r for r in rows if r[3] in okIds or r[3] in mapById]
portals = [p for p in portals if p['to'] in okIds]
names = {raw: v['name'] for raw, v in newTypes.items()}
# названия сырых типов (для подписи сундуков/книг)
for r in rows:
    if r[2] not in NAMES['ru'] and r[2] not in names:
        names[r[2]] = LBL.get(int(r[2][1:]), r[2])
out = {'note': 'Вложенные карты (2D-уровни Двумернии и Звездограда, сны Пенаконии, особые помещения Амфореуса) по данным интерактивной карты HoYoLAB',
       'version': 1, 'maps': submaps, 'portals': portals,
       'headers': MK['headers'], 'data': rows,
       'types': {raw: {'level': v['level'], 'icon': v['icon']} for raw, v in newTypes.items()},
       'names': names}
json.dump(out, open('../app/data/portals.json', 'w'), ensure_ascii=False, separators=(',', ':'))
kinds = collections.Counter(m['sub']['kind'] for m in submaps)
print('submaps', len(submaps), dict(kinds), 'rows', len(rows), 'portals', len(portals), 'matched', len(dists), 'unmatched', unmatched,
      'dist med %.1f max %.1f' % (sorted(dists)[len(dists) // 2], max(dists)) if dists else '')
print('noparent', [m['mid'] for m in submaps if not m['sub']['parent']])
print('newTypes', {k: v['name'] for k, v in newTypes.items()})
print('bytes total MB', sum(o['bytes'] for m in submaps for o in m['overlays']) / 1e6)
print('size', os.path.getsize('../app/data/portals.json'))
