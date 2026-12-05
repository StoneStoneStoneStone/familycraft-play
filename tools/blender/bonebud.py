"""Build the KayKit-skinned Bone Bud GLB and optionally render its QC stills.

blender -b --factory-startup --python-exit-code 1 -P tools/blender/bonebud.py -- \
    <Skeleton_Minion.glb> <bonebud.glb> [qc-output-directory] [cpu-qc]
"""
import json
import math
from pathlib import Path
import struct
import sys
from tempfile import TemporaryDirectory

import bmesh
import bpy
from mathutils import Vector


def material(name, color, emission=0):
    def linear(channel):
        value = int(color[channel:channel + 2], 16) / 255
        return ((value + 0.055) / 1.055) ** 2.4 if value > 0.04045 else value / 12.92

    rgba = (*map(linear, (0, 2, 4)), 1)
    result = bpy.data.materials.new(name)
    shader = result.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = 0.78
    shader.inputs["Emission Color"].default_value = rgba
    shader.inputs["Emission Strength"].default_value = emission
    if emission:
        shader.inputs["Base Color"].default_value = (0.06, 0.017, 0.003, 1)
    return result


def assign_material(obj, surface):
    obj.data.materials.clear()
    obj.data.materials.append(surface)


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def remove_minion_pelvis_and_spine(obj):
    # Walk across UV seams to identify the stock spine by its full height.
    # The belt, buckle and pelvis occupy separate atlas columns.
    spine_faces = set()
    faces_at_vertex = {}
    for face in obj.data.polygons:
        for index in face.vertices:
            key = tuple(round(axis, 5) for axis in obj.data.vertices[index].co)
            faces_at_vertex.setdefault(key, []).append(face.index)
    pending = [face.index for face in obj.data.polygons if face.center.z > 1.30]
    while pending:
        index = pending.pop()
        if index in spine_faces:
            continue
        spine_faces.add(index)
        for vertex in obj.data.polygons[index].vertices:
            key = tuple(round(axis, 5) for axis in obj.data.vertices[vertex].co)
            pending.extend(faces_at_vertex[key])

    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    uv = mesh.loops.layers.uv.active
    removed = [face for face in mesh.faces if face.index in spine_faces
               or int(8 * sum(loop[uv].uv.x for loop in face.loops) / len(face.loops)) in {2, 3, 6, 7}]
    bmesh.ops.delete(mesh, geom=removed, context="FACES")
    mesh.to_mesh(obj.data)
    mesh.free()


def shade_skull(obj):
    # The source's UV gradient puts the deepest socket and nose surfaces
    # at the bottom of the ivory swatch. Keep its shading in warm clay tones.
    colors = obj.data.color_attributes.new(name="Clay shading", type="FLOAT_COLOR", domain="CORNER")
    obj.data.color_attributes.active_color = colors
    uv = obj.data.uv_layers.active.data
    for i, color in enumerate(colors.data):
        tone = min(1, max(0, (uv[i].uv.y - 0.51) / 0.091))
        tone = tone * tone * (3 - 2 * tone)
        color.color = (0.065 + 0.935 * tone, 0.04 + 0.96 * tone, 0.025 + 0.975 * tone, 1)


def sockets(eye_mesh, surface):
    parts = []
    for side in (-1, 1):
        points = [v.co for v in eye_mesh.data.vertices if side * v.co.x > 0]
        x = (min(v.x for v in points) + max(v.x for v in points)) / 2
        z = (min(v.z for v in points) + max(v.z for v in points)) / 2
        y = min(v.y for v in points) + 0.059
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=(x, y, z))
        obj = bpy.context.object
        obj.name = "Charcoal socket"
        obj.scale = (0.113, 0.043, 0.114)
        assign_material(obj, surface)
        for face in obj.data.polygons:
            face.use_smooth = True
        obj.vertex_groups.new(name="head").add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
        parts.append(obj)
    return parts


def taper_leg_cuffs(obj):
    # Reshape the atlas-marked trouser cuff into the upper leg's bone profile.
    uv = obj.data.uv_layers.active.data
    cuff = {obj.data.loops[i].vertex_index for i in range(len(uv)) if uv[i].uv.x >= 0.75}
    center = obj.data.vertices[min(cuff)].co.x
    center = math.copysign(0.169, center)
    for i in cuff:
        point = obj.data.vertices[i].co
        taper = 0.77 + 0.19 * min(1, max(0, (point.z - 0.30) / 0.17))
        point.x = center + (point.x - center) * taper
        point.y *= taper


