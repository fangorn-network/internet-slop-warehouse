---
name: navmesh-pathfinding
description: Make enemies, NPCs and click-to-move characters walk around walls in a three.js browser game, with a navigation mesh and three-pathfinding (A* plus funnel smoothing). Covers building the navmesh in code from a grid, tiles or a procedural level when there's no Blender export, following the path, and keeping a player on walkable ground. Use for chase and patrol AI, RTS or MOBA click-to-move, or "find a path to the player".
---

# Navmesh pathfinding in a three.js game

A navmesh is a flat-ish mesh of the floor you can walk on. Pathfinding finds a polygon route across it with A*, then pulls it tight into a few corner waypoints. Agents walk straight between waypoints and never clip a wall, as long as the walls aren't on the mesh.

## Library: three-pathfinding

[three-pathfinding](https://github.com/donmccurdy/three-pathfinding) (MIT, by Don McCurdy, after Nick Janssen's PatrolJS) is about 10 KB, imports only `three`, and is mirrored in the warehouse at commit `b55cd7e` (`three-pathfinding-*` parts). Version 1.3.0 on npm.

```html
<script type="importmap">{"imports":{
  "three": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/",
  "three-pathfinding": "https://cdn.jsdelivr.net/npm/three-pathfinding@1.3.0/dist/three-pathfinding.module.js"
}}</script>
<script type="module">
import * as THREE from "three";
import { Pathfinding, PathfindingHelper } from "three-pathfinding";

const pf = new Pathfinding(), ZONE = "level";
pf.setZoneData(ZONE, Pathfinding.createZone(navGeometry));   // any BufferGeometry, +Y up

const group = pf.getGroup(ZONE, enemy.position);              // which connected island the enemy is on
const path = pf.findPath(enemy.position, player.position, ZONE, group);  // Vector3[] or undefined
</script>
```

## The drop-in: navmesh-agent

For most games, load the warehouse's `navmesh-agent` logic part and skip the plumbing below. It wraps all of it: grid to navmesh, snapping, re-planning, facing, staying on the floor, crowd spacing, rebuilds. `hollow-run` is a working game built on it.

```js
const { navmeshFromGrid, createNavmesh, attach } = await logic("navmesh-agent");  // the warehouse-game PARTS loader
const nav = createNavmesh({ Pathfinding, geometry: navmeshFromGrid(rows, { cell: 2 }) });
const hero = attach(heroMesh, { nav, speed: 5 });          // click-to-move: hero.goTo(clickPoint)
const ghosts = [];
for (const g of ghostMeshes) { ghosts.push(g);
  const a = attach(g, { nav, speed: 2.5, crowd: ghosts }); a.follow(heroMesh, 1); }
// every frame: hero.update(dt); each agent.update(dt)
// a door opens: nav.rebuild(navmeshFromGrid(newRows, { cell: 2 }))
```

Hooks: `onArrive`, `onNoPath`, `onWaypoint`. `offsetY` when the model's origin isn't at its feet, `yawOffset` when it doesn't face +Z. The rest of this page is what it does inside, for when you need something it doesn't cover.

## Build the navmesh in code

Without a Blender or Recast export, generate the walkable floor from the same data that builds the level. The one rule: **neighbouring polygons must share a whole edge.** `createZone` merges vertices that coincide (indexed or not), but a T-junction, where one tile's edge runs along part of a longer edge, doesn't connect, and the path comes back `undefined`.

From a grid (a tile map, maze, WFC or room layout), one quad per walkable cell gives you shared corners for free:

```js
function navmeshFromGrid(rows, cell = 1) {          // rows: ["..#..", ...], "#" = wall
  const pos = [], idx = [], at = new Map();
  const v = (x, z) => { const k = x + "," + z;
    if (!at.has(k)) { at.set(k, pos.length / 3); pos.push(x * cell, 0, z * cell); } return at.get(k); };
  rows.forEach((row, z) => [...row].forEach((ch, x) => {
    if (ch === "#") return;
    const a = v(x, z), b = v(x + 1, z), c = v(x + 1, z + 1), d = v(x, z + 1);
    idx.push(a, d, c, a, c, b);                       // wound to face +Y
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
```

The warehouse's `lock-key-dungeon` (`toRows()`) and `worldgen` (`fromExample` maps) produce exactly these rows. Treat locked doors (`A`–`F`) as walls, and rebuild the zone when one opens.

From floor pieces, merge equal-sized tiles laid edge to edge: `mergeGeometries(tiles.map(t => t.toNonIndexed()))` from `three/addons/utils/BufferGeometryUtils.js`. Leave props out or cut them as holes, and shrink the walkable area by the agent's radius (skip the cells next to walls, or inset by half a cell) so bodies don't scrape corners. Ramps and stairs are fine: give the vertices their height.

For an arbitrary modelled level with no grid behind it, generate the navmesh in the browser with [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) (MIT, WASM) instead. It has its own path queries and crowd steering, so you won't need three-pathfinding as well.

## Make agents follow it

- `findPath` leaves out the start point: walk to `path[0]`, shift it off when you're within a small distance, and repeat. Move at a fixed speed with `dt` and face along the direction of travel.
- Re-path on a timer (every 0.3–0.5 s) or when the target moves more than a cell, not every frame.
- A target off the mesh (a click on a wall, a player mid-jump) returns `undefined`. Snap it first: `pf.getClosestNode(target, ZONE, group).centroid`.
- `undefined` with an on-mesh target means another island. Compare `getGroup` for both points and pick something else to do.
- `pf.getRandomNode(ZONE, group, near, range)` gives wander and patrol points.
- Keep the player on the mesh with `clampStep(from, to, node, ZONE, group, out)`, which returns the new node. Store it and pass it back in next frame.
- Debug with `new PathfindingHelper()` added to the scene: `.setPath(path)`, `.setPlayerPosition(p)`, `.setTargetPosition(t)`. Remove it before you publish.

## Limits

No dynamic obstacles: a door closing or a crate pushed means rebuilding the zone (cheap for small grids), or local avoidance on top. Agents don't avoid each other; add simple separation steering. Large open worlds want several zones or recast's tiled navmesh.
