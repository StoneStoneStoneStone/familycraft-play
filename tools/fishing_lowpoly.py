"""FamilyCraft fishing low-poly models (Task 9, 2026-12-10): 12 catch animals, 7 rods, 3 baits, Kradok's basket stall,
the fish sign (fix7: replaced the old rope post + board "spotMarker") and the bobber, built by code in headless Blender 5.3 and exported as three GLBs.

HOW IT WAS MADE (the route to reuse; design/ is gitignored, so this header is the committed record)
  Build:   /opt/homebrew/bin/blender -b --factory-startup --python tools/fishing_lowpoly.py            (build + check + export)
  Sheets:  /opt/homebrew/bin/blender -b --factory-startup --python tools/fishing_lowpoly.py -- render  (also tools/out/fishing/*.png)
  Sign:    /opt/homebrew/bin/blender -b --factory-startup --python tools/fishing_lowpoly.py -- props sign
           (fix7, 2026-12-10, owner pick A "carved mackerel", design/fishing/sign/sign.md + sign-A.png: writes ONLY models/fish-props.glb,
           so fish.glb, rods.glb and junk.glb stay byte-identical; `sign` renders tools/out/fishing/fish-sign.png front + turned to compare
           with sign-A.png). build_sign(): one Oak board extruded from a 20-point fish outline (dorsal fin, deep tail fork) with a 0.016
           bevel ring each side (_inset() offsets the CCW outline along its mean edge normals), an 8-sided chamfered post whose top ends
           inside the belly, and the paint as flat single-sided n-gons (flat()) just proud of both faces: Teal back, Cream belly split
           by one shared curve, Sun tail, Ink hexagon eye and two Ink strokes. 0.68 wide, 0.70 tall (0.23 stub), 0.10 deep, 252 tris
           (check 120-300). Game: fishing-look.js fishSign() (teal pieces get a tiny emissive), placed by home-island.js signSpots().
  Junk:    /opt/homebrew/bin/blender -b --factory-startup --python tools/fishing_lowpoly.py -- junk icons
           (odd finds, 2026-12-10: writes ONLY models/junk.glb, so the three older GLBs stay byte-identical; `icons` also renders
           tests/out/junk-models.png and tools/out/fishing/junk_<id>.png at 512 px with a clear background, then
           `sips -Z 128 tools/out/fishing/junk_<id>.png --out img/items/junk_<id>.png` makes the item icons)
  Outputs: models/fish.glb (one root per fish id + <id>_hold empty), models/rods.glb (rod_<mat> x7 + rod_<mat>_line empty),
           models/fish-props.glb (bait_worm, bait_shrimp, bait_glow, basketStall, fishSign, bobber),
           models/junk.glb (junk_<id> x10 + junk_<id>_hold empty: boot, underpants, rubber_duck, sock, bucket, mug, plastic_bottle,
           sponge, comb, bowl; design/fishing/junk/lowpoly.md + junk-v2.png: each find wears a draped weed ribbon and a water drip).
  Route:   the project's proven prop route (tools/turbot_build.py): exec the shared helper fc_build.py for lin() and build plain
           bpy meshes, then export_scene.gltf GLB. NOTE: fc_build.py is read by ABSOLUTE path from the main game folder,
           ~/Documents/game/tools/fc_build.py (outside this worktree), so a build depends on that file being there.
  Shapes:  loft() bodies along X from (x, half width, half height, centre z) stations, fin() flat outlines (t=0: two-faced sheet),
           strip() column fins (barred tails), tube() arms/legs/barbels/eel/rod, eye() toy eyes, spots() hand-placed round
           markings (discs lying on a loft: puffer spots, perch gill/tail spots, mudskipper flecks). No random markings.
           Junk (rebuilt fix4 2026-12-10, chunky "toy clay" like fish.glb) builds everything from ring_mesh(): a list of
           counter-clockwise rings (ring(): s = u x t) joined into quads with outward winding + optional n-gon caps, then soften()
           (smooth + sharp-from-angle). lathe() = rings round Z (hollow cups/buckets/bowls/boot shaft/pants walk bottom -> out
           -> rim -> in), along_x() = rings along X from (x, half w, half h, centre z) stations (boot foot, sponge, comb spine),
           tube_rings() = rings along a path (sock, comb teeth, handles). paint(o, fn(centre, normal)) colours faces by position
           (bands, toe/heel, berry rims, dark insides via inside()). decals() = small n-gon patches lifted off the surface
           (sponge pores, pants leg openings, duck eyes); the boot's torn toe is the foot's last ring cut at a slant with every
           other point pulled back and the opening painted ink. strand() = the weed: a 3-sided crinkled tube with a blunt tip,
           (n-1)*6+4 tris; rim_strand() hangs one over a rim in an S wave. drip() = 6-tri drop (#9AD6F2).
           `icons` also writes tests/out/junk-models.png: per item the junk-v2.png design crop, our 300 px render and the 128 px
           icon size side by side (iterate on that sheet). Tris (fix4): boot 191, underpants 168, duck 202, sock 122, bucket 214,
           mug 174, bottle 96, sponge 94, comb 142, bowl 126.
  Colour:  per-face vertex colour (corner attribute 'Col' -> glTF COLOR_0, export_vertex_color='ACTIVE'); no UVs, no textures.
           The game (engine/rooms/fishing-look.js) swaps the material for clay('#fff', {vertexColors: true, bumpMap: null}).
  Checks:  tri budget per model (fish 150-400, rod <=150, bait <=120, stall <=800, junk = the lowpoly.md caps 96-220) and named anatomy (squid_arm_1..8 +
           squid_tentacle_L/R, 8 catfish barbels, crab 2 claws + 6 walking legs + 2 paddles); exits 1 and writes nothing on a fail.
  Axes:    Blender Z up; fish head +X; front of the stall / marker board = -Y (glTF/three +Z). Units = three.js world units,
           matching the old stand-ins (fish ~1.3 long, fish sign 0.70 tall, stall 1.2 x 0.6, rod 1.4 with the root at the grip middle).
  Gotchas: parent with o.parent + identity inverse (matrix_world is stale before a depsgraph update); recalc normals on closed
           meshes but never on two-faced sheets (wind those by signed area); the loft mirror list skips +-90; the crab is turned
           claws-first (-Y) for the fish book camera; in game the rod is lifted .06 to the fist and fishModel copies own geometry.
Sources: design/fishing/lowpoly.md (parts, budgets, hex colours, pivots), fish-style.md, lp-fish-sheet.png, lp-fish-parts.png,
lp-rods-bait-stall.png.
"""
import bpy, bmesh, math, sys, os
from math import sin, cos, radians, pi
from mathutils import Vector, Matrix, Euler

GAME = os.path.expanduser('~/Documents/game/')
exec(open(GAME + 'tools/fc_build.py').read())          # shared helper: lin() (hex -> linear), mat(), _smooth()
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'   # the worktree (tools/..)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

# ------------------------------------------------------------------ scene + material
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = bpy.context.scene.collection
VC = bpy.data.materials.new('FC_fish_vc'); VC.use_nodes = True
_nt = VC.node_tree; _b = next(n for n in _nt.nodes if n.type == 'BSDF_PRINCIPLED')
_ca = _nt.nodes.new('ShaderNodeVertexColor'); _ca.layer_name = 'Col'
_nt.links.new(_ca.outputs['Color'], _b.inputs['Base Color']); _b.inputs['Roughness'].default_value = .8

def srgb(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)

def mk(name, verts, faces, cols, parent=None, smooth=False, origin=None, recalc=True):
    """mesh object from verts/faces with one hex colour per face (corner colour attribute 'Col'); recalc = outward normals"""
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    if recalc:
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free(); me.update()
    ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    for p in me.polygons:
        c = srgb(cols[p.index] if isinstance(cols, (list, tuple)) else cols)
        for li in p.loop_indices: ca.data[li].color_srgb = c
    me.color_attributes.active_color = ca
    me.materials.append(VC)
    for p in me.polygons: p.use_smooth = smooth
    if smooth: me.set_sharp_from_angle(angle=radians(48))
    o = bpy.data.objects.new(name, me); COL.objects.link(o)
    if origin is not None:                      # move the pivot (fin bases, arm roots, the grip middle)
        o2 = Vector(origin); me.transform(Matrix.Translation(-o2)); o.location = o2
    if parent: setp(o, parent)
    return o

def setp(o, parent):
    """parent without moving: every root is built at the world origin unrotated, so the local transform = the world one
    (matrix_world is stale until a depsgraph update, so it must not be copied here)"""
    o.parent = parent; o.matrix_parent_inverse.identity()

def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None); e.empty_display_size = .05; e.location = loc; COL.objects.link(e)
    if parent: e.parent = parent
    return e

def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons) if o.type == 'MESH' else 0
def tree_tris(root): return tris(root) + sum(tree_tris(c) for c in root.children)

# ------------------------------------------------------------------ shape builders
def loft(name, st, angs, colfn, parent=None, smooth=True, origin=None, cap_back=True, cap_front=True):
    """body along X. st = [(x, w, h, zc)] rear -> front; w/h = half width (Y) / half height (Z); w=h=0 closes to a point.
    angs = cross-section angles (deg) for the +Y half from top 90 down to bottom -90; mirrored for the -Y half.
    colfn(x, a, i, side) -> hex, a = mid angle of the face folded to the +Y side (90 top, -90 belly), i = band index."""
    half = list(angs); full = half + [180 - a for a in reversed(half) if abs(a) != 90]
    N = len(full); V, F, C = [], [], []; rings = []
    for (x, w, h, zc) in st:
        if w == 0 and h == 0: rings.append([len(V)]); V.append((x, 0, zc)); continue
        r = []
        for a in full:
            r.append(len(V)); V.append((x, w * cos(radians(a)), zc + h * sin(radians(a))))
        rings.append(r)
    def fa(j):          # mid angle of segment j..j+1 folded to the +Y side, and which side it is on
        a0, a1 = radians(full[j]), radians(full[(j + 1) % N]); cs, sn = cos(a0) + cos(a1), sin(a0) + sin(a1)
        m = math.degrees(math.atan2(sn, cs)); side = 1 if cs >= -1e-9 else -1
        if side < 0: m = 180 - m if m > 0 else -180 - m
        return m, side
    for i in range(len(rings) - 1):
        A, B = rings[i], rings[i + 1]; xm = (st[i][0] + st[i + 1][0]) / 2
        for j in range(N):
            a, side = fa(j)
            if len(A) == 1:   F.append((A[0], B[(j + 1) % N], B[j]))
            elif len(B) == 1: F.append((A[j], A[(j + 1) % N], B[0]))
            else:             F.append((A[j], A[(j + 1) % N], B[(j + 1) % N], B[j]))
            C.append(colfn(xm, a, i, side))
    if cap_back and len(rings[0]) > 1:
        c = len(V); x, w, h, zc = st[0]; V.append((x - .004, 0, zc)); A = rings[0]
        for j in range(N): F.append((A[(j + 1) % N], A[j], c)); C.append(colfn(x, fa(j)[0], -1, fa(j)[1]))
    if cap_front and len(rings[-1]) > 1:
        c = len(V); x, w, h, zc = st[-1]; V.append((x + min(w, h) * .45, 0, zc)); A = rings[-1]
        for j in range(N): F.append((A[j], A[(j + 1) % N], c)); C.append(colfn(x, fa(j)[0], len(st), fa(j)[1]))
    return mk(name, V, F, C, parent, smooth, origin)

def fin(name, pts, col, t=.02, M=None, parent=None, origin=None, cols=None):
    """flat fin from 2D outline pts (u, v) in the X-Z plane (median fins at y=0); M places it (pectorals, pelvics).
    t = thickness (0: a double-faced sheet with no edge faces)."""
    M = M or Matrix.Identity(4); n = len(pts); V = []
    for s in ((t / 2, -t / 2) if t else (0, 0)):
        for (u, v) in pts: V.append(M @ Vector((u, s, v)))
    area = sum(pts[k][0] * pts[(k + 1) % n][1] - pts[(k + 1) % n][0] * pts[k][1] for k in range(n))
    ccw = list(range(n)) if area > 0 else list(range(n - 1, -1, -1))     # counter-clockwise in (u, v) = normal toward -Y
    F = [tuple(reversed(ccw)), tuple(n + k for k in ccw)]                  # +Y sheet faces +Y, -Y sheet faces -Y
    if t:
        for k in range(n): F.append((k, (k + 1) % n, n + (k + 1) % n, n + k))
    return mk(name, V, F, cols or col, parent, False, origin if origin is not None else (M @ Vector((pts[0][0], 0, pts[0][1]))), recalc=bool(t))

def strip(name, cols_uv, colors, t=.02, M=None, parent=None, origin=None):
    """fin made of columns (u, v_bottom, v_top) so each band between columns can take its own colour (barred tail)"""
    M = M or Matrix.Identity(4); k = len(cols_uv); V = []
    for s in (t / 2, -t / 2):
        for (u, b, tp) in cols_uv: V.append(M @ Vector((u, s, b))); V.append(M @ Vector((u, s, tp)))
    o2 = 2 * k; F, C = [], []
    for i in range(k - 1):
        b0, t0, b1, t1 = 2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 3
        F.append((b0, b1, t1, t0)); F.append((o2 + b0, o2 + t0, o2 + t1, o2 + b1))
        F.append((t0, t1, o2 + t1, o2 + t0)); F.append((b0, o2 + b0, o2 + b1, b1))
        C += [colors[i]] * 4
    F.append((0, 1, o2 + 1, o2 + 0)); F.append((2 * k - 2, o2 + 2 * k - 2, o2 + 2 * k - 1, 2 * k - 1)); C += [colors[0], colors[-1]]
    F = [tuple(reversed(f)) for f in F]
    return mk(name, V, F, C, parent, False, origin if origin is not None else (M @ Vector((cols_uv[0][0], 0, (cols_uv[0][1] + cols_uv[0][2]) / 2))))

