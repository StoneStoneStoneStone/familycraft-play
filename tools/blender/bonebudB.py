"""Fit painted Bone Bud B and render its Rig_Medium poses.

blender -b --factory-startup --python-exit-code 1 -P tools/blender/bonebudB.py
"""
import sys
from math import copysign
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

from bonebud import activate, aim, import_clip, read_glb, setup_studio

ROOT = Path(__file__).resolve().parents[2]
MINION = (ROOT.parent / "assets-free/unz/KayKit_Skeletons_1.1_FREE/"
          "KayKit_Skeletons_1.1_FREE/characters/gltf/Skeleton_Minion.glb")
PAINT = ROOT.parent / "tools/out/bonebudB-paint.glb"
DEST = ROOT / "assets/free/dungeon/bonebud.glb"
PREVIOUS = DEST.with_name("bonebud-v1.glb")
QC = ROOT / "design/dungeon/art-pass/boss-look/qc"
PACKS = ROOT / "assets/free/anim"


class Texture:
    def __init__(self, image):
        self.width, self.height = image.size
        self.pixels = image.pixels[:]

    def get(self, uv):
        x = int(uv.x * self.width) % self.width
        y = int(uv.y * self.height) % self.height
        index = 4 * (y * self.width + x)
        return self.pixels[index:index + 3]


def centre_uv(face, layer):
    return sum((loop[layer].uv for loop in face.loops), Vector((0, 0))) / len(face.loops)


def painted_ring(samples, seed, window):
    """Find a dark band in a local arm window and infer its cross-section centre."""
    points = [p for p, _, rgb in samples
              if all(abs(p[i] - seed[i]) < window[i] for i in range(3)) and max(rgb) < .34]
    if len(points) < 8:
        raise ValueError(f"No painted joint ring near {seed}")
    return Vector(tuple((min(p[i] for p in points) + max(p[i] for p in points)) / 2
                        for i in range(3)))


def landmarks(samples):
    # Coordinates measured on orthographic front and side projections of the
    # painted mesh. Legs have sculpted hinges, with no dark paint at their knees.
    pivots = {
        "root": Vector((0, 0, 0)), "hips": Vector((0, .035, -.382)),
        "spine": Vector((0, .045, -.235)), "chest": Vector((0, .044, -.065)),
        "head": Vector((0, .02, .435)),
    }
    neck = Vector((0, .035, .125))
    for side, sign in (("l", 1), ("r", -1)):
        elbow = painted_ring(samples, (sign * .38, .02, -.145), (.095, .18, .055))
        wrist = painted_ring(samples, (sign * .495, .02, -.355), (.09, .18, .061))
        shoulder = Vector((sign * .25, .021, .063))
        if side == "r":
            shoulder = painted_ring(samples, shoulder, (.09, .18, .075))
        for bone, pivot in {
            "upperarm": shoulder, "lowerarm": elbow, "wrist": wrist,
            "hand": wrist, "handslot": wrist + Vector((sign * .022, -.048, -.087)),
            "upperleg": Vector((sign * .158, .02, -.454)),
            "lowerleg": Vector((sign * .18, -.003, -.658)),
            "foot": Vector((sign * .198, .035, -.839)),
            "toes": Vector((sign * .21, -.149, -.952)),
        }.items():
            pivots[f"{bone}.{side}"] = pivot
    return pivots, neck


def cut(mesh, pivot, normal, near):
    faces = [face for face in mesh.faces if any(near(v.co) for v in face.verts)]
    edges = {edge for face in faces for edge in face.edges}
    verts = {vert for edge in edges for vert in edge.verts}
    bmesh.ops.bisect_plane(mesh, geom=[*verts, *edges, *faces], dist=1e-6,
                          plane_co=pivot, plane_no=normal)


