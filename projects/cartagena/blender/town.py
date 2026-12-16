# SPDX-License-Identifier: CC0-1.0
# Render a whole cartagena-town from its placements (the same data the browser draws): aerial + a street view.
#   blender -b --python projects/cartagena/blender/town.py -- out/town-1.json out/town-1 [samples]
import bpy, os, sys, json, math
from mathutils import Matrix
def bake_scale(o):
    o.data.transform(Matrix.Diagonal((*o.scale, 1))); o.scale = (1, 1, 1)
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'roadside-inn', 'blender'))
from common import reset, material

argv = sys.argv[sys.argv.index('--') + 1:]
data = json.load(open(argv[0])); out = os.path.abspath(argv[1]); samples = int(argv[2]) if len(argv) > 2 else 64
kit, town = data['kit'], data['town']
reset()
bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(argv[0])), 'cartagena-kit.glb'))
proto = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH'}
for o in proto.values(): o.hide_render = True; o.hide_viewport = True
coll = bpy.context.scene.collection

TEX = os.path.join(os.path.dirname(os.path.abspath(argv[0])), '..', 'textures', 'ph')
def lin(hexc):
    c = [int(hexc[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
pbrs = {}
def pbr(tex, tint=None, scale=0.5, rough_mul=1.0):
    """LanternTown albedo/normal/ORM, box-projected in world space (so any box or module gets real-size texture)."""
    key = (tex, tint, scale)
    if key in pbrs: return pbrs[key]
    m = bpy.data.materials.new(f'{tex}-{tint}'); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links; bsdf = N['Principled BSDF']
    geo = N.new('ShaderNodeTexCoord'); vm = N.new('ShaderNodeVectorMath'); vm.operation = 'SCALE'; vm.inputs['Scale'].default_value = scale
    L.new(geo.outputs['Object'], vm.inputs[0])
    def img(kind, non_color):
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(TEX, f'{tex}-{kind}.jpg'), check_existing=True)
        if non_color: t.image.colorspace_settings.name = 'Non-Color'
        t.projection = 'BOX'; t.projection_blend = 0.25; L.new(vm.outputs['Vector'], t.inputs['Vector']); return t
    alb, nor, orm = img('albedo', False), img('normal', True), img('orm', True)
    sep = N.new('ShaderNodeSeparateColor'); L.new(orm.outputs['Color'], sep.inputs['Color'])
    col = alb.outputs['Color']
    if tint:  # keep the texture's detail but let the paint set the colour: tint * mix(white, albedo, 0.55) * 1.25
        soft = N.new('ShaderNodeMix'); soft.data_type = 'RGBA'; soft.inputs['Factor'].default_value = 0.35
        soft.inputs[6].default_value = (1, 1, 1, 1); L.new(col, soft.inputs[7])
        mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1.0
        L.new(soft.outputs[2], mul.inputs[6]); mul.inputs[7].default_value = (*[min(1, c * 1.05) for c in lin(tint)], 1); col = mul.outputs[2]
    L.new(col, bsdf.inputs['Base Color'])
    rm = N.new('ShaderNodeMath'); rm.operation = 'MULTIPLY'; rm.inputs[1].default_value = rough_mul
    L.new(sep.outputs['Green'], rm.inputs[0]); L.new(rm.outputs[0], bsdf.inputs['Roughness'])
    nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 0.6; L.new(nor.outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    pbrs[key] = m; return m

ROLE = {'paint': ('plaster', None, 0.5), 'plinth': ('plaster', None, 0.5), 'accent': ('paintwood', None, 0.6), 'trim': ('plaster', '#ece6d8', 0.5),
        'wood': ('planks', None, 0.6), 'tile': ('rooftile', None, 0.5), 'stone': ('pavement', None, 0.5)}
def role_mat(base, p):
    tex, tint, sc = ROLE[base]
    if base == 'paint': tint = p['paint']
    if base == 'accent': tint = p['accent']
    if base == 'plinth': tint = p.get('plinth', '#9e2a2b')
    return pbr(tex, tint, sc)

for p in data['modules']:
    o = proto[p['mesh']].copy(); o.hide_render = False; o.hide_viewport = False; coll.objects.link(o)
    o.rotation_mode = 'XYZ'; o.location = (p['x'], p['y'], p['z']); o.rotation_euler = (0, 0, p['rot'])
    for slot in o.material_slots:
        m = slot.material
        if m is None: continue
        base = m.name.split('.')[0]
        if base in ROLE:
            t = role_mat(base, p); slot.link = 'OBJECT'; slot.material = t

bpy.ops.mesh.primitive_cube_add(size=1); unit = bpy.context.object; unit.hide_render = True
for b in data['bodies']:
    o = unit.copy(); o.data = unit.data.copy(); coll.objects.link(o); o.hide_render = False
    o.location = (b['x'], b['y'], b['h'] / 2); o.scale = (b['w'], b['d'], b['h']); o.rotation_euler = (0, 0, b['rot'])
    bake_scale(o); o.data.materials.append(pbr('plaster', b['paint'], 0.5))
    r2 = unit.copy(); r2.data = unit.data; coll.objects.link(r2); r2.hide_render = False
    r2.location = (b['x'], b['y'], b['h'] + 0.06); r2.scale = (b['w'] + 0.05, b['d'] + 0.05, 0.12); r2.rotation_euler = (0, 0, b['rot'])
    r2.data = unit.data.copy(); bake_scale(r2); r2.data.materials.clear(); r2.data.materials.append(pbr('rooftile', None, 0.5))

# ground: street concrete; raised sidewalks + courtyards per block; plazas paved; wall ring; sea
road = pbr('cobble', None, 0.45)
walk = pbr('pavement', None, 0.5)
yard = material('yard', color=(0.18, 0.28, 0.12), roughness=0.9)
stone = pbr('plasterbrick', None, 0.3)
sea = material('sea', color=(0.03, 0.12, 0.16), roughness=0.05)
leaf = bpy.data.materials['leaf']
def slab(x, y, w, h, z, t, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x + w / 2, y + h / 2, z + t / 2)); o = bpy.context.object; o.scale = (w, h, t); bake_scale(o); o.data.materials.append(mat); return o
W, H = town['size']
slab(-300, -300, W + 600, H + 600, -0.1, 0.1, road)
for bl in town['blocks']:
    x, y, w, h = bl['rect']
    slab(x, y, w, h, 0, 0.16, walk)
    if bl['kind'] == 'houses': slab(x + 12, y + 12, w - 24, h - 24, 0.16, 0.02, yard)
for (x, y, s) in town['trees']:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=2.6 * s, location=(x, y, 4.2 * s)); bpy.context.object.data.materials.append(leaf)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.18, depth=3.2 * s, location=(x, y, 1.6 * s)); bpy.context.object.data.materials.append(bpy.data.materials['wood'])
wx, wy, ww, wh = town['wall']['rect']; t, wz = town['wall']['thick'], town['wall']['height']
for (x, y, w, h) in ((wx, wy, ww, t), (wx, wy + wh - t, ww, t), (wx, wy, t, wh), (wx + ww - t, wy, t, wh)): slab(x, y, w, h, 0, wz, stone)
sx, sy, sw, sh = town['sea']; slab(sx, sy, sw, sh, -0.05, 0.08, sea)

