import sys
from PIL import Image; import numpy as np
from scipy import ndimage as nd
src=sys.argv[1]
im=np.array(Image.open(src).convert('RGB')).astype(float)
H,W,_=im.shape
bg=np.array([195,196,197.]); d=np.abs(im-bg).sum(2)
near=d<14
lab,_=nd.label(near)
edge=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
bgm=np.isin(lab,list(edge))
fg=~bgm
fg=nd.binary_opening(fg,iterations=1)
alpha=nd.gaussian_filter(fg.astype(float),0.8)
# flame zone: soft alpha by color distance, unblend
fz=np.zeros((H,W),bool); fz[772:1160,1150:1760]=True
fa=np.clip((d-10)/110,0,1)
alpha=np.where(fz,np.maximum(fa*fg, 0),alpha)
alpha=np.where(fz&~fg,0,alpha)
a=alpha[...,None]
rgb=np.where(a>0.02,(im-bg*(1-a))/np.maximum(a,0.02),im)
rgb=np.clip(rgb,0,255)
# tint mouth red-pink to violet (no red)
r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
mouth=(r>g+25)&(r>b-5)&(np.arange(H)[:,None]>560)&(np.arange(H)[:,None]<720)&(np.arange(W)[None,:]>1050)&(np.arange(W)[None,:]<1830)
print('mouth px',mouth.sum())
nr=0.75*r[mouth]+0.0; nb=np.minimum(255,b[mouth]+0.35*(r[mouth]-g[mouth])+20)
rgb[...,0][mouth]=nr; rgb[...,2][mouth]=nb
out=np.dstack([rgb,alpha*255]).astype(np.uint8)
full=Image.fromarray(out,'RGBA')
bb=full.getbbox(); print('bbox',bb)
full=full.crop(bb); full.save('dragon_full.png')
ox,oy=bb[0],bb[1]
def part(name,x0,x1,y0,y1):
  p=Image.fromarray(out,'RGBA').crop((x0,y0,x1,y1)); b=p.getbbox(); p=p.crop(b); p.save(name+'.png'); print(name,(x0+b[0]-ox,y0+b[1]-oy),p.size)
part('paw_left',0,830,0,H)
part('paw_right',2050,W,0,H)
part('head',830,2050,0,772)
part('breath',1100,1800,772,H)
