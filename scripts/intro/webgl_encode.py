# webgl_export.py의 결과를 압축해 static/intro/gl에 둔다.
# uv run --no-project --with pillow --with numpy --with scipy --with imagecodecs python webgl_encode.py ../../static/intro/gl
# 뒤에 near, far, data, room을 적으면 그것만 만든다.
import gzip, os, sys, numpy as np
from imagecodecs import avif_encode
from scipy.ndimage import gaussian_filter, minimum_filter
D=os.path.dirname(os.path.abspath(__file__)); I=f'{D}/out/gl'; O=sys.argv[1]; jobs=sys.argv[2:] or ['near','far','data','room']; os.makedirs(O,exist_ok=True)
PEAK=1.0                                                            # 이보다 밝은 눈은 잘라 낸다.
def fill(c,a):                                                      # 보이지 않는 곳을 주변 색으로 채워 테두리 번짐과 용량을 줄인다
    out=c*a[...,None]; tot=a.copy()
    for s in(2,8,32,128,512):
        k=np.clip(1-tot,0,1)
        if k.max()<.01: break
        g=np.stack([gaussian_filter(c[...,i]*a,s,truncate=3) for i in range(3)],-1); w=gaussian_filter(a,s,truncate=3)
        m=np.clip(w*20,0,1)*k; out+=g/np.maximum(w,1e-6)[...,None]*m[...,None]; tot+=m
    return out/np.maximum(tot,1e-6)[...,None]
def save(name,a,q):
    b=avif_encode(np.ascontiguousarray((np.clip(a,0,1)*1023+.5).astype(np.uint16)),level=q,speed=3,bitspersample=10,pixelformat='YUV420' if a.ndim==3 else 'YUV400',numthreads=8)
    open(f'{O}/{name}.avif','wb').write(b); print(name,a.shape,len(b))
for name in('near','far'):
    if name not in jobs: continue
    p=np.load(f'{I}/{name}.npy'); a=np.clip(p[...,3],0,1); c=p[...,:3]/np.maximum(a,1e-4)[...,None]; print(name,'p99.9',np.percentile(c[a>.99],99.9),'max',c[a>.99].max())
    m=a if name=='near' else a*(minimum_filter(np.load(f'{I}/near.npy')[...,3],25)<.999)    # 가까운 산에 완전히 가려지는 곳은 비운다
    c=np.clip(fill(np.minimum(c,PEAK),np.where(m>.5,m,0).astype(np.float32)),0,PEAK)
    save(name,np.dstack([(c/PEAK)**(1/2.2),a]),72)
if 'data' in jobs:
    save('milky',np.sqrt(np.load(f'{I}/milky.npy')),70)
    b=gzip.compress(open(f'{I}/scene.bin','rb').read(),9,mtime=0); open(f'{O}/scene.bin','wb').write(b); print('scene',len(b))
if 'room' in jobs:
    # 방의 조명: 완만한 면은 16비트로, 무늬가 있는 문과 문틀은 그림으로 저장한다. 어두운 곳이 많아 로그로 바꾼다.
    r=np.load(f'{I}/room.npz'); half=lambda a:a.reshape(a.shape[0],a.shape[1]//2,2,a.shape[2]//2,2,3).mean((2,4)); up=lambda a:a[:,::-1]
    log=lambda a:np.log2(np.maximum(a,2**-11))
    def patch(a,hole):                                              # 문이 찍힌 자리를 둘레의 값으로 메운다
        a=a.copy(); keep=(~hole).astype(np.float32)
        for k in range(len(a)):
            for c in range(3):
                v=a[k,...,c]; out=v*keep; w=keep.copy()
                for sg in(1,2,4,8,16,32):
                    g=gaussian_filter(v*keep,sg,mode='nearest'); n=gaussian_filter(keep,sg,mode='nearest'); m=np.clip(n*30,0,1)*(1-w); out+=m*g/np.maximum(n,1e-6); w+=m
                a[k,...,c]=np.where(hole,out/np.maximum(w,1e-6),v)
        return a
    grid=lambda h,w,x0,x1,y0,y1:np.meshgrid(x0+(np.arange(w)+.5)/w*(x1-x0),y0+(np.arange(h)+.5)/h*(y1-y0))
    x,z=grid(34,72,-3.6,3.6,0,3.4); wall=half(patch(log(up(r['wall'])),(abs(x)<.62)&(z<2.42)))
    soft=lambda a,s:np.stack([[gaussian_filter(a[k,...,c],s,mode='nearest') for c in range(3)] for k in range(len(a))]).transpose(0,2,3,1)
    low=[soft(wall,.6),soft(half(log(up(r['floor']))),.6)]
    turn=lambda a:a.transpose(0,2,1,3)                              # 높이를 가로로 눕힌다
    for a in(turn(up(r['jambR'])[:,:,::-1]),turn(up(r['jambL'])),r['jambT']):
        a=half(log(a)); low.append(soft(np.pad(a,((0,0),(0,0),(0,36-a.shape[2]),(0,0)),mode='edge'),.5))
    # 문짝의 기울어진 면이 받는 빛: 문 끝 쪽과 경첩 쪽, 위와 아래를 나란히 둔다.
    door=np.load(f'{I}/door.npz'); cell=lambda n:np.round(soft(log(up(door[n])),.7)*16)/16
    for a,b in(('right','left'),('up','down')): low.append(np.pad(np.concatenate([cell(a),cell(b)],2),((0,0),(0,0),(0,4),(0,0)),mode='edge'))
    low=np.concatenate(low,1); q=np.round(low*64).astype(np.int32); d=np.diff(q,axis=0,prepend=0); d=np.diff(d,axis=2,prepend=0); d=((d<<1)^(d>>31)).astype(np.uint16); print('low',low.shape,low.min(),low.max(),d.max())
    b=gzip.compress((d&255).astype(np.uint8).tobytes()+(d>>8).astype(np.uint8).tobytes(),9,mtime=0); open(f'{O}/room.bin','wb').write(b); print('room.bin',len(b))
    x,z=grid(160,96,-.75,.75,0,2.5); frame=patch(log(up(r['frame'])),(abs(x)<.492)&(z<2.272)); frame=np.pad(frame,((0,0),(0,64),(0,0),(0,0)),mode='edge')
    # 몰딩은 셰이더가 그리지만, 몰딩이 멀리까지 빛을 막는 만큼은 몰딩이 있는 문(room.npz)과 견줘 넓게 흐려 넣는다.
    flat=soft(log(up(door['flat'])),.8); x,z=grid(224,96,0,.966,.008,2.27); real=patch(log(up(r['door'])),np.hypot(x-.896,z-1.04)<.05)
    tile=np.concatenate([flat+soft(real-flat,4.),soft(frame,.5)],2)
    save('room',((tile+11)/13).reshape(-1,192,3),78)
