# Knight action sheets (run, hurt, death, stunned, land, grabbed) -> assets/<name>.webp.
# usage: python3 tools/knight_anims.py <dir with knight_<name>.png> [out dir, default assets]
# Keys the green screen, keeps the knight (drops the watermark and specks), scales each sheet so the
# head matches idle, puts the feet on the baseline and the head at idle's x; a frame too wide for
# the 260 px cell (lying down) shrinks just enough to fit.
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheet_key import *
D=sys.argv[1].rstrip('/')+'/'
OUT=sys.argv[2] if len(sys.argv)>2 else 'assets'
N={'run':6,'hurt':3,'death':8,'stunned':4,'land':3,'grabbed':3}  # knight_dash: no dash move yet (documents/bosses/README.md), so not built
FW,FH,BASE=260,300,280
REF_AREA=2300; HEAD_X=127  # REF_AREA: idle head area so head widths match idle within 2%
out={}
for n,cnt in N.items():
    rgba=key_out(D+f'knight_{n}.png')
    H,W=rgba.shape[:2]; cw=W/cnt
    # the generator's star watermark sits in the bottom-right corner; over the key it is light green
    src=np.array(Image.open(D+f'knight_{n}.png').convert('RGB')).astype(int)
    cy,cx=H-200,W-200; c=src[cy:,cx:]
    star=(c[...,1]-np.maximum(c[...,0],c[...,2])>12)&(c[...,0]>70)
    sl,sk=nd.label(star)
    if sk:
        big=1+int(np.argmax(nd.sum(star,sl,range(1,sk+1))))
        rgba[cy:,cx:][nd.binary_dilation(sl==big,iterations=3)]=0
    m=rgba[...,3]>25
    lab,k=nd.label(m,structure=np.ones((3,3)))
    idx=range(1,k+1); sizes=nd.sum(m,lab,idx); com=nd.center_of_mass(m,lab,idx)
    # watermark: small component near the sheet's bottom-right corner
    drop=[j+1 for j in range(k) if (com[j][1]>W-140 and com[j][0]>H-140 and sizes[j]<4000) or sizes[j]<8]
    frames=[]
    for i in range(cnt):
        ids=[j+1 for j in range(k) if min(cnt-1,int(com[j][1]//cw))==i and (j+1) not in drop]
        img=rgba.copy(); img[~nd.binary_dilation(np.isin(lab,ids),iterations=2)]=0
        frames.append(img)
    areas=[]; hx=[]
    for i,img in enumerate(frames):
        a,c=white_area(img); areas.append(a); hx.append(c[1]-i*cw if c else None)
    s=float(np.sqrt(REF_AREA/np.median(areas)))
    bottoms=[np.nonzero(f[...,3]>40)[0].max() for f in frames]
    ground=max(bottoms)
    dx=HEAD_X-s*hx[0]; dy=BASE-s*ground
    s0=s
    sheet=Image.new('RGBA',(FW*cnt,FH))
    clip=0; ext=[]
    for i,img in enumerate(frames):
        ys,xs=np.nonzero(img[...,3]>40)
        x0,y0=max(int(xs.min())-4,0),max(int(ys.min())-4,0); x1,y1=int(xs.max())+5,int(ys.max())+5
        # a frame too wide for the cell (lying down, stretched out) shrinks just enough to fit, feet kept on the baseline
        s=s0*min(1.0,(FW-6)/((x1-x0)*s0))
        dx=HEAD_X-s0*hx[0]; dy=BASE-s*ground
        part=Image.fromarray(img[y0:y1,x0:x1]).convert('RGBa')
        w,h=round((x1-x0)*s),round((y1-y0)*s)
        part=part.resize((w,h),Image.LANCZOS).convert('RGBA')
        px,py=round(s0*(x0-i*cw)+dx+(s0-s)*(x1-x0)/2),round(s*y0+dy)
        if px<3: px=min(3,FW-3-w) if w<=FW-6 else (FW-w)//2
        elif px+w>FW-3: px=max(3,FW-3-w) if w<=FW-6 else (FW-w)//2
        ext.append((px,px+w,w))
        if px<0 or py<0 or px+w>FW or py+h>FH: clip+=1
        pad=Image.new('RGBA',(FW+2*w,FH+2*h)); pad.alpha_composite(part,(px+w,py+h))
        sheet.alpha_composite(pad.crop((w,h,w+FW,h+FH)),(i*FW,0))
    sheet.save(f'{OUT}/{n}.webp','WEBP',quality=85,method=6,alpha_quality=85)
    out[n]={"ext":ext,'scale':round(s,3),'areas':[int(a) for a in areas],'dropped':len(drop),'clipped':clip}
print(json.dumps(out,indent=0))
