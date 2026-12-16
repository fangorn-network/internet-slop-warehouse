# Greywater Outskirts asset audit

The first upgrade route runs from the Siltbank river trail and causeway through Ruth’s lookout and Millrace Water Works to Meyer’s Corner Grocery. It puts faces, hand-operated hardware, bridge construction, pavement, and a town frontage in one playable stretch. Extend that pass to the west washout, Birch Crossing, the Relay Annex, and the generated districts once the first route establishes the standard.

This catalog covers [The Outskirts](infinite.html). The standalone [Fog Walk](fog-walk/) supplies shared crossing art and lighting. Start comparisons on seed 1907, then try another seed in generated blocks. The opening chapter and the generated county each have their own bridge construction.

## Visual target

Use Far Cry 5 as a benchmark for the physical credibility of a first-person rural world. Apply that standard to Greywater’s fictional Wisconsin setting, factions, and utility restoration. At arm’s length, clothing should follow the person wearing it, controls should show what they operate, and props should have plausible dimensions, materials, and wear. On approach, lighting, silhouettes, and activity should make an inhabited building read differently from an abandoned one. Review each family in daylight, in shade, and with the flashlight. Compare changes in the playable world under the same camera and weather before applying them to additional districts.

Ruth’s first close-up pass fits her scarf and satchel to the rig, gives the dialogue a brief facial response, and grounds the lookout with contact shade, a supported spotting scope, and a field notebook. Compare the surrounding tarp, face, eyes, and boots at conversation distance before extending the treatment to the later cast.

## Baseline observations

- At conversation distance Ruth’s eyes and expression read as fixed, and the scarf and shoulder strap have bulky silhouettes. Capture the next version under the same tarp and framing before comparing alternate faces.
- At road distance the Choir and the Listener read through the fog. The repeated hood silhouettes become apparent along the line. Assess nearby characters first and use the procession shot to check the effect of any wardrobe variants.
- At the Millrace testing tap, the signal poles and box shapes dominate the view. Give the water hardware a distinctive silhouette and check whether the player can follow the blue line and identify its valve, split, and tap without relying on the prompt.
- In the bridge review, asphalt damage and lane markings give the road surface enough character. The pedestrian edge has a repetitive rail rhythm and a nearly continuous concrete face. Inspect it from the walkway and from underneath to place additional detail where it will be visible. [Bridge baseline](../../artifacts/greywater/street-kit-review/bridge.jpg)

## Asset decisions

| Area | Keep | Upgrade | Where to work |
| --- | --- | --- | --- |
| Ruth | Dialogue staging, the survey bag, and practical workwear. | Review her storm hood, rubberized coat, and hanging respirator from the street and at conversation distance. Carry the material, posture, and scale standards to the later cast. | [Siltbank characters](siltbank-story.js), [source credits](ASSET-CREDITS.md) |
| Silent Brotherhood | The Listener, robe concept, and authored procession. | Review repetition and foot contact after the close-up cast. Try a few robe silhouettes and desynchronized strides at bridge distance. Check the full procession in frame before adding rig or material cost. | [Procession](outskirts-wildlife.js), [wardrobe source](blender/wardrobe.blend) |
| Millrace blue line and county mains | The blue line as a route cue, the visible split and repair clamp, wheel movement, and water cues. | **Millrace first pass in use.** The kit includes a ground inlet, flanges, supports, a handwheel, a brass tap, and a visible split and patched clamp. Review it at player height and use the fittings as a starting point for the distinct steel or cast-iron county main. | [Water hardware](water-hardware.js), [Millrace reclamation](siltbank-reclamation.js), [county utility view](outskirts-utility-view.js) |
| Siltbank causeway, underpass, ramps | Surveyed alignment and grade, captured parapet and fence materials, scanned sidewalk and asphalt, and the streetlamp scan. | **First.** Rework the close pedestrian view with drain scuppers, deck joints that meet the curb, rail shoes and anchors, and localized runoff stains. Inspect the underpass bearings and beam ends from the trail. Use the existing capture and railing kit as the starting point. | [Surveyed crossing](fog-walk/crossing.js), [bridge baseline](../../artifacts/greywater/street-kit-review/bridge.jpg) |
| Washout footbridge and generated river bridges | The west detour, passable width, grades, and clearance. | Replace the washout’s repeated slabs and rail pieces with short deck-board runs, stringers, bolted posts, and believable supports. Review generated concrete spans separately for bearings, pier caps, parapets, and approaches. Add actual open grating only at industrial service walks that call for it. | [Washout](outskirts-roadworks.js), [generated bridges](outskirts-land-view.js) |
| Meyer’s and ordinary town frontages | Original storefront identities, scanned brick and siding, and the scanned grocery register. | **First town sample.** Spend mesh detail on the grocery entrance, window and door reveals, kick plates, thresholds, and service side. Add a small set of place-specific props such as bins, delivery crates, and a utility cabinet. Then apply the kit to porch edges, downspouts, vacant storefronts, and rear loading entries where it fits. | [Building kit](buildings.js), [facade scans](facade-textures.js), [town baseline](../../artifacts/greywater/town-review/road.jpg) |
| Streets, parks, and edges | The asphalt and brushed concrete scans, tower silhouette, survey street fixture kit, and existing streetlamp. | Review each road-to-verge transition for abrupt grass edges, repeated damage, and weak placement. Add gravel, silt, weeds, wet curb runs, and localized repairs where traffic and drainage explain them. Check the park and the bridge approaches before changing shared paving. | [Paving scans](paving-textures.js), [verges](outskirts-verges.js), [street fixtures](fog-walk/road-fixtures.js) |
| Interiors and civic sites | Existing furnished rooms and the Heartland Inn, Millworkers’ Duplex, school, and annex as references for local use. | Walk an ordinary house, a shop, a clinic, and the annex under their usual light. Prioritize repeated shells, trim, glazing, switched fixtures, and shelf contents where an inhabited or abandoned room currently reads as generic. Review the arcade, pool, civic stacks, Ciudad Amurallada, and Night Audit by district before changing their palettes. | [Furnishings](interiors.js), [civic kit](outskirts-civic.js), [district kit](outskirts-districts.js), [reference interiors](reference-interiors.js) |
| Terrain, wildlife, and distant views | The streamed terrain and town silhouettes, river and fog, and the current rigged wildlife as the initial baseline. | Review waterside vegetation and soil transitions, hill and forest edges, repeated silhouettes, and animal footing on slopes. Schedule these after the first route unless a close-up exposes a clear issue. | [Terrain and bridges](outskirts-land-view.js), [silhouettes](outskirts-silhouettes.js), [wildlife source credits](ASSET-CREDITS.md) |

