# 첫 화면의 방과 문, 밤 풍경을 Blender(Cycles)로 그린다. 실행 방법은 README의 ‘첫 화면’에 있다.
# 인자: 너비 높이 샘플수 이름... (f000은 닫힌 문, f149는 밖으로 나온 뒤)
import bpy, sys, math, random, os
import numpy as np
D=os.path.dirname(os.path.abspath(__file__)); arg=sys.argv[sys.argv.index('--')+1:]
W,H,SPP=int(arg[0]),int(arg[1]),int(arg[2]); shots=arg[3:]
random.seed(4); rng=np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene

# ---------- 하늘 그림 ----------
def fbm(h,w,octs,base,seed,ridge=False):
    r=np.random.default_rng(seed); out=np.zeros((h,w),np.float32); amp=1; tot=0
    for o in range(octs):
        gh,gw=max(2,int(base*2**o*h/w)+2),int(base*2**o)+2
        g=r.random((gh,gw)).astype(np.float32)
        y=np.linspace(0,gh-1.001,h); x=np.linspace(0,gw-1.001,w); yi=y.astype(int); xi=x.astype(int)
        fy=(y-yi)[:,None]; fx=(x-xi)[None]; fy=fy*fy*(3-2*fy); fx=fx*fx*(3-2*fx)
        a=g[yi][:,xi]; b=g[yi][:,xi+1]; c=g[yi+1][:,xi]; d=g[yi+1][:,xi+1]
        n=(a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy
        if ridge: n=1-np.abs(2*n-1)
        out+=amp*n; tot+=amp; amp*=.52
    return out/tot
def sky(w=4096,h=2560):
    y,x=np.mgrid[0:h,0:w].astype(np.float32); u=x/w; v=1-y/h                       # v: 아래 0
    warp=(fbm(h,w,5,4,11)-.5)*.16
    # 은하수: 오른쪽 아래에서 왼쪽 위로 휘어 오르는 띠
    cx=.80-.74*v+.20*v*v; d=(u-cx+warp)*np.cos(.55)
    band=np.exp(-(d/.105)**2); core=np.exp(-(d/.048)**2)
    n1=fbm(h,w,7,7,21); n2=fbm(h,w,7,10,31,True)
    dust=np.clip((n2-.52)*4.2,0,1)*np.exp(-((d+.012)/.06)**2)
    glow=band*(.35+1.1*n1)+core*(.55+.9*n1); glow=np.clip(glow*(1-.93*dust),0,None)*np.clip(v*3.2+.12,0,1)
    top=np.array([.006,.013,.045]); mid=np.array([.018,.05,.125]); low=np.array([.055,.13,.20]); hor=np.array([.23,.30,.33])
    f=lambda a,b,t:a+(b-a)*t[...,None]
    s=lambda e0,e1:(lambda t:t*t*(3-2*t))(np.clip((v-e0)/(e1-e0),0,1))
    img=f(hor,low,s(0,.13)); img=img+(mid-img)*s(.05,.42)[...,None]; img=img+(top-img)*s(.35,1)[...,None]
    img=img*(.9+.2*fbm(h,w,4,3,41))[...,None]
    warm=np.clip(core*(n1-.35)*2.2*(1-dust),0,1)*np.clip(1.15-v,0,1)
    img+=glow[...,None]*np.array([.13,.15,.24])*1.0+warm[...,None]*np.array([.40,.22,.15])*1.0
    # 별: 은하수 쪽에 더 촘촘하게
    st=np.zeros((h,w,3),np.float32); N=52000
    sx=rng.random(N*2); sy=rng.random(N*2); pd=band[(sy*(h-1)).astype(int),(sx*(w-1)).astype(int)]
    keep=rng.random(N*2)<.22+.78*pd; sx=sx[keep]; sy=sy[keep]; m=len(sx)
    b=.09*(1-rng.random(m))**(-.80); b=np.clip(b,0,9); T=rng.random(m)
    col=np.stack([.75+.4*T,.86+.1*T,1.15-.4*T],1)
    px=(sx*(w-9)+4).astype(int); py=(sy*(h-9)+4).astype(int); fade=np.clip((1-py/h)*4,.1,1)
    for k in range(m):
        q=b[k]*fade[k]; r=.50+min(.62,q*.12); R=int(math.ceil(r*2.4)); yy,xx=np.mgrid[-R:R+1,-R:R+1]
        y0,x0=py[k],px[k]
        if y0-R<0 or x0-R<0 or y0+R>=h or x0+R>=w: continue
        st[y0-R:y0+R+1,x0-R:x0+R+1]+=np.exp(-(xx**2+yy**2)/(2*r*r))[...,None]*col[k]*q
    return np.clip(img+st,0,12)
path=f'{D}/sky.npy'
if not os.path.exists(path): np.save(path,sky().astype(np.float32))
S=np.load(path); h,w=S.shape[:2]
im=bpy.data.images.new('sky',w,h,float_buffer=True); im.colorspace_settings.name='Linear Rec.709'
im.pixels.foreach_set(np.dstack([S[::-1],np.ones((h,w),np.float32)]).ravel()); im.pack()

# ---------- 도우미 ----------
def mat(name,color=(.5,.5,.5),rough=.6,metal=0,**k):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; b=n.get('Principled BSDF')
    b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    for a,v in k.items(): b.inputs[a.replace('_',' ')].default_value=v
    return m
def N(m,t,**inp):
    n=m.node_tree.nodes.new(t)
    for k,v in inp.items(): n.inputs[k].default_value=v
    return n
def L(m,a,b): m.node_tree.links.new(a,b)
def obj(name,me,m=None):
    o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
    if m: me.materials.append(m)
    return o
def box(name,lo,hi,m,bevel=0,parent=None):
    me=bpy.data.meshes.new(name); x0,y0,z0=lo; x1,y1,z1=hi
    v=[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]
    me.from_pydata(v,[],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]); me.update()
    o=obj(name,me,m)
    if bevel:
        q=o.modifiers.new('b','BEVEL'); q.width=bevel; q.segments=3
    if parent: o.parent=parent
    return o
