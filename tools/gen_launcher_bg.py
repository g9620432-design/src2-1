import numpy as np, random
from PIL import Image, ImageFilter, ImageOps
W,H=1960,1280
rng=np.random.default_rng(7)
src=Image.open('/root/.config/HSR Chest Overlay/cache/cdn/sr/map/overlay-v2/297a-4096x4096.png'.replace('/root',__import__('os').path.expanduser('~'))).convert('RGBA')
bg=Image.new('RGBA',src.size,(0,0,0,255)); bg.alpha_composite(src); g=ImageOps.grayscale(bg.convert('RGB'))
g=ImageOps.fit(g,(W,H),centering=(0.5,0.45)).filter(ImageFilter.GaussianBlur(10))
m=np.asarray(g,dtype=np.float32)/255.
# base gradient night sky
y,x=np.mgrid[0:H,0:W].astype(np.float32); u=x/W; v=y/H
top=np.array([22,14,54]); bot=np.array([12,8,30]); 
base=top*(1-v[...,None])+bot*v[...,None]
def blob(cx,cy,r,col,a):
    d=np.exp(-(((u-cx)/r)**2+((v-cy)/(r*W/H*0.75))**2)); return d[...,None]*np.array(col)*a
img=base+blob(0.78,0.30,0.38,[150,70,230],0.55)+blob(0.18,0.85,0.35,[70,60,210],0.45)+blob(0.55,0.05,0.25,[220,90,200],0.25)+blob(0.95,0.95,0.3,[60,120,230],0.3)
# noise nebula
n=rng.random((H//16,W//16)).astype(np.float32)
nI=Image.fromarray((n*255).astype(np.uint8)).resize((W,H),Image.BICUBIC).filter(ImageFilter.GaussianBlur(40))
nn=np.asarray(nI,dtype=np.float32)/255.
img=img*(0.75+0.5*nn[...,None])
# map texture tinted lavender
img=img+ (m[...,None]*np.array([120,95,200]))*0.32
img=np.clip(img,0,255).astype(np.uint8)
out=Image.fromarray(img,'RGB').filter(ImageFilter.GaussianBlur(6))
out.save('/data/sr/app/renderer/launcher-bg.jpg',quality=80,optimize=True,progressive=True)
print(out.size)
