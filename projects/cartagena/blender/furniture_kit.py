# SPDX-License-Identifier: CC0-1.0
# Cartagena furniture kit: what the room collapse (interior-view) places along walls and in room centres.
# Conventions: Z-up metres, origin at the footprint centre on the floor; a wall piece's BACK faces +y (toward the wall),
# its front -y (into the room). Materials by role, shared with the facades (paint/accent are tinted per house).
#   blender -b --python projects/cartagena/blender/furniture_kit.py -- out/cartagena-furniture.glb
import bpy, os, sys, math, random
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'roadside-inn', 'blender'))
from common import reset, out_path, material, box, uv_box

R = math.radians
rnd = random.Random(5)
reset()
M = {k: material(k, color=c, roughness=r, metallic=mt) for k, c, r, mt in (
    ('wood', (0.16, 0.09, 0.05), 0.6, 0), ('accent', (0.9, 0.9, 0.9), 0.55, 0), ('paint', (0.9, 0.9, 0.9), 0.85, 0),
    ('trim', (0.93, 0.91, 0.86), 0.6, 0), ('iron', (0.03, 0.03, 0.03), 0.4, 0.8), ('tile', (0.55, 0.22, 0.11), 0.75, 0),
    ('cane', (0.72, 0.58, 0.36), 0.8, 0), ('linen', (0.92, 0.9, 0.84), 0.9, 0), ('glass', (0.6, 0.7, 0.75), 0.05, 0.1),
    ('goods', (0.8, 0.3, 0.2), 0.6, 0), ('goods2', (0.2, 0.45, 0.7), 0.6, 0), ('goods3', (0.95, 0.8, 0.25), 0.6, 0), ('stone', (0.62, 0.58, 0.5), 0.9, 0), ('water', (0.05, 0.12, 0.13), 0.05, 0), ('books', (0.8, 0.8, 0.8), 0.7, 0), ('bentwood', (0.06, 0.035, 0.02), 0.45, 0), ('azulejo', (0.95, 0.95, 0.93), 0.2, 0), ('steel', (0.75, 0.76, 0.78), 0.3, 0.9), ('enamel', (0.94, 0.93, 0.9), 0.25, 0), ('dark', (0.02, 0.02, 0.02), 0.5, 0), ('gingham', (0.9, 0.9, 0.9), 0.9, 0), ('label', (0.9, 0.9, 0.9), 0.45, 0), ('bottle', (0.1, 0.22, 0.08), 0.08, 0), ('amber', (0.35, 0.16, 0.03), 0.1, 0), ('brass', (0.62, 0.43, 0.18), 0.32, 0.9), ('plastic', (0.93, 0.92, 0.9), 0.4, 0), ('bladewood', (0.2, 0.11, 0.06), 0.45, 0))}
parts = []
def B(size, center, mat, bevel=0.012, rot=None):
    o = box(f'p{len(parts)}', size, center, M[mat], bevel=min(bevel, min(size) * 0.3) if min(size) > 0.03 else 0, segments=2)
    if rot: o.rotation_euler = rot
    parts.append(o); return o
def C(r, h, center, mat, verts=12, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=verts, location=center, rotation=rot)
    o = bpy.context.object; o.data.materials.append(M[mat]); parts.append(o); return o
def T(r, minor, center, mat, rot=(0, 0, 0), arc=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=minor, major_segments=24, minor_segments=6, location=center, rotation=rot)
    o = bpy.context.object; o.data.materials.append(M[mat]); parts.append(o); return o
BOOK_CELLS = (16, 4)   # the book atlas the viewer draws: 16 x 4 spines (64 x 256 px each); the last cell is page edges
def book_uv(o, cell, flat=False):
    """UVs of one book (a box, local coords): its spine (-y face) onto atlas cell `cell`, along the book's long side;
    its covers onto the spine's plain lower band (same cloth colour), its page edges onto the last cell."""
    me = o.data; uv = me.uv_layers.active or me.uv_layers.new(); cw, ch = 1 / BOOK_CELLS[0], 1 / BOOK_CELLS[1]
    xs = [v.co.x for v in me.vertices]; zs = [v.co.z for v in me.vertices]; ys = [v.co.y for v in me.vertices]
    X0, X1, Z0, Z1, Y0, Y1 = min(xs), max(xs), min(zs), max(zs), min(ys), max(ys)
    def cellrect(c): cx, cy = c % BOOK_CELLS[0], c // BOOK_CELLS[0]; return cx * cw, 1 - (cy + 1) * ch   # u0, v0 (glTF flips v)
    u0, v0 = cellrect(cell); pu, pv = cellrect(BOOK_CELLS[0] * BOOK_CELLS[1] - 1)
    for poly in me.polygons:
        n = poly.normal
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a = (co.x - X0) / max(X1 - X0, 1e-6); b = (co.z - Z0) / max(Z1 - Z0, 1e-6); c = (co.y - Y0) / max(Y1 - Y0, 1e-6)
            if n.y < -0.6:   # the spine
                uv.data[li].uv = (u0 + (b if flat else a) * cw, v0 + (a if flat else b) * ch)
            elif abs(n.x) > 0.6 if not flat else abs(n.z) > 0.6:   # covers: the spine cell's plain foot band
                uv.data[li].uv = (u0 + 0.1 * cw + c * 0.8 * cw, v0 + 0.01 * ch + (b if not flat else a) * 0.04 * ch)
            else: uv.data[li].uv = (pu + 0.1 * cw + a * 0.8 * cw, pv + 0.1 * ch + c * 0.8 * ch)
