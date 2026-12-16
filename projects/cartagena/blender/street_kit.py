# SPDX-License-Identifier: CC0-1.0
# Cartagena street kit: the furniture streetscape() places. Same conventions as kit.py (Z-up, metres, origin at the
# item's footprint centre on the ground, front toward -y), materials by role so the game shares them with the facades.
#   blender -b --python projects/cartagena/blender/street_kit.py -- out/cartagena-street.glb
import bpy, os, sys, math, random
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'roadside-inn', 'blender'))
from common import reset, out_path, material, box, uv_box

R = math.radians
rnd = random.Random(11)
reset()
M = {k: material(k, color=c, roughness=r, metallic=mt) for k, c, r, mt in (
    ('paint', (0.9, 0.9, 0.9), 0.7, 0), ('accent', (0.9, 0.9, 0.9), 0.55, 0), ('trim', (0.93, 0.91, 0.86), 0.5, 0),
    ('wood', (0.16, 0.09, 0.05), 0.6, 0), ('tile', (0.55, 0.22, 0.11), 0.75, 0), ('stone', (0.62, 0.58, 0.5), 0.85, 0),
    ('iron', (0.03, 0.03, 0.03), 0.4, 0.8), ('leaf', (0.07, 0.2, 0.06), 0.9, 0), ('bloom', (0.75, 0.04, 0.4), 0.9, 0),
    ('fruit', (0.9, 0.5, 0.1), 0.6, 0), ('frond', (0.22, 0.38, 0.08), 0.8, 0), ('flame', (0.85, 0.16, 0.04), 0.8, 0),
    ('bark', (0.42, 0.38, 0.33), 0.9, 0), ('ice', (0.85, 0.9, 0.95), 0.2, 0), ('coco', (0.35, 0.55, 0.12), 0.6, 0), ('glass', (0.6, 0.7, 0.75), 0.05, 0.1), ('tfrond', (1, 1, 1), 0.8, 0), ('tcanopy', (1, 1, 1), 0.8, 0),
    ('tfern', (1, 1, 1), 0.8, 0), ('tflame', (1, 1, 1), 0.8, 0), ('tbracts', (1, 1, 1), 0.8, 0),
    ('picoart', (1, 1, 1), 0.35, 0), ('lacquer', (0.015, 0.015, 0.018), 0.18, 0), ('chrome', (0.85, 0.86, 0.88), 0.12, 1.0), ('cone', (0.05, 0.05, 0.05), 0.85, 0), ('bulb', (1.0, 0.85, 0.5), 0.3, 0))}
for k in ('leaf', 'bloom', 'frond', 'flame', 'tfrond', 'tcanopy', 'tfern', 'tflame', 'tbracts'): M[k].use_backface_culling = False

parts = []
def B(size, center, mat, bevel=0.0, rot=None):
    o = box(f'p{len(parts)}', size, center, M[mat], bevel=bevel, segments=2)
    if rot: o.rotation_euler = rot
    parts.append(o); return o
def C(r, h, center, mat, verts=12, rot=(0, 0, 0), r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=verts, location=center, rotation=rot)
    else: bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=h, vertices=verts, location=center, rotation=rot)
    o = bpy.context.object; o.data.materials.append(M[mat]); parts.append(o); return o
def S(r, center, mat, sub=1, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=center); o = bpy.context.object
    o.scale = scale; o.data.materials.append(M[mat]); parts.append(o); return o
def T(r, minor, center, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=minor, major_segments=28, minor_segments=6, location=center, rotation=rot)
    o = bpy.context.object; o.data.materials.append(M[mat]); parts.append(o); return o
def card(x, y, z, s, mat):
    bpy.ops.mesh.primitive_plane_add(size=s, location=(x, y, z), rotation=(rnd.uniform(0, 3.1), rnd.uniform(0, 3.1), rnd.uniform(0, 3.1)))
    o = bpy.context.object; o.data.materials.append(M[mat]); parts.append(o)
def finish(name, project=True):
    global parts
    for o in parts:
        if o.modifiers:
            with bpy.context.temp_override(object=o, active_object=o):
                for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        if project and 'art' not in o: uv_box(o, 0.5)   # per part, before the join, so art panels keep their atlas UVs
    a = parts[0]
    with bpy.context.temp_override(active_object=a, selected_editable_objects=parts, selected_objects=parts): bpy.ops.object.join()
    a.name = name; a.data.name = name
    bpy.context.scene.cursor.location = (0, 0, 0)
    with bpy.context.temp_override(active_object=a, selected_editable_objects=[a], selected_objects=[a], object=a): bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    for p in a.data.polygons: p.use_smooth = True
    a.data.use_auto_smooth = True; a.data.auto_smooth_angle = R(35)
    parts = []

