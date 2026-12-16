# Birch House asset and placement review

[Home plan](home-plan.js) is the placement source for floor finishes, imported fixture footprints and orientations, the kitchen runs, lamp supports and outlets, pickup supports and masses, and switch circuits. The renderer builds geometry against that plan. The front, hall and room door openings also serve as walking collision. Birch House remains a fixed comparison lot. All residential lots now share these dimensions and clearances, with their own seeded finish and furnishing choices.

| Area | Placement intent and review |
|---|---|
| Entry and living | The entrance and hall are the primary aisle. The entry cabinet sits outside the front-door swing. The sofa and armchair face the rug, with a low table for the paperback. The lamp uses the side table and a nearby west-wall outlet. |
| Dining | A 754 mm table and three seated-height chairs form a small dining set beside the kitchen. The table supports the mug and leaves a route on the east side. |
| Kitchen and pantry | One rear counter run puts prep surfaces beside a sink centered under the rear window. Upper cabinets end clear of the window. The fridge is at the hall end. The west wall holds the closed food pantry, an inward-facing range, and a landing counter. The kettle sits on the prep counter. |
| Hall | A continuous route between the entry, kitchen, bedroom, bathroom and utility room. Switch plates face the side from which they are operated. |
| Bedroom | The pillow end and headboard meet the exterior wall. Bedside tables and lamps belong on either side with cords dropping behind the furniture. The dresser opens toward the foot aisle. Carpet and oak meet at the threshold. |
| Bathroom | The toilet and vanity share the plumbing wall and the tub occupies the outside wall. The hotel vanity model is mounted by measured countertop height at 903 mm above the finished floor. Its live mirror is aligned to the original glass plane above the counter. The lower cabinet meets the underside of the installed top. |
| Utility | Open metal shelving faces the aisle with boxes on its shelves. The household cabinet also faces the aisle. Food storage is in the kitchen pantry. |

The room check captures each area at eye height, verifies imported furniture footprints against room bounds, walks the actual player collision routes, checks the installed vanity and mirror heights, operates the light switch and mirror, and takes, drops and throws props. Drop and throw use the same [Rapier wrapper as Heartland Inn](../../parts/physics-world.js). Birch House's solid geometry and fixed furniture form the rigid-body surfaces, and the hinge poses update the door colliders. Greywater keeps its existing player controller.

Use `GREYWATER_AUDIT_DIR=/tmp/birch-audit node projects/greywater/check.mjs` to rerun the inspection and capture the rooms. Check the room images for visible support, clearance, cabinet and fixture orientation, and mounting, alongside the scripted traversal.

## Fixture and building gate

The [fixture schedule](home-quality.js) names each required assembly, its room, and the detail it needs to show. The browser check rejects generated homes with missing assemblies. It also walks the doors, runs both directions on the colonial stairs, and exercises the mirror, carrying, throwing, and lighting. The authoring pass uses the hotel receptacle, tub/shower, and toilet-paper bracket directly. The range uses separate controls, coil elements, drip pans, enamel panels, and an inset oven face. Floor registers, flush-mount light housings, switch plates, and the casing remain identifiable assemblies in the rendered scene.

Review the room captures alongside the automated checks. Inspect the range face and countertop junctions from the work aisle, wall plates and outlet cords where they meet the wall, the relationship of shower and toilet accessories to their fixtures, and the stair opening from both landings.
