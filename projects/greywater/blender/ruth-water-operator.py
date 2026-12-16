"""Export Morgan with her own workwear and a fitted MakeHuman head.

blender -b --python projects/greywater/blender/ruth-water-operator.py -- INPUT_DIR OUTPUT.glb
See ASSET-CREDITS.md for the inputs.
"""
from math import cos, pi, sin
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector

source, output = map(Path, sys.argv[sys.argv.index('--') + 1:])
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


def material(name, color, roughness=.88, metal=0, texture=None, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metal
    if texture is not None:
        image = mat.node_tree.nodes.new('ShaderNodeTexImage')
        image.image = texture
        mat.node_tree.links.new(image.outputs['Color'], shader.inputs['Base Color'])
        if alpha:
            mat.blend_method = 'CLIP'
            mat.alpha_threshold = .42
            mat.node_tree.links.new(image.outputs['Alpha'], shader.inputs['Alpha'])
    return mat


def cloth(name, color):
    size = 256
    rng = np.random.default_rng(89)
    u, v = np.meshgrid(np.arange(size), np.arange(size))
    grain = (1 + .14 * rng.normal(0, .37, (size, size))
             + .08 * np.sin(u * pi / 2) * np.cos(v * pi / 2)
             + .10 * np.sin(u * .053 + v * .01) * np.sin(v * .067)
             + .07 * np.cos(u * .17 - v * .13) * np.sin(v * .05))
    pixels = np.ones((size, size, 4), dtype=np.float32)
    pixels[:, :, :3] = np.clip(grain[:, :, None] * np.array(color), 0, 1)
    image = bpy.data.images.new(name + ' canvas', size, size)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return material(name, color, texture=image)


def mesh(name, vertices, faces, mat, parent=None, uv=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    data.materials.append(mat)
    if uv:
        layer = data.uv_layers.new().data
        for polygon, corners in zip(data.polygons, uv):
            for index, coord in zip(polygon.loop_indices, corners):
                layer[index].uv = coord
    for polygon in data.polygons:
        polygon.use_smooth = True
    return obj


def obj_data(path):
    verts, uv, faces = [], [], []
    group = ''
    for line in path.read_text().splitlines():
        fields = line.split()
        if not fields:
            continue
        key, *items = fields
        if key == 'v':
            verts.append(Vector(tuple(map(float, items[:3]))))
        elif key == 'vt':
            uv.append(tuple(map(float, items[:2])))
        elif key == 'g':
            group = items[0]
        elif key == 'f':
            corners = [tuple(int(i)-1 for i in item.split('/')[:2]) for item in items]
            faces.append((group, corners))
    return verts, uv, faces


def morph(path):
    with path.open() as lines:
        return {int(row[0]): Vector(tuple(map(float, row[1:])))
                for line in lines if (row := line.split()) and not row[0].startswith('#')}


def pivot(name, location, parent=None):
    node = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(node)
    node.parent = parent
    node.location = location
    return node


root = pivot('Ruth_Water_Operator', (0, 0, 0))
chest = pivot('Ruth_Chest', (0, 0, 1.06), root)
head = pivot('Ruth_Head', (0, 0, .36), chest)
base, skin_uv, base_faces = obj_data(source / 'base')
older, younger = morph(source / 'old'), morph(source / 'young')
for index in older.keys() | younger.keys():
    base[index] += .53 * older.get(index, Vector()) + .47 * younger.get(index, Vector())


for v in base:
    if 5.9 < v.y < 7.25 and v.z > 1.10:
        asymmetry = max(0, 1-abs(v.y-6.15)/.26) * max(0, 1-abs(abs(v.x)-.24)/.24)
        v.y += (.022 if v.x > 0 else -.016) * asymmetry
        v.x *= 1 - .023 * max(0, 1-abs(v.y-6.10)/.54)


def body_coords(v):
    return Vector((v.x*.103, -(v.z-.64)*.103, (v.y+8.20)*.103))


def texture(path, size):
    image = bpy.data.images.load(str(source / path), check_existing=True)
    image.scale(size, size)
    image.pack()
    return image


def obj_mesh(name, coordinates, uv, faces, mat):
    indices = sorted({v for corners in faces for v, _ in corners})
    new_id = {v: i for i, v in enumerate(indices)}
    return mesh(name, [body_coords(coordinates[i])-Vector((0, 0, 1.42)) for i in indices],
                [[new_id[v] for v, _ in corners] for corners in faces],
                mat, head, [[uv[t] for _, t in corners] for corners in faces])


skin_map = texture('skins/old_caucasian_female/old_lightskinned_female_diffuse.png', 1024)
skin = material('Weathered skin', (.44, .25, .17), .76, texture=skin_map)
face = obj_mesh('Ruth_Weathered_Face', base, skin_uv,
                [corners for group, corners in base_faces
                 if group == 'body' and all(base[i].y > 4.82 and (base[i].y > 5.73 or abs(base[i].x) < .54)
                                            for i, _ in corners)], skin)


def fitting(name, path, mapping, mat):
    _, uv, faces = obj_data(source / path)
    lines = (source / mapping).read_text().splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith('verts ')) + 1
    coordinates = []
    scale = Vector((1, 1, 1))
    for line in lines[:start]:
        items = line.split()
        if len(items) == 4 and items[0] in ('x_scale', 'y_scale', 'z_scale'):
            axis = 'xyz'.index(items[0][0])
            a, b, rest = items[1:]
            scale[axis] = abs(base[int(a)][axis] - base[int(b)][axis])/float(rest)
    for line in lines[start:]:
        row = line.split()
        if len(row) == 1 and row[0].isnumeric():
            coordinates.append(base[int(row[0])])
        elif len(row) == 9 and row[0].isnumeric():
            ids, weights, offsets = row[:3], row[3:6], row[6:]
            point = sum((base[int(i)] * float(w) for i, w in zip(ids, weights)), Vector())
            coordinates.append(point + Vector(tuple(float(a)*b for a, b in zip(offsets, scale))))
    return obj_mesh(name, coordinates, uv, [corners for _, corners in faces], mat)


eyes = material('Hazel iris', (.20, .16, .12), .32,
                texture=texture('eyes/materials/brown_eye.png', 256))
fitting('Ruth_Eyes', 'eye-mesh.obj', 'eyevertex', eyes)
hair_map = texture('hair/short01/short01_diffuse.png', 512)
pixels = np.empty(512*512*4, dtype=np.float32)
hair_map.pixels.foreach_get(pixels)
rgb = pixels.reshape((-1, 4))[:, :3]
shade = rgb @ np.array([.30, .54, .16], dtype=np.float32)
rgb[:] = (.09 + .67 * shade[:, None]) * np.array([1.02, 1, .95])
hair_map.pixels.foreach_set(pixels)
hair_map.pack()
hair = material('Iron grey hair', (.18, .18, .17), .77, texture=hair_map, alpha=True)
fitting('Ruth_Cropped_Hair', 'hair/short01/short01.obj', 'hair/short01/short01.mhclo', hair)

# Oilskin and rubber colors are linear. Readable trim and repairs carry the silhouette.
coat = cloth('Faded indigo duck', (.091, .135, .150))
under = cloth('Dark rubberized work canvas', (.058, .066, .054))
pocket = cloth('Sun-bleached pocket panels', (.107, .153, .175))
reinforce = cloth('Abraded reinforcement', (.083, .093, .082))
cap = cloth('Darned brown wool', (.160, .121, .091))
tape = cloth('Faded county safety orange', (.48, .19, .067))
weave = material('Binding and hardware webbing', (.040, .046, .041))
stitch = material('Worn linen thread', (.24, .217, .16))
rubber = material('Mud-stained black rubber', (.052, .055, .048), .77)
sole = material('Boot treads', (.022, .023, .019))
metal = material('Oxidized nickel', (.19, .175, .14), .62, .68)
badge = material('County water badge ground', (.24, .26, .20))
ink = material('County water badge ink', (.034, .042, .034))
radio = material('Black radio casing', (.036, .039, .033), .69)
screen = material('Meter window', (.10, .153, .122), .30)


def rings(name, sections, mat, parent, segments=20, base_height=0, ripple=.045):
    vertices, faces, uvs = [], [], []
    for row, (x, depth, z, width, thickness) in enumerate(sections):
        for i in range(segments):
            angle = i * 2*pi / segments
            fold = 1 + ripple*(sin(5*angle+.9*row)+.6*cos(7*angle-row))
            vertices.append((x+width*fold*cos(angle), depth+thickness*fold*sin(angle),
                             z-base_height + .005*sin(3*angle+.7*row)))
    for row in range(len(sections)-1):
        for i in range(segments):
            a = row*segments+i
            b = row*segments+(i+1)%segments
            faces.append((a,b,b+segments,a+segments))
            uvs.append(((i/segments,row*.32),((i+1)/segments,row*.32),
                        ((i+1)/segments,(row+1)*.32),(i/segments,(row+1)*.32)))
    faces.extend((tuple(reversed(range(segments))),
                  tuple(range(len(vertices)-segments,len(vertices)))))
    uvs.extend([tuple((.5+.48*cos(2*pi*i/segments),.5+.48*sin(2*pi*i/segments))
                      for i in range(segments))]*2)
    return mesh(name, vertices, faces, mat, parent, uvs)


def box(name, at, dims, mat, parent, bevel=.008, base_height=1.06, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name = name
    obj.parent = parent
    obj.location = (at[0], at[1], at[2]-base_height)
    obj.rotation_euler.y = angle
    for vert in obj.data.vertices:
        vert.co = tuple(v*d for v, d in zip(vert.co, dims))
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new('Rounded seams', 'BEVEL')
        mod.width, mod.segments = bevel, 2
    return obj


def seam(name, points, radius, mat, parent=chest, base_height=1.06):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 1
    curve.bevel_depth = radius
    curve.bevel_resolution = 1
    spline = curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for field, (x, y, z) in zip(spline.points, points):
        field.co = (x, y, z-base_height, 1)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.data.materials.append(mat)
    return obj


rings('Ruth_Knit_Watch_Cap', [
    (0,-.029,1.563,.086,.110), (0,-.028,1.589,.087,.109), (0,-.022,1.613,.084,.101),
    (0,-.017,1.637,.075,.090), (-.004,-.015,1.653,.059,.073),
    (-.005,-.014,1.665,.040,.050), (-.004,-.014,1.670,.014,.020),
], cap, head, 36, 1.42, .026)
rings('Cap turned-up ribbed band', [
    (0,-.029,1.561,.086,.111), (0,-.029,1.565,.089,.114), (0,-.028,1.583,.088,.111),
], cap, head, 36, 1.42, .030)
for i in range(35):
    angle=2*pi*i/35
    seam('Cap rib', [(r*cos(angle), -depth+span*sin(angle), z)
                    for r, depth, span, z in [(.087,.029,.113,1.563),(.090,.029,.115,1.572),
                                             (.088,.028,.112,1.582)]],
         .0008, cap, head, 1.42)

rings('Ruth_Utility_Coat', [
    (-.014,.008,.913,.188,.104), (-.012,.008,.95,.195,.111), (-.007,.003,1.02,.175,.101),
    (0,.006,1.075,.155,.090), (.004,.007,1.138,.166,.100),
    (.008,-.005,1.207,.174,.107), (.008,.005,1.267,.172,.102),
    (.004,.012,1.316,.181,.084), (.003,.009,1.348,.141,.068), (0,.013,1.37,.067,.056),
], coat, chest, 32, 1.06)
rings('Coat standing collar', [(0,.006,1.318,.083,.070),(0,.006,1.367,.079,.065),
                              (0,.003,1.398,.072,.061)], coat, chest, 24, 1.06)
seam('Coat zipper welt', [(.016,-d,z) for z,d in [
    (.925,.101),(1.01,.102),(1.07,.090),(1.137,.103),(1.206,.113),(1.265,.101),
    (1.312,.076),(1.372,.057),(1.401,.052)]], .0048, weave)
box('Zipper pull', (.018,-.063,1.366), (.014,.008,.022), metal, chest, .003)

for side, label in [(-1,'L'),(1,'R')]:
    def x(value):
        return side*value

    shift = .010 if side < 0 else -.006
    rings('Waterproof trouser '+label, sorted([
        (x(.091),.015,.847,.102,.098),(x(.083),.019,.936,.11,.095),
        (x(.095),.009,.718,.081,.079),(x(.102),.012,.611,.072,.068),
        (x(.110),-.007,.520,.066,.061),(x(.113),.003,.467,.070,.062),
        (x(.118),.019,.365,.064,.064),(x(.121),.028,.285,.061,.057),
        (x(.124),.026,.203,.062,.055),(x(.127),.027,.181,.056,.051),
    ], key=lambda s:s[2]), under, root)
    rings('Silt-stained rubber boot '+label, [
        (x(.126),-.023+shift,.026,.063,.135), (x(.126),-.024+shift,.047,.065,.134),
        (x(.126),-.021+shift,.070,.063,.129), (x(.128),.020+shift,.109,.053,.075),
        (x(.127),.028,.137,.049,.059), (x(.124),.028,.213,.063,.065),
        (x(.125),.028,.228,.065,.064),
    ], rubber, root)
    rings('Lug sole '+label, [(x(.126),-.023+shift,.010,.065,.137),
                             (x(.126),-.023+shift,.034,.067,.138)], sole, root, 20, ripple=.008)
    box('Knee repair '+label, (x(.109),-.054,.495), (.088,.038,.150), reinforce,
        root, .014, 0, side*.12)
    seam('Outer leg seam '+label,
         [(x(a),c,z) for a,c,z in [(.187,.014,.905),(.169,.013,.723),(.167,.013,.615),
            (.175,-.005,.527),(.177,-.004,.466),(.181,.023,.330),(.185,.023,.228)]],
         .0017, weave, root, 0)
    arm_shift = -.054 if side < 0 else .023
    rings('Articulated coat sleeve '+label, [
        (x(.234),-.017+arm_shift,.947,.039,.042),(x(.235),-.008+arm_shift,.966,.045,.047),
        (x(.234),.002+arm_shift,1.013,.046,.047),(x(.228),.015+arm_shift*.6,1.076,.050,.051),
        (x(.220),.032+arm_shift*.6,1.114,.056,.055),(x(.213),.020,1.18,.059,.056),
        (x(.200),.014,1.255,.065,.065),(x(.179),.015,1.293,.064,.067),
        (x(.164),.014,1.326,.048,.054),
    ], coat, chest, 18, 1.06)
    rings('Cuff binding '+label, [(x(.234),-.017+arm_shift,.942,.040,.042),
                                   (x(.234),-.013+arm_shift,.961,.044,.044)], weave, chest, 18, 1.06)
    rings('Weatherproof glove '+label, [
        (x(.236),-.027+arm_shift,.857,.019,.025),(x(.238),-.023+arm_shift,.865,.029,.032),
        (x(.239),-.020+arm_shift,.903,.034,.035),(x(.235),-.016+arm_shift,.944,.033,.038)
    ], rubber, chest, 16, 1.06)
    rings('Glove thumb '+label, [(x(.209),-.047+arm_shift,.889,.012,.014),
           (x(.213),-.046+arm_shift,.910,.014,.018),(x(.226),-.035+arm_shift,.928,.018,.022)],
          rubber, chest, 12, 1.06)
    box('Coat elbow backing '+label, (x(.221),.054+arm_shift*.55,1.098),
        (.081,.074,.102), reinforce, chest, .015, angle=-side*.12)
    box('Coat cargo pocket '+label, (x(.098),-.085,1.015), (.101,.045,.118), pocket, chest, .015,
        angle=side*.10)
    box('Cargo pocket storm flap '+label, (x(.103),-.106,1.071), (.105,.022,.027),
        coat, chest, .007, angle=side*.08)
    box('Cargo pocket fastener '+label, (x(.102),-.121,1.064), (.010,.004,.010), metal, chest, .002)
    box('Shoulder marker '+label, (x(.177),-.028,1.314), (.082,.064,.016),
        tape, chest, .004, angle=side*.36)

box('County water service patch', (-.088,-.105,1.231), (.108,.016,.038), badge, chest, .003)


def patch_text(value, x, y, z, size, mat):
    font = bpy.data.curves.new(value, 'FONT')
    font.body = value
    font.align_x = 'CENTER'
    font.size = size
    font.space_character = 1.1
    obj = bpy.data.objects.new(value, font)
    bpy.context.collection.objects.link(obj)
    obj.parent = chest
    obj.location = (x,y,z-1.06)
    obj.rotation_euler.x = pi/2
    obj.data.materials.append(mat)


patch_text('SILTBANK', -.088,-.114,1.232,.020,ink)
patch_text('WATER', -.088,-.114,1.217,.016,ink)
seam('Radio harness strap', [(.117,-.036,1.34),(.099,-.098,1.268),
                            (.073,-.114,1.207),(.055,-.102,1.134),(.030,-.098,1.04)], .009, weave)
box('Portable county radio', (.091,-.118,1.174), (.058,.043,.105), radio, chest, .007, angle=-.14)
box('Radio display', (.092,-.141,1.196), (.034,.004,.018), screen, chest, .002)
for j in range(3):
    box('Radio speaker slot', (.090,-.142,1.152+j*.007), (.033,.004,.0025), weave, chest, .001)
seam('Radio antenna', [(.108,-.122,1.224),(.124,-.115,1.277),(.140,-.099,1.324)], .0035, rubber)
box('Water test case', (-.166,-.049,1.045), (.079,.073,.139), reinforce, chest, .011, angle=.16)
box('Test case label', (-.180,-.089,1.053), (.043,.004,.044), tape, chest, .003, angle=.16)
box('Test case snap', (-.158,-.088,1.103), (.023,.010,.017), metal, chest, .003)
seam('Work coat repaired seam', [(-.107,-.105,1.047),(-.122,-.109,1.028),(-.124,-.107,1.010)], .0016, stitch)
for j in range(5):
    z = 1.011+j*.007
    x = -.123+max(0,j-1)*.005
    seam('Hand repair stitch', [(x-.004,-.109,z-.002),(x+.004,-.109,z+.001)], .0008, stitch)

# Hearing protection hangs off the test case while the lookout is staffed.
seam('Earmuff band', [(-.179,-.026,1.008),(-.203,-.036,.984),(-.206,-.050,.956),
                     (-.183,-.056,.946),(-.162,-.058,.971),(-.158,-.058,.996)], .004, weave)
box('Earmuff cup', (-.206,-.051,.986), (.030,.027,.046), tape, chest, .009, angle=.20)
box('Earmuff cup', (-.158,-.064,.977), (.027,.028,.043), tape, chest, .009, angle=-.20)

# Break the symmetry with one braced foot. The stance stays centered under the coat.
bpy.context.view_layer.update()
for obj in bpy.context.scene.objects:
    if obj.parent != root or obj.type not in ('MESH', 'CURVE'):
        continue
    points = obj.data.vertices if obj.type == 'MESH' else obj.data.splines[0].points
    for point in points:
        world = obj.matrix_world @ Vector(point.co[:3])
        if world.x >= 0:
            continue
        depth = max(0, 1-world.z/.79)
        shift = obj.matrix_world.inverted().to_3x3() @ Vector((-.023*depth, .045*depth, 0))
        point.co.x += shift.x
        point.co.y += shift.y

# Preserve the original UVs for the face and join rigid clothing by material into a few draws.
for parent in (root, chest, head):
    parts = [obj for obj in bpy.context.scene.objects if obj.parent == parent and obj.type != 'EMPTY']
    batches = {}
    for obj in parts:
        mat = obj.data.materials[0]
        batches.setdefault(mat.name, []).append(obj)
    for objects in batches.values():
        if len(objects) == 1:
            continue
        coat_mesh = next((obj for obj in objects if obj.name == 'Ruth_Utility_Coat'), None)
        active = coat_mesh or objects[0]
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = active
        bpy.ops.object.convert(target='MESH')
        bpy.ops.object.join()

bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_apply=True)
