# 첫 화면의 WebGL 장면(src/lib/night.ts)에 쓸 자산을 scene.py의 장면에서 뽑는다. 먼 산은 Cycles로 그리고, 나머지는 위치와 모양만 저장한다.
# blender -b --factory-startup -P webgl_export.py -- data
# blender -b --factory-startup -P webgl_export.py -- far 4096 48     (near도 같은 방법으로 그린다)
# blender -b --factory-startup -P webgl_export.py -- room            (문 각도마다 방의 조명만 잰다)
# blender -b --factory-startup -P webgl_export.py -- door            (문짝의 앞면이 받는 빛을 다섯 방향으로 잰다)
import json, os, sys
job,*size_=sys.argv[sys.argv.index('--')+1:]; W_,SPP_=size_ or (16,1); sys.argv=['','--',str(W_),'16',str(SPP_)]
D=os.path.dirname(os.path.abspath(__file__)); O=f'{D}/out/gl'; os.makedirs(O,exist_ok=True)
exec(open(f'{D}/scene.py').read())
sc.frame_set(COUNT-1); bpy.context.view_layer.update()
if job=='data':
    parts=[]; head={}
    def put(name,a,**k):
        b=np.ascontiguousarray(a).tobytes(); b+=b'\0'*(-len(b)%4); head[name]=dict(at=sum(map(len,parts)),n=int(np.asarray(a).size),**k); parts.append(b)
    def pack(name,a,bits=16):                                           # 열마다 범위를 재서 정수로 줄인다
        a=np.asarray(a,np.float64); lo=a.min(0); hi=a.max(0); q=2**bits-1
        put(name,np.round((a-lo)/np.maximum(hi-lo,1e-9)*q).astype(np.uint16 if bits==16 else np.uint8),lo=lo.tolist(),hi=hi.tolist())
    seen=lambda x,y:(y>.9)&(np.abs(x)<.84*(y+1.6)+.6)                   # 카메라가 지나는 동안 화면에 들어오는 땅

    # 별: scene.py의 sky()와 같은 난수를 쓴다. 화면과 호수에 비치는 범위만 남긴다.
    h,w=2560,4096; y,x=np.mgrid[0:h,0:w].astype(np.float32); u=x/w; v=1-y/h
    warp=(fbm(h,w,5,4,11)-.5)*.16; cx=.80-.74*v+.20*v*v; d=(u-cx+warp)*np.cos(.55); band=np.exp(-(d/.105)**2); core=np.exp(-(d/.048)**2)
    r7=np.random.default_rng(7); M=104000; sx=r7.random(M); sy=r7.random(M); pd=band[(sy*(h-1)).astype(int),(sx*(w-1)).astype(int)]
    keep=r7.random(M)<.22+.78*pd; sx=sx[keep]; sy=sy[keep]; m=len(sx); b=np.clip(.09*(1-r7.random(m))**(-.80),0,9); T_=r7.random(m)
    b*=np.clip((1-sy)*4,.1,1); X=(sx-.5)*SW; Z=(1-sy)*SH-60; ok=(np.abs(X)<790)&(Z<650)&(Z>20)
    print('STARS',m,ok.sum()); pack('starPos',np.stack([X,Z],1)[ok]); pack('starTone',np.stack([np.log(b),T_],1)[ok],8)

    # 은하수: 단색 그림 세 장(빛, 따뜻한 빛, 완만한 얼룩)
    n1=fbm(h,w,7,7,21); n2=fbm(h,w,7,10,31,True); dust=np.clip((n2-.52)*4.2,0,1)*np.exp(-((d+.012)/.06)**2)
    glow=band*(.35+1.1*n1)+core*(.55+.9*n1); glow=np.clip(glow*(1-.93*dust),0,None)*np.clip(v*3.2+.12,0,1)
    warm=np.clip(core*(n1-.35)*2.2*(1-dust),0,1)*np.clip(1.15-v,0,1); mod=fbm(h,w,4,3,41)
    small=lambda a:a.reshape(h//4,4,w//4,4).mean((1,3))
    maps=[small(a) for a in(glow,warm,mod)]; head['milky']=[float(a.max()) for a in maps]
    np.save(f'{O}/milky.npy',np.concatenate([a/a.max() for a in maps]).astype(np.float32))

    # 땅의 굴곡
    n=fbm(150,220,5,7,5); put('ground',np.round(n[::2,::2]*255).astype(np.uint8),w=110,h=75)
    # 꽃: 모양 다섯 가지와 심은 자리
    names=[o.name for o in fc.objects]; P=[]
    for i in bpy.context.evaluated_depsgraph_get().object_instances:
        if i.is_instance and i.object.name in names:
            l,q,s=i.matrix_world.decompose(); e=q.to_euler(); P.append((l.x,l.y,l.z,e.x,e.y,e.z,s.x,names.index(i.object.name)))
    P=np.array(P); P=P[seen(P[:,0],P[:,1])]; P=P[np.argsort(P[:,7],kind='stable')]; print('FLOWERS',len(P))
    pack('flowerPos',P[:,:3]); pack('flowerTurn',P[:,3:7],8); head['flowerCount']=[int((P[:,7]==k).sum()) for k in range(5)]
    V=[];F=[];K=[];head['flowerMesh']=[]
    for o in fc.objects:
        me=o.data; me.calc_loop_triangles(); a=np.array([v.co[:] for v in me.vertices]); f=np.array([t.vertices[:] for t in me.loop_triangles]); mt=np.array([t.material_index for t in me.loop_triangles])
        k=np.zeros(len(a),np.uint8); [k.__setitem__(f[mt==j].ravel(),j) for j in range(3)]
        head['flowerMesh'].append(dict(v=sum(map(len,V)),nv=len(a),f=sum(map(len,F))*3,nf=len(f)*3)); V.append(a); F.append(f); K.append(k)
    pack('flowerVert',np.concatenate(V)); put('flowerPart',np.concatenate(K)); put('flowerFace',np.concatenate(F).astype(np.uint16))
    # 반딧불
    fl=[(*o.location,max(o.dimensions)/2) for o in bpy.data.objects if o.name.startswith('Icosphere')]; print('FLIES',len(fl)); pack('flies',fl)
    # AgX 색 변환표: log2로 -10~5인 장면 값을 화면 값(sRGB)으로 바꾼다
    import PyOpenColorIO as ocio
    cfg=ocio.Config.CreateFromFile(os.path.join(bpy.utils.resource_path('LOCAL'),'datafiles/colormanagement/config.ocio'))
    t=ocio.DisplayViewTransform(src='Linear Rec.709',display='sRGB',view='AgX'); g=ocio.LegacyViewingPipeline(); g.setDisplayViewTransform(t); g.setLooksOverrideEnabled(True); g.setLooksOverride('AgX - Medium High Contrast')
    cpu=g.getProcessor(cfg).getDefaultCPUProcessor(); G=32; ax=2**np.linspace(-10,5,G); B_,G_,R_=np.meshgrid(ax,ax,ax,indexing='ij'); lut=np.stack([R_,G_,B_],-1).reshape(-1,3).astype(np.float32).copy(); cpu.applyRGB(lut)
    put('lut',np.round(np.clip(lut,0,1)*255).astype(np.uint8),size=G); print('GREY',lut[(G*G+G+1)*21],2**(-10+15*21/31))
    # 카메라 경로 확인용
    head['pose']=[(PATH[round(f/(COUNT-1)*6000)]) for f in(0,60,90,120,149)]; print('POSE',head['pose'])
    hj=json.dumps(head,separators=(',',':')).encode(); hj+=b' '*(-len(hj)%4)
    open(f'{O}/scene.bin','wb').write(len(hj).to_bytes(4,'little')+hj+b''.join(parts)); print('BIN',len(b''.join(parts)),flush=True)

elif job in('room','door'):
    # ---------- 방의 조명 ----------
    # 면마다 바로 앞에 직교 카메라를 두고, 재질 색을 뺀 빛만 저장한다. 달빛이 직접 닿는 곳은 night.ts에서 계산하므로 뺀다.
    import OpenImageIO as oiio
    from mathutils import Matrix
    K=16; angle=[6.5+98.7*(k/(K-1))**1.5 for k in range(K)]
    for o in list(sc.objects):
        if o.type=='MESH' and (o.name.startswith(('Icosphere','car','door','w.','hl','deck','p.')) or o.name in('ground2','w','p')) and o.parent!=hinge and o.name not in('wl','wr','wt'): bpy.data.objects.remove(o)
    ground.modifiers.clear(); hinge.animation_data_clear(); co.animation_data_clear(); cam.animation_data_clear(); del S
    for o in hinge.children:
        if o.name.startswith('Cylinder'): o.visible_camera=False
    cam.dof.use_dof=False; cam.type='ORTHO'; cam.clip_start=.001; cam.shift_x=cam.shift_y=0; sc.render.use_motion_blur=False; cy.use_adaptive_sampling=False; cy.use_denoising=False
    vl=sc.view_layers[0]; vl.use_pass_diffuse_direct=vl.use_pass_diffuse_indirect=True; im_=sc.render.image_settings
    if hasattr(im_,'media_type'): im_.media_type='MULTI_LAYER_IMAGE'
    im_.file_format='OPEN_EXR_MULTILAYER'; im_.color_depth='32'
    look=lambda x,z,y:Matrix((x,z,[-v for v in y])).transposed().to_4x4()          # 화면의 오른쪽, 위, 보는 방향
    # 이름: 가로세로 픽셀, 샘플 수, 크기(m), 중심, 오른쪽, 위, 보는 방향
    X,Y,Z=(1,0,0),(0,1,0),(0,0,1); neg=lambda v:tuple(-c for c in v)
    views=dict(
        wall=((72,34),2048,(7.2,3.4),(0,-.10,1.7),X,Z,Y), frame=((96,160),768,(1.5,2.5),(0,-.10,1.25),X,Z,Y),
        floor=((72,32),2048,(7.2,2.56),(0,-1.12,.06),X,Y,neg(Z)),
        jambR=((8,64),4096,(.16,2.268),(.45,.08,1.134),neg(Y),Z,X), jambL=((8,64),4096,(.16,2.268),(-.45,.08,1.134),Y,Z,neg(X)), jambT=((32,8),4096,(.976,.16),(0,.08,2.22),X,neg(Y),Z),
        door=((96,224),1024,(w_,2.262),(w_/2,-.05,1.139),X,Z,Y))
    if job=='door':
        # 몰딩과 손잡이는 night/room.frag가 계산하므로 떼어 낸다. 기울어진 면의 빛은 60도 기울인 작은 조각을 격자로 띄워 잰다.
        # 조각은 카메라에만 보이고, 픽셀 한가운데만 찍어 조각 밖은 섞이지 않는다.
        for o in list(hinge.children):
            if not o.name.startswith('slab'): bpy.data.objects.remove(o)
        nx,nz=16,24; small=dict(flat=(views['door'][0],512,*views['door'][2:]))
        for name,(da,dz) in dict(right=(1,0),left=(-1,0),up=(0,1),down=(0,-1)).items():
            n_=np.array((da*.866,-.5,dz*.866)); u_=np.array((-dz,0,da)); v_=np.cross(n_,u_); V=[];F=[]
            for j in range(nz):
                for i in range(nx):
                    c=np.array(((i+.5)/nx*w_,-.006,.008+(j+.5)/nz*2.262)); b=len(V); V+=[tuple(c+.004*(p*u_+q*v_)) for p,q in((-1,-1),(1,-1),(1,1),(-1,1))]; F.append((b,b+1,b+2,b+3))
            me=bpy.data.meshes.new(name); me.from_pydata(V,[],F); me.update(); o=obj(name,me,paint); o.parent=hinge
            for k in('diffuse','glossy','shadow','transmission','volume_scatter'): setattr(o,'visible_'+k,False)
            small[name]=((nx,nz),4096,(w_,2.262),(w_/2,-.05,1.139),X,Z,Y)
        views=small
    def shoot(name):
        (w,h),spp,(sw,sh),at,r,u,f=views[name]; m=look(r,u,f); m.translation=at
        co.matrix_world=(hinge.matrix_world@m) if name=='door' or job=='door' else m
        if job=='door':
            cy.filter_width=1.5 if name=='flat' else .01                   # BOX 필터는 폭을 무시하므로 기본 필터를 쓴다
            for o in hinge.children: o.hide_render=o.name not in('slab',name)
        cam.ortho_scale=max(sw,sh); sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.pixel_aspect_x=max(1,(sw/w)/(sh/h)); sc.render.pixel_aspect_y=max(1,(sh/h)/(sw/w))
        cy.samples=spp; sc.render.filepath=f'{O}/pass.exr'; bpy.ops.render.render(write_still=True)
        b=oiio.ImageBuf(f'{O}/pass.exr'); out={}
        for q in range(b.nsubimages):
            b_=oiio.ImageBuf(f'{O}/pass.exr',q,0); c=b_.spec().channelnames; a=b_.get_pixels(oiio.FLOAT)
            for key in('Diffuse Direct','Diffuse Indirect','DiffDir','DiffInd'):
                ix=[c.index(n) for ch in'RGB' for n in c if n.endswith(f'{key}.{ch}')]
                if len(ix)==3: out['dir' if 'Dir' in key else 'ind']=a[...,ix]
        return out
    got={n:[] for n in views}; q=time.time()
    for k,g_ in enumerate(angle):
        hinge.rotation_euler=(0,0,math.radians(g_)); bpy.context.view_layer.update(); full={}
        moon.hide_render=False
        for n in views: full[n]=shoot(n)['ind']
        moon.hide_render=True
        for n in views: got[n].append(full[n]+shoot(n)['dir'])
        print('ROOM',k,round(g_,1),round(time.time()-q,1),{n:[round(float(v),4) for v in got[n][-1].mean((0,1))] for n in views},flush=True)
    np.savez(f'{O}/{job}.npz',angle=angle,**{n:np.array(v,np.float32) for n,v in got.items()}); os.remove(f'{O}/pass.exr')
else:
    # ---------- 산 레이어 ----------
    # 마지막 카메라 자리에서 수평으로 바라본다. 탄젠트로 가로 ±.84, 세로 -.03~.50.
    co.animation_data_clear(); cam.animation_data_clear(); co.location=(0,.95,.9); co.rotation_euler=(math.pi/2,0,0); cam.dof.use_dof=False
    cam.lens=18/.84; cam.shift_y=.235/1.68; sc.render.resolution_x=W; sc.render.resolution_y=round(W*.53/1.68); sc.render.use_motion_blur=False
    sc.render.film_transparent=True; sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.color_depth='32'; sc.render.image_settings.exr_codec='ZIP'
    # 산과 하늘, 달빛만 남기고 나머지는 지워 메모리를 아낀다.
    for o in list(sc.objects):
        if o.type!='CAMERA' and o.name not in('m1','m2','m3','sky','moon'): bpy.data.objects.remove(o)
    del S,PATH
    for o in sc.objects:
        if o.type=='MESH': o.visible_camera=False
    for name,show in((job,('m1',) if job=='near' else ('m2','m3')),):
        for k in('m1','m2','m3'): bpy.data.objects[k].visible_camera=k in show
        sc.render.filepath=f'{O}/{name}.exr'; q=time.time(); bpy.ops.render.render(write_still=True)
        im_=bpy.data.images.load(f'{O}/{name}.exr'); a=np.empty(len(im_.pixels),np.float32); im_.pixels.foreach_get(a); np.save(f'{O}/{name}.npy',a.reshape(sc.render.resolution_y,W,4)[::-1]); print('PLATE',name,round(time.time()-q,1),a.reshape(-1,4).max(0),flush=True)
