# SPDX-License-Identifier: CC0-1.0
# Cartagena facade kit: colonial street-front modules on a bay grid, with variants, for building-wfc.
#   blender -b --python projects/cartagena/blender/kit.py -- out/cartagena-kit.glb
# Writes the GLB (one object per module, named by mesh id, origin at the module's front-bottom-left corner) and
# cartagena-tiles.json beside it (the WFC tile table). Module frame (Blender, Z-up): x 0..BAY across the facade,
# z 0..row height, front face at y = 0, wall body toward +y. glTF turns +y into three's -z (facade faces +z).
# Tinted per building by the game: 'paint' (wall), 'plinth' (base band), 'accent' (doors, shutters, balcony wood).
import bpy, mathutils, os, sys, json, math, random
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'roadside-inn', 'blender'))
from common import reset, out_path, material, box, uv_box
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', '..', 'parts', 'upstream', 'yunfanye-openhouse-3d'))
from archviz.mesh import MB

BAY, GH, UH, TH, WALL, PL = 3.6, 4.6, 3.8, 1.1, 0.42, 0.95   # PL: plinth band height
R = math.radians
rnd = random.Random(7)
reset()
M = {k: material(k, color=c, roughness=r, metallic=mt) for k, c, r, mt in (
    ('paint', (0.92, 0.92, 0.9), 0.85, 0), ('plinth', (0.6, 0.15, 0.15), 0.8, 0), ('accent', (0.9, 0.9, 0.9), 0.55, 0),
    ('trim', (0.93, 0.91, 0.86), 0.7, 0), ('wood', (0.16, 0.09, 0.05), 0.6, 0), ('tile', (0.55, 0.22, 0.11), 0.75, 0),
    ('stone', (0.62, 0.58, 0.5), 0.85, 0), ('iron', (0.03, 0.03, 0.03), 0.4, 0.8), ('glass', (0.02, 0.025, 0.03), 0.06, 0.3),
    ('glow', (0.9, 0.45, 0.18), 1.0, 0), ('lamp', (1.0, 0.75, 0.4), 1.0, 0), ('leaf', (0.07, 0.2, 0.06), 0.9, 0),
    ('bloom', (0.75, 0.04, 0.4), 0.9, 0), ('tcanopy', (1, 1, 1), 0.8, 0), ('tbracts', (1, 1, 1), 0.8, 0))}
for k, strength in (('glow', 0.9), ('lamp', 14.0)):
    n = M[k].node_tree.nodes['Principled BSDF']
    n.inputs['Emission Color'].default_value = (*n.inputs['Base Color'].default_value[:3], 1)
    n.inputs['Emission Strength'].default_value = strength
for k in ('leaf', 'bloom', 'tcanopy', 'tbracts'): M[k].use_backface_culling = False

parts = []
BEVEL = {'paint': 0.03, 'plinth': 0.025, 'trim': 0.02, 'stone': 0.03, 'accent': 0.008, 'wood': 0.01}
def B(size, center, mat, bevel=None):
    """Box with softened edges by default (hand-plastered walls and worn trim never have knife edges)."""
    bv = BEVEL.get(mat, 0.0) if bevel is None else bevel
    bv = min(bv, min(size) * 0.3) if min(size) >= 0.06 else 0.0  # thin slats and rails stay sharp (triangle budget)
    o = box(f'p{len(parts)}', size, center, M[mat], bevel=bv, segments=2)
    if bv: o.modifiers['bevel'].limit_method = 'ANGLE'; o.modifiers['bevel'].harden_normals = False
    parts.append(o); return o
def C(r, h, center, mat, verts=8, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=verts, location=center, rotation=rot)
    o = bpy.context.object; o.data.materials.append(M[mat]); parts.append(o); return o
def carve(target, cutter):
    mod = target.modifiers.new('carve', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cutter; mod.solver = 'EXACT'
    with bpy.context.temp_override(object=target, active_object=target): bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter)
def cutter_box(size, center):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center); o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return o
def cutter_cyl(r, center, depth=2.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=32, location=center, rotation=(R(90), 0, 0)); return bpy.context.object

