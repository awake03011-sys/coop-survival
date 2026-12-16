from PIL import Image
import numpy as np
from scipy import ndimage
im=Image.open('/mnt/user-data/uploads/2ad1c99e-image.png').convert('RGB')
A=np.array(im).astype(float)
X0,CW=165,145; Y0,RH=58,168.5
BG=np.array([254,249,241.])
keys=['warrior','hunter','builder','gatherer','unicorn','moonbunny']
cells={}
for r,k in enumerate(keys):
    for c in range(9):
        x0=int(X0+c*CW)+2; x1=int(X0+(c+1)*CW)-2; y0=max(0,int(Y0+r*RH)-34); y1=int(Y0+(r+1)*RH)-2
        a=A[y0:y1,x0:x1]
        d=np.sqrt(((a-BG)**2).sum(-1))
        bgl=d<9
        # flood fill background from cell border only
        lab,_=ndimage.label(bgl)
        border=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
        bgmask=np.isin(lab,list(border))
        fg=~bgmask
        # drop the soft ground shadow: pale, low-saturation pixels near the bottom
        mx=a.max(-1); mn=a.min(-1); sat=(mx-mn)
        h=a.shape[0]; yy=np.arange(h)[:,None]
        r_,g_,b_=a[...,0],a[...,1],a[...,2]
        shadow=(yy>h*0.66)&(r_>228)&(g_>196)&((r_-b_)>8)&((r_-b_)<85)&(b_>160)&((r_-g_)<45)
        fg&=~shadow
        fg=ndimage.binary_opening(fg,iterations=1)
        lab2,n=ndimage.label(fg)
        if n==0: continue
        sizes=ndimage.sum(fg,lab2,range(1,n+1))
        big=np.argmax(sizes)+1
        keep=lab2==big
        # also keep sizeable pieces close to the main body (props like the bow tip) – >8% of main
        for i,s in enumerate(sizes,1):
            comp=lab2==i
            if i!=big and s>0.08*sizes.max() and not comp[-3:].any() and not comp[:3].any():
                keep|=lab2==i
        keep=ndimage.binary_fill_holes(keep)
        alpha=ndimage.gaussian_filter(keep.astype(float),0.6)
        rgba=np.dstack([a,np.clip(alpha*255,0,255)]).astype(np.uint8)
        cells[(k,c)]=Image.fromarray(rgba,'RGBA')
# common placement per character: crop union bbox across its 9 frames, bottom aligned
import os; os.makedirs('out',exist_ok=True)
S=128
for k in keys:
    fr=[cells[(k,c)] for c in range(9)]
    bbs=[f.getbbox() for f in fr]
    L=min(b[0] for b in bbs);T=min(b[1] for b in bbs);R=max(b[2] for b in bbs);B=max(b[3] for b in bbs)
    w,h=R-L,B-T; sc=(S-6)/max(w,h)
    outs=[]
    for f in fr:
        c=f.crop((L,T,R,B)).resize((round(w*sc),round(h*sc)),Image.LANCZOS)
        o=Image.new('RGBA',(S,S),(0,0,0,0)); o.alpha_composite(c,((S-c.size[0])//2,S-c.size[1]-2)); outs.append(o)
    for name,idx in (('walk',range(0,4)),('attack',range(4,7)),('hit',range(7,9))):
        s=Image.new('RGBA',(S*len(idx),S),(0,0,0,0))
        for i,j in enumerate(idx): s.alpha_composite(outs[j],(i*S,0))
        s.save(f'out/{k}_{name}.png')
    outs[0].save(f'out/{k}_portrait.png')
# preview on dark + grass bg
pv=Image.new('RGBA',(9*136+8,6*136+8),(70,120,70,255))
for r,k in enumerate(keys):
    for name,off,cnt in (('walk',0,4),('attack',4,3),('hit',7,2)):
        s=Image.open(f'out/{k}_{name}.png')
        for i in range(cnt): pv.alpha_composite(s.crop((i*S,0,i*S+S,S)),(8+(off+i)*136,8+r*136))
pv.convert('RGB').save('preview.png')
