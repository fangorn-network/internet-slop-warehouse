# Noche de Ahogados — game design (draft 1, 2026-11-28)

Ciudad Amurallada becomes a single-player-first action RPG that friends can drop into.

## Pitch

Present-day walled Cartagena, built on colonial bones. Every night, the sea fog rolls over the wall and the power goes out (an *apagón*).
In the dark come **los ahogados**: the drowned crews of the ships sunk in the bay over the centuries. They include the galleon San José (1708), Pointis's fleet (1697) and Vernon's (1741).
They want into the town, and **light holds them back**.

You are the **sereno**. In colonial Cartagena the sereno was the night watchman who lit the lamps and called the hours.
By day you roam the town: run errands for neighbours, search houses, trade in the tiendas, and learn *secretos* (charms) from a curandera.
At dusk you set up your light: relight lanterns, restart transformers and close a gate. At night you hold it, using a machete, a flare gun, a shotgun and a cannon on the bastions.
Over many nights you follow the fog back to its source and break the curse of the drowned ships.

Buildings never break. The **light map** is the thing that changes:

- which streets are lit;
- which transformers are running;
- which gates are barred.

That state is small and easy to sync, and it shows up on screen as the lighting we already built.

## Why this one (and not the alternatives)

| Concept | Solo? | Uses what we built | Problem |
|---|---|---|---|
| **Noche de Ahogados** (light vs the drowned) | yes: one sereno, one barrio | lantern lights and glow pools, time of day, the power grid (poles, transformers, "lit rooms only where the grid reaches"), the wall and its gates, the sea, interiors as refuges and loot | needs enemy models |
| Siege of the port (coordinate the defence against invaders landing) | weak: coordination wants several players | wall, cannon bollards, port | RTS-like; empty when solo |
| Zombie survival in the style of Valle Morta (waves in the streets) | yes | streets, interiors | generic; ignores the setting, the lighting and the grid |
| Extraction shooter (like Escape from Slopov) | no | — | needs other players, PvP shape |

Noche de Ahogados keeps Valle Morta's parts that you liked:

- first-person feel;
- the weapons;
- infected-style enemies with flow-field pathing and hit capsules.

It gives them a reason to be *here*. Magical realism is also Cartagena's own register: García Márquez set *Of Love and Other Demons* here. That gives us licence for charms, omens and the dead walking out of the sea without turning it into a fantasy game.

## The loop

**Day** (about 8 min, safe, at your own pace)

- **Errands** from residents: fetch, find, fix, deliver, rescue at dusk. Each one is tied to a house the generator already made, e.g. "my grandmother's rosary is in the alcoba upstairs at Calle del Coliseo 14". Rewards are pesos, gear and reputation in that barrio.
- **Searching houses**: the furnished rooms become lootable. You search commodes, shelves, the cupboards in kitchens, and the aljibe. Shops (tiendas) buy and sell, and restaurants heal.
- **The curandera** teaches *secretos*: the magic tier. It uses the threejs-vfx and handcast parts already in the warehouse.
- **Preparation**: buy kerosene, fuses and shells.

**Dusk** (about 2 min, the planning beat)

- The fog bank appears on the sea. You choose what to light with limited supplies:
  - relight lanterns, each with a glow-pool radius;
  - restart a transformer, which lights the whole feeder: every house on that segment, through the grid we already generate;
  - bar a gate in the wall.
- The light map is the defence plan, a bit like tower defence, but made with light.

**Night** (about 6 min, combat)

- Ahogados climb the sea wall and come through unbarred gates. They follow a flow field toward the townspeople and the player, and **avoid light**.
- Light has effects:
  - in full light they slow and burn;
  - in the glow at the edge they hesitate;
  - in darkness they are fast.
- Some enemy types attack light itself:
  - a *sopla-faroles* snuffs out lanterns;
  - a *cortacables* climbs poles and cuts feeders;
  - so the light map wears down and you have to repair it under pressure.
- A night ends at dawn, or when you hold a goal: escort a resident home, or keep the plaza lit until the church bell.
- If you go down, you wake at the curandera's. You lose your carried loot, but the town keeps what you lit.

**Over many nights (the RPG arc)**

- The barrios open one by one: Getsemaní first (the poorer barrio, with picós and plastic chairs), then San Diego, then the Centro, then the bastions, then the bay.
- Each wrecked ship has a bosun: a mini-boss tied to a historic sinking. Beating one gives a relic and a secreto.
- The finale goes out to the San José's grave in the bay, by rowboat at night. We already have the warehouse rowboat.
- Progression: weapon upgrades, secretos, more carry capacity, and reputation per barrio, which unlocks errands and shop stock.

## Solo first, co-op as "same town, own business"