def bump(m,scale,strength,dist=.002,detail=6,coord='Object',stretch=None):
    b=m.node_tree.nodes['Principled BSDF']; tc=N(m,'ShaderNodeTexCoord'); no=N(m,'ShaderNodeTexNoise',Scale=scale,Detail=detail)
    src=tc.outputs[coord]
    if stretch: mp=N(m,'ShaderNodeMapping',Scale=stretch); L(m,src,mp.inputs[0]); src=mp.outputs[0]
    L(m,src,no.inputs['Vector']); bu=N(m,'ShaderNodeBump',Strength=strength,Distance=dist); L(m,no.outputs[0],bu.inputs['Height']); L(m,bu.outputs[0],b.inputs['Normal']); return no
# ---------- 방 ----------
plaster=mat('plaster',(.40,.41,.44),.82); bump(plaster,26,.35,.004)
paint=mat('paint',(.10,.125,.17),.38); bump(paint,60,.12,.001,3,stretch=(1,1,.08))
trim=mat('trim',(.30,.31,.33),.42)
floor=mat('floor',(.1,.06,.04),.3)
b=floor.node_tree.nodes['Principled BSDF']; tc=N(floor,'ShaderNodeTexCoord'); mp=N(floor,'ShaderNodeMapping',Rotation=(0,0,math.pi/2)); L(floor,tc.outputs['Object'],mp.inputs[0])
br=N(floor,'ShaderNodeTexBrick'); br.offset=.37; L(floor,mp.outputs[0],br.inputs['Vector'])
for k,v in {'Color1':(.115,.062,.036,1),'Color2':(.055,.030,.019,1),'Mortar':(.004,.003,.002,1),'Scale':1,'Mortar Size':.0025,'Brick Width':1.9,'Row Height':.145}.items(): br.inputs[k].default_value=v
g=N(floor,'ShaderNodeTexNoise',Scale=9,Detail=9,Distortion=.6); ms=N(floor,'ShaderNodeMapping',Scale=(16,.9,1)); L(floor,tc.outputs['Object'],ms.inputs[0]); L(floor,ms.outputs[0],g.inputs['Vector'])
mx=floor.node_tree.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='OVERLAY'; mx.inputs[0].default_value=.75
L(floor,br.outputs[0],mx.inputs[6]); L(floor,g.outputs[0],mx.inputs[7]); L(floor,mx.outputs[2],b.inputs['Base Color'])
rr=N(floor,'ShaderNodeMapRange',**{'To Min':.17,'To Max':.42}); L(floor,g.outputs[0],rr.inputs[0]); L(floor,rr.outputs[0],b.inputs['Roughness'])
bu=N(floor,'ShaderNodeBump',Strength=.35,Distance=.002); L(floor,br.outputs[1],bu.inputs['Height']); bu.invert=True; bu2=N(floor,'ShaderNodeBump',Strength=.10,Distance=.002); L(floor,g.outputs[0],bu2.inputs['Height']); L(floor,bu.outputs[0],bu2.inputs['Normal']); L(floor,bu2.outputs[0],b.inputs['Normal'])
DW,DH,T=.5,2.28,.16                                                # 문 반폭, 높이, 벽 두께
box('floor',(-4,-9,-.1),(4,T,0),floor)
box('wl',(-4,0,0),(-DW,T,3.6),plaster); box('wr',(DW,0,0),(4,T,3.6),plaster); box('wt',(-DW,0,DH),(DW,T,3.6),plaster)
box('sl',(-4.1,-9,0),(-3.6,T,3.6),plaster); box('sr',(3.6,-9,0),(4.1,T,3.6),plaster); box('ce',(-4,-9,3.4),(4,T,3.6),plaster); box('bk',(-4,-9.1,0),(4,-9,3.6),plaster)
for s in(-1,1):
    a,c=sorted((s*(DW+.0),s*(DW+.105))); box('case',(a,-.028,0),(c,.0,DH+.105),trim,.006); a,c=sorted((s*(DW+.105),s*3.6)); box('base',(a,-.018,0),(c,0,.14),trim,.005)
