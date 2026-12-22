# 렌더링 결과를 보정해 10비트 AVIF로 저장한다. 8비트로 줄이면 하늘과 벽의 명암에 띠가 생긴다.
# 세로 화면용은 가운데만 잘라 따로 둔다.
import os, sys, numpy as np
from concurrent.futures import ProcessPoolExecutor
from imagecodecs import avif_encode
from PIL import Image
from grade import grade
D=os.path.dirname(os.path.abspath(__file__)); O=sys.argv[1]
def save(a,p,q):
    b=avif_encode(np.ascontiguousarray((a*1023+.5).astype(np.uint16)),level=q,speed=4,bitspersample=10,pixelformat='YUV420',numthreads=2)
    with open(p,'wb') as f: f.write(b)
def crop(a): h,w=a.shape[:2]; m=round(h*.8); return a[:,(w-m)//2:(w+m)//2]
def frame(i):
    p=f'{D}/out/f{i:03d}.png'
    if not os.path.exists(p): return
    a=grade(p); save(a,f'{O}/d/{i:03d}.avif',75); save(crop(a),f'{O}/m/{i:03d}.avif',72)
if __name__=='__main__':
    for d in('d','m'): os.makedirs(f'{O}/{d}',exist_ok=True)
    with ProcessPoolExecutor(4) as ex: list(ex.map(frame,range(150)))
    im=grade(f'{D}/out/final.png'); h,w=im.shape[:2]
    save(im,f'{O}/final.avif',80); save(crop(im),f'{O}/final-m.avif',78)
    a=np.asarray(Image.open(f'{D}/out/ridge.png').resize((w,h)).getchannel('A'),np.float32)/255; a=np.clip((a-.2)/.8,0,1)*np.clip((.60-np.linspace(0,1,h)[:,None])/.04,0,1)   # 하늘에 남은 옅은 점을 지우고, 제목이 닿는 위쪽만 남긴다
    r=Image.fromarray((np.dstack([im,a])*255+.5).astype(np.uint8),'RGBA')   # 투명도까지 줄이려고 이 두 장만 8비트로 저장한다
    r.save(f'{O}/ridge.avif',quality=70,speed=4); m=round(h*.8); r.crop(((w-m)//2,0,(w+m)//2,h)).save(f'{O}/ridge-m.avif',quality=66,speed=4)
