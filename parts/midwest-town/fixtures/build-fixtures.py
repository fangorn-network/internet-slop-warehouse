"""Build Greywater's unpowered roadway luminaire and debris in Blender."""
# SPDX-License-Identifier: MIT
from math import cos, sin, pi
from pathlib import Path
from random import Random
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parent
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def material(name, color, metallic, roughness):
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*color, 1)
    result.use_nodes = True
    shader = result.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return result


steel = material("Galvanized steel", (0.205, 0.215, 0.203), 0.69, 0.69)
dark = material("Cast base and gasket", (0.062, 0.065, 0.060), 0.52, 0.86)
rust = material("Exposed oxidation", (0.152, 0.070, 0.041), 0.20, 0.89)
glass = material("Unpowered prismatic refractor", (0.16, 0.175, 0.162), 0.08, 0.51)
concrete = material("Weathered concrete", (0.247, 0.225, 0.193), 0.0, 0.94)
fracture = material("Fractured aggregate", (0.163, 0.149, 0.123), 0.0, 0.98)


def finish(obj, name, mat):
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def mesh(name, vertices, faces, mat):
    geometry = bpy.data.meshes.new(name)
    geometry.from_pydata(vertices, [], faces)
    geometry.update()
    obj = bpy.data.objects.new(name, geometry)
    bpy.context.collection.objects.link(obj)
    return finish(obj, name, mat)


def loft(name, rings, mat, smooth=True, close=True):
    sides = len(rings[0])
    faces = []
    for row in range(len(rings)-1):
        for col in range(sides):
            j = (col+1) % sides
            faces.append((row*sides+col, row*sides+j, (row+1)*sides+j, (row+1)*sides+col))
    if close:
        faces.extend([tuple(reversed(range(sides))), tuple((len(rings)-1)*sides+j for j in range(sides))])
    obj = mesh(name, [point for ring in rings for point in ring], faces, mat)
    for face in obj.data.polygons:
        face.use_smooth = smooth and len(face.vertices) == 4
    return obj


def round_column(name, sections, mat, sides=16):
    rings = [[(r*cos(i*2*pi/sides), r*sin(i*2*pi/sides), z)
              for i in range(sides)] for z, r in sections]
    return loft(name, rings, mat)


def box(name, location, dimensions, mat, bevel):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = finish(bpy.context.object, name, mat)
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = obj.modifiers.new("Rounded edges", "BEVEL")
    mod.width = bevel
    mod.segments = 2
    return obj


def tube(name, points, radius, mat):
    rings = []
    for i, p in enumerate(points):
        a = Vector(points[max(0, i-1)])
        b = Vector(points[min(len(points)-1, i+1)])
        tangent = (b-a).normalized()
        u = tangent.cross(Vector((1,0,0))).normalized()
        v = tangent.cross(u)
        rings.append([Vector(p)+radius*(u*cos(j*pi/5)+v*sin(j*pi/5)) for j in range(10)])
    return loft(name, rings, mat)


def write_glb(name):
    bpy.ops.export_scene.gltf(filepath=str(OUT / name), export_format="GLB", export_yup=True, export_apply=True)


round_column("Pier with beveled rim", [(0,0.25), (0.075,0.248), (0.173,0.226), (0.19,0.212)], concrete)
round_column("Cast flange", [(0.18,0.155), (0.20,0.155), (0.26,0.135), (0.30,0.102)], dark)
for x in (-0.092, 0.092):
    for y in (-0.092, 0.092):
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.021, depth=0.034, location=(x,y,0.215))
        finish(bpy.context.object, "Anchor nut", rust)
round_column("Tapered octagonal shaft", [(0.28,0.095),(0.33,0.09),(2.2,0.077),(5.9,0.052),(7.39,0.046)], steel, 12)
box("Gasket under inspection cover", (0.091,0,0.795), (0.024,0.142,0.36), dark, 0.009)
box("Inspection cover", (0.106,0,0.79), (0.014,0.118,0.328), steel, 0.007)
for z in (0.667,0.914):
    box("Flush captive screw", (0.115,0,z), (0.008,0.022,0.022), rust, 0.003)
points=[]
for i in range(19):
    u=i/18
    points.append((0, -2.16*(0.40*u+0.60*u*u), 7.23+0.99*sin(u*pi/2)))
tube("Sweep arm", points, 0.046, steel)
tube("Slip fitter", [(0,-2.03,8.22),(0,-2.22,8.235),(0,-2.34,8.24)], 0.063, dark)


def optic(name, sections, mat):
    rings=[]
    for y,w,low,high in sections:
        rings.append([(w*cos(j*2*pi/16),y,(low+high)/2+(high-low)/2*sin(j*2*pi/16))
                      for j in range(16)])
    return loft(name, rings, mat)


optic("Die-cast cobra housing", [(-2.22,.056,8.184,8.286),(-2.34,.119,8.13,8.31),
      (-2.54,.162,8.12,8.303),(-2.77,.138,8.13,8.27),(-2.93,.085,8.153,8.217),(-2.99,.018,8.17,8.197)], steel)
optic("Lower retaining rim", [(-2.37,.083,8.119,8.15),(-2.52,.135,8.104,8.153),
      (-2.77,.114,8.111,8.151),(-2.91,.036,8.144,8.169)], dark)
optic("Dulled drop lens", [(-2.40,.039,8.116,8.136),(-2.51,.110,8.061,8.144),
      (-2.73,.098,8.069,8.139),(-2.86,.031,8.118,8.143)], glass)
box("Latch", (0.153,-2.62,8.146), (.025,.081,.04), rust,.005)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "roadway-luminaire.blend"))
write_glb("roadway-luminaire.glb")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

for seed, name, w, d, h in [(715, "Angular spall", .39,.26,.11), (32, "Broad asphalt fragment", .54,.31,.067),
                            (48, "Broken curb chunk", .66,.33,.14)]:
    random = Random(seed)
    angles = [i*2*pi/9 + random.uniform(-.21,.21) for i in range(9)]
    radial = [(cos(a)*w*random.uniform(.35,.57), sin(a)*d*random.uniform(.36,.59)) for a in angles]
    rings=[[(x*shrink,y*shrink, (z if level==0 else z*random.uniform(.74,1.23))) for x,y in radial]
           for level, (shrink,z) in enumerate([(0.88,0.0), (1.0,h*0.39), (.76,h)])]
    obj = loft(name, rings, concrete if seed!=32 else fracture, smooth=False)
    obj.data.materials.append(fracture)
    for face in obj.data.polygons:
        if random.random() < .31:
            face.material_index = 1
    root = bpy.data.objects.new(name + " root", None)
    bpy.context.collection.objects.link(root)
    obj.parent = root
    if seed==48:
        tube("Bent exposed rebar", [(-.12,0,.065),(-.25,-.023,.092),(-.32,-.07,.086),(-.37,-.09,.039)], .010, rust).parent = root
    root.location.x = {715:0,32:2,48:4}[seed]
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "roadway-debris.blend"))
write_glb("roadway-debris.glb")
