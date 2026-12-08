# Печатает русские строки из T('...') / pl(...) в указанных файлах, которых ещё нет в словаре en_*.txt
import re, sys, glob, os
D = os.path.dirname(os.path.abspath(__file__))
known = set()
for f in glob.glob(D + '/en_*.txt'):
    for line in open(f, encoding='utf-8'):
        if '|||' in line and not line.startswith('#'):
            known.add(line.split('|||')[0].strip())
# также строки, уже зашитые в i18n-en.js
js = open(D + '/../../app/renderer/i18n-en.js', encoding='utf-8').read()
out = []
for fn in sys.argv[1:]:
    s = open(fn, encoding='utf-8').read()
    for m in re.finditer(r"""(?:\bT|\bTT|\bTL|\bpl|plural)\(\s*(?:[^'"`()]*?,\s*)?'((?:[^'\\]|\\.)*)'""", s):
        t = m.group(1)
        if re.search('[А-Яа-яЁё]', t) and t not in known and t not in out: out.append(t)
    for m in re.finditer(r"""pl\([^)]*?'([^']*)',\s*'([^']*)',\s*'([^']*)'""", s):
        for t in m.groups():
            if re.search('[А-Яа-яЁё]', t) and t not in known and t not in out: out.append(t)
    # объекты NAMES/SHORT/REG/VIEWS: 'строка'
    for m in re.finditer(r"""(?:NAMES|SHORT|REG|VIEWS|CH|SERVERS)\s*=\s*([\[{].*?[\]}]);""", s, re.S):
        for t in re.findall(r"'([^']*[А-Яа-яЁё][^']*)'", m.group(1)):
            if t not in known and t not in out: out.append(t)
for t in out: print(t)