# bistro table: cast-iron foot, column, round marble top
C(0.28, 0.04, (0, 0, 0.02), 'iron', 16, r2=0.22); C(0.035, 0.68, (0, 0, 0.38), 'iron', 10); C(0.1, 0.05, (0, 0, 0.7), 'iron', 12)
C(0.36, 0.03, (0, 0, 0.74), 'trim', 24)
finish('s_table')

# bistro chair: iron frame, wooden seat slats and back
for x in (-0.18, 0.18):
    for y in (-0.18, 0.18): C(0.012, 0.45, (x, y, 0.225), 'iron', 6)
    C(0.012, 0.42, (x, 0.19, 0.66), 'iron', 6, rot=(R(-8), 0, 0))
for k in range(5): B((0.42, 0.07, 0.025), (0, -0.16 + k * 0.08, 0.46), 'wood', 0.005)
for k in range(2): B((0.4, 0.025, 0.06), (0, 0.21 + 0.005 * k, 0.62 + k * 0.17), 'wood', 0.005, rot=(R(-8), 0, 0))
finish('s_chair')

# café umbrella: pole, eight-panel canvas cone (tinted), valance
C(0.022, 2.3, (0, 0, 1.15 + 0.75), 'iron', 8)
C(1.25, 0.42, (0, 0, 2.55 + 0.75), 'paint', 8, r2=0.05)
C(1.26, 0.12, (0, 0, 2.3 + 0.75), 'paint', 8, r2=1.25)
finish('s_umbrella')

# bench: iron end frames with scrolled arms, wooden seat and back slats
for x in (-0.75, 0.75):
    B((0.05, 0.45, 0.05), (x, 0, 0.42), 'iron'); B((0.05, 0.05, 0.42), (x, -0.18, 0.21), 'iron'); B((0.05, 0.05, 0.85), (x, 0.2, 0.43), 'iron', rot=(R(-10), 0, 0))
    B((0.05, 0.45, 0.04), (x, -0.02, 0.66), 'iron')
for k in range(4): B((1.7, 0.09, 0.035), (0, -0.17 + k * 0.105, 0.46), 'wood', 0.008)
for k in range(3): B((1.7, 0.03, 0.09), (0, 0.22 + k * 0.02, 0.62 + k * 0.13), 'wood', 0.008, rot=(R(-10), 0, 0))
finish('s_bench')

# fruit cart: painted wooden box on two wheels with handles, a striped awning, piles of fruit
B((1.5, 0.85, 0.5), (0, 0, 0.75), 'paint', 0.02); B((1.56, 0.9, 0.06), (0, 0, 1.02), 'wood', 0.01)
for x in (-0.45, 0.45):
    C(0.32, 0.05, (x, -0.46, 0.32), 'wood', 16, rot=(R(90), 0, 0)); C(0.32, 0.05, (x, 0.46, 0.32), 'wood', 16, rot=(R(90), 0, 0))
for y in (-0.3, 0.3): B((0.9, 0.04, 0.04), (1.15, y, 0.9), 'wood')
for x, y in ((-0.7, -0.4), (0.7, -0.4), (-0.7, 0.4), (0.7, 0.4)): C(0.02, 1.1, (x, y, 1.6), 'wood', 6)
B((1.6, 1.0, 0.04), (0, 0, 2.17), 'paint', rot=(R(6), 0, 0))
for k in range(70):
    S(0.07 + rnd.random() * 0.03, (rnd.uniform(-0.65, 0.65), rnd.uniform(-0.35, 0.35), 1.1 + rnd.random() * 0.12), 'fruit' if rnd.random() < 0.6 else ('bloom' if rnd.random() < 0.4 else 'leaf'), sub=1)
finish('s_cart')

# litter bin: green-painted steel drum on a post
C(0.22, 0.6, (0, 0, 0.55), 'accent', 14); C(0.23, 0.04, (0, 0, 0.86), 'accent', 14); C(0.03, 0.3, (0, 0, 0.12), 'iron', 6)
finish('s_bin')

