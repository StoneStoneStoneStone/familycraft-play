import bpy, bmesh, math, sys, json, os
from mathutils import Vector
OUT = sys.argv[sys.argv.index("--")+1] if "--" in sys.argv else "/tmp"
os.makedirs(OUT, exist_ok=True)

def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)

def hexc(h, a=1):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(((x/12.92) if x<=0.04045 else ((x+0.055)/1.055)**2.4) for x in c)+(a,)

MATS = {
 'plain':  dict(main='#CDBFAE', dark='#A8977F', rough=.7, metal=0, glow=None, pat=None),
 'wood':   dict(main='#E3AD72', dark='#9A6334', rough=.6, metal=0, glow=None, pat='wood'),
 'stone':  dict(main='#8A9099', dark='#5C6168', rough=.8, metal=0, glow=None, pat='stone'),
 'iron':   dict(main='#B9C3CE', dark='#2C3036', rough=.3, metal=.63, glow=('#8FA8C4',.35), pat='brush'),
 'copper': dict(main='#E0703F', dark='#A4502A', rough=.3, metal=.72, glow=('#FF6A2A',.6), pat='hammer'),
 'silver': dict(main='#F7FAFF', dark='#8D99A7', rough=.25, metal=.85, glow=('#9CC8FF',.9), pat='brush'),
 'gold':   dict(main='#FFD45E', dark='#C88A1C', rough=.3, metal=.85, glow=('#FFB21F',1.2), pat='brush'),
 'diamond':dict(main='#A6EEF5', dark='#2C8796', rough=.3, metal=.27, glow=('#3FD8E8',1.6), pat=None),
}
_mcache={}
def mat(name, col, rough=.75, metal=0, pat=None, glow=None, dark=None):
    key=(name,col)
    if key in _mcache: return _mcache[key]
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree
    b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=hexc(col); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if pat:
        tc=nt.nodes.new('ShaderNodeTexCoord'); mx=nt.nodes.new('ShaderNodeMixRGB'); mx.blend_type='MIX'
        mx.inputs[1].default_value=hexc(col); mx.inputs[2].default_value=hexc(dark or col)
        if pat=='wood':
            t=nt.nodes.new('ShaderNodeTexWave'); t.inputs['Scale'].default_value=2.2; t.inputs['Distortion'].default_value=2.5
            mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(.25,1,1)
            nt.links.new(tc.outputs['Object'],mp.inputs[0]); nt.links.new(mp.outputs[0],t.inputs[0])
            r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.55; r.color_ramp.elements[1].position=.95
            nt.links.new(t.outputs['Fac'],r.inputs[0]); nt.links.new(r.outputs[0],mx.inputs[0])
        elif pat=='stone':
            t=nt.nodes.new('ShaderNodeTexVoronoi'); t.feature='DISTANCE_TO_EDGE'; t.inputs['Scale'].default_value=9
            nt.links.new(tc.outputs['Object'],t.inputs[0])
            r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.02; r.color_ramp.elements[1].position=.07
            r.color_ramp.elements[0].color=(1,1,1,1); r.color_ramp.elements[1].color=(0,0,0,1)
            nt.links.new(t.outputs['Distance'],r.inputs[0]); nt.links.new(r.outputs[0],mx.inputs[0])
        elif pat=='brush':
            t=nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=40
            mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,60,1)
            nt.links.new(tc.outputs['Object'],mp.inputs[0]); nt.links.new(mp.outputs[0],t.inputs[0])
            r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.4; r.color_ramp.elements[1].position=.8
            nt.links.new(t.outputs['Fac'],r.inputs[0]); mm=nt.nodes.new('ShaderNodeMath'); mm.operation='MULTIPLY'; mm.inputs[1].default_value=.22
            nt.links.new(r.outputs[0],mm.inputs[0]); nt.links.new(mm.outputs[0],mx.inputs[0])
        elif pat=='hammer':
            t=nt.nodes.new('ShaderNodeTexVoronoi'); t.inputs['Scale'].default_value=14
            nt.links.new(tc.outputs['Object'],t.inputs[0])
            r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.15; r.color_ramp.elements[1].position=.55
            r.color_ramp.elements[0].color=(1,1,1,1); r.color_ramp.elements[1].color=(0,0,0,1)
            mm=nt.nodes.new('ShaderNodeMath'); mm.operation='MULTIPLY'; mm.inputs[1].default_value=.18
            nt.links.new(t.outputs['Distance'],r.inputs[0]); nt.links.new(r.outputs[0],mm.inputs[0]); nt.links.new(mm.outputs[0],mx.inputs[0])
        nt.links.new(mx.outputs[0],b.inputs['Base Color'])
    if glow:
        lw=nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value=.35
        r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.55; r.color_ramp.elements[1].position=.95
        nt.links.new(lw.outputs['Facing'],r.inputs[0])
        mm=nt.nodes.new('ShaderNodeMath'); mm.operation='MULTIPLY'; mm.inputs[1].default_value=glow[1]*.5
        nt.links.new(r.outputs[0],mm.inputs[0])
        b.inputs['Emission Color'].default_value=hexc(glow[0]); nt.links.new(mm.outputs[0],b.inputs['Emission Strength'])
    _mcache[key]=m; return m

