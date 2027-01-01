# Straw / starter-set helpers: woven material, lathe hats fitted to a real family head, woven bag ladder.
import bpy, bmesh, math, os
from mathutils import Vector
import os as _os; exec(open(_os.path.join(D,'helpers.py')).read())

STRAW='#E8C878'; STRAW_D='#D2AE62'; ROPE='#B98A52'; LEAF='#6BAF5D'; MOSS='#3F7F3A'; BARK='#8A5A34'; SOIL='#7A4A2B'; CREAM='#F5E6D3'; TEAL='#2FB39E'

def weave(name, c1=STRAW, c2=STRAW_D, scale=28.0, rough=.85):
    key=('weave',name)
    if key in _mcache: return _mcache[key]
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree
    b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value=rough
    tc=nt.nodes.new('ShaderNodeTexCoord')
    ck=nt.nodes.new('ShaderNodeTexChecker'); ck.inputs['Scale'].default_value=scale
    ck.inputs['Color1'].default_value=hexc(c1); ck.inputs['Color2'].default_value=hexc(c2)
    nt.links.new(tc.outputs['Object'],ck.inputs['Vector'])
    nz=nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=scale*2.2
    nt.links.new(tc.outputs['Object'],nz.inputs['Vector'])
    mx=nt.nodes.new('ShaderNodeMixRGB'); mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.18
    nt.links.new(ck.outputs['Color'],mx.inputs[1]); nt.links.new(nz.outputs['Color'],mx.inputs[2])
    nt.links.new(mx.outputs[0],b.inputs['Base Color'])
    _mcache[key]=m; return m

def flat(name,col,rough=.8,metal=0): return mat(name,col,rough,metal)

def lathe(profile, segs, rx, ry, c, z0, m, name='lathe', smooth=True, rot=0):
    """profile: list of (r_norm, dz). r_norm 0 = a single pole vertex."""
    bm=bmesh.new(); rings=[]
    for (r,dz) in profile:
        if r<=1e-4: rings.append([bm.verts.new((c[0],c[1],z0+dz))]); continue
        rings.append([bm.verts.new((c[0]+math.cos(2*math.pi*i/segs+rot)*r*rx, c[1]+math.sin(2*math.pi*i/segs+rot)*r*ry, z0+dz)) for i in range(segs)])
    for a,b2 in zip(rings,rings[1:]):
        if len(a)==1 and len(b2)==1: continue
        if len(b2)==1:
            for i in range(segs): bm.faces.new((a[i],a[(i+1)%segs],b2[0]))
        elif len(a)==1:
            for i in range(segs): bm.faces.new((a[0],b2[(i+1)%segs],b2[i]))
        else:
            for i in range(segs): bm.faces.new((a[i],a[(i+1)%segs],b2[(i+1)%segs],b2[i]))
    me=bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(m)
    for p in me.polygons: p.use_smooth=smooth
    return o

def world_verts(o):
    mw=o.matrix_world; return [mw@v.co for v in o.data.vertices]

def head_fit(head, eyes, press=True):
    """Game rule (wearables.js safariHat + pressHair): hat line at 63% of head height, hair above it pressed into a snug cap."""
    me=head.data; mw=head.matrix_world; mwi=mw.inverted()
    vs=[mw@v.co for v in me.vertices]
    top=max(v.z for v in vs); bot=min(v.z for v in vs); H=top-bot
    cz=bot+H*.63
    band=[v for v in vs if abs(v.z-cz)<H*.03]
    cx=(max(v.x for v in band)+min(v.x for v in band))/2; cy=(max(v.y for v in band)+min(v.y for v in band))/2
    hx=(max(v.x for v in band)-min(v.x for v in band))/2; hy=(max(v.y for v in band)-min(v.y for v in band))/2
    ry=min(H*.52,hy*.93); rx=min(H*.50,ry*.97*hx/hy if hy else H*.5); rx=min(rx,hx); rz=H*.30; skirt=H*.09
    if press:
        for i,v in enumerate(me.vertices):
            w=vs[i]
            if w.z<cz-skirt: continue
            if w.z<cz:
                e=math.hypot((w.x-cx)/rx,(w.y-cy)/ry)
                if e>1: me.vertices[i].co=mwi@Vector((cx+(w.x-cx)/e,cy+(w.y-cy)/e,w.z))
                continue
            d=math.sqrt(((w.x-cx)/rx)**2+((w.y-cy)/ry)**2+((w.z-cz)/rz)**2)
            if d>1: me.vertices[i].co=mwi@Vector((cx+(w.x-cx)/d,cy+(w.y-cy)/d,cz+(w.z-cz)/d))
        me.update()
    t=H*.034
    return dict(cx=cx,cy=cy,rx=rx+t,ry=ry+t,rz=rz+t,hatZ=cz,H=H)