- **Solo**: one sereno, and the nightly threat is tuned to one barrio's front. Residents shelter behind lit doors.
- **Co-op (2–4)**: everyone is in the same seeded town and the same night.
  - Each player keeps their own errands, inventory and progress, carried in a save code.
  - Players share the light map and the enemies.
  - No one is forced to group. The night just goes better if one player holds the gate while another runs fuses to a transformer.
  - The threat scales with the number of players and spreads across more fronts, so splitting up pays off.
- **Network** (built on warehouse parts):
  - `p2p-room` over `trystero-027`: host-authoritative, joined by share link. This is what Escape from Night Audit v3 uses.
  - The town is a seed, so it is never sent.
  - The host owns the enemies, the light map (bitsets of lanterns, transformers and gates) and the clock.
  - Each peer owns its own pose, and asks the host for changes ("light lantern 412", "hit ahogado 7 for 36 at the head").
  - Snapshots go out at about 10 Hz. Batch the hits per frame, which was the lesson from Night Audit.
- **Saves**: the game runs in a sandboxed iframe with no storage, so progress goes into a portable save code (the `save-codec` part).

## What we reuse

| Need | Source |
|---|---|
| FPS controller, collision feel | Valle Morta `player.js` ideas (MIT, LICENSE confirmed; its music is CC BY, so leave it out); our interior colliders + `floorAt` already exist |
| Guns | `firearm-viewmodel` + `firearm-models` (Slopov, CC0); recoil curve from Valle Morta `recoilStep` |
| Machete / melee | new (short arc sweep vs hit capsules) |
| Enemy AI | Valle Morta's flow-field + hit-capsule approach, re-implemented over our street graph; `perception-brain` (noise, sight, memory) and `faction-hostility` |
| Enemy models | Rocketbox / Quaternius humans with Night Audit's desaturate + wet/barnacle shader; later a dedicated drowned-sailor rig |
| Combat audio | `combat-audio` (synth gunshots, impacts, groans) |
| Secretos (magic) | `threejs-vfx` / `handcast` sources (MIT): burst sphere, ball lightning, volumetric fire |
| Interaction, quests, inventory | `proximity-interaction`, `objective-journal`, `resource-inventory`, `extraction-loadout`, `save-codec` |
| Co-op | `p2p-room`, `trystero-027`, `p2p-multiplayer` skill |
| Light, grid, fog | already in Ciudad Amurallada: rank-faded lanterns, glow pools, poles/transformers/feeders, haze, time of day |

Not used: the erosion tool (`strata-cliff`). It makes cliffs that crumble, and we don't want destruction. The one place it could fit later is the sea cliffs outside the wall, which aren't part of the town.

## Milestones

1. **Vertical slice (solo)**
   - One barrio (Getsemaní) and one night: machete plus flare gun, lanterns you can light, one transformer, one gate, walker ahogados that avoid light, and dawn to win.
   - Test: a headless autoplay that survives a night, plus a "sloppy player" check.
2. **Day layer**: 3 errand templates bound to generated houses; searchable furniture; a tienda; the curandera with 2 secretos; save codes.
3. **Co-op**: p2p-room with the host-owned light map and enemies, a two-browser test, and threat scaling per player.
4. **Content**: more barrios, enemy types (*sopla-faroles*, *cortacables*, brute), the first bosun, the shotgun and the bastion cannon.
5. **The bay**: rowboat, wreck, finale.

## Decisions (2026-11-28)

- **Tone:** García Márquez plus horror.
  - The captions are told in a GGM voice ("Many years later, facing the drowned…").
  - Yellow butterflies watch over the pickups (Mauricio Babilonia).
  - Tiny yellow flowers rain at dawn, and the drowned fall apart into seawater and yellow flowers.
  - The night is fog, darkness, groans and pale eyes.
- **Gear:** modern: machete, pump shotgun, flare gun, torch, kerosene faroles, a fuse for the transformer.
- **Nights:** skippable. K skips ahead (day → dusk with the day's pickups granted, dusk → night, night → dawn). `?game&night` starts at the apagón.

## Build (vertical slice)

- `src/noche-rules.js`: pure rules. Clock, supplies, lanterns, transformer, the drowned, flow fields (a typed-heap Dijkstra over the 1 m walk grid), commands and snapshots. Host-authoritative for co-op.
- `src/noche.js`: the view. Sky clock, flames and glow pools per lit farol, the drowned (Quaternius clones with a sea shader and a shamble), weapons, particles, butterflies, HUD and captions.
- `index.html?game`: the page hooks (`GAME`, `applySky`, the `lanternOn` mask, jump and gravity, `walkGrid()`, `gameApi()`). The published game page sets `/*GAME*/` to true.
- `check-game.mjs`: browser check. It runs day, dusk with lit faroles, and night, and screenshots each to `artifacts/noche/`.
