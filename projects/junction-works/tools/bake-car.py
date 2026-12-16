import bpy
import sys
from mathutils import Vector

source, target = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
points = [obj.matrix_world @ Vector(point) for obj in bpy.context.scene.objects if obj.type == 'MESH' for point in obj.bound_box]
low = Vector(tuple(min(p[i] for p in points) for i in range(3)))
high = Vector(tuple(max(p[i] for p in points) for i in range(3)))
center = (low + high) / 2
bpy.ops.object.camera_add(location=(center.x, center.y, high.z + 5))
camera = bpy.context.object
camera.data.type = 'ORTHO'
camera.data.ortho_scale = max(high.x-low.x, high.y-low.y) * 1.11
scene = bpy.context.scene
scene.camera = camera
world = bpy.data.worlds.new('Daylight')
scene.world = world
world.use_nodes = True
world.node_tree.nodes.get('Background').inputs[0].default_value = (.7,.78,.9,1)
world.node_tree.nodes.get('Background').inputs[1].default_value = .7
bpy.ops.object.light_add(type='SUN', rotation=(.32,-.25,-.2))
bpy.context.object.data.energy = 2.1
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = False
scene.render.resolution_x = scene.render.resolution_y = 128
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.filepath = target
bpy.ops.render.render(write_still=True)