def finish(name):
    global parts
    for o in parts:
        if o.modifiers:
            with bpy.context.temp_override(object=o, active_object=o):
                for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        if 'book' in o: book_uv(o, o['book'], o.get('flat', False))
        elif 'labelled' in o: pass
        else: uv_box(o, 0.5)
    a = parts[0]
    with bpy.context.temp_override(active_object=a, selected_editable_objects=parts, selected_objects=parts): bpy.ops.object.join()
    a.name = name; a.data.name = name
    bpy.context.scene.cursor.location = (0, 0, 0)
    with bpy.context.temp_override(active_object=a, selected_editable_objects=[a], selected_objects=[a], object=a): bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    for p in a.data.polygons: p.use_smooth = True
    a.data.use_auto_smooth = True; a.data.auto_smooth_angle = R(35)
    parts = []

def tube(points, r=0.017, mat='wood'):
    cu = bpy.data.curves.new('tube', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; cu.resolution_u = 4; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(points) - 1); sp.order_u = 4; sp.use_endpoint_u = True
    for k, (x, y, z) in enumerate(points): sp.points[k].co = (x, y, z, 1)
    o = bpy.data.objects.new('tube', cu); bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))   # the bevelled tube as a mesh
    bpy.data.objects.remove(o); m = bpy.data.objects.new('tube', me); bpy.context.scene.collection.objects.link(m)
    m.data.materials.clear(); m.data.materials.append(M[mat]); parts.append(m); return m
# bed: carved wooden headboard against the wall, posts, a white mattress and pillows (2.0 m long, 1.4 m wide)
B((1.5, 0.08, 1.2), (0, 0.98, 0.6), 'wood'); B((1.5, 0.06, 0.25), (0, 0.98, 1.27), 'wood', rot=(0, 0, 0))
for x in (-0.72, 0.72):
    for y in (-0.98, 0.98): C(0.045, 0.55 if y < 0 else 1.3, (x, y, 0.27 if y < 0 else 0.65), 'wood', 10)
B((1.46, 1.95, 0.08), (0, 0, 0.38), 'wood'); B((1.4, 1.9, 0.2), (0, 0, 0.52), 'linen', 0.05)
for x in (-0.35, 0.35): B((0.55, 0.32, 0.12), (x, 0.72, 0.68), 'linen', 0.05)
B((1.42, 1.1, 0.04), (0, -0.38, 0.63), 'paint', 0.02)
finish('f_bed')
# armario: a tall wardrobe with panelled painted doors and a cornice
B((1.2, 0.6, 2.0), (0, 0, 1.0), 'wood'); B((1.3, 0.66, 0.08), (0, 0, 2.04), 'wood')
for x in (-0.29, 0.29): B((0.55, 0.03, 1.75), (x, -0.31, 1.0), 'accent'); B((0.4, 0.02, 0.6), (x, -0.33, 1.4), 'accent'); B((0.4, 0.02, 0.6), (x, -0.33, 0.62), 'accent'); C(0.015, 0.1, (x * 0.15, -0.35, 1.0), 'iron', 6)
finish('f_wardrobe')
# baúl: a wooden chest with iron bands
B((0.9, 0.5, 0.45), (0, 0, 0.25), 'wood'); B((0.92, 0.52, 0.08), (0, 0, 0.5), 'wood')
for x in (-0.3, 0.3): B((0.04, 0.53, 0.5), (x, 0, 0.27), 'iron')
finish('f_chest')
# dining table (centre piece)
B((1.6, 0.9, 0.05), (0, 0, 0.76), 'wood')
for x in (-0.72, 0.72):
    for y in (-0.36, 0.36): B((0.06, 0.06, 0.74), (x, y, 0.37), 'wood')
finish('f_table')
# silla de comedor: a turned-leg ladder-back chair, cane seat set in a wooden frame, three curved back slats
for x in (-0.19, 0.19):
    C(0.022, 0.44, (x, -0.19, 0.22), 'wood', 10); C(0.018, 0.03, (x, -0.19, 0.3), 'wood', 10)        # front legs, a turned ring
    tube([(x, 0.2, 0.0), (x, 0.205, 0.45), (x, 0.235, 0.75), (x, 0.26, 0.97)], 0.021, 'wood')        # rear leg rising into the back post
for (y0, y1, z) in ((-0.19, 0.2, 0.17), (-0.19, 0.2, 0.17)):
    pass
for x in (-0.19, 0.19): B((0.022, 0.39, 0.022), (x, 0.005, 0.15), 'wood', 0.004)                     # side stretchers
B((0.36, 0.022, 0.022), (0, -0.19, 0.12), 'wood', 0.004)
for (y, w) in ((-0.2, 0.42), (0.2, 0.4)): B((w, 0.04, 0.045), (0, y, 0.445), 'wood', 0.008)          # seat frame
for x in (-0.205, 0.205): B((0.04, 0.38, 0.045), (x, 0, 0.445), 'wood', 0.008)
B((0.37, 0.37, 0.012), (0, 0, 0.455), 'cane', 0)
for z in (0.62, 0.76, 0.9): tube([(-0.19, 0.225 + (z - 0.6) * 0.1, z), (0, 0.25 + (z - 0.6) * 0.1, z), (0.19, 0.225 + (z - 0.6) * 0.1, z)], 0.012 if z < 0.9 else 0.02, 'wood')
finish('f_chair')
# mecedora: a bentwood rocking chair. Each side frame is one continuous bent tube: the rocker runner, up the front
# post, round the armrest loop, down to the seat and up the raked back post; cane seat and back set in the frame.
SIDE = [(0.5, 0.2), (0.3, 0.07), (0.0, 0.03), (-0.3, 0.07), (-0.48, 0.18), (-0.44, 0.38), (-0.4, 0.6), (-0.2, 0.66), (0.08, 0.64), (0.2, 0.52),
        (0.22, 0.44), (0.27, 0.62), (0.33, 0.85), (0.38, 1.08), (0.36, 1.16)]
