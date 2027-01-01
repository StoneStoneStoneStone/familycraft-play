# Kenney Cube Pets dog (CC0), restyled toward design A: honey + cream, bag B on the back, curly tail, cheeks; new clips.
# blender -b --factory-startup -P kdog.py -- <outdir> <glb> still|clips|blend [clip,clip]
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
D=os.path.dirname(os.path.abspath(__file__))
args=sys.argv[sys.argv.index('--')+1:]
OUTD,GLB=args[0],args[1]; MODE=args[2] if len(args)>2 else 'still'; ONLY=args[3] if len(args)>3 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
exec(open(os.path.join(D,'wear.py')).read())          # bagR + helpers (mat, fabric, hexc, ptube...)
os.makedirs(OUTD,exist_ok=True)
sc=bpy.context.scene; sc.render.fps=24; R=math.radians
bpy.ops.import_scene.gltf(filepath=GLB)
body=bpy.data.objects['body']; legs={n:bpy.data.objects[n] for n in ('leg-front-left','leg-front-right','leg-back-left','leg-back-right')}
root=bpy.data.objects['root']

FUR='#E9872E'; FUR_D='#D9762A'; CREAM='#F7DCA8'; PINK='#F49C86'; LEATH='#9A5A2C'; BTN='#EFA63A'; CANV='#E2C28C'
mEyeB=mat('eyeb','#3B2116',.3); mWhiteE=mat('whitee','#FFFFFF',.35); mFur=fabric('fur',FUR,.9); mFurD=fabric('furd',FUR_D,.9); mCream=fabric('cream',CREAM,.9); mPink=mat('pink',PINK,.8); mLea=fabric('lea',LEATH,.6); mBtn=mat('btn',BTN,.45)

# ---- recolour: faces that sample Kenney's salmon strip (x 160-191, y 256-383 of colormap) become honey; leg bottoms cream ----
img=bpy.data.images['colormap']; W,H=img.size; px=img.pixels[:]
def sample(u,v):
    x=min(W-1,max(0,int(u*W))); y=min(H-1,max(0,int(v*H))); i=(y*W+x)*4; return x,H-1-y,px[i:i+3]
def recolour(o,paw=False):
    me=o.data; uv=me.uv_layers.active.data
    for m in (mFur,mFurD,mCream,mEyeB,mWhiteE): me.materials.append(m)
    zs=[v.co.z for v in me.vertices]; z0,z1=min(zs),max(zs)
    for p in me.polygons:
        u=sum(uv[i].uv.x for i in p.loop_indices)/p.loop_total; v=sum(uv[i].uv.y for i in p.loop_indices)/p.loop_total
        x,y,c=sample(u,v)
        if 160<=x<192 and 256<=y<384:
            lum=sum(c)/3
            p.material_index=1                         # honey fur (Kenney's darker hex spots dropped)
        else:
            r,g,b=c; lum=(r+g+b)/3
            if lum<.45 and b>=r: p.material_index=4             # navy pupils/brow -> dark brown
            elif b>r and lum>.55: p.material_index=5   # bluish eye whites -> clean white
            elif r>g>b and r-b<.35 and lum>.45: p.material_index=3   # beige muzzle -> our cream
            if paw and p.center.z<z0+(z1-z0)*.32: p.material_index=3
recolour(body)
for L in legs.values(): recolour(L,paw=True)

bpy.context.view_layer.update()
bb=[body.matrix_world@Vector(c) for c in body.bound_box]
X0,X1=min(v.x for v in bb),max(v.x for v in bb); Y0,Y1=min(v.y for v in bb),max(v.y for v in bb); Z0,Z1=min(v.z for v in bb),max(v.z for v in bb)
print('BODY BB',round(X0,2),round(X1,2),round(Y0,2),round(Y1,2),round(Z0,2),round(Z1,2))
def link(o): bpy.context.collection.objects.link(o); return o
def attach(o,p):
    bpy.context.view_layer.update(); mw=o.matrix_world.copy(); o.parent=p; o.matrix_world=mw
