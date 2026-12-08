import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
# Словарь интерфейса RU→EN: строки «русский ||| english» в en_*.txt → app/renderer/i18n-en.js
have={}
for f in ['en_launcher.txt','en_hsr.txt','en_app1.txt','en_app2.txt','en_v17.txt','en_v18.txt','en_v19.txt','en_v20.txt','en_v21.txt']:
    for l in open(os.path.join(HERE,f),encoding='utf-8'):
        l=l.rstrip('\n')
        if ' ||| ' in l:
            k,v=l.split(' ||| ',1); have[k.strip()]=v.strip()
js='''/* HSR Chest Overlay — English dictionary. Keys are the Russian source strings. */
(function () {
  'use strict';
  const I18N = window.I18N; if (!I18N) return;
  I18N.add(%s);
  // строки с числами и временем
  I18N.rule(/(^|\\s)в (\\d{1,2}:\\d{2})/g, '$1at $2');
  I18N.rule(/^≈?(\\d+) м$/, (m) => m.replace(' м', ' m'));
  if (I18N.lang === 'en') { if (document.body) I18N.watch(); else document.addEventListener('DOMContentLoaded', () => I18N.watch(), { once: true }); }
})();
''' % json.dumps(have, ensure_ascii=False, indent=0)
open(os.path.join(HERE,'..','..','app','renderer','i18n-en.js'),'w',encoding='utf-8').write(js)
print(len(have))