for x in (-0.25, 0.25): tube([(x, y, z) for (y, z) in SIDE])
for (y, z) in ((0.32, 0.07), (-0.32, 0.07)): C(0.014, 0.5, (0, y, z + 0.02), 'wood', 8, rot=(0, R(90), 0))   # stretchers between the runners
tube([(-0.25, -0.4, 0.43), (0, -0.42, 0.43), (0.25, -0.4, 0.43)], 0.016)                                       # seat front rail
tube([(-0.25, 0.22, 0.45), (0, 0.24, 0.45), (0.25, 0.22, 0.45)], 0.016)                                        # seat back rail
tube([(-0.24, 0.37, 1.1), (0, 0.4, 1.13), (0.24, 0.37, 1.1)], 0.018)                                          # crest rail
B((0.48, 0.62, 0.012), (0, -0.09, 0.445), 'cane', 0, rot=(R(-3), 0, 0))                                       # woven cane seat
B((0.46, 0.012, 0.52), (0, 0.31, 0.82), 'cane', 0, rot=(R(-17), 0, 0))                                        # woven cane back
finish('f_rocker')
# (the hamaca is drawn by the viewer, sized to the span between the two walls it hangs from)
# settee: a wooden sofa with cane back and painted cushions (two wall slots)
B((1.8, 0.65, 0.08), (0, 0, 0.42), 'wood'); B((1.8, 0.06, 0.55), (0, 0.3, 0.75), 'cane')
for x in (-0.88, 0.88): B((0.06, 0.65, 0.65), (x, 0, 0.33), 'wood')
for x in (-0.45, 0.45): B((0.85, 0.55, 0.1), (x, -0.02, 0.51), 'paint', 0.04)
finish('f_sofa')
LABEL_CELLS = (8, 4)   # the label atlas the viewer draws (furniture-mats labelAtlas): 8 x 4 invented brands
def lathe(profile, center=(0, 0, 0), mat='steel', segs=16, label=None):
    """A surface of revolution about z: profile [(r, z)] bottom to top; caps closed where r > 0 at the ends.
    label: an atlas cell; the band's UVs wrap once round (u) and run up the profile (v) inside that cell."""
    import bmesh
    me = bpy.data.meshes.new('lathe'); bm = bmesh.new(); rings = []
    for (r, z) in profile:
        rings.append([bm.verts.new((center[0] + r * math.cos(2 * math.pi * k / segs), center[1] + r * math.sin(2 * math.pi * k / segs), center[2] + z)) for k in range(segs)])
    faces = []
    for a in range(len(rings) - 1):
        for k in range(segs):
            faces.append((a, k, bm.faces.new((rings[a][k], rings[a][(k + 1) % segs], rings[a + 1][(k + 1) % segs], rings[a + 1][k]))))
    if profile[0][0] > 1e-4: bm.faces.new(list(reversed(rings[0])))
    if profile[-1][0] > 1e-4: bm.faces.new(rings[-1])
    if label is not None:
        uvl = bm.loops.layers.uv.new(); cw, ch = 1 / LABEL_CELLS[0], 1 / LABEL_CELLS[1]
        u0, v0 = (label % LABEL_CELLS[0]) * cw, 1 - (label // LABEL_CELLS[0] + 1) * ch
        z0, z1 = profile[0][1], profile[-1][1]
        for (a, k, f) in faces:
            for lp, (ra, kk) in zip(f.loops, ((a, k), (a, k + 1), (a + 1, k + 1), (a + 1, k))):
                lp[uvl].uv = (u0 + cw * (0.01 + 0.98 * kk / segs), v0 + ch * (0.02 + 0.96 * (profile[ra][1] - z0) / max(z1 - z0, 1e-6)))
    bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('lathe', me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(M[mat])
    if label is not None: o['labelled'] = 1
    parts.append(o); return o
def label_face(o, cell):
    """Planar UVs of a box's front (-y) face onto atlas cell `cell`; the other faces onto the cell's plain edge."""
    me = o.data; uv = me.uv_layers.active or me.uv_layers.new(); cw, ch = 1 / LABEL_CELLS[0], 1 / LABEL_CELLS[1]
    u0, v0 = (cell % LABEL_CELLS[0]) * cw, 1 - (cell // LABEL_CELLS[0] + 1) * ch
    xs = [v.co.x for v in me.vertices]; zs = [v.co.z for v in me.vertices]; X0, X1, Z0, Z1 = min(xs), max(xs), min(zs), max(zs)
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a = (co.x - X0) / max(X1 - X0, 1e-6); b = (co.z - Z0) / max(Z1 - Z0, 1e-6)
            uv.data[li].uv = (u0 + cw * (0.02 + 0.96 * a), v0 + ch * (0.02 + 0.96 * b)) if poly.normal.y < -0.6 else (u0 + cw * 0.03, v0 + ch * 0.5)
    o['labelled'] = 1
def cloth_sheet(w, h, center, mat, folds=14, amp=0.018, nx=48, nz=10):
    """A gathered curtain: a grid hanging from its top edge, pleated in x (deeper toward the hem), a slight sway."""
    import bmesh
    me = bpy.data.meshes.new('cloth'); bm = bmesh.new(); vs = []
    for jz in range(nz + 1):
        row = []
        for ix in range(nx + 1):
            t, d = ix / nx, jz / nz   # d: 0 at the rail, 1 at the hem
            y = amp * (0.6 + 0.6 * d) * math.sin(t * folds * 2 * math.pi) + 0.01 * d * math.sin(t * 3.1)
            row.append(bm.verts.new((center[0] - w / 2 + t * w, center[1] + y, center[2] - d * h)))
        vs.append(row)
    uvl = bm.loops.layers.uv.new()
    for jz in range(nz):
        for ix in range(nx):
            f = bm.faces.new((vs[jz][ix], vs[jz + 1][ix], vs[jz + 1][ix + 1], vs[jz][ix + 1]))
            for lp, (a, b) in zip(f.loops, ((ix, jz), (ix, jz + 1), (ix + 1, jz + 1), (ix + 1, jz))): lp[uvl].uv = (a / nx * w * 4, -b / nz * h * 4)   # 25 cm checks
    bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('cloth', me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(M[mat]); o['labelled'] = 1
    o.modifiers.new('solid', 'SOLIDIFY').thickness = 0.004
    parts.append(o); return o
# cocina (mesón): a masonry counter clad in white azulejos, a cloth curtain hiding the shelf underneath (as in most
# Cartagena kitchens), an enamel four-burner gas top with cast-iron grates and knobs, the gas bottle (pipeta) beside it
# on the floor with its regulator and hose.
def counter(w, d=0.62, h=0.88, curtain=True, hole=None):
    """Tiled counter, origin at its footprint centre, back +y. hole: (x0, x1, y0, y1) cut in the top for a sink."""
    B((w, 0.1, h - 0.04), (0, d / 2 - 0.05, (h - 0.04) / 2), 'azulejo', 0.004)                     # back
    for x in (-w / 2 + 0.05, w / 2 - 0.05): B((0.1, d, h - 0.04), (x, 0, (h - 0.04) / 2), 'azulejo', 0.004)   # ends
    B((w - 0.04, d - 0.06, 0.06), (0, 0, 0.03), 'azulejo', 0.004)                                 # plinth
    B((w - 0.2, 0.03, 0.12), (0, -d / 2 + 0.04, h - 0.1), 'azulejo', 0.004)                       # front lintel
    if hole:
        x0, x1, y0, y1 = hole
        for (cx, cw) in (((-w / 2 + x0) / 2, x0 + w / 2), ((x1 + w / 2) / 2, w / 2 - x1)): B((cw, d, 0.05), (cx, 0, h - 0.025), 'azulejo', 0.004)
        B((x1 - x0, y0 + d / 2, 0.05), ((x0 + x1) / 2, (-d / 2 + y0) / 2, h - 0.025), 'azulejo', 0.004); B((x1 - x0, d / 2 - y1, 0.05), ((x0 + x1) / 2, (y1 + d / 2) / 2, h - 0.025), 'azulejo', 0.004)
    else: B((w, d, 0.05), (0, 0, h - 0.025), 'azulejo', 0.004)
    B((w + 0.02, 0.025, 0.04), (0, -d / 2 - 0.005, h - 0.02), 'azulejo', 0.006)                   # bullnose edge
    B((w - 0.2, d - 0.15, 0.025), (0, 0.02, 0.38), 'wood', 0.004)                                 # the shelf inside
    if curtain:   # gingham gathered on a wire under the lintel, hanging to just above the floor (the cortina de mesón)
        C(0.004, w - 0.2, (0, -d / 2 + 0.02, h - 0.17), 'steel', 6, rot=(0, R(90), 0))
        cloth_sheet(w - 0.22, h - 0.22, (0, -d / 2 + 0.035, h - 0.17), 'gingham', folds=int((w - 0.22) / 0.07))
counter(1.6)
SX = -0.32   # the gas top
B((0.6, 0.5, 0.07), (SX, -0.02, 0.915), 'enamel', 0.012); B((0.6, 0.04, 0.12), (SX, 0.21, 0.97), 'enamel', 0.008)
for (dx, dy) in ((-0.14, -0.12), (0.14, -0.12), (-0.14, 0.1), (0.14, 0.1)):
    C(0.045, 0.02, (SX + dx, -0.02 + dy, 0.96), 'dark', 14); C(0.03, 0.012, (SX + dx, -0.02 + dy, 0.972), 'iron', 12)
    T(0.085, 0.006, (SX + dx, -0.02 + dy, 0.985), 'iron')
    for a in (0, 1.5708): B((0.2, 0.012, 0.012), (SX + dx, -0.02 + dy, 0.985), 'iron', 0, rot=(0, 0, a))
for k in range(4): C(0.016, 0.025, (SX - 0.21 + k * 0.14, -0.285, 0.91), 'dark', 10, rot=(R(90), 0, 0))
# the pipeta: a tall steel cylinder with domed top, collar, regulator and a rubber hose up to the stove
C(0.16, 0.7, (0.98, 0.05, 0.37), 'steel', 20)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.16, location=(0.98, 0.05, 0.72), segments=20, ring_count=10); o = bpy.context.object; o.scale = (1, 1, 0.55); o.data.materials.append(M['steel']); parts.append(o)
T(0.11, 0.015, (0.98, 0.05, 0.86), 'steel'); C(0.025, 0.08, (0.98, 0.05, 0.84), 'steel', 10); C(0.035, 0.04, (0.98, 0.0, 0.88), 'dark', 10, rot=(R(90), 0, 0))
tube([(0.98, 0.0, 0.89), (0.95, 0.2, 0.95), (0.8, 0.31, 0.96), (0.3, 0.32, 0.96), (0.0, 0.26, 0.96), (-0.02, 0.22, 0.95)], 0.009, 'dark')   # the hose runs along the back to the stove's inlet
finish('f_stove')
# lavaplatos: the counter with a stainless sink set into it (a real basin, not a plane), drain, a gooseneck faucet with
# two cross handles, a dish rack drying beside it
counter(1.4, hole=(-0.55, 0.0, -0.22, 0.18))
bx0, bx1, by0, by1, bz = -0.55, 0.0, -0.22, 0.18, 0.88
B((bx1 - bx0, by1 - by0, 0.01), ((bx0 + bx1) / 2, (by0 + by1) / 2, bz - 0.2), 'steel', 0)
for (cx, cy, sx, sy) in (((bx0 + bx1) / 2, by0, bx1 - bx0, 0.01), ((bx0 + bx1) / 2, by1, bx1 - bx0, 0.01), (bx0, (by0 + by1) / 2, 0.01, by1 - by0), (bx1, (by0 + by1) / 2, 0.01, by1 - by0)): B((sx, sy, 0.2), (cx, cy, bz - 0.1), 'steel', 0)
B((bx1 - bx0 + 0.06, 0.03, 0.006), ((bx0 + bx1) / 2, by0 - 0.015, bz + 0.003), 'steel', 0); C(0.03, 0.004, ((bx0 + bx1) / 2, (by0 + by1) / 2, bz - 0.193), 'dark', 14)
fx = (bx0 + bx1) / 2
C(0.022, 0.06, (fx, 0.25, bz + 0.03), 'steel', 12)
tube([(fx, 0.25, bz + 0.05), (fx, 0.25, bz + 0.28), (fx, 0.2, bz + 0.36), (fx, 0.1, bz + 0.33), (fx, 0.07, bz + 0.24)], 0.011, 'steel')
for sx in (-0.09, 0.09):
    C(0.018, 0.05, (fx + sx, 0.25, bz + 0.025), 'steel', 10)
    for a in (0, 1.5708): B((0.07, 0.01, 0.01), (fx + sx, 0.25, bz + 0.055), 'steel', 0, rot=(0, 0, a))
for k in range(5): B((0.006, 0.28, 0.12), (0.18 + k * 0.05, 0.0, bz + 0.07), 'steel', 0)   # dish rack wires
for k in range(3): bpy.ops.mesh.primitive_cylinder_add(radius=0.11, depth=0.012, vertices=20, location=(0.24 + k * 0.05, 0.0, bz + 0.11), rotation=(0, R(80), 0)); o = bpy.context.object; o.data.materials.append(M['enamel']); parts.append(o)
finish('f_kitsink')
# tienda counter: wood with a glass display top, sweets jars (two slots)
B((1.8, 0.6, 0.95), (0, 0, 0.48), 'accent'); B((1.8, 0.62, 0.04), (0, 0, 0.97), 'wood'); B((1.6, 0.5, 0.25), (0, 0, 1.12), 'glass')
for k in range(4): C(0.08, 0.18, (-0.6 + k * 0.4, 0, 1.08), ('goods', 'goods2', 'goods3', 'goods')[k], 10)
finish('f_counter')
# shelves: open wooden shelving stocked like a corner tienda: each board one kind of goods faced in runs of the same
# product, two deep: glass soda bottles, tins with wrap labels, bagged rice / sugar / beans, printed cartons, jars.
# Labels come from the viewer's label atlas (invented brands); cells: 0-7 bottles, 8-15 tins, 16-23 bags, 24-31 boxes
B((1.2, 0.4, 0.04), (0, 0, 1.9), 'wood')
for x in (-0.58, 0.58): B((0.04, 0.4, 1.9), (x, 0, 0.95), 'wood')
B((1.16, 0.02, 1.86), (0, 0.19, 0.95), 'wood', 0.002)                                       # back boards
BOTTLE = [(0.0, 0), (0.032, 0), (0.034, 0.01), (0.034, 0.1), (0.03, 0.14), (0.016, 0.19), (0.014, 0.22), (0.016, 0.225), (0.0, 0.228)]
def bottle(x, y, z, cell, glass):
    lathe(BOTTLE, (x, y, z), glass, 12); lathe([(0.0352, 0.035), (0.0352, 0.095)], (x, y, z), 'label', 12, label=cell)
    C(0.017, 0.012, (x, y, z + 0.232), 'steel', 10)
def tin(x, y, z, cell, r=0.04, h=0.11):
    lathe([(0.0, 0), (r - 0.004, 0), (r, 0.006), (r, h - 0.006), (r - 0.004, h), (0.0, h)], (x, y, z), 'steel', 14)
    lathe([(r + 0.001, 0.01), (r + 0.001, h - 0.01)], (x, y, z), 'label', 14, label=cell)
def bag(x, y, z, cell, w=0.16, h=0.24, d=0.08):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2)); o = bpy.context.object; o.scale = (w, d, h)
    bpy.ops.object.transform_apply(scale=True)
    sub = o.modifiers.new('s', 'SUBSURF'); sub.levels = 2
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='s')
    for v in o.data.vertices:   # pillow: bulge in the middle, crimped flat at the top seam
        t = (v.co.z - z) / h; v.co.y = y + (v.co.y - y) * (0.35 + 0.9 * math.sin(math.pi * min(1, max(0, t))) ** 0.6) * (0.25 if t > 0.92 else 1)
    o.data.materials.append(M['label']); label_face(o, cell); o.rotation_euler = (R(rnd.uniform(-4, 4)), 0, R(rnd.uniform(-6, 6))); parts.append(o)