def dome(n=5):
    return [(math.cos(a),math.sin(a)) for a in [i/n*math.pi/2 for i in range(n)]]+[(0,1)]

SEG=10
def hat_boater(F, band_col=LEAF, leaf=True):
    """A: short-brim woven boater/bucket. Face always clear."""
    c=(F['cx'],F['cy']); z=F['hatZ']; rx,ry,rz=F['rx'],F['ry'],F['rz']; out=[]
    prof=[(r,dz*rz) for r,dz in dome(4)]; prof=[(.97,-.075),(1.0,-.03)]+prof   # crown reaches down under the brim: no gap to see hair through
    out.append(lathe(prof,SEG,rx,ry,c,z,weave('hatweave',scale=70),'crown'))
    brim=[(.98,-.06),(1.14,-.09),(1.24,-.11),(1.24,-.08),(1.16,-.05),(.98,-.02),(.98,-.06)]   # bottom-in to top-in so faces point outward (web draws one side only; the old order showed the brim's inside: see-through)
    out.append(lathe(brim,SEG,rx,ry,c,z,weave('brimweave',STRAW,STRAW_D,70),'brim'))
    out.append(lathe([(1.0,-.005),(1.03,.005),(1.01,.06),(.975,.10),(.955,.105)],SEG,rx,ry,c,z,flat('band',band_col,.7),'band'))
    if leaf:
        L=rbox(.16,.035,.09,(c[0]+rx*.70,c[1]-ry*.70,z+.065),flat('leaf',LEAF,.6),.35,rot=(0,math.radians(-25),math.radians(-45)))
        out.append(L)
    return out

def hat_farmer(F):
    """B: wide round farmer hat with a teal cord."""
    c=(F['cx'],F['cy']); z=F['hatZ']; rx,ry,rz=F['rx'],F['ry'],F['rz']; out=[]
    prof=[(1.0,-.03)]+[(r,dz*rz) for r,dz in dome(4)]
    out.append(lathe(prof,SEG,rx,ry,c,z,weave('hatweave',scale=70),'crown'))
    brim=[(.98,-.02),(1.30,-.06),(1.52,-.13),(1.56,-.16),(1.50,-.15),(1.26,-.09),(.98,-.06)]
    out.append(lathe(brim,SEG,rx,ry,c,z,weave('brimweave',STRAW,STRAW_D,70),'brim'))
    out.append(lathe([(1.0,-.005),(1.03,.005),(1.01,.045),(.985,.065)],SEG,rx,ry,c,z,flat('cord',TEAL,.6),'cord'))
    return out

def hat_ngob(F):
    """C: Thai ngob-style cone on an inner headband."""
    c=(F['cx'],F['cy']); z=F['hatZ']+F['rz']*.55; rx,ry=F['rx'],F['ry']; out=[]
    cone=[(1.75,-.16),(1.72,-.13),(1.0,.08),(.35,.28),(0,.34)]
    out.append(lathe(cone,SEG,rx,ry,c,z,weave('hatweave',scale=70),'cone'))
    out.append(lathe([(1.78,-.17),(1.78,-.13),(1.72,-.13),(1.72,-.17)],SEG,rx,ry,c,z,flat('rim',BARK,.7),'rim'))
    return out

SS=[.80,.86,.92,.98,1.05,1.12,1.20]
PAIR={'wood':('#E3AD72','#9A6334'),'stone':('#737A83','#555B63'),'iron':('#B9C3CE','#7E8A98'),'copper':('#E0703F','#A2462A'),
      'silver':('#F7FAFF','#C9D3E0'),'gold':('#FFD45E','#E5A92E')}
def pm(k,which):
    d=MATS[k]; t,m=PAIR[k]; col = m if which=='main' else t
    return mat('pm_'+k+which,col,d['rough'],d['metal'],d['pat'],None,d['dark'])

