"""Refine the existing rigged Quaternius animals without replacing their actions."""
from math import atan2, sin
from pathlib import Path

import bpy

assets = Path(__file__).resolve().parents[1] / 'assets'

for source, output, wolf in [
    ('trail-dog.glb', 'kennel-dog.glb', False),
    ('feral-hound.glb', 'county-wolf.glb', True),
]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(assets / source), merge_vertices=True)
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH':
            continue
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        # The GLB duplicates corners where normals and materials change. Weld the
        # coincident positions before subdivision so those faces stay joined.
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.remove_doubles(threshold=.000001)
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        cage = obj.modifiers.new('Rounded coat silhouette', 'SUBSURF')
        cage.levels = 1
        while obj.modifiers[0] != cage:
            bpy.ops.object.modifier_move_up(modifier=cage.name)
        bpy.ops.object.modifier_apply(modifier=cage.name)
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
        colors = obj.data.color_attributes.new(name='Coat', type='FLOAT_COLOR', domain='POINT')
        bounds = list(obj.bound_box)
        z0,z1=min(p[2] for p in bounds),max(p[2] for p in bounds)
        y0,y1=min(p[1] for p in bounds),max(p[1] for p in bounds)
        for vertex in obj.data.vertices:
            p=vertex.co
            h=(p.z-z0)/(z1-z0)
            l=(p.y-y0)/(y1-y0)
            coarse=.54+.22*sin(l*52+h*11)+.13*sin(p.x*950+l*71-h*32)
            patch=sin(l*19+h*12+atan2(p.x,p.z)*.44)
            winter=max(.0,min(1.,.62+patch*.32+(1-h)*.18))
            colors.data[vertex.index].color=(
                (.73+coarse*.24)*(.86+winter*.13),
                (.67+coarse*.27)*(.86+winter*.13),
                (.60+coarse*.30)*(.88+winter*.12),1)
        for i,mat in enumerate(obj.data.materials):
            shader=mat.node_tree.nodes.get('Principled BSDF')
            shader.inputs['Metallic'].default_value=0
            shader.inputs['Roughness'].default_value=.94 if i<2 else .51
            if i<2:
                shader.inputs['Base Color'].default_value=(
                    ((.31,.28,.22,1) if i==0 else (.47,.45,.41,1)) if wolf else
                    ((.14,.118,.089,1) if i==0 else (.36,.30,.22,1)))
            elif not wolf and i==3:
                shader.inputs['Base Color'].default_value=(.24,.195,.105,1)
    bpy.ops.export_scene.gltf(filepath=str(assets / output), export_format='GLB', export_animation_mode='NLA_TRACKS')