def carton(x, y, z, cell, w, h, d):
    o = B((w, d, h), (x, y, z + h / 2), 'label', 0.003); label_face(o, cell)
def jar(x, y, z, cell):
    lathe([(0.0, 0), (0.036, 0), (0.04, 0.012), (0.04, 0.09), (0.034, 0.105), (0.03, 0.11), (0.0, 0.11)], (x, y, z), 'amber', 12)
    C(0.032, 0.022, (x, y, z + 0.12), rnd.choice(('goods', 'goods2', 'goods3')), 12); lathe([(0.0405, 0.025), (0.0405, 0.075)], (x, y, z), 'label', 12, label=cell)
boards = [0.1, 0.55, 1.0, 1.45]
kinds = ['bags', 'tins', 'bottles', 'boxes']; rnd.shuffle(kinds)
for z, kind in zip(boards, kinds):
    B((1.12, 0.38, 0.03), (0, 0, z), 'wood'); B((1.12, 0.012, 0.035), (0, -0.19, z + 0.02), 'trim', 0)   # price strip
    x, top = -0.53, z + 0.015
    while x < 0.5:
        n = rnd.randint(2, 5)
        if kind == 'bottles':
            cell, glass, step = rnd.randrange(0, 8), rnd.choice(('bottle', 'amber', 'bottle', 'glass')), 0.075
            for k in range(n):
                if x > 0.52: break
                for yy in (-0.1, 0.0, 0.1): bottle(x + 0.035, yy, top, cell, glass)
                x += step
        elif kind == 'tins':
            cell, r_, h_ = rnd.randrange(8, 16), rnd.choice((0.035, 0.04, 0.05)), rnd.choice((0.09, 0.11, 0.14))
            stack = 2 if h_ < 0.12 else 1
            for k in range(n):
                if x + 2 * r_ > 0.55: break
                for yy in (-0.08, 0.04):
                    for st in range(stack): tin(x + r_, yy, top + st * h_, cell, r_, h_)
                x += 2 * r_ + 0.006
        elif kind == 'bags':
            cell, w_, h_ = rnd.randrange(16, 24), rnd.choice((0.14, 0.17)), rnd.choice((0.22, 0.28))
            for k in range(n):
                if x + w_ > 0.55: break
                bag(x + w_ / 2, -0.06, top, cell, w_, h_, 0.075); bag(x + w_ / 2, 0.07, top, cell, w_, h_, 0.075)
                x += w_ + 0.01
        else:
            cell = rnd.randrange(24, 32); w_, h_, d_ = rnd.choice(((0.12, 0.2, 0.06), (0.18, 0.26, 0.07), (0.09, 0.14, 0.09)))
            for k in range(n):
                if x + w_ > 0.55: break
                if rnd.random() < 0.2 and kind == 'boxes': jar(x + 0.045, -0.08, top, rnd.randrange(8, 16)); x += 0.095; continue
                carton(x + w_ / 2, -0.07, top, cell, w_, h_, d_); carton(x + w_ / 2, 0.06, top, cell, w_, h_, d_)
                x += w_ + 0.006
        x += rnd.uniform(0.01, 0.05)