def make_segments(mesh, pivots, neck, samples):
    uv = mesh.loops.layers.uv.active
    cap_uv = min(samples, key=lambda s: (s[0] - Vector((-.27, -.08, .058))).length)[1].copy()
    # Jaw tips descend below the neck on the front. The inclined plane follows
    # this silhouette without putting upper rib or shoulder geometry on the head.
    head_normal = Vector((0, -.19, 1))
    cut(mesh, neck, head_normal, lambda p: p.z > .025)
    arms = {}
    for side, sign in (("l", 1), ("r", -1)):
        shoulder, elbow, wrist = [pivots[f"{bone}.{side}"] for bone in ("upperarm", "lowerarm", "wrist")]
        axis = (wrist - shoulder).normalized()
        # The shoulder guard travels with the arm. Cut medial to its dark inner edge.
        shoulder_normal = Vector((sign, 0, .48))
        shoulder_plane = shoulder.copy()
        shoulder_plane.x = sign * .203
        shoulder_plane.z = .05
        cut(mesh, shoulder_plane, shoulder_normal, lambda p: -.29 < p.z < .19)
        for pivot in (elbow, wrist):
            cut(mesh, pivot, axis, lambda p: sign * p.x > .30)
        arms[side] = shoulder_plane, shoulder_normal, axis
        hip, knee, ankle = [pivots[f"{bone}.{side}"] for bone in ("upperleg", "lowerleg", "foot")]
        cut(mesh, hip, Vector((-sign * .71, 0, 1)),
            lambda p: -.60 < p.z < -.39 and .025 < sign * p.x < .30)
        for pivot in (knee, ankle):
            cut(mesh, pivot, Vector((0, 0, 1)), lambda p: abs(p.x) < .38 and p.z < -.60)

    labels = mesh.faces.layers.int.new("segment")
    names = list(pivots)
    for face in mesh.faces:
        p = face.calc_center_median()
        side = "l" if p.x > 0 else "r"
        shoulder, normal, axis = arms[side]
        elbow, wrist = pivots[f"lowerarm.{side}"], pivots[f"wrist.{side}"]
        arm = p.z > -.65 and ((p - shoulder).dot(normal) > 0 if p.z > -.27 else abs(p.x) > .295)
        if (p - neck).dot(head_normal) > 0 and (abs(p.x) < .20 or p.z > .185 or p.y < -.12):
            name = "head"
        elif arm:
            name = "hand" if (p - wrist).dot(axis) > 0 else "lowerarm" if (p - elbow).dot(axis) > 0 else "upperarm"
            name += "." + side
        elif p.z >= pivots[f"upperleg.{side}"].z + .71 * (abs(p.x) - .158):
            name = "chest"
        else:
            name = "upperleg" if p.z >= pivots[f"lowerleg.{side}"].z else "lowerleg" if p.z >= pivots[f"foot.{side}"].z else "foot"
            name += "." + side
        face[labels] = names.index(name)

    # Let contiguous pieces vote away small fragments created where a local
    # cutting plane grazes an adjacent joint or the edges of the ribs.
    pending = set(mesh.faces)
    repairs = []
    while pending:
        first = pending.pop()
        region = first[labels]
        connected = [first]
        neighbors = {}
        for face in connected:
            for edge in face.edges:
                for adjacent in edge.link_faces:
                    if adjacent[labels] != region:
                        other = adjacent[labels]
                        neighbors[other] = neighbors.get(other, 0) + edge.calc_length()
                    elif adjacent in pending:
                        pending.remove(adjacent)
                        connected.append(adjacent)
        if sum(face.calc_area() for face in connected) < .004:
            repairs.append((connected, max(neighbors, key=neighbors.get) if neighbors else None))
    for faces, region in repairs:
        for face in faces:
            if region is None:
                mesh.faces.remove(face)
            else:
                face[labels] = region

    # Split the surface explicitly by segment, including vertices at three-way
    # intersections, while carrying the original per-loop texture coordinates.
    segmented = bmesh.new()
    new_uv = segmented.loops.layers.uv.new("UVMap")
    new_label = segmented.faces.layers.int.new("segment")
    verts = {}
    for face in mesh.faces:
        region = face[labels]
        corners = []
        for vert in face.verts:
            key = (vert, region)
            if key not in verts:
                verts[key] = segmented.verts.new(vert.co)
            corners.append(verts[key])
        result = segmented.faces.new(corners)
        result.smooth = True
        result[new_label] = region
        result.material_index = face.material_index if names[region] == "head" else 0
        for original, copied in zip(face.loops, result.loops):
            copied[new_uv].uv = original[uv].uv

    # Clear detached scraps left where the fingers or ribs cross a cutting plane.
    remaining = set(segmented.faces)
    discard = []
    while remaining:
        piece = [remaining.pop()]
        for face in piece:
            for edge in face.edges:
                for adjacent in edge.link_faces:
                    if adjacent in remaining:
                        remaining.remove(adjacent)
                        piece.append(adjacent)
        region = names[piece[0][new_label]]
        if region != "head" and sum(face.calc_area() for face in piece) < .009:
            discard.extend(piece)
    bmesh.ops.delete(segmented, geom=discard, context="FACES")

    for region, name in enumerate(names):
        boundary = [edge for edge in segmented.edges if edge.is_boundary and edge.link_faces[0][new_label] == region]
        for cap in bmesh.ops.holes_fill(segmented, edges=boundary, sides=0)["faces"]:
            cap[new_label] = region
            surface = cap_uv
            for loop in cap.loops:
                adjacent = next((l for l in loop.edge.link_loops if l.face != cap), None)
                if adjacent:
                    surface = adjacent[new_uv].uv.copy()
                    break
            # Rounded hidden ends overlap as the rigid segments turn around
            # their pivot, so a bent joint never reveals the empty mesh shell.
            cap.normal_update()
            center = cap.calc_center_median()
            radius = sum((vert.co - center).length for vert in cap.verts) / len(cap.verts)
            if radius < .012 or name == "head":
                for loop in cap.loops:
                    loop[new_uv].uv = surface
                continue
            rim = list(cap.verts)
            normal = cap.normal.copy()
            if not normal.length:
                continue
            segmented.faces.remove(cap)
            inner = [segmented.verts.new(center + .69 * (vert.co - center) + .61 * radius * normal)
                     for vert in rim]
            tip = segmented.verts.new(center + radius * normal)
            for i, vert in enumerate(rim):
                j = (i + 1) % len(rim)
                for corners in ((vert, rim[j], inner[j], inner[i]), (inner[i], inner[j], tip)):
                    face = segmented.faces.new(corners)
                    face.smooth = True
                    face[new_label] = region
                    for loop in face.loops:
                        loop[new_uv].uv = surface
    mesh.free()
    return segmented, names, new_label


