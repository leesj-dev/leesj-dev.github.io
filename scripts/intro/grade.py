# 밝은 곳의 빛 번짐과 약한 비네팅. 0~1 실수로 돌려준다. 고운 입자는 압축하면 사라지므로 브라우저에서 얹는다.
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
def grade(src):
    im=Image.open(src).convert('RGB'); w,h=im.size; a=np.asarray(im,np.float32)/255; lin=a**2.2
    hot=np.clip(lin-.30,0,None)*1.6; g=np.zeros_like(lin)
    for r,k in((.0035,.55),(.011,.35),(.035,.22)):
        g+=gaussian_filter(np.clip(hot,0,1),(r*w,r*w,0))*k
    lin=1-(1-np.clip(lin,0,1))*(1-np.clip(g,0,1)); y,x=np.mgrid[-1:1:h*1j,-1:1:w*1j]; lin*=(1-.20*np.clip((x*x*.8+y*y*.6)-.35,0,1))[...,None]
    return np.clip(lin,0,1)**(1/2.2)
if __name__=='__main__': Image.fromarray((grade(sys.argv[1])*255+.5).astype(np.uint8)).save(sys.argv[2])