finish('f_shelf')
# drinks cooler: a white upright fridge with a glass door and coloured bottles
B((0.7, 0.65, 1.8), (0, 0, 0.9), 'trim'); B((0.6, 0.02, 1.5), (0, -0.33, 0.95), 'glass')
for z in (0.4, 0.8, 1.2, 1.55):
    for k in range(5): C(0.03, 0.22, (-0.22 + k * 0.11, -0.2, z), ('goods', 'goods2', 'goods3')[k % 3], 8)
finish('f_cooler')
# bodega: stacked crates and a couple of sacks
for (x, y, z) in ((-0.3, 0, 0.2), (0.3, 0, 0.2), (0, 0, 0.6)): B((0.55, 0.45, 0.4), (x, y, z), 'wood', 0.01)
for x in (-0.25, 0.3): bpy.ops.mesh.primitive_uv_sphere_add(radius=0.3, location=(x, -0.45, 0.25)); o = bpy.context.object; o.scale = (1, 0.7, 0.85); o.data.materials.append(M['cane']); parts.append(o)
finish('f_crates')
# desk with a lamp and papers
B((1.2, 0.6, 0.04), (0, 0, 0.76), 'wood')
for x in (-0.56, 0.56): B((0.05, 0.56, 0.74), (x, 0, 0.37), 'wood')
B((0.3, 0.55, 0.6), (0.4, 0, 0.42), 'wood'); B((0.3, 0.22, 0.01), (-0.2, -0.05, 0.79), 'linen'); C(0.07, 0.35, (-0.45, 0.15, 0.95), 'iron', 8)
finish('f_desk')
# ceiling fan (ventilador de techo, every Cartagena room has one): a ceiling canopy, downrod, a domed brass-trimmed
# motor housing, five blade irons out to tapered, pitched hardwood paddles with rounded tips, a switch cup with a frosted
# glass bowl and a pull chain. Origin at the ceiling mount; it hangs along -z. The viewer spins it.
lathe([(0.0, 0.0), (0.075, 0.0), (0.075, -0.012), (0.06, -0.05), (0.02, -0.075), (0.0, -0.075)], mat='plastic', segs=20)
C(0.011, 0.26, (0, 0, -0.2), 'brass', 8)
lathe([(0.0, -0.31), (0.03, -0.31), (0.07, -0.33), (0.115, -0.37), (0.13, -0.405), (0.13, -0.43), (0.12, -0.45), (0.0, -0.45)], mat='plastic', segs=24)
T(0.128, 0.006, (0, 0, -0.415), 'brass')
lathe([(0.0, -0.45), (0.09, -0.45), (0.085, -0.49), (0.06, -0.51), (0.0, -0.51)], mat='brass', segs=20)
lathe([(0.06, -0.505), (0.07, -0.525), (0.068, -0.56), (0.05, -0.585), (0.02, -0.595), (0.0, -0.597)], mat='glass', segs=20)
for (dx, ln) in ((0.025, 0.2), (-0.025, 0.13)):
    C(0.0015, ln, (dx, 0, -0.51 - ln / 2), 'brass', 4); C(0.006, 0.02, (dx, 0, -0.51 - ln), 'brass', 6)