## Sources to audition

The Poly Haven candidates below came back from the mirror for `0x55cf6bd2d2acd9aa7566ef80ac3771816e9f4028/polyhaven-mirror`. The returned records list CC0 1.0. [Mirror agent card](https://sepolia.fangorn.network/apps/polyhaven-mirror-sepolia/.well-known/agent-card.json)

| Use | Candidate | How to apply it |
| --- | --- | --- |
| Blue utility hardware | [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) | Audition its paint wear and roughness on the authored pipe UVs and cabinet panels. Place rust at seams, fasteners, and breaks with a local mask. |
| Weathered timber | [Dark Wooden Planks](https://polyhaven.com/a/dark_wooden_planks) | Test at real board width on the washout deck. Give the ends and supporting timbers their own grain direction. |
| Bridge and underpass concrete | [Concrete Wall 006](https://polyhaven.com/a/concrete_wall_006), [Concrete Wall 009](https://polyhaven.com/a/concrete_wall_009) | Test on pier faces, abutments, and lower walls. Compare alongside the capture already on the parapet. |
| Millrace and service props | [Barrel 03](https://polyhaven.com/a/barrel_03), [Concrete Road Barrier 02](https://polyhaven.com/a/concrete_road_barrier_02), [Cardboard Box 01](https://polyhaven.com/a/cardboard_box_01) | Use the barrel at a work bay, the barrier where county crews would actually block a lane, and the cardboard inside the grocery loading area. |
| Overcast lighting reference | [Beach Cloudy Bridge](https://polyhaven.com/a/beach_cloudy_bridge), [Cloudy Vondelpark](https://polyhaven.com/a/cloudy_vondelpark) | Compare indirect light and rough-metal highlights using the existing fog and sky in frame. Use the bridge reference for sheltered daylight and the park for open overcast. |
| Rigged civilian bases | [Local Rocketbox models](../roadside-inn/assets/), [MIT notice](../roadside-inn/licenses/rocketbox-NOTICE.md) | Compare the existing Emma and Andre models in-engine. Use their rigs to test a common art baseline, then assess whether the fitted field clothing and faces hold up in dialogue. |

The mirror search did not surface a suitable municipal valve assembly, open grating mesh, or rigged civilian. Model the pipe fittings and any required grating to fit Greywater’s clearances. The local rigged bases give the character pass a starting point.

## Lighting and integration

The Outskirts shares Fog Walk’s tone mapping, fog environment, and post settings, then adjusts them for weather, shelter, and time of day. Compare the existing dome with an overcast HDRI as an indirect light source. Compare contact and fill under the bridge, at the pipes, around hands and boots, and in the grocery doorway. Keep the world clock and utility power state fixed during these comparisons. Software rendering disables GTAO, so judge the final contact shadows on a hardware-rendered capture as well. [Canonical lighting](canonical-look.js), [time and interior lighting](infinite.js)

For each upgrade, capture the same camera at first-person distance and on approach. Run a close daylight and flashlight view for hardware and characters. Check foot placement during dialogue and the Choir walk, the dry and spraying states on either side of a repair, and the full pedestrian route across streamed seams. Keep collision, walkable grades, interactable bounds, and saved state working through the existing checks. Reuse meshes and materials across blocks and compare streamed load time and frame cost on the same route. [Survival and opening checks](check-survival.mjs), [terrain and traversal checks](check-terrain.mjs), [utility checks](check-utilities.mjs)

## Work order

1. Complete the baseline captures through Meyer’s and set a fixed lighting comparison at Ruth’s lookout and the underpass. Compare one close-up human under that lighting and use the installed blue valve assembly to check metal and paint.
2. Carry the opening’s character style to the later cast. Finish the Millrace kit and apply its parts to the county main. Rework one causeway walkway section and one grocery entrance before repeating either system.
3. Walk the washout and Birch Crossing, then the annex and a second-seed town. Upgrade the fixtures and materials that recur visibly. Continue district by district with a location, current decision, candidate, and before/after view for each family.

## Millrace scene draft

The faded cordon reads from the road. At the fence, the repair bench, salvaged drum, tap drain, and deposited silt describe a municipal crew that kept the site running after the signals went dark. Ruth’s lookout uses stitched canvas patches and lashed poles. The yard stays visible on a first visit, with the interaction route through the works left open. This draft establishes the scene around the current cast before the close-up character pass. [Work site](millrace-scene.js), [Ruth’s lookout](siltbank-story.js)
