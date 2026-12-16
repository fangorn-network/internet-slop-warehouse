"""Reduce the Poly Haven streetlamp's mesh for repeated use in streamed blocks."""
from pathlib import Path

import bpy

script = Path(__file__).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(script.parents[3] / 'parts' / 'haven' / 'ph-street-lamp-01.glb'))
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        bpy.context.view_layer.objects.active = obj
        reduce = obj.modifiers.new('Streamed streetlamp', 'DECIMATE')
        reduce.ratio = .23
        bpy.ops.object.modifier_apply(modifier=reduce.name)
bpy.ops.export_scene.gltf(filepath=str(script.parents[1] / 'assets' / 'streetlamp.glb'), export_format='GLB')
