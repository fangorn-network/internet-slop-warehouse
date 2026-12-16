"""Build an original house with the Warehouse's pinned OpenHouse modules."""
import json
import random
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
PARTS = HERE.parents[1] / "parts"
OUTPUT = PARTS / "cedar-house"
OUTPUT.mkdir(parents=True, exist_ok=True)
sys.dont_write_bytecode = True
sys.path.insert(0, str(PARTS / 'upstream/yunfanye-openhouse-3d'))

from archviz.cladding import Face, casing, holed_wall, lap_siding
from archviz.fenestration import lever, panel_leaf, single_hung
from archviz.mesh import MB
from archviz.roofing import fascia_run, gutter, downspout, ridge_cap, slope

bpy.ops.wm.read_factory_settings(use_empty=True)
plan = json.loads((HERE / 'plan.json').read_text())
floor, ceiling = plan['floor'], plan['ceiling']
rng = random.Random(82)
colliders = []
walkable = []
doors = []


def material(name, color, roughness=.75, alpha=1):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Alpha'].default_value = alpha
    mat.diffuse_color = (*color, alpha)
    if alpha < 1:
        if hasattr(mat, 'surface_render_method'):
            mat.surface_render_method = 'DITHERED'
        else:
            mat.blend_method = 'BLEND'
    return mat


pine = material('Cedar green', (.19, .29, .23))
ivory = material('Warm painted trim', (.87, .84, .72))
plaster = material('Linen plaster', (.71, .65, .53))
glass = material('Window glass', (.52, .72, .79), .19, .21)
iron = material('Dark bronze', (.065, .053, .039), .37)
shingle = material('Weathered charcoal', (.064, .072, .078))
concrete = material('Cast concrete', (.38, .36, .31))
wood = material('Stained walnut', (.22, .115, .063))
blue = material('Slate blue cabinetry', (.12, .23, .28))
cream = material('Cotton canvas', (.73, .68, .55))
linen = material('Ochre linen', (.57, .28, .095))
tile = material('Soapstone', (.14, .19, .18), .43)
door_green = material('Forest green entry', (.052, .14, .099))
oak = [material(f'Oak {i+1}', (.40+i*.023, .22+i*.016, .10+i*.011)) for i in range(5)]
brick = [material(f'Brick {i+1}', (.29+i*.025, .123+i*.011, .075+i*.008)) for i in range(4)]


def footprint(x0, x1, y0, y1):
    return [x0, -y1, x1, -y0]


class SolidMesh(MB):
    def box(self, x0, x1, y0, y1, z0, z1, mi=0):
        super().box(x0, x1, y0, y1, z0, z1, mi)
        if z0 < floor + 1.6 and z1 > floor + .14:
            colliders.append(footprint(x0, x1, y0, y1))


def deck(name, bounds, z0, z1, mat):
    mesh = MB()
    mesh.box(*bounds, z0, z1)
    mesh.build(name, mat)
    walkable.append([*footprint(*bounds), z1])


deck('House foundation', (-4.8, 4.8, -4, 4), 0, floor-.035, concrete)
walkable.append([*footprint(-4.8, 4.8, -4, 4), floor])
deck('Brick stoop', (-1.12, 1.12, 4, 5), 0, floor, concrete)
deck('Middle tread', (-1.12, 1.12, 5, 5.33), 0, .28, concrete)
deck('Lower tread', (-1.12, 1.12, 5.33, 5.67), 0, .14, concrete)
deck('Approach walk', (-.86, .86, 5.67, 9.8), -.06, .015, concrete)

masonry = MB()
for row in range(4):
    for start, end, y in [(-4.78, -1.13, 4.025), (1.13, 4.78, 4.025), (-4.78, 4.78, -4.025)]:
        x = start - (row % 2) * .125
        while x < end:
            masonry.box(max(start, x)+.007, min(end, x+.24), y-.02, y+.02,
                        row*.099+.02, row*.099+.104, rng.randrange(len(brick)))
            x += .25
masonry.build('Staggered foundation brick', brick)

boards = MB()
for row in range(53):
    y = -4 + row*8/53
    x = -4.8
    while x < 4.799:
        end = min(4.8, x+rng.uniform(.85, 2.45))
        if end-x < .014:
            break
        boards.box(x, end-.004, y, y+8/53-.003, floor-.045, floor, rng.randrange(len(oak)))
        x = end
boards.build('Staggered oak floorboards', oak)