def ball(name,r,loc,m,scale=(1,1,1),u=10,v=7):
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=u,v_segments=v,radius=r); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    o=link(bpy.data.objects.new(name,me)); o.location=loc; o.scale=scale; me.materials.append(m); return o
def rb(name,sx,sy,sz,loc,m,bev=.3,seg=2):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts: v.co=Vector((v.co.x*sx,v.co.y*sy,v.co.z*sz))
    bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(sx,sy,sz)*bev,segments=seg,profile=.5,affect='EDGES')
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    o=link(bpy.data.objects.new(name,me)); o.location=loc; me.materials.append(m); return o
BW=X1-X0; BD=Y1-Y0; BH=Z1-Z0; fy=Y0     # face side is -Y
IM=body.matrix_world.inverted()
def surf(o,d):
    ok,loc,n,i=body.ray_cast(IM@Vector(o),(IM.to_3x3()@Vector(d)).normalized())
    return body.matrix_world@loc if ok else None
add=[]
# cheeks
for sx in (-1,1):
    h=surf((sx*BW*.36,Y0-2,Z0+BH*.36),(0,1,0)); add.append(ball('cheek',BW*.06,(h.x,h.y-.006,h.z),mPink,(1.15,.25,.8)))
# cream chest/belly under the face
# curly tail on the rump
sw=[]
for k in range(16):
    a=-math.pi/2+k*R(38); rr=BW*.12-k*BW*.006
    sw.append((rr*math.cos(a),Y1+.02+k*.004,Z0+BH*.40+rr*math.sin(a)))
for o in add: attach(o,body)
# ---- pack on the back: BAG=flat (thin satchel that never opens) or BAG=roll (bedroll across the top) ----
BAG=os.environ.get('BAG','flat')
mCanv=fabric('canvas',CANV,.85); mCanvD=fabric('canvas_d','#CFAE76',.85); mBrass=mat('brass','#E7B04A',.35,.4)
def piv(name,loc,parent):
    e=link(bpy.data.objects.new(name,None)); e.empty_display_size=.08; e.location=loc; attach(e,parent); return e
def cyl(name,r,length,loc,m,axis='X',seg=14):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r,depth=length)
    bmesh.ops.bevel(bm,geom=[e for e in bm.edges if len(e.link_faces)==2 and abs(e.link_faces[0].normal.z)>.9 or abs(e.link_faces[-1].normal.z)>.9],offset=r*.18,segments=2,profile=.5,affect='EDGES')
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    o=link(bpy.data.objects.new(name,me)); o.location=loc; me.materials.append(m)
    if axis=='X': o.rotation_euler=(0,R(90),0)
    return o
yb=surf((0,3,Z0+BH*.5),(0,-1,0)).y          # back face
bagobjs=[]
if BAG=='flat':
    pw,ph,pt=BW*.80,BH*.64,BW*.085; zc=Z0+BH*.50
    bagobjs.append(rb('pack',pw,pt,ph,(0,yb+pt/2-.035,zc),mCanv,.4,2))
    bagobjs.append(rb('packflap',pw*1.02,pt*.32,ph*.46,(0,yb+pt+pt*.10,zc+ph*.29),mLea,.3,2))
    for sx in (-1,1):
        x=sx*pw*.24
        bagobjs.append(rb('pstrap',BW*.075,pt*.22,ph*.62,(x,yb+pt+pt*.22,zc+ph*.12),mLea,.3,1))
        bagobjs.append(rb('buckle',BW*.11,pt*.25,BW*.08,(x,yb+pt+pt*.38,zc-ph*.14),mBrass,.25,1))
    bagobjs.append(rb('stitch',pw*.9,pt*.06,BW*.02,(0,yb+pt+.002,zc-ph*.40),mCanvD,.3,1))
    bagp=piv('bag',(0,yb,zc),body)
else:
    r=BH*.14; L=BW*.92
    zt=surf((0,yb-r*1.1,3),(0,0,-1)).z
    rc=Vector((0,yb-r*.95,zt+r*.82))
    bagobjs.append(cyl('roll',r,L,rc,mCanv))
    for sx in (-1,1):   # rolled ends: a darker spiral on each cap
        sp=[]
        for k in range(22):
            a=k*R(34); rr=r*.88-k*r*.038
            sp.append((rc.x+sx*(L/2+.004),rc.y+rr*math.cos(a),rc.z+rr*math.sin(a)))
        bagobjs.append(ptube(sp,r*.07,mCanvD,4,'swirl'))
    for sx in (-1,1):   # two leather straps round the roll, down the back to the belt
        x=sx*L*.27; ring=[]
        for k in range(13):
            a=R(-90)+k*R(30); ring.append((x,rc.y+(r+.012)*math.cos(a),rc.z+(r+.012)*math.sin(a)))
        bagobjs.append(ptube(ring,BW*.035,mLea,4,'rstrap',flat=.35))
        bagobjs.append(ptube([(x,rc.y+r*.6,rc.z-r*.7),(x,yb+.02,zt-.05),(x,yb+.025,Z0+BH*.35),(x,yb+.02,Z0+BH*.17)],BW*.035,mLea,4,'rdown',flat=.35))
        bagobjs.append(rb('buckle',BW*.10,BW*.03,BW*.075,(x,yb+.04,Z0+BH*.45),mBrass,.25,1))
    bagp=piv('bag',(0,rc.y,rc.z),body)
