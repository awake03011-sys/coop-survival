import os, json
from PIL import Image, ImageDraw, ImageFont
from ckit import render, strip, N
from extras import PETS, HATS, DECOS, EMOTES, emote, outline_small
OUT='/home/claude/cute/out'; F=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc',18)
for g in ('pets','hats','decor','emotes'): os.makedirs(f'{OUT}/{g}',exist_ok=True)
man=json.load(open(f'{OUT}/manifest.json'))
BG=(250,244,232,255); TX=(90,70,60,255)
W=1400; img=Image.new('RGBA',(W,1500),BG); d=ImageDraw.Draw(img); y=10
d.text((10,y),'펫 (밤 손님을 길들이면 따라다녀요)',fill=TX,font=F); y+=34
x=10
for k,(fn,l,dk,name) in PETS.items():
    fr=render(fn,l,dk)
    for kind,v in fr.items(): strip(v).save(f'{OUT}/pets/{k}_{kind}.png')
    man[k]={'group':'pets','name':name,'frame':N,'walk':4,'attack':3,'hit':2,'facing':'left'}
    img.alpha_composite(fr['walk'][0].resize((N*3,N*3),Image.NEAREST),(x,y))
    lines=name.replace(' (','\n(')
    d.multiline_text((x+10,y+N*3),lines,fill=TX,font=F,spacing=2); x+=N*3+60
y+=N*3+70
d.text((10,y),'꾸미기 모자 (업적 보상)',fill=TX,font=F); y+=34; x=10
for k,(fn,name) in HATS.items():
    h=outline_small(fn()); h.save(f'{OUT}/hats/{k}.png')
    man[k]={'group':'hats','name':name,'size':[32,24],'anchor':'bottom-center on head top'}
    img.alpha_composite(h.resize((32*4,24*4),Image.NEAREST),(x,y)); d.text((x+10,y+24*4+4),name,fill=TX,font=F); x+=32*4+40
y+=24*4+50
# sample: heroes wearing hats
d.text((10,y),'착용 예시',fill=TX,font=F); y+=34; x=10
samples=[('players/unicorn_walk.png','hat_flower',(10,4)),('players/warrior_walk.png','hat_party',(16,1)),('players/gatherer_walk.png','hat_crown',(16,3)),('players/hunter_walk.png','hat_ribbon',(28,4)),('players/builder_walk.png','hat_sunglasses',(16,15))]
for sp,hat,(hx,hy) in samples:
    s=Image.open(f'{OUT}/{sp}').crop((0,0,N,N)).copy(); h=Image.open(f'{OUT}/hats/{hat}.png')
    s.alpha_composite(h,(hx,hy)); img.alpha_composite(s.resize((N*3,N*3),Image.NEAREST),(x,y)); x+=N*3+40
y+=N*3+30
d.text((10,y),'꾸미기 건물',fill=TX,font=F); y+=34; x=10
for k,(fn,name) in DECOS.items():
    frs=[outline_small(fn(f)) for f in (0,1)]
    st=Image.new('RGBA',(96,48),(0,0,0,0)); st.alpha_composite(frs[0],(0,0)); st.alpha_composite(frs[1],(48,0)); st.save(f'{OUT}/decor/{k}.png')
    man[k]={'group':'decor','name':name,'frame':48,'idle':2}
    img.alpha_composite(frs[0].resize((48*4,48*4),Image.NEAREST),(x,y)); d.text((x+50,y+48*4+4),name,fill=TX,font=F); x+=48*4+50
y+=48*4+50
d.text((10,y),'이모티콘',fill=TX,font=F); y+=34; x=10
for k,name in EMOTES.items():
    e=emote(k.split('_',1)[1]); e.save(f'{OUT}/emotes/{k}.png'); man[k]={'group':'emotes','name':name,'size':[24,24]}
    img.alpha_composite(e.resize((24*4,24*4),Image.NEAREST),(x,y)); d.text((x+10,y+24*4+4),name,fill=TX,font=F); x+=24*4+60
y+=24*4+50
img.crop((0,0,W,y)).convert('RGB').save(f'{OUT}/preview_extras.png')
json.dump(man,open(f'{OUT}/manifest.json','w'),ensure_ascii=False,indent=1); print('ok')
