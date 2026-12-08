# Собирает hsrpack/landing.html (русская) и hsrpack/landing-en.html (английская): картинки внутрь страницы (base64), перевод — en.txt
import base64, os, re
H = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(H, 'landing.src.html'), encoding='utf-8').read()
IMG = [('icon', 'icon.png', 'image/png'), ('home', 'home-3d.jpg', 'image/jpeg'), ('warps', 'warps.jpg', 'image/jpeg'), ('plan', 'plan.jpg', 'image/jpeg'), ('today', 'today-keep.jpg', 'image/jpeg'), ('overlay', 'overlay.jpg', 'image/jpeg'), ('chars', 'chars.jpg', 'image/jpeg')]
EN = []
for line in open(os.path.join(H, 'en.txt'), encoding='utf-8'):
    line = line.rstrip('\n')
    if ' ||| ' in line: a, b = line.split(' ||| ', 1); EN.append((a, b))
EN.sort(key=lambda x: -len(x[0]))
def build(lang):
    s = src
    if lang == 'en':
        for a, b in EN:
            if a not in s: raise SystemExit('нет в странице: ' + a[:80])
            s = s.replace(a, b)
        s = s.replace('{{otherLang}}', './').replace('{{otherCode}}', 'ru').replace('{{otherName}}', 'Русский')
        s = re.sub(r'(\d+) ₽', r'\1 RUB', s)
        left = re.findall(r'[А-Яа-яЁё][^<>"\']{0,40}', re.sub(r'Русский', '', s.split('<script>')[0]))
        if left: raise SystemExit('не переведено: ' + ' | '.join(left[:10]))
    else:
        s = s.replace('{{otherLang}}', 'en.html').replace('{{otherCode}}', 'en').replace('{{otherName}}', 'English')
    for k, f, mime in IMG:
        b = base64.b64encode(open(os.path.join(H, f), 'rb').read()).decode()
        s = s.replace('{{%s}}' % k, 'data:%s;base64,%s' % (mime, b))
    assert '{{' not in s
    out = os.path.join(H, '..', '..', 'hsrpack', 'landing.html' if lang == 'ru' else 'landing-en.html')
    open(out, 'w', encoding='utf-8').write(s)
    print(out, len(s))
build('ru'); build('en')
