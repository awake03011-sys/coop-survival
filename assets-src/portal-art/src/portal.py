import math, json, os
from PIL import Image, ImageDraw, ImageFont
from extras import outline_small
OUT='/home/claude/cute/out/portal'
def portal(f, col=(120,170,255)):
    im=Image.new('RGBA',(48,64),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.ellipse((2,54,46,63),fill=(90,90,120,120))
    d.ellipse((6,4,42,60),fill=col+(255,))
    d.ellipse((10,8,38,56),fill=tuple(min(255,c+60) for c in col)+(255,))
    for k in range(3):
        a0=(f*40+k*120)%360
        d.arc((12+k*3,12+k*4,36-k*3,52-k*4),a0,a0+200,fill=(255,255,255,255),width=2)
    d.ellipse((20,26,28,38),fill=(255,255,255,255))
    for k in range(4):
        a=(f*0.6+k*1.57); x=24+math.cos(a)*22; y=32+math.sin(a)*30
        d.line([(x-1,y),(x+1,y)],fill=(255,255,220,255)); d.line([(x,y-1),(x,y+1)],fill=(255,255,220,255))
    return outline_small(im)
def butterfly(n=24, col=(190,140,255), col2=(255,170,220)):
    im=Image.new('RGBA',(n,n),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.ellipse((1,2,11,13),fill=col+(255,)); d.ellipse((13,2,23,13),fill=col+(255,))
    d.ellipse((3,12,11,21),fill=col2+(255,)); d.ellipse((13,12,21,21),fill=col2+(255,))
    d.ellipse((4,5,8,9),fill=(255,255,255,255)); d.ellipse((16,5,20,9),fill=(255,255,255,255))
    d.rectangle((11,4,12,20),fill=(90,60,110,255)); d.line([(11,4),(8,0)],fill=(90,60,110,255)); d.line([(12,4),(15,0)],fill=(90,60,110,255))
    return outline_small(im)
s=Image.new('RGBA',(48*6,64),(0,0,0,0)); t=Image.new('RGBA',(48*6,64),(0,0,0,0))
for f in range(6):
    s.alpha_composite(portal(f),(f*48,0)); t.alpha_composite(portal(f,(255,170,90)),(f*48,0))
s.save(f'{OUT}/portal_blue.png'); t.save(f'{OUT}/portal_orange.png')
butterfly().save(f'{OUT}/rebirth_butterfly24.png'); butterfly(16).save(f'{OUT}/rebirth_butterfly16.png')
F=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc',18); TX=(90,70,60,255)
img=Image.new('RGBA',(900,300),(250,244,232,255)); d=ImageDraw.Draw(img)
d.text((16,8),'포탈 (파랑: 내가 연 곳 / 주황: 마을 쪽)',fill=TX,font=F)
img.alpha_composite(portal(0).resize((144,192),Image.NEAREST),(20,40)); img.alpha_composite(portal(3,(255,170,90)).resize((144,192),Image.NEAREST),(190,40))
d.text((420,8),'환생 나비 (새 환생 포인트 아이콘)',fill=TX,font=F)
img.alpha_composite(butterfly().resize((144,144),Image.NEAREST),(440,60))
coin=Image.open('/home/claude/cute/out/shop/coin24.png').crop((0,0,24,24))
img.alpha_composite(coin.resize((96,96),Image.NEAREST),(680,84)); d.text((650,200),'↑ 상점 코인과 확실히 달라요',fill=TX,font=F)
img.convert('RGB').save(f'{OUT}/preview_portal.png'); print('ok')