import bmesh
def blade(a):
    me = bpy.data.meshes.new('blade'); bm = bmesh.new()
    out = []
    for k in range(13):   # tapered paddle, narrow at the iron, widening, a rounded tip
        t = k / 12; x = 0.2 + t * 0.44; w = 0.055 + 0.022 * t
        out.append((x, -w))
    for k in range(9):
        ang = -math.pi / 2 + math.pi * k / 8; out.append((0.64 + 0.04 * math.cos(ang), 0.077 * math.sin(ang)))
    for k in range(12, -1, -1):
        t = k / 12; x = 0.2 + t * 0.44; w = 0.055 + 0.022 * t
        out.append((x, w))
    vs = [bm.verts.new((x, y, 0)) for (x, y) in out]; bm.faces.new(vs)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('blade', me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(M['bladewood'])
    sol = o.modifiers.new('s', 'SOLIDIFY'); sol.thickness = 0.008
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier='s')
    o.rotation_euler = (R(12), 0, a); o.location = (0, 0, -0.43); parts.append(o)
    ca, sa = math.cos(a), math.sin(a)   # the blade iron: a bent brass strap from the housing to under the blade
    tube([(ca * 0.11, sa * 0.11, -0.43), (ca * 0.16, sa * 0.16, -0.445), (ca * 0.22, sa * 0.22, -0.44), (ca * 0.3, sa * 0.3, -0.435)], 0.008, 'brass')