# cannon bollard: an old cannon barrel stood muzzle-down, with a ball on the breech (the old city's corner guards)
C(0.13, 0.85, (0, 0, 0.425), 'iron', 14, r2=0.17); C(0.19, 0.06, (0, 0, 0.88), 'iron', 14); S(0.11, (0, 0, 0.98), 'iron', 2)
for z in (0.25, 0.6): C(0.165, 0.04, (0, 0, z), 'iron', 14)
finish('s_bollard')


# ---------------- the barrio: plastic chairs, food carts, the picó, hanging umbrellas ----------------
# monobloc plastic chair (tinted: white, red, blue, green): one-piece seat, flared legs, slotted back
B((0.44, 0.42, 0.04), (0, 0, 0.44), 'paint', 0.015)
for x in (-0.19, 0.19):
    for y in (-0.18, 0.18): C(0.025, 0.46, (x * 1.05, y * 1.05, 0.22), 'paint', 8, r2=0.02)
for k in range(4): B((0.08, 0.03, 0.4), (-0.15 + k * 0.1, 0.2, 0.68), 'paint', 0.01, rot=(R(-12), 0, 0))
B((0.44, 0.035, 0.07), (0, 0.23, 0.9), 'paint', 0.012, rot=(R(-12), 0, 0)); B((0.06, 0.4, 0.04), (-0.21, 0.0, 0.62), 'paint'); B((0.06, 0.4, 0.04), (0.21, 0.0, 0.62), 'paint')
finish('s_plastic_chair')
# plastic table
B((0.75, 0.75, 0.035), (0, 0, 0.72), 'paint', 0.012)
for x in (-0.32, 0.32):
    for y in (-0.32, 0.32): C(0.025, 0.7, (x, y, 0.35), 'paint', 8)