def mm(lvmat, part='main'):
    d=MATS[lvmat]; return mat('m_'+lvmat+part, d[part] if part in d else d['main'], d['rough'], d['metal'], d['pat'], d['glow'], d['dark'])

def rbox(sx,sy,sz,loc,m,bev=.18,rot=(0,0,0),seg=1):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts: v.co=Vector((v.co.x*sx,v.co.y*sy,v.co.z*sz))
    if bev>0:
        bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(sx,sy,sz)*bev,segments=seg,profile=.5,affect='EDGES')
    me=bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new('p',me); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=rot
    me.materials.append(m)
    for p in me.polygons: p.use_smooth=False
    return o

def cyl(r,depth,loc,m,verts=8,rot=(0,0,0)):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=verts,radius1=r,radius2=r,depth=depth)
    me=bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new('c',me); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=rot; me.materials.append(m); return o

CANVAS='#D9C3A0'; CANVAS_D='#B89B74'; LEATHER='#8A5A34'; STRAP='#6E4526'; INK='#3A1F08'
LV=['plain','wood','stone','iron','copper','silver','gold']
def canvas(): return mat('canvas',CANVAS,.85)
def canvasd(): return mat('canvasd',CANVAS_D,.85)
def leather(): return mat('leather',LEATHER,.7)
def strap(): return mat('strap',STRAP,.75)
def sage(): return mat('sage','#8DB27A',.85)
def teal(): return mat('teal','#2FB39E',.8)

# ---------- render ----------
def setup_scene():
    sc=bpy.context.scene
    try: sc.render.engine='BLENDER_EEVEE_NEXT'
    except TypeError:
        try: sc.render.engine='BLENDER_EEVEE'
        except TypeError as e: print(e)
    sc.render.resolution_x=sc.render.resolution_y=560; sc.render.film_transparent=True
    sc.view_settings.view_transform='Standard'
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
    bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=hexc('#FFF4E4'); bg.inputs[1].default_value=.9
def light_cam(target_h, dist):
    cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=dist
    co=bpy.data.objects.new('cam',cam); bpy.context.collection.objects.link(co)
    co.location=(-2.2,-3.0,target_h+1.6); bpy.context.scene.camera=co
    d=Vector((0,0,target_h*.5))-co.location; co.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    for loc,e in (((-3,-4,5),3.5),((4,2,4),1.2)):
        l=bpy.data.lights.new('l','SUN'); l.energy=e; lo=bpy.data.objects.new('l',l); bpy.context.collection.objects.link(lo); lo.location=loc
        lo.rotation_euler=(Vector((0,0,0))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
def tris():
    dg=bpy.context.evaluated_depsgraph_get(); n=0
    for o in bpy.context.scene.objects:
        if o.type=='MESH':
            me=o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); n+=len(me.loop_triangles); o.evaluated_get(dg).to_mesh_clear()
    return n
def parts():
    return sum(1 for o in bpy.context.scene.objects if o.type=='MESH')
info={}