for k in range(5): blade(k * 2 * math.pi / 5)
finish('f_fan')

# bookcase (estudio): a panelled case; each shelf holds runs of books standing to the front edge, a series of matching
# height and binding at a time, a leaning book where a run ends short, sometimes a flat stack at an end. Spines carry
# titles from the viewer's book atlas (UVs into a 16 x 4 grid of spines, one cell each).
B((1.0, 0.36, 0.04), (0, 0, 2.0), 'wood'); B((1.06, 0.4, 0.06), (0, 0, 2.05), 'wood', 0.01); B((1.0, 0.02, 2.0), (0, 0.17, 1.0), 'wood')
B((1.04, 0.38, 0.1), (0, 0, 0.05), 'wood', 0.01)
for x in (-0.48, 0.48): B((0.04, 0.36, 2.0), (x, 0, 1.0), 'wood')
FRONT = -0.15
def book(x, z, t, h, d, cell, lean=0.0):
    o = B((t, d, h), (x + t / 2, FRONT + d / 2, z + h / 2), 'books', 0.002)
    o['book'] = cell
    if lean:   # leaning on its neighbour to the left: pivot on the bottom-right edge
        o.rotation_euler = (0, lean, 0); o.location = (x + t / 2 + h / 2 * math.sin(-lean) * 0.98, FRONT + d / 2, z + h / 2 * math.cos(lean) + t / 2 * math.sin(-lean))
    return o
cell = 0
for z in (0.1, 0.48, 0.86, 1.24, 1.62):
    B((0.92, 0.34, 0.025), (0, 0, z), 'wood')
    x, end = -0.455, 0.455
    if rnd.random() < 0.35:   # a flat stack at the right end
        n = rnd.randint(2, 4); w = rnd.uniform(0.17, 0.23)
        for k in range(n):
            o = B((w, rnd.uniform(0.14, 0.18), 0.032), (end - w / 2 - 0.01 + rnd.uniform(-0.01, 0.01), FRONT + 0.09, z + 0.0125 + 0.016 + k * 0.033), 'books', 0.002)
            o['book'] = rnd.randrange(63); o['flat'] = True
        end -= w + 0.03
    while x < end - 0.06:
        series_h = rnd.uniform(0.2, 0.31); series_d = rnd.uniform(0.15, 0.22); n = rnd.randint(3, 9); base = rnd.randrange(63)
        for k in range(n):
            t = rnd.uniform(0.022, 0.045)
            if x + t > end: break
            h = min(0.33, series_h + rnd.uniform(-0.012, 0.012))
            book(x, z + 0.0125, t, h, series_d, (base + (k if rnd.random() < 0.5 else 0)) % 63); x += t + 0.001
        if rnd.random() < 0.12 and x < end - 0.15: x += rnd.uniform(0.04, 0.08)   # a gap where one is out being read
    if end - x > 0.05 and rnd.random() < 0.8:   # the last book leans into the gap
        t = rnd.uniform(0.025, 0.04); h = rnd.uniform(0.2, 0.28); a = -math.asin(min(0.6, (end - x - t) / h)) * 0.9
        book(x, z + 0.0125, t, h, 0.18, rnd.randrange(63), a)
finish('f_bookcase')
# Thonet-style bistro chair (restaurants, cafés): black bentwood, round cane seat, the rear legs bent up into the back
# hoop, an inner loop, a leg ring. The chair the old city's cafés actually use.
RS = 0.205
bpy.ops.mesh.primitive_torus_add(major_radius=RS, minor_radius=0.016, major_segments=32, minor_segments=8, location=(0, 0, 0.455)); o = bpy.context.object; o.data.materials.append(M['bentwood']); parts.append(o)
C(RS - 0.01, 0.012, (0, 0, 0.462), 'cane', 28)
for a in (R(-50), R(-130)):   # front legs, slightly splayed
    x, y = math.cos(a) * RS * 0.82, math.sin(a) * RS * 0.82
    tube([(x * 1.2, y * 1.2, 0.0), (x * 1.08, y * 1.08, 0.22), (x, y, 0.45)], 0.015, 'bentwood')
for sx in (-1, 1):   # rear legs: from the floor, through the seat ring, up into the back hoop
    tube([(sx * 0.17, 0.25, 0.0), (sx * 0.155, 0.19, 0.3), (sx * 0.15, 0.17, 0.46), (sx * 0.155, 0.2, 0.7), (sx * 0.15, 0.23, 0.86)], 0.016, 'bentwood')
tube([(-0.15, 0.23, 0.86), (-0.12, 0.245, 0.92), (0, 0.255, 0.94), (0.12, 0.245, 0.92), (0.15, 0.23, 0.86)], 0.016, 'bentwood')   # the hoop's top
tube([(-0.1, 0.2, 0.5), (-0.11, 0.215, 0.68), (0, 0.23, 0.78), (0.11, 0.215, 0.68), (0.1, 0.2, 0.5)], 0.011, 'bentwood')           # inner loop
bpy.ops.mesh.primitive_torus_add(major_radius=0.17, minor_radius=0.009, major_segments=28, minor_segments=6, location=(0, 0.01, 0.2)); o = bpy.context.object; o.data.materials.append(M['bentwood']); parts.append(o)
finish('f_bistro')
# zaguán bench (escaño): a long wooden bench with a slatted back and turned legs, against the entrance-hall wall
for x in (-0.55, 0.55):
    C(0.025, 0.44, (x, -0.17, 0.22), 'wood', 10); tube([(x, 0.18, 0.0), (x, 0.185, 0.44), (x, 0.21, 0.85)], 0.024, 'wood')