flapP=piv('flap',(0,yb,Z0+BH*.5),bagp)
# curly shiba tail: sticks out of the back face and curls up and forward (honey with a cream tip; wags in every clip)
tz=Z0+BH*.50; tailP=piv('tail',(0,yb,tz),body); u=BW
pts=[(0,yb-.02,tz),(0,yb+u*.10,tz+u*.03),(0,yb+u*.17,tz+u*.13),(0,yb+u*.15,tz+u*.25),(0,yb+u*.07,tz+u*.30),(0,yb+u*.01,tz+u*.25)]
for o in (ptube(pts[:5],u*.075,mFur,8,'tail_m'),ptube(pts[3:],u*.07,mCream,8,'tail_tip'),ball('tail_c',u*.07,pts[-1],mCream)): attach(o,tailP)
tailP.rotation_mode='XYZ'; tailP.animation_data_create(); tailP.animation_data.action=bpy.data.actions.new('tailwag'); t0=tailP.rotation_euler.copy()
for f in range(0,1301):
    tailP.rotation_euler=(t0.x,t0.y,t0.z+R(20)*math.sin(2*math.pi*f/6)); tailP.keyframe_insert('rotation_euler',frame=f)
for o in bagobjs: attach(o,bagp)
# harness: one belt round the cube, joined to the bag
bz=Z0+BH*.16; mid=(Y0+Y1)/2; hx=surf((2,mid,bz),(-1,0,0)).x+.01; hy0=surf((0,-3,bz),(0,1,0)).y-.01; hy1=surf((0,3,bz),(0,-1,0)).y+.01; r=BW*.10
print('BELT',round(hx,3),round(hy0,3),round(hy1,3))
belt=[(-hx+r,hy0,bz),(0,hy0-.004,bz),(hx-r,hy0,bz),(hx,hy0+r,bz),(hx+.004,(hy0+hy1)/2,bz),(hx,hy1-r,bz),(hx-r,hy1,bz),(0,hy1+.004,bz),(-hx+r,hy1,bz),(-hx,hy1-r,bz),(-hx-.004,(hy0+hy1)/2,bz),(-hx,hy0+r,bz),(-hx+r,hy0,bz)]
attach(ptube(belt,BW*.05,mLea,4,'belt',flat=.35),body)
for sx in (-1,1): attach(ball('btn',BW*.045,(sx*BW*.22,hy0-.02,bz),mBtn,(1,.5,1),12,7),body)
bpy.context.view_layer.update()
tri=0
dg=bpy.context.evaluated_depsgraph_get()
for o in sc.objects:
    if o.type=='MESH':
        me=o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); tri+=len(me.loop_triangles); o.evaluated_get(dg).to_mesh_clear()
print('TRIS',tri)

# ---- clips: Kenney's own (idle/walk/run) + our new ones keyed on the same parts ----
kobjs=[o for o in bpy.data.objects if o.animation_data]
def use_kenney(act):
    for o in kobjs:
        o.rotation_mode='QUATERNION'; ad=o.animation_data; ad.action=None
        for tr in ad.nla_tracks:
            tr.mute=True
            for st in tr.strips:
                if st.action and (st.action.name==act or st.action.name.startswith(act+'_')):
                    ad.action=st.action
                    try: ad.action_slot=st.action_slot
                    except Exception: pass
for o in kobjs:
    for tr in o.animation_data.nla_tracks: tr.mute=True
    o.animation_data.action=None
sc.frame_set(0)
NEW=[body,root]+list(legs.values())+[bagp,flapP]
for o in NEW: o.rotation_mode='XYZ'
REST={o.name:(o.location.copy(),o.rotation_euler.copy()) for o in NEW}
for o in NEW:
    o.animation_data_create(); o.animation_data.action=bpy.data.actions.new('new_'+o.name)
    for tr in o.animation_data.nla_tracks: tr.mute=True