box('casetop',(-DW,-.028,DH),(DW,0,DH+.105),trim,.006)
box('jl',(-DW-.001,0,0),(-DW+.012,T,DH),trim); box('jr',(DW-.012,0,0),(DW+.001,T,DH),trim); box('jt',(-DW,0,DH-.012),(DW,T,DH+.001),trim)
# 문: 바깥으로 열린다. 경첩은 왼쪽.
hinge=bpy.data.objects.new('hinge',None); sc.collection.objects.link(hinge); hinge.location=(-DW+.014,T-.045,0)
w_=2*DW-.034; TH=.045; box('slab',(0,0,.008),(w_,TH,DH-.018),paint,.003,hinge)
for z0,z1 in((.22,.98),(1.12,2.08)):
    for x0,x1 in((.13,w_/2-.045),(w_/2+.045,w_-.13)):
        for y0,y1 in((-.011,.001),(TH-.001,TH+.011)):
            m_=.022
            for lo,hi in(((x0,z0),(x1,z0+m_)),((x0,z1-m_),(x1,z1)),((x0,z0),(x0+m_,z1)),((x1-m_,z0),(x1,z1))): box('mould',(lo[0],y0,lo[1]),(hi[0],y1,hi[1]),paint,.006,hinge)
            box('panel',(x0+.055,y0*.7,z0+.055),(x1-.055,y1 if y0<0 else y0+.008,z1-.055),paint,.012,hinge)
brass=mat('brass',(.78,.56,.28),.22,1)
def cyl(r,d,loc,rot,m,parent):
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=d,vertices=48,location=loc,rotation=rot); o=bpy.context.object; o.data.materials.append(m); o.parent=parent; q=o.modifiers.new('b','BEVEL'); q.width=.002; q.segments=2; bpy.ops.object.shade_smooth()
for sy,y in((-1,0),(1,TH)):
    cyl(.028,.010,(w_-.07,y+sy*.005,1.04),(math.pi/2,0,0),brass,hinge); cyl(.009,.05,(w_-.07,y+sy*.03,1.04),(math.pi/2,0,0),brass,hinge); cyl(.0095,.125,(w_-.07-.05,y+sy*.055,1.04),(0,math.pi/2,0),brass,hinge)