def fit(rig, body, scale, bottom):
    shader = body.active_material.node_tree.nodes.get("Principled BSDF")
    image = next(node for node in body.active_material.node_tree.nodes if node.type == "TEX_IMAGE")
    body.active_material.name = "Bone Bud B"
    eyes = bpy.data.materials.new("Orange eyes")
    eyes.use_nodes = True
    eye_shader = eyes.node_tree.nodes.get(shader.name)
    gold = (1, .584078, .074214, 1)  # #FFC94D in linear RGB
    eye_shader.inputs["Base Color"].default_value = gold
    eye_shader.inputs["Emission Color"].default_value = gold
    eye_shader.inputs["Emission Strength"].default_value = 1
    body.data.materials.append(eyes)

    mesh = bmesh.new()
    mesh.from_mesh(body.data)
    bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=1e-5)
    uv = mesh.loops.layers.uv.active
    texture = Texture(image.image)
    samples = [(f.calc_center_median(), centre_uv(f, uv), texture.get(centre_uv(f, uv)))
               for f in mesh.faces]
    pivots, neck = landmarks(samples)
    print(f"Landmark neck connector {tuple(round(c, 4) for c in neck)}", flush=True)
    for side in ("l", "r"):
        for joint in ("upperarm", "lowerarm", "wrist"):
            point = pivots[f"{joint}.{side}"]
            print(f"Painted arm landmark {joint}.{side} {tuple(round(c, 4) for c in point)}", flush=True)
    mesh, names, labels = make_segments(mesh, pivots, neck, samples)
    # Rotate the source A-pose into the stock T-pose before binding. Move the
    # corresponding pivot positions with the sculpt, while leaving rig axes intact.
    rotations = {}
    for side in ("l", "r"):
        shoulder = pivots[f"upperarm.{side}"].copy()
        arm = pivots[f"lowerarm.{side}"] - shoulder
        direction = Vector((copysign(1, arm.x), 0, 0))
        rotation = Vector((arm.x, 0, arm.z)).rotation_difference(direction)
        rotations[side] = shoulder, rotation
        for name in ("lowerarm", "wrist", "hand", "handslot"):
            joint = f"{name}.{side}"
            pivots[joint] = shoulder + rotation @ (pivots[joint] - shoulder)

    deform = mesh.verts.layers.deform.verify()
    groups = {name: body.vertex_groups.new(name=name).index for name in names}
    for vert in mesh.verts:
        if not vert.link_faces:
            continue
        name = names[vert.link_faces[0][labels]]
        if name.startswith(("upperarm.", "lowerarm.", "hand.")):
            shoulder, rotation = rotations[name[-1]]
            vert.co = shoulder + rotation @ (vert.co - shoulder)
        if name == "chest":
            spine = max(0, 1 - abs(vert.co.z + .258) / .054)
            if spine:
                vert[deform][groups["spine"]] = spine
            if spine < 1:
                torso = "chest" if vert.co.z > -.258 else "hips"
                vert[deform][groups[torso]] = 1 - spine
        else:
            vert[deform][groups[name]] = 1
        vert.co.z -= bottom
        vert.co *= scale
    # The sculpted sockets are slightly asymmetric. Add round cores over the
    # painted highlights and bind them rigidly to the same head as the sockets.
    for x, y, z in ((-.137, -.296, .405), (.139, -.287, .399)):
        center = Vector((x, y, z - bottom)) * scale
        sphere = bmesh.ops.create_uvsphere(mesh, u_segments=24, v_segments=16, radius=.049 * scale)
        for vert in sphere["verts"]:
            vert.co += center
            vert[deform][groups["head"]] = 1
            for face in vert.link_faces:
                face.material_index = 1
                face.smooth = True
        print(f"Eye core {tuple(round(c, 4) for c in center)}", flush=True)
    bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
    mesh.to_mesh(body.data)
    mesh.free()
    body.data.update()

    activate(rig)
    bpy.ops.object.mode_set(mode="EDIT")
    for bone in rig.data.edit_bones:
        bone.use_connect = False
    for bone in rig.data.edit_bones:
        if bone.name == "root":
            continue
        point = pivots[bone.name].copy()
        point.z -= bottom
        point *= scale
        print(f"Landmark {bone.name:12s} source={tuple(round(c, 4) for c in pivots[bone.name])} "
              f"fit={tuple(round(c, 4) for c in point)}", flush=True)
        delta = point - bone.head
        bone.head += delta
        bone.tail += delta
    bpy.ops.object.mode_set(mode="OBJECT")
    body.parent = rig
    body.modifiers.new("Rig_Medium", "ARMATURE").object = rig