def tube(name, path, radii, sides, colfn, parent=None, smooth=True, ref=(0, 0, 1), cap0=False, phase=0.0, origin=None):
    """tube along a path of points; radii = r or (r_side, r_up) per point; last radius 0 = pointed tip.
    colfn(i, a, side) -> hex (a = section angle of the face, 90 = 'up' side)"""
    P = [Vector(p) for p in path]; V, F, C = [], [], []; rings = []
    for i, p in enumerate(P):
        tng = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); R = Vector(ref)
        if abs(tng.dot(R)) > .92: R = Vector((1, 0, 0)) if abs(tng.x) < .9 else Vector((0, 1, 0))
        u = (R - tng * R.dot(tng)).normalized(); s = tng.cross(u)
        r = radii[i]; rx, ry = (r, r) if not isinstance(r, (tuple, list)) else r
        if rx == 0 and ry == 0: rings.append([len(V)]); V.append(tuple(p)); continue
        ring = []
        for j in range(sides):
            a = 2 * pi * j / sides + phase; ring.append(len(V)); V.append(tuple(p + s * rx * cos(a) + u * ry * sin(a)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        A, B = rings[i], rings[i + 1]
        for j in range(sides):
            am = math.degrees(2 * pi * (j + .5) / sides + phase)
            if len(B) == 1: F.append((A[j], A[(j + 1) % sides], B[0]))
            elif len(A) == 1: F.append((A[0], B[(j + 1) % sides], B[j]))
            else: F.append((A[j], A[(j + 1) % sides], B[(j + 1) % sides], B[j]))
            C.append(colfn(i, ((am + 180) % 360) - 180, 1))
    if cap0 and len(rings[0]) > 1:
        F.append(tuple(reversed(rings[0]))); C.append(colfn(0, 0, 0))
    return mk(name, V, F, C, parent, smooth, origin if origin is not None else path[0])

def flip(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.reverse_faces(bm, faces=bm.faces[:]); bm.to_mesh(o.data); bm.free(); o.data.update()

def eye(name, c, n, r, parent=None, white='#FFF6E8', pupil='#3A1F08', seg=8, hl=True):
    """a toy eye: a white ring sitting on the skin and a dark domed pupil with one light facet (the highlight)"""
    c, n = Vector(c), Vector(n).normalized(); up = Vector((0, 0, 1)) if abs(n.z) < .9 else Vector((1, 0, 0))
    a1 = (up - n * up.dot(n)).normalized(); a2 = n.cross(a1); V, F, C = [], [], []
    for j in range(seg):
        a = 2 * pi * j / seg; V.append(tuple(c - n * r * .25 + (a1 * cos(a) + a2 * sin(a)) * r))
    for j in range(seg):
        a = 2 * pi * j / seg; V.append(tuple(c + n * r * .38 + (a1 * cos(a) + a2 * sin(a)) * r * .62))
    V.append(tuple(c + n * r * .62))
    for j in range(seg):
        F.append((j, (j + 1) % seg, seg + (j + 1) % seg, seg + j)); C.append(white)
    for j in range(seg):
        F.append((seg + j, seg + (j + 1) % seg, 2 * seg)); C.append(white if (hl and j == 1) else pupil)
    o = mk(name, V, F, C, parent, False, tuple(c), recalc=False); fix_out(o, n); return o

def fix_out(o, n):
    me = o.data; p = me.polygons[-1]
    if p.normal.dot(n) < 0: flip(o)

def surf(st, x, a):
    """point and outward normal on an elliptical loft at x, section angle a (deg, +Y side)"""
    for i in range(len(st) - 1):
        if st[i][0] <= x <= st[i + 1][0]:
            k = (x - st[i][0]) / (st[i + 1][0] - st[i][0]); w = st[i][1] + k * (st[i + 1][1] - st[i][1])
            h = st[i][2] + k * (st[i + 1][2] - st[i][2]); zc = st[i][3] + k * (st[i + 1][3] - st[i][3]); break
    ca, sa = cos(radians(a)), sin(radians(a))
    p = Vector((x, w * ca, zc + h * sa)); n = Vector((0, ca / max(w, 1e-3), sa / max(h, 1e-3))).normalized(); return p, n

def at(x, y, z, rx=0, ry=0, rz=0, sx=1, sy=1, sz=1):
    return Matrix.Translation((x, y, z)) @ Euler((radians(rx), radians(ry), radians(rz)), 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((sx, sy, sz, 1))

def pair(fn):
    """build a left/right pair: fn(side) with side = +1 (+Y) / -1"""
    return [fn(1), fn(-1)]

def eyes(prefix, st, x, a, r, root, **kw):
    out = []
    for s in (1, -1):
        p, n = surf(st, x, a); p.y *= s; n.y *= s; out.append(eye('%s_eye_%s' % (prefix, 'L' if s > 0 else 'R'), p + n * r * .05, n, r, root, **kw))
    return out

def side_fin(name, pts, col, x, y, z, yaw, tilt, root, t=.016):
    """paired fin: outline in its own (u along body, v down/out) plane, swung out from the side by yaw and tilted by tilt"""
    out = []
    for s in (1, -1):
        M = at(x, s * y, z, rx=s * tilt, rz=-s * yaw)
        out.append(fin('%s_%s' % (name, 'L' if s > 0 else 'R'), pts, col, t, M, root))
    return out

def spots(name, st, items, parent, seg=5, lift=.006):
    """hand-placed markings lying on a loft: items = [(x, a, side, r, colour)], side +1 (+Y) / -1; one mesh, seg-gon fans.
    r = radius, or (r_up, r_along, tilt_deg) for a leaning oval blotch"""
    V, F, C = [], [], []
    for (x, a, side, r, col) in items:
        p, n = surf(st, x, a); p.y *= side; n.y *= side
        up = Vector((0, 0, 1)) if abs(n.z) < .9 else Vector((1, 0, 0)); a1 = (up - n * up.dot(n)).normalized(); a2 = n.cross(a1)
        ru, rv, tl = r if isinstance(r, tuple) else (r, r, 0)
        if tl: q = Matrix.Rotation(radians(tl * side), 3, n); a1, a2 = q @ a1, q @ a2
        c = len(V); V.append(tuple(p + n * (lift + min(ru, rv) * .12)))
        for k in range(seg):
            t = 2 * pi * k / seg; V.append(tuple(p + n * lift + a1 * cos(t) * ru + a2 * sin(t) * rv))
        for k in range(seg): F.append((c, c + 1 + k, c + 1 + (k + 1) % seg)); C.append(col)     # a1 x a2 = n: faces point out
    return mk(name, V, F, C, parent, False, (0, 0, 0), recalc=False)

def skin(name, st, items, parent, nu=3, nv=3, lift=.006):
    """markings that follow the body: items = [(x0, x1, lo, hi, colour)], lo/hi = section angle (number or fn(x)), painted on both sides"""
    V, F, C = [], [], []
    f_ = lambda v, x: v(x) if callable(v) else v
    for (x0, x1, lo, hi, col) in items:
        for side in (1, -1):
            b = len(V)
            for i in range(nu + 1):
                x = x0 + (x1 - x0) * i / nu; l, h = f_(lo, x), f_(hi, x)
                for j in range(nv + 1):
                    p, n = surf(st, x, l + (h - l) * j / nv); p.y *= side; n.y *= side; V.append(tuple(p + n * lift))
            for i in range(nu):
                for j in range(nv):
                    q = (b + i * (nv + 1) + j, b + (i + 1) * (nv + 1) + j, b + (i + 1) * (nv + 1) + j + 1, b + i * (nv + 1) + j + 1)
                    q = q if side < 0 else q[::-1]; F.append((q[0], q[1], q[2])); F.append((q[0], q[2], q[3])); C += [col, col]
    return mk(name, V, F, C, parent, False, (0, 0, 0), recalc=False)

# ------------------------------------------------------------------ the twelve animals
FISH = {}
def fish_root(fid, hold):
    r = empty(fid); FISH[fid] = r; empty(fid + '_hold', hold, r); return r

def mouth_paint(base, mouth='#6B4A3A'):
    """paint a small mouth: the lower front faces of the last band"""
    return lambda x, a, i, side, last: mouth if (last and -40 < a < -8) else base

def build_mackerel():
    R = fish_root('mackerel', (-.43, 0, 0))
    st = [(-.46, .035, .05, 0), (-.36, .06, .09, 0), (-.2, .1, .15, .005), (0, .12, .185, .01), (.18, .118, .18, .01), (.32, .095, .15, 0), (.42, .06, .1, -.01), (.5, 0, 0, -.02)]
    angs = [90, 70, 57, 47, 28, -10, -50, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -45 < a < -5: return '#7A5A48'
        if a > 76: return '#294D63'
        if a > 60: return '#59746C'
        if a > 51: return '#294D63'          # the narrow upper-back stripe
        if a > 37: return '#59746C' if x < .3 else '#6E8780'
        return '#D0CFBF' if a > -40 else '#E2E0D3'
    loft('mackerel_body', st, angs, col, R)
    O = '#A98847'
    fin('mackerel_tail', [(-.44, .03), (-.6, .2), (-.67, .2), (-.56, 0), (-.67, -.2), (-.6, -.2), (-.44, -.03)], O, .022, parent=R)
    fin('mackerel_dorsal1', [(.08, .16), (-.1, .16), (-.03, .33)], O, .02, parent=R)
    fin('mackerel_dorsal2', [(-.13, .13), (-.23, .11), (-.2, .23)], O, .018, parent=R)
    fin('mackerel_anal', [(-.12, -.13), (-.22, -.1), (-.2, -.22)], O, .018, parent=R)
    fin('mackerel_finlets_top', [(-.25, .085), (-.27, .13), (-.3, .075), (-.32, .115), (-.35, .06), (-.37, .1), (-.4, .05), (-.42, .045)], O, 0, parent=R)
    fin('mackerel_finlets_bottom', [(-.25, -.085), (-.27, -.13), (-.3, -.075), (-.32, -.115), (-.35, -.06), (-.37, -.1), (-.4, -.05), (-.42, -.045)], O, 0, parent=R)
    side_fin('mackerel_pectoral', [(0, .03), (0, -.02), (-.17, -.04)], O, .24, .1, -.02, 22, 10, R)
    side_fin('mackerel_pelvic', [(0, 0), (0, -.02), (-.1, -.07)], O, .14, .07, -.15, 18, 25, R)
    eyes('mackerel', st, .36, 22, .048, R)

def build_puffer():
    R = fish_root('puffer', (-.3, 0, 0))
    st = [(-.3, .05, .06, 0), (-.25, .16, .17, 0), (-.13, .26, .27, 0), (.02, .29, .3, 0), (.15, .27, .28, 0), (.26, .2, .2, 0), (.32, .1, .1, 0)]
    angs = [90, 54, 18, -18, -54, -90]
    loft('puffer_body', st, angs, lambda x, a, i, side: '#F1D6A4' if a < -24 else '#947235', R)
    # a few round dark brown spots over the back and upper flank (pale ivory belly below)
    D = '#5E4320'; sp = [(-.06, 90, 1, .065, D), (.12, 84, 1, .055, D)]
    for s in (1, -1): sp += [(-.17, 48, s, .055, D), (.0, 44, s, .065, D), (.16, 40, s, .05, D), (-.07, 8, s, .045, D)]
    spots('puffer_spots', st, sp, R)
    # beak: a short ivory snout with a darker seam line
    loft('puffer_beak', [(.3, .075, .07, -.03), (.36, .06, .055, -.03), (.385, .03, .028, -.03)], [90, 30, -30, -90],
         lambda x, a, i, side: '#7A5A3A' if (i == 1 and -20 < a < 20) else '#F1D6A4', R, cap_back=False)
    # one batch of short spines: three-sided cones over the skin, ivory on the belly, ochre above
    V, F, C = [], [], []
    spines = [(x + (.05 if k % 2 else 0), a, s) for x in (-.13, .07) for k, a in enumerate((-62, -28, 6, 64)) for s in (1, -1)]
    for (x, a, s) in spines:
        p, n = surf(st, x, a); p.y *= s; n.y *= s
        up = Vector((0, 0, 1)) if abs(n.z) < .9 else Vector((1, 0, 0)); a1 = (up - n * up.dot(n)).normalized(); a2 = n.cross(a1)
        b = len(V); r = .022
        for k in range(3): ang = 2 * pi * k / 3; V.append(tuple(p - n * .01 + (a1 * cos(ang) + a2 * sin(ang)) * r))
        V.append(tuple(p + n * .05)); c = '#F1D6A4' if a < -24 else '#D8B878'
        for k in range(3): F.append((b + k, b + (k + 1) % 3, b + 3)); C.append(c)
    mk('puffer_spines', V, F, C, R, False, (0, 0, 0), recalc=False)     # outward by construction (a1, a2 right-handed around n)
    G = '#D89D3B'
    side_fin('puffer_pectoral', [(0, .06), (-.06, .11), (-.13, .04), (-.12, -.06), (0, -.05)], G, .1, .26, -.02, 55, 0, R, .018)
    fin('puffer_dorsal', [(-.16, .22), (-.25, .14), (-.33, .22), (-.29, .29)], G, .02, parent=R)
    fin('puffer_anal', [(-.16, -.22), (-.25, -.14), (-.33, -.22), (-.29, -.29)], G, .02, parent=R)
    fin('puffer_tail', [(-.28, .04), (-.38, .13), (-.46, .07), (-.46, -.07), (-.38, -.13), (-.28, -.04)], G, .022, parent=R)
    eyes('puffer', st, .2, 36, .075, R)

def build_squid():
    # head forward +X with the arms in front of it; the mantle behind, pointed rear with two triangular fins
    R = fish_root('squid', (-.3, 0, 0))
    st = [(-.58, 0, 0, 0), (-.48, .06, .06, 0), (-.32, .1, .1, 0), (-.1, .13, .13, 0), (.06, .13, .125, 0), (.1, .115, .11, 0)]
    # rose back (the dark chromatophore side), salmon flanks, pale peach belly
    loft('squid_mantle', st, [90, 45, 0, -45, -90], lambda x, a, i, side: '#F2BA8D' if a < -40 else ('#B85A48' if a > 40 else '#DE825F'), R)
    # two big triangular fins at the pointed rear, raised 35 deg above flat so they read from the side and three-quarter view
    for s, nm in ((1, 'L'), (-1, 'R')):
        fin('squid_fin_' + nm, [(-.62, 0), (-.2, 0), (-.46, .22)], '#C96A52', .02, at(0, s * .06, .01, rx=-s * 55), R)
    sth = [(.1, .09, .085, 0), (.16, .1, .095, 0), (.23, .09, .085, 0), (.28, .055, .055, 0)]
    loft('squid_head', sth, [90, 30, -30, -90], lambda x, a, i, side: '#F2BA8D' if a < -40 else '#DE825F', R, cap_back=False)
    eyes('squid', sth, .18, 20, .055, R)
    # eight short arms in two rows of four around the mouth, curling forward-down; suckers = pale faces on the inner side
    for k in range(8):
        th = radians(-90 + 45 * k + 22.5); y0, z0 = .045 * cos(th), .04 * sin(th)
        d = Vector((1, .55 * cos(th), .35 * sin(th) - .15)).normalized(); p0 = Vector((.27, y0, z0))
        pth = [p0, p0 + d * .08, p0 + d * .15 + Vector((0, 0, -.03)), p0 + d * .2 + Vector((-.01, 0, -.07))]
        tube('squid_arm_%d' % (k + 1), [tuple(p) for p in pth], [.024, .019, .013, 0], 3,
             lambda i, a, s: '#F2BA8D' if (i in (1, 2) and -135 < a < -45) else ('#DE825F' if i == 0 else '#E08F70'), R)
    # two long feeding tentacles with sucker-dotted clubs, reaching forward and up
    for s, nm in ((1, 'L'), (-1, 'R')):
        p0 = Vector((.27, s * .02, .03))
        pth = [p0, p0 + Vector((.13, s * .05, .06)), p0 + Vector((.26, s * .1, .14)), p0 + Vector((.34, s * .13, .21)), p0 + Vector((.41, s * .15, .27)), p0 + Vector((.47, s * .15, .31))]
        tube('squid_tentacle_' + nm, [tuple(p) for p in pth], [.015, .012, .012, .034, .03, 0], 4,
             lambda i, a, s2: ('#F2BA8D' if (i >= 3 and (i + int((a + 180) // 90)) % 2 == 0) else '#E08F70'), R)

def build_barb():
    R = fish_root('barb', (-.4, 0, 0))
    st = [(-.42, .03, .06, 0), (-.32, .055, .12, 0), (-.16, .085, .23, .01), (0, .1, .27, .02), (.16, .095, .24, .01), (.3, .075, .16, 0), (.4, .05, .085, -.01), (.46, 0, 0, -.02)]
    angs = [90, 66, 46, 26, 0, -30, -60, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -40 < a < -5: return '#8C6A58'
        if a > 66: return '#868B74'
        if a > 46: return '#A9AC9C'
        if a > 26: return '#EEF0EA'                       # the silver shine band
        if i in (2, 4) and a > -30: return '#B9BBB2'      # sparse darker scale edges
        return '#C9CAC2'
    loft('barb_body', st, angs, col, R)
    G, Y = '#77797D', '#B9A05F'
    fin('barb_tail', [(-.4, .04), (-.58, .24), (-.65, .22), (-.53, 0), (-.65, -.22), (-.58, -.24), (-.4, -.04)], G, .022, parent=R)
    fin('barb_dorsal', [(.06, .26), (-.14, .23), (-.06, .5)], G, .02, parent=R)
    fin('barb_anal', [(-.14, -.2), (-.28, -.12), (-.26, -.3)], Y, .018, parent=R)
    side_fin('barb_pectoral', [(0, .02), (0, -.02), (-.15, -.06)], G, .3, .07, -.07, 22, 12, R)
    side_fin('barb_pelvic', [(0, 0), (0, -.02), (-.1, -.1)], Y, .05, .06, -.24, 16, 25, R)
    eyes('barb', st, .32, 22, .05, R)

def build_perch():
    R = fish_root('perch', (-.38, 0, 0))
    st = [(-.4, .035, .07, 0), (-.3, .07, .14, 0), (-.12, .1, .21, .01), (.06, .11, .22, .01), (.22, .1, .18, 0), (.34, .075, .11, -.01), (.42, 0, 0, -.03)]
    angs = [90, 60, 30, 0, -35, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -40 < a < -5: return '#6E5A48'
        if a > 58: return '#64755D'
        if a < -40: return '#C2CABB'
        return '#8D9C89' if i in (1, 3) else '#A6B2A2'          # two soft vertical bars on the greenish-silver flank
    loft('perch_body', st, angs, col, R)
    # the climbing perch's dark spot just behind the gill cover, and a smaller one at the tail base
    spots('perch_spots', st, [(.13, 14, s, .042, '#3F4B3C') for s in (1, -1)] + [(-.33, 6, s, .03, '#4A5747') for s in (1, -1)], R, seg=6)
    D, T = '#52624F', '#685B4D'
    # serrated gill edge: a toothed plate on each cheek
    for s, nm in ((1, 'L'), (-1, 'R')):
        pts = [(0, .12), (.012, .07), (-.02, .05), (.012, .01), (-.02, -.03), (.012, -.06), (-.02, -.09), (0, -.12), (.03, -.1), (.04, .1)]
        fin('perch_gill_' + nm, pts, D, 0, at(.2, s * .103, 0, rz=s * 12), R)
    top = [(.22, .17)]
    for k in range(9):
        x = .17 - k * .055; top += [(x, .34 - k * .006), (x - .027, .23)]
    top += [(-.33, .25), (-.37, .11)]
    fin('perch_dorsal', top, D, 0, parent=R)
    fin('perch_anal', [(-.06, -.2), (-.12, -.3), (-.3, -.24), (-.33, -.12)], D, .018, parent=R)
    fin('perch_tail', [(-.38, .05), (-.48, .14), (-.57, .1), (-.6, 0), (-.57, -.1), (-.48, -.14), (-.38, -.05)], T, .022, parent=R)
    side_fin('perch_pectoral', [(0, .03), (0, -.03), (-.12, -.06), (-.13, 0)], T, .2, .085, -.04, 25, 10, R)
    side_fin('perch_pelvic', [(0, 0), (0, -.02), (-.09, -.09)], D, .12, .06, -.19, 15, 25, R)
    eyes('perch', st, .3, 24, .048, R)

def build_catfish():
    R = fish_root('catfish', (-.48, 0, 0))
    st = [(-.5, .04, .06, 0), (-.34, .075, .11, 0), (-.12, .1, .13, 0), (.1, .12, .125, -.01), (.28, .145, .1, -.02), (.42, .125, .07, -.03), (.5, .08, .045, -.035)]
    angs = [90, 55, 20, -15, -50, -90]
    def col(x, a, i, side):
        if i == len(st) - 1 and -50 < a < -5: return '#3E342E'
        if a < -30: return '#B6A18A'
        if a < -12: return '#8A7A6A'
        return '#594F48' if (i % 2 or a > 50) else '#5F554D'
    loft('catfish_body', st, angs, col, R)
    B = '#4E4540'
    fin('catfish_dorsal', [(.08, .12), (-.46, .055), (-.47, .12), (-.3, .16), (.02, .17)], B, .016, parent=R)
    fin('catfish_anal', [(-.04, -.1), (-.46, -.055), (-.47, -.12), (-.3, -.15), (-.06, -.14)], B, .016, parent=R)
    fin('catfish_tail', [(-.5, .03), (-.56, .1), (-.66, .09), (-.71, 0), (-.66, -.09), (-.56, -.1), (-.5, -.03)], B, .02, parent=R)
    side_fin('catfish_pectoral', [(0, .015), (0, -.015), (-.09, -.04)], B, .28, .13, -.08, 35, 25, R)
    side_fin('catfish_pelvic', [(0, 0), (0, -.015), (-.07, -.05)], B, -.02, .08, -.12, 25, 30, R)
    eyes('catfish', st, .36, 38, .036, R)
    # four pairs of tapered barbels: nasal and maxillary on top, two chin pairs below
    BC = '#CCAB80'
    spec = [('nasal', (.47, .05, .02), (.58, .14, .12), (.64, .2, .07)),
            ('maxillary', (.5, .07, -.02), (.62, .22, -.02), (.66, .33, -.1)),
            ('chin1', (.49, .03, -.06), (.6, .08, -.14), (.64, .13, -.22)),
            ('chin2', (.47, .06, -.06), (.55, .16, -.13), (.57, .24, -.2))]
    for nm, p0, p1, p2 in spec:
        for s, sd in ((1, 'L'), (-1, 'R')):
            P = [(p0[0], s * p0[1], p0[2]), (p1[0], s * p1[1], p1[2]), (p2[0], s * p2[1], p2[2])]
            tube('catfish_barbel_%s_%s' % (nm, sd), P, [.012, .007, 0], 3, lambda i, a, s2: BC, R, smooth=False)

def build_tilapia():
    R = fish_root('tilapia', (-.4, 0, 0))
    st = [(-.42, .035, .07, 0), (-.32, .06, .16, 0), (-.18, .09, .25, .01), (-.02, .105, .28, .02), (.14, .1, .26, .01), (.28, .08, .19, 0), (.38, .055, .11, -.02), (.45, 0, 0, -.04)]
    angs = [90, 60, 30, 0, -35, -65, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -45 < a < -5: return '#7A5A58'
        if a < -50: return '#D2C5AF'
        if a < -20: return '#ADB0A9'
        return '#5E6469' if (i % 2 == 1 and i < 6) else '#737A80'   # faint vertical body bars
    loft('tilapia_body', st, angs, col, R)
    F_ = '#8E8899'
    # continuous dorsal: spiny front, soft pointed rear lobe
    top = [(.24, .2)]
    for k in range(7): x = .2 - k * .06; top += [(x, .36 - k * .004), (x - .03, .29)]
    top += [(-.25, .33), (-.36, .24), (-.38, .14)]
    fin('tilapia_dorsal', top, F_, 0, parent=R)
    fin('tilapia_anal', [(-.1, -.23), (-.22, -.33), (-.36, -.2), (-.36, -.12)], F_, .018, parent=R)
    cols = [(-.4, -.06, .06), (-.46, -.13, .13), (-.52, -.17, .17), (-.58, -.17, .17), (-.63, -.13, .13), (-.66, -.06, .06)]
    strip('tilapia_tail', cols, ['#9A9DA0', '#51504D', '#9A9DA0', '#51504D', '#9A9DA0'], .022, parent=R)
    side_fin('tilapia_pectoral', [(0, .03), (0, -.03), (-.16, -.04), (-.14, .01)], F_, .22, .085, -.04, 22, 10, R)
    side_fin('tilapia_pelvic', [(0, 0), (0, -.02), (-.1, -.12)], F_, .1, .06, -.25, 14, 25, R)
    eyes('tilapia', st, .32, 24, .05, R)

def build_snakehead():
    R = fish_root('snakehead', (-.5, 0, 0))
    st = [(-.52, .045, .065, 0), (-.4, .075, .095, 0), (-.28, .095, .115, 0), (-.16, .105, .12, 0), (-.04, .11, .125, 0), (.08, .112, .122, 0),
          (.2, .113, .115, -.005), (.32, .112, .1, -.01), (.44, .095, .07, -.02), (.53, .06, .04, -.03), (.56, 0, 0, -.035)]
    angs = [90, 50, 10, -30, -65, -90]             # face rows (folded): 70 back, 30 upper flank, -10 mid, -48 / -78 belly
    def col(x, a, i, side):
        if i == len(st) - 2 and -45 < a < -5: return '#4E3420'
        if a < -40: return '#C7A36C'
        if i >= 7 and -20 < a < 0: return '#624228'          # head: the dark stripe from jaw toward the gill
        return '#7A5B36' if a > 60 else '#8C6940'
    loft('snakehead_body', st, angs, col, R)
    # four big dark blotch bands along each flank, leaning back from the spine like the chevrons of a striped snakehead
    spots('snakehead_blotches', st, [(x, 18, s, (.085, .045, 28), '#4E3522') for x in (-.36, -.16, .04, .22) for s in (1, -1)], R, seg=6)
    B = '#7B492B'
    fin('snakehead_dorsal', [(.22, .11), (-.5, .05), (-.5, .12), (-.3, .19), (.16, .17)], B, .016, parent=R)
    fin('snakehead_anal', [(-.02, -.11), (-.5, -.05), (-.5, -.12), (-.3, -.17), (-.04, -.15)], B, .016, parent=R)
    fin('snakehead_tail', [(-.5, .04), (-.56, .13), (-.66, .14), (-.73, 0), (-.66, -.14), (-.56, -.13), (-.5, -.04)], B, .02, parent=R)
    side_fin('snakehead_pectoral', [(0, .03), (0, -.03), (-.12, -.05), (-.13, .01)], B, .28, .1, -.05, 24, 10, R)
    side_fin('snakehead_pelvic', [(0, 0), (0, -.02), (-.08, -.06)], B, .12, .06, -.12, 18, 25, R)
    eyes('snakehead', st, .43, 30, .04, R)

def build_eel():
    # one long tapered body in a soft S, nearly finless: only a thin fold on the last part of the tail
    pth, rad = [], []
    N = 15
    for k in range(N):
        t = k / (N - 1); x = -.85 + 1.62 * t; z = .1 * sin(t * 2 * pi * 1.0 + .6) * (1 - .3 * t)
        pth.append((x, 0, z))
        r = .075 if t > .25 else .015 + .06 * (t / .25)
        if t > .88: r = .075 - (t - .88) / .12 * .035
        rad.append((r * .85, r))
    pth.append((.79, 0, pth[-1][2] - .01)); rad.append(0)
    R = fish_root('eel', (pth[3][0], 0, pth[3][2]))
    def col(i, a, s):
        if i == N - 1 and -150 < a < -30: return '#5A3E22'
        if -150 < a < -30: return '#A98147'
        return '#6A4B2B' if (i * 7 + int(a)) % 5 == 0 else '#775731'
    tube('eel_body', pth, rad, 6, col, R, phase=pi / 6, cap0=True)
    # cap the tail tip: the first ring is tiny; the fold runs along the last third
    tz = [p[2] for p in pth]
    up = lambda i: rad[i][1] + .03
    fold = [(pth[0][0] - .03, tz[0]), (pth[1][0], tz[1] + up(1)), (pth[3][0], tz[3] + up(3)), (pth[5][0], tz[5] + rad[5][1] * .7),
            (pth[5][0], tz[5] - rad[5][1] * .7), (pth[3][0], tz[3] - up(3)), (pth[1][0], tz[1] - up(1))]
    fin('eel_fold', fold, '#6A4B2B', 0, parent=R)
    p = Vector(pth[-3]); rx, ry = rad[-3]
    for s, nm in ((1, 'L'), (-1, 'R')):
        eye('eel_eye_' + nm, p + Vector((0, s * rx * .8, ry * .55)), (.15, s * .8, .6), .03, R)

def build_mullet():
    R = fish_root('mullet', (-.42, 0, 0))
    st = [(-.44, .035, .055, 0), (-.32, .065, .1, 0), (-.14, .1, .15, 0), (.06, .115, .16, 0), (.24, .11, .145, -.005), (.38, .09, .11, -.01), (.45, .065, .07, -.02), (.49, .035, .035, -.025)]
    angs = [90, 62, 40, 30, 18, 8, -25, -60, -90]
    def col(x, a, i, side):
        if i == len(st) - 1 and -45 < a < -5: return '#5E5452'
        if a > 62: return '#747B80'
        if 30 < a <= 40 or 8 < a <= 18: return '#858A8D'      # faint flank stripes
        if a < -42: return '#D7C6AC'
        return '#B9BAB6'
    loft('mullet_body', st, angs, col, R)
    G = '#8C9196'
    fin('mullet_tail', [(-.42, .03), (-.58, .19), (-.64, .18), (-.54, 0), (-.64, -.18), (-.58, -.19), (-.42, -.03)], G, .022, parent=R)
    fin('mullet_dorsal1', [(.1, .15), (-.02, .15), (.03, .27)], G, .018, parent=R)
    fin('mullet_dorsal2', [(-.2, .12), (-.3, .09), (-.27, .2)], G, .018, parent=R)
    fin('mullet_anal', [(-.18, -.12), (-.3, -.09), (-.28, -.19)], G, .018, parent=R)
    side_fin('mullet_pectoral', [(0, .025), (0, -.02), (-.15, .02)], G, .27, .1, .05, 20, 0, R)
    side_fin('mullet_pelvic', [(0, 0), (0, -.02), (-.1, -.07)], G, .06, .07, -.14, 16, 25, R)
    eyes('mullet', st, .38, 25, .046, R)

def build_mudskipper():
    R = fish_root('mudskipper', (-.4, 0, 0))
    st = [(-.42, .035, .045, .02), (-.3, .06, .075, .02), (-.12, .095, .11, .03), (.06, .12, .13, .03), (.22, .125, .13, .03), (.34, .1, .1, .02), (.42, .065, .06, 0), (.45, 0, 0, -.01)]
    angs = [90, 55, 25, 0, -35, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -45 < a < -5: return '#5A4A3A'
        return '#BA9B70' if a < -30 else '#736451'
    loft('mudskipper_body', st, angs, col, R)
    # small pale blue flecks scattered along the upper flank, five a side
    fl = []
    for s in (1, -1): fl += [(x, a, s, .018, '#91B9BD') for (x, a) in ((-.25, 40), (-.12, 18), (0, 46), (.1, 12), (.2, 38))]
    spots('mudskipper_flecks', st, fl, R, seg=4, lift=.004)
    FB = '#7B6446'
    # goggle eyes: two raised turrets on top of the head, close together
    for s, nm in ((1, 'L'), (-1, 'R')):
        tube('mudskipper_eyestalk_' + nm, [(.3, s * .045, .12), (.31, s * .055, .19)], [.035, .032], 6, lambda i, a, s2: '#736451', R, cap0=False)
        eye('mudskipper_eye_' + nm, (.315, s * .06, .2), (.25, s * .55, .8), .055, R)
    # arm-like pectoral fins: a fleshy base and a ray fan planted down and forward
    for s, nm in ((1, 'L'), (-1, 'R')):
        tube('mudskipper_arm_' + nm, [(.16, s * .1, -.05), (.17, s * .17, -.1)], [.032, .028], 5, lambda i, a, s2: '#8A7356', R)
        M = at(.17, s * .18, -.11, rx=s * 35, rz=0)
        fin('mudskipper_pectoral_' + nm, [(.06, 0), (.09, -.08), (.03, -.14), (-.05, -.15), (-.11, -.1), (-.08, 0)], FB, .018, M, R)
    fin('mudskipper_dorsal1', [(.08, .12), (-.06, .13), (-.04, .3), (.03, .29)], FB, .016, parent=R)
    fin('mudskipper_dorsal2', [(-.1, .12), (-.38, .07), (-.36, .14), (-.14, .2)], FB, .016, parent=R)
    fin('mudskipper_anal', [(-.12, -.08), (-.36, -.03), (-.35, -.1), (-.16, -.13)], FB, .016, parent=R)
    side_fin('mudskipper_pelvic', [(0, 0), (0, -.02), (-.07, -.06)], FB, .02, .05, -.09, 10, 30, R)
    fin('mudskipper_tail', [(-.41, .04), (-.5, .12), (-.59, .1), (-.62, .02), (-.59, -.07), (-.5, -.09), (-.41, -.01)], FB, .02, parent=R)

def build_mudcrab():
    # eyes forward +X, legs out to the sides; shell = toothed rim, raised top, flat umber underside
    R = fish_root('mudcrab', (-.27, 0, .05))
    N = 16; V, F, C = [], [], []; rx, ry = .3, .44
    outer = []
    for j in range(N):
        a = 2 * pi * j / N; front = cos(a) > -.3
        tooth = 1.16 if (front and j % 2 == 1) else 1.0                      # short triangular teeth along the front-side margins
        outer.append(len(V)); V.append((rx * cos(a) * tooth + .02, ry * sin(a) * tooth, .05))
    inner = []
    for j in range(N):
        a = 2 * pi * j / N + pi / N; inner.append(len(V)); V.append((.66 * rx * cos(a) + .01, .68 * ry * sin(a), .14))
    top = len(V); V.append((0, 0, .17))
    under = []
    for j in range(N):
        a = 2 * pi * j / N; under.append(len(V)); V.append((.8 * rx * cos(a), .78 * ry * sin(a), -.01))
    bot = len(V); V.append((0, 0, -.04))
    for j in range(N):
        k = (j + 1) % N
        F.append((outer[j], outer[k], inner[j])); C.append('#4E5A3A')         # one even olive shell with a darker rim slope
        F.append((outer[k], inner[k], inner[j])); C.append('#4E5A3A')
        F.append((inner[j], inner[k], top)); C.append('#677448')
        F.append((outer[k], outer[j], under[j], under[k])); C.append('#A39664')
        F.append((under[k], under[j], bot)); C.append('#7E5E3D')
    mk('mudcrab_shell', V, F, C, R, False)
    OL, DK, PZ = '#677448', '#424E35', '#C8A548'
    for s, nm in ((1, 'L'), (-1, 'R')):
        # stalk eyes at the front edge of the shell
        tube('mudcrab_eyestalk_' + nm, [(.24, s * .07, .12), (.27, s * .08, .2)], [.018, .015], 4, lambda i, a, s2: '#8A8A55', R)
        eye('mudcrab_eye_' + nm, (.275, s * .08, .215), (.5, s * .3, .8), .03, R, seg=6)
        # claw: an arm from the front corner, a heavy palm turned inward, two pincer fingers
        tube('mudcrab_claw_arm_' + nm, [(.2, s * .25, .02), (.33, s * .33, .0), (.42, s * .27, -.03)], [.045, .04, .04], 3, lambda i, a, s2: OL if a > -60 else DK, R, smooth=False)
        T = Matrix.Translation((.4, s * .27, -.04)) @ Matrix.Rotation(radians(-s * 40), 4, 'Z')
        palm = loft('mudcrab_claw_palm_' + nm, [(0, .05, .05, 0), (.07, .085, .08, .0), (.15, .08, .07, 0), (.2, .055, .05, 0)], [60, -60],
                    lambda x, a, i, side: OL if a > 0 else DK, None, smooth=False)
        palm.matrix_basis = T; setp(palm, R)
        fin('mudcrab_claw_finger_' + nm, [(0, .055), (.1, .06), (.17, .0), (.08, .02), (0, .01)], PZ, .045, T @ at(.17, 0, .0), R)
        fin('mudcrab_claw_thumb_' + nm, [(0, -.05), (.1, -.05), (.14, -.005), (0, -.015)], PZ, .045, T @ at(.17, 0, .0), R)
        # three pointed walking legs and one flat swimming paddle per side
        for k in range(3):
            x0 = .1 - k * .11; out = .62 - k * .02
            P = [(x0, s * .38, .02), (x0 - .03 * k, s * out * .85, .12), (x0 - .06 - .04 * k, s * out * 1.05, -.12)]
            tube('mudcrab_leg_%d_%s' % (k + 1, nm), P, [.028, .022, 0], 3, lambda i, a, s2: OL if i == 0 else (DK if a < 0 else OL), R, smooth=False, ref=(1, 0, 0))
        tube('mudcrab_paddle_leg_' + nm, [(-.22, s * .3, .02), (-.33, s * .46, .06)], [.026, .022], 3, lambda i, a, s2: OL, R, smooth=False, ref=(1, 0, 0))
        fin('mudcrab_paddle_' + nm, [(0, -.03), (0, .03), (.1, .065), (.19, 0), (.1, -.065)], OL, .014, at(-.33, s * .46, .06, rx=90, rz=s * 115), R)
    # a crab is shown claws-first: turn the whole build so its front (eyes, claws) faces -Y (three.js +Z, toward the fish-book camera)
    for c in R.children: c.matrix_basis = Matrix.Rotation(radians(-90), 4, 'Z') @ c.matrix_basis

# ------------------------------------------------------------------ the eight new animals (fishing redesign A, owner pick 2026-12-16)
# design/fishing/redesign-2026-12-16 (answer.md field guide + decision.html): two more per water, same build language as the twelve above.
def build_anchovy():
    # ปลากะตัก: a slim little Stolephorus with a big eye, a long lower jaw line and the bright silver side stripe
    R = fish_root('anchovy', (-.4, 0, 0))
    st = [(-.44, .03, .045, 0), (-.34, .05, .08, 0), (-.16, .085, .12, .005), (.04, .095, .13, .01), (.22, .09, .12, .01), (.36, .07, .09, 0), (.45, .045, .055, -.01), (.5, 0, 0, -.015)]
    angs = [90, 64, 40, 22, 6, -12, -45, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -50 < a < -5: return '#6B5A4E'             # the wide mouth line
        if a > 64: return '#7F9A93'                                        # see-through olive back
        if a > 40: return '#AFC1BA'
        if 22 < a <= 40: return '#6F8A84'                                  # thin dark edge over the stripe
        if 6 < a <= 22: return '#F6F7F2'                                   # THE silver side stripe
        return '#CFC9B4' if a > -45 else '#DED8C6'
    loft('anchovy_body', st, angs, col, R)
    Y = '#C9BE8E'
    fin('anchovy_tail', [(-.42, .03), (-.58, .2), (-.65, .19), (-.54, 0), (-.65, -.19), (-.58, -.2), (-.42, -.03)], Y, .022, parent=R)
    fin('anchovy_dorsal', [(.02, .12), (-.12, .11), (-.06, .24)], Y, .018, parent=R)
    fin('anchovy_anal', [(-.14, -.11), (-.3, -.07), (-.27, -.17)], Y, .018, parent=R)
    side_fin('anchovy_pectoral', [(0, .02), (0, -.02), (-.13, -.03)], Y, .28, .08, -.06, 20, 10, R)
    side_fin('anchovy_pelvic', [(0, 0), (0, -.02), (-.08, -.06)], Y, .0, .06, -.11, 16, 25, R)
    eyes('anchovy', st, .38, 16, .062, R)

def build_sardine():
    # ปลาหลังเขียว: a deeper sardinella, blue-green back, a thin golden line, silver flanks and belly keel
    R = fish_root('sardine', (-.42, 0, 0))
    st = [(-.46, .03, .05, 0), (-.35, .055, .1, 0), (-.18, .09, .17, -.005), (.02, .105, .2, -.01), (.2, .1, .18, -.005), (.34, .08, .14, 0), (.44, .05, .08, -.01), (.5, 0, 0, -.015)]
    angs = [90, 66, 48, 36, 12, -25, -60, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -45 < a < -8: return '#5E5A52'
        if a > 66: return '#1F5E66'                                        # blue-green back
        if a > 48: return '#2F7A7C'
        if 36 < a <= 48: return '#D9B861'                                  # the thin golden line
        if a > 12: return '#C8D3D0'
        return '#DCE1DD' if a > -60 else '#EEEDE4'
    loft('sardine_body', st, angs, col, R)
    # a small dark spot behind the gill cover (sardinella shoulder spot)
    spots('sardine_spots', st, [(.2, 40, s, .028, '#244C52') for s in (1, -1)], R, seg=6)
    G = '#A9A27E'
    fin('sardine_tail', [(-.44, .03), (-.6, .22), (-.67, .21), (-.56, 0), (-.67, -.21), (-.6, -.22), (-.44, -.03)], G, .022, parent=R)
    fin('sardine_dorsal', [(.06, .19), (-.12, .18), (-.04, .34)], G, .018, parent=R)
    fin('sardine_anal', [(-.16, -.13), (-.34, -.07), (-.32, -.16)], G, .018, parent=R)
    side_fin('sardine_pectoral', [(0, .02), (0, -.02), (-.15, -.05)], G, .3, .09, -.08, 22, 12, R)
    side_fin('sardine_pelvic', [(0, 0), (0, -.02), (-.09, -.08)], G, .02, .07, -.17, 16, 25, R)
    eyes('sardine', st, .38, 20, .048, R)

def build_rasbora():
    # ปลาซิว: a small slim rasbora, coppery body, the dark wedge that points to the tail, orange fins
    R = fish_root('rasbora', (-.38, 0, 0))
    st = [(-.42, .03, .05, 0), (-.32, .05, .09, 0), (-.14, .08, .15, .005), (.04, .09, .165, .01), (.2, .085, .14, .005), (.33, .065, .1, 0), (.42, .04, .055, -.01), (.46, 0, 0, -.015)]
    angs = [90, 60, 32, 8, -20, -55, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -45 < a < -5: return '#7A4E3A'
        if a > 60: return '#B2774E'
        if a < -50: return '#F3DCC4'
        return '#DD9C6B' if a > 8 else '#EAB78F'
    loft('rasbora_body', st, angs, col, R)
    # the wedge: dark, tall at mid-body and narrowing to a point at the tail base
    skin('rasbora_wedge', st, [(-.34, .06, lambda x: -2 - 26 * (x + .34) / .4, lambda x: 4 + 26 * (x + .34) / .4, '#2B211C')], R, nu=4, nv=3)
    O = '#E9864A'
    fin('rasbora_tail', [(-.4, .03), (-.55, .2), (-.62, .19), (-.52, 0), (-.62, -.19), (-.55, -.2), (-.4, -.03)], O, .022, parent=R)
    fin('rasbora_dorsal', [(.0, .15), (-.13, .13), (-.06, .3)], O, .018, parent=R)
    fin('rasbora_anal', [(-.12, -.13), (-.26, -.08), (-.22, -.22)], O, .018, parent=R)
    side_fin('rasbora_pectoral', [(0, .02), (0, -.02), (-.12, -.04)], '#EFA36C', .27, .07, -.06, 20, 10, R)
    side_fin('rasbora_pelvic', [(0, 0), (0, -.02), (-.08, -.07)], O, .04, .06, -.14, 16, 25, R)
    eyes('rasbora', st, .33, 18, .05, R)

def build_gourami():
    # ปลากระดี่: a deep oval three-spot gourami, blue-grey with soft wavy bars, a dark spot mid-body and one at the tail base,
    # and the two long thread pelvic fins it feels with
    R = fish_root('gourami', (-.36, 0, 0))
    st = [(-.38, .03, .07, 0), (-.3, .05, .14, 0), (-.16, .075, .23, 0), (.0, .085, .26, .005), (.16, .08, .23, 0), (.28, .065, .15, -.01), (.36, .045, .08, -.015), (.41, 0, 0, -.01)]
    angs = [90, 60, 30, 0, -30, -60, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -30 < a < 10: return '#4F5A62'             # the small upturned mouth
        if a > 60: return '#5F7F8F'
        if a < -55: return '#D8DEDA'
        return '#8FAABA' if i in (1, 3, 5) else '#A6BCC8'                 # faint wavy bars
    loft('gourami_body', st, angs, col, R)
    D = '#26313A'
    spots('gourami_spots', st, [(.0, 0, s, .05, D) for s in (1, -1)] + [(-.32, 0, s, .038, D) for s in (1, -1)], R, seg=7)
    F_ = '#7E98A6'
    fin('gourami_dorsal', [(-.08, .24), (-.28, .14), (-.36, .2), (-.24, .3)], F_, .016, parent=R)
    fin('gourami_anal', [(.12, -.2), (-.3, -.1), (-.38, -.18), (-.2, -.34), (.06, -.27)], F_, .016, parent=R)
    fin('gourami_tail', [(-.38, .05), (-.48, .17), (-.58, .14), (-.6, 0), (-.58, -.14), (-.48, -.17), (-.38, -.05)], F_, .02, parent=R)
    side_fin('gourami_pectoral', [(0, .03), (0, -.03), (-.12, -.02)], '#B6C6CE', .22, .075, -.03, 22, 10, R)
    for s, nm in ((1, 'L'), (-1, 'R')):     # the feeler threads: from the throat, down and back past the tail
        tube('gourami_thread_' + nm, [(.2, s * .04, -.2), (.12, s * .07, -.34), (-.06, s * .08, -.44), (-.26, s * .07, -.48)], [.016, .012, .009, 0], 3,
             lambda i, a, s2: '#E0B04E', R, smooth=False)
    eyes('gourami', st, .29, 24, .052, R)

def build_goldfish():
    # ปลาทอง: a round orange goldfish, tall dorsal and a split fan tail (two lobes swung apart), chunky not frilly
    R = fish_root('goldfish', (-.28, 0, 0))
    st = [(-.3, .04, .06, 0), (-.24, .09, .14, 0), (-.12, .16, .25, .01), (.04, .19, .28, .01), (.18, .17, .24, 0), (.28, .12, .16, -.01), (.35, .07, .08, -.02), (.39, 0, 0, -.025)]
    angs = [90, 60, 30, 0, -30, -60, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -40 < a < -5: return '#B5482A'
        if a > 60: return '#E2642A'
        if a < -50: return '#F8CF86'
        if a < -20: return '#F5A851'
        return '#F08A3C' if i % 2 else '#F39446'
    loft('goldfish_body', st, angs, col, R)
    T = '#F6A04F'
    fin('goldfish_dorsal', [(.12, .26), (-.18, .22), (-.12, .46), (.06, .42)], T, .018, parent=R)
    for s, nm in ((1, 'L'), (-1, 'R')):     # the double tail: each lobe a wide fan, turned out to its side
        fin('goldfish_tail_' + nm, [(-.28, .05), (-.42, .26), (-.6, .24), (-.66, .06), (-.62, -.14), (-.48, -.26), (-.3, -.06)], T, .02,
            at(0, s * .012, 0, rz=s * 24), R)
    fin('goldfish_anal', [(-.12, -.22), (-.2, -.22), (-.22, -.36)], T, .018, parent=R)
    side_fin('goldfish_pectoral', [(0, .04), (0, -.04), (-.16, -.06), (-.14, .02)], T, .2, .16, -.06, 32, 12, R)
    side_fin('goldfish_pelvic', [(0, 0), (0, -.02), (-.1, -.12)], T, .06, .09, -.22, 18, 25, R)
    eyes('goldfish', st, .25, 24, .062, R)

def build_carp():
    # ปลาไน: a big bronze carp, scales read as a soft chequer of two bronzes, long dorsal, two pairs of short whiskers, red-brown lower tail lobe
    R = fish_root('carp', (-.45, 0, 0))
    st = [(-.48, .04, .065, 0), (-.36, .07, .12, 0), (-.18, .11, .2, .01), (.0, .125, .23, .02), (.16, .12, .21, .01), (.3, .1, .16, -.005), (.42, .07, .1, -.02), (.49, 0, 0, -.035)]
    angs = [90, 64, 44, 24, 4, -18, -45, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -50 < a < -10: return '#5E4A2E'
        if a > 64: return '#5F5E34'
        if a < -40: return '#E2CF98'
        k = (i + int((a + 90) // 20)) % 2                                   # the scale chequer
        return ('#A98B4A' if k else '#94793D') if a > -20 else ('#C8AE6C' if k else '#B79C5B')
    loft('carp_body', st, angs, col, R)
    B = '#7E6034'
    fin('carp_dorsal', [(.12, .21), (-.32, .12), (-.33, .2), (-.12, .26), (.06, .36)], B, .016, parent=R)
    fin('carp_anal', [(-.18, -.16), (-.3, -.1), (-.32, -.24)], '#9A5A3A', .018, parent=R)
    strip('carp_tail', [(-.46, -.06, .06), (-.54, -.16, .15), (-.62, -.22, .2), (-.68, -.18, .17), (-.72, -.08, .08)], [B, B, '#9A5A3A', '#9A5A3A'], .022, parent=R)
    side_fin('carp_pectoral', [(0, .03), (0, -.03), (-.15, -.08), (-.13, .0)], '#9A5A3A', .3, .1, -.1, 24, 14, R)
    side_fin('carp_pelvic', [(0, 0), (0, -.02), (-.1, -.1)], '#9A5A3A', .02, .08, -.2, 16, 25, R)
    eyes('carp', st, .38, 26, .046, R)
    for s, sd in ((1, 'L'), (-1, 'R')):    # two pairs of barbels at the corner of the mouth and on the upper lip
        tube('carp_barbel_lip_' + sd, [(.48, s * .025, -.01), (.53, s * .05, -.04), (.55, s * .07, -.07)], [.011, .007, 0], 3, lambda i, a, s2: '#C9A56A', R, smooth=False)
        tube('carp_barbel_corner_' + sd, [(.44, s * .05, -.05), (.48, s * .09, -.1), (.49, s * .12, -.15)], [.012, .008, 0], 3, lambda i, a, s2: '#C9A56A', R, smooth=False)

def build_archerfish():
    # ปลาเสือพ่นน้ำ: silver-white, a flat straight back up to a pointed snout with the upturned mouth, five black bands, fins set far back
    R = fish_root('archerfish', (-.36, 0, 0))
    st = [(-.4, .03, .07, .02), (-.3, .055, .15, .02), (-.14, .085, .23, .0), (.02, .095, .24, -.02), (.18, .085, .2, -.03), (.3, .065, .13, -.01), (.4, .04, .07, .03), (.47, 0, 0, .06)]
    angs = [90, 60, 30, 0, -30, -60, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and 0 < a < 45: return '#4A3A32'               # the mouth opens up at the snout tip
        if a > 66: return '#A8AE9A'
        return '#F0F1EA' if a < -50 else '#E2E5DD'
    loft('archerfish_body', st, angs, col, R)
    # five black bands (the first through the eye), hanging from the back down the flank like the banded archerfish
    skin('archerfish_bands', st, [(x - .028, x + .028, lo, 78, '#2A2622') for x, lo in ((.25, -6), (.1, -24), (-.06, -28), (-.21, -14), (-.33, 10))], R, nu=1, nv=3)
    K, Y = '#2E2A26', '#C9C39A'
    fin('archerfish_dorsal', [(-.12, .2), (-.36, .1), (-.38, .2), (-.2, .3)], K, .016, parent=R)
    fin('archerfish_anal', [(.02, -.22), (-.36, -.1), (-.38, -.2), (-.16, -.33)], Y, .016, parent=R)
    fin('archerfish_tail', [(-.38, .05), (-.48, .17), (-.58, .16), (-.6, 0), (-.58, -.16), (-.48, -.17), (-.38, -.05)], Y, .02, parent=R)
    side_fin('archerfish_pectoral', [(0, .03), (0, -.03), (-.12, -.03)], Y, .2, .08, -.05, 22, 10, R)
    side_fin('archerfish_pelvic', [(0, 0), (0, -.02), (-.08, -.09)], Y, .1, .06, -.2, 16, 25, R)
    eyes('archerfish', st, .3, 34, .056, R)

def build_barramundi():
    # ปลากะพงขาว: a big silver barramundi: the dip in the forehead, a big jaw, the yellow-gold eye, spiny then soft dorsal, round tail
    R = fish_root('barramundi', (-.48, 0, 0))
    st = [(-.5, .04, .07, 0), (-.38, .07, .12, 0), (-.2, .11, .2, .01), (.0, .125, .23, .015), (.16, .12, .2, .0), (.28, .105, .15, -.025), (.4, .08, .11, -.035), (.5, .05, .07, -.03), (.55, 0, 0, -.035)]
    angs = [90, 62, 40, 20, 0, -25, -55, -90]
    def col(x, a, i, side):
        if i == len(st) - 2 and -55 < a < -5: return '#5E544A'             # the big jaw
        if a > 62: return '#6F7E78'
        if a > 40: return '#9BA7A2'
        return '#E6E8E2' if a < -45 else '#CDD2CF'
    loft('barramundi_body', st, angs, col, R)
    G = '#8D8A7E'
    top = [(.12, .2)]
    for k in range(6): x = .08 - k * .045; top += [(x, .34 - k * .01), (x - .022, .22)]
    top += [(-.2, .24), (-.26, .3), (-.42, .22), (-.46, .1)]
    fin('barramundi_dorsal', top, G, 0, parent=R)
    fin('barramundi_anal', [(-.2, -.18), (-.3, -.3), (-.44, -.18), (-.46, -.1)], G, .018, parent=R)
    fin('barramundi_tail', [(-.48, .06), (-.58, .18), (-.7, .17), (-.75, 0), (-.7, -.17), (-.58, -.18), (-.48, -.06)], G, .022, parent=R)
    side_fin('barramundi_pectoral', [(0, .03), (0, -.03), (-.15, -.05), (-.14, .01)], G, .26, .11, -.05, 24, 10, R)
    side_fin('barramundi_pelvic', [(0, 0), (0, -.02), (-.1, -.1)], G, .14, .07, -.2, 16, 25, R)
    eyes('barramundi', st, .44, 28, .05, R, white='#F2C14C')

# ------------------------------------------------------------------ rods, baits, props
TIER = {'wood': ('#B57A4E', '#D49A56'), 'stone': ('#65727D', '#A4A8A5'), 'iron': ('#424D57', '#81939F'), 'copper': ('#B76D48', '#E39B69'),
        'silver': ('#AABCC6', '#DAE4EA'), 'gold': ('#F0B323', '#FFE15C'), 'diamond': ('#2FB39E', '#A7D8FF')}
# the pole colour per tier (Task 10 fix, 2026-12-10): the held rod is mostly pole, so the tier must read on the pole too, not only on the grip
POLES = {'wood': '#DDA562', 'stone': '#A3A9AB', 'iron': '#76848E', 'copper': '#D98B5C', 'silver': '#D3DEE4', 'gold': '#FFD23A', 'diamond': '#86DCEB'}
OAK, INK, POLE = '#B57A4E', '#3A1F08', '#DDA562'
def build_rod(mat, root_name=None, root=None):
    """one shared chunky pole (lp-rods-bait-stall.png): grip middle at the origin, rod up +Z, curving strongly toward +X.
    Tier colour on the square grip blocks, collar, round reel, the pole's last section and the tip eyelet; light oak pole."""
    d, l = TIER[mat]; r = root or empty(root_name or 'rod_' + mat)
    # square grip blocks (4-sided loft along X, stood up along Z): tier block, ink wrap seam, tier block, flared light collar
    st = [(-.19, .056, .056, 0), (.02, .052, .052, 0), (.045, .052, .052, 0), (.15, .052, .052, 0), (.21, .08, .08, 0)]
    band = [d, INK, d, l]
    g = loft(r.name + '_grip', st, [45, -45], lambda x, a, i, side: band[i] if 0 <= i < 4 else (d if i < 0 else l), r, smooth=False, origin=(0, 0, 0))
    g.data.transform(Matrix.Rotation(radians(-90), 4, 'Y')); g.data.update()
    # thick tapered pole with a strong bend toward +X; a tier wrap ring low on the pole and the last section in the tier colour
    pth = [(0, 0, .2), (.012, 0, .48), (.02, 0, .53), (.09, 0, .86), (.24, 0, 1.13), (.36, 0, 1.24)]
    # Task 10 fix: the pole is 1.45x thicker than Task 9 (it read as a thread in the hand at phone size); the collar grew to match
    P = POLES[mat]; seg = [P, l, P, P, l]
    tube(r.name + '_shaft', pth, [.075, .065, .064, .051, .038, .029], 4, lambda i, a, s: seg[i], r, smooth=False, phase=pi / 4)
    # tip eyelet: a round-ish ring in the tier colour at the end of the pole (the line attaches at its opening)
    tp = Vector(pth[-1]); ring = []
    for k in range(5):
        a = 2 * pi * k / 4 + pi / 4; ring.append(tp + Vector((.035 + cos(a) * .035, 0, sin(a) * .035)))
    tube(r.name + '_tipguide', [tuple(p) for p in ring], [.011] * 5, 3, lambda i, a, s: l, r, smooth=False, ref=(0, 1, 0))
    empty(r.name + '_line', tuple(tp + Vector((.035, 0, 0))), r)
    # big round reel on the +X side just above the grip, face toward -Y (8-sided disc): tier rim, light face
    reel = loft(r.name + '_reel', [(-.03, .1, .1, 0), (.03, .1, .1, 0)], [90, 45, 0, -45, -90], lambda x, a, i, side: d if i == 0 else l, r, smooth=False)
    reel.data.transform(Matrix.Rotation(radians(90), 4, 'Z')); reel.location = (.1, -.005, .27)
    # crank arm and knob on the reel face, on its own pivot at the reel centre
    tube(r.name + '_knob', [(.1, -.035, .27), (.16, -.05, .22), (.16, -.1, .22)], [.014, .014, .022], 3, lambda i, a, s: d if i == 0 else INK, r, smooth=False, ref=(1, 0, 0), origin=(.1, -.035, .27))
    return r

def build_rods():
    out = []
    for m in TIER: out.append(build_rod(m))
    return out

def build_bobber():
    r = empty('bobber')
    st = [(-.09, 0, 0, 0), (-.075, .05, .05, 0), (-.035, .084, .084, 0), (0, .09, .09, 0), (.035, .084, .084, 0), (.075, .05, .05, 0), (.09, 0, 0, 0)]
    b = loft('bobber_float', st, [90, 45, 0, -45, -90], lambda x, a, i, side: '#E5484D' if x > 0 else '#FFF6E8', r, smooth=True)
    b.data.transform(Matrix.Rotation(radians(-90), 4, 'Y'))
    tube('bobber_stick', [(0, 0, .08), (0, 0, .21), (0, 0, .235)], [.016, .012, 0], 4, lambda i, a, s: '#FFF6E8', r, smooth=False, ref=(1, 0, 0))
    return r

# ------------------------------------------------------------------ fish sign (fix7, owner pick A "carved mackerel", design/fishing/sign/sign.md)
SIGN_V = 1.15                                   # the outline below is drawn at 0.405 high; x1.15 -> the sheet's 0.47 fish on a 0.23 stub = 0.70 tall
SIGN_C = .23 + .17 * SIGN_V                     # board centre height: the tail tips (v -0.17) sit on top of the 0.23 stub
SIGN_OUT = [(.34, .01), (.31, .08), (.24, .135), (.12, .16), (.02, .235), (-.045, .215), (-.065, .15), (-.13, .085), (-.17, .05), (-.29, .17),
            (-.345, .16), (-.26, 0), (-.345, -.16), (-.29, -.17), (-.17, -.05), (-.10, -.10), (0, -.145), (.12, -.15), (.24, -.12), (.31, -.07)]
def _inset(pts, d):
    """move each outline point d inward along the mean of its two edge normals (counter-clockwise outline)"""
    n = len(pts); out = []
    for k in range(n):
        (ax, ay), (bx, by), (cx, cy) = pts[k - 1], pts[k], pts[(k + 1) % n]
        e1 = Vector((bx - ax, by - ay)).normalized(); e2 = Vector((cx - bx, cy - by)).normalized()
        nl = Vector((-e1.y, e1.x)) + Vector((-e2.y, e2.x))          # left normals = inward for a CCW outline
        nl = nl.normalized() if nl.length > 1e-6 else Vector((-e1.y, e1.x))
        out.append((bx + nl.x * d, by + nl.y * d))
    return out
def _sv(u, v, y): return (u, y, SIGN_C + v * SIGN_V)
def flat(name, pts, col, y, side, parent):
    """one single-sided n-gon in the board plane at depth y, facing -Y (side -1, the front) or +Y (side +1, the back)"""
    area = sum(pts[k][0] * pts[(k + 1) % len(pts)][1] - pts[(k + 1) % len(pts)][0] * pts[k][1] for k in range(len(pts)))
    idx = list(range(len(pts))) if area > 0 else list(reversed(range(len(pts))))   # CCW in (u, v) = normal -Y
    if side > 0: idx = list(reversed(idx))
    return mk(name, [_sv(u, v, y) for (u, v) in pts], [tuple(idx)], col, parent, False, None, recalc=False)
def build_sign():
    """the carved mackerel: one beveled Oak board cut to the fish outline (dorsal fin, deep tail fork) on a chamfered Oak post,
    both faces painted as flat pieces (Teal back, Cream belly, Sun tail, Ink eye + two strokes). Front -Y (three +Z), ground at z 0."""
    r = empty('fishSign'); T, b = .05, .016                      # half thickness of the board, bevel
    O = SIGN_OUT; I = _inset(O, b); n = len(O)
    V = [_sv(u, v, -T) for (u, v) in I] + [_sv(u, v, -T + b) for (u, v) in O] + [_sv(u, v, T - b) for (u, v) in O] + [_sv(u, v, T) for (u, v) in I]
    F = [tuple(reversed(range(n))), tuple(3 * n + k for k in range(n))]
    for ring in range(3):
        a0, a1 = ring * n, (ring + 1) * n
        for k in range(n): F.append((a0 + k, a0 + (k + 1) % n, a1 + (k + 1) % n, a1 + k))
    mk('fishSign_board', V, F, OAK, r, False, None, recalc=True)
    # chamfered square post (8 sides, open bottom), up into the board
    pw, pd, pc, top = .062, .044, .016, SIGN_C - .1      # wider than deep: the board (0.10 deep) hides the post's top, which ends inside the belly
    ring8 = [(pw, pd - pc), (pw - pc, pd), (-pw + pc, pd), (-pw, pd - pc), (-pw, -pd + pc), (-pw + pc, -pd), (pw - pc, -pd), (pw, -pd + pc)]
    Vp = [(x + .03, y, 0) for (x, y) in ring8] + [(x + .03, y, top) for (x, y) in ring8]
    Fp = [(k, (k + 1) % 8, 8 + (k + 1) % 8, 8 + k) for k in range(8)] + [tuple(8 + k for k in range(8))]
    mk('fishSign_post', Vp, Fp, ['#A86E44', '#B57A4E'] * 4 + ['#B57A4E'], r, False, None, recalc=True)
    # paint, the same on both faces (mirrored through the board, so the fish reads as a cut-out from either side)
    SPLIT = [(.30, .02), (.2, 0), (.08, 0), (-.05, .015), (-.145, .03)]
    TEAL = SPLIT[::-1] + [(.285, .06), (.225, .11), (.12, .133), (.02, .205), (-.04, .18), (-.055, .12), (-.115, .065)]
    CREAM_ = SPLIT + [(-.145, -.02), (-.09, -.072), (0, -.117), (.12, -.122), (.225, -.097), (.285, -.055), (.312, -.01)]
    TAIL = [(-.19, .035), (-.285, .14), (-.318, .132), (-.233, 0), (-.318, -.132), (-.285, -.14), (-.19, -.035)]
    EYE = [(.22 + .024 * cos(a * pi / 3), -.022 + .024 * sin(a * pi / 3)) for a in range(6)]
    def stroke(x): return [(x - .012, -.06), (x + .008, 0), (x + .03, .07), (x + .054, .066), (x + .032, -.004), (x + .014, -.066)]
    for s, nm in ((-1, 'front'), (1, 'back')):
        y1, y2 = s * (T + .003), s * (T + .006)
        flat('fishSign_teal_' + nm, TEAL, '#2FB39E', y1, s, r); flat('fishSign_belly_' + nm, CREAM_, '#F5E6D3', y1, s, r)
        flat('fishSign_tail_' + nm, TAIL, '#FFC94D', y1, s, r); flat('fishSign_eye_' + nm, EYE, INK, y2, s, r)
        flat('fishSign_stroke1_' + nm, stroke(-.03), INK, y2, s, r); flat('fishSign_stroke2_' + nm, stroke(.045), INK, y2, s, r)
    return r

def box(name, c, h, col, parent=None, cols=None):
    """axis box: centre c, half sizes h; cols = 6 face colours (-x, +x, -y, +y, -z, +z) or one colour"""
    x, y, z = c; a, b, d = h
    V = [(x + i * a, y + j * b, z + k * d) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return mk(name, V, F, cols or col, parent, False, c)

def build_baits():
    out = []
    r = empty('bait_worm'); out.append(r)                          # one bent, ringed body; attachment at the middle bend
    pth = [(-.12, 0, .02), (-.07, 0, .06), (-.02, 0, .03), (.03, 0, -.02), (.08, 0, -.0), (.12, 0, .05), (.14, 0, .08)]
    tube('bait_worm_body', pth, [.022, .026, .027, .027, .026, .022, 0], 4, lambda i, a, s: '#D78E78' if i % 2 else '#A85E58', r, smooth=True, ref=(0, 1, 0), phase=pi / 4)
    r = empty('bait_shrimp'); out.append(r)                        # arched body, head, tail fan, two antennae, eyes
    pth = [(-.1, 0, -.02), (-.08, 0, .04), (-.03, 0, .08), (.03, 0, .085), (.08, 0, .05), (.1, 0, .0)]
    tube('bait_shrimp_body', pth, [.018, .03, .038, .04, .035, 0], 5, lambda i, a, s: '#F5E6D3' if -130 < a < -50 else ('#D97C61' if i % 2 else '#E8957A'), r, ref=(0, 1, 0))
    fin('bait_shrimp_tail', [(-.1, -.02), (-.15, .01), (-.17, -.04), (-.13, -.07)], '#D97C61', .01, parent=r)
    for s, nm in ((1, 'L'), (-1, 'R')):
        tube('bait_shrimp_antenna_' + nm, [(.09, s * .015, .04), (.15, s * .04, .1), (.2, s * .05, .12)], [.005, .004, 0], 3, lambda i, a, s2: '#D97C61', r, smooth=False)
        eye('bait_shrimp_eye_' + nm, (.075, s * .03, .07), (.4, s, .5), .012, r, seg=5, white=INK, pupil=INK, hl=False)
    r = empty('bait_glow'); out.append(r)                          # minnow plug, front eyelet, small hook
    st = [(-.1, .015, .02, 0), (-.06, .028, .04, 0), (.0, .032, .045, 0), (.06, .025, .035, 0), (.09, 0, 0, -.005)]
    loft('bait_glow_body', st, [90, 30, -30, -90], lambda x, a, i, side: '#2FB39E' if a > 20 else ('#D5F7FF' if a < -20 else '#A7D8FF'), r)
    eyes('bait_glow', st, .055, 15, .012, r, pupil=INK, seg=5)
    tube('bait_glow_eyelet', [(.088, 0, .0), (.12, 0, .02), (.12, 0, -.02), (.088, 0, 0)], [.005] * 4, 3, lambda i, a, s: '#AABCC6', r, smooth=False, ref=(0, 1, 0))
    tube('bait_glow_hook', [(.0, 0, -.045), (.0, 0, -.09), (-.03, 0, -.1), (-.04, 0, -.07)], [.005, .005, .005, 0], 3, lambda i, a, s: '#AABCC6', r, smooth=False, ref=(0, 1, 0))
    return out

def build_stall():
    """Kradok's long, low open wicker basket (lp-rods-bait-stall.png): front -Y, ground pivot at the footprint centre.
    The lid is hinged at the back and lies far back (150 deg open) so it stays below the cat; the display rod leans out at the right end."""
    r = empty('basketStall'); STR, STRD, TEAL = '#EAC462', '#DCB052', '#2FB39E'
    hw, hd, RIM = .6, .3, .36; NJ = 20
    # basket shell: a squircle loft standing on Z; fine low-contrast weave (20 columns x 4 rows) with two thin teal bands
    levels = [.02, .1, .13, .21, .28, .31, RIM]; teal_rows = (1, 4)
    V, F, C = [], [], []; rings = []
    for li, z in enumerate(levels):
        rr = []; k = .93 if li == 0 else 1.0
        for j in range(NJ):
            a = 2 * pi * j / NJ + pi / NJ; cx, cy = cos(a), sin(a)
            sx = math.copysign(abs(cx) ** .4, cx); sy = math.copysign(abs(cy) ** .4, cy)   # squircle corners
            rr.append(len(V)); V.append((hw * sx * k, hd * sy * k, z))
        rings.append(rr)
    for i in range(len(rings) - 1):
        for j in range(NJ):
            A, B = rings[i], rings[i + 1]; F.append((A[j], A[(j + 1) % NJ], B[(j + 1) % NJ], B[j]))
            C.append(TEAL if i in teal_rows else (STR if (i + j) % 2 else STRD))
    c0 = len(V); V.append((0, 0, levels[0] - .01)); F += [(rings[0][(j + 1) % NJ], rings[0][j], c0) for j in range(NJ)]; C += [STRD] * NJ
    # oak rim and the teal tray just inside it
    c1 = len(V); V.append((0, 0, RIM - .05)); top = []
    for j in range(NJ):
        x, y, z = V[rings[-1][j]]; top.append(len(V)); V.append((x * .93, y * .87, z - .05))
    for j in range(NJ):
        F.append((rings[-1][j], rings[-1][(j + 1) % NJ], top[(j + 1) % NJ], top[j])); C.append(OAK)
        F.append((top[j], top[(j + 1) % NJ], c1)); C.append(TEAL)
    fix_normals(mk('basketStall_basket', V, F, C, r, False, (0, 0, 0)))
    TRAY = RIM - .05
    # end handles: oak loops on both short ends
    for s, nm in ((-1, 'L'), (1, 'R')):
        tube('basketStall_endhandle_' + nm, [(s * hw * .97, -.13, .29), (s * (hw + .09), 0, .2), (s * hw * .97, .13, .29)], [.02] * 3, 3, lambda i, a, s2: OAK, r, smooth=False, ref=(1, 0, 0))
    # left: two empty Y rod rests; then three low dividers and three trays: worms, shrimp, glow lures sitting above the dividers
    rest = [(-.014, 0), (.014, 0), (.014, .12), (.05, .18), (.03, .19), (0, .145), (-.03, .19), (-.05, .18), (-.014, .12)]
    for k, x in enumerate((-.52, -.43)):
        fin('basketStall_rest_%d' % (k + 1), rest, OAK, 0, at(x, .02, TRAY), r)
    for k, x in enumerate((-.36, -.08, .19)):
        box('basketStall_divider_%d' % (k + 1), (x, 0, TRAY + .008), (.01, hd * .82, .018), OAK, r)
    for k, (x, y) in enumerate(((-.3, -.1), (-.17, .08))):
        tube('basketStall_worm_%d' % (k + 1), [(x, y - .08, TRAY + .02), (x + .05, y, TRAY + .04), (x + .01, y + .07, TRAY + .025), (x + .05, y + .13, TRAY + .03)], [.024, .027, .025, 0], 3, lambda i, a, s: '#D78E78' if i % 2 else '#B8685F', r, smooth=False)
    for k, y in enumerate((-.1, .08)):
        tube('basketStall_shrimp_%d' % (k + 1), [(-.02, y, TRAY + .02), (.03, y + .02, TRAY + .06), (.09, y, TRAY + .05), (.13, y - .02, TRAY + .02)], [.026, .034, .03, 0], 3, lambda i, a, s: '#E07A5C' if i % 2 else '#F0A07F', r, smooth=False)
    for k, y in enumerate((-.1, .08)):
        loft('basketStall_lure_%d' % (k + 1), [(.24, .028, .032, TRAY + .035), (.33, .038, .044, TRAY + .04), (.42, 0, 0, TRAY + .035)], [90, 0, -90],
             lambda x, a, i, side: TEAL if a > 0 else '#D5F7FF', r).location.y = y
    # lid: a woven panel hinged at the back edge, opened 150 deg so it lies back low behind the basket (it never hides the cat)
    lid = mk_panel('basketStall_lid', 1.18, .58, .06, [OAK, STRD, TEAL, STR, OAK], r)
    lid.location = (0, hd + .01, RIM); lid.rotation_euler = (radians(-60), 0, 0)
    for x in (-.34, .34): box('basketStall_hinge_%d' % (1 if x < 0 else 2), (x, hd + .01, RIM), (.05, .03, .025), INK, r)
    box('basketStall_clasp', (0, -hd - .012, RIM - .07), (.05, .014, .055), INK, r)
    def on_lid(o, loc): o.parent = lid; o.matrix_parent_inverse.identity(); o.location = loc
    hp = [(-.15, 0, 0), (-.13, 0, .08), (.13, 0, .08), (.15, 0, 0)]
    on_lid(tube('basketStall_handle', hp, [.02] * 4, 3, lambda i, a, s: OAK, None, smooth=False, ref=(0, 1, 0), origin=(0, 0, 0)), (0, 0, .58))
    # pictorial fish board on the inside face of the lid (it faces up and forward when the lid lies open)
    on_lid(box('basketStall_board', (0, 0, 0), (.21, .012, .13), '#F5E6D3', None), (0, -.04, .3))
    on_lid(fin('basketStall_board_fish', [(-.1, 0), (-.03, .05), (.05, .04), (.08, 0), (.13, .05), (.13, -.05), (.08, 0), (.05, -.04), (-.03, -.05)], TEAL, 0, origin=(0, 0, 0)), (0, -.054, .33))
    on_lid(fin('basketStall_board_wave', [(-.15, -.06), (-.07, -.04), (0, -.06), (.07, -.04), (.15, -.06), (.15, -.08), (-.15, -.08)], '#A7D8FF', 0, origin=(0, 0, 0)), (0, -.054, .33))
    # the display wood rod in a socket at the right end
    box('basketStall_rod_socket', (.5, 0, RIM + .02), (.045, .045, .04), OAK, r)
    rod = build_rod('wood', root_name='basketStall_rod'); rod.parent = r; rod.location = (.52, -.02, RIM + .13); rod.scale = (.65, .65, .65)
    rod.rotation_euler = (radians(22), radians(32), 0)     # display size (as held in a hand), leaning out to the side and forward, away from the cat
    return r

def fix_normals(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(o.data); bm.free(); o.data.update()

def mk_panel(name, w, h, t, bands, parent):
    """flat woven panel standing on its bottom edge (z 0..h), centred in X, thickness t along Y; bands bottom -> top"""
    n = len(bands); V, F, C = [], [], []
    for k in range(n + 1):
        z = h * k / n
        for (x, y) in ((-w / 2, -t / 2), (w / 2, -t / 2), (w / 2, t / 2), (-w / 2, t / 2)): V.append((x, y, z))
    for k in range(n):
        a, b = 4 * k, 4 * k + 4
        for j in range(4):
            F.append((a + j, a + (j + 1) % 4, b + (j + 1) % 4, b + j)); C.append(bands[k] if j in (0, 2) else OAK)
    F.append((3, 2, 1, 0)); C.append(OAK); F.append((4 * n, 4 * n + 1, 4 * n + 2, 4 * n + 3)); C.append(OAK)
    o = mk(name, V, F, C, parent, False, (0, 0, 0)); return o

# ------------------------------------------------------------------ odd finds (junk catches, 2026-12-10; rebuilt in fix4 the same day)
# design/fishing/junk/lowpoly.md (parts, tri caps) + junk-v2.png ("found in the water": a torn wellie with a hole in the toe and a peeled,
# flapping sole, a wavy weed strand and a water drip on each find). Z up, readable side -Y (three +Z), root at the centre of the base,
# <id>_hold empty. fix4: chunky rounded toy-clay forms like the fish (smooth normals split only at hard edges, bevel rings on rims and
# cuffs, fewer but softer faces); every shape is a ring mesh with outward winding, coloured per face afterwards by position (paint()).
JUNK = {}
TEAL, OAKJ, INKJ, CREAM, BERRY, SUN, SKY, LEAF, LEAFD, DRIP = '#2FB39E', '#B57A4E', '#3A1F08', '#F5E6D3', '#E5484D', '#FFC94D', '#A7D8FF', '#6BAF5D', '#4E8F45', '#9AD6F2'
JUNK_CAP = {'junk_boot': 192, 'junk_underpants': 168, 'junk_rubber_duck': 208, 'junk_sock': 124, 'junk_bucket': 220, 'junk_mug': 176,
            'junk_plastic_bottle': 112, 'junk_sponge': 96, 'junk_comb': 144, 'junk_bowl': 132}

def junk_root(jid, hold):
    r = empty(jid); JUNK[jid] = r; empty(jid + '_hold', hold, r); return r

def soften(o, ang):
    """smooth (clay) shading with edges sharper than ang degrees kept hard; ang 0 = flat"""
    if not ang: return o
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=radians(ang)); return o

def ring(c, t, r, n, ref=(0, 0, 1), phase=0.0):
    """n points round centre c, counter-clockwise about direction t (right hand, thumb along t); r = radius or (r_side, r_ref),
    r_ref measured along ref (projected square to t). k = 0 sits on the side axis s = ref x t."""
    c, t = Vector(c), Vector(t).normalized(); R = Vector(ref)
    if abs(t.dot(R)) > .95: R = Vector((1, 0, 0)) if abs(t.x) < .9 else Vector((0, 1, 0))
    u = (R - t * R.dot(t)).normalized(); s = u.cross(t)
    rs, ru = (r, r) if not isinstance(r, (tuple, list)) else r
    return [tuple(c + s * rs * cos(2 * pi * k / n + phase) + u * ru * sin(2 * pi * k / n + phase)) for k in range(n)]

def ring_mesh(name, rings, parent, cap0=False, cap1=False, smooth=55, col='#FFFFFF'):
    """a mesh from rings (lists of points; one point = a pointed end) all running counter-clockwise about the walk direction, so the
    faces (A[j], A[j+1], B[j+1], B[j]) point out of the clay. A lathe walked bottom -> out -> up -> over the rim -> in -> down to the
    inner floor is a hollow cup whose every face points out of the clay (outer wall out, inner wall into the cavity). cap0/cap1 close
    the first/last ring with one flat n-gon (n-2 tris instead of an n-tri fan)."""
    V, F, R = [], [], []
    for rg in rings:
        idx = []
        for p in rg: idx.append(len(V)); V.append(tuple(p))
        R.append(idx)
    for A, B in zip(R, R[1:]):
        n = max(len(A), len(B))
        for j in range(n):
            if len(A) == 1: F.append((A[0], B[(j + 1) % n], B[j]))
            elif len(B) == 1: F.append((A[j], A[(j + 1) % n], B[0]))
            else: F.append((A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]))
    if cap0 and len(R[0]) > 2: F.append(tuple(reversed(R[0])))
    if cap1 and len(R[-1]) > 2: F.append(tuple(R[-1]))
    return soften(mk(name, V, F, col, parent, False, (0, 0, 0), recalc=False), smooth)

def lathe(name, prof, n, parent, phase=0.0, cap0=True, cap1=True, smooth=55):
    """surface of revolution round Z: prof = [(r, z)] or [(rx, ry, z)] walked bottom -> outside up -> over the rim -> inside down"""
    rings = []
    for e in prof:
        rx, ry, z = (e[0], e[0], e[1]) if len(e) == 2 else e
        rings.append([(0, 0, z)] if rx == 0 else ring((0, 0, z), (0, 0, 1), (rx, ry), n, (0, 1, 0), phase))
    return ring_mesh(name, rings, parent, cap0, cap1, smooth)

def along_x(name, st, n, parent, phase=pi / 8, cap0=True, cap1=True, smooth=55):
    """a body along +X from stations (x, half width, half height, centre z); w = h = 0 = a pointed end"""
    rings = [[(x, 0, zc)] if w == 0 else ring((x, 0, zc), (1, 0, 0), (w, h), n, (0, 0, 1), phase) for (x, w, h, zc) in st]
    return ring_mesh(name, rings, parent, cap0, cap1, smooth)

def tube_rings(path, radii, n, ref=(0, 1, 0), phase=0.0):
    """rings along a path (walk order), radius r or (r_side, r_ref) per point, 0 = a pointed end"""
    P = [Vector(p) for p in path]; out = []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); r = radii[i]
        out.append([tuple(p)] if r == 0 else ring(p, t, r, n, ref, phase))
    return out

def paint(o, fn):
    """recolour every face from fn(centre, normal) -> hex (None keeps it); object space = root space (roots sit at the origin unrotated)"""
    me = o.data; ca = me.color_attributes['Col']; off = Vector(o.location)
    for p in me.polygons:
        col = fn(Vector(p.center) + off, Vector(p.normal))
        if col:
            c = srgb(col)
            for li in p.loop_indices: ca.data[li].color_srgb = c
    return o

def decals(name, target, items, parent, lift=.006):
    """flat n-gon patches stuck on target's surface (pores, leg openings, eyes): items = [(ray origin, ray direction, (r_a, r_b), n, hex)];
    each ray finds the surface point and normal, the patch lies just proud of it (n-2 tris each)"""
    bpy.context.view_layer.update(); V, F, C = [], [], []
    for (org, dr, (ra, rb), n, col) in items:
        hit, loc, nor, _ = target.ray_cast(Vector(org), Vector(dr).normalized())
        if not hit: raise RuntimeError('decal ray missed: %s %s' % (name, org))
        nor = nor.normalized(); up = Vector((0, 0, 1)) if abs(nor.z) < .9 else Vector((1, 0, 0))
        a1 = (up - nor * up.dot(nor)).normalized(); a2 = nor.cross(a1); base = len(V)
        for k in range(n):
            t = 2 * pi * k / n; V.append(tuple(loc + nor * lift + a2 * cos(t) * ra + a1 * sin(t) * rb))
        F.append(tuple(range(base, base + n)) if a2.cross(a1).dot(nor) > 0 else tuple(reversed(range(base, base + n)))); C.append(col)
    return mk(name, V, F, C, parent, False, (0, 0, 0), recalc=False)

def strand(name, pts, out, parent, r=.045):
    """a wavy strand of pond weed: a 3-sided tube along pts that swells and pinches and twists a little at every point and ends in a short
    blunt tip just past the last point, so it reads as a soft crinkled strand from any side (fix4: a flat ribbon read as a green blade);
    out(p) = the outward direction of the surface it drapes over. (n-1)*6 + 4 tris for n points."""
    P = [Vector(p) for p in pts]; n = len(P); rings = []
    for k, p in enumerate(P):
        t = (P[min(k + 1, n - 1)] - P[max(k - 1, 0)]).normalized()
        rings.append(ring(p, t, r * (1 - .18 * k / max(1, n - 1)) * (1.15 if k % 2 else .88), 3, tuple(out(p)), k * .5))
    rings.append([tuple(P[-1] + (P[-1] - P[-2]).normalized() * r * .9)])
    o = ring_mesh(name, rings, parent, cap0=True, smooth=85)
    return paint(o, lambda c, nn: LEAFD if nn.z < -.35 else LEAF)

def radial(cx=0.0, cy=0.0, sy=1.0):
    return lambda p: (p[0] - cx, (p[1] - cy) / (sy * sy), 0)

def rim_strand(name, r, h, ang, parent, wall, drop=.32, n=4, wave=10, sy=1.0, rad=.045):
    """weed hooked over a round rim (radius r at height h, rim angle ang in degrees, -90 = the front): it starts inside, goes over the
    rim and hangs down the outside in an S wave; wall(z) = the outside radius at height z, so it lies on tapering walls"""
    def P(rr, z, a): a = radians(a); return (rr * cos(a), rr * sin(a) * sy, z)
    pts = [P(r * .86, h - .04, ang), P(r + rad * .5, h + rad * .7, ang + wave * .3)]
    for k in range(1, n - 1):
        z = h - drop * k / (n - 2); pts.append(P(wall(z) + rad * .9, z, ang + wave * (1 if k % 2 else -1)))   # an S wave down the wall
    return strand(name, pts, radial(sy=sy), parent, rad)

def drip(name, at, parent, r=.034):
    """one water drop: a three-sided double cone (6 tris), long point up"""
    x, y, z = at; V = [(x, y, z + r * 2.0)] + [(x + r * cos(2 * pi * k / 3 + .5), y + r * sin(2 * pi * k / 3 + .5), z) for k in range(3)] + [(x, y, z - r * .95)]
    F = [(0, 1, 2), (0, 2, 3), (0, 3, 1), (4, 2, 1), (4, 3, 2), (4, 1, 3)]
    return soften(mk(name, V, F, DRIP, parent, False, at), 80)

def inside(c, n, cx=0.0, cy=0.0):
    """a face of a hollow shell's inside: it looks at the axis (cx, cy), or it is the inner floor (faces up, off the ground)"""
    return n.x * (cx - c.x) + n.y * (cy - c.y) > 1e-4 or (n.z > .9 and c.z > .05)

def lerp_wall(prof):
    """outside radius at height z from a lathe profile's outer part [(r, z)] (z rising)"""
    def f(z):
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            if z0 <= z <= z1: return r0 + (r1 - r0) * (z - z0) / max(1e-6, z1 - z0)
        return prof[0][0] if z < prof[0][1] else prof[-1][0]
    return f

def build_boot():
    """a torn teal wellie: a hollow 8-sided shaft with a thick rounded cuff and a dark inside; a foot whose toe is ripped open (a jagged
    hole with the dark inside showing) and lifted off the sole; a thick oak sole whose front peels away and flaps down with a curled tip
    (a dark mouth between toe and sole); weed wrapped round the shaft, a drip falling off the sole tip"""
    R = junk_root('junk_boot', (.0, 0, .4))
    sh = lathe('junk_boot_shaft', [(.17, .18), (.175, .6), (.21, .65), (.195, .8), (.15, .7)], 7, R, phase=pi / 7, cap0=False, smooth=58)
    paint(sh, lambda c, n: INKJ if inside(c, n) else TEAL)
    st = [(-.21, .15, .12, .2), (.04, .19, .15, .21), (.27, .18, .13, .21)]
    rings = [ring((x, 0, zc), (1, 0, 0), (w, h), 8, (0, 0, 1), pi / 8) for (x, w, h, zc) in st]
    tt = Vector((.75, -.3, .6)).normalized()       # the torn-open toe: its end is cut off at a slant facing up, forward and to the camera,
    toe = ring((.38, -.01, .25), tt, (.15, .1), 8, (0, 0, 1), pi / 8)    # every other edge point torn back, and the opening is dark
    rings.append([tuple(Vector(p) - tt * (.06 if k % 2 else 0)) for k, p in enumerate(toe)])
    foot = ring_mesh('junk_boot_foot', rings, R, cap0=True, cap1=True, smooth=50)
    paint(foot, lambda c, n: INKJ if (c.x > .3 and n.dot(tt) > .6) else ('#27A08D' if n.z < -.5 else TEAL))
    sole = fin('junk_boot_sole', [(-.27, .1), (-.27, 0), (-.14, 0), (-.12, .035), (-.06, .035), (-.04, 0), (.1, 0), (.47, -.1), (.55, -.03), (.12, .1)], OAKJ, .34, None, R, (0, 0, 0))
    soften(sole, 40); paint(sole, lambda c, n: OAKJ if n.z > .5 else ('#6B3F1C' if n.z < -.5 else '#8E5A33'))
    wall = lambda z: .21 if z > .65 else (.175 + .035 * max(0, z - .6) / .05)
    wpts = []
    for a, z in ((15, .74), (-60, .68), (-120, .62), (-170, .52), (-185, .38)):
        rr = wall(z) + .026; wpts.append((rr * cos(radians(a)), rr * sin(radians(a)), z))
    strand('junk_boot_weed', wpts, radial(), R)
    drip('junk_boot_drip', (.54, -.07, -.15), R)
    return R

def build_underpants():
    """striped briefs: a waist ring wide and level down to the hips, then the leg openings cut in as a concave curve down to a short
    crotch (the pants silhouette, not a bowl); berry waistband, teal stripe, cream cloth, an open waist with the inside showing, and the
    two leg openings as darker ovals on the front flanks"""
    R = junk_root('junk_underpants', (0, 0, .36))
    prof = [(.1, .13, 0), (.17, .16, .07), (.33, .19, .19), (.45, .2, .3), (.45, .2, .39), (.45, .2, .46), (.45, .2, .6), (.39, .15, .615), (.37, .13, .47)]
    body = lathe('junk_underpants_body', prof, 8, R, phase=pi / 8, smooth=50)
    def col(c, n):
        if c.z > .45 and (c.x / .45) ** 2 + (c.y / .2) ** 2 < .8: return '#E3CDB4'
        if c.z > .46: return BERRY
        if .39 < c.z < .46: return TEAL
        return CREAM
    paint(body, col)
    bpy.context.view_layer.update(); V, F = [], []
    for s in (1, -1):                 # the leg openings: the back panel's inside seen through each one, a lens along the leg curve
        hit, loc, nor, _ = body.ray_cast(Vector((s * .25, -2, .16)), Vector((0, 1, 0)))
        nor = nor.normalized(); g = Vector((s * .75, 0, .66)).normalized(); g = (g - nor * g.dot(nor)).normalized(); w = nor.cross(g); base = len(V)
        for k in range(5):
            t = 2 * pi * k / 5; V.append(tuple(loc + nor * .008 + g * cos(t) * .15 + w * sin(t) * .05))
        F.append(tuple(range(base, base + 5)) if g.cross(w).dot(nor) > 0 else tuple(reversed(range(base, base + 5))))
    mk('junk_underpants_legs', V, F, '#D6B997', R, False, (0, 0, 0), recalc=False)
    rim_strand('junk_underpants_weed', .45, .6, -48, R, lambda z: .45 if z > .3 else .33 + .12 * (z - .19) / .11, drop=.3, n=3, sy=.45)
    drip('junk_underpants_drip', (-.04, -.17, .26), R)
    return R

def build_duck():
    """a sun-yellow bath duck: a round body with a raised tail, a round head, a flat two-tone bill, chunky wings and dot eyes"""
    R = junk_root('junk_rubber_duck', (0, 0, .35))
    body = along_x('junk_rubber_duck_body', [(-.37, 0, 0, .43), (-.29, .13, .12, .34), (-.13, .25, .22, .25), (.1, .26, .22, .23), (.25, .18, .15, .24)], 8, R, smooth=60)
    paint(body, lambda c, n: '#F0B323' if n.z < -.5 else SUN)
    head = lathe('junk_rubber_duck_head', [(0, .4), (.12, .43), (.17, .53), (.165, .64), (.1, .72), (0, .74)], 8, R, smooth=60)
    paint(head, lambda c, n: SUN)
    head.data.transform(Matrix.Translation((.17, 0, 0)))
    bill = ring_mesh('junk_rubber_duck_bill', [ring((.28, 0, .56), (1, 0, 0), (.09, .04), 6, (0, 0, 1), 0), ring((.39, 0, .55), (1, 0, 0), (.085, .033), 6, (0, 0, 1), 0), [(.44, 0, .545)]], R, smooth=60)
    paint(bill, lambda c, n: OAKJ if n.z >= -.2 else '#9A6540')
    for s, nm in ((1, 'L'), (-1, 'R')):
        w = fin('junk_rubber_duck_wing_' + nm, [(-.17, .03), (.0, .085), (.1, .035), (-.02, -.06)], '#F0B323', .05, at(0, s * .255, .27, rx=-s * 8, ry=-10), R)
        soften(w, 50)
    hc = Vector((.17, 0, .6)); items = []
    for s in (1, -1):
        d = Vector((.55, s * .78, .3)).normalized(); items.append((tuple(hc + d * .4), tuple(-d), (.03, .026), 5, INKJ))
    decals('junk_rubber_duck_eyes', head, items, R, lift=.004)
    strand('junk_rubber_duck_weed', [(-.17, .2, .33), (-.13, .07, .45), (-.09, -.09, .45), (-.1, -.22, .34)], lambda p: (p[0] + .1, p[1], p[2] - .2), R)
    drip('junk_rubber_duck_drip', (.08, -.29, .14), R)
    return R

def build_sock():
    """a floppy sky sock standing on its foot: a rounded toe, a heel that bulges out at the back of the bend (berry toe and heel), a
    leg, a cuff that steps out from the leg with a rounded lip and a dark opening"""
    R = junk_root('junk_sock', (0, 0, .3))
    path = [(.53, 0, .13), (.44, 0, .13), (.2, 0, .12), (-.05, 0, .16), (-.08, 0, .36), (-.08, 0, .48), (-.08, 0, .515), (-.08, 0, .67)]
    rad = [0, .11, .135, .17, .145, .145, .178, .178]
    walk = tube_rings(path, rad, 6) + [ring((-.08, 0, .6), (0, 0, 1), .12, 6, (0, 1, 0), 0)]   # tip -> cuff lip, then down into the opening
    body = ring_mesh('junk_sock_body', walk, R, cap1=True, smooth=66)
    def col(c, n):
        if c.z > .55 and inside(c, n, -.08): return '#5D8FB8'
        if c.x > .36: return BERRY
        if (Vector(c) - Vector((-.15, 0, .04))).length < .27 and (n.x < .15 or n.z < -.3): return BERRY   # the heel cup
        if c.z > .5: return '#8FC6EE'
        return SKY
    paint(body, col)
    rim_strand('junk_sock_weed', .178, .67, -55, R, lambda z: .178 if z > .5 else .145, drop=.26, n=4).data.transform(Matrix.Translation((-.08, 0, 0)))
    drip('junk_sock_drip', (-.1, -.17, .27), R)
    return R

def build_bucket():
    """a berry sandcastle bucket: a hollow tapered 10-sided shell with a rolled lip and a darker inside, a round sun handle on two pivots"""
    R = junk_root('junk_bucket', (0, 0, .4))
    sh = lathe('junk_bucket_shell', [(.27, 0), (.36, .56), (.41, .6), (.41, .66), (.35, .675), (.27, .12)], 10, R, phase=pi / 10, smooth=50)
    paint(sh, lambda c, n: '#A8343A' if inside(c, n) else ('#D23E44' if c.z > .57 else BERRY))
    hp = [(-.395 * cos(pi * k / 5), 0, .56 + .38 * sin(pi * k / 5)) for k in range(6)]
    paint(ring_mesh('junk_bucket_handle', tube_rings(hp, [.03] * 6, 4, (0, 1, 0), pi / 4), R, smooth=95), lambda c, n: SUN)
    for s, nm in ((1, 'R'), (-1, 'L')):
        p = ring_mesh('junk_bucket_pivot_' + nm, [ring((s * .39, 0, .56), (s, 0, 0), .06, 4, (0, 0, 1), pi / 4), ring((s * .43, 0, .56), (s, 0, 0), .052, 4, (0, 0, 1), pi / 4)], R, cap0=True, cap1=True, smooth=40)
        paint(p, lambda c, n: SUN)
    rim_strand('junk_bucket_weed', .41, .66, -38, R, lerp_wall([(.27, 0), (.36, .56), (.41, .6)]), drop=.36, n=5)
    drip('junk_bucket_drip', (-.13, -.35, .27), R)
    return R

def build_mug():
    """a sky mug: a hollow 8-sided cup with a soft foot bevel, a thick teal rim band rolled over the top, a chunky D handle"""
    R = junk_root('junk_mug', (0, 0, .3))
    cup = lathe('junk_mug_cup', [(.24, 0), (.27, .06), (.275, .39), (.28, .5), (.235, .535), (.205, .46), (.205, .12)], 8, R, phase=pi / 8, smooth=50)
    paint(cup, lambda c, n: '#7FB4D9' if inside(c, n) else (TEAL if c.z > .39 else SKY))
    hd = ring_mesh('junk_mug_handle', tube_rings([(-.255, 0, .43), (-.4, 0, .41), (-.445, 0, .27), (-.4, 0, .145), (-.26, 0, .13)], [(.045, .06)] * 5, 4, (0, 1, 0), pi / 4), R, smooth=95)
    paint(hd, lambda c, n: SKY)
    rim_strand('junk_mug_weed', .28, .535, -32, R, lambda z: .275, drop=.3, n=5)
    drip('junk_mug_drip', (.07, -.3, .24), R)
    return R

def build_bottle():
    """a leaf-green plastic bottle: a 7-sided body with a round shoulder, a short neck and a raised sun cap"""
    R = junk_root('junk_plastic_bottle', (0, 0, .4))
    prof = [(.24, 0), (.26, .47), (.13, .63), (.1, .7), (.125, .71), (.125, .84)]
    b = lathe('junk_plastic_bottle_body', prof, 6, R, phase=0, smooth=66)
    paint(b, lambda c, n: SUN if c.z > .705 else LEAF)
    rim_strand('junk_plastic_bottle_weed', .1, .69, -70, R, lerp_wall(prof[:4]), drop=.36, n=4, wave=12)
    drip('junk_plastic_bottle_drip', (.15, -.25, .3), R)
    return R

def build_sponge():
    """a chunky sun sponge: a rounded 8-sided block with bevelled ends, deeper-amber pores on the top and the front"""
    R = junk_root('junk_sponge', (0, 0, .2))
    body = along_x('junk_sponge_body', [(-.31, .19, .16, .22), (-.24, .25, .22, .23), (.24, .25, .22, .22), (.31, .19, .16, .21)], 8, R, smooth=55)
    paint(body, lambda c, n: '#E8B53E' if n.z < -.5 else SUN)
    pores = [((x, y, 1), (0, 0, -1), (r, r * .8), 5, '#C47A0C') for (x, y, r) in ((-.13, -.06, .08), (.04, .08, .07), (.12, -.11, .075))]
    pores += [((x, -1, z), (0, 1, 0), (r * .85, r), 5, '#C47A0C') for (x, z, r) in ((-.04, .2, .075),)]
    decals('junk_sponge_pores', body, pores, R)
    strand('junk_sponge_weed', [(.2, -.06, .445), (.23, -.24, .39), (.2, -.275, .22)], lambda p: (0, p[1], p[2] - .18), R)
    drip('junk_sponge_drip', (-.27, -.22, .1), R)
    return R

def build_comb():
    """a teal wide-tooth comb standing on its teeth: a thick body with a rounded arched spine and six evenly spaced teeth with
    rounded tips (soft side faces, flat front and back)"""
    R = junk_root('junk_comb', (0, 0, .3))
    spine = along_x('junk_comb_spine', [(-.52, 0, 0, .42), (-.45, .085, .135, .43), (0, .09, .15, .46), (.45, .085, .135, .43), (.52, 0, 0, .42)], 6, R, phase=0, smooth=70)
    paint(spine, lambda c, n: TEAL)
    for k in range(6):                # six evenly spaced capsule teeth, their roots inside the spine
        x = -.375 + k * .15
        paint(ring_mesh('junk_comb_tooth_%d' % (k + 1), tube_rings([(x, 0, .4), (x, 0, .03)], [(.052, .058), (.04, .044)], 5, (0, 1, 0), pi / 2), R, cap1=True, smooth=95), lambda c, n: TEAL)
    strand('junk_comb_weed', [(.27, .095, .45), (.28, .0, .61), (.31, -.105, .48), (.29, -.11, .3)], lambda p: (0, p[1], max(0, p[2] - .42) * 4), R)
    drip('junk_comb_drip', (-.2, -.09, .36), R)
    return R

def build_bowl():
    """a cream bowl: a hollow 9-sided shell on a small foot with a thick berry rim rolled over the top and a warm inside"""
    R = junk_root('junk_bowl', (0, 0, .2))
    sh = lathe('junk_bowl_shell', [(.17, 0), (.37, .15), (.42, .28), (.435, .37), (.37, .395), (.14, .12)], 8, R, phase=pi / 8, smooth=58)
    paint(sh, lambda c, n: '#E9D6BF' if inside(c, n) else (BERRY if c.z > .27 else CREAM))
    rim_strand('junk_bowl_weed', .435, .385, -40, R, lerp_wall([(.17, 0), (.37, .15), (.42, .28), (.435, .37)]), drop=.3, n=5)
    drip('junk_bowl_drip', (-.17, -.31, .16), R)
    return R

def build_junk():
    return [build_boot(), build_underpants(), build_duck(), build_sock(), build_bucket(), build_mug(), build_bottle(), build_sponge(), build_comb(), build_bowl()]


# ------------------------------------------------------------------ build, check, export
for fn in (build_mackerel, build_puffer, build_squid, build_barb, build_perch, build_catfish, build_tilapia, build_snakehead, build_eel, build_mullet, build_mudskipper, build_mudcrab,
           build_anchovy, build_sardine, build_rasbora, build_gourami, build_goldfish, build_carp, build_archerfish, build_barramundi):
    fn()
RODS = build_rods(); BAITS = build_baits(); STALL = build_stall(); SIGN = build_sign(); BOB = build_bobber()
build_junk()

ok = True; report = []
def check(root, lo, hi):
    global ok
    n = tree_tris(root); good = lo <= n <= hi; ok &= good
    report.append('%-12s %4d tris  (%d-%d) %s' % (root.name, n, lo, hi, 'ok' if good else 'OVER/UNDER BUDGET')); return n
for fid, r in FISH.items(): check(r, 150, 400)
for r in RODS: check(r, 40, 150)
for r in BAITS: check(r, 12, 120)
check(STALL, 200, 800); check(SIGN, 120, 300); check(BOB, 20, 150)
for jid, r in JUNK.items(): check(r, 40, JUNK_CAP[jid])
hold = all(any(c.name == jid + '_hold' for c in r.children) for jid, r in JUNK.items()); ok &= hold and len(JUNK) == 10
report.append('junk %d roots, hold empties %s' % (len(JUNK), 'ok' if hold else 'MISSING'))
arms = sorted(o.name for o in FISH['squid'].children if o.name.startswith('squid_arm_'))
tent = sorted(o.name for o in FISH['squid'].children if o.name.startswith('squid_tentacle_'))
sq = len(arms) == 8 and len(tent) == 2 and arms == ['squid_arm_%d' % k for k in range(1, 9)] and tent == ['squid_tentacle_L', 'squid_tentacle_R']
ok &= sq; report.append('squid arms %d %s, tentacles %d %s -> %s' % (len(arms), arms, len(tent), tent, 'ok' if sq else 'FAIL'))
cat = sorted(o.name for o in FISH['catfish'].children if 'barbel' in o.name); ok &= len(cat) == 8; report.append('catfish barbels %d' % len(cat))
crab = [o.name for o in FISH['mudcrab'].children]
legs = [n for n in crab if '_leg_' in n and 'paddle' not in n]; claws = [n for n in crab if 'claw_palm' in n]; pads = [n for n in crab if n.startswith('mudcrab_paddle_') and 'leg' not in n]
cr = len(legs) == 6 and len(claws) == 2 and len(pads) == 2; ok &= cr
report.append('mudcrab claws %d, walking legs %d, paddles %d -> %s' % (len(claws), len(legs), len(pads), 'ok' if cr else 'FAIL'))
for line in report: print('[fishing_lowpoly]', line)

def export(path, roots):
    bpy.ops.object.select_all(action='DESELECT')
    def sel(o):
        o.select_set(True)
        for c in o.children: sel(c)
    for r in roots: sel(r)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=False, export_yup=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_normals=True, export_extras=False)
    print('[fishing_lowpoly] wrote', path, os.path.getsize(path), 'bytes')

if not ok:
    print('[fishing_lowpoly] CHECK FAILED'); sys.exit(1)
if 'fish' in ARGS:   # `-- fish` (2026-12-16, the eight new animals): write ONLY models/fish.glb, rods/props/junk stay byte-identical
    export(HERE + 'models/fish.glb', list(FISH.values()))
else:
  if 'junk' not in ARGS and 'props' not in ARGS:   # `-- junk` / `-- props` write only that GLB (the others stay byte-identical)
    export(HERE + 'models/fish.glb', list(FISH.values()))
    export(HERE + 'models/rods.glb', RODS)
  if 'junk' not in ARGS:
    export(HERE + 'models/fish-props.glb', BAITS + [STALL, SIGN, BOB])
  if 'props' not in ARGS:
    export(HERE + 'models/junk.glb', list(JUNK.values()))

# ------------------------------------------------------------------ contact sheets
def render_sheets():
    out = HERE + 'tools/out/fishing/'; os.makedirs(out, exist_ok=True)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'
    sc.render.film_transparent = False; sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = lin('F5E6D3'); bg.inputs[1].default_value = 1.0
    for nm, rot, e in (('key', (50, 0, -35), 3.2), ('fill', (70, 0, 150), 1.0)):
        L = bpy.data.lights.new(nm, 'SUN'); L.energy = e; o = bpy.data.objects.new(nm, L); COL.objects.link(o); o.rotation_euler = [radians(a) for a in rot]
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; C = bpy.data.objects.new('cam', cam); COL.objects.link(C); sc.camera = C
    def label(txt, loc, size=.12):
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.size = size; cu.align_x = 'CENTER'
        o = bpy.data.objects.new('lbl', cu); COL.objects.link(o); o.location = loc; o.rotation_euler = (radians(90), 0, 0)
        m = bpy.data.materials.new('ink'); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = lin('3A1F08'); cu.materials.append(m); return o
    def shoot(path, rx, ry, cx, cz, scale, view=(-.5, .22)):
        sc.render.resolution_x, sc.render.resolution_y = rx, ry
        C.location = (cx, -10, cz); C.rotation_euler = (radians(90), 0, 0); cam.ortho_scale = scale
        sc.render.filepath = path; bpy.ops.render.render(write_still=True); print('[fishing_lowpoly] render', path)
    def hide_all():
        for o in COL.objects:
            if o.parent is None and o.type == 'EMPTY': o.hide_render = True; [setattr(c, 'hide_render', True) for c in o.children_recursive]
    def show(r):
        r.hide_render = False
        for c in r.children_recursive: c.hide_render = False
    GRID = [['mackerel', 'barb', 'tilapia', 'mullet'], ['puffer', 'perch', 'snakehead', 'mudskipper'], ['squid', 'catfish', 'eel', 'mudcrab'],
            ['anchovy', 'rasbora', 'goldfish', 'archerfish'], ['sardine', 'gourami', 'carp', 'barramundi']]
    # 1) the lineup in the lp-fish-sheet layout, three-quarter view like the fish book
    hide_all(); tmp = []
    for ri, row in enumerate(GRID):
        for ci, fid in enumerate(row):
            r = FISH[fid]; show(r); r.location = (ci * 1.9, 0, -ri * 1.25); r.rotation_euler = (radians(12), 0, radians(-28))
            tmp.append(label(fid, (ci * 1.9, -1, -ri * 1.25 - .52), .1))
    for ci, h in enumerate(['sea', 'creek', 'pond', 'river mouth']): tmp.append(label(h, (ci * 1.9, -1, .62), .14))
    for ri, h in enumerate(['both', 'day', 'night', 'new C', 'new U']): tmp.append(label(h, (-1.25, -1, -ri * 1.25), .14))
    shoot(out + 'fish-sheet-3d.png', 1800, 1400, 2.5, -2.45, 8.2)
    # 2) side, top and front of every animal (feature count check: arms, legs, barbels, fins)
    for ri, row in enumerate(GRID):
        for ci, fid in enumerate(row):
            r = FISH[fid]; r.rotation_euler = (0, 0, 0)
    shoot(out + 'fish-sheet-3d-side.png', 1800, 1400, 2.5, -2.45, 8.2)
    for ri, row in enumerate(GRID):
        for ci, fid in enumerate(row):
            FISH[fid].rotation_euler = (radians(-90), 0, 0)
    shoot(out + 'fish-sheet-3d-top.png', 1800, 1400, 2.5, -2.45, 8.2)
    for o in tmp: bpy.data.objects.remove(o)
    for fid in FISH: FISH[fid].location = (0, 0, 0); FISH[fid].rotation_euler = (0, 0, 0)
    # close-ups of the four busiest builds
    for fid in ('squid', 'mudcrab', 'catfish', 'mudskipper', 'anchovy', 'sardine', 'rasbora', 'gourami', 'goldfish', 'carp', 'archerfish', 'barramundi'):
        hide_all(); show(FISH[fid]); FISH[fid].rotation_euler = (radians(18), 0, radians(-30))
        shoot(out + 'zoom-%s.png' % fid, 900, 700, .05, .0, 1.5); FISH[fid].rotation_euler = (0, 0, 0)
        FISH[fid].rotation_euler = (radians(70), 0, radians(0))
        shoot(out + 'zoom-%s-top.png' % fid, 900, 700, .05, .0, 1.5); FISH[fid].rotation_euler = (0, 0, 0)
    # 3) rods
    hide_all(); tmp = []
    for k, r in enumerate(RODS):
        show(r); r.location = (k * .55, 0, 0); r.rotation_euler = (0, 0, radians(-20)); tmp.append(label(r.name.replace('rod_', ''), (k * .55, -1, -.3), .08))
    shoot(out + 'rods-3d.png', 1600, 900, 1.65, .55, 4.2)
    for o in tmp: bpy.data.objects.remove(o)
    for r in RODS: r.location = (0, 0, 0); r.rotation_euler = (0, 0, 0)
    # 4) props: baits (enlarged x3), the stall, the marker, the bobber (x3)
    hide_all(); tmp = []
    for k, r in enumerate(BAITS):
        show(r); r.location = (-1.6 + k * .55, 0, 1.6); r.scale = (2.4, 2.4, 2.4); r.rotation_euler = (radians(10), 0, radians(-25))
        tmp.append(label(r.name, (-1.6 + k * .55, -1, 1.25), .07))
    show(STALL); STALL.location = (-.6, 0, 0); STALL.rotation_euler = (radians(12), 0, radians(-25)); tmp.append(label('basketStall', (-.6, -1, -.2), .09))
    show(SIGN); SIGN.location = (1.0, 0, -.1); SIGN.scale = (2, 2, 2); SIGN.rotation_euler = (radians(8), 0, radians(-25)); tmp.append(label('fishSign x2', (1., -1, -.25), .09))
    show(BOB); BOB.location = (1.9, 0, .5); BOB.scale = (3, 3, 3); tmp.append(label('bobber x3', (1.9, -1, .1), .08))
    shoot(out + 'props-3d.png', 1600, 1000, .25, 1.05, 4.6)
    for o in tmp: bpy.data.objects.remove(o)

def render_junk():
    """the ten odd finds: one transparent 512px picture each (tools/out/fishing/junk_<id>.png, the 3/4 view the shop and the reveal use;
    scaled to img/items/junk_<id>.png 128px with sips by the caller), then the compare sheet tests/out/junk-models.png: per find the
    junk-v2.png crop, our render at the same size and our render at the 128px shop-icon size, side by side"""
    import numpy as np
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('WJ'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = lin('F5E6D3'); bg.inputs[1].default_value = 1.0
    for nm, rot, e in (('jkey', (50, 0, -35), 2.4), ('jfill', (70, 0, 150), .8)):
        L = bpy.data.lights.new(nm, 'SUN'); L.energy = e; o = bpy.data.objects.new(nm, L); COL.objects.link(o); o.rotation_euler = [radians(a) for a in rot]
    cam = bpy.data.cameras.new('jcam'); cam.type = 'ORTHO'; C = bpy.data.objects.new('jcam', cam); COL.objects.link(C); sc.camera = C
    C.location = (0, -10, 0); C.rotation_euler = (radians(90), 0, 0)
    for o in COL.objects:
        if o.parent is None and o.type == 'EMPTY': o.hide_render = True; [setattr(c, 'hide_render', True) for c in o.children_recursive]
    def show(r, on=True):
        r.hide_render = not on
        for c in r.children_recursive: c.hide_render = not on
    ids = list(JUNK.keys()); view = (radians(10), 0, radians(-24))
    out = HERE + 'tools/out/fishing/'; os.makedirs(out, exist_ok=True); sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = 512
    for jid in ids:
        r = JUNK[jid]; show(r); r.location = (0, 0, 0); r.rotation_euler = view
        bpy.context.view_layer.update()
        pts = [o.matrix_world @ Vector(c) for o in [r] + list(r.children_recursive) if o.type == 'MESH' for c in o.bound_box]
        x0, x1 = min(p.x for p in pts), max(p.x for p in pts); z0, z1 = min(p.z for p in pts), max(p.z for p in pts)
        C.location = ((x0 + x1) / 2, -10, (z0 + z1) / 2); cam.ortho_scale = max(x1 - x0, z1 - z0) * 1.12
        sc.render.filepath = out + jid + '.png'; bpy.ops.render.render(write_still=True); show(r, False); r.rotation_euler = (0, 0, 0)
    print('[fishing_lowpoly] junk icons', out)
    # the compare sheet (numpy; Blender image rows run bottom -> top)
    def load(path):
        im = bpy.data.images.load(path, check_existing=False); W, H = im.size
        a = np.array(im.pixels[:], dtype=np.float32).reshape(H, W, 4)[::-1].copy(); bpy.data.images.remove(im); return a
    def fit(a, S):                                           # box-ish resample to S x S (nearest on a supersampled grid)
        H, W = a.shape[:2]; k = 4; ys = ((np.arange(S * k) + .5) * H / (S * k)).astype(int); xs = ((np.arange(S * k) + .5) * W / (S * k)).astype(int)
        return a[ys][:, xs].reshape(S, k, S, k, 4).mean(axis=(1, 3))
    design = load(HERE + 'design/fishing/junk/junk-v2.png')
    crops = {'boot': (215, 290), 'underpants': (520, 300), 'rubber_duck': (835, 295), 'sock': (1145, 290), 'bucket': (1465, 290),
             'mug': (200, 655), 'plastic_bottle': (520, 650), 'sponge': (835, 660), 'comb': (1148, 660), 'bowl': (1470, 662)}
    S, s = 300, 128; CW, CH = 2 * S + s + 40, S + 20; cream = np.array([.961, .902, .827, 1.0], np.float32)
    sheet = np.ones((CH * 5, CW * 2, 4), np.float32) * cream
    for k, jid in enumerate(ids):
        key = jid.replace('junk_', ''); cx, cy = crops[key]; oy, ox = (k % 5) * CH + 10, (k // 5) * CW + 10
        hh = 150 if cy < 450 else 128; sheet[oy:oy + S, ox:ox + S] = fit(design[cy - hh:cy + hh, cx - hh:cx + hh], S)
        ic = load(out + jid + '.png')
        for (sz, px) in ((S, ox + S + 10), (s, ox + 2 * S + 20)):
            f = fit(ic, sz); al = f[..., 3:4]; y0 = oy + (S - sz) // 2
            sheet[y0:y0 + sz, px:px + sz, :3] = f[..., :3] * al + sheet[y0:y0 + sz, px:px + sz, :3] * (1 - al)
    H, W = sheet.shape[:2]; im = bpy.data.images.new('junksheet', W, H, alpha=True)
    im.pixels.foreach_set(np.ascontiguousarray(sheet[::-1]).ravel()); im.filepath_raw = HERE + 'tests/out/junk-models.png'; im.file_format = 'PNG'; im.save()
    print('[fishing_lowpoly] compare sheet', im.filepath_raw)

def render_sign():
    """tools/out/fishing/fish-sign.png: the sign front-on and turned, on cream, to compare with design/fishing/sign/sign-A.png"""
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = False
    w = bpy.data.worlds.new('WS'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = lin('F5E6D3'); bg.inputs[1].default_value = 1.0
    for nm, rot, e in (('skey', (50, 0, -35), 3.0), ('sfill', (70, 0, 150), 1.0)):
        L = bpy.data.lights.new(nm, 'SUN'); L.energy = e; o = bpy.data.objects.new(nm, L); COL.objects.link(o); o.rotation_euler = [radians(a) for a in rot]
    cam = bpy.data.cameras.new('scam'); cam.type = 'ORTHO'; C = bpy.data.objects.new('scam', cam); COL.objects.link(C); sc.camera = C
    for o in COL.objects:
        if o.parent is None and o.type == 'EMPTY': o.hide_render = True; [setattr(c, 'hide_render', True) for c in o.children_recursive]
    SIGN.hide_render = False
    for c in SIGN.children_recursive: c.hide_render = False
    twin = SIGN.copy(); COL.objects.link(twin)
    for c in SIGN.children:
        k = c.copy(); COL.objects.link(k); k.parent = twin; k.matrix_parent_inverse.identity(); k.hide_render = False
    SIGN.location = (-.5, 0, 0); SIGN.rotation_euler = (radians(6), 0, 0); twin.location = (.5, 0, 0); twin.rotation_euler = (radians(10), 0, radians(-32))
    C.location = (0, -10, .36); C.rotation_euler = (radians(90), 0, 0); cam.ortho_scale = 2.1
    sc.render.resolution_x, sc.render.resolution_y = 1400, 720
    os.makedirs(HERE + 'tools/out/fishing/', exist_ok=True); sc.render.filepath = HERE + 'tools/out/fishing/fish-sign.png'; bpy.ops.render.render(write_still=True)
    print('[fishing_lowpoly] render', sc.render.filepath)

if 'render' in ARGS:
    render_sheets()
if 'sign' in ARGS:
    render_sign()
if 'junk' in ARGS and 'icons' in ARGS:
    render_junk()
print('[fishing_lowpoly] done')