# ---- woven straw bag ladder (Lv0 straw, Lv1-7 material trim; straw body never repainted) ----
LV8=['plain','wood','stone','iron','copper','silver','gold','diamond']
PAIR.setdefault('diamond',('#A6EEF5','#3FA9B8'))
SS8=[.80,.86,.92,.98,1.05,1.12,1.20,1.24]
def bagW(lv, at=(0,0,0), s=1.0, face=0.0):
    k=LV8[lv]; f=SS8[lv]*s; W,H,D=.50*f,(.52+.012*lv)*f,.32*f; ox,oy,oz=at; objs=[]
    BODY=weave('bagweave',scale=46/s); DARK=weave('bagweave_d','#D9B263','#BF9548',46/s)
    FL = DARK if lv==0 else pm(k,'main'); TR = flat('rope',ROPE,.85) if lv==0 else pm(k,'trim')
    objs.append(rbox(W,D,H,(ox,oy,oz+H/2),BODY,.22,seg=2))
    objs.append(rbox(W*1.03,D*1.05,H*.20,(ox,oy,oz+H*.92),FL,.25))
    objs.append(rbox(W*.92,D*.10,H*.42,(ox,oy-D*.50,oz+H*.66),FL,.25))
    objs.append(rbox(W*.60,D*.24,H*.30,(ox,oy-D*.55,oz+H*.24),DARK,.25))
    objs.append(rbox(W*1.02,D*1.04,H*.09,(ox,oy,oz+H*.045),TR,.25))
    for x in (-W*.27,W*.27): objs.append(rbox(W*.12,D*.08,H*.80,(ox+x,oy+D/2+.012,oz+H*.52),flat('rope',ROPE,.85),0))
    objs.append(rbox(W*.16,D*.08,W*.16,(ox,oy-D*.57,oz+H*.52),flat('toggle','#9A6334',.7) if lv==0 else TR,0))
    if lv>=6: objs.append(cyl(D*.28,W*.98,(ox,oy+D*.05,oz+H*1.02+D*.18),mat('sage','#8DB27A',.85),6,(0,math.pi/2,0)))
    if lv==7:
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=0,radius=W*.13)
        me=bpy.data.meshes.new('gem'); bm.to_mesh(me); bm.free(); g=bpy.data.objects.new('gem',me); bpy.context.collection.objects.link(g)
        g.location=(ox,oy-D*.60,oz+H*.52); g.scale=(1,.55,1.25); me.materials.append(mat('gem','#7FE6F0',.15,.2,None,('#3FD8E8',1.2))); objs.append(g)
    for o in objs:
        for pg in o.data.polygons: pg.use_smooth=True
        wn=o.modifiers.new('wn','WEIGHTED_NORMAL'); wn.keep_sharp=True
    if face:
        for o in objs:
            o.location=Vector(at)+ (Matrix_rot(face) @ (o.location-Vector(at)))
            o.rotation_euler.z+=face
    return objs

from mathutils import Matrix
def Matrix_rot(a): return Matrix.Rotation(a,3,'Z')

# ======== bagR: rounded school-backpack shape (owner ref 2026-12-10: dome top, big front pocket, piping, side pockets, handle) ========
def fabric(name,col,rough=.72):
    key=('fab',name,col)
    if key in _mcache: return _mcache[key]
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree
    b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value=rough
    nz=nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=90; nz.inputs['Detail'].default_value=2
    mx=nt.nodes.new('ShaderNodeMixRGB'); mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.10
    mx.inputs[1].default_value=hexc(col); nt.links.new(nz.outputs['Color'],mx.inputs[2]); nt.links.new(mx.outputs[0],b.inputs['Base Color'])
    _mcache[key]=m; return m

def strawweave(name,c1='#EBCB7E',c2='#E2BD6C',mortar='#C9A058',scale=11.0):
    key=('sw',name)
    if key in _mcache: return _mcache[key]
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree
    b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value=.8
    tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(math.pi/2,0,0)
    nt.links.new(tc.outputs['Object'],mp.inputs[0])
    br=nt.nodes.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value=scale; br.inputs['Mortar Size'].default_value=.012
    br.inputs['Brick Width'].default_value=2.4; br.inputs['Row Height'].default_value=.16; br.offset=.5
    br.inputs['Color1'].default_value=hexc(c1); br.inputs['Color2'].default_value=hexc(c2); br.inputs['Mortar'].default_value=hexc(mortar)
    nt.links.new(mp.outputs[0],br.inputs['Vector']); nt.links.new(br.outputs['Color'],b.inputs['Base Color'])
    bump=nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=.25
    nt.links.new(br.outputs['Fac'],bump.inputs['Height']); nt.links.new(bump.outputs['Normal'],b.inputs['Normal'])
    _mcache[key]=m; return m

def rrect(w,d,r,n=2):
    pts=[]
    for cx,cy,a0 in ((w/2-r,d/2-r,0),(-w/2+r,d/2-r,90),(-w/2+r,-d/2+r,180),(w/2-r,-d/2+r,270)):
        for i in range(n+1):
            a=math.radians(a0+90*i/n); pts.append((cx+math.cos(a)*r,cy+math.sin(a)*r))
    return pts