for wall in plan['walls']:
    name, axis, span = wall['name'], wall['axis'], wall['span']
    b, out, depth = wall['plane'], wall['out'], wall['depth']
    thickness = sorted((b, b-out*depth)) if out else (b-depth/2, b+depth/2)
    openings = wall['openings']
    holes = [(*opening['span'], *opening['height']) for opening in openings]
    assert all(span[0] < a0 < a1 < span[1] and floor <= z0 < z1 <= ceiling for a0, a1, z0, z1 in holes)
    structure = SolidMesh()
    holed_wall(structure, axis, *span, *thickness, floor, ceiling, holes)
    structure.build(name + ' plaster', plaster)

    detail = MB()
    if out:
        face = Face(axis, b, out)
        lap_siding(detail, face, *span, floor, ceiling, holes, exposure=.145, fit_holes=True)
        for a in span:
            face.box(detail, a-.055, a+.055, 0, .029, floor, ceiling, 1)
        for opening, (a0, a1, z0, z1) in zip(openings, holes):
            if opening['kind'] == 'window':
                casing(detail, face, a0, a1, z0, z1, w=.081, mi=1)
                single_hung(face, detail, a0, a1, z0, z1, depth, units=2,
                            mi_frame=1, mi_glass=2, mi_grille=1, mi_return=3, mi_casing=1)
                window = SolidMesh()
                face.box(window, a0, a1, -.15, -.06, z0, z1)
            else:
                casing(detail, face, a0, a1, z0, z1, w=.08, mi=1, sill=False)
                inset = .035
                hinge = a0 + inset
                leaf = MB()
                local_face = Face('X', 0, 1)
                panel_leaf(local_face, leaf, 0, a1-a0-2*inset, z0, z1-inset, -.042, 0)
                lever(local_face, leaf, a1-a0-.13, z0+1.04, .012, mi=1)
                pivot = bpy.data.objects.new(opening['id'], None)
                bpy.context.scene.collection.objects.link(pivot)
                pivot.location = (hinge, b-.045, 0)
                leaf.build(opening['id'] + '-leaf', [door_green, iron]).parent = pivot
                doors.append({
                    'id': opening['id'], 'pivot': [hinge, -(b-.045)],
                    'width': a1-a0-2*inset, 'openAngle': -1.57,
                })
        detail.build(name + ' siding and casing', [pine, ivory, glass, plaster])
    else:
        for a0, a1, z0, z1 in holes:
            casing(detail, Face(axis, thickness[0], -1), a0, a1, z0, z1, mi=0, sill=False)
            casing(detail, Face(axis, thickness[1], 1), a0, a1, z0, z1, mi=0, sill=False)
        if detail.v:
            detail.build(name + ' doorway trim', ivory)

lid = MB()
lid.box(-4.56, 4.56, -3.76, 3.76, ceiling, ceiling+.08)
lid.build('Flat interior ceiling', plaster)
eave, extent, pitch, eave_z = 4.37, 5.13, .45, 3.15
roof_trim = MB()
for side in (-1, 1):
    y = side*eave
    slope(f'Roof slope {side}', [shingle], (0, y, eave_z), (1, 0), (0, -side), pitch,
          [(-extent, y), (extent, y), (extent, 0), (-extent, 0)])
    fascia_run(roof_trim, (-extent, y), (extent, y), eave_z, (0, side), mi=0)
    gutter(roof_trim, (-extent, y), (extent, y), eave_z-.055, (0, side), mi=1)
    downspout(roof_trim, 4.67, side*4.04, .32, eave_z-.05, (0, side), mi=1)
ridge_cap(roof_trim, (-extent, 0), (extent, 0), eave_z+eave*pitch, mi=1)
roof_trim.build('Fascia, gutters and ridge cap', [ivory, shingle])
for side in (-1, 1):
    gable = MB()
    # Extrude the gable profile through the end wall.
    gable._add([(x, y, z) for x in sorted((side*4.56, side*4.8))
                for y, z in [(-4, ceiling), (4, ceiling), (4, eave_z+.37*pitch-.09),
                             (0, eave_z+eave*pitch-.09), (-4, eave_z+.37*pitch-.09)]],
               [(0,1,2,3,4), (9,8,7,6,5), (0,5,6,1), (1,6,7,2), (2,7,8,3),
                (3,8,9,4), (4,9,5,0)], 0)
    gable.build(f'Gable {side}', pine)

furniture = SolidMesh()
furniture.box(-4.29,-3.37,.25,2.61,floor+.08,.86,0)
furniture.box(-4.29,-4.04,.25,2.61,.82,1.35,0)
for y in (.26, 1.39, 2.35):
    furniture.box(-4.05,-3.38,y,y+.22,.85,1.02,1)
furniture.box(-2.83,-1.84,.78,1.94,.84,.92,2)
for x in (-2.78,-1.99):
    for y in (.83,1.78):
        furniture.box(x,x+.09,y,y+.09,floor,.84,2)
furniture.box(-4.47,-1.23,-3.72,-3.03,floor,1.32,3)
furniture.box(-4.49,-1.2,-3.74,-3,1.32,1.37,4)
for x in (-4.42,-3.89,-3.36,-2.83,-2.3,-1.77):
    furniture.box(x,x+.47,-3.03,-3, .48,1.25,3)
    furniture.box(x+.12,x+.36,-2.99,-2.96,1.15,1.18,5)
furniture.box(-3.1,-2.56,-3.5,-3.16,1.37,1.382,5)
furniture.box(-2.87,-2.81,-3.58,-3.52,1.37,1.62,5)
furniture.box(-2.87,-2.81,-3.59,-3.44,1.59,1.64,5)
furniture.box(2.43,4.03,.58,2.72,floor+.07,.82,2)
furniture.box(2.43,4.03,.57,.73,.78,1.47,2)
furniture.box(2.47,3.99,.74,2.69,.82,1.01,0)
furniture.box(2.48,3.98,1.49,2.69,1.01,1.065,1)
for x in (2.55,3.3):
    furniture.box(x,x+.57,.85,1.28,1.015,1.13,0)
furniture.box(3.86,4.48,-2.98,-1.2,floor,.95,2)
furniture.build('Living room, kitchen and bedroom furniture', [cream, linen, wood, blue, tile, iron])

rugs = MB()
rugs.box(-3.22,-1.24,.53,2.24,floor+.005,floor+.015,0)
for i in range(16):
    y = .56 + i*.10
    rugs.box(-3.21,-1.25,y,y+.035,floor+.015,floor+.018,i%2+1)
rugs.build('Woven living room rug', [linen, cream, blue])
bpy.ops.export_scene.gltf(filepath=str(OUTPUT / 'cedar-house.glb'), export_format='GLB', export_yup=True)
(OUTPUT / 'house-collision.json').write_text(json.dumps({
    'colliders': colliders, 'walkable': walkable, 'doors': doors,
}, separators=(',', ':')) + '\n')
