# SPDX-License-Identifier: CC0-1.0
# Render a WFC street from the Cartagena kit at dusk, from eye level: a visual check of kit + building-wfc.
#   blender -b --python projects/cartagena/blender/street.py -- out/street-1.json out/street-1.png [samples]
import bpy, os, sys, json, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'roadside-inn', 'blender'))
from common import reset, material

argv = sys.argv[sys.argv.index('--') + 1:]
here = os.path.dirname(__file__)
data = json.load(open(argv[0])); out = os.path.abspath(argv[1]); samples = int(argv[2]) if len(argv) > 2 else 48
kit, st = data['kit'], data['street']
BAY, WALL = kit['bay'], kit['wall']

reset()
bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(argv[0])), 'cartagena-kit.glb'))
proto = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH'}
for o in proto.values(): o.hide_render = True; o.hide_viewport = True
coll = bpy.context.scene.collection

tints = {}
def tinted(base, rgb):
    key = (base.name, tuple(round(c, 3) for c in rgb))
    if key not in tints:
        m = base.copy(); m.name = f'{base.name}_{len(tints)}'
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = (*rgb, 1)
        tints[key] = m
    return tints[key]

def place(mesh_id, x, z, side, y0, paint, accent):
    """Instance a module: x along the street, z up; side +1 = north row (faces -y), -1 = south row (faces +y)."""
    p = proto[mesh_id]
    o = p.copy(); o.hide_render = False; o.hide_viewport = False
    coll.objects.link(o)
    # glTF import gives Blender Z-up back; modules are authored with the facade at y=0 facing -y.
    o.location = (x, y0, z) if side > 0 else (x, -y0, z)
    o.rotation_mode = 'XYZ'  # the glTF importer leaves objects in quaternion mode
    o.rotation_euler = (0, 0, 0) if side > 0 else (0, 0, math.pi)
    for slot in o.material_slots:
        m = slot.material
        if m is None: continue
        base = m.name.split('.')[0]
        if base in ('paint', 'accent'):
            t = tinted(m, paint if base == 'paint' else accent)
            slot.link = 'OBJECT'; slot.material = t
    return o

paintBody = {}
def body(x0, w, h, side, y0, paint):
    """Building mass behind the facade, so roofs and side walls exist when heights step."""
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    d = 12.0
    o.scale = (w, d, h - 0.05)
    cy = y0 + WALL + d / 2
    o.location = (x0 + w / 2, cy if side > 0 else -cy, (h - 0.05) / 2)
    o.data.materials.append(tinted(bpy.data.materials['paint'], paint))

half = st['width'] / 2
for side, rowb in ((1, data['north']), (-1, data['south'])):
    for b in rowb:
        hs = [kit['heights']['ground']] + [kit['heights']['upper']] * b['uppers'] + [kit['heights']['top']]
        zs = [sum(hs[:i]) for i in range(len(hs))]
        for fl, r in enumerate(b['rows']):
            for i, m in enumerate(r):
                # south row runs mirrored: bay i sits at the far end of its building so left-to-right reads correctly
                x = b['x'] + i * BAY if side > 0 else b['x'] + (b['bays'] - i) * BAY
                place(m, x, zs[fl], side, half, b['paint'], b['accent'])
        body(b['x'], b['bays'] * BAY, sum(hs) - kit['heights']['top'] + 0.4, side, half, b['paint'])
        for i in b['lanterns']:
            x = b['x'] + (i + 0.15) * BAY if side > 0 else b['x'] + (b['bays'] - i - 0.15) * BAY
            place('deco_lantern', x, 3.9, side, half, b['paint'], b['accent'])
        for bl in b['blooms']:
            x = b['x'] + (bl['bay'] + 0.85) * BAY if side > 0 else b['x'] + (b['bays'] - bl['bay'] - 0.85) * BAY
            place('deco_bloom', x, zs[bl['floor']] + 1.4, side, half - 0.6, b['paint'], b['accent'])

# street: concrete carriageway, raised sidewalks with curbs
L = st['length']
road = material('road', color=(0.42, 0.4, 0.37), roughness=0.55)
walk = material('walk', color=(0.55, 0.52, 0.48), roughness=0.8)
bpy.ops.mesh.primitive_plane_add(size=1, location=(L / 2, 0, 0)); g = bpy.context.object; g.scale = (L + 40, 60, 1); g.data.materials.append(road)
for s in (1, -1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(L / 2, s * (half - st['sidewalk'] / 2), 0.08)); w = bpy.context.object
    w.scale = (L, st['sidewalk'], 0.16); w.data.materials.append(walk)

# dusk: low sun down the street, warm sky; lanterns and lit rooms do the rest
scene = bpy.context.scene
world = bpy.data.worlds.new('dusk'); scene.world = world; world.use_nodes = True
sky = world.node_tree.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'NISHITA'
sky.sun_elevation = math.radians(12); sky.sun_rotation = math.radians(160); sky.air_density = 1.5; sky.dust_density = 1.5
world.node_tree.links.new(sky.outputs['Color'], world.node_tree.nodes['Background'].inputs['Color'])
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); coll.objects.link(cam); scene.camera = cam
cam.data.lens = 28
cam.location = (2.0, -0.6, 1.65)
cam.rotation_euler = (math.radians(91), 0, math.radians(-90))  # looking down the street (+x)
scene.render.engine = 'CYCLES'; scene.cycles.samples = samples; scene.cycles.use_denoising = False
scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Base Contrast'
scene.render.resolution_x, scene.render.resolution_y = 720, 900
scene.render.filepath = out
bpy.ops.render.render(write_still=True)
print('RENDERED', out)
