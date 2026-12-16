# Greywater

Greywater is a fictional mill town. The Wisconsin River, Grand Avenue bridge, paper industry and commercial streets of Wisconsin Rapids informed the layout. The buildings, storefronts and floor plans are original. [City architectural survey](https://www.wirapids.gov/DocumentCenter/View/1567/Architectural-and-Historical-Intensive-Survey-Report-2025-05#page=26) · [Wisconsin Historical Society bridge record](https://www.wisconsinhistory.org/record/property/HI230817)

From the Warehouse root, serve the project with `python3 -m http.server 8094 --bind 127.0.0.1` and open [Greywater](http://127.0.0.1:8094/projects/greywater/). Use WASD to walk, Shift to run, E to open or close doors, and M for the map. On desktop, click the scene once to capture the mouse and look freely. Press Escape to release the mouse. Dragging still works when pointer lock is unavailable. Add `?seed=84` to generate another arrangement on the same street network.

The [town plan](plan.js) uses the Warehouse's socketed WFC to place 22 buildings along authored street frontages. The sockets constrain transitions between homes, downtown and the mill district. Downtown lot types select their own facade proportions, masonry, awnings, signage and furnishings. Street-name signs come from the road intersections, and the diner supplies the fish-fry board. Brick, lapped siding, cast concrete, plaster, and slate roofs use the scanned materials listed in the [asset credits](ASSET-CREDITS.md). Road crossings, sidewalks and the bridge road deck use meshes from the existing [road network adapter](../town-wfc/src/town-roads.js). Rebuild the road data with `node projects/greywater/bake-roads.mjs`.

Every building has a modeled door and furnished interior. Each residence starts from the audited Birch House ground-floor plan. The lot type adds a low ranch porch, a pitched cottage entry, or a taller colonial with a finished upper floor and stairs. Each residence uses a distinct seed. A second WFC pass matches the public, service, and private room palettes; the seed also varies floor grain and furniture placement within the checked clearances. Commercial and industrial plans use their facade openings for rendered walls, door placement and movement collision. The other rooms use the same architectural approach with original shapes and finishes. The game uses Mercy Moving's first-person controls and material atlas. The street study uses reference views of the Mead–Witter Block and Nekoosa storefronts. Road parking lanes carry full-detail Warehouse vehicles, while the river district uses Poly Haven lawn maps, Warehouse spruce and birch models, procedural bare trees and dormant bank grass. [Mead–Witter Block](https://wisconsinhistory.org/Records/Property/HI16968) · [Nekoosa storefronts](https://www.shorewest.com/WI/Wood/Nekoosa/318-Market-Street-Nekoosa-WI-54457/22505637-CWMLS)

Run `node projects/greywater/check.mjs` to check 100 WFC seeds and walk every door and rear-room route in two browser layouts. The same check verifies that parked cars fit inside their lanes and a sandboxed iframe captures the cursor on the first click. Set `PLAYWRIGHT_MODULE` to a Playwright Core module if the Warehouse's existing browser test dependency is installed elsewhere.

The storefronts use aluminum-framed doors with divided glass and pull handles. Houses use paneled wood, and industrial entrances use painted steel with kick plates and inset vision panels. The entry leaves, hinges and collision share the same opening dimensions.

[Interior furniture](interiors.js) reuses the Heartland Inn king bed and Warehouse sofa, armchair, tables, cabinets, stools, crates, shelves and lamps. Thin curved leaf ribbons and seed heads represent the dormant bank grasses. The cooler fog and warm pools under selected lamps set the late-day mood.

## Birch House

[Start at 103 Grand Avenue](http://127.0.0.1:8094/projects/greywater/?home=1). Birch House is the fixed reference lot in every seed. Its authored room layout has oak boards through the living and dining spaces, a living-room rug, bedroom carpet, kitchen and utility vinyl, and bathroom tile. The kitchen has a sink under the back window, a range and full-height fridge. Three operable interior doors provide privacy off the hall.

Aim at a small object and press E to pick it up. E sets it down, Q or right-click while looking throws it, and I shows what you are holding. Cast objects can be picked up again. The paperback, dining mug, kitchen kettle and bathroom rinse cup are all movable.

Aim at a wall switch and press E to turn its room lights on or off. The living-room and bedside lamps have cords running to outlets. The bathroom vanity uses a live planar reflection while you are in the bathroom. Ranches, cottages and colonials use the same ground-floor circulation constraints, with their own seeded variants. The colonial adds a usable second floor.

## River sandbox

[Start by the bridge relay](http://127.0.0.1:8094/projects/greywater/?river=1). Aim at the handle and press E. The relay changes the bridge lamps, the fog and sound near the bank, and the behavior of the shape over the water. With the circuit off, the river can pull loose props. The nearby cone and crates can be picked up, put down or thrown using the same controls as the household items. Switching the relay back on calms the disturbance. Click the scene to enable the local audio.

Loose props collide with the baked road and raised sidewalks, bridge rails, parked cars and the separated riverbanks. The browser check measures the road surfaces, throws a prop onto the street, flips the relay and checks the response of a loose crate.

## Part I · The Burial of the Dead

[Play The Burial of the Dead](http://127.0.0.1:8094/projects/greywater/burial.html). WASD moves, Shift runs, and the mouse looks around in first person. Press C or use the camera button to switch between first person and isometric. Nearby actions have number shortcuts. Scroll to highlight one and press E, or use its number to select it directly. Tab opens the pack. Q inspects what you carry and G puts it down. The park trail and bridge approach are both open from the start. This local slice has its own checkpoint and reclamation state. [Chapter plan](CHAPTER-1-BURIAL-OF-THE-DEAD.md)

## The Outskirts

Open [The Outskirts](http://127.0.0.1:8094/projects/greywater/infinite.html) from the same local server. Follow the streets to find the arcade and mezzanine, the pool deck and basins, the municipal offices, Ciudad Amurallada, and the Night Audit stairs. Use the stairs to reach tower hallways and roofs. Press E to call a lift or ride in its current direction, and Q inside the cab for the floor below.

Fresh games begin on the river trail at Siltbank Park, in the surveyed [Fog Walk crossing](fog-walk/). Follow the trail under the causeway and take the ramp to the sidewalk. Head west past the dark signals and the houses to reach Meyer’s Corner Grocery, or cross the bridge east into the county. Both ends of the causeway connect to the streamed roads. The game uses photo-scanned asphalt and concrete from Poly Haven across the county. The scanned asphalt follows one continuous surface at each park junction, and the captured parapet and fence textures are in `fog-walk/capture/`. Rebuild them with the [Fog Walk capture instructions](fog-walk/README.md) if the capture directory is missing. Add `?start=town` to begin near the grocery during development.

Press **E** at the surveyed houses to open their front doors, enclosed porches, and garages. The ground-floor rooms provide shelter from ash and rain. In dry weather, ash drifts over the river and through the county. Occasionally the cloud deck thins enough to see a pale sun. The system’s reduced-motion preference turns off the falling ash. Look for collapsed buildings and burned foundations along the older town roads.

### The missing ledger

Climb the river ramp to see the Silent Brotherhood come west through the fog with the Listener. Listen for their footsteps on the deck. Read the Brotherhood’s notice by the north sidewalk. Ruth watches from a tarp at the dark signals and offers a Merchant Guild job to restore Millrace’s water and power. Read the Voss household’s note and the thieves’ toll notice along the roadside.

After restoring the works, you can leave a filled bottle in Nora Voss’s crate. Track it from the map. Recover the Guild survey ledger from the lockbox south of the signals and return it to Ruth. Walk quietly through the dog territory, use a flare to drive the dogs back, or press **E** at the torn fence post to spend food on a distraction. The wrecks at the signals and the burning water stop at the west pull-off show what happened along the supply route. Press **1–9** to respond in conversation or **Esc** to leave.

### Millrace works tutorial

Read the water crew’s note at the board west of Ruth’s tarp before taking over the yard. Follow the blue pipe along the street side of the fence. Shut the brass wheel, fit a coupling, and open the wheel again. Run the brass tap until the water clears, then check the test strip. The nearby crew cabinet holds two repair kits. Fit the other kit in the breaker to bring the works light on. The restored tap fills your bottles. Once both services are running, the barter shelf trades bottled water for its limited stock of rations. Salvage offcuts at the board, then press **H** to place a fire pit inside the marked yard. The work, checkpoint, and structures persist. Animal Control and the Base Four radio are the next story lead.

The [reclamation plan](RECLAMATION.md) covers how the tutorial grows into a PvE settlement campaign.

At a street relay, use E to cycle Commercial, Pool, and Civic. Face along a road and press R to mark the first unexplored block within two blocks. The relay reports the coordinates and whether the district can be built there. Press R away from a relay to reseed an unexplored block. M opens the map, which shows explored districts, your floor, and relay marks. Layouts and door states persist for the current session.

The landscape uses the same `?seed=` as the city. Follow a trunk road out of town to find wooded hills, shale ridges, river bridges, lakes, and flooded flats. You can leave the road, climb slopes, and wade into shallows. Deep water blocks travel, so use a bridge or follow the bank. Press E at field survey posts to record them on the map. Add `?terrain=flat` for the continuous street grid.

Follow the main road west from Meyer’s Corner Grocery to the eroded shale cut and washout. The timber footbridge on the south side rejoins the road across the gap. Continue west to the second town for the elementary school, Memorial Green, and the millworkers’ duplex. Greywater has Foundry Park and Meyer’s Corner Grocery. Press E at each water tower to survey it. Once both towers have steady pressure, use E at either base to travel to the other.

Run `node projects/greywater/check-terrain.mjs` to verify terrain seeds, road grades, and seams. With the local server running, add `--browser` to walk the approaches, the washout detour, and the wading routes in Chromium.

### Reference interiors

Meyer’s Corner Grocery takes its long counter, stocked perimeter shelves, and clear central aisle from the [1925 photograph of the J.R. Jones General Store](https://www.thehenryford.org/collections/explore/articles/history-of-the-jr-jones-general-store). The sales floor leads to a separate stockroom. The Millworkers’ Duplex groups its stove, sink, and cupboards along one work wall, with the dining table beside it, as in [Marjory Collins’s photograph of a Greenbelt kitchen](https://www.loc.gov/pictures/item/2017873059/). The photo references inform the layouts. Finishes and furnishings come from Warehouse assets and in-game geometry.

`reference-interior-plan.js` defines the grocery. `duplex-plan.js` pins the two dwellings to a blueprint-derived envelope and chooses complementary household profiles with WFC. Each front door opens independently onto a hall stair, with separate kitchens and upstairs bathrooms. The [year-ten scenario](YEAR-TEN.md) describes the sequence from fire and abandonment to salvage and weathering. The [Warehouse recipe](../../parts/skills/abandoned-interiors/SKILL.md) records the references, carpet passes, and persistent fixture rules.

The decay pass adds broken glazing, debris below damaged windows, water staining along roof and wall seams, and corroded finishes. Open **Map [M]** and choose **Track Millworkers’ Duplex** to get a bearing and distance. Follow the west road from Greywater, cross the timber footbridge south of the washout, and look for the roadside sign on the south side of the next town. The default seed calls that town Birch Crossing.

Look at a loose object and press **E** to pick it up. **E** drops it and **G** throws it. Books, mugs, stools, lamps, kettles, bottles, and the portable TVs are rigid bodies in the duplex. Their positions persist for the browser session, including the locations of broken bottles. The [portable CRT from the Science Museum Group collection](https://collection.sciencemuseumgroup.org.uk/objects/co8413391/trinitron-colour-television-portable-colour-television) is the material and scale reference for the original TV model.

The entrance has a tiled vestibule, a threshold, and a doormat. The stair has oak treads, painted risers, and a wall-mounted rail. Bottles shatter on hard impacts. The trajectory and pickup position account for the width of the bottle, and visible fragments stay clear of walls.

The duplex uses Heartland Inn’s receptacle model. Look at a switch or connected outlet and press **E** to switch the ceiling light or unplug the lamp. A free outlet within cord reach can reconnect a lamp. The west-town feeder powers both systems. Heat registers, exhaust grilles, and baseboards are placed against the duplex’s wall and doorway layout.

Generated cottages, groceries, lunch counters, clinics, workshops and utility rooms have floor plans based on their use, with a reserved route between the street and rear room. Houses have furnished sitting and sleeping areas, shops have work and stock zones, and clinics have separate waiting and exam areas. Ordinary street duplexes use the two-entry plan and private stairs. Selected props can be picked up and thrown, and nearby town feeders power connected lamps.

### Relay Annex

Follow the road south from Greywater and look for **Relay Annex** on the map. Below the stairs, use **F** for your flashlight and close the locker feed. Find the locker at the other end of the basement to recover repair kits. Wet patches slow travel. The surface switchboard takes one kit to replace its fuse. Use it again to close the branch breaker. A damaged water main also takes one kit. Isolate it at the valve before patching it and reopen the valve afterward.

The duplex facade uses lapped clapboard, gaps revealing the backing, and installed window trim. Wear along exposed courses uses the Warehouse’s scanned peeling paint map. The [Brouillette House survey photo](https://www.loc.gov/item/in0042/) is a reference for the construction and boarded openings. The collapsed cottage behind the duplex is exposed to the weather.

### Water and power

Use **Utilities** on the map to see explored mains and feeders, tank reserves, and pressure in each town. On the east side of each town center, the south-side main serves the low zone and the north-side main serves the upland zone. Press E at the damaged couplings to release water. Closing a branch valve stops the flow so you can patch the pipe, then reopen the valve. The water collects near the curb and slows walking through the wet area.

The river main runs along the footbridge. Its two valves let the towns share stored water and isolate a break. The River feeder disconnect cuts power to the west town. Its taps can still draw stored water while its pump is off. Utility state survives streaming and a reload during the browser session.

Run `node projects/greywater/check-utilities.mjs` for the network simulation checks. With the local server running, add `--browser` to verify the controls, effects, map, and saved state.

### Survival

Cold, food, water, fatigue, and radiation change as you walk. Wet ground cools you faster, sprinting costs energy, and shelter slows exposure. Press **E** at a shelf or workbench to see the available items. **Take all** fills the free spaces in your pack. **Tab** opens your backpack and **F** toggles your flashlight. Assign gear to slots **1–0** from the backpack, select with the number keys or mouse wheel, and click to use the held item. **V** drinks from your carried supply and **B** eats a ration. Use **T** to draw water from an open tap or refuel the parked wagon. Click the scene to enable audio.

Follow the barking to Animal Control. Search the intake counter for a weapon and the field radio, then lift the cage latch. Wolves emerge after the dog escapes. Use **E** to offer the dog food outside. Click with the radio selected. Click the antenna to extend it and drag or scroll on the tuning knob. The transmission plays automatically when it locks in. Arrow keys also tune when the knob has focus.

The electrical grid starts offline. To restore the reserve water supply, close both crossing feeds, patch the pipe, reopen both feeds, then prime the reserve pump at the relay yard. Use it again to draw water. The reserve can run while the grid remains down.

Follow the old lodging sign north to find the original Heartland Inn. Take the key at its desk and use the stairs or elevator to reach Room 212. In the elevator, press **E** to choose a floor or reopen the doors. Sleeping restores your energy and reduces radiation. The Inn has its own food, water and lighting, and music plays in the lobby. The wagon in the lot has a partial tank. Press **E** to enter or exit, **W** to drive forward, **S** and **D** to steer, and **Z** to reverse. Its position and fuel persist for the browser session.

Run `node projects/greywater/check-survival.mjs` for the survival checks. Add `--browser` with the local server running to test the actual Inn, recovery, driving, and saves. Add `--crossing` to check the surveyed route, doors, and flashlight shader reuse.

Run the browser check with `--chapter` to play through Ruth’s lookout, the Millrace tutorial, and the ledger handoff. Press **J** or the **Visor** button to try the helmet-camera view. Use `?visor=1` to start with it enabled.

### County build order

1. Establish the road and terrain rules with an intact approach, an eroded rock cut, and a washout with a walking detour.
2. Build a two-town route with water towers, a park, a school, and furnished reference interiors. Verify town-to-town walking and tower travel.
3. Connect the power and water systems. Add persistent leaks, outages and recovery, then integrate the original Heartland Inn as a hidden rest stop with overnight recovery and a fuel-limited car.
4. Scale from the two-town route to seeded counties. Reserve crossings, town sites, and utilities before WFC lays out neighborhoods and buildings.

Run `node projects/greywater/check-outskirts.mjs` from the Warehouse root to verify the Outskirts. Add `--plans` to run the seed sweep and collision checks without Chromium. Set `PLAYWRIGHT_MODULE` and `CHROME` to use local browser dependencies.

To stage a standalone local preview, run `node projects/greywater/package-outskirts.mjs /tmp/greywater-release` from the Warehouse root. Serve the resulting `public` directory with a local static server and open `/projects/greywater/infinite.html`.

For new environmental surfaces, check the Warehouse catalog and Poly Haven for a scan of the actual material. Match its tile scale and orientation to the construction, retain its color, normal, and roughness maps, and record the source in the asset credits.