def soften_head(obj, levels=1):
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=0.0001)
    mesh.to_mesh(obj.data)
    mesh.free()
    activate(obj)
    modifier = obj.modifiers.new("Rounded clay", "SUBSURF")
    modifier.levels = levels
    bpy.ops.object.modifier_move_up(modifier=modifier.name)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    for face in obj.data.polygons:
        face.use_smooth = True


def tube(name, rings, surface, bone, closed=False):
    sides = len(rings[0])
    vertices = [point for ring in rings for point in ring]
    faces = []
    for i in range(len(rings) if closed else len(rings) - 1):
        current = i * sides
        following = ((i + 1) % len(rings)) * sides
        for j in range(sides):
            k = (j + 1) % sides
            faces.append((current + j, current + k, following + k, following + j))
    if not closed:
        faces.extend((tuple(reversed(range(sides))), tuple(range(len(vertices) - sides, len(vertices)))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    assign_material(obj, surface)
    for face in mesh.polygons:
        face.use_smooth = True
    obj.vertex_groups.new(name=bone).add(list(range(len(vertices))), 1.0, "REPLACE")
    return obj


def horn(side, bone):
    path = [(0.322, 1.99, 0.128), (0.400, 2.035, 0.124), (0.477, 2.125, 0.102),
            (0.504, 2.221, 0.073), (0.489, 2.300, 0.042), (0.457, 2.351, 0.014),
            (0.437, 2.357, 0.004)]
    rings = []
    for i, (x, z, radius) in enumerate(path):
        before = path[max(0, i - 1)]
        after = path[min(len(path) - 1, i + 1)]
        axis = Vector((side * (after[0] - before[0]), 0, after[1] - before[1])).normalized()
        depth = Vector((0, 1, 0))
        radial = depth.cross(axis)
        center = Vector((side * x, 0.02, z))
        rings.append([center + radius * (radial * math.cos(t) + depth * math.sin(t))
                      for t in angles(16)])
    obj = tube("Bone horn", rings, bone, "head")
    activate(obj)
    modifier = obj.modifiers.new("Rounded horn", "SUBSURF")
    modifier.levels = 2
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def angles(count):
    return [i * math.tau / count for i in range(count)]


def clay_piece(name, center, radii, surface, bone, axis=None, exponent=1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, location=center)
    obj = bpy.context.object
    obj.name = name
    for vertex in obj.data.vertices:
        for i, radius in enumerate(radii):
            value = vertex.co[i]
            vertex.co[i] = radius * math.copysign(abs(value) ** exponent, value)
    if axis is not None:
        obj.rotation_euler = axis.to_track_quat("Z", "Y").to_euler()
    assign_material(obj, surface)
    for face in obj.data.polygons:
        face.use_smooth = True
    obj.vertex_groups.new(name=bone).add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    return obj


def charcoal_joints(rig, surface):
    def pivot(name):
        return rig.data.bones[name].head_local

    parts = []
    for side in ("l", "r"):
        upper, lower, wrist = (f"{bone}.{side}" for bone in ("upperarm", "lowerarm", "wrist"))
        axis = pivot(wrist) - pivot(lower)
        parts.extend((
            clay_piece("Shoulder ball", pivot(upper), (0.108, 0.103, 0.106), surface, upper),
            clay_piece("Elbow ring", pivot(lower), (0.107, 0.104, 0.049), surface, lower, axis),
            clay_piece("Wrist ring", pivot(wrist), (0.063, 0.062, 0.037), surface, lower, axis),
        ))
    for z, y, radius, bone in (
        (1.18, 0.033, 0.076, "head"), (1.255, 0.042, 0.081, "head"),
        (0.615, 0.027, 0.092, "spine"), (0.701, 0.038, 0.093, "spine"),
        (0.785, 0.048, 0.095, "spine"), (0.872, 0.055, 0.094, "spine"),
        (0.960, 0.049, 0.091, "chest"), (1.047, 0.036, 0.088, "chest"),
        (1.125, 0.027, 0.080, "chest"),
    ):
        parts.append(clay_piece("Vertebra", (0, y, z), (radius, radius, 0.052), surface, bone))
    return parts


def teeth(surface):
    return [clay_piece("Front tooth", (x, -0.367 + 0.95 * x * x, 1.326 + 0.20 * abs(x)),
                       (0.034, 0.059, 0.040), surface, "head", exponent=0.60)
            for x in (-0.144, -0.072, 0, 0.072, 0.144)]


def rope(surface):
    parts = []
    for offset in angles(3):
        rings = []
        for t in angles(192):
            twist = 13 * t + offset
            outward = Vector((math.cos(t), math.sin(t), 0))
            center = Vector((0.277 * outward.x, 0.229 * outward.y - 0.012, 0.533))
            center += 0.052 * math.cos(twist) * outward
            center.z += 0.052 * math.sin(twist)
            rings.append([center + 0.047 * (math.cos(a) * outward + Vector((0, 0, math.sin(a))))
                          for a in angles(12)])
        parts.append(tube("Rope strand", rings, surface, "hips", closed=True))
    return parts


def build(source, destination):
    bpy.ops.import_scene.gltf(filepath=str(source))
    rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    parts = {o.name.removeprefix("Skeleton_Minion_"): o for o in rig.children if o.type == "MESH"}
    bpy.data.objects.remove(parts.pop("Cloak"), do_unlink=True)

    bone = material("Warm clay bone", "F3EDE2")
    eyes = material("Orange eyes", "FF9A2E", emission=1)
    belt = material("Dark grey rope", "4A4642")
    remove_minion_pelvis_and_spine(parts["Body"])
    for name in ("LegLeft", "LegRight"):
        taper_leg_cuffs(parts[name])
    head_pivot = rig.data.bones["head"].head_local
    for name, obj in parts.items():
        assign_material(obj, eyes if name == "Eyes" else bone)
        if name in {"Head", "Eyes", "Jaw"}:
            for vertex in obj.data.vertices:
                delta = vertex.co - head_pivot
                vertex.co = head_pivot + Vector((1.12 * delta.x, 1.05 * delta.y, 1.04 * delta.z))
    for vertex in parts["Eyes"].data.vertices:
        vertex.co.y -= 0.027
    soften_head(parts["Eyes"])
    soften_head(parts["Head"], levels=2)
    soften_head(parts["Jaw"])
    for vertex in parts["Head"].data.vertices:
        point = vertex.co
        # Leave the brow, cheeks and socket rims in their original positions.
        blend = 0.68 * min(1, max(0, (point.y + 0.22) / 0.45))
        offset = point - Vector((0, 0.015, 1.747))
        radius = Vector((0.488, 0.463, 0.440))
        distance = Vector(tuple(a / b for a, b in zip(offset, radius))).length
        if distance:
            point += (1 / distance - 1) * blend * offset
    for name in ("Head", "Jaw"):
        shade_skull(parts[name])

    socket = material("Charcoal sockets", "392C24")
    joints = material("Charcoal joints", "4A4642")
    pelvis = clay_piece("Rounded pelvis", (0, -0.012, 0.494), (0.307, 0.258, 0.154),
                        material("Cream pelvis", "F3EDE2"), "hips")
    additions = [horn(-1, bone), horn(1, bone), pelvis, *rope(belt), *sockets(parts["Eyes"], socket),
                 *charcoal_joints(rig, joints), *teeth(material("Rounded teeth", "F3EDE2"))]
    for obj in [*parts.values(), *additions]:
        if "Clay shading" not in obj.data.color_attributes:
            colors = obj.data.color_attributes.new(name="Clay shading", type="FLOAT_COLOR", domain="CORNER")
            obj.data.color_attributes.active_color = colors
            for color in colors.data:
                color.color = (1, 1, 1, 1)

    body = parts["Body"]
    activate(body)
    for obj in [*parts.values(), *additions]:
        obj.select_set(True)
    bpy.ops.object.join()
    body.name = body.data.name = "Bone Bud"
    bpy.context.view_layer.update()
    top = max(v.co.z for v in body.data.vertices)
    bottom = min(v.co.z for v in body.data.vertices)
    scale = 1.6 / (top - bottom)
    rig.scale = (scale,) * 3
    rig.location.z = -bottom * scale
    bpy.context.view_layer.update()

    activate(body)
    rig.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB",
                             use_selection=True, export_animations=False, export_vertex_color="ACTIVE")
    return rig, body


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def setup_studio(engine):
    scene = bpy.context.scene
    scene.render.engine = engine
    if engine == "CYCLES":
        scene.cycles.samples = 24
        scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = 620
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.world = bpy.data.worlds.new("Light grey studio")
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.76, 0.76, 0.76, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.6

    for name, location, power, size in (
        ("Key", (-3, -4, 4), 115, 4),
        ("Fill", (3, -2, 2), 55, 3),
        ("Rim", (1, 3, 4), 135, 3),
    ):
        light = bpy.data.lights.new(name, "AREA")
        light.energy = power
        light.shape = "DISK"
        light.size = size
        obj = bpy.data.objects.new(name, light)
        scene.collection.objects.link(obj)
        obj.location = location
        aim(obj, (0, 0, 0.8))

    camera = bpy.data.objects.new("QC camera", bpy.data.cameras.new("QC camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = "ORTHO"
    return scene, camera


def read_glb(path):
    data = path.read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20 + length]), data[28 + length:]


def import_clip(source, pack, clip):
    # The packs contain empty transforms rather than a skin. Import the clip
    # on a temporary copy of the source skin so Blender converts bone channels.
    model, skin_data = read_glb(source)
    clips, clip_data = read_glb(pack)
    animation = next(a for a in clips["animations"] if a["name"] == clip)
    accessors = model["accessors"]
    views = model["bufferViews"]
    nodes = {node["name"]: i for i, node in enumerate(model["nodes"])}
    for channel in animation["channels"]:
        target = channel["target"]
        target["node"] = nodes[clips["nodes"][target["node"]]["name"]]
    for sampler in animation["samplers"]:
        for key in ("input", "output"):
            accessor = clips["accessors"][sampler[key]].copy()
            view = clips["bufferViews"][accessor["bufferView"]].copy()
            view["buffer"] = 1
            accessor["bufferView"] = len(views)
            sampler[key] = len(accessors)
            views.append(view)
            accessors.append(accessor)
    model["animations"] = [animation]
    model["buffers"] = [{"byteLength": len(data), "uri": name}
                        for name, data in (("skin.bin", skin_data), ("clip.bin", clip_data))]
    with TemporaryDirectory() as folder:
        root = Path(folder)
        (root / "skin.bin").write_bytes(skin_data)
        (root / "clip.bin").write_bytes(clip_data)
        path = root / "clip.gltf"
        path.write_text(json.dumps(model))
        bpy.ops.import_scene.gltf(filepath=str(path))


def qc(directory, rig, body, source, engine):
    scene, camera = setup_studio(engine)

    def shot(name, position, target, scale):
        camera.location = position
        aim(camera, target)
        camera.data.ortho_scale = scale
        scene.render.filepath = str(directory / f"bonebud-3d-{name}.png")
        bpy.ops.render.render(write_still=True)

    shot("front", (0, -4, 0.81), (0, 0, 0.81), 1.88)
    shot("side", (4, 0, 0.81), (0, 0, 0.81), 1.88)
    shot("back", (0, 4, 0.81), (0, 0, 0.81), 1.88)
    hand_group = body.vertex_groups["hand.l"].index
    hand_vertices = [body.matrix_world @ v.co for v in body.data.vertices
                     if any(g.group == hand_group and g.weight > 0.99 for g in v.groups)]
    hand = sum(hand_vertices, Vector()) / len(hand_vertices)
    shot("hand", hand + Vector((0.25, -1, 0.32)), hand, 0.24)

    packs = Path(__file__).resolve().parents[2] / "assets/free/anim"
    for pack, clip in (
        ("CombatMelee", "Melee_Unarmed_Attack_Punch_A"),
        ("General", "Idle_B"),
    ):
        existing = set(bpy.data.objects)
        import_clip(source, packs / f"Rig_Medium_{pack}.glb", clip)
        imported = set(bpy.data.objects) - existing
        donor = next(o for o in imported if o.type == "ARMATURE")
        animation = donor.animation_data
        action, slot = animation.action, animation.action_slot
        if action is None:
            strip = animation.nla_tracks[0].strips[0]
            action, slot = strip.action, strip.action_slot
        action.use_fake_user = True
        for obj in imported:
            bpy.data.objects.remove(obj, do_unlink=True)
        animation = rig.animation_data_create()
        animation.action = action
        animation.action_slot = slot
        start, end = action.frame_range
        for i, fraction in enumerate((0.15, 0.45, 0.75), 1):
            frame = round(start + fraction * (end - start))
            scene.frame_set(frame)
            print(f"QC {clip} frame {frame}", flush=True)
            shot(f"clip-{pack.lower()}-{i}", (2.3, -4, 1.12), (0, 0, 0.79), 1.95)
        rig.animation_data_clear()


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    engine = "CYCLES" if "cpu-qc" in args else "BLENDER_EEVEE"
    source, destination, *renders = map(Path, (arg for arg in args if arg != "cpu-qc"))
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig, body = build(source, destination)
    if renders:
        renders[0].mkdir(parents=True, exist_ok=True)
        qc(renders[0], rig, body, source, engine)


if __name__ == "__main__":
    main()
