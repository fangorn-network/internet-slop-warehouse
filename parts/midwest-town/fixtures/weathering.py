"""Procedural weathered materials for Cycles, and a baker that turns a kit component into one PBR texture set."""
# SPDX-License-Identifier: MIT
from math import radians
from pathlib import Path
import bpy
import numpy as np

RECIPES = {}


def _input(node, name, kind=None):
    for socket in node.inputs:
        if socket.name == name and (kind is None or socket.type == kind):
            return socket
    raise KeyError(f"{node.bl_idname} has no input {name} {kind}")


def _output(node, name, kind=None):
    for socket in node.outputs:
        if socket.name == name and (kind is None or socket.type == kind):
            return socket
    raise KeyError(f"{node.bl_idname} has no output {name} {kind}")


class Graph:
    def __init__(self, tree):
        self.tree, self.nodes, self.links = tree, tree.nodes, tree.links

    def node(self, kind, **values):
        n = self.nodes.new(kind)
        for key, value in values.items():
            setattr(n, key, value)
        return n

    def feed(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.links.new(value, socket)
        elif isinstance(value, (tuple, list)):
            socket.default_value = (*value, 1)[:len(socket.default_value)] if len(value) == 3 and len(socket.default_value) == 4 else value
        else:
            socket.default_value = value

    def math(self, op, a, b=0.0, c=None, clamp=False):
        n = self.node("ShaderNodeMath", operation=op, use_clamp=clamp)
        self.feed(n.inputs[0], a)
        self.feed(n.inputs[1], b)
        if c is not None:
            self.feed(n.inputs[2], c)
        return n.outputs[0]

    def mix_color(self, fac, a, b):
        n = self.node("ShaderNodeMix", data_type="RGBA")
        self.feed(_input(n, "Factor", "VALUE"), fac)
        self.feed(_input(n, "A", "RGBA"), a)
        self.feed(_input(n, "B", "RGBA"), b)
        return _output(n, "Result", "RGBA")

    def mix_value(self, fac, a, b):
        n = self.node("ShaderNodeMix", data_type="FLOAT")
        self.feed(_input(n, "Factor", "VALUE"), fac)
        self.feed(_input(n, "A", "VALUE"), a)
        self.feed(_input(n, "B", "VALUE"), b)
        return _output(n, "Result", "VALUE")

    def ramp(self, value, low, high):
        n = self.node("ShaderNodeMapRange", clamp=True)
        self.feed(n.inputs["Value"], value)
        n.inputs["From Min"].default_value = low
        n.inputs["From Max"].default_value = high
        return n.outputs["Result"]

    def noise(self, vector, scale, stretch=(1, 1, 1), detail=4.0, roughness=0.55):
        mapping = self.node("ShaderNodeMapping")
        self.feed(mapping.inputs["Vector"], vector)
        mapping.inputs["Scale"].default_value = stretch
        n = self.node("ShaderNodeTexNoise")
        self.links.new(mapping.outputs["Vector"], n.inputs["Vector"])
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = roughness
        return n.outputs["Fac"]


def weathered(name, base, *, metal=0.0, rough=0.6, fade=None, fade_amount=0.0, dirt=(0.075, 0.066, 0.052),
              grime=0.55, ground=(0.0, 1.3), streaks=0.0, chip=None, chip_amount=0.0, chip_metal=0.0,
              chip_rough=0.5, spangle=0.0, dust=0.0, bump=0.25, dots=0.0, emissive_dots=None):
    """A Principled material whose colour, roughness, metalness and height come from wear masks.

    Masks: cavity grime from AO, ground splash rising from object Z=ground[0], vertical run-off streaks,
    edge chips from the bevel/geometry normal difference, a chalky UV fade, top-facing dust, zinc spangle."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    g = Graph(mat.node_tree)
    g.nodes.clear()
    coords = g.node("ShaderNodeTexCoord").outputs["Object"]
    geometry = g.node("ShaderNodeNewGeometry")
    z = g.node("ShaderNodeSeparateXYZ")
    g.links.new(coords, z.inputs[0])
    z = z.outputs["Z"]
    fine = g.noise(coords, 38.0, detail=6.0)
    broad = g.noise(coords, 3.2, detail=3.0)

    color = base
    if spangle:
        voronoi = g.node("ShaderNodeTexVoronoi")
        g.links.new(coords, voronoi.inputs["Vector"])
        voronoi.inputs["Scale"].default_value = 70.0
        shade = g.math("MULTIPLY_ADD", _output(voronoi, "Color"), spangle, 1.0 - spangle * 0.5)
        tint = g.node("ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
        _input(tint, "Factor", "VALUE").default_value = 1.0
        g.feed(_input(tint, "A", "RGBA"), base)
        g.feed(_input(tint, "B", "RGBA"), shade)
        color = _output(tint, "Result", "RGBA")
    roughness = rough
    metalness = metal
    if fade is not None:
        chalk = g.math("MULTIPLY", g.ramp(broad, 0.38, 0.72), fade_amount, clamp=True)
        color = g.mix_color(chalk, color, fade)
        roughness = g.mix_value(chalk, roughness, min(1.0, rough + 0.22))

    ao = g.node("ShaderNodeAmbientOcclusion", samples=12)
    ao.inputs["Distance"].default_value = 0.06
    cavity = g.ramp(_output(ao, "AO"), 0.95, 0.35)
    splash = g.math("MULTIPLY", g.ramp(z, ground[1], ground[0]), g.ramp(broad, 0.25, 0.65))
    dirtiness = g.math("ADD", g.math("MULTIPLY", cavity, 0.85), g.math("MULTIPLY", splash, grime))
    if streaks:
        runs = g.ramp(g.noise(coords, 5.0, stretch=(9.0, 9.0, 0.35), detail=2.0), 0.52, 0.78)
        dirtiness = g.math("ADD", dirtiness, g.math("MULTIPLY", runs, streaks))
    # Soft, broad dirt: the fine noise only breaks the edge of the masks, it does not speckle them.
    dirtiness = g.math("MULTIPLY", dirtiness, g.math("MULTIPLY_ADD", g.ramp(fine, 0.25, 0.7), 0.35, 0.65), clamp=True)
    color = g.mix_color(dirtiness, color, dirt)
    roughness = g.mix_value(dirtiness, roughness, 0.93)
    metalness = g.mix_value(dirtiness, metalness, 0.0)

    if dust:
        up = g.node("ShaderNodeSeparateXYZ")
        g.links.new(_output(geometry, "Normal"), up.inputs[0])
        facing = g.math("MULTIPLY", g.ramp(up.outputs["Z"], 0.55, 0.95), dust)
        color = g.mix_color(g.math("MULTIPLY", facing, g.ramp(broad, 0.3, 0.6)), color, (0.30, 0.285, 0.255))

    height = g.math("MULTIPLY", fine, 0.25)
    if chip is not None:
        bevel = g.node("ShaderNodeBevel", samples=8)
        bevel.inputs["Radius"].default_value = 0.006
        dot = g.node("ShaderNodeVectorMath", operation="DOT_PRODUCT")
        g.links.new(bevel.outputs["Normal"], dot.inputs[0])
        g.links.new(_output(geometry, "Normal"), dot.inputs[1])
        edge = g.ramp(_output(dot, "Value", "VALUE"), 0.995, 0.93)
        speck = g.ramp(g.noise(coords, 22.0, detail=8.0, roughness=0.7), 0.58, 0.66)
        chips = g.math("MAXIMUM", g.math("MULTIPLY", edge, g.ramp(fine, 0.35, 0.55)),
                       g.math("MULTIPLY", speck, chip_amount))
        chips = g.math("MULTIPLY", chips, min(1.0, chip_amount * 2.0), clamp=True)
        color = g.mix_color(chips, color, chip)
        roughness = g.mix_value(chips, roughness, chip_rough)
        metalness = g.mix_value(chips, metalness, chip_metal)
        height = g.math("SUBTRACT", height, g.math("MULTIPLY", chips, 0.6))

    if dots:
        # Moulded LED lens: a hex field of small domes.
        cells = g.node("ShaderNodeTexVoronoi", feature="F1")
        mapping = g.node("ShaderNodeMapping")
        g.links.new(coords, mapping.inputs["Vector"])
        mapping.inputs["Scale"].default_value = (1, 1, 1)
        g.links.new(mapping.outputs["Vector"], cells.inputs["Vector"])
        cells.inputs["Scale"].default_value = dots
        cells.inputs["Randomness"].default_value = 0.0
        dome = g.ramp(_output(cells, "Distance"), 0.42, 0.12)
        height = g.math("ADD", height, g.math("MULTIPLY", dome, 1.5))
        color = g.mix_color(g.math("MULTIPLY", dome, 0.35), color, emissive_dots or base)

    bump_node = g.node("ShaderNodeBump")
    bump_node.inputs["Strength"].default_value = bump
    bump_node.inputs["Distance"].default_value = 0.004
    g.feed(bump_node.inputs["Height"], height)
    shader = g.node("ShaderNodeBsdfPrincipled")
    g.feed(shader.inputs["Base Color"], color)
    g.feed(shader.inputs["Roughness"], roughness)
    g.feed(shader.inputs["Metallic"], metalness)
    g.links.new(bump_node.outputs["Normal"], shader.inputs["Normal"])
    out = g.node("ShaderNodeOutputMaterial")
    g.links.new(shader.outputs["BSDF"], out.inputs["Surface"])
    RECIPES[mat.name] = {"color": color, "roughness": roughness, "metalness": metalness, "shader": shader, "output": out}
    return mat


def _as_socket(g, value, kind):
    if isinstance(value, bpy.types.NodeSocket):
        return value
    if kind == "color":
        n = g.node("ShaderNodeRGB")
        n.outputs[0].default_value = (*value, 1) if len(value) == 3 else value
        return n.outputs[0]
    n = g.node("ShaderNodeValue")
    n.outputs[0].default_value = value
    return n.outputs[0]


def _route(materials, channel):
    """Point every material's output at one channel through an emission shader (or back to the BSDF)."""
    for mat in materials:
        recipe = RECIPES[mat.name]
        g = Graph(mat.node_tree)
        out = recipe["output"]
        if channel == "surface":
            g.links.new(recipe["shader"].outputs["BSDF"], out.inputs["Surface"])
            continue
        emit = recipe.get("emit") or g.node("ShaderNodeEmission")
        recipe["emit"] = emit
        emit.inputs["Strength"].default_value = 1.0
        g.links.new(_as_socket(g, recipe[channel], "color" if channel == "color" else "value"), emit.inputs["Color"])
        g.links.new(emit.outputs["Emission"], out.inputs["Surface"])


def _target(materials, image):
    for mat in materials:
        g = Graph(mat.node_tree)
        node = next((n for n in g.nodes if n.bl_idname == "ShaderNodeTexImage" and n.label == "bake"), None)
        if node is None:
            node = g.node("ShaderNodeTexImage")
            node.label = "bake"
        node.image = image
        g.nodes.active = node


def _gltf_settings():
    group = bpy.data.node_groups.get("glTF Material Output")
    if group:
        return group
    group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    return group


def bake_component(root, out_dir, size=1024, samples=24):
    """Join a component's meshes, unwrap them, bake colour/normal/AO/roughness/metalness from the procedural
    materials, and replace them with one glTF-ready material. Saves the maps beside the .blend."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    # Some Blender builds ship without OpenImageDenoise; with denoising on, every shading bake comes back black.
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 6
    meshes = [o for o in root.children_recursive if o.type in {"MESH", "CURVE", "FONT"}]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = root.name + " baked"
    scene.cursor.location = root.matrix_world.translation
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    while joined.data.uv_layers:
        joined.data.uv_layers.remove(joined.data.uv_layers[0])
    joined.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    # Triangulate first so the baked tangent basis and the exported glTF tangents agree.
    bpy.ops.mesh.quads_convert_to_tris(quad_method="BEAUTY", ngon_method="BEAUTY")
    bpy.ops.uv.smart_project(angle_limit=radians(60), island_margin=0.003)
    bpy.ops.uv.pack_islands(rotate=True, margin=0.003)
    bpy.ops.object.mode_set(mode="OBJECT")
    materials = [s.material for s in joined.material_slots if s.material]
    slug = root.name.lower().replace(" ", "-")
    maps = {}
    for channel, colorspace in [("color", "sRGB"), ("roughness", "Non-Color"), ("metalness", "Non-Color"),
                                ("normal", "Non-Color"), ("ao", "Non-Color")]:
        image = bpy.data.images.new(f"{slug}-{channel}", size, size, alpha=False, float_buffer=False)
        image.colorspace_settings.name = colorspace
        _target(materials, image)
        if channel in {"color", "roughness", "metalness"}:
            _route(materials, channel)
            scene.cycles.samples = 4
            bpy.ops.object.bake(type="EMIT")
        elif channel == "normal":
            _route(materials, "surface")
            scene.cycles.samples = samples
            bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT")
        else:
            _route(materials, "surface")
            scene.cycles.samples = samples
            bpy.ops.object.bake(type="AO")
        maps[channel] = image
    _route(materials, "surface")

    def pixels(image):
        return np.array(image.pixels[:], dtype=np.float32).reshape(size, size, 4)

    orm = bpy.data.images.new(f"{slug}-orm", size, size, alpha=False)
    orm.colorspace_settings.name = "Non-Color"
    packed = np.ones((size, size, 4), dtype=np.float32)
    packed[..., 0] = pixels(maps["ao"])[..., 0]
    packed[..., 1] = pixels(maps["roughness"])[..., 0]
    packed[..., 2] = pixels(maps["metalness"])[..., 0]
    orm.pixels[:] = packed.ravel()
    # The baked colour already carries the cavity darkening; AO in the ORM only adds the large-scale term.
    files = {}
    for key, image in [("color", maps["color"]), ("normal", maps["normal"]), ("orm", orm)]:
        path = Path(out_dir) / "textures" / f"{slug}-{key}.png"
        path.parent.mkdir(exist_ok=True)
        image.filepath_raw = str(path)
        image.file_format = "PNG"
        image.save()
        files[key] = image

    baked = bpy.data.materials.new(root.name + " PBR")
    baked.use_nodes = True
    g = Graph(baked.node_tree)
    shader = g.nodes["Principled BSDF"]
    color = g.node("ShaderNodeTexImage", image=files["color"])
    g.links.new(color.outputs["Color"], shader.inputs["Base Color"])
    orm_node = g.node("ShaderNodeTexImage", image=files["orm"])
    split = g.node("ShaderNodeSeparateColor")
    g.links.new(orm_node.outputs["Color"], split.inputs["Color"])
    g.links.new(split.outputs["Green"], shader.inputs["Roughness"])
    g.links.new(split.outputs["Blue"], shader.inputs["Metallic"])
    normal_node = g.node("ShaderNodeTexImage", image=files["normal"])
    normal_map = g.node("ShaderNodeNormalMap")
    g.links.new(normal_node.outputs["Color"], normal_map.inputs["Color"])
    g.links.new(normal_map.outputs["Normal"], shader.inputs["Normal"])
    settings = g.node("ShaderNodeGroup")
    settings.node_tree = _gltf_settings()
    g.links.new(split.outputs["Red"], settings.inputs["Occlusion"])
    joined.data.materials.clear()
    joined.data.materials.append(baked)
    return joined