scene = bpy.context.scene
world = bpy.data.worlds.new('sky'); scene.world = world; world.use_nodes = True
sky = world.node_tree.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'NISHITA'
sky.sun_elevation = math.radians(14); sky.sun_rotation = math.radians(130); sky.air_density = 1.5; sky.dust_density = 1.5
world.node_tree.links.new(sky.outputs['Color'], world.node_tree.nodes['Background'].inputs['Color'])
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
scene.render.engine = 'CYCLES'; scene.cycles.samples = samples; scene.cycles.use_denoising = False
scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Punchy'; scene.view_settings.exposure = 0.0
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); coll.objects.link(cam); scene.camera = cam

def shot(name, loc, target, lens, res):
    cam.location = loc; cam.data.lens = lens
    d = [target[i] - loc[i] for i in range(3)]
    cam.rotation_euler = (math.atan2(math.hypot(d[0], d[1]), -d[2]), 0, math.atan2(d[1], d[0]) - math.pi / 2)
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = f'{out}-{name}.png'; bpy.ops.render.render(write_still=True); print('RENDERED', scene.render.filepath)

if 'aerial' in argv: shot('aerial', (-W * 0.25, -H * 0.55, 160), (W * 0.5, H * 0.45, 0), 30, (960, 600))
# street view: stand in the first north–south street, looking north
b0 = town['blocks'][0]['rect']
sx0 = b0[0] + b0[2] + town['street'] / 2
shot('street', (sx0 - 0.8, b0[1] + 4, 1.65), (sx0 - 0.4, b0[1] + 80, 2.6), 26, (640, 800))