B((1.2, 0.4, 0.04), (0, 0.0, 0.45), 'wood', 0.01); B((1.16, 0.03, 0.06), (0, -0.18, 0.4), 'wood', 0.006)
for z in (0.58, 0.7, 0.82): B((1.12, 0.022, 0.07), (0, 0.2 + (z - 0.45) * 0.05, z), 'wood', 0.006)
B((1.1, 0.025, 0.025), (0, 0.0, 0.12), 'wood', 0.004)
finish('f_bench')
# aljibe: the patio cistern's coral-stone curb (brocal), a plastered drum with a stone lip, a wrought-iron arch with
# a pulley, and a zinc bucket on the rim. Origin at the curb centre.
C(0.62, 0.72, (0, 0, 0.36), 'trim', 28); C(0.7, 0.08, (0, 0, 0.76), 'stone', 28); C(0.5, 0.02, (0, 0, 0.73), 'water', 24)
for x in (-0.6, 0.6): C(0.018, 1.25, (x, 0, 1.38), 'iron', 6)
T(0.6, 0.018, (0, 0, 2.0), 'iron', rot=(R(90), 0, 0)); C(0.07, 0.03, (0, 0, 2.5), 'iron', 12, rot=(R(90), 0, 0))
C(0.004, 1.5, (0.06, 0, 1.78), 'iron', 4)
C(0.12, 0.22, (0.42, 0.42, 0.91), 'iron', 12); T(0.12, 0.008, (0.42, 0.42, 1.03), 'iron')
finish('f_aljibe')
# lavadero: a cast-concrete washing trough: a deep basin on the left (walls, not a plane), a ribbed scrubbing board on the
# right sloping to it, a galvanised pipe with a brass tap, a plastic tub under it
for (cx, cw) in ((-0.53, 0.06), (0.53, 0.06)): B((cw, 0.6, 0.85), (cx, 0, 0.425), 'trim', 0.01)
B((1.12, 0.06, 0.85), (0, 0.27, 0.425), 'trim', 0.01); B((1.12, 0.06, 0.3), (0, -0.27, 0.7), 'trim', 0.01)
B((0.5, 0.48, 0.05), (-0.26, 0, 0.58), 'trim', 0.01)                                                  # basin floor
B((0.06, 0.48, 0.3), (-0.0, 0, 0.7), 'trim', 0.01)                                                    # basin divider
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.27, -0.02, 0.83)); o = bpy.context.object; o.scale = (0.48, 0.5, 0.04); o.rotation_euler = (R(-6), 0, 0); o.data.materials.append(M['stone']); parts.append(o)
for k in range(9): B((0.44, 0.014, 0.014), (0.27, -0.22 + k * 0.05, 0.86 + (0.22 - k * 0.05) * 0.1), 'stone', 0)
C(0.014, 0.5, (-0.26, 0.25, 1.1), 'steel', 8); C(0.014, 0.14, (-0.26, 0.19, 1.33), 'steel', 8, rot=(R(90), 0, 0))
C(0.018, 0.05, (-0.26, 0.12, 1.31), 'goods3', 10); B((0.07, 0.012, 0.012), (-0.26, 0.12, 1.35), 'goods3', 0)
finish('f_lavadero')

# café table: round marble top on a cast-iron pedestal (restaurants, patios)
C(0.38, 0.03, (0, 0, 0.74), 'stone', 24); C(0.03, 0.7, (0, 0, 0.38), 'iron', 8); C(0.22, 0.03, (0, 0, 0.02), 'iron', 16)
for k in range(3): B((0.32, 0.03, 0.02), (math.cos(k * 2.09) * 0.14, math.sin(k * 2.09) * 0.14, 0.05), 'iron', 0, rot=(0, 0, k * 2.09))
finish('f_cafe_table')
# patio parasol: a square canvas umbrella on a timber pole, with a weighted base (origin at the base)
C(0.035, 2.5, (0, 0, 1.25), 'wood', 8); B((0.5, 0.5, 0.08), (0, 0, 0.04), 'stone', 0.01)
bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=1.75, radius2=0.05, depth=0.45, location=(0, 0, 2.4), rotation=(0, 0, R(45))); o = bpy.context.object; o.data.materials.append(M['linen']); parts.append(o)
for k in range(4): B((1.2, 0.02, 0.02), (math.cos(k * 1.5708 + 0.785) * 0.6, math.sin(k * 1.5708 + 0.785) * 0.6, 2.25), 'wood', 0, rot=(0, R(-20), k * 1.5708 + 0.785))
finish('f_parasol')
# toilet: white porcelain pan, cistern against the wall (back +y)
bpy.ops.mesh.primitive_cylinder_add(radius=0.2, depth=0.4, vertices=20, location=(0, -0.08, 0.2)); o = bpy.context.object; o.scale = (0.9, 1.2, 1); o.data.materials.append(M['trim']); parts.append(o)
bpy.ops.mesh.primitive_torus_add(major_radius=0.17, minor_radius=0.03, location=(0, -0.08, 0.41)); o = bpy.context.object; o.scale = (0.95, 1.25, 1); o.data.materials.append(M['trim']); parts.append(o)
B((0.42, 0.18, 0.38), (0, 0.18, 0.62), 'trim', 0.02); B((0.44, 0.2, 0.03), (0, 0.18, 0.82), 'trim', 0.01)
finish('f_toilet')
# washbasin on a pedestal with a mirror above and a tap
C(0.07, 0.75, (0, 0.08, 0.38), 'trim', 12); B((0.5, 0.4, 0.12), (0, 0.0, 0.8), 'trim', 0.03); B((0.38, 0.28, 0.01), (0, -0.01, 0.78), 'trim', 0)
C(0.012, 0.15, (0, 0.14, 0.92), 'iron', 6); B((0.45, 0.02, 0.6), (0, 0.19, 1.45), 'glass', 0.005); B((0.5, 0.025, 0.65), (0, 0.2, 1.45), 'wood', 0.005)
finish('f_sink')

path = out_path(os.path.join(os.path.dirname(__file__), '..', 'out', 'cartagena-furniture.glb'))
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=85)
tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'}
print('EXPORTED', path, os.path.getsize(path), tris)