def loft(secs, m, name='loft', at=(0,0,0), pole=True, bottom=True):
    """secs: list of (z, w, d, r). Rounded-rect sections lofted; closed with a pole on top and a flat cap at the bottom."""
    bm=bmesh.new(); rows=[]
    for z,w,d,r in secs: rows.append([bm.verts.new((at[0]+x,at[1]+y,at[2]+z)) for x,y in rrect(w,d,r)])
    n=len(rows[0])
    for a,b2 in zip(rows,rows[1:]):
        for i in range(n): bm.faces.new((a[i],a[(i+1)%n],b2[(i+1)%n],b2[i]))
    if pole:
        z=secs[-1][0]+(secs[-1][0]-secs[-2][0])*.45; t=bm.verts.new((at[0],at[1],at[2]+z))
        for i in range(n): bm.faces.new((rows[-1][i],rows[-1][(i+1)%n],t))
    if bottom: bm.faces.new(list(reversed(rows[0])))
    me=bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(m)
    for p in me.polygons: p.use_smooth=True
    return o

def ptube(pts, r, m, sides=4, name='ptube', flat=1.0):
    bm=bmesh.new(); rows=[]; P=[Vector(p) for p in pts]
    for i,p in enumerate(P):
        t=(P[min(i+1,len(P)-1)]-P[max(i-1,0)]).normalized()
        u=t.cross(Vector((0,1,0))) if abs(t.y)<.9 else t.cross(Vector((1,0,0))); u.normalize(); v=t.cross(u)
        rows.append([bm.verts.new(p+u*math.cos(2*math.pi*j/sides+math.pi/4)*r+v*math.sin(2*math.pi*j/sides+math.pi/4)*r*flat) for j in range(sides)])
    for a,b2 in zip(rows,rows[1:]):
        for j in range(sides): bm.faces.new((a[j],b2[j],b2[(j+1)%sides],a[(j+1)%sides]))
    me=bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(m)
    for p in me.polygons: p.use_smooth=True
    return o

