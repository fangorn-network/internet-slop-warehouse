# Greywater asset credits

- The live dogs, wolves, and crows use Majid Manzarpour’s Three.js Procedural Animals. The [wildlife bake script](bake-wildlife.mjs) builds the individual animals locally. The game uses the library’s movement at runtime. [Source and MIT license](../../parts/upstream/threejs-procedural-animals/README.md)
- Earlier Quaternius Husky and Wolf GLBs are retained as source assets under CC0. [Original pack](https://quaternius.com/packs/ultimateanimatedanimals.html)
- The six dog sounds are edited excerpts from the USC Cinema and Sunset Editorial collection. In game file order, bark, bay, whine, warning, charge and snap use entries R29-56, R01-12, R01-16, R11-45, R01-17 and R01-63. [Red Library, Animals Dogs](https://archive.org/details/Red_Library_Animals_Dogs) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- County roads and the causeway use Charlotte Baglioni and Dario Barresi’s Asphalt 01. Siltbank Park paths and patches use Amal Kumar’s Worn Asphalt. Both are CC0. [Asphalt 01](https://polyhaven.com/a/asphalt_01) · [Worn Asphalt](https://polyhaven.com/a/worn_asphalt)
- Building siding, masonry, roofing, and cast walls use CC0 Poly Haven scans. The surveyed and generated sidewalks use Brushed Concrete, including its color, normal and roughness. [Weathered Plank Siding](https://polyhaven.com/a/weathered_plank_siding) · [Brick Wall 09](https://polyhaven.com/a/brick_wall_09) · [Roof Slates 03](https://polyhaven.com/a/roof_slates_03) · [Concrete Slab Wall](https://polyhaven.com/a/concrete_slab_wall) · [Brushed Concrete](https://polyhaven.com/a/brushed_concrete)
- The shelter uses photographed wood color and normal maps by Dario Barresi and Dimitrios Savva. [Weathered Planks](https://polyhaven.com/a/weathered_planks) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- Greywater’s municipal tower was modeled in Blender using measured drawings and period examples of elevated riveted steel tanks. [Library of Congress drawings](https://tile.loc.gov/storage-services/master/pnp/habshaer/il/il1100/il1103/data/il1103data.pdf#page=3) · [Manassas Water Tower](https://www.dhr.virginia.gov/historic-registers/155-0141/)
- Curbside mailbox proportions and placement are based on standard U.S. rural boxes. [USPS installation guide](https://www.usps.com/manage/mailboxes.htm)
- The grocery checkout uses the [Cash Register 01 scan](https://polyhaven.com/a/cashregister_01) from Poly Haven.
- The Millrace water line uses Rob Tuytel’s CC0 painted steel color, normal, and roughness maps on original fittings. [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate)
- The Millrace work site uses Serhii Khromov’s CC0 barrel and James Ray Cock’s CC0 wooden crate. [Barrel 03](https://polyhaven.com/a/barrel_03) · [Wooden Crate 01](https://polyhaven.com/a/wooden_crate_01)
- The Siltbank wrecked pickup uses the Warehouse’s lightweight CC0 Grab3D model. [1990s Pickup Truck](../../parts/lite/g3-1990s-pickup-truck-lite.glb)
- The streetlamp is [Street Lamp 01](https://polyhaven.com/a/street_lamp_01) by Josh Dean, CC0 1.0. The radio and switchboards are original game models.
- The two Base Four broadcasts are original lines voiced with the CMU Flite SLT voice and filtered for radio playback. [Flite](https://github.com/festvox/flite)
- Impacts use the existing Kenney soft impact sample layered with a low thud and an animal reaction. [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds)
- The Heartland lobby plays a short edit of the Warehouse’s CC0 lobby loop, which was assembled from 식료품groceries’ *Ascension*. [Original recordings](https://archive.org/details/ascension-raw-flac)
- Morgan’s coat, trousers, boots and utility gear were modeled for Greywater. Her face, short hair and eyes adapt the CC0 MakeHuman base and system assets. [Blender source](blender/ruth-water-operator.py) · [MakeHuman license](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md) · [System assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html)
- The Silent Brotherhood’s robes, walking cycle, and Ruth’s field kit were made in Blender for Greywater. Their cloth uses scanned denim by Greg Zaal and Rico Cilliers. [Wardrobe source script](blender/wardrobe.py) · [Poly Haven denim, CC0](https://polyhaven.com/a/denim_fabric_06)
- The Listener idol and litter, and the synthesized crow calls were built for Greywater.


## Warehouse release materials

The Siltbank crossing layout and building footprints adapt © OpenStreetMap contributors under the ODbL 1.0. Elevation comes from USGS 3DEP. The adapted survey data ships as the `greywater-crossing-map` part. [OpenStreetMap attribution](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) · [USGS 3DEP](https://www.usgs.gov/3d-elevation-program)

The Warehouse game uses Brushed Concrete, Concrete Slab Wall, and Weathered Plank Siding for the wet walk, bridge parapet, and trail fence. [Brushed Concrete](https://polyhaven.com/a/brushed_concrete) · [Concrete Slab Wall](https://polyhaven.com/a/concrete_slab_wall) · [Weathered Plank Siding](https://polyhaven.com/a/weathered_plank_siding)

## Rebuilding Morgan

Create an input directory with `base` from `makehuman/data/3dobjs/base.obj` and `old` and `young` from `makehuman/data/targets/macrodetails/caucasian-female-{old,young}.target`. The export uses [MakeHuman commit a8bc2d5](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data).

Extract `skins/old_caucasian_female/`, `hair/short01/`, and `eyes/materials/brown_eye.png` from the CC0 system pack into that directory. Copy `eyes/low-poly/low-poly.obj` and `eyes/low-poly/low-poly.mhclo` from the pack into the input root as `eye-mesh.obj` and `eyevertex`.

```sh
blender -b --python projects/greywater/blender/ruth-water-operator.py -- INPUT_DIR projects/greywater/assets/ruth-water-operator.glb
```

The Part I cart is original geometry and fabric artwork. Its corroded metal diffuse map is Amal Kumar’s CC0 Rusty Metal Sheet, selected through the Fangorn Poly Haven mirror. [Rusty Metal Sheet](https://polyhaven.com/a/rusty_metal_sheet) · [Poly Haven mirror](https://sepolia.fangorn.network/apps/polyhaven-mirror-sepolia)

Part I's traveler, Ada Bell, the woman at the shelter and Eliot use rigged Microsoft Rocketbox bases with new clothing and gear. The vehicles reuse the Warehouse's low-detail Grab3D pickup and sedan. [Rocketbox notice](../roadside-inn/licenses/rocketbox-NOTICE.md) · [1990s pickup](../../parts/lite/g3-1990s-pickup-truck-lite.glb) · [1990s sedan](../../parts/lite/g3-1990s-sedan-lite.glb)

The Part I Brotherhood cloth and wreck pass uses CC0 Wool Boucle, Concrete Debris and Rusty Metal 03 from the Poly Haven mirror, plus Covered Car and Can Rusted scans. The burning pickup uses a Grab3D base with authored flames and smoke. [Wool Boucle](https://polyhaven.com/a/wool_boucle) · [Concrete Debris](https://polyhaven.com/a/concrete_debris) · [Rusty Metal 03](https://polyhaven.com/a/rusty_metal_03) · [Covered Car](https://polyhaven.com/a/covered_car) · [Can Rusted](https://polyhaven.com/a/can_rusted)