def render_qc(rig):
    scene, camera = setup_studio("CYCLES")
    scene.cycles.samples = 12
    scene.render.resolution_x = scene.render.resolution_y = 480
    QC.mkdir(parents=True, exist_ok=True)

    def shot(label, location, target=(0, 0, .79)):
        camera.location = location
        aim(camera, target)
        camera.data.ortho_scale = 1.95
        scene.render.filepath = str(QC / f"{label}.png")
        bpy.ops.render.render(write_still=True)

    shot("front", (0, -4, .79))
    shot("side", (4, 0, .79))
    for label, pack, clip, phase in (
        ("idle", "Special", "Skeletons_Idle", .28),
        ("melee", "CombatMelee", "Melee_2H_Attack_Spinning", .36),
        ("hit", "General", "Hit_A", .31),
        ("death", "Special", "Skeletons_Death", .95),
        ("run", "MovementBasic", "Running_A", .38),
        ("cheer", "Simulation", "Cheering", .52),
    ):
        existing = set(bpy.data.objects)
        import_clip(MINION, PACKS / f"Rig_Medium_{pack}.glb", clip)
        imported = set(bpy.data.objects) - existing
        donor = next(obj for obj in imported if obj.type == "ARMATURE")
        donor_animation = donor.animation_data
        if donor_animation.action is None:
            donor_animation = donor_animation.nla_tracks[0].strips[0]
        action, slot = donor_animation.action, donor_animation.action_slot
        action.use_fake_user = True
        for layer in action.layers:
            for strip in layer.strips:
                for curve in list(strip.channelbag(slot).fcurves):
                    if curve.data_path.endswith(".location") and curve.data_path not in {
                        'pose.bones["root"].location', 'pose.bones["hips"].location'
                    }:
                        strip.channelbag(slot).fcurves.remove(curve)
        for obj in imported:
            bpy.data.objects.remove(obj, do_unlink=True)
        animation = rig.animation_data_create()
        animation.action, animation.action_slot = action, slot
        start, end = action.frame_range
        frame = round(start + phase * (end - start))
        scene.frame_set(frame)
        print(f"QC {label}: {clip} frame {frame}", flush=True)
        if label == "death":
            body = next(obj for obj in rig.children if obj.type == "MESH")
            posed = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
            target = posed.matrix_world @ (sum((Vector(p) for p in posed.bound_box), Vector()) / 8)
            shot(label, target + Vector((.85, -4, 1.8)), target)
        elif label == "melee":
            shot(label, (-1.45, 4, 1.23))
        else:
            shot(label, (1.45, -4, 1.23))
        rig.animation_data_clear()
        for bone in rig.pose.bones:
            bone.matrix_basis.identity()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(MINION))
    rig = next(obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE")
    for obj in list(rig.children):
        if obj.type == "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.import_scene.gltf(filepath=str(PAINT))
    body = next(obj for obj in bpy.context.selected_objects if obj.type == "MESH")
    activate(body)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    body.name = body.data.name = "Bone Bud B"
    old, _ = read_glb(PREVIOUS)
    heights = [old["accessors"][p["attributes"]["POSITION"]] for p in old["meshes"][0]["primitives"]]
    height = max(a["max"][1] for a in heights) - min(a["min"][1] for a in heights)
    bottom = min(v.co.z for v in body.data.vertices)
    scale = height / (max(v.co.z for v in body.data.vertices) - bottom)
    print(f"Legacy height {height:.6f}, source ground {bottom:.6f}, scale {scale:.6f}", flush=True)
    fit(rig, body, scale, bottom)
    for slot in body.material_slots:   # glTF omits metallicFactor when it is 1, and three.js then renders the boss black
        bsdf = next(n for n in slot.material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        for link in list(bsdf.inputs["Metallic"].links): slot.material.node_tree.links.remove(link)
        bsdf.inputs["Metallic"].default_value = 0.0
    activate(body)
    rig.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(DEST), export_format="GLB", use_selection=True,
                             export_animations=False)
    render_qc(rig)


if __name__ == "__main__":
    main()
