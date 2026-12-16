---
name: abandoned-interiors
description: Plan believable abandoned buildings from measured drawings. Carry room use, damage history, fixture placement, and stable IDs into a streamed world.
---

# Abandoned interiors

## Establish the building before damaging it

Start with the building program, entry and service routes, structure, and floor finishes. For a side-by-side duplex, each dwelling has a door, hall, stair, kitchen and bathroom. The party wall is continuous. Fix the stair openings and wet-wall locations before selecting décor. Verify both units by walking from street to kitchen, upstairs rooms and back.

The [1950 Liberty Island employee duplex drawing](https://tile.loc.gov/storage-services/master/pnp/habshaer/ny/ny2400/ny2418/data/ny2418data.pdf#page=12) is a reference for two complete employee households and separate circulation. [9927–9929 Railroad Avenue](https://tile.loc.gov/storage-services/master/pnp/habshaer/md/md1200/md1219/data/md1219data.pdf#page=3) is a Maryland workers' duplex with two central front doors. Trace the relationships in the plans and fit an original shell to the game's parcel.

## Write the chronology

- **Before abandonment.** Specify who lived or worked there, how they moved through the building, where they sat, and which surfaces they touched. Pin room programs and egress. Select household décor around the room's affordances, then fit measured furniture.
- **The first day.** Assign damage from exposure and available fuel. Glazing and plaster can break in a standing house. Fire can consume a building that stood through the initial blast. Give damage a direction and place debris near what supplied it.
- **Scavenging.** Valuable portable stock and usable hardware vanish first. Low-value glass, paperwork, heavy furniture, and stripped fixtures remain. Walkable tracks and pry marks are more convincing when they follow likely routes between doors and storage.
- **Ten winters.** Paper, carpet backing, and upholstery lose integrity where the envelope leaks. Moisture patterns follow the entry point, slope, and absorption. Use dispersed dry dust in sheltered rooms. Long-cold rubble may have burned edges and soot. Active smoke needs a recent source.

Use separate authored fields for blast damage, fire, moisture, and present contamination. The [CDC describes distinct blast damage and fallout zones](https://www.cdc.gov/radiation-emergencies/hcp/nuclear-detonations/preparing.html), and [EPA describes the spread and varied half-lives of fallout products](https://www.epa.gov/radtown/radioactive-fallout-from-nuclear-weapons-testing). Avoid extrapolating short-term rules of thumb to ten years. Decay in these interiors follows observed building damage and moisture. The [EPA carpet and upholstery guidance](https://www.epa.gov/mold/mold-remediation-schools-and-commercial-buildings-guide-chapter-4) gives a useful distinction between affected porous materials and surfaces that can dry.

## Stream the result

1. Pin room bounds, openings, and reserved walking space from the shell.
2. Resolve compatible households or furnishing sets on top of the blueprint. Generate assets at meaningful anchors such as under windows, in wet-wall runs, beside seating, or in reachable shelves.
3. Emit structural and fixture footprints once. Player collision and rigid-body collision should read those same dimensions. Fit usable furniture before adding papers or fragments.
4. Key objects by world site, dwelling, room, and named slot, independent of traversal order or random draws. Restore moved and broken objects using saved deltas. Give the forward ray a narrow reach with world occlusion. Physics uses the prop hull and contact speed. Ignore new pickups for fixed fixtures and keep visual fragments cheap.
5. Map the intact carpet and expose its substrate where burn or wear exceeds the damage threshold. Apply hearth soot and ash, stride-aligned traffic wear, and damp from observed breaches in distinct passes. Keep the wood visible in holes and under ripped edges.

Use the [Heartland Inn cord and outlet implementation](../../../projects/roadside-inn/world/lamps.js) as a room-fixture reference. Keep the outlet position, lamp cord, plug state, and actual power source connected. Place baseboards from the door openings so trim stops at each jamb, and give wet rooms a visible exhaust grille. For small loose props, measure contact against the rendered tabletop. A broad player collider can coexist with a separate tabletop collider for rigid bodies.

Sweep fast breakable props through the same wall inventory that drew the room. For floor debris, use the top of the installed finish and test whether fragments remain visible after streaming and reloading.

Greywater implements the prefab and two household choices in `projects/greywater/duplex-plan.js`, fitted carpet in `parts/damaged-carpet.js`, and the streamed bottle interaction in `projects/greywater/duplex-objects.js`. Its current rigid-body scope is the duplex block.
