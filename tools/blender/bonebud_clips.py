"""blender -b --factory-startup --python-exit-code 1 -P tools/blender/bonebud_clips.py"""
import sys
from math import sin, cos, pi, sqrt
from pathlib import Path

import bpy
from mathutils import Vector, Quaternion, Matrix

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bonebud import read_glb, import_clip, setup_studio

ROOT = Path(__file__).resolve().parents[2]
MODEL = ROOT / 'assets/free/dungeon/bonebud.glb'
PACKS = ROOT / 'assets/free/anim'
QC = ROOT / 'design/dungeon/victory/motion'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=str(MODEL), bone_heuristic='BLENDER')
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
body = next(o for o in rig.children if o.type == 'MESH')
rig.name = 'SonRig'
exec((ROOT.parent / 'tools/fc_pose.py').read_text())
rig.name = 'Rig_Medium'
reset()


def stock(pack, clip, frames):
    # Evaluate stock keys on the fitted skin, applying boss.js's hips correction.
    path = PACKS / f'Rig_Medium_{pack}.glb'
    before = set(bpy.data.objects)
    import_clip(MODEL, path, clip)
    added = set(bpy.data.objects) - before
    donor = next(o for o in added if o.type == 'ARMATURE')
    origin = next(n['translation'] for n in read_glb(path)[0]['nodes'] if n['name'] == 'hips')
    fitted = next(n['translation'] for n in read_glb(MODEL)[0]['nodes'] if n['name'] == 'hips')
    ad = donor.animation_data
    bag = ad.action.layers[0].strips[0].channelbag(ad.action_slot)
    for curve in bag.fcurves:
        for key in curve.keyframe_points:
            key.interpolation = 'LINEAR'
    result = []
    for f in frames:
        scene.frame_set(f)
        for b in donor.pose.bones:
            b.location = (0, 0, 0)
            b.scale = (1, 1, 1)
            if b.name == 'hips':
                # Re-read the uncorrected local glTF translation from the curves.
                for curve in bag.fcurves:
                    if curve.data_path == b.path_from_id('location'):
                        i = curve.array_index
                        b.location[i] = curve.evaluate(f) + fitted[i] - origin[i]
        upd()
        # Import heuristics may point bone tails differently. Transfer deformation.
        for b in rig.pose.bones:
            d = donor.pose.bones[b.name]
            b.matrix = d.matrix @ d.bone.matrix_local.inverted() @ b.bone.matrix_local
            upd()
        result.append(snapshot())
    for o in added:
        bpy.data.objects.remove(o, do_unlink=True)
    reset()
    return result


def snapshot():
    return {b.name: b.rotation_quaternion.copy() for b in rig.pose.bones}, P('hips').location.copy()


sweep = stock('CombatMelee', 'Melee_2H_Attack_Spinning', range(7))
release, = stock('General', 'Throw', [22])
idle, = stock('Special', 'Skeletons_Idle', [0])
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)


def point_at(joint, child, direction):
    b = P(joint)
    q = (P(child).head - b.head).rotation_difference(direction)
    b.matrix = Matrix.LocRotScale(b.head, q @ b.matrix.to_quaternion(), None)
    upd()


def plant(side, target, pole, orientation):
    # Two-link solve using joint centres (the fitted bone tails are offset).
    thigh, shin, foot = [name + '.' + side for name in ('upperleg', 'lowerleg', 'foot')]
    h, k, a = [P(n).head.copy() for n in (thigh, shin, foot)]
    u, v = (k-h).length, (a-k).length
    axis = target-h
    length = axis.length
    assert abs(u-v) < length < u+v+.0001, (side, length, u+v)
    axis.normalize()
    along = (u*u-v*v+length*length)/(2*length)
    bend = (pole-axis*pole.dot(axis)).normalized()
    point_at(thigh, shin, axis*along + bend*sqrt(max(0, u*u-along*along)))
    point_at(shin, foot, target-P(shin).head)
    b = P(foot)
    b.matrix = Matrix.LocRotScale(b.head, orientation, None)
    upd()
    assert (b.head-target).length < .0001


# Hip drop, lateral shift, forward lean, side bend, twist, head tilt,
# right upper/lower and left upper/lower directions in world space, lifted ankle.
ready = ((-.65,-.2,-1),(-.4,-.75,-.65),(.65,-.2,-1),(.4,-.75,-.65))
wide = ((-1,0,-.45),(-1,-.5,-.1),(1,0,-.45),(1,-.5,-.1))
up = ((-.96,-.15,1),(-.34,-.1,1),(.96,-.15,1),(.34,-.1,1))
coil = ((-1,.15,-.2),(-1,-.35,.05),(-.52,-1,-.28),(-1,-.3,0))
lane = ((-1,.42,-.45),(-.65,.5,.25),(.26,-1,0),(.05,-1,.05))
draw = ((-.56,.5,1),(-.18,.36,1),(.45,-1,-.18),(.12,-1,-.12))
keys = {
    'BB_SpinCoil': [(0,.026,0,3,0,0,0,wide,0), (15,.108,0,15,0,-12,0,ready,0),
                    (33,.09,-.045,7,-5,-58,0,coil,0), (42,.09,-.045,7,-5,-58,0,coil,0)],
    'BB_ThrowAim': [(0,.025,0,4,0,0,0,ready,0), (12,.055,0,9,0,-15,0,lane,0),
                    (30,.04,-.035,-4,58,-14,-55,draw,0), (42,.055,-.04,-20,58,-16,-55,draw,0),
                    (45,.05,0,-3,14,0,-12,((-.95,-.2,.55),(-.7,-.7,.55),*lane[2:]),0)],
    'BB_Stomp': [(0,.065,0,10,0,0,0,ready,0), (18,.055,.11,1,4,10,0,wide,.28),
                 (39,.052,.11,3,3,0,0,up,.29), (54,.025,.105,-7,2,0,0,up,.31)],
}


