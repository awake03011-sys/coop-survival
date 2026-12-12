import os, json
from PIL import Image, ImageDraw, ImageFont
from ckit import render, strip, N
from chars import HEROES, MONSTERS, BOSSES
OUT='/home/claude/cute/out'; os.makedirs(OUT,exist_ok=True)
F=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc',18)
man={}; prev=[]
for group,table,up in (('players',HEROES,1),('monsters',MONSTERS,1),('bosses',BOSSES,2)):
    os.makedirs(f'{OUT}/{group}',exist_ok=True); rows=[]
    for key,(fn,l,dk,name) in table.items():
        fr=render(fn,l,dk,up)
        for k,v in fr.items(): strip(v).save(f'{OUT}/{group}/{key}_{k}.png')
        man[key]={'group':group,'name':name,'frame':N*up,'walk':4,'attack':3,'hit':2,'facing':'left'}
        rows.append((name,fr))
    S=3 if up==1 else 2; n=N*up; pad=6
    W=180+9*(n*S//1+pad); H=len(rows)*(n*S+pad)
    img=Image.new('RGBA',(W,H),(250,244,232,255)); d=ImageDraw.Draw(img)
    for r,(name,fr) in enumerate(rows):
        y=r*(n*S+pad); d.text((6,y+n*S//2-10),name,fill=(90,70,60,255),font=F); x=180
        for k in ('walk','attack','hit'):
            for f in fr[k]: img.alpha_composite(f.resize((n*S,n*S),Image.NEAREST),(x,y)); x+=n*S+pad
    img.convert('RGB').save(f'{OUT}/preview_{group}.png')
json.dump(man,open(f'{OUT}/manifest.json','w'),ensure_ascii=False,indent=1)
print('ok')