def finish(name, project=True):
    """Join the parts into one object named `name`, origin at the world origin (the module corner)."""
    global parts
    a = parts[0]
    for o in parts:  # bake bevel modifiers before joining (join drops them on non-active objects)
        if o.modifiers:
            with bpy.context.temp_override(object=o, active_object=o):
                for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    with bpy.context.temp_override(active_object=a, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    a.name = name; a.data.name = name
    bpy.context.scene.cursor.location = (0, 0, 0)
    with bpy.context.temp_override(active_object=a, selected_editable_objects=[a], selected_objects=[a], object=a):
        bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    for poly in a.data.polygons: poly.use_smooth = True
    a.data.use_auto_smooth = True; a.data.auto_smooth_angle = R(40)
    if project: uv_box(a, 0.5)
    parts = []
    return a

# ---------------- building blocks ----------------
def wall(h, ox=None, ow=0, oz=0, oh=0, arch=False, plinth=False, glow=True):
    """One bay of wall, optional opening (square or round-headed), optional coloured plinth band."""
    # flush, no bevel: modules butt against their neighbours, and a bevelled slab drew a groove at every bay and storey
    w = B((BAY, WALL, h), (BAY / 2, WALL / 2, h / 2), 'paint', bevel=0)
    if ox is not None:
        if arch:
            r = ow / 2
            carve(w, cutter_box((ow, 2, oh - r), (ox, 0, oz + (oh - r) / 2)))
            carve(w, cutter_cyl(r, (ox, 0, oz + oh - r)))
        else:
            carve(w, cutter_box((ow, 2, oh), (ox, 0, oz + oh / 2)))
        if glow: B((ow, 0.02, oh), (ox, WALL - 0.01, oz + oh / 2), 'glow')     # lit room at the back of the reveal
    if plinth:
        p = B((BAY, 0.05, PL), (BAY / 2, -0.025, PL / 2), 'plinth', bevel=0)
        if ox is not None and oz < PL: carve(p, cutter_box((ow + 0.02, 1, PL + 0.2), (ox, 0, PL / 2)))
        cap = B((BAY, 0.08, 0.06), (BAY / 2, -0.04, PL + 0.03), 'trim', bevel=0)   # plinth cap moulding (flush: it runs on)
        if ox is not None and oz < PL: carve(cap, cutter_box((ow + 0.02, 1, 0.3), (ox, 0, PL)))

def surround(ox, ow, oz, oh, w=0.16, d=0.06, head=True, arch=False):
    """Moulded trim around an opening, proud of the wall: jambs, a head (or an archivolt and keystone)."""
    spring = oz + oh - (ow / 2 if arch else 0)
    jamb = spring - oz + (0 if arch else w)
    for s in (-1, 1): B((w, d, jamb), (ox + s * (ow / 2 + w / 2), -d / 2, oz + jamb / 2), 'trim')
    if arch:
        ring = C(ow / 2 + w, d, (ox, -d / 2, spring), 'trim', verts=32, rot=(R(90), 0, 0))
        carve(ring, cutter_cyl(ow / 2, (ox, 0, spring)))
        carve(ring, cutter_box((ow + 2 * w + 0.2, 1, ow), (ox, 0, spring - ow / 2)))
        B((0.22, d + 0.04, 0.34), (ox, -(d + 0.04) / 2, spring + ow / 2 + w / 2), 'trim')   # keystone
    elif head:
        B((ow + 2 * w + 0.14, d + 0.07, w * 1.3), (ox, -(d + 0.07) / 2, oz + oh + w * 0.65), 'trim')
        B((ow + 2 * w + 0.26, d + 0.12, 0.06), (ox, -(d + 0.12) / 2, oz + oh + w * 1.33), 'trim')

def french(ox, ow, oz, oh, y=0.24, panes=4):
    B((ow, 0.04, oh), (ox, y + 0.03, oz + oh / 2), 'glass')
    for dx in (-ow / 2 + 0.04, 0, ow / 2 - 0.04): B((0.08, 0.07, oh), (ox + dx, y, oz + oh / 2), 'accent')
    for k in range(panes + 1): B((ow, 0.07, 0.06), (ox, y, oz + 0.03 + k * (oh - 0.06) / panes), 'accent')

def shutters(ox, ow, oz, oh, louvres=True):
    for s in (-1, 1):
        cx = ox + s * (ow * 0.75 + 0.05)
        B((ow / 2, 0.05, oh), (cx, -0.03, oz + oh / 2), 'accent')
        if louvres:
            for k in range(1, 12): B((ow / 2 - 0.1, 0.035, 0.03), (cx, -0.07, oz + k * oh / 12), 'accent')
        else:
            for z in (0.3, 0.7): B((ow / 2 - 0.12, 0.03, oh * 0.32), (cx, -0.065, oz + oh * z), 'accent', bevel=0.015)

def baluster(x, y, z, h, r=0.04, mat='trim'):
    """Turned hardwood on a continuous profile, shared by rejas and balcony rails."""
    profile = [(1.16, 0), (1.16, .11), (.78, .14), (.72, .22),
               (1.14, .42), (1.06, .51), (.58, .70), (.58, .82),
               (1.0, .86), (1.0, .91), (.73, .94), (.73, 1)]
    mesh = MB()
    mesh.lathe(x, y, z, [(r * radius, h * height) for radius, height in profile], seg=8)
    parts.append(mesh.build(f'p{len(parts)}', M[mat], coll='Turned wood', recalc=False))


def corbel(x, y, z, depth, mat, w=0.16):
    """Stepped carved bracket under a balcony, wall at +y, projecting toward -y."""
    for k in range(3):
        d = depth * (1 - k * 0.3); B((w, d, 0.12), (x, -d / 2 + 0.02, z - 0.06 - k * 0.12), mat)

def portada(ox, ow, oh, arch):
    """Masonry portal with plinth blocks and a head independent of the moving leaves."""
    surround(ox, ow, 0, oh, w=.24, d=.14, arch=arch)
    spring = oh - (ow / 2 if arch else 0)
    for sign in (-1, 1):
        x = ox + sign * (ow / 2 + .12)
        B((.30, .18, .27), (x, -.09, .135), 'stone')
        B((.28, .17, .08), (x, -.085, spring - .035), 'trim')
        # Narrow recessed-looking fillet on the shaft. Keep the walk opening full width.
        B((.034, .024, spring - .43), (x, -.145, (spring + .17) / 2), 'trim')
    if not arch:
        B((ow + .78, .24, .085), (ox, -.12, oh + .385), 'trim')


def door_leaves(ox, ow, oh, arch=False, studs=True):
    """Vertical timber boards, rear cross battens and iron furniture on open leaves."""
    spring = oh - (ow / 2 if arch else 0)
    lw = ow / 2 - .016
    mesh = MB()
    for sign in (-1, 1):
        hx = ox + sign * (ow / 2 - .05)
        # The board faces are offset slightly across the leaf, so side light picks up the joinery.
        for i in range(6):
            y0 = .3 + lw * i / 6
            y1 = .3 + lw * (i + 1) / 6 - .004
            offset = sign * (.002 if i % 2 else -.002)
            mesh.box(hx-.044+offset, hx+.044+offset, y0, y1, .02, spring)
        for z in (spring * .20, spring * .55, spring * .82):
            B((.045, lw - .04, .095), (hx + sign * .059, .3 + lw / 2, z), 'accent')
        for z in (spring * .25, spring * .72):
            C(.027, .19, (hx, .31, z), 'iron', verts=8)
        face_x, hardware_y = hx - sign * .055, .3 + lw * .77
        B((.025, .11, .17), (face_x, hardware_y, 1.27), 'iron', bevel=.008)
        bpy.ops.mesh.primitive_torus_add(major_segments=12, minor_segments=6,
            location=(face_x-sign*.02, hardware_y, 1.235), rotation=(0, R(90), 0),
            major_radius=.042, minor_radius=.009)
        ring = bpy.context.object
        ring.data.materials.append(M['iron'])
        parts.append(ring)
        if studs:
            for z in (.36, .84, 1.67, 2.18):
                for y in (.4, .3 + lw - .09):
                    C(.018, .025, (face_x, y, z), 'iron', verts=6, rot=(0, R(90), 0))
    parts.append(mesh.build(f'p{len(parts)}', M['accent'], coll='Portones'))
    if arch:
        # The fixed timber fanlight stays over the walking opening.
        t = C(ow / 2, .09, (ox, .27, spring), 'accent', verts=32, rot=(R(90), 0, 0))
        carve(t, cutter_box((ow+.2, 1, ow), (ox, .27, spring-ow/2)))
        for k in range(5):
            b = B((.03, .10, ow / 2 - .05), (ox, .26, spring + ow/4), 'iron')
            b.rotation_euler = (0, R(-60 + k*30), 0)


def step(ox, ow): B((ow + 0.5, 0.45, 0.16), (ox, -0.225, 0.08), 'stone')

def reja(ox, ow, oz, oh, iron=False):
    """Projecting window grille: wooden turned bars with base and cap, or plain iron bars."""
    d = 0.3; mat = 'iron' if iron else 'accent'
    B((ow + .3, d + .05, .12), (ox, -d / 2, oz - .04), mat)
    if not iron:
        # The moulded masonry sill steps back into the wall under the projecting timber grille.
        B((ow + .46, d + .19, .09), (ox, -(d+.10)/2, oz - .13), 'trim')
        B((ow + .23, d + .10, .11), (ox, -(d+.04)/2, oz - .22), 'trim')
        B((ow + .06, d - .04, .08), (ox, -(d-.10)/2, oz - .31), 'trim')
        for x in (ox - ow*.39, ox + ow*.39):
            B((.13, .18, .18), (x, -.06, oz - .41), 'trim')
    B((ow + 0.3, d + 0.05, 0.12), (ox, -d / 2, oz + oh + 0.06), mat)
    if not iron: B((ow + 0.44, d + 0.15, 0.06), (ox, -(d + 0.1) / 2, oz + oh + 0.15), 'accent')
    n = 8
    for k in range(n + 1):
        x = ox - ow / 2 - 0.1 + k * (ow + 0.2) / n
        if iron: C(0.012, oh, (x, -d, oz + oh / 2), 'iron', verts=6)
        else: baluster(x, -d, oz + 0.02, oh, r=0.028, mat='accent')
    if iron:
        for z in (0.35, 0.7): B((ow + 0.2, 0.02, 0.02), (ox, -d, oz + oh * z), 'iron')

def tiles_roof(x0, x1, y0, depth, z, pitch):
    """Sloped clay tile roof: deck + barrel tiles + rafter tails, from y0 out by depth (toward -y), falling outward
    at `pitch` degrees. The deck is rotated about its centre, so the outer (low) edge sits at
    y = yc - cos(p) * depth / 2, z = z - sin(p) * depth / 2; the rafter tails go just under that edge."""
    yc, p = y0 - depth / 2, R(pitch)
    deck = B((x1 - x0, depth, 0.05), ((x0 + x1) / 2, yc, z), 'tile'); deck.rotation_euler = (p, 0, 0)
    n = int((x1 - x0) / 0.26)
    for k in range(n):
        C(0.065, depth + 0.05, (x0 + 0.13 + k * (x1 - x0 - 0.26) / max(1, n - 1), yc, z + 0.05), 'tile', verts=6, rot=(R(90) + p, 0, 0))
    ye, ze = yc - math.cos(p) * depth / 2, z - math.sin(p) * depth / 2
    for k in range(0, n, 2):
        t = B((0.07, 0.3, 0.08), (x0 + 0.13 + k * (x1 - x0 - 0.26) / max(1, n - 1), ye + 0.15 * math.cos(p), ze + 0.15 * math.sin(p) - 0.065), 'wood')
        t.rotation_euler = (p, 0, 0)

def roof_line(y0, depth, z, pitch):
    """The deck plane of tiles_roof as (z at the wall line y = 0, slope, how far the low edge reaches out)."""
    yc, p = y0 - depth / 2, R(pitch)
    return z - yc * math.tan(p), math.tan(p), math.cos(p) * depth / 2 - yc

def hip(D, zw, slope, mat='tile', thick=0.05):
    """Corner square x 0..D, y -D..0 (outside both facades) roofed by the two meeting slopes:
    z = zw - slope * max(x, -y), with barrel tiles down the hip line."""
    zo = zw - slope * D
    me = bpy.data.meshes.new('hip'); me.from_pydata([(0, 0, zw), (D, 0, zo), (D, -D, zo), (0, -D, zo)], [], [(0, 3, 2), (0, 2, 1)])
    o = bpy.data.objects.new(f'p{len(parts)}', me); bpy.context.collection.objects.link(o); o.data.materials.append(M[mat])
    sol = o.modifiers.new('solid', 'SOLIDIFY'); sol.thickness = thick; sol.offset = -1
    parts.append(o)
    ridge = C(0.075, math.sqrt(2 * D * D + (zw - zo) ** 2), (D / 2, -D / 2, (zw + zo) / 2 + 0.06), mat, verts=6)
    ridge.rotation_mode = 'QUATERNION'   # aim it from the inner corner (0, 0, zw) to the outer corner (D, -D, zo)
    ridge.rotation_quaternion = mathutils.Vector((0, 0, 1)).rotation_difference(mathutils.Vector((D, -D, zo - zw)).normalized())

# ---------------- ground floor (GH) ----------------
DW, DH = 1.8, 3.6
for arch in (False, True):
    wall(GH, BAY / 2, DW, 0, DH, arch=arch, plinth=True, glow=False)
    portada(BAY / 2, DW, DH, arch)
    door_leaves(BAY / 2, DW, DH, arch=arch, studs=arch); step(BAY / 2, DW)
    finish('g_door_arch' if arch else 'g_door')

for iron in (False, True):
    wall(GH, BAY / 2, 1.4, 1.0, 2.6, plinth=True); surround(BAY / 2, 1.4, 1.0, 2.6)
    french(BAY / 2, 1.4, 1.0, 2.6); reja(BAY / 2, 1.4, 1.0, 2.6, iron=iron)
    if not iron:
        # Tejaroz protects the wooden grille and the deep reveal from sun and rain.
        tiles_roof(.78, BAY - .78, .035, .60, 4.03, 17)
        for x in (1.01, BAY - 1.01):
            corbel(x, 0, 3.92, .48, 'wood', w=.11)
    finish('g_window_iron' if iron else 'g_window')

wall(GH, BAY / 2, 2.4, 0, 3.4, plinth=True, glow=False); surround(BAY / 2, 2.4, 0, 3.4, w=0.2)
step(BAY / 2, 2.4)
for s in (-1, 1): B((0.08, 1.15, 1.0), (BAY / 2 + s * 1.15, 0.3 + 0.58, 0.5), 'accent')   # half doors swung open inward
B((0.9, 0.04, 0.42), (BAY / 2 + 1.0, -0.62, 3.2), 'wood'); B((0.03, 0.62, 0.03), (BAY / 2 + 1.0, -0.31, 3.45), 'iron')  # sign on a rod
finish('g_shop')

wall(GH, plinth=True)
finish('g_wall')

# ---------------- upper floors (UH) ----------------
for louvres in (True, False):
    wall(UH, BAY / 2, 1.3, 0.25, 2.65); surround(BAY / 2, 1.3, 0.25, 2.65)
    french(BAY / 2, 1.3, 0.25, 2.65); shutters(BAY / 2, 1.3, 0.25, 2.65, louvres)
    B((1.7, 0.24, 0.08), (BAY / 2, -0.12, 0.21), 'trim'); B((1.5, 0.14, 0.12), (BAY / 2, -0.07, 0.12), 'trim')  # sill
    finish('u_window' if louvres else 'u_window_panel')

# open balcony: white slab on corbels, turned balusters, canopy cornice on brackets
wall(UH, BAY / 2, 1.4, 0, 2.85); surround(BAY / 2, 1.4, 0, 2.85); french(BAY / 2, 1.4, 0, 2.85)
B((2.9, 0.95, 0.16), (BAY / 2, -0.475, 0.08), 'trim'); B((3.0, 1.0, 0.05), (BAY / 2, -0.5, 0.18), 'trim')
for x in (BAY / 2 - 1.2, BAY / 2 + 1.2): corbel(x, 0, 0.0, 0.85, 'trim')
B((2.9, 0.12, 0.08), (BAY / 2, -0.9, 1.08), 'trim')
for s in (-1, 1): B((0.12, 0.9, 0.08), (BAY / 2 + s * 1.39, -0.45, 1.08), 'trim'); B((0.12, 0.12, 0.95), (BAY / 2 + s * 1.39, -0.9, 0.6), 'trim')
for k in range(16): baluster(BAY / 2 - 1.3 + k * 2.6 / 15, -0.9, 0.2, 0.84)
B((3.2, 0.85, 0.12), (BAY / 2, -0.42, 3.3), 'trim'); B((3.2, 0.06, 0.32), (BAY / 2, -0.83, 3.17), 'trim')
for x in (0.4, BAY - 0.4): corbel(x, 0, 3.24, 0.7, 'trim', w=0.12)
finish('u_balcony_open')

BALC_PITCH = 16   # balcony roofs fall away from the wall
# enclosed wooden balcony (the Cartagena kind): carved corbels, turned balusters, lattice or valance, tiled roof
for lattice in (False, True):
    wall(UH, BAY / 2, 1.4, 0, 2.85); french(BAY / 2, 1.4, 0, 2.85)
    D = 1.0
    B((BAY, D + 0.1, 0.16), (BAY / 2, -(D + 0.1) / 2, 0.08), 'wood')
    for x in (0.35, 1.25, BAY - 1.25, BAY - 0.35): corbel(x, 0, 0.0, 0.85, 'wood', w=0.14)
    for x in (0.06, BAY / 2, BAY - 0.06): B((0.11, 0.11, 2.9), (x, -D, 0.16 + 1.45), 'accent')
    B((BAY, 0.12, 0.1), (BAY / 2, -D, 1.12), 'accent'); B((BAY, 0.12, 0.12), (BAY / 2, -D, 0.24), 'accent')
    for k in range(24): baluster(0.15 + k * (BAY - 0.3) / 23, -D, 0.3, 0.8, r=0.032, mat='accent')
    if lattice:   # celosía: diagonal lattice screen on the upper half
        for k in range(18):
            for s in (-1, 1):
                b = B((0.025, 0.025, 1.6), (0.2 + k * (BAY - 0.4) / 17, -D, 2.0), 'accent'); b.rotation_euler = (0, R(35 * s), 0)
        B((BAY, 0.1, 0.08), (BAY / 2, -D, 1.25), 'accent'); B((BAY, 0.1, 0.08), (BAY / 2, -D, 2.75), 'accent')
    else:
        B((BAY, 0.06, 0.45), (BAY / 2, -D, 2.7), 'accent')
        for k in range(14): B((0.03, 0.04, 0.45), (0.15 + k * (BAY - 0.3) / 13, -D - 0.04, 2.7), 'wood')
    tiles_roof(-0.05, BAY + 0.05, 0.05, D + 0.45, 3.2, BALC_PITCH)
    finish('u_balcony_lattice' if lattice else 'u_balcony_wood')

wall(UH)
finish('u_wall')

# ---------------- top (TH) ----------------
def cornice():
    B((BAY, 0.18, 0.12), (BAY / 2, -0.09, 0.06), 'trim'); B((BAY, 0.3, 0.08), (BAY / 2, -0.15, 0.16), 'trim')
    B((BAY, 0.42, 0.1), (BAY / 2, -0.21, 0.25), 'trim'); B((BAY, 0.5, 0.06), (BAY / 2, -0.25, 0.33), 'trim')
B((BAY, WALL, TH), (BAY / 2, WALL / 2, TH / 2), 'paint'); cornice()
B((BAY, 0.12, 0.12), (BAY / 2, -0.04, TH - 0.06), 'trim')
finish('t_cornice')

B((BAY, WALL, 0.36), (BAY / 2, WALL / 2, 0.18), 'paint'); cornice()          # cornice + white balustrade parapet
for k in range(14): baluster(0.15 + k * (BAY - 0.3) / 13, 0.1, 0.36, 0.62, r=0.035)
B((BAY, 0.3, 0.1), (BAY / 2, 0.1, 1.03), 'trim')
finish('t_balustrade')

B((BAY, WALL, 0.4), (BAY / 2, WALL / 2, 0.2), 'paint')
for k in range(3): B((BAY, 0.3 + 0.1 * k, 0.07), (BAY / 2, -(0.15 + 0.05 * k), 0.3 + k * 0.07), 'trim')
tiles_roof(-0.02, BAY + 0.02, 2.4, 3.2, 1.0, 18)
finish('t_eave')

# ---------------- decorations ----------------
# lantern: scroll bracket, hexagonal lantern with glass and a lit core; pivot at the wall
B((0.04, 0.55, 0.04), (0, -0.275, 0.0), 'iron'); B((0.04, 0.04, 0.35), (0, -0.02, -0.15), 'iron')
sc = C(0.12, 0.03, (0, -0.25, -0.08), 'iron', verts=16, rot=(0, R(90), 0)); carve(sc, cutter_cyl(0.1, (0, -0.25, -0.08)))
C(0.17, 0.05, (0, -0.55, -0.02), 'iron', verts=6); C(0.07, 0.14, (0, -0.55, 0.06), 'iron', verts=6)
C(0.13, 0.36, (0, -0.55, -0.24), 'glass', verts=6); C(0.07, 0.24, (0, -0.55, -0.24), 'lamp', verts=6)
for k in range(6): a = k * math.pi / 3; B((0.02, 0.02, 0.38), (0.13 * math.cos(a), -0.55 + 0.13 * math.sin(a), -0.24), 'iron')
C(0.15, 0.04, (0, -0.55, -0.44), 'iron', verts=6); C(0.03, 0.12, (0, -0.55, -0.52), 'iron', verts=6)
finish('deco_lantern')

# bougainvillea: a spill of textured bract and leaf cards over a balcony rail, drooping down; pivot at the rail
def card(x, y, z, s, mat):
    bpy.ops.mesh.primitive_plane_add(size=s, location=(x, y, z), rotation=(rnd.uniform(0, 3.1), rnd.uniform(0, 3.1), rnd.uniform(0, 3.1)))
    o = bpy.context.object; o.data.materials.append(M[mat]); parts.append(o)
for k in range(150):
    u = rnd.random(); x = rnd.uniform(-0.9, 0.9); drop = (u ** 0.6) * 1.8 * (1 - abs(x) / 1.1)
    card(x + rnd.gauss(0, 0.08), -rnd.uniform(0.0, 0.35), 0.3 - drop + rnd.gauss(0, 0.1), rnd.uniform(0.28, 0.42), 'tbracts' if rnd.random() < 0.6 else 'tcanopy')
finish('deco_bloom', project=False)

# balcony end panel: closes the open side of a wooden balcony run (rail, balusters, header), plane x = 0 from the
# wall (y = 0) out to the front posts (y = -1); the game puts one at each free end of a run, 6 cm in from the bay edge
D = 1.0
B((0.1, D, 0.12), (0, -D / 2, 0.24), 'accent'); B((0.1, D, 0.1), (0, -D / 2, 1.12), 'accent')
for k in range(7): baluster(0, -0.1 - k * (D - 0.2) / 6, 0.3, 0.8, r=0.032, mat='accent')
B((0.06, D, 0.45), (0, -D / 2, 2.7), 'accent'); B((0.11, 0.11, 2.9), (0, -0.06, 0.16 + 1.45), 'accent')
finish('deco_bal_end')

# ---------------- corner pieces ----------------
# Where a corner house turns, two facades meet at the corner point. Each piece fills the square outside both walls:
# frame = the END of a facade (x = 0 here is the facade's last bay edge), the other facade's front face is the plane
# x = 0 running into the block (+y), so the square is x 0..d, y -d..0. Placed per row with that facade's rotation.
def cornice_corner():
    for d, h, z in ((0.18, 0.12, 0.06), (0.3, 0.08, 0.16), (0.42, 0.1, 0.25), (0.5, 0.06, 0.33)): B((d, d, h), (d / 2, -d / 2, z), 'trim')
cornice_corner(); B((0.1, 0.1, 0.12), (0.05, -0.05, TH - 0.06), 'trim')
finish('c_cornice')
cornice_corner(); B((0.36, 0.36, 0.72), (-0.1, 0.1, 0.36 + 0.36), 'paint'); B((0.44, 0.44, 0.08), (-0.1, 0.1, 1.12), 'trim')  # parapet pier
finish('c_balustrade')
for k in range(3): d = 0.3 + 0.1 * k; B((d, d, 0.07), (d / 2, -d / 2, 0.3 + k * 0.07), 'trim')
zw, sl, reach = roof_line(2.4, 3.2, 1.0, 18); hip(reach, zw + 0.06, sl)
finish('c_eave')
for lattice in (False, True):   # wrapped wooden balcony: floor, corner post, rails and screen on both outer sides, hipped roof
    D = 1.0
    B((D + 0.1, D + 0.1, 0.16), ((D + 0.1) / 2, -(D + 0.1) / 2, 0.08), 'wood')
    for k in range(3): B((0.16, 0.16, 0.12), (D - 0.08, -D + 0.08, -0.06 - k * 0.12), 'wood')   # stacked bracket under the post
    B((0.11, 0.11, 2.9), (D, -D, 0.16 + 1.45), 'accent')
    for z, h in ((1.12, 0.1), (0.24, 0.12)): B((D, 0.12, h), (D / 2, -D, z), 'accent'); B((0.12, D, h), (D, -D / 2, z), 'accent')
    for k in range(6): baluster(0.08 + k * (D - 0.16) / 5, -D, 0.3, 0.8, r=0.032, mat='accent'); baluster(D, -0.08 - k * (D - 0.16) / 5, 0.3, 0.8, r=0.032, mat='accent')
    if lattice:
        for k in range(6):
            for sg in (-1, 1):
                b = B((0.025, 0.025, 1.6), (0.08 + k * (D - 0.16) / 5, -D, 2.0), 'accent'); b.rotation_euler = (0, R(35 * sg), 0)
                b = B((0.025, 0.025, 1.6), (D, -0.08 - k * (D - 0.16) / 5, 2.0), 'accent'); b.rotation_euler = (R(35 * sg), 0, 0)
        for z in (1.25, 2.75): B((D, 0.1, 0.08), (D / 2, -D, z), 'accent'); B((0.1, D, 0.08), (D, -D / 2, z), 'accent')
    else:
        B((D, 0.06, 0.45), (D / 2, -D, 2.7), 'accent'); B((0.06, D, 0.45), (D, -D / 2, 2.7), 'accent')
        for k in range(4): B((0.03, 0.04, 0.45), (0.12 + k * (D - 0.24) / 3, -D - 0.04, 2.7), 'wood'); B((0.04, 0.03, 0.45), (D + 0.04, -0.12 - k * (D - 0.24) / 3, 2.7), 'wood')
    zw, sl, reach = roof_line(0.05, D + 0.45, 3.2, BALC_PITCH); hip(reach, zw + 0.06, sl)
    finish('c_balcony_lattice' if lattice else 'c_balcony_wood')

# ---------------- tile table + export ----------------
# Vertical sockets: 'o' opening column, 'x' solid column; 'g' bottom edge, 'k' top edge. Side sockets free ('w').
# kind groups variants: each building picks one variant per kind, so a house reads as one design.
T = []
def tile(id, mesh, row, n, s, weight, kind): T.append({'id': id, 'mesh': mesh, 'row': row, 'kind': kind, 'sockets': [n, 'w', s, 'w'], 'weight': weight})
for m in ('g_door', 'g_door_arch'): tile(m, m, 'ground', 'o', 'g', 1.2, 'door')
for m in ('g_window', 'g_window_iron'): tile(m, m, 'ground', 'o', 'g', 2.0, 'gwindow')
tile('g_shop', 'g_shop', 'ground', 'o', 'g', 1.0, 'shop'); tile('g_wall', 'g_wall', 'ground', 'x', 'g', 0.3, 'gwall')
for m in ('u_window', 'u_window_panel'): tile(m, m, 'upper', 'o', 'o', 2.0, 'uwindow')
tile('u_balcony_open', 'u_balcony_open', 'upper', 'o', 'o', 1.2, 'balcony_open')
for m in ('u_balcony_wood', 'u_balcony_lattice'): tile(m, m, 'upper', 'o', 'o', 1.4, 'balcony_wood')
tile('u_wall', 'u_wall', 'upper', 'x', 'x', 0.4, 'uwall')   # blind bays only over blind bays (no blind wall over a door)
for mesh, w in (('t_cornice', 1.0), ('t_balustrade', 0.7), ('t_eave', 0.9)):
    tile(mesh + '@o', mesh, 'top', 'k', 'o', w, 'roof'); tile(mesh + '@x', mesh, 'top', 'k', 'x', w, 'roof')

path = out_path(os.path.join(os.path.dirname(__file__), '..', 'out', 'cartagena-kit.glb'))
os.makedirs(os.path.dirname(path), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=85)
json.dump({'bay': BAY, 'heights': {'ground': GH, 'upper': UH, 'top': TH}, 'wall': WALL, 'plinth': PL, 'edge': {'s': 'g', 'n': 'k'},
           'tint': ['paint', 'plinth', 'accent'], 'decos': ['deco_lantern', 'deco_bloom', 'deco_bal_end'],
           'corners': {'t_cornice': 'c_cornice', 't_balustrade': 'c_balustrade', 't_eave': 'c_eave', 'u_balcony_wood': 'c_balcony_wood', 'u_balcony_lattice': 'c_balcony_lattice'}, 'tiles': T},
          open(os.path.join(os.path.dirname(path), 'cartagena-tiles.json'), 'w'), indent=1)
tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'}
print('EXPORTED', path, os.path.getsize(path), json.dumps(tris))

# ---------------- LOD: a decimated twin of every module, for chunks far from the player ----------------
# Same names, materials and origins; ~400 triangles or fewer each. Balusters and slats collapse into rough solids,
# which is all they need to be beyond ~60 m.
lo_path = path.replace('.glb', '-lo.glb')
los = []
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    lo = o.copy(); lo.data = o.data.copy(); bpy.context.scene.collection.objects.link(lo)
    if n > 400:
        d = lo.modifiers.new('lod', 'DECIMATE'); d.decimate_type = 'COLLAPSE'; d.ratio = max(0.04, 400 / n); d.use_collapse_triangulate = True
        with bpy.context.temp_override(object=lo, active_object=lo): bpy.ops.object.modifier_apply(modifier='lod')
    lo.data.validate(clean_customdata=False)
    los.append((o, lo))
for o, lo in los: o.name = o.name + '__hi'; lo.name = o.name[:-4]
for ob in bpy.context.scene.objects: ob.select_set(False)
for o, lo in los: lo.select_set(True)
bpy.ops.export_scene.gltf(filepath=lo_path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=85)
lo_tris = sum(sum(len(p.vertices) - 2 for p in lo.data.polygons) for _, lo in los)
print('EXPORTED-LO', lo_path, os.path.getsize(lo_path), 'tris', lo_tris, 'vs', sum(tris.values()))
