# Junction Works

Place one road across an open meadow. Traffic starts as soon as the two ends connect, and a town grows along roads that serve trips. Keep the same map as the first homes, a market, rush hour, and freight service open. Widen a busy road or build a bypass, and keep building after the six milestones.

- Tap two points or drag and release to place a road. Ends snap to destinations, existing streets, or a fine placement grid that stays hidden.
- Pinch, scroll the mouse wheel, or use the zoom buttons. Use **Move** to pan with one finger, and **Fit** to return to the overview.
- Use **Widen** when rush hour starts. **Erase** removes a drawn street and **Undo** restores the last road edit.
- The town starts at **0.5×** speed. Use the speed selector to choose **1×**, **2×**, or **Pause**.
- Open **Town** to see live traffic and Market metrics. Each sale uses one crate, and freight trucks that reach Market bring four crates. The panel also lets you start a fresh map.
- Choose **Graph puzzles** from **Town** and tap **Objectives** for the checklist. Build any network that meets the targets, then tap **Check plan**. Roads carry over between the six starter puzzles. Cars show the routes being scored.
- After the starter puzzles, choose **Start endless districts**. Each district opens a fresh, seeded map with protected wetlands and new destinations. Later districts require more flow, shorter trips, and more backup routes within tighter budgets. Starting the next district replaces the current district map. The live town keeps its own save.
- With a keyboard, focus the map and use Enter for the first connection. Arrows move the cursor and Space places each end. Escape cancels a pending road.

Open `play.html` directly in a browser. It is the self-contained warehouse build. Serve the modular build with `python3 -m http.server 8080 --directory dist`.

Run `node tools/package.mjs` after editing the modular build to regenerate `play.html`. Packaging uses Rolldown from the warehouse's dependencies. The game runs offline and saves the town when browser storage is available.

## Warehouse parts

- [Street Navigation](https://ipfs-test.fangorn.network/ipfs/bafkreib7bhhtbm7jpjt35y6vmqx726bvexixw5qeffze6nwyduzotabivq), CC0-1.0. Builds a graph from the drawn street geometry and routes vehicles through its intersections. The local copy also exposes a snapshot of that graph for puzzle checks.
- [Worldgen](https://ipfs-test.fangorn.network/ipfs/bafkreibpylp3xszhp5hwx24mggwpfftq5dqfhqwe5yu4sfpxkbecaq7334), CC0-1.0. Shapes the terrain texture and uses socket-based WFC for roadside lots and generated woodland, fens, and joined waterways.
- [Kenney Sedan](https://ipfs-test.fangorn.network/ipfs/bafkreiaaasn4g34gu7o7f3rzfpkdtxlpz4wa6mtktr263klmzqtgcjynji), CC0-1.0. The game uses a top-down sprite baked from the warehouse GLB with `tools/bake-car.py`.