finish('s_plastic_table')
# fritos stall: a cart with a glass display case of arepas and empanadas, a deep fryer pot on a burner, a gas bottle
B((1.3, 0.7, 0.75), (0, 0, 0.55), 'paint', 0.02); B((1.36, 0.76, 0.04), (0, 0, 0.94), 'trim', 0.01)
B((0.8, 0.5, 0.35), (-0.2, 0, 1.13), 'glass', 0.01)
for k in range(10): S(0.06, (-0.5 + (k % 5) * 0.14, -0.1 + (k // 5) * 0.2, 1.0), 'fruit', 1, scale=(1, 1, 0.45))
C(0.22, 0.2, (0.42, 0, 1.06), 'iron', 16); C(0.2, 0.03, (0.42, 0, 1.15), 'fruit', 16); C(0.14, 0.45, (0.42, 0.55, 0.22), 'paint', 12)
for x in (-0.5, 0.5): C(0.18, 0.05, (x, -0.38, 0.18), 'iron', 14, rot=(R(90), 0, 0))
finish('s_fritos')
# raspao cart: an ice block under a towel, a hand shaver, a row of syrup bottles, a parasol
B((1.0, 0.6, 0.6), (0, 0, 0.6), 'paint', 0.02); B((0.4, 0.35, 0.3), (-0.2, 0, 1.05), 'ice', 0.03)
for k in range(5): C(0.035, 0.24, (0.15 + k * 0.08, 0.15, 1.02), ('bloom', 'fruit', 'flame', 'coco', 'ice')[k], 8)
for x in (-0.35, 0.35): C(0.2, 0.05, (x, -0.33, 0.2), 'iron', 14, rot=(R(90), 0, 0))
C(0.02, 1.4, (0.4, -0.2, 1.6), 'iron', 6); C(0.75, 0.25, (0.4, -0.2, 2.35), 'paint', 8, r2=0.03)
finish('s_raspao')
# coconut cart: a wheelbarrow-style cart heaped with green coconuts, a machete board
B((1.1, 0.7, 0.35), (0, 0, 0.6), 'wood', 0.015); C(0.25, 0.08, (0.6, 0, 0.25), 'iron', 14, rot=(0, R(90), 0))
for y in (-0.25, 0.25): B((0.7, 0.05, 0.05), (-0.85, y, 0.7), 'wood')
for k in range(26): S(0.11, (rnd.uniform(-0.45, 0.45), rnd.uniform(-0.28, 0.28), 0.86 + rnd.random() * 0.15), 'coco', 1, scale=(1, 1, 1.15))
finish('s_coco')
# picó: the block-party sound system of the Caribbean coast. A black-lacquered cabinet on casters; a wall of 18" woofers
# (paper cones in chrome rings), a row of chrome horn mouths, and above them the airbrushed name board the picós are
# known by (art atlas drawn by the viewer: 2 x 2 designs, invented names), the same art on the sides, a crown board on
# top and a string of bulbs round the name. Four variants, s_pico .. s_pico_3, one per art cell.
ART = (2, 2)
def art_uv(o, cell, axis='y'):
    """Planar UVs of a box's outward face (-y for the front, +-x for the sides) onto the art atlas cell."""
    me = o.data; uv = me.uv_layers.active or me.uv_layers.new(); cw, ch = 1 / ART[0], 1 / ART[1]
    u0, v0 = (cell % ART[0]) * cw, 1 - (cell // ART[0] + 1) * ch
    xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
    X0, X1, Y0, Y1, Z0, Z1 = min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)
    for poly in me.polygons:
        n = poly.normal
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if axis == 'y' and n.y < -0.6: a = (co.x - X0) / max(X1 - X0, 1e-6)
            elif axis == 'x' and abs(n.x) > 0.6: a = (co.y - Y0) / max(Y1 - Y0, 1e-6) if n.x > 0 else 1 - (co.y - Y0) / max(Y1 - Y0, 1e-6)
            else: uv.data[li].uv = (u0 + cw * 0.02, v0 + ch * 0.02); continue
            b = (co.z - Z0) / max(Z1 - Z0, 1e-6); uv.data[li].uv = (u0 + cw * (0.01 + 0.98 * a), v0 + ch * (0.01 + 0.98 * b))
    o['art'] = 1
def woofer(x, z, r, y):
    T(r * 1.04, 0.022, (x, y - 0.01, z), 'chrome', rot=(R(90), 0, 0))                                   # trim ring
    bpy.ops.mesh.primitive_cone_add(radius1=r * 0.95, radius2=r * 0.25, depth=r * 0.45, vertices=28, location=(x, y + r * 0.22, z), rotation=(R(-90), 0, 0))
    o = bpy.context.object; o.data.materials.append(M['cone']); parts.append(o)                       # the paper cone
    T(r * 0.95, 0.025, (x, y + 0.005, z), 'cone', rot=(R(90), 0, 0))                                    # rubber surround
    S(r * 0.27, (x, y + r * 0.42, z), 'lacquer', 2, scale=(1, 0.45, 1))                                 # dust cap
def horn(x, z, y):
    bpy.ops.mesh.primitive_cone_add(radius1=0.15, radius2=0.04, depth=0.32, vertices=4, location=(x, y + 0.16, z), rotation=(R(-90), 0, R(45)))
    o = bpy.context.object; o.scale = (1.35, 1, 0.75); o.data.materials.append(M['chrome']); parts.append(o)
    B((0.31, 0.02, 0.17), (x, y - 0.005, z), 'chrome', 0.004)
    B((0.27, 0.02, 0.13), (x, y + 0.002, z), 'cone', 0)
for v in range(4):
    W, D, Hc = 1.9, 1.0, 2.25
    for (x, y) in ((-0.8, -0.38), (0.8, -0.38), (-0.8, 0.38), (0.8, 0.38)):
        C(0.06, 0.04, (x, y, 0.1), 'lacquer', 10, rot=(0, R(90), 0)); B((0.06, 0.1, 0.06), (x, y, 0.15), 'chrome')
    B((W, D, 0.08), (0, 0, 0.2), 'lacquer', 0.01)                                                       # base board
    B((W, D, Hc), (0, 0, 0.24 + Hc / 2), 'lacquer', 0.03)                                               # cabinet
    yF = -D / 2
    B((W - 0.08, 0.02, 1.35), (0, yF - 0.005, 0.3 + 0.675), 'cone', 0)                                 # baffle
    for x in (-0.45, 0.45):
        for z in (0.68, 1.36): woofer(x, z, 0.29, yF - 0.02)
    for k in range(4): horn(-0.66 + k * 0.44, 1.86, yF - 0.02)
    B((W + 0.02, 0.03, 0.03), (0, yF - 0.02, 1.67), 'chrome', 0.005); B((W + 0.02, 0.03, 0.03), (0, yF - 0.02, 2.04), 'chrome', 0.005)
    # the name board: wider than the cabinet, leaning out a little, chrome frame, bulbs
    o = B((W + 0.3, 0.06, 0.95), (0, yF - 0.06, 2.62), 'picoart', 0.01, rot=(R(-4), 0, 0)); art_uv(o, v)
    for z in (2.13, 3.11): B((W + 0.36, 0.05, 0.04), (0, yF - 0.09, z), 'chrome', 0.006)
    for x in (-(W + 0.3) / 2 - 0.02, (W + 0.3) / 2 + 0.02): B((0.04, 0.05, 1.02), (x, yF - 0.09, 2.62), 'chrome', 0.006)
    for k in range(13):
        S(0.025, (-(W + 0.2) / 2 + k * (W + 0.2) / 12, yF - 0.13, 3.12), 'bulb', 1)
        S(0.025, (-(W + 0.2) / 2 + k * (W + 0.2) / 12, yF - 0.12, 2.12), 'bulb', 1)
    B((W, D - 0.1, 0.9), (0, 0.06, 2.49 + 0.45), 'lacquer', 0.02)                                       # the upper box behind the board
    for sx in (-1, 1):   # side art on the main cabinet
        o = B((0.02, D - 0.12, 1.5), (sx * (W / 2 + 0.01), 0, 1.2), 'picoart', 0, ); art_uv(o, v, 'x')
    # crown: a stepped board on top
    B((W + 0.1, 0.12, 0.22), (0, yF + 0.0, 3.25), 'lacquer', 0.02); B((W * 0.6, 0.1, 0.18), (0, yF + 0.0, 3.45), 'lacquer', 0.02)
    B((W * 0.62, 0.02, 0.03), (0, yF - 0.06, 3.54), 'chrome', 0.004)
    finish('s_pico' if v == 0 else f's_pico_{v}')
# hanging umbrella: open, upside down a little, for the canopy over an alley
C(0.55, 0.22, (0, 0, 0.11), 'paint', 8, r2=0.03); C(0.012, 0.75, (0, 0, -0.3), 'iron', 6)
finish('s_umbrella_hang')

# ---------------- trees, shrubs and a low fence for the plaza gardens ----------------
def mesh_part(verts, faces, uvs, mat, tint=True):
    """A mesh from raw verts/faces with per-loop UVs (for textured foliage strips and cards)."""
    me = bpy.data.meshes.new('m'); me.from_pydata(verts, [], faces); me.update()
    uv = me.uv_layers.new(); 
    for poly in me.polygons:
        for li, vi in zip(poly.loop_indices, poly.vertices): uv.data[li].uv = uvs[vi]
    if tint:   # one colour per card: brightness and a little hue jitter, so a crown isn't one flat green
        ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); b = rnd.uniform(0.72, 1.12); h = rnd.uniform(-0.06, 0.06)
        col = (min(1, b * (1 + h)), min(1, b), min(1, b * (1 - h)), 1)
        for li in range(len(me.loops)): ca.data[li].color = col
    o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(M[mat]); parts.append(o); return o
def frond(cx, cy, cz, ang, tilt, length, width, droop=0.9, mat='tfrond'):
    """A palm frond: a curved strip along an arching midrib, V-folded along it, textured with leaflets (alpha-cut)."""
    dx, dy, px, py, seg = math.cos(ang), math.sin(ang), -math.sin(ang), math.cos(ang), 10
    verts, uvs, faces = [], [], []
    for k in range(seg + 1):
        t = k / seg; d = t * length * math.cos(R(tilt)); z = cz + math.sin(R(tilt)) * t * length - droop * t * t * length * 0.6
        w = width * (math.sin(math.pi * min(1, t * 1.1)) ** 0.6) * 0.5 + 0.02; twist = rnd.uniform(-0.05, 0.05)
        x, y = cx + dx * d, cy + dy * d
        for side, u in ((-1, 0.0), (0, 0.5), (1, 1.0)):
            verts.append((x + px * w * side, y + py * w * side, z - (0.18 * w if side else 0) + twist * side)); uvs.append((u, t))
    for k in range(seg):
        a0 = k * 3
        faces += [(a0, a0 + 1, a0 + 4, a0 + 3), (a0 + 1, a0 + 2, a0 + 5, a0 + 4)]
    mesh_part(verts, faces, uvs, mat)
def leafcard(x, y, z, size, mat, flat=0.3):
    """A canopy card: mostly horizontal (leaves face the sky), random yaw, a little tilt; UVs 0..1 for a cluster texture."""
    yaw, tx, ty = rnd.uniform(0, 6.28), rnd.uniform(-1.6, 1.6) * (1 - flat), rnd.uniform(-1.6, 1.6) * (1 - flat)
    h = size / 2; pts = []
    for (u, v) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        lx, ly = u * h, v * h; lz = lx * tx + ly * ty
        pts.append((x + lx * math.cos(yaw) - ly * math.sin(yaw), y + lx * math.sin(yaw) + ly * math.cos(yaw), z + lz))
    mesh_part(pts, [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)], mat)
def trunk(h, r0, r1, bend=0.0, segs=8, mat='bark'):
    for k in range(segs):
        z0, z1 = h * k / segs, h * (k + 1) / segs; x0, x1 = bend * (k / segs) ** 2, bend * ((k + 1) / segs) ** 2
        r = r0 + (r1 - r0) * (k + 0.5) / segs + (0.04 if k == 0 else 0)
        o = C(r, h / segs + 0.03, ((x0 + x1) / 2, 0, (z0 + z1) / 2), mat, 12); o.rotation_euler = (0, math.atan2(x1 - x0, h / segs), 0)
# royal palm: a smooth grey column swelling low, a green crownshaft, a crown of long arching fronds
trunk(13.0, 0.32, 0.22); C(0.25, 1.7, (0, 0, 13.85), 'coco', 12)
for k in range(16): frond(0, 0, 14.6, k * 6.28 / 16 + rnd.random() * 0.25, 48 - (k % 4) * 18, 4.4, 1.7, droop=1.0)
finish('s_palm_real', project=False)
# coconut palm: a leaning, curving trunk, a looser drooping crown, a cluster of nuts
trunk(9.0, 0.24, 0.17, bend=1.6)
for k in range(13): frond(1.6, 0, 9.1, k * 6.28 / 13 + rnd.random() * 0.3, 40 - (k % 3) * 22, 3.8, 1.5, droop=1.3)
for k in range(7): S(0.14, (1.6 + rnd.uniform(-0.22, 0.22), rnd.uniform(-0.22, 0.22), 8.75), 'coco', 1)
finish('s_palm_coco', project=False)
def clump(cx, cy, cz, r, n, size, mats, flat=0.3, squash=0.6):
    """A leaf clump: n small cards scattered in a squashed sphere (crowns are made of these, not of big plates)."""
    for _ in range(n):
        u, v, w = rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1); l = math.sqrt(u * u + v * v + w * w) or 1; k = r * rnd.random() ** 0.5
        leafcard(cx + u / l * k, cy + v / l * k, cz + w / l * k * squash, size * rnd.uniform(0.75, 1.25), mats(), flat)