# ---------- 바깥 ----------
def emis(name,color,k):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); e=n.nodes.new('ShaderNodeEmission'); o=n.nodes.new('ShaderNodeOutputMaterial'); e.inputs[0].default_value=(*color,1); e.inputs[1].default_value=k; n.links.new(e.outputs[0],o.inputs[0]); return m,e
SK=.62; skm,e=emis('skym',(1,1,1),SK); ti=skm.node_tree.nodes.new('ShaderNodeTexImage'); ti.image=im; skm.node_tree.links.new(ti.outputs[0],e.inputs[0])
SW,SH=2300,1437; me=bpy.data.meshes.new('sky'); me.from_pydata([(-SW/2,900,-60),(SW/2,900,-60),(SW/2,900,SH-60),(-SW/2,900,SH-60)],[],[(0,1,2,3)]); uv=me.uv_layers.new(); [setattr(uv.data[i],'uv',c) for i,c in enumerate(((0,0),(1,0),(1,1),(0,1)))]; skyo=obj('sky',me,skm); skyo.visible_shadow=False
def field(name,x0,x1,y0,y1,nx,ny,fn,m):
    xs=np.linspace(x0,x1,nx); ys=np.linspace(y0,y1,ny); X,Y=np.meshgrid(xs,ys); Z=fn(X,Y,ny,nx); me=bpy.data.meshes.new(name)
    v=np.stack([X,Y,Z],-1).reshape(-1,3); i=np.arange((ny-1)*nx).reshape(ny-1,nx)[:,:-1].ravel(); f=np.stack([i,i+1,i+nx+1,i+nx],1)
    me.from_pydata(v.tolist(),[],f.tolist()); me.update(); me.polygons.foreach_set('use_smooth',np.ones(len(f),bool)); return obj(name,me,m)
def hazy(name,rock,haze,amt,low,base=.8,snow=None):                                   # 멀수록 푸른 안개에 잠긴다
    m=mat(name,rock,.95); t=m.node_tree; b=t.nodes['Principled BSDF']; out=t.nodes['Material Output']; e=N(m,'ShaderNodeEmission',Strength=1); e.inputs[0].default_value=(*haze,1)
    g=N(m,'ShaderNodeNewGeometry'); s=N(m,'ShaderNodeSeparateXYZ'); L(m,g.outputs['Position'],s.inputs[0]); r=N(m,'ShaderNodeMapRange',**{'From Min':-2,'From Max':low,'To Min':base,'To Max':amt}); r.interpolation_type='SMOOTHERSTEP'; L(m,s.outputs[2],r.inputs[0])
    x=N(m,'ShaderNodeMixShader'); L(m,r.outputs[0],x.inputs[0]); L(m,b.outputs[0],x.inputs[1]); L(m,e.outputs[0],x.inputs[2]); L(m,x.outputs[0],out.inputs[0]); bump(m,.09,1,5,12)
    if snow:
        no=N(m,'ShaderNodeTexNoise',Scale=.03,Detail=10); L(m,g.outputs['Position'],no.inputs['Vector']); nz=N(m,'ShaderNodeSeparateXYZ'); L(m,g.outputs['Normal'],nz.inputs[0])
        h_=N(m,'ShaderNodeMapRange',**{'From Min':snow,'From Max':snow*1.9}); L(m,s.outputs[2],h_.inputs[0]); a=N(m,'ShaderNodeMath'); a.operation='MULTIPLY'; L(m,h_.outputs[0],a.inputs[0]); L(m,nz.outputs[2],a.inputs[1]); c=N(m,'ShaderNodeMath'); c.operation='ADD'; L(m,a.outputs[0],c.inputs[0]); L(m,no.outputs[0],c.inputs[1])
        k=N(m,'ShaderNodeMapRange',**{'From Min':.72,'From Max':.86}); L(m,c.outputs[0],k.inputs[0]); q=m.node_tree.nodes.new('ShaderNodeMix'); q.data_type='RGBA'; q.inputs[6].default_value=(*rock,1); q.inputs[7].default_value=(.72,.78,.88,1); L(m,k.outputs[0],q.inputs[0]); L(m,q.outputs[2],b.inputs['Base Color'])
    return m
def ridge(seed,base,ht,cx,sharp):
    def fn(X,Y,ny,nx):
        n=fbm(ny,nx,8,base,seed,True); y=(Y-Y.min())/(Y.max()-Y.min()); env=np.sin(np.pi*np.clip(y,0,1))**.8; val=.42+.58*np.clip(np.abs(X-cx)/520,0,1)**.9
        return -6+ht*env*val*np.clip(n*1.5-.42,0,None)**sharp
    return fn