def K(o,f,loc=(0,0,0),rot=(0,0,0)):
    L,Rr=REST[o.name]; o.location=L+Vector(loc); o.rotation_euler=(Rr.x+R(rot[0]),Rr.y+R(rot[1]),Rr.z+R(rot[2]))
    o.keyframe_insert('location',frame=f); o.keyframe_insert('rotation_euler',frame=f)
FL,FR,BL,BR=legs['leg-front-left'],legs['leg-front-right'],legs['leg-back-left'],legs['leg-back-right']
def rest(f):
    for o in NEW: K(o,f)
CL={}
# sit: the cube rocks back on its bottom-rear edge, back legs fold forward
s=1000; CL['sit']=(s,s+60); rest(s)
for f in range(s+12,s+61,6):
    w=(f-s)/6
    K(body,f,(0,.05,0),rot=(-16,0,4*math.sin(w))); K(FL,f,(0,0,.06),rot=(16,0,0)); K(FR,f,(0,0,.06),rot=(16,0,0))
    K(BL,f,(0,-.06,.10),rot=(-70,0,0)); K(BR,f,(0,-.06,.10),rot=(-70,0,0)); K(root,f,(0,0,-.05)); K(bagp,f); K(flapP,f)
# nap: drop low, legs out front and back, slow breathing
s=1080; CL['nap']=(s,s+70); rest(s)
for f in range(s+14,s+71,7):
    b=.012*math.sin((f-s-14)/56*2*math.pi*2)
    K(root,f,(0,0,-.18+b)); K(body,f,rot=(4,0,0))
    K(FL,f,(0,-.04,.10),rot=(-80,0,0)); K(FR,f,(0,-.04,.10),rot=(-80,0,0)); K(BL,f,(0,.04,.10),rot=(80,0,0)); K(BR,f,(0,.04,.10),rot=(80,0,0))
    K(bagp,f); K(flapP,f)
# shake
s=1160; CL['shake']=(s,s+30); rest(s)
for i,a in enumerate([0,16,-16,15,-14,12,-10,7,-4,2,0]):
    f=s+3*i; K(body,f,(0,0,.02 if a else 0),rot=(0,a,0)); K(bagp,f,rot=(0,a*.5,0)); K(flapP,f,rot=(-abs(a),0,0))
    for o in (root,FL,FR,BL,BR): K(o,f)
# happy hop
s=1200; CL['hop']=(s,s+24); rest(s)
for df,rz,p,fl,bl in ((4,-.04,6,8,-8),(9,.26,-12,-35,30),(13,.08,-4,-10,10),(15,-.03,5,6,-6),(19,0,-2,0,0)):
    f=s+df; K(root,f,(0,0,rz)); K(body,f,rot=(p,0,0))
    for L in (FL,FR): K(L,f,rot=(fl,0,0))
    for L in (BL,BR): K(L,f,rot=(bl,0,0))
    K(bagp,f); K(flapP,f)
rest(s+24)
# props only shown in their own clip: stick in the mouth, biscuit on the ground
mWood=fabric('wood','#9A6A3A',.8); mBisc=fabric('bisc','#E0A458',.85)
stick=cyl('stick',BW*.05,BW*1.25,(0,-.78,.69),mWood); stick.rotation_euler=(0,R(90),R(-8)); attach(stick,body)
twig=cyl('twig',BW*.03,BW*.30,(BW*.36,-.78,.80),mWood,'Z'); twig.rotation_euler=(0,R(35),0); attach(twig,body)
bisc=[rb('bisc',BW*.30,BW*.16,BW*.07,(0,Y0-.20,.04),mBisc,.45,2)]
for sx in (-1,1): bisc.append(ball('bisc_e',BW*.10,(sx*BW*.15,Y0-.20,.04),mBisc,(1,.85,.5)))
lids=[]
for sx in (-1,1):   # nap only: fur eyelids over Kenney's goggle eyes + a sleepy closed-eye curve
    cx=sx*.22
    lids.append(ball('lid',.215,(cx*1.06,-.682,.915),mFur,(1.16,.47,.95),14,9))
    lids.append(ptube([(cx-.11,-.778,.90),(cx-.05,-.782,.865),(cx+.05,-.782,.865),(cx+.11,-.778,.90)],.018,mEyeB,6,'shut'))