def limb(points, r0, r1, mat='bark'):
    """A tapered, curving branch: a NURBS tube through `points`, radius r0 at the base to r1 at the tip."""
    cu = bpy.data.curves.new('limb', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1.0; cu.bevel_resolution = 1; cu.resolution_u = 3; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(points) - 1); sp.order_u = min(4, len(points)); sp.use_endpoint_u = True
    for k, (x, y, z) in enumerate(points): sp.points[k].co = (x, y, z, 1); sp.points[k].radius = r0 + (r1 - r0) * k / (len(points) - 1)
    o = bpy.data.objects.new('limb', cu); bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o); m = bpy.data.objects.new('limb', me); bpy.context.scene.collection.objects.link(m)
    m.data.materials.clear(); m.data.materials.append(M[mat]); uv_box(m, 1.5); parts.append(m); return m
def bough(a, z0, length, rise, r0, kids=2, droop=0.15):
    """A main branch leaving the trunk at angle `a`, rising then levelling, with smaller side branches; returns tip points."""
    ca, sa = math.cos(a), math.sin(a); pts = []
    for k in range(5):
        t = k / 4; d = 0.15 + length * t; pts.append((ca * d + rnd.uniform(-0.08, 0.08) * t, sa * d + rnd.uniform(-0.08, 0.08) * t, z0 + rise * math.sin(t * 1.9) - droop * t * t))
    limb(pts, r0, r0 * 0.25); tips = [pts[-1]]
    for c in range(kids):
        t = 0.45 + 0.35 * c / max(1, kids - 1); bx, by, bz = pts[int(t * 4)]; b = a + rnd.choice((-1, 1)) * rnd.uniform(0.5, 0.9); L2 = length * 0.45
        q = [(bx, by, bz), (bx + math.cos(b) * L2 * 0.5, by + math.sin(b) * L2 * 0.5, bz + 0.25), (bx + math.cos(b) * L2, by + math.sin(b) * L2, bz + 0.3)]
        limb(q, r0 * 0.45, r0 * 0.12); tips.append(q[-1]); tips.append(q[1])
    return tips