field('m3',-1100,1100,540,860,1100,260,ridge(3,9,330,60,1.35),hazy('h3',(.09,.10,.13),(.045,.085,.13),.34,130,.85,62))
field('m2',-800,800,330,560,1000,220,ridge(9,8,190,-40,1.3),hazy('h2',(.05,.06,.075),(.022,.050,.082),.20,60,.8,95))
field('m1',-520,520,205,330,900,140,ridge(17,7,74,10,1.2),hazy('h1',(.016,.024,.022),(.014,.034,.056),.05,16,.62))
lake=mat('lake',(.004,.010,.018),.035,IOR=1.33); lake.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=.9; bump(lake,.55,.10,.06,4,stretch=(1,2.6,1))
box('lake',(-1200,14,-1.75),(1200,900,-1.55),lake)
def bank(X,Y,ny,nx):
    s=np.clip((Y-1)/15,0,1); return -.06-1.75*s**1.7+(fbm(ny,nx,5,7,5)-.5)*.42*np.clip(Y/3,0,1)*(1-.6*s)+.30*np.clip(np.abs(X)/9-.4,0,1.3)*(1-s)
soil=mat('soil',(.012,.018,.010),1); ground=field('ground',-16,16,T,20,220,150,bank,soil)
# 풀과 꽃
def blade(bm,x,y,h,w,lean,yaw,seg=5):
    base=len(bm['v']); dx,dy=math.cos(yaw),math.sin(yaw)
    for i in range(seg+1):
        t=i/seg; r=lean*t*t*h; z=h*(t-.28*lean*t*t); ww=w*(1-t**1.6)*.5+.0002
        for s in(-1,1): bm['v'].append((x+dx*r-dy*ww*s,y+dy*r+dx*ww*s,z))
        if i: a=base+2*(i-1); bm['f'].append((a,a+1,a+3,a+2))
def leafmat(name,c,tr,k=.5):
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); d=N(m,'ShaderNodeBsdfDiffuse'); d.inputs[0].default_value=(*c,1); q=N(m,'ShaderNodeBsdfTranslucent'); q.inputs[0].default_value=(*tr,1); gl=N(m,'ShaderNodeBsdfGlossy',Roughness=.38); gl.inputs[0].default_value=(.5,.55,.6,1)
    a=N(m,'ShaderNodeMixShader',Fac=k); c2=N(m,'ShaderNodeMixShader',Fac=.022); o=N(m,'ShaderNodeOutputMaterial'); L(m,d.outputs[0],a.inputs[1]); L(m,q.outputs[0],a.inputs[2]); L(m,a.outputs[0],c2.inputs[1]); L(m,gl.outputs[0],c2.inputs[2]); L(m,c2.outputs[0],o.inputs[0]); return m
grassm=[leafmat('g1',(.022,.040,.026),(.040,.078,.040)),leafmat('g2',(.030,.042,.032),(.055,.080,.050)),leafmat('g3',(.016,.034,.028),(.030,.066,.044))]
gc=bpy.data.collections.new('grass'); fc=bpy.data.collections.new('flower')
for k in range(7):
    bm=dict(v=[],f=[])
    for _ in range(34):
        a=random.random()*6.283; r=.075*math.sqrt(random.random()); blade(bm,r*math.cos(a),r*math.sin(a),random.uniform(.13,.36),random.uniform(.0035,.0065),random.uniform(.05,.5),random.random()*6.283)
    me=bpy.data.meshes.new('gr'); me.from_pydata(bm['v'],[],bm['f']); me.materials.append(grassm[k%3]); me.polygons.foreach_set('use_smooth',[True]*len(bm['f'])); gc.objects.link(bpy.data.objects.new('gr',me))
