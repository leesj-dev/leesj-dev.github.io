# 밝은 곳의 빛 번짐, 약한 비네팅, 고운 입자
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
def grade(src,seed=0):
    im=Image.open(src).convert('RGB'); w,h=im.size; a=np.asarray(im,np.float32)/255; lin=a**2.2
    hot=np.clip(lin-.30,0,None)*1.6; g=np.zeros_like(lin)
    for r,k in((.0035,.55),(.011,.35),(.035,.22)):
        g+=gaussian_filter(np.clip(hot,0,1),(r*w,r*w,0))*k
    lin=1-(1-np.clip(lin,0,1))*(1-np.clip(g,0,1)); y,x=np.mgrid[-1:1:h*1j,-1:1:w*1j]; lin*=(1-.20*np.clip((x*x*.8+y*y*.6)-.35,0,1))[...,None]
    o=np.clip(lin,0,1)**(1/2.2); o+=np.random.default_rng(seed).normal(0,.0045,(h,w,1)); return Image.fromarray((np.clip(o,0,1)*255+.5).astype(np.uint8))
if __name__=='__main__': grade(sys.argv[1]).save(sys.argv[2])