# almendro (tropical almond): a short trunk, tiers of horizontal branches, leaf clumps along and at the tips
trunk(3.2, 0.3, 0.22)
for tier, (z, rad) in enumerate(((3.5, 3.6), (4.9, 3.0), (6.2, 2.2), (7.2, 1.3))):
    nb = 5 + tier
    for k in range(nb):
        a = k * 6.28 / nb + tier * 0.5 + rnd.uniform(-0.2, 0.2)
        for (tx, ty, tz) in bough(a, z - 0.25, rad, 0.35, 0.11 - tier * 0.015, kids=2 if tier < 3 else 1):   # leaves where the twigs are
            clump(tx, ty, tz + 0.15, 0.8, 9, 0.62, lambda: 'tcanopy', flat=0.55, squash=0.45)
finish('s_almendro', project=False)
# flamboyán: a short trunk splitting into limbs under a wide umbrella dome of clumps: feathery leaves, red-orange bloom
trunk(2.6, 0.32, 0.26)
for k in range(6):
    a = k * 1.047 + rnd.uniform(-0.2, 0.2); ca, sa = math.cos(a), math.sin(a)   # limbs fork up and out under the umbrella
    limb([(ca * 0.1, sa * 0.1, 2.4), (ca * 0.9, sa * 0.9, 3.4), (ca * 2.1, sa * 2.1, 4.5), (ca * 3.3, sa * 3.3, 5.1)], 0.16, 0.05)