# body fabric / pocket (the level's material) / accent (straps, side pockets, handle)
RLV={
 'plain':  ('straw',  None,        '#6BAF5D'),
 'wood':   ('#E8B27C','wood',      '#6BAF5D'),
 'stone':  ('#A3ABB5','stone',     '#2FB39E'),
 'iron':   ('#7F93A8','iron',      '#FFC94D'),
 'copper': ('#E58556','copper',    '#2FB39E'),
 'silver': ('#B7CFE6','silver',    '#E5484D'),
 'gold':   ('#FFD45E','gold',      '#E5484D'),
 'diamond':('#5CC9D6','diamond',   '#FFC94D'),
}
SR=[.82,.88,.94,1.0,1.06,1.12,1.19,1.25]
def bagR(lv, at=(0,0,0), s=1.0, face=0.0, detail=False, depth=1.0, hh=1.14):
    k=LV8[lv]; bodyc,pk,acc=RLV[k]; f=SR[lv]*s; W,D,H=.50*f,.30*f*depth,.56*f; ox,oy,oz=at; o=[]   # depth<1: flatter bag; hh: handle top (x H)
    BODY = strawweave('rstraw') if bodyc=='straw' else fabric('rbody_'+k,bodyc)
    if pk is None: POCK=strawweave('rstraw_d','#DDB767','#CFA757','#A9813E')
    else:
        d=MATS[pk]; POCK=mat('rp_'+pk, PAIR[pk][1] if pk in PAIR else d['main'], d['rough'], min(d['metal'],.5), (None if pk=='stone' else d['pat']), None, d['dark'])
    ACC=fabric('racc_'+acc,acc); PIPE=fabric('rzip','#6E4424',.6) if bodyc=='straw' else fabric('rpipe','#FFF4E4',.6); STRAPm=ACC   # owner 2026-12-16: no white zip on the straw bag
    secs=[(0,W*.86,D*.80,D*.32),(H*.05,W,D,D*.42),(H*.70,W*.98,D*.98,D*.44),(H*.88,W*.84,D*.88,D*.42),(H*.98,W*.54,D*.68,D*.30)]
    o.append(loft(secs,BODY,'body',(ox,oy,oz)))
    # big front pocket: a soft lofted slab
    pw,ph,pd=W*.80,H*.44,D*.30
    bm=loft([(0,pw*.94,ph*.90,ph*.22),(pd*.35,pw,ph,ph*.26),(pd*.8,pw*.96,ph*.94,ph*.24)],POCK,'pocket',(0,0,0))
    bm.rotation_euler=(math.radians(90),0,0); bm.location=(ox,oy-D/2+.004,oz+H*.30); o.append(bm)
    # pocket zip piping across its top
    if not detail: o.append(ptube([(ox-pw*.42,oy-D/2-pd*.75,oz+H*.30+ph*.36),(ox,oy-D/2-pd*.82,oz+H*.30+ph*.40),(ox+pw*.42,oy-D/2-pd*.75,oz+H*.30+ph*.36)],.010*f,PIPE,4,'pzip'))   # detail bag: the flap covers it
    # main zip piping: up one side, over the dome, down the other (just in front of the side seam)
    ys=oy-D*.08; arc=[]
    for z,w,d,r in secs[1:]: arc.append((ox+w/2+.004,ys,oz+z))
    arc+= [(ox+W*.14,ys,oz+H*1.025),(ox-W*.14,ys,oz+H*1.025)]
    for z,w,d,r in reversed(secs[1:]): arc.append((ox-w/2-.004,ys,oz+z))
    o.append(ptube(arc[::1],.012*f,PIPE,3,'zip'))
    # side pockets
    for sx in (-1,1):
        sp=loft([(0,D*.62,W*.16,W*.07),(H*.26,D*.66,W*.18,W*.08),(H*.30,D*.60,W*.15,W*.06)],ACC,'side',(ox+sx*W*.47,oy,oz+H*.03),pole=False)
        o.append(sp)
    # top handle loop
    o.append(ptube([(ox-W*.13,oy+D*.12,oz+H*.99),(ox-W*.10,oy+D*.12,oz+H*(hh-.04)),(ox,oy+D*.12,oz+H*hh),(ox+W*.10,oy+D*.12,oz+H*(hh-.04)),(ox+W*.13,oy+D*.12,oz+H*.99)],.016*f,ACC,4,'handle'))
    # curved shoulder straps on the back (+Y), flat bands
    for sx in (-1,1):
        x=ox+sx*W*.24
        o.append(ptube([(x,oy+D*.40,oz+H*.90),(x,oy+D/2+.05*f,oz+H*.80),(x+sx*W*.03,oy+D/2+.08*f,oz+H*.50),(x+sx*W*.06,oy+D/2+.05*f,oz+H*.20),(x+sx*W*.07,oy+D/2-.01,oz+H*.07)],.032*f,STRAPm,4,'strap',flat=.32))
    if detail:   # owner 2026-12-16: detail must be clean solid pieces, no small scraps: leather base, a thick leather flap over the pocket, two chunky toggles
        LEA=fabric('strapw','#B9773F',.6); WOOD=fabric('rwood','#7A4A26',.55)
        o.append(loft([(-.004,W*.88,D*.83,D*.33),(H*.05,W*1.014,D*1.014,D*.426),(H*.115,W*1.01,D*1.01,D*.43)],LEA,'base',(ox,oy,oz),pole=False,bottom=True))
        pz=oz+H*.30; fy=oy-D/2+.004-pd*.8; fw,fh,ft=pw*1.04,ph*.86,.022*f
        fl=loft([(0,fw*.97,fh*.97,fh*.30),(ft*.5,fw,fh,fh*.32),(ft,fw*.97,fh*.97,fh*.30)],LEA,'flap',(0,0,0))
        fl.rotation_euler=(math.radians(90),0,0); fl.location=(ox,fy+.003,pz+ph*.52-fh/2+.004); o.append(fl)
        for sx in (-1,1):
            t=bmesh.new(); bmesh.ops.create_icosphere(t,subdivisions=2,radius=.022*f); me=bpy.data.meshes.new('toggle'); t.to_mesh(me); t.free()
            for pg in me.polygons: pg.use_smooth=True
            g=bpy.data.objects.new('toggle',me); bpy.context.collection.objects.link(g)
            g.location=(ox+sx*fw*.27,fy-ft-.004*f,pz+ph*.52-fh+.016*f); g.scale=(1.7,.8,.8); me.materials.append(WOOD); o.append(g)
    if lv==7:
        bm2=bmesh.new(); bmesh.ops.create_icosphere(bm2,subdivisions=0,radius=W*.08)
        me=bpy.data.meshes.new('gem'); bm2.to_mesh(me); bm2.free(); g=bpy.data.objects.new('gem',me); bpy.context.collection.objects.link(g)
        g.location=(ox,oy-D/2-pd*.85,oz+H*.30); g.scale=(1,.5,1.2); me.materials.append(mat('gem','#7FE6F0',.15,.2,None,('#3FD8E8',1.0))); o.append(g)
    if face:
        for ob in o:
            ob.location=Vector(at)+(Matrix_rot(face)@(ob.location-Vector(at))); ob.rotation_euler.z+=face
    return o