for o in lids: attach(o,body)
PROPS={'stick':[stick,twig],'eat':bisc,'nap':lids}
def props(nm):
    for k,obs in PROPS.items():
        for o in obs: o.hide_render=(k!=nm)
props(None)
# carry stick: proud trot, head up, stick in mouth
s=1300; CL['stick']=(s,s+16); rest(s)
for i in range(5):
    f=s+4*i; ph=1 if i%2 else -1
    if i==4: ph=-1
    K(root,f,(0,0,.04 if i%2 else 0)); K(body,f,rot=(-6,0,3*ph))
    K(FL,f,rot=(28*ph,0,0)); K(BR,f,rot=(28*ph,0,0)); K(FR,f,rot=(-28*ph,0,0)); K(BL,f,rot=(-28*ph,0,0)); K(bagp,f); K(flapP,f)
# roll over: tips onto its side, rolls all the way round about its centre, pops back up
s=1340; CL['roll']=(s,s+40); rest(s); zc=Z0+BH*.5
for i in range(0,33,2):
    t=i/32; th=-2*math.pi*(t*t*(3-2*t)); lift=.12*math.sin(math.pi*t)
    f=s+4+i; K(root,f,(-zc*math.sin(th),0,zc*(1-math.cos(th))+lift),rot=(0,math.degrees(th),0))
    for L in (FL,FR,BL,BR): K(L,f,rot=(0,0,0) if t in (0,1) else (0,0,0),loc=(0,0,.08*math.sin(math.pi*t)))
    K(body,f); K(bagp,f); K(flapP,f)