def apply_pose(pose):
    rotations, loc = pose
    for n,q in rotations.items():
        P(n).rotation_quaternion = q
    P('hips').location = loc
    upd()


# Anchor the standing leg at its exact stock handoff. The throw rolls onto
# the planted toe as the shoulders accelerate, keeping the toe in place.
apply_pose(idle)
support = P('foot.l').matrix.copy()
apply_pose(release)
toe = P('toes.l').head.copy()
flat = P('foot.l').bone.matrix_local.to_quaternion()
foot_vec = P('toes.l').bone.head_local - P('foot.l').bone.head_local
reset()


def lock_support(name,w):
    if name == 'BB_Stomp':
        target, orientation = support.translation, support.to_quaternion()
    elif name == 'BB_ThrowAim':
        orientation = flat.slerp(P('foot.l').matrix.to_quaternion(),w)
        target = toe - (orientation @ flat.inverted()) @ foot_vec
    else:
        return
    knee = P('lowerleg.l').head-P('upperleg.l').head
    plant('l',target,knee,orientation)


def pose_frame(drop, x, lean, side, twist, tilt, arms, lift, nod=0):
    reset()
    shift('hips', (x,0,-drop))
    for sign, leg in ((-1,'r'),(1,'l')):
        rise = lift if leg == 'r' else 0
        ankle = Vector((sign*.209, .028, .129))
        if rise:
            ankle += Vector((-.04,-.17,1))*rise
        pitch = Quaternion((1,0,0), .42*rise/.31)
        plant(leg, ankle, Vector((sign*.45,-1,.15)), pitch @ P('foot.'+leg).bone.matrix_local.to_quaternion())
    turn('spine','x',lean)
    turn('spine','y',side)
    turn('chest','z',twist)
    turn('head','z',-.65*twist)
    turn('head','y',tilt)
    turn('head','x',nod)
    for name, d in zip(('upperarm.r','lowerarm.r','upperarm.l','lowerarm.l'),arms):
        aim(name,d)
    return snapshot()


def ease(t):
    return t*t*(3-2*t)


def solve(name, f):
    if name == 'BB_Dazed':
        a = 2*pi*f/36
        drift = sin(a)
        arms = ((-.55,.22*drift,-1),(-.4,.24*drift,-1),(.55,-.22*drift,-1),(.4,-.24*drift,-1))
        return pose_frame(.088-.012*cos(a),.034*drift,8-6*cos(a),9*drift,8*drift,
                          19*drift,arms,0,6-16*cos(a))
    track = keys[name]
    for start, end in zip(track,track[1:]):
        if f <= end[0]:
            w = ease((f-start[0])/(end[0]-start[0]))
            args = [a+(b-a)*w for a,b in zip(start[1:7],end[1:7])]
            arms = [Vector(a).lerp(Vector(b),w) for a,b in zip(start[7],end[7])]
            pose_frame(*args,arms,start[8]+(end[8]-start[8])*w)
            lock_support(name,0)
            return snapshot()
    last = track[-1]
    q, loc = pose_frame(*last[1:])
    delta = f-last[0]
    dest, offset = {'BB_SpinCoil':sweep[min(delta,6)], 'BB_ThrowAim':release, 'BB_Stomp':idle}[name]
    w = ease(delta/(3 if name=='BB_ThrowAim' else 6))
    apply_pose(({n:r.slerp(dest[n],w) for n,r in q.items()}, loc.lerp(offset,w)))
    lock_support(name,w)
    if name == "BB_SpinCoil" and 44 <= f < 48:
        turn("hand.l",P("head").matrix.to_quaternion() @ Vector((1,0,0)),(4,9,14,16)[f-44])
    return snapshot()


ad = rig.animation_data_create()
clips = {}
for name, end in [('BB_SpinCoil',48),('BB_ThrowAim',48),('BB_Stomp',60),('BB_Dazed',36)]:
    poses = [solve(name,f) for f in range(end+1)]
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    ad.action = act
    previous = {}
    for f,(rotations,loc) in enumerate(poses):
        for n,q in rotations.items():
            if n in previous and previous[n].dot(q)<0:
                q = -q
            previous[n] = q
            P(n).rotation_quaternion = q
            P(n).keyframe_insert('rotation_quaternion',frame=f)
        P('hips').location = loc
        P('hips').keyframe_insert('location',frame=f)
    for curve in act.layers[0].strips[0].channelbag(ad.action_slot).fcurves:
        for key in curve.keyframe_points:
            key.interpolation = "LINEAR"
    clips[name] = (act,end)
    ad.action = None
    tr = ad.nla_tracks.new()
    tr.name = name
    tr.strips.new(name,0,act)
    tr.mute = True
    reset()

bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(filepath=str(PACKS/'BoneBud_Custom.glb'),use_selection=True,
    export_animation_mode='ACTIONS',export_skins=False,export_morph=False,
    export_force_sampling=False,export_frame_range=False)

# The fitted mesh is rigidly weighted. Test in skull space so the head BVH
# (including both horns) only needs to be built once.
from mathutils.bvhtree import BVHTree

def geometry(names):
    indices = {}
    points, faces = [], []
    for v in body.data.vertices:
        group = body.vertex_groups[max(v.groups,key=lambda g:g.weight).group].name
        if group in names:
            indices[v.index] = len(points)
            points.append((group,v.co.copy()))
    for poly in body.data.polygons:
        if all(i in indices for i in poly.vertices):
            faces.append(tuple(indices[i] for i in poly.vertices))
    assert faces
    return points,faces


head_points, head_faces = geometry({'head'})
skull = BVHTree.FromPolygons([v for _,v in head_points],head_faces,all_triangles=True)
limbs = {b.name for b in rig.pose.bones if b.name.startswith(('upperarm','lowerarm','wrist','hand'))}
arm_points, arm_faces = geometry(limbs)
for name,(act,end) in clips.items():
    ad.action = act
    ad.action_slot = act.slots[0]
    for f in range(end+1):
        scene.frame_set(f)
        inv = P('head').bone.matrix_local @ P('head').matrix.inverted()
        matrices = {n: inv @ P(n).matrix @ P(n).bone.matrix_local.inverted() for n in limbs}
        arms = BVHTree.FromPolygons([matrices[n] @ v for n,v in arm_points],arm_faces,all_triangles=True)
        hits = skull.overlap(arms)
        # The fitted pauldron meets the base of the neck even at rest.
        # Keep the exact stock sweep contact (fingertips brush the chin).
        for i,j in hits:
            joint = arm_points[arm_faces[j][0]][0]
            if joint.startswith('upperarm') and head_points[head_faces[i][0]][1].z < 1:
                continue
            if name == 'BB_SpinCoil' and f == end and joint == 'hand.l':
                continue
            raise ValueError((name,f,joint,'skull intersection'))
    print('Checked',name,end+1,flush=True)

# One orthographic studio render per sheet. Freeze each evaluated mesh so the
# camera spacing stays constant and a drifting support foot is easy to see.
QC.mkdir(parents=True,exist_ok=True)
scene, camera = setup_studio('CYCLES')
scene.cycles.samples = 3
scene.cycles.max_bounces = 2
body.hide_render = True
for o in scene.objects:
    if o.type == 'LIGHT':
        o.location *= 5
        o.data.energy *= 25
        o.data.size *= 5
ink = bpy.data.materials.new('frame label')
ink.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.045,.023,.01,1)
for name,(act,end) in clips.items():
    ad.action = act
    ad.action_slot = act.slots[0]
    frames = set(range(0,end+1,4))
    frames.update(row[0] for row in keys.get(name,[]))
    if name == 'BB_Dazed':
        frames.update((9,18,27))
    else:
        frames.update(range(end-5,end))
    frozen = []
    for f in sorted(frames):
        scene.frame_set(f)
        mesh = bpy.data.meshes.new_from_object(body.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        obj = bpy.data.objects.new(str(f),mesh)
        label = bpy.data.curves.new(str(f),'FONT')
        label.body = f'{f:02d}'
        label.size = .115
        label.materials.append(ink)
        text = bpy.data.objects.new(str(f),label)
        for o in (obj,text):
            scene.collection.objects.link(o)
        frozen.append((obj,text))
    cols = 5
    rows = (len(frozen)+cols-1)//cols
    camera.data.ortho_scale = 2.05*cols
    scene.render.resolution_x = 260*cols
    scene.render.resolution_y = 260*rows
    for view,eye in [('front',(0,-1,0)),('high',(-.62,-1,1.1))]:
        rot = Vector(eye).to_track_quat('Z','Y')
        camera.rotation_euler = rot.to_euler()
        camera.location = rot @ Vector((0,0,12))
        for i,(obj,text) in enumerate(frozen):
            centre = rot @ Vector(((i%cols-(cols-1)/2)*2.05,((rows-1)/2-i//cols)*2.05,0))
            obj.location = centre-Vector((0,0,.81))
            text.rotation_euler = camera.rotation_euler
            text.location = centre+rot @ Vector((-.94,.82,1))
        scene.render.filepath = str(QC/f'{name}-{view}.png')
        bpy.ops.render.render(write_still=True)
    for pair in frozen:
        for o in pair:
            bpy.data.objects.remove(o,do_unlink=True)