petal=leafmat('petal',(.80,.82,.86),(.85,.86,.92),.42); yolk=mat('yolk',(.85,.50,.03),.7); stem=grassm[0]
for k in range(5):                                                  # 표지와 같은 열네 장짜리 흰 꽃
    v=[];f=[];mi=[]; hgt=random.uniform(.30,.46); tilt=random.uniform(.25,.75); yaw=-math.pi/2+random.uniform(-.7,.7); R=random.uniform(.030,.040)
    bm=dict(v=v,f=f); ang=0
    for s in range(3): blade(bm,0,0,hgt*1.02,.0034,.10,yaw+s*2.09,6)
    mi+= [0]*len(f)
    ct=np.array([math.cos(yaw)*hgt*.10*.5,math.sin(yaw)*hgt*.10*.5,hgt]); n=np.array([math.cos(yaw)*math.sin(tilt),math.sin(yaw)*math.sin(tilt),math.cos(tilt)]); u=np.cross(n,[0,0,1]); u/=np.linalg.norm(u); q=np.cross(n,u)
    for i in range(14):
        a=i/14*6.283+random.uniform(-.05,.05); d=u*math.cos(a)+q*math.sin(a); p=np.cross(n,d); base=len(v); L_=R*random.uniform(.92,1.06); lift=random.uniform(-.1,.12)
        for j in range(6):
            t=j/5; ww=.0105*math.sin(math.pi*min(1,.12+t*.80))**.7*(1 if j<5 else .55); c=ct+d*(.006+L_*t)+n*(lift*L_*t-.16*L_*t*t)
            for s,e_ in((-1,.0014),(0,0),(1,.0014)): v.append(tuple(c+p*ww*.5*s+n*e_))
            if j:
                a0=base+3*(j-1); f+= [(a0,a0+1,a0+4,a0+3),(a0+1,a0+2,a0+5,a0+4)]; mi+=[1,1]
    base=len(v); rr_=.0095
    for i in range(5):
        th=i/4*math.pi/2
        for j in range(14): ph=j/14*6.283; v.append(tuple(ct+(u*math.cos(ph)+q*math.sin(ph))*rr_*math.cos(th)+n*(.002+rr_*.62*math.sin(th))))
        if i:
            for j in range(14): a0=base+14*(i-1); f.append((a0+j,a0+(j+1)%14,a0+14+(j+1)%14,a0+14+j)); mi.append(2)
    me=bpy.data.meshes.new('fl'); me.from_pydata(v,[],f); [me.materials.append(x) for x in(stem,petal,yolk)]; me.polygons.foreach_set('material_index',mi); me.polygons.foreach_set('use_smooth',[True]*len(f)); me.update(); fc.objects.link(bpy.data.objects.new('fl',me))