rest(s+40); K(root,s+36,rot=(0,-360,0)); K(root,s+40,rot=(0,-360,0))
# ---- scene ----
try: sc.render.engine='BLENDER_EEVEE_NEXT'
except TypeError: sc.render.engine='BLENDER_EEVEE'
sc.view_settings.view_transform='Standard'
try: sc.eevee.taa_render_samples=24
except Exception: pass
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=hexc('#BFE6F8'); bg.inputs[1].default_value=.8
gm=mat('ground','#E9F6FB',.9); bm=bmesh.new(); bmesh.ops.create_circle(bm,cap_ends=True,segments=48,radius=4); me=bpy.data.meshes.new('g'); bm.to_mesh(me); bm.free()
g=link(bpy.data.objects.new('ground',me)); me.materials.append(gm); g.location.z=-.001
for loc,e in (((-3,-4,6),2.6),((4,3,3),.9)):
    l=bpy.data.lights.new('l','SUN'); l.energy=e; l.angle=R(8); lo=link(bpy.data.objects.new('l',l)); lo.location=loc
    lo.rotation_euler=(Vector((0,0,0))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
cam=link(bpy.data.objects.new('cam',bpy.data.cameras.new('cam'))); sc.camera=cam; cam.data.type='ORTHO'
C=Vector((0,.12,.8))
def aim(az,el=12,scale=2.9,c=C):
    a=R(az); e=R(el); r=8
    cam.location=c+Vector((math.sin(a)*math.cos(e)*r,-math.cos(a)*math.cos(e)*r,math.sin(e)*r))
    cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler(); cam.data.ortho_scale=scale
if MODE=='still':
    sc.frame_set(0); sc.render.resolution_x=sc.render.resolution_y=560
    for nm,az,el in (('front',0,10),('q34',-38,16),('side',-90,8),('back',180,12),('q34b',145,18),('game',-150,50)):
        aim(az,el); sc.render.filepath=f'{OUTD}/{BAG}-{nm}.png'; bpy.ops.render.render(write_still=True)
    aim(150,18,1.9,Vector((0,yb,Z0+BH*.6))); sc.render.filepath=f'{OUTD}/{BAG}-packzoom.png'; bpy.ops.render.render(write_still=True)
elif MODE=='clips':
    sc.render.resolution_x=sc.render.resolution_y=480
    jobs=[(n,None) for n in ('idle','walk','run','eat')]+[(n,CL[n]) for n in CL]
    for nm,rng in jobs:
        if ONLY and nm not in ONLY.split(','): continue
        os.makedirs(f'{OUTD}/{nm}',exist_ok=True)
        if rng is None:
            use_kenney(nm); a=bpy.data.actions.get(nm) or next(x for x in bpy.data.actions if x.name.startswith(nm))
            f0,f1=int(a.frame_range[0]),int(a.frame_range[1])
            for o in (bagp,flapP): o.animation_data.action=None; o.location,o.rotation_euler=REST[o.name]
        else:
            for o in kobjs: o.animation_data.action=None
            for o in NEW: o.rotation_mode='XYZ'; o.animation_data.action=bpy.data.actions['new_'+o.name]
            f0,f1=rng
        props(nm)
        if nm=="open": aim(148,20,3.2)
        else: aim(float(os.environ.get('AZ',-70)),float(os.environ.get('EL',12)),3.4)
        for f in range(f0,f1):
            sc.frame_set(f); sc.render.filepath=f'{OUTD}/{nm}/{f-f0:03d}.png'; bpy.ops.render.render(write_still=True)
        print('KCLIP',nm,f0,f1)
elif MODE=='glb':
    # bake every clip to plain per-frame keys, one NLA track per clip (same track name on every part = one glTF animation)
    jobs=[(n,None) for n in ('idle','walk','run','eat')]+[(n,CL[n]) for n in CL]
    A=[]
    for o in list(kobjs)+NEW:
        if o not in A: A.append(o)
    baked={}
    for nm,rng in jobs:
        if rng is None:
            use_kenney(nm); a=bpy.data.actions.get(nm) or next(x for x in bpy.data.actions if x.name.startswith(nm))
            f0,f1=int(a.frame_range[0]),int(a.frame_range[1])
            for o in (bagp,flapP): o.animation_data.action=None; o.location,o.rotation_euler=REST[o.name]
        else:
            for o in kobjs: o.animation_data.action=None
            for o in NEW: o.rotation_mode='XYZ'; o.animation_data.action=bpy.data.actions['new_'+o.name]
            f0,f1=rng
        rows=[]
        for f in range(f0,f1+1):
            sc.frame_set(f); bpy.context.view_layer.update()
            rows.append({o.name:o.matrix_basis.decompose()[:2] for o in A})
        baked[nm]=[{k:(v[0].copy(),v[1].copy()) for k,v in r.items()} for r in rows]
    for o in A:
        ad=o.animation_data
        for tr in list(ad.nla_tracks): ad.nla_tracks.remove(tr)
        ad.action=None; o.rotation_mode='QUATERNION'
    for nm,rows in baked.items():
        for o in A:
            act=bpy.data.actions.new(f'{nm}.{o.name}'); o.animation_data.action=act; prev=None
            for i,r in enumerate(rows):
                loc,q=r[o.name]
                if prev is not None and prev.dot(q)<0: q.negate()
                prev=q.copy(); o.location=loc; o.rotation_quaternion=q
                o.keyframe_insert('location',frame=i); o.keyframe_insert('rotation_quaternion',frame=i)
            o.animation_data.action=None
            tr=o.animation_data.nla_tracks.new(); tr.name=nm; st=tr.strips.new(nm,0,act)
            try: st.action_slot=act.slots[0]
            except Exception: pass
    r0=baked['idle'][0]
    for o in A: o.location,o.rotation_quaternion=r0[o.name]
    tailP.animation_data.action=None; tailP.rotation_euler=t0     # the game wags the node named "tail"
    for k,obs in PROPS.items():
        for o in obs: o.hide_render=False
    for o in bisc: attach(o,root)
    FLAT={'fur':FUR,'furd':FUR_D,'cream':CREAM,'lea':LEATH,'canvas':CANV,'canvas_d':'#CFAE76','wood':'#9A6A3A','bisc':'#E0A458','whitee':'#FFFFFF'}
    for m in bpy.data.materials:      # the cloth shaders are procedural, so glTF would write white: give each a plain colour
        if m.name in FLAT and m.use_nodes:
            bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            for inp in bs.inputs:
                for l in list(inp.links): m.node_tree.links.remove(l)
            bs.inputs['Base Color'].default_value=hexc(FLAT[m.name]); bs.inputs['Roughness'].default_value=.85
    bpy.ops.object.select_all(action='DESELECT')
    def sel(o):
        o.select_set(True)
        for c in o.children: sel(c)
    sel(root)
    bpy.ops.export_scene.gltf(filepath=f'{OUTD}/pet-dog.glb',use_selection=True,export_apply=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_yup=True)
    print('GLB',os.path.getsize(f'{OUTD}/pet-dog.glb'))
elif MODE=='blend':
    bpy.ops.wm.save_as_mainfile(filepath=f'{OUTD}/pet-dog-kenney-{BAG}.blend')
print('DONE')
