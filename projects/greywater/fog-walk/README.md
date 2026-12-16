# Greywater · Riverview crossing

[Open the playable Greywater crossing](http://127.0.0.1:8094/projects/greywater/fog-walk/). The starting point is on the Lyon Park river path. Follow the shoreline under the bridge, continue to the land-side connector, and take it to the sidewalk. The sidewalk follows the expressway’s grade onto the bridge. Press M to see the route. Use WASD to move, Shift to move faster, and Esc to pause.

## Look and rendering

The frame renders once into a 4× MSAA half-float target. GTAO reads that target's depth and rebuilds normals from it, so it adds no second scene pass. A single composite pass fades the occlusion with the fog, applies AgX tone mapping, a light grade and vignette, and dithers the fog's gradients. Image-based light comes from a procedural fog dome (`fog-environment.js`) whose horizon is the fog colour, so a surface reads as its albedo against the veil. Misty Pines remains available as `environment.source: 'hdri'`. The fog keeps its density past a soft clear radius of about 5.5 m. Paving and soil read damp. Untextured materials share a micro-roughness map.

All tuned values live in `look.js`. Press **F9**, or open with `?debug=1`, for the look-dev panel, which covers tone mapping and exposure, environment, sun, fog, damp surfaces, AO, grade, and a frame and draw-call readout. **Copy config JSON** outputs a replacement `look.js` object.

## Region and scale

The playable layout uses an OpenStreetMap survey of the Ahdawagam trail, East Riverview Expressway, 2nd Avenue South and the west-bank paths. The mapped deck is 411.85 m long. The terrain grid samples the public USGS 3DEP bare-earth DEM at 2 m in a coordinate frame aligned with the bridge. Mapped footpaths, island positions and building footprints retain metre scale. Deck elevations interpolate between the adjoining grades. Bridge cross sections, parapets, piers, signals and fences are approximate meshes interpreted from the recordings and aerial reference.

In-game names use fictional labels. The collision model distinguishes the trail below from the deck above. It uses the same approach and trail profiles as the visible paving. The photographed fence, pavement and concrete supply surface materials. Clip **154402** shows the sidewalk and privacy fence. **154501** and **154601** show the deck, walkway and parapet. **154655** shows the signal heads and crosswalk approach. Geometry supplies the deck, slope, rails, signals and openings. The road shader confines paint to pavement and mixes a local planar reflection into irregular puddles near the junction. Earlier scan experiments remain available in the [capture viewer](http://127.0.0.1:8094/projects/greywater/fog-walk/scan.html) for comparison.

## Street and park fixtures

The intersection fixtures use the Wisconsin MUTCD and WisDOT drawings as visual references. The push buttons and signs are modeled props. Lamp height and placement are interpreted from the footage and mapped sidewalks. The park uses fictional signage and incorporates the reference park's shared-use trail, leashed-dog guidance, picnic shelter, tables and grill.

- [Wisconsin MUTCD, Part 4 (pedestrian signals and actuation)](https://wisconsindot.gov/dtsdManuals/traffic-ops/manuals-and-standards/wmutcd/2023wmutcd-ch04.pdf)
- [WisDOT curb-ramp warning plates](https://wisconsindot.gov/rdwy/sdd/sdd442.pdf#page=8)
- [WisDOT roadway lighting guidance](https://www.wisconsindot.gov/Pages/doing-bus/local-gov/traffic-ops/manuals-and-standards/teops/ch11.aspx)
- [City park facilities and leash rules](https://www.wirapids.gov/Facilities/Facility/Details/Lyon-Park-11)

## Midwest town pass

[Open the local photo comparison](http://127.0.0.1:8094/artifacts/greywater/town-review/). It includes the century house from two angles, the road and park approach, and four postwar house types. The camera positions are approximate. The supplied photos were used as references.

The playable crossing now uses the [Midwest Warehouse part candidates](../../../parts/greywater-midwest.parts.json) for exterior geometry, house materials, repairs, atmosphere and verge grass. The kit generates recessed glazed or boarded openings, weathered trim, shingled roofs, and collision footprints in metres. The mapped layouts use exterior shells. The century house uses a single roof slope over the porch with a shed dormer and a detached garage. The park path connects to the curb ramp and forks into the grounds. The road uses 2 m asphalt tiles, a second aggregate scale, a location-specific decal atlas and separate shallow puddle reflections. Depressions in the pothole decals are visual.

The local preview uses licensed Warehouse copies of [Asphalt 01](https://polyhaven.com/a/asphalt_01), [Misty Pines](https://polyhaven.com/a/misty_pines), [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) and the Warehouse Northwoods maple and bark parts. The asset reuse and original module licensing are recorded in the manifest. The new parts await publication approval.

## Bridge and park condition pass

The park mouth uses one graded concrete ramp. Its cast warning band shares end vertices, width and elevation with the walk. The bridge approach reserves clearance for the asphalt above the underpass apron. Its deck has refreshed lane layouts, tire tracks, tar repairs, worn paint and small fractured curb pieces.

The roadway luminaire and debris are original Blender assets. The build script and editable Blender files are in [the fixture folder](../../../parts/midwest-town/fixtures/). The original lamp model is unpowered. The dry-looking ground uses the 4 m [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) material. The deadfall is derived from [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk). Both scans are by Rob Tuytel under CC0. The HDRI supplies light. The visible sky uses procedural haze and a separate distant smoke field.

[Open the comparison](http://127.0.0.1:8094/artifacts/greywater/wasteland-review/). The [new Warehouse asset records](../../../parts/greywater-roadway.parts.json) are staged locally for review.

## Street hardware and deck construction

[Shared pavement review](http://127.0.0.1:8094/artifacts/greywater/pavement-review/) · [Previous street hardware review](http://127.0.0.1:8094/artifacts/greywater/street-kit-review/). The junction, park and bridge reuse geometry authored in Blender. The [street kit source](../../../parts/midwest-town/fixtures/street-infrastructure.blend) contains separately rooted masts, signal heads, pedestrian assemblies, mounted plaques, controller cabinets, grates, rail hardware, and picnic furniture. Signal lenses and pedestrian displays are dark. The [hardwood kit](../../../parts/midwest-town/fixtures/dead-hardwoods.blend) provides four differently branched dead trees. Blender fuses the major forks into a continuous surface. The root placements use the triangles of the rendered terrain.

The primary road uses one continuous graded asphalt mesh from the west town section across the bridge to the east bank. The bridge finish supplies the asphalt and repair treatment along the main routes. A separate lane layout follows the roadway edges and leaves space for junction markings. Potholes and ruts perturb the mesh and walking support. A second close-range decal layer follows the measured world positions of the damage. The sidewalks have thickness and graded support. The south curb opens at the side street and at the park ramp. Soil, sidewalk, parapets and placements follow the surveyed crossing data. These parts are staged for review.

## Metadata and capture placement

ExifTool 13.55 with embedded metadata enabled and FFprobe inspected the 15 videos and four photos. The videos contained HEVC and AAC tracks, static display rotation and Android capture-rate tags. Each had the Samsung movie user atoms SDLN, smrd, auth, smta and cami, with no bytes after the final top-level MP4 box. The extracted fields contain no GPS coordinates or sampled gyro/gimbal measurements. The georeference belongs to the map. The COLMAP camera tracks remain in independent local coordinates.

A targeted COLMAP trial tested 141 masked frames across the sidewalk, bridge return and intersection recordings. The strongest intersection component registered 31 frames and 598 landmarks, all from clip **154655**. The bridge-return component registered 10 frames. Neither provided a verified cross-clip or surveyed camera alignment, so the playable crossing uses mapped geometry and surface samples.

## Rebuild locally

Use Python with Pillow and NumPy, plus FFmpeg. Run from the Warehouse root.

```sh
python3 projects/greywater/fog-walk/build-crossing-map.py "$public_osm_extract" "$usgs_geotiff" projects/greywater/fog-walk/crossing-map.json
python3 projects/greywater/fog-walk/prepare-capture.py "$capture_zip"
python3 -m http.server 8094 --bind 127.0.0.1
```

The OSM extract covers `-89.8393,44.38145,-89.8317,44.38685`. The 320 × 320 GeoTIFF was requested in EPSG:4326 using the bounds `-89.8391,44.3816,-89.8322,44.3865`. The builder reads the tiepoint and pixel scale recorded by the GeoTIFF. Capture-derived assets live in `capture/`. The three surface tiles shared with the Outskirts are included in its local game package.

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [Mapped Riverview bridge](https://www.openstreetmap.org/way/116421383) · [City GIS](https://www.wirapids.gov/379/MapsGIS) · [USGS 3DEP elevation service](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer)

## Earlier neighborhood reconstruction

`solve-walk.py` samples all 15 videos and four photographs into one feature database. It matches frames within each clip and across clips that may share landmarks. The detailed run uses higher-resolution exterior frames, per-clip camera intrinsics, and shorter candidate windows around the transitions. Its `coverage.json` records the source breakdown of each connected component.

```sh
python3 projects/greywater/fog-walk/solve-walk.py "$capture_zip" /tmp/greywater-joint --detailed
python3 projects/greywater/fog-walk/solve-walk.py "$capture_zip" /tmp/greywater-joint-dense --detailed --extend-neighborhood /tmp/greywater-joint
```

The detailed joint pass examined 525 samples. Its two largest models registered 82 frames from the residential walk and 79 frames from the street-to-house approach. The latter has 7,823 sparse landmarks and a 0.617 px mean reprojection error at 720 × 1280. A separate river-path model registered 31 frames across two clips. The bridge footage and river still registered together, with low detail over the water in the trained preview.

Inserting 4 fps samples through the street turn gave the two neighborhood components 20 shared registered images. I aligned them on those views and jointly retriangulated the 301-camera union. The merged model uses 25 frames from clip **154907**, 203 from **155027**, and 73 from **155129**. It contains 24,546 landmarks at a mean reprojection error of 0.610 px. The river remains a separately registered area.

To reproduce the joint neighborhood model, identify the two components with shared registered cameras in the dense run, then use their original database and sampled images.

```sh
python3 projects/greywater/fog-walk/merge-walk.py "$first_model" "$second_model" "$features_db" "$sampled_images" /tmp/greywater-neighborhood-model
```

## Browser splat viewer

[Connected neighborhood scan](http://127.0.0.1:8094/projects/greywater/fog-walk/scan.html?site=walk) displays the merged camera track alongside a closer house model and the original riverside scan. Drag for a small sideways camera offset. Camera poses are local to each site. The splats remain soft on features with limited angle coverage. The mapped crossing is a separate environment.

For a new local splat, use PyCOLMAP `undistort_images` on the selected connected camera model. Train Brush on the output `images/` and `sparse/` dataset. Export the checkpoint with the undistorted camera model so the viewer receives the intrinsics that match its training images.

```sh
python3 projects/greywater/fog-walk/export-scan.py "$undistorted_model" "$brush_ply" --site house
```

The existing river-path scan uses the 500-step checkpoint from the first pass. The updated house scan uses the 800-step checkpoint from the joint street-to-house camera model. The connected neighborhood viewer uses the merged camera model and a separate 750-step checkpoint. That checkpoint reached 21.47 dB mean PSNR across 19 held-out images. Both run in Spark with WebGL.

For a fresh viewer install, use Spark 2.4.0 and Three 0.180.0. Place Spark’s `dist/spark.module.min.js` and Three’s `build/three.module.min.js` and `build/three.core.min.js` under `capture/viewer/`. Place Three’s `examples/jsm/postprocessing/Pass.js` under `capture/viewer/addons/postprocessing/`.

[COLMAP](https://colmap.github.io/tutorial.html) · [Brush](https://github.com/ArthurBrussee/brush) · [Spark](https://sparkjs.dev/docs/)