for j in range(46):
    a, rr = rnd.uniform(0, 6.28), 5.0 * math.sqrt(rnd.random())
    clump(math.cos(a) * rr, math.sin(a) * rr, 5.4 + (1 - (rr / 5.0) ** 2) * 1.0, 0.85, 8, 0.75, lambda: 'tflame' if rnd.random() < 0.5 else 'tfern', flat=0.5, squash=0.4)
finish('s_flamboyan', project=False)
# shrub: a clipped mound of small clumps with bougainvillea through it
for j in range(7):
    a, rr = rnd.uniform(0, 6.28), 0.45 * math.sqrt(rnd.random())
    clump(math.cos(a) * rr, math.sin(a) * rr, 0.45 + rnd.random() * 0.3, 0.35, 8, 0.38, lambda: 'tbracts' if rnd.random() < 0.3 else 'tcanopy', flat=0.1, squash=0.8)
finish('s_shrub', project=False)
# planter: a terracotta pot with a leafy shrub and bougainvillea (textured leaf clumps)
C(0.26, 0.42, (0, 0, 0.21), 'tile', 16, r2=0.32); C(0.34, 0.06, (0, 0, 0.44), 'tile', 16)
for j in range(5): clump(rnd.gauss(0, 0.1), rnd.gauss(0, 0.1), 0.75 + rnd.random() * 0.25, 0.3, 8, 0.32, lambda: 'tbracts' if rnd.random() < 0.25 else 'tcanopy', flat=0.1, squash=0.9)
finish('s_planter', project=False)

# low iron fence: a 2 m panel of spear-topped bars between two posts (gardens fenced against goats, once)
for x in (-1.0, 1.0): B((0.06, 0.06, 0.9), (x, 0, 0.45), 'iron')
for z in (0.12, 0.7): B((2.0, 0.025, 0.025), (0, 0, z), 'iron')
for k in range(15): C(0.01, 0.75, (-0.93 + k * 0.133, 0, 0.45), 'iron', 6); C(0.025, 0.06, (-0.93 + k * 0.133, 0, 0.85), 'iron', 6, r2=0.0)
finish('s_fence')

path = out_path(os.path.join(os.path.dirname(__file__), '..', 'out', 'cartagena-street.glb'))
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=85)
tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'}
print('EXPORTED', path, os.path.getsize(path), tris)
