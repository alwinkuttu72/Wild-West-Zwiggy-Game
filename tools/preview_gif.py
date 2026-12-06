from PIL import Image, ImageDraw
import json, numpy as np, sys
S, OUT = sys.argv[1], sys.argv[2]
cs=Image.open('chars/courier.png'); cm=json.load(open('chars/courier.json'))
hs=Image.open('chars/horse.png'); hm=json.load(open('chars/horse.json'))
rider=Image.open('chars/courier_rider.png'); arm=Image.open('chars/courier_gun_arm.png')
def frames(sheet,m,anim):
    fw,fh=m['frameWidth'],m['frameHeight']; cols=sheet.width//fw
    return [sheet.crop(((k%cols)*fw,(k//cols)*fh,(k%cols)*fw+fw,(k//cols)*fh+fh)) for k in m['animations'][anim]['frames']]
C={a:frames(cs,cm,a) for a in cm['animations']}; Hh={a:frames(hs,hm,a) for a in hm['animations']}
def saddle_top(f):
    a=np.array(f)[...,3]>0; w=a.shape[1]; band=a[:,int(w*0.35):int(w*0.55)]
    return np.nonzero(band.any(1))[0].min()
W,H=420,120; g=H-14
bg=Image.new('RGBA',(W,H),(110,170,235,255))
mt=Image.open(S+'Pixel Art Mountain Range Panorama-pixel-snapper.png').convert('RGBA')
fr=Image.open(S+'Layered Evergreen Forest Parallax 1-pixel-snapper.png').convert('RGBA')
bg.alpha_composite(mt,(0,g-mt.height-25)); bg.alpha_composite(fr,(-100,g-fr.height+12))
d=ImageDraw.Draw(bg); d.rectangle([0,g,W,H],fill=(196,150,96,255))
wh=Image.open('out2/01_warehouse.png'); bg.alpha_composite(wh,(4,g-wh.height+1))
fps={'idle':5,'walk':10,'run':12,'jump':6,'reload':6,'gallop':12}
slots=[('idle',40),('walk',72),('run',104),('jump',136),('reload',168)]
out=[]
for t in range(48):
    f=bg.copy()
    for anim,x in slots:
        fr_=C[anim][int(t*fps[anim]/24)%len(C[anim])]; f.alpha_composite(fr_,(x-fr_.width//2,g-fr_.height+1))
    sb=C['shoot'][0]; f.alpha_composite(sb,(200-sb.width//2,g-sb.height+1)); f.alpha_composite(arm,(200-2,g-sb.height+14))
    hi=Hh['idle'][int(t*5/24)%4]; f.alpha_composite(hi,(258-hi.width//2,g-hi.height+1))
    hg=Hh['gallop'][int(t*12/24)%6]; hx=355-hg.width//2; f.alpha_composite(hg,(hx,g-hg.height+1))
    st=g-hg.height+1+saddle_top(hg); f.alpha_composite(rider,(hx+int(hg.width*0.30),st-rider.height+14))
    out.append(f.resize((W*3,H*3),Image.NEAREST).convert('RGB'))
out[0].save(OUT,save_all=True,append_images=out[1:],duration=42,loop=0)
out[13].save('anim_check.png')
