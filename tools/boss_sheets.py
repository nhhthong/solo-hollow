# Boss 01 (beetle) sheets -> assets/bosses/beetle/<anim>.webp (frames 460x420, feet at y 400, body centred).
# usage: python3 tools/boss_sheets.py <dir with boss_<anim>.png> [out dir, default assets/bosses/beetle]
# Keys the green screen (moss kept), keeps the biggest blob per frame (drops FX, the knight drawn into
# scoop/throw and the watermark), removes the pillar from wall_stuck, scales standing sheets to idle's
# height and the others by the mask's area.
import sys, json, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheet_key import *
D=sys.argv[1].rstrip('/')+'/'
OUT=sys.argv[2] if len(sys.argv)>2 else 'assets/bosses/beetle'
N=dict(idle=6,walk=8,charge_windup=4,charge_run=6,wall_stuck=4,scoop=6,stomp=6,fly_up=4,fly_down=3,
       land_exposed=4,hiss=5,pincer_windup=4,pincer_hold=3,throw=4,burrow_stomp=5,transform=8,stagger=4,death=10)
FW,FH,BASE,AX=460,420,400,230
IDLE_H=300
BY_AREA={'idle','charge_run','fly_up','fly_down','land_exposed'}   # idle beetle, horn tip to feet, in output px
def frames_of(n):
    cnt=N[n]; rgba=key_out(D+f'boss_{n}.png',40); H,W=rgba.shape[:2]; cw=W/cnt
    m=rgba[...,3]>40
    lab,k=nd.label(m,structure=np.ones((3,3)))
    idx=range(1,k+1); sizes=nd.sum(m,lab,idx); com=nd.center_of_mass(m,lab,idx)
    out=[]
    for i in range(cnt):
        ids=[j for j in range(k) if min(cnt-1,int(com[j][1]//cw))==i]
        j=max(ids,key=lambda j:sizes[j])+1    # the beetle; drops FX, the baked knight, the watermark
        img=rgba.copy(); img[~nd.binary_dilation(lab==j,iterations=2)]=0
        if n=='wall_stuck': img=strip_pillar(img,lab==j)
        if i==cnt-1: img=drop_star(img,n)
        out.append((img,i*cw))
    return out
def drop_star(img,n):
    # the generator's star watermark sits in the sheet's bottom-right corner; over the key it is light green
    src=np.array(Image.open(D+f'boss_{n}.png').convert('RGB')).astype(int)
    H,W=src.shape[:2]; cy,cx=H-220,W-220; c=src[cy:,cx:]
    star=(c[...,1]-np.maximum(c[...,0],c[...,2])>12)&(c[...,0]>70)
    sl,sk=nd.label(star)
    if sk:
        big=1+int(np.argmax(nd.sum(star,sl,range(1,sk+1))))
        img=img.copy(); img[cy:,cx:][nd.binary_dilation(sl==big,iterations=3)]=0
    return img
def strip_pillar(img,mask):
    # the stone pillar is a tall column of the blob on its right; clear it except the white horn
    ys,xs=np.nonzero(mask); top=ys.min(); h=ys.max()-top
    tall=np.array([ (mask[:,x].nonzero()[0].min() if mask[:,x].any() else 1e9) for x in range(mask.shape[1])])
    cols=np.nonzero(tall<top+0.06*h)[0]
    if len(cols)==0: return img
    x0=cols.min()-3
    p=img[...,:3].astype(int); white=(p.min(-1)>170)&(p.max(-1)-p.min(-1)<45)
    white=nd.binary_dilation(white,iterations=2)
    cut=np.zeros(mask.shape,bool); cut[:,x0:]=True
    img=img.copy(); img[cut&~white]=0
    return img
def bbox(img):
    ys,xs=np.nonzero(img[...,3]>40); return xs.min(),ys.min(),xs.max()+1,ys.max()+1
stats={}
idle=frames_of('idle')
ih=np.median([bbox(f)[3]-bbox(f)[1] for f,_ in idle]); ia=np.median([white_area(f)[0] for f,_ in idle])
for n in N:
    fr=idle if n=='idle' else frames_of(n)
    a=np.median([white_area(f)[0] for f,_ in fr])
    # standing first frame: match idle height; other poses (in flight, lying, lunging): match the mask's area
    if n in BY_AREA: s=(IDLE_H/ih)*np.sqrt(ia/a)
    else: b=bbox(fr[0][0]); s=IDLE_H/(b[3]-b[1])
    ground=max(bbox(f)[3] for f,_ in fr)
    x0,_,x1,_=bbox(fr[0][0]); f0c=(x0+x1)/2-fr[0][1]
    dx=AX-s*f0c; dy=BASE-s*ground
    sheet=Image.new('RGBA',(FW*len(fr),FH)); clip=0
    for i,(img,ox) in enumerate(fr):
        x0,y0,x1,y1=bbox(img); x0-=3;y0-=3;x1+=3;y1+=3
        part=Image.fromarray(img[y0:y1,x0:x1]).convert('RGBa')
        w,h=round((x1-x0)*s),round((y1-y0)*s)
        part=part.resize((w,h),Image.LANCZOS).convert('RGBA')
        px,py=round(s*(x0-ox)+dx),round(s*y0+dy)
        if px<2: px=min(2,FW-2-w) if w<=FW-4 else (FW-w)//2
        elif px+w>FW-2: px=max(2,FW-2-w) if w<=FW-4 else (FW-w)//2
        if py<0 or w>FW or h>FH: clip+=1
        pad=Image.new('RGBA',(FW+2*w,FH+2*h)); pad.alpha_composite(part,(px+w,py+h))
        sheet.alpha_composite(pad.crop((w,h,w+FW,h+FH)),(i*FW,0))
    sheet.save(f'{OUT}/{n}.webp','WEBP',quality=75,method=6,alpha_quality=80)
    stats[n]=dict(frames=len(fr),scale=round(float(s),3),clip=clip)
print(json.dumps(stats))
