"""Build four leafless hardwoods with continuous wood across the major forks."""
# SPDX-License-Identifier: MIT
from math import atan2, cos, pi, sin
from pathlib import Path
from random import Random
import bpy
from mathutils import Vector
from mathutils.kdtree import KDTree

OUT = Path(__file__).resolve().parent
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

bark = bpy.data.materials.new("Hardwood bark")
bark.diffuse_color = (.24, .196, .157, 1)
UP = Vector((0, 0, 1))


def frame(axis):
    u = axis.cross(Vector((1, 0, 0)) if abs(axis.z) > .89 else UP).normalized()
    return u, axis.cross(u)


class StemMesh:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.axes = []

    def add(self, points, widths, sides, seed):
        start = len(self.vertices)
        for i, (point, radius) in enumerate(zip(points, widths)):
            axis = (points[min(i+1, len(points)-1)]-points[max(i-1, 0)]).normalized()
            u, v = frame(axis)
            for k in range(sides):
                angle = (k/sides)*2*pi
                ridges = 1+.095*cos(angle*3+seed)+.049*sin(angle*7+i*.28+seed)
                self.vertices.append(point + radius*ridges*(u*cos(angle) + v*sin(angle)))
        self.faces.append(tuple(reversed(range(start, start+sides))))
        for i in range(len(points)-1):
            a, b = points[i:i+2]
            self.axes.append((a,b))
            for j in range(sides):
                v0 = start+i*sides+j
                v1 = start+i*sides+(j+1)%sides
                self.faces.append((v0,v1,v1+sides,v0+sides))
        end = start+(len(points)-1)*sides
        self.faces.append(tuple(range(end,end+sides)))

    def object(self, name, parent):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        data.update()
        obj = bpy.data.objects.new(name,data)
        bpy.context.collection.objects.link(obj)
        obj.parent=parent
        data.materials.append(bark)
        return obj


def curve(start, direction, length, spread, steps, lean):
    direction=direction.normalized()
    u,v=frame(direction)
    end = start + direction*length + UP*length*lean
    a = start + direction*length*.27 + u*length*spread*.09
    b = start + direction*length*.67 + v*length*spread*.28 + UP*length*lean*.72
    return [start*(1-t)**3 + a*(3*t*(1-t)**2) + b*(3*t*t*(1-t)) + end*t**3
            for t in (i/steps for i in range(steps+1))]


def bark_uv(mesh, axes):
    grid=KDTree(len(axes))
    for i,(a,b) in enumerate(axes): grid.insert((a+b)*.5,i)
    grid.balance()
    base=mesh.uv_layers.new(name="Grain aligned to branches")
    coords=[]
    for vertex in mesh.vertices:
        p=vertex.co
        near=None
        for _,index,_ in grid.find_n(p, min(12,len(axes))):
            a,b=axes[index]
            axis=(b-a).normalized()
            long=(p-a).dot(axis)
            dist=(p-a-axis*max(0,min(long,(b-a).length))).length_squared
            if near is None or dist<near[0]: near=(dist,a,axis,long)
        _,a,axis,long=near
        u,v=frame(axis)
        radial=p-a-axis*long
        coords.append(((atan2(radial.dot(v),radial.dot(u))/(2*pi)+.5),p.dot(axis)/2.2))
    for face in mesh.polygons:
        face.use_smooth=True
        indices=list(face.loop_indices)
        uv=[coords[mesh.loops[j].vertex_index] for j in indices]
        wraps=max(u for u,_ in uv)-min(u for u,_ in uv)>.58
        for j,(u,v) in zip(indices,uv):
            base.data[j].uv=(u+1 if wraps and u<.38 else u,v)


