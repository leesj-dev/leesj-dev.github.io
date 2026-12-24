# 마지막 장(final)을 보정해 10비트 AVIF로 저장한다. 8비트로 줄이면 하늘과 벽의 명암에 띠가 생긴다.
# 마지막 장은 WebGL을 쓰지 않을 때 보여 준다. 세로 화면용(-m)은 가운데만 잘라 따로 둔다.
import os, sys, numpy as np
from imagecodecs import avif_encode
from PIL import Image
from grade import grade
D=os.path.dirname(os.path.abspath(__file__)); O=sys.argv[1]
def save(a,p,q):
    b=avif_encode(np.ascontiguousarray((a*1023+.5).astype(np.uint16)),level=q,speed=4,bitspersample=10,pixelformat='YUV420',numthreads=4)
    with open(p,'wb') as f: f.write(b)
def crop(a): h,w=a.shape[:2]; m=round(h*.8); return a[:,(w-m)//2:(w+m)//2]
if __name__=='__main__':
    if sys.argv[2:]==['first']:   # 장면이 준비될 때까지 보여 줄 첫 프레임(first.mjs). 이미 보정된 화면이므로 그대로 줄인다
        save(np.asarray(Image.open(f'{D}/out/first.png').convert('RGB'),np.float32)/255,f'{O}/first.avif',70); sys.exit()
    im=grade(f'{D}/out/final.png'); h,w=im.shape[:2]
    save(im,f'{O}/final.avif',80); save(crop(im),f'{O}/final-m.avif',78)
    a=np.asarray(Image.open(f'{D}/out/ridge.png').resize((w,h)).getchannel('A'),np.float32)/255; a=np.clip((a-.2)/.8,0,1)*np.clip((.60-np.linspace(0,1,h)[:,None])/.04,0,1)   # 하늘에 남은 옅은 점을 지우고, 제목이 닿는 위쪽만 남긴다
    r=Image.fromarray((np.dstack([im,a])*255+.5).astype(np.uint8),'RGBA')   # 투명도까지 줄이려고 이 두 장만 8비트로 저장한다
    r.save(f'{O}/ridge.avif',quality=70,speed=4); m=round(h*.8); r.crop(((w-m)//2,0,(w+m)//2,h)).save(f'{O}/ridge-m.avif',quality=66,speed=4)
    s=np.zeros((h,w,4),np.uint8); s[...,3]=(1-a)*255+.5; Image.fromarray(s,'RGBA').save(f'{O}/sky.avif',quality=80,speed=4)   # 제목을 하늘 모양으로 오려 낼 틀
