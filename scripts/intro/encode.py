# 렌더링 결과를 보정해 웹용으로 저장한다. 세로 화면용은 가운데만 잘라 따로 둔다.
import os, sys, numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
from grade import grade
D=os.path.dirname(os.path.abspath(__file__)); O=sys.argv[1]
def save(im,p,q): im.save(p,quality=q,method=6,alpha_quality=70)
def frame(i):
    p=f'{D}/out/f{i:03d}.png'
    if not os.path.exists(p): return
    im=grade(p,i); w,h=im.size; save(im,f'{O}/d/{i:03d}.webp',82); m=round(h*.8); save(im.crop(((w-m)//2,0,(w+m)//2,h)),f'{O}/m/{i:03d}.webp',78)
if __name__=='__main__':
    for d in('d','m'): os.makedirs(f'{O}/{d}',exist_ok=True)
    with ProcessPoolExecutor(4) as ex: list(ex.map(frame,range(150)))
    im=grade(f'{D}/out/final.png'); w,h=im.size; m=round(h*.8); c=lambda x:x.crop(((w-m)//2,0,(w+m)//2,h))
    save(im,f'{O}/final.webp',88); save(c(im),f'{O}/final-m.webp',86)
    a=np.asarray(Image.open(f'{D}/out/ridge.png').resize((w,h)).getchannel('A'),np.float32); y=np.linspace(0,1,h)[:,None]; a*=np.clip((.60-y)/.04,0,1)   # 제목이 닿는 위쪽만 남긴다
    r=np.dstack([np.asarray(im),a.astype(np.uint8)]); r[a<1]=0; r=Image.fromarray(r,'RGBA'); save(r,f'{O}/ridge.webp',84); save(c(r),f'{O}/ridge-m.webp',78)
