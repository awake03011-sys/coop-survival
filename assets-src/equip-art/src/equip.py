import json, math
from PIL import Image, ImageDraw, ImageFont
from extras import outline_small
OUT='/home/claude/cute/out/equip'
MET=(200,205,220,255); MET2=(150,155,175,255); WOOD=(150,105,65,255); GOLD=(255,205,70,255)
def ic(fn):
    im=Image.new('RGBA',(24,24),(0,0,0,0)); fn(ImageDraw.Draw(im)); return outline_small(im)
def sword(d):
    d.polygon([(4,20),(16,4),(20,4),(20,8),(8,20)],fill=MET); d.line([(6,18),(18,6)],fill=(255,255,255,255))
    d.line([(3,15),(9,21)],fill=GOLD,width=2); d.line([(2,22),(5,19)],fill=WOOD,width=2)
def bow(d):
    d.arc((2,2,22,22),300,150,fill=WOOD,width=3); d.line([(19,4),(4,19)],fill=(240,240,240,255))
    d.line([(6,18),(18,6)],fill=(170,120,80,255)); d.polygon([(18,6),(21,3),(19,8)],fill=MET)
def hammer(d):
    d.line([(5,21),(15,9)],fill=WOOD,width=3); d.polygon([(10,4),(18,12),(22,8),(14,0)],fill=MET2); d.polygon([(11,5),(17,11),(19,9),(13,3)],fill=MET)
def pickaxe(d):
    d.line([(5,21),(15,9)],fill=WOOD,width=3); d.arc((6,0,26,16),180,300,fill=MET,width=3)
def wand(d):
    d.line([(4,21),(15,10)],fill=(240,190,220,255),width=3)
    pts=[]
    for k in range(10):
        a=-math.pi/2+k*math.pi/5; r=6 if k%2==0 else 2.5; pts.append((17+math.cos(a)*r,7+math.sin(a)*r))
    d.polygon(pts,fill=GOLD)
def helm(d):
    d.pieslice((3,4,21,24),180,360,fill=MET); d.rectangle((3,13,21,16),fill=MET2); d.rectangle((10,16,14,21),fill=MET2); d.line([(12,4),(12,1)],fill=(220,80,90,255),width=2)
def armor(d):
    d.polygon([(4,6),(9,3),(15,3),(20,6),(18,21),(6,21)],fill=MET); d.line([(12,5),(12,20)],fill=MET2); d.rectangle((6,12,18,13),fill=(170,120,80,255))
def boots(d):
    d.polygon([(4,6),(10,6),(10,16),(16,16),(16,21),(4,21)],fill=(150,105,70,255)); d.rectangle((4,6,10,9),fill=(190,140,90,255))
def ring(d):
    d.ellipse((5,8,19,22),outline=GOLD,width=3); d.polygon([(9,8),(12,3),(15,8),(12,11)],fill=(120,200,255,255))
def amulet(d):
    d.arc((4,0,20,16),20,160,fill=GOLD,width=2); d.ellipse((7,10,17,21),fill=(255,110,150,255)); d.point((10,13),fill=(255,255,255,255))
ITEMS={'weapon_sword':(sword,'검 (전사)'),'weapon_bow':(bow,'활 (사냥꾼)'),'weapon_hammer':(hammer,'망치 (건축가)'),'weapon_pickaxe':(pickaxe,'곡괭이 (채집가)'),'weapon_wand':(wand,'별 지팡이 (유니콘)'),
       'armor_helm':(helm,'투구'),'armor_body':(armor,'갑옷'),'armor_boots':(boots,'신발'),'acc_ring':(ring,'반지'),'acc_amulet':(amulet,'목걸이')}
RAR=[('common','일반',(170,170,180)),('uncommon','고급',(110,200,110)),('rare','희귀',(90,150,255)),('epic','영웅',(180,100,240)),('legendary','전설',(255,150,40))]
def frame(col):
    im=Image.new('RGBA',(28,28),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.rounded_rectangle((0,0,27,27),5,fill=col+(70,),outline=col+(255,),width=2)
    return im
def drop_bag(col):
    im=Image.new('RGBA',(20,20),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.ellipse((2,6,18,19),fill=(200,160,110,255)); d.rectangle((6,3,14,7),fill=(200,160,110,255)); d.line([(5,7),(15,7)],fill=col+(255,),width=2)
    d.ellipse((8,10,12,14),fill=col+(255,))
    return outline_small(im)
man={'items':{},'rarity':{}}
for k,(fn,name) in ITEMS.items(): ic(fn).save(f'{OUT}/{k}.png'); man['items'][k]=name
for k,name,col in RAR:
    frame(col).save(f'{OUT}/frame_{k}.png'); drop_bag(col).save(f'{OUT}/drop_{k}.png'); man['rarity'][k]={'name':name,'color':'#%02x%02x%02x'%col}
json.dump(man,open(f'{OUT}/manifest.json','w'),ensure_ascii=False,indent=1)
F=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc',16); TX=(90,70,60,255)
img=Image.new('RGBA',(1150,560),(250,244,232,255)); d=ImageDraw.Draw(img)
d.text((16,8),'장비 아이콘 (등급 테두리는 게임에서 합쳐서 표시)',fill=TX,font=F)
for i,(k,(fn,name)) in enumerate(ITEMS.items()):
    x=16+(i%5)*225; y=40+(i//5)*150
    img.alpha_composite(ic(fn).resize((96,96),Image.NEAREST),(x+40,y)); d.text((x+20,y+100),name,fill=TX,font=F)
d.text((16,350),'등급: 일반 · 고급 · 희귀 · 영웅 · 전설 (같은 검, 테두리와 떨어진 가방 색)',fill=TX,font=F)
sw=ic(sword)
for i,(k,name,col) in enumerate(RAR):
    x=16+i*225; y=380
    cell=frame(col); cell.alpha_composite(sw,(2,2)); img.alpha_composite(cell.resize((112,112),Image.NEAREST),(x+20,y))
    img.alpha_composite(drop_bag(col).resize((60,60),Image.NEAREST),(x+140,y+40)); d.text((x+50,y+118),name,fill=col+(255,),font=F)
img.convert('RGB').save(f'{OUT}/preview_equip.png'); print('ok')
