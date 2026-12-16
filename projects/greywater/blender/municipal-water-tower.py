"""Run with blender --background --factory-startup --python municipal-water-tower.py."""
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
batches = {}


def material(name, color, metallic, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    return mat


paint = material('Oxidized lead-gray paint', (0.42, 0.47, 0.46), .33, .63)
steel = material('Painted structural steel', (.22, .26, .25), .42, .59)
iron = material('Weathered iron hardware', (.126, .097, .073), .42, .74)
concrete = material('Cast footings', (.29, .285, .253), 0, .88)


def finish(mat, name=None, smooth=False):
    obj = bpy.context.object
    obj.data.materials.append(mat)
    if smooth:
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
    batches.setdefault((mat, name), []).append(obj)
    return obj


def block(position, dimensions, mat, name=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=position)
    obj = finish(mat, name)
    obj.dimensions = dimensions
    return obj


def beam(a, b, dimensions, mat, name=None):
    a, b = Vector(a), Vector(b)
    obj = block((a+b)*.5, (*dimensions, (b-a).length), mat, name)
    obj.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()
    return obj


def tube(a, b, radius, mat, sides=8, name=None):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=(b-a).length, location=(a+b)*.5)
    obj = finish(mat, name)
    obj.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()


def shell(profile, segments, mat, name, worn=False):
    verts = [(r*cos(tau*i/segments), r*sin(tau*i/segments), z)
             for r, z in profile for i in range(segments)]
    faces = [(j*segments+i, j*segments+(i+1)%segments,
              (j+1)*segments+(i+1)%segments, (j+1)*segments+i)
             for j in range(len(profile)-1) for i in range(segments)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    finish(mat, name, True)
    if worn:
        colors = mesh.color_attributes.new(name='Paint weathering', type='FLOAT_COLOR', domain='POINT')
        for j, (_, z) in enumerate(profile):
            for i in range(segments):
                angle = tau*i/segments
                # Narrow vertical rust streaks below seams and scattered oxidation on the skirt.
                streak = max(0, sin(19*angle+.22*sin(z*1.6))-.68)*1.61
                rust = min(.83, streak*(.26+.46*(.5+.5*cos(angle*7+z*.81)))
                           + .09*(.5+.5*sin(angle*13+z*4)))
                shade = .90+.10*sin(angle*9+z*3)+.06*cos(angle*23-z*1.2)
                colors.data[j*segments+i].color = (
                    shade, shade*(1-.54*rust), shade*(1-.76*rust), 1)


radius = 3.04
equator = 19.13
profile = [(max(.10, radius*sin(pi/2*j/19)), equator-2.91*cos(pi/2*j/19)) for j in range(20)]
profile += [(radius, equator+(21.20-equator)*j/12) for j in range(1, 13)]
profile += [(3.13, 21.23), (3.13, 21.31), (3.11, 21.34), (2.32, 21.61),
            (1.54, 21.88), (.76, 22.15), (.11, 22.40)]
shell(profile, 96, paint, 'Riveted tank shell', worn=True)
for z, r in [(17.96, 2.791), (19.13, 3.04), (20.16, 3.04), (21.17, 3.04)]:
    shell([(r-.01,z-.016),(r+.015,z-.016),(r+.015,z+.016),(r-.01,z+.016)],
          64, steel, 'Rolled seams')
    for i in range(48):
        a = tau*i/48
        p = lambda d: (d*cos(a),d*sin(a),z)
        tube(p(r+.004), p(r+.028), .022, iron, 6)
tube((0,0,22.39), (0,0,22.63), .113, steel, 12)
tube((0,0,22.60), (0,0,22.66), .147, steel, 16)
tube((0,0,.12), (0,0,16.35), .218, steel, 16)
for z in [1.1,5.1,9.1,13.1,16.03]:
    tube((0,0,z-.045),(0,0,z+.045), .256, iron, 16)

levels = [.42, 5.31, 10.05, 14.73, 18.38]
anchors = [(-1,-1),(1,-1),(1,1),(-1,1)]


def leg(index, z):
    x, y = anchors[index]
    offset = 1.83+.172*max(0, z)/18.38
    return (x*offset, y*offset, z)


for i in range(4):
    a, b = leg(i,.28), leg(i,18.53)
    block((a[0],a[1],.135), (.76,.76,.43), concrete)
    block((a[0],a[1],.38), (.49,.49,.095), steel)
    for x in [-.164,.164]:
        for y in [-.164,.164]:
            tube((a[0]+x,a[1]+y,.40),(a[0]+x,a[1]+y,.48), .031, iron, 6)
    beam(a,b,(.17,.29),steel)
    for x in [-.15,.15]:
        beam((a[0]+x,a[1],a[2]),(b[0]+x,b[1],b[2]),(.071,.32),steel)
    for low, high in zip(levels,levels[1:]):
        neighbor = (i+1)%4
        cross_a, cross_b = leg(i,low+.17), leg(neighbor,high-.18)
        tube(cross_a,cross_b,.026,iron)
        tube(leg(neighbor,low+.17),leg(i,high-.18),.026,iron)
        beam(leg(i,high),leg(neighbor,high),(.103,.111),steel)
        block(leg(i,high-.03),(.36,.34,.30),iron)

deck_z = 18.65
shell([(3.44,deck_z-.067),(3.44,deck_z),(2.83,deck_z),(2.83,deck_z-.067)],
      64, steel, 'Catwalk deck')
for z, r in [(deck_z+.085,3.43),(deck_z+.55,3.44),(deck_z+1.02,3.44)]:
    shell([(r,z-.021),(r+.026,z),(r,z+.021),(r-.025,z),(r,z-.021)], 64, steel, 'Catwalk rail')
for i in range(24):
    a = tau*i/24
    beam((3.42*cos(a),3.42*sin(a),deck_z),(3.42*cos(a),3.42*sin(a),deck_z+1.03),(.034,.050),steel)

# The ladder runs up the street-facing side and has a cage above reachable height.
ladder_y = 2.12
for x in [1.70,2.12]:
    beam((x,ladder_y,.48),(x,ladder_y,19.63),(.039,.057),steel)
for i in range(60):
    z=.58+.317*i
    tube((1.70,ladder_y,z),(2.12,ladder_y,z),.014,iron)
for i in range(15):
    z=2.76+i*1.13
    points=[(1.91+.369*cos(pi*j/8),ladder_y+.46*sin(pi*j/8),z) for j in range(9)]
    for a,b in zip(points,points[1:]):
        beam(a,b,(.022,.039),steel)
for j in [1,3,5,7]:
    a=pi*j/8
    x,y=1.91+.369*cos(a),ladder_y+.46*sin(a)
    beam((x,y,2.76),(x,y,18.58),(.025,.030),steel)

for (mat,name), objects in batches.items():
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects)>1:
        bpy.ops.object.join()
    bpy.context.object.name = name or mat.name

output = Path(__file__).resolve().parents[1] / 'assets' / 'municipal-water-tower.glb'
bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB')
