# Cedar House

An original, single-storey house built in Blender with the Warehouse's pinned OpenHouse 3D modules. The walkthrough uses Mercy Moving's first-person controls.

From the Warehouse root, run:

```sh
python3 -m http.server 8091 --bind 127.0.0.1
```

Open [the walkthrough](http://127.0.0.1:8091/projects/cedar-house/). Use [the Mercy Moving setting](http://127.0.0.1:8091/projects/cedar-house/?setting=mercy) to inspect the same house beside the main road of an existing Warehouse scene. The surrounding town is scenery in this preview. Walk with WASD, sprint with Shift, drag to look, and press E near the front door.

## Rebuild

Edit the wall and opening dimensions in `plan.json` or the materials and furnishings in `build.py`. The plan uses metres and Blender's Z-up coordinates. The builder generates the visible geometry and collision data together.

```sh
blender -b --factory-startup --python-exit-code 1 --python projects/cedar-house/build.py
node projects/cedar-house/optimize.mjs
```

The output in [parts/cedar-house](../../parts/cedar-house/) uses metres with Y up and the front facing negative Z. The [parts manifest](../../parts/cedar-house.parts.json) describes the GLB and collision sidecar. Collision rectangles use `[minX,minZ,maxX,maxZ]` and walkable rectangles append the surface height. Door records identify the GLB node, hinge position, leaf width, and open angle. [house.js](house.js) loads both files and runs movement and interaction in model-local coordinates. Transform a scene's positions into model-local coordinates when placing the house away from the scene origin.

OpenHouse 3D modeling code is credited to Yunfan Ye and contributors under [its MIT license](../../parts/upstream/yunfanye-openhouse-3d/LICENSE). The [mirror manifest](../../parts/upstream/openhouse-3d.parts.json) pins the exact source revision. The Cedar House geometry and material palette are authored in the build script and use no textures or listing media.