def scatter(target,coll,density,smin,smax,seed,near):
    ng=bpy.data.node_groups.new('s','GeometryNodeTree'); ng.interface.new_socket('Geometry',in_out='INPUT',socket_type='NodeSocketGeometry'); ng.interface.new_socket('Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry'); n=ng.nodes; l=ng.links.new
    gi=n.new('NodeGroupInput'); go=n.new('NodeGroupOutput'); d=n.new('GeometryNodeDistributePointsOnFaces'); d.inputs['Seed'].default_value=seed
    pos=n.new('GeometryNodeInputPosition'); sp=n.new('ShaderNodeSeparateXYZ'); l(pos.outputs[0],sp.inputs[0]); r=n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value=near; r.inputs['From Max'].default_value=15.2; r.inputs['To Min'].default_value=density; r.inputs['To Max'].default_value=density*.16; l(sp.outputs[1],r.inputs[0])
    c=n.new('ShaderNodeMath'); c.operation='GREATER_THAN'; c.inputs[1].default_value=near; l(sp.outputs[1],c.inputs[0]); c2=n.new('ShaderNodeMath'); c2.operation='LESS_THAN'; c2.inputs[1].default_value=15.4; l(sp.outputs[1],c2.inputs[0]); mu=n.new('ShaderNodeMath'); mu.operation='MULTIPLY'; l(c.outputs[0],mu.inputs[0]); l(c2.outputs[0],mu.inputs[1]); mv=n.new('ShaderNodeMath'); mv.operation='MULTIPLY'; l(mu.outputs[0],mv.inputs[0]); l(r.outputs[0],mv.inputs[1])
    last=mv
    if seed==2:                                                     # 꽃은 무리 지어 핀다
        no=n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=.55; no.inputs['Detail'].default_value=2; q=n.new('ShaderNodeMapRange'); q.inputs['From Min'].default_value=.46; q.inputs['From Max'].default_value=.62; l(no.outputs[0],q.inputs[0]); last=n.new('ShaderNodeMath'); last.operation='MULTIPLY'; l(mv.outputs[0],last.inputs[0]); l(q.outputs[0],last.inputs[1])
    l(gi.outputs[0],d.inputs['Mesh']); l(last.outputs[0],d.inputs['Density']); ci=n.new('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value=coll; ci.inputs['Separate Children'].default_value=True; ci.inputs['Reset Children'].default_value=True
    i=n.new('GeometryNodeInstanceOnPoints'); i.inputs['Pick Instance'].default_value=True; l(d.outputs[0],i.inputs['Points']); l(ci.outputs[0],i.inputs['Instance'])
    rv=n.new('FunctionNodeRandomValue'); rv.data_type='FLOAT_VECTOR'; rv.inputs[0].default_value=(-.12,-.12,0 if seed==1 else -.8); rv.inputs[1].default_value=(.12,.12,6.283 if seed==1 else .8); l(rv.outputs[0],i.inputs['Rotation'])
    rs=n.new('FunctionNodeRandomValue'); rs.data_type='FLOAT'; fl=[s for s in rs.inputs if s.enabled and s.type=='VALUE']; fl[0].default_value=smin; fl[1].default_value=smax; l(next(o for o in rs.outputs if o.enabled),i.inputs['Scale'])
    j=n.new('GeometryNodeJoinGeometry'); l(i.outputs[0],j.inputs[0]); l(gi.outputs[0],j.inputs[0]); l(j.outputs[0],go.inputs[0]); q=target.modifiers.new('s','NODES'); q.node_group=ng
g1=ground; me2=ground.data.copy(); g2=bpy.data.objects.new('ground2',me2); sc.collection.objects.link(g2)
scatter(g1,gc,380,.55,1.35,1,.32); scatter(g2,fc,30,.7,1.15,2,1.1)
# 반딧불
ff,_=emis('fire',(1,.55,.13),16)
for _ in range(46):
    y=random.uniform(2.2,15); x=random.uniform(-.55,.55)*(y+1.5); bpy.ops.mesh.primitive_ico_sphere_add(radius=random.uniform(.003,.006)*(1+y*.05),subdivisions=2,location=(x,y,-.06-1.75*max(0,(y-1)/15)**1.7+random.uniform(.25,1.15))); bpy.context.object.data.materials.append(ff)
train=bpy.data.objects.new('train',None); sc.collection.objects.link(train)
shell=mat('shell',(.10,.12,.15),.35,.6); win,_=emis('win',(1,.52,.17),2.6); head,_=emis('head',(1,.80,.5),25); pier=mat('pier',(.02,.024,.028),.9)
for c in range(4):
    x=c*17.6; box('car',(x,-1.4,0),(x+17,1.4,3.3),shell,.35,train)
    for k in range(7):
        if k in(1,5): box('door',(x+1+k*2.2,-1.44,.35),(x+1+k*2.2+1.5,-1.41,2.7),win,0,train)
        else: box('w',(x+.8+k*2.2,-1.44,1.25),(x+.8+k*2.2+1.8,-1.41,2.45),win,0,train)
for y_ in(-.8,.8): box('hl',(70.0-.02,y_-.16,.7),(70.05,y_+.16,1.0),head,0,train)
train.location=(0,196,1.9)
box('deck',(-900,194.2,1.2),(900,197.8,1.85),pier); [box('p',(x,195.2,-2),(x+1.1,196.8,1.25),pier) for x in range(-300,300,15)]
# ---------- 빛 ----------
def lamp(kind,name,energy,color,loc=(0,0,0),rot=(0,0,0),**k):
    l=bpy.data.lights.new(name,kind); l.energy=energy; l.color=color; [setattr(l,a,v) for a,v in k.items()]; o=bpy.data.objects.new(name,l); o.location=loc; o.rotation_euler=rot; sc.collection.objects.link(o); return o
from mathutils import Vector
moon=lamp('SUN','moon',5.2,(.62,.78,1),angle=.010); moon.rotation_euler=Vector((.42,-1,-.46)).to_track_quat('-Z','Y').to_euler()
lamp('AREA','fill',16,(.35,.5,1),(0,-7.5,3.2),(math.radians(35),0,0),size=4)
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; bg=wd.node_tree.nodes['Background']; bg.inputs[0].default_value=(.10,.19,.34,1); bg.inputs[1].default_value=.8
fog=bpy.data.materials.new('fog'); fog.use_nodes=True; fog.node_tree.nodes.clear(); vs=N(fog,'ShaderNodeVolumeScatter',Density=.042,Anisotropy=.45); o_=N(fog,'ShaderNodeOutputMaterial'); L(fog,vs.outputs[0],o_.inputs['Volume']); box('fog',(-3.59,-8.99,.001),(3.59,T+.9,3.39),fog)
# ---------- 카메라와 렌더 ----------
cam=bpy.data.cameras.new('cam'); co=bpy.data.objects.new('cam',cam); sc.collection.objects.link(co); sc.camera=co; cam.sensor_width=36; cam.clip_end=3000; cam.clip_start=.02
sc.render.engine='CYCLES'; cy=sc.cycles; pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices(); [setattr(d,'use',d.type=='METAL') for d in pr.devices]; cy.device='GPU'
cy.samples=SPP; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.02; cy.use_denoising=True; cy.max_bounces=6; cy.sample_clamp_indirect=4; cy.volume_bounces=0; cy.caustics_reflective=False; cy.caustics_refractive=False
sc.render.resolution_x=W; sc.render.resolution_y=H; sc.render.use_persistent_data=True; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.9; sc.render.image_settings.file_format='PNG'
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
COUNT=150
def path(start=.05,n=6000):
    # 화면에서 보이는 움직임이 일정하도록 가까운 물체까지의 거리에 비례해 다가간다. 문을 지난 뒤에는 풀밭까지의 거리를 기준으로 한다.
    def run(k):
        y=-5.4; out=[]
        for i in range(n+1):
            t=i/n; out.append(y); w=1-ss(.30,.70,-y); y+=k*(max(-y,0)*(1-w)+1.15*w)*ss(start,start+.2,t)*(1-ss(.84,1,t))/n
        return out
    lo,hi=.1,20
    for _ in range(50):
        k=(lo+hi)/2; lo,hi=(k,hi) if run(k)[-1]<.95 else (lo,k)
    return run(k)
PATH=path()
exposure=lambda t:.9+1.5*(1-ss(0,.36,t))
def pose(t):
    y=PATH[round(t*6000)]; m=(y+5.4)/6.35
    hinge.rotation_euler=(0,0,math.radians(6.5+98.7*ss(0,.52,t)**1.15)); train.location.x=-150+165*ss(.30,1.15,t)
    co.location=(0,y,1.32-.42*ss(.45,1,t)); cam.lens=27-3*m; co.rotation_euler=(math.radians(89.2+7.9*ss(.35,1,t)),0,0); cam.dof.focus_distance=5.5+44*ss(.22,.62,t)
cam.dof.use_dof=True; cam.dof.aperture_fstop=1.4
# 장마다 자세를 기록해 두면 Cycles가 앞뒤 장을 보고 잔상을 넣는다.
for f in range(COUNT):
    pose(f/(COUNT-1)); hinge.keyframe_insert('rotation_euler',frame=f); train.keyframe_insert('location',frame=f)
    co.keyframe_insert('location',frame=f); co.keyframe_insert('rotation_euler',frame=f); cam.keyframe_insert('lens',frame=f); cam.dof.keyframe_insert('focus_distance',frame=f)
sc.render.use_motion_blur=True; sc.render.motion_blur_shutter=.35; cy.use_animated_seed=True
import time
for n in shots:                                                     # f000~f149, 마지막 장면 final, 산 윤곽 ridge
    out=f'{D}/out/{n}.png'
    if os.path.exists(out): continue
    if n=='ridge': skyo.visible_camera=False; sc.render.film_transparent=True; sc.render.image_settings.color_mode='RGBA'
    f=int(n[1:]) if n[0]=='f' and n!='final' else COUNT-1
    sc.render.use_motion_blur=n not in('final','ridge'); sc.frame_set(f); sc.view_settings.exposure=exposure(f/(COUNT-1))
    sc.render.filepath=out; q=time.time(); bpy.ops.render.render(write_still=True); print('SHOT',n,round(time.time()-q,1),flush=True)