def tree(seed, variant):
    random=Random(seed)
    root=bpy.data.objects.new("Dead hardwood %d" % variant, None)
    bpy.context.collection.objects.link(root)
    core, twigs=StemMesh(),StemMesh()
    height=[12.3,9.4,10.7,8.0][variant]
    diameter=[.70,.53,.63,.49][variant]
    phi=[.2,1.33,3.76,5.44][variant]

    def grow(points,radius,order,depth,tip=0.0):
        shell=core if radius>=.064 else twigs
        widths=[]
        for i in range(len(points)):
            u=i/(len(points)-1)
            # A branch shoulder rounds into the stem, then gives way to a slender curved tip.
            base=radius*(1.19-.19*min(1,u*7))
            widths.append(max(.003,base*(1-u)**(.78 if order==0 else .61)+tip*u))
        shell.add(points,widths,12 if radius>.18 else 8 if radius>.043 else 5,seed*.318+len(shell.axes)*.2)
        if not depth:
            return
        sprouts=random.sample(range(2,len(points)-1), min(len(points)-3,(5 if order==0 else 3 if order==1 else 2)))
        for j in sprouts:
            t=j/(len(points)-1)
            direction=(points[j+1]-points[j-1]).normalized()
            u,v=frame(direction)
            a=phi+j*2.399+random.uniform(-.65,.65)
            side=u*cos(a)+v*sin(a)
            aim=direction*(.58+random.random()*.29)+side*(.39+random.random()*.52)+UP*.11
            length=(points[-1]-points[0]).length*random.uniform(.29,.53)*(1.07-t*.43)
            origin=points[j]-side*widths[j]*.22
            child=curve(origin,aim,length,random.uniform(-.83,.87),8 if order<2 else 5,random.uniform(-.07,.29))
            child_radius=widths[j]*random.uniform(.37,.54)
            if random.random()<.095 and order<2:
                child=child[:max(3,len(child)//2)]
                grow(child,child_radius,order+1,0,child_radius*.25)
            else:
                grow(child,child_radius,order+1,depth-1)

    # A mostly upright leader with a lopsided crown. Two of the forms also have a competing leader.
    center=Vector((0,0,-.20))
    primary=curve(center,Vector((.08*cos(phi),.11*sin(phi),1)),height,(-.51,.52,.70,-.73)[variant],22,.03)
    grow(primary,diameter*.50,0,3,.012 if variant==3 else 0.0)
    for i,where in enumerate([.27,.38,.52,.58,.74]):
        j=round(where*(len(primary)-1))
        theta=phi+i*2.42+random.uniform(-.38,.42)
        slant=[.54,.29,.69,.31,.72][i]
        direction=Vector((cos(theta),sin(theta),slant))
        length=height*random.uniform(.26,.39)
        rootRadius=diameter*random.uniform(.126,.192)*(1-where*.49)
        grow(curve(primary[j],direction,length,random.uniform(-1.17,.86),11,.24),rootRadius,1,3)
    if variant in (1,2):
        j=5 if variant==1 else 8
        angle=phi+.9
        stem=curve(primary[j],Vector((.29*cos(angle),.41*sin(angle),1)),height*.65,.83,16,.11)
        grow(stem,diameter*.31,0,3)
    for i in range(7):
        a=i*2*pi/7+random.uniform(-.29,.29)
        out=Vector((cos(a),sin(a),0))
        size=random.uniform(.58,.91)
        core.add([Vector((0,0,.14)),out*.27+Vector((0,0,.02)),out*size+Vector((0,0,-.19))],
                 [diameter*.37,diameter*.18,.032],12,seed*.7+i)

    woodwork=core.object("Continuous trunk and main forks",root)
    bpy.context.view_layer.objects.active=woodwork
    weld=woodwork.modifiers.new("Blended branch crotches","REMESH")
    weld.mode='VOXEL'
    weld.voxel_size=.034
    weld.use_smooth_shade=True
    bpy.ops.object.modifier_apply(modifier=weld.name)
    smoothing=woodwork.modifiers.new("Soften bark silhouette","SMOOTH")
    smoothing.factor=.93
    smoothing.iterations=4
    bpy.ops.object.modifier_apply(modifier=smoothing.name)
    decimate=woodwork.modifiers.new("Game geometry","DECIMATE")
    decimate.ratio=.25
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    woodwork.data.validate(clean_customdata=False)
    bark_uv(woodwork.data,core.axes)
    if twigs.faces:
        crown=twigs.object("Fine branches and twigs",root)
        crown.data.validate(clean_customdata=False)
        bark_uv(crown.data,twigs.axes)
    root.location.x=variant*12
    return root


roots=[tree(seed,i) for i,seed in enumerate([6013,1243,9011,3451])]
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'dead-hardwoods.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'dead-hardwoods.glb'),export_format='GLB',export_apply=True)

for root in roots:
    for child in root.children:
        bpy.context.view_layer.objects.active=child
        lod=child.modifiers.new("Distant silhouette LOD","DECIMATE")
        lod.ratio=.24 if "Continuous" in child.name else .36
        bpy.ops.object.modifier_apply(modifier=lod.name)
        child.data.validate(clean_customdata=False)
bpy.ops.export_scene.gltf(filepath=str(OUT/'dead-hardwoods-far.glb'),export_format='GLB',export_apply=True)
