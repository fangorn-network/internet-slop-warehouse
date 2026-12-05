"""Create a gameplay LOD for Rob Tuytel's CC0 Poly Haven Dead Tree Trunk."""
# SPDX-License-Identifier: MIT
import os
import bpy
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=os.path.abspath("parts/haven/ph-dead-tree-trunk.glb"))
for obj in bpy.context.scene.objects:
    if obj.type == "MESH":
        modifier=obj.modifiers.new("Preserve silhouette at walking distance","DECIMATE")
        modifier.ratio=0.18
bpy.ops.export_scene.gltf(filepath=os.path.abspath("parts/midwest-town/fixtures/dead-log-lod.glb"),
    export_format="GLB",export_apply=True)
