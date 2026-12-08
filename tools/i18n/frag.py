import re,sys,json
CY=re.compile(r'[А-Яа-яЁё]')
def strip_interp(s):
    # replace ${...} with balanced braces by \0
    out=[];i=0
    while i<len(s):
        if s.startswith('${',i):
            d=0;j=i+1
            while j<len(s):
                if s[j]=='{': d+=1
                elif s[j]=='}':
                    d-=1
                    if d==0: break
                j+=1
            out.append('\0'); i=j+1
        else: out.append(s[i]); i+=1
    return ''.join(out)
def literals(src):
    # tokenize JS: strings and templates (template nested handled by strip)
    res=[];i=0;n=len(src)
    while i<n:
        c=src[i]
        if c=='/' and i+1<n and src[i+1]=='/':
            j=src.find('\n',i); i = n if j<0 else j; continue
        if c=='/' and i+1<n and src[i+1]=='*':
            j=src.find('*/',i+2); i = n if j<0 else j+2; continue
        if c in "'\"":
            j=i+1
            while j<n and src[j]!=c and src[j]!='\n':
                if src[j]=='\\': j+=1
                j+=1
            res.append(src[i+1:j]); i=j+1; continue
        if c=='`':
            j=i+1;d=0
            while j<n:
                if src[j]=='\\': j+=2; continue
                if src.startswith('${',j): d+=1; j+=2; continue
                if src[j]=='}' and d>0: d-=1; j+=1; continue
                if src[j]=='`' and d==0: break
                if src[j]=='`' and d>0:
                    # nested template: skip to its end
                    k=j+1
                    while k<n and src[k]!='`':
                        if src[k]=='\\': k+=1
                        k+=1
                    j=k+1; continue
                j+=1
            res.append(src[i+1:j]); 
            # also inner literals inside ${} parts
            res.extend(literals_inner(src[i+1:j]))
            i=j+1; continue
        i+=1
    return res
def literals_inner(t):
    out=[]
    for m in re.finditer(r'\$\{',t):
        pass
    # crude: find quoted strings inside ${...}
    for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`",t):
        x=m.group(1) or m.group(2) or m.group(3) or ''
        if CY.search(x): out.append(x)
    return out
def frags(lit):
    s=strip_interp(lit)
    s=s.replace('\\n','\n').replace("\\'","'").replace('\\"','"')
    fr=[]
    for m in re.finditer(r'(?:title|placeholder|data-tip|data-title|aria-label|label|alt)=(["\'])(.*?)\1',s):
        fr.extend(m.group(2).split('\0'))
    s=re.sub(r'<[^<>]*>','\0',s)
    s=re.sub(r'&[a-z]+;',' ',s)
    for p in s.split('\0'): fr.extend(p.split('\n'))
    out=[]
    for f in fr:
        f=f.strip().strip('·').strip()
        if CY.search(f): out.append(f)
    return out
allf={}
for f in sys.argv[1:]:
    src=open(f,encoding='utf-8').read()
    if f.endswith('.html'):
        src2=re.sub(r'<script[\s\S]*?</script>|<style[\s\S]*?</style>|<!--[\s\S]*?-->','',src)
        for x in frags(src2.replace('`','')): allf.setdefault(x,f.split('/')[-1])
        for sc in re.findall(r'<script>([\s\S]*?)</script>',src):
            for l in literals(sc):
                for x in frags(l): allf.setdefault(x,f.split('/')[-1])
    else:
        for l in literals(src):
            if CY.search(l):
                for x in frags(l): allf.setdefault(x,f.split('/')[-1])
json.dump(allf,open('/data/sr/tmp/i18n/frags.json','w'),ensure_ascii=False,indent=0)
from collections import Counter
print(len(allf),Counter(allf.values()))
