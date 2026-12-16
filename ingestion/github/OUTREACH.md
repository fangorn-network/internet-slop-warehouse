# Outreach: who we tell about mirroring their work

Every repo mirrored here is under a licence that already lets us copy it with credit, so we don't need permission.
Telling the author is optional, not a step in mirroring: catalogue first. A short FYI may go out later, one repo at a time, as marketing for the warehouse. If an author objects,
`withdraw.js` takes the records down and the files are unpinned (see README.md).

Status values:

- **to notify**
- **notified** (date, link)
- **objected**: withdraw anything that's live, and don't mirror the repo again
- **not needed**: a large organisation's licensed release, where carrying the notice is the courtesy

Update this table when anything changes. Use the author's public GitHub issues, never a private address we found
somewhere else.

## Mirrored

Published 2026-11-23 (zalo repos 2026-11-25) to baseSepolia by `0x7b16387c5a8c514880e48bcacd52782fcf9da936`; receipts in `parts/upstream/*.parts.receipts.json`.

| Upstream | Holder | Licence | What we mirror | Route | Status |
|---|---|---|---|---|---|
| [yunfanye/openhouse-3d](https://github.com/yunfanye/openhouse-3d) @ `b6e5d9b` | Yunfan Ye and contributors | MIT | Four procedural Blender files and the upstream asset provenance document, plus LICENSE (6 parts). | [issues](https://github.com/yunfanye/openhouse-3d/issues) | to notify |
| [xikhar/papercraft](https://github.com/xikhar/papercraft) @ `5eea4eb` | Shikhar (xikhar) | MIT | The whole `papercraft` skill: SKILL.md, 17 references, 4 scripts, the JS kit, templates, 11 gallery images (49 parts) | [issues](https://github.com/xikhar/papercraft/issues) | notified 2026-11-23, [issue](https://github.com/xikhar/papercraft/issues/2) |
| [abouchedidxcode/open-source-hands](https://github.com/abouchedidxcode/open-source-hands) @ `dd79fb7` | abouchedidxcode | MIT | `hand-gestures` skill, `src/kit` (hand-gesture-kit), AGENTS.md, docs (19 parts) | [issues](https://github.com/abouchedidxcode/open-source-hands/issues) | notified 2026-11-23, [issue](https://github.com/abouchedidxcode/open-source-hands/issues/2); **removed** 2026-11-23 (our choice, not an objection: out of the catalog's three.js scope) |
| ↳ MediaPipe Hand Landmarker model, bundled in the repo above | Google LLC | Apache-2.0 | `public/models/hand_landmarker.task`, unmodified, with the repo's Apache text and THIRD_PARTY_NOTICES | n/a | never published (refused by the MIME allowlist) |
| [maximilianfeix/plinkfx](https://github.com/maximilianfeix/plinkfx) @ `7e5f6a4` | Maximilian Feix | Engine MIT, sounds CC0-1.0 | `plinkfx` skill, `src/core` player (MIT), the sound library and generated sounds (CC0) (34 parts) | [issues](https://github.com/maximilianfeix/plinkfx/issues) | notified 2026-11-23, [issue](https://github.com/maximilianfeix/plinkfx/issues/29) |
| [IceCreamYou/THREE.Terrain](https://github.com/IceCreamYou/THREE.Terrain) @ `f4140c1` | Isaac Sukin | MIT | `src/`, its SKILL.md guide (no frontmatter, so mirrored as a document, not a skill), README (20 parts) | [issues](https://github.com/IceCreamYou/THREE.Terrain/issues) | notified 2026-11-23, [issue](https://github.com/IceCreamYou/THREE.Terrain/issues/53) |
| [opengamehq/opengame](https://github.com/opengamehq/opengame) @ `a05190a` | Vesper Tech, Inc. (OpenGame) | Apache-2.0 | 31 craft skills (not `all-in-one`, which repackages the rest) (201 parts). Trimmed 2026-11-23: the platform-only skills (router, deploy, cli, sdk, api, jam), SDK and CLI docs, `packages/shared` and the OpenAPI contract were unpublished | [issues](https://github.com/opengamehq/opengame/issues) | not needed |
| [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) @ `c6ca6c4` | Abhishek Barali and contributors | Apache-2.0 (LICENSE and NOTICE both carried) | 32 skills: disciplines, genres, workflows and the three three.js skills (92 parts). Not the docs banner, evals or tests. Trimmed 2026-11-23: the router and the Godot, Unity, Unreal, Roblox, Bevy, Defold, LÖVE, pygame, Ebitengine, Phaser and PixiJS skills were unpublished (the catalog is three.js for now) | [issues](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/issues) | notified 2026-11-23, [issue](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/issues/61) |
| [zalo/LanternTown](https://github.com/zalo/LanternTown) @ `35caee9` | Johnathon Selstad (zalo) | MIT (LICENSE and THIRD_PARTY_NOTICES carried) | The `parametric-environment` skill, assembled as `skill/install.py` installs it (references/docs and project/ pin the mirrored files); 137 Blender-CLI asset generators (`assets/`), the `tk/` toolkit, 57 materials, `town/layout.py`, `tools/`, `docs/`, the three.js runtime and walk pages, the `MSFT_lod` GLTFLoader patches (324 parts), and the baked `town_mid.glb` his Pages site publishes from the same commit (a `built` mirror with `origin.url`, 2026-11-25; Lamplighter is played in it). Not `release/` (near-copy of `assets/`), `town2/`, the superseded `web/{next,perf,ktx,master}` experiments, telemetry, or the built GLBs (not in the repo) | [issues](https://github.com/zalo/LanternTown/issues) | to notify |
| [zalo/Tetrament](https://github.com/zalo/Tetrament) @ `cf03edc` | Johnathon Selstad (zalo) | MIT | `lib/` (WebGPU tetrahedral FEM soft bodies), examples, README, CLAUDE.md (37 parts). Not the committed `node_modules/three`. Credits Matthias Müller (tetrahedralizer, MIT) and holtsetio/softbodies (TSL sim, MIT) | [issues](https://github.com/zalo/Tetrament/issues) | to notify |
| [zalo/ctrl.js](https://github.com/zalo/ctrl.js) @ `de4f6b7` | Johnathon Selstad (zalo) | MIT | His own code only: bookmarklets, injectors, controller page, standalone app (15 parts). Not the vendored peerjs, qrcode.js, three.min.js, Skeleton/normalize CSS or typeface font, which the repo carries without their licence texts | [issues](https://github.com/zalo/ctrl.js/issues) | to notify |
| [vibe-stack/three-roads](https://github.com/vibe-stack/three-roads) @ `d0d21b8` | @alightinastorm (vibe-stack) | MIT (LICENSE; `packages/cdt/NOTICE` carried for Delaunator, ISC) | Source of `core`, `mesher`, `dressing`, `cdt`, `editor-bridge`, the three.js `mesher-preview` app and its screenshots, `docs/`, README (860 parts). Not the tests, the committed `.d.ts`/`.js` build output, tsconfigs, the per-package LICENSE copies, or the SVG gallery demo. `delaunator_backend.ts` credits Vladimir Agafonkin | [issues](https://github.com/vibe-stack/three-roads/issues) | to notify |
| [apekshik/three-nanite](https://github.com/apekshik/three-nanite) @ `b730aac` | three-nanite contributors (apekshik) | MIT | `src/` runtime and preprocessor, `bin/` CLI, examples, REPORT/RESEARCH docs and images, README, package.json (29 parts). Not the bench JSON or tests. Keeps its "not affiliated with Epic Games" note | [issues](https://github.com/apekshik/three-nanite/issues) | to notify |
| [achrefelouafi/HandCastAbilityThreeJS](https://github.com/achrefelouafi/HandCastAbilityThreeJS) @ `3431252` | Mohamed Achref Elouafi | MIT | All of `src/` (9 GLSL abilities, effects, aim, editor, `archive/`), index/phone pages, vite config and phone-camera plugin, README, 8 VFX screenshots (133 parts). **Nothing from `public/`**: the Mixamo FBX (Adobe terms bar standalone redistribution), drone/monowheel/phoenix GLBs (no stated source), MediaPipe, the author's contact photo; the CC0 HDRI (Poly Haven spruit_sunrise) and ambientCG Rock030 are left to their sources. Screenshots showing those models also left out | [issues](https://github.com/achrefelouafi/HandCastAbilityThreeJS/issues) | to notify |
| [majidmanzarpour/threejs-vfx](https://github.com/majidmanzarpour/threejs-vfx) @ `3d184ed` (fork of achrefelouafi/LinearAbiltyCastingThreeJS) | Mohamed Achref Elouafi (LICENSE); expanded by Majid Manzarpour | MIT | All of `src/` (100 GLSL spell effects across 15 schools, the `vfx/` shell library and its 4,500-line README), index, vite config, package.json, README (363 parts). Nothing from `public/`: the Mixamo FBX, and the CC0 HDRI and ambientCG Rock030 left to their sources. Mirrored from here rather than Legerdo/threejs-vfx, which is a byte-for-byte re-upload | [issues](https://github.com/majidmanzarpour/threejs-vfx/issues) | to notify |
| [donmccurdy/three-pathfinding](https://github.com/donmccurdy/three-pathfinding) @ `b55cd7e` | Don McCurdy (after PatrolJS by Nick Janssen, MIT) | MIT | `src/`, the demo (pages, components, level and navmesh GLBs, tower GLBs), README, package.json (24 parts). Not the `.blend`/`.obj` duplicates, tests or benchmark. Our CC0 `navmesh-pathfinding-skill` `uses` it | [issues](https://github.com/donmccurdy/three-pathfinding/issues) | to notify |
| [gkjohnson/three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) @ `9932cd8` | Garrett Johnson | MIT (sobol file: MIT AND CC-BY-NC-SA-3.0) | `src/` (WebGPU wavefront + megakernel path tracer, WGSL nodes, cameras, area/spot lights, textures), all examples, README, llms.txt, package.json (156 parts). Not `docs/` (renders of third-party Sketchfab/Blender models) or the Intel OIDN `.tza` denoiser weights (Apache-2.0, left to their source). `src/webgpu/nodes/rand/sobol.wgsl.js` says "Code from shadertoy.com/view/WtGyDm" (Andrew Helmer, after Burley 2020's supplemental), which states no licence, so it is labelled with Shadertoy's CC BY-NC-SA 3.0 default too; `bluedither.wgsl.js` credits hoverinc/ray-tracing-renderer (MIT) | [issues](https://github.com/gkjohnson/three-gpu-pathtracer/issues) | to notify |
| [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) @ `8286774` | Majid Manzarpour | MIT | All nine skills (ids suffixed `-mm`), with references, scripts, the Vite starter, the scorecard screenshots (from his own demo game), README and AGENTS.md (77 parts). The skills cite each other ("the director's `references/asset-recovery.md`"), so the four that do get that file assembled in at the cited path, pinning the same part. The 3D, image and audio generator skills call Tripo, Gemini and ElevenLabs with the user's own keys; the credential probe prints SET/MISSING only | [issues](https://github.com/majidmanzarpour/threejs-game-skills/issues) | to notify |
| [pengfeiw/rubiks-cube](https://github.com/pengfeiw/rubiks-cube) @ `c30b46d` | Pengfei Wang | MIT | `src/` (three.js r135 cube puzzle in TypeScript: drag-to-turn, state, scramble), index, readme, build config (19 parts). Prefix `pengfeiw-cube`: "Rubik's Cube" is Spin Master's trademark, so anything we build on it gets its own name | [issues](https://github.com/pengfeiw/rubiks-cube/issues) | to notify |
| [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) @ `0e18186` | CloudAI-X | MIT | All 13 three.js reference skills (fundamentals, geometry, materials, textures, lighting, shaders, animation, loaders, asset pipeline, interaction, performance, post-processing, React Three Fiber), ids suffixed `-cx`, plus README (15 parts). Text only, each skill self-contained | [issues](https://github.com/CloudAI-X/threejs-skills/issues) | to notify |
| [trinity-works/frostwind](https://github.com/trinity-works/frostwind) @ `537ed51` | Trinity Labs Pte. Ltd. | MIT (code, docs); music CC BY 4.0 and font OFL-1.1, not mirrored | `src/` (three.js pixel-art world compiler), lab, tools, docs and showcase images, design docs, `reference/`, title art, `.claude` rules and its three skills (169 parts). Not the Fablefly MP3s or Pixelify Sans woff2 (outside the app's MIME allowlist; credited in the README), tests, the Remotion video, deploy files, or the hosted build (it plays a paid track with no redistribution grant) | [issues](https://github.com/trinity-works/frostwind/issues) | to notify |
| [blendi/quarantine](https://patch.gg/games/blendi/quarantine) (git.patch.gg) @ `cff0f6d` | Blendi; MIT notice names Patch | MIT code; own art CC0 (LICENSE-ART); third-party CC0 and one CC BY 4.0 model | All code (`src/`: body-cam lens, torch, zombies, nav, ragdoll, waves), `tools/` incl. the Blender bake script, the five generated creature models and the baked building (CC0), game-resolution Poly Haven/ambientCG/OpenGameArt textures (CC0, CREDITS.md), HippoStance's target set (CC BY 4.0), README, CREDITS, MISSING_ASSETS (298 parts; LFS objects fetched and hash-checked). Not: the graffiti lettering (`pieces.jpg`; the writers' rights), the CC BY pistol rig (.gltf+.bin, outside the MIME allowlist), the baked bounce light (.f16z), `assets/` (full-size source copies of CC0 textures) and two uncredited models in it, or anything MISSING_ASSETS lists (Megascans, Mixamo, Sonniss). Not playable without those. Opened by its maker on X, 2026-11-25 | X @BlendiByl | to notify |

| [erichlof/THREE.js-PathTracing-Renderer](https://github.com/erichlof/THREE.js-PathTracing-Renderer/tree/696eeb5bc0d3411225836c653df05e0abd0a2f4f) @ `696eeb5` | Erich Loftis and contributors | CC0-1.0 at the repo root. Bundled libraries and borrowed shader code carry their own terms. | 18 source records published 2026-12-11. Includes the CC0 license, Cornell Box, Geometry Showcase, Material Roughness, Game Engine Path Tracer, and selected shared CSS, controls, and shaders. Runnable packages still need the shared shader provenance and blue-noise texture cleared. | [issues](https://github.com/erichlof/THREE.js-PathTracing-Renderer/issues) | to notify |

### Points to raise with each author

- **papercraft:** nothing to fix. Ask if they're happy for the gallery images to be listed as separate assets, or would
  rather those stay inside the skill only.
- **open-source-hands:** the skill points agents at `main` (AGENTS.md, `degit …/templates/game`), so our pinned copy
  still sends people to their live repo. That's arguably the right outcome. Mention it in case they'd prefer otherwise.
- **plinkfx:** nothing to fix. Its licences are split cleanly (`LICENSE`, `LICENSE-SOUNDS`).
- **zalo (one issue on LanternTown, mentioning all three):** nothing to fix. LanternTown's `skill/` alone mentions
  `references/docs/` and `project/`, which only `install.py` provides; we mirror the skill in its installed shape.
  ctrl.js vendors peerjs, qrcode.js and three.js without their licence texts, so we left those out; worth a kind note.
  We mirrored `town_mid.glb` from his Pages site (built from 35caee9) and built a game in it, Lamplighter: tell him, and ask if he's happy with that.
- **three-roads:** nothing to fix. We skipped tests and committed build output; the npm packages are the practical way to use it.
- **three-nanite:** nothing to fix.
- **HandCast:** the README's licence section ("provided as-is for the purposes of this project") reads against the MIT
  LICENSE; we went by the LICENSE. Ask them to confirm, and to say where the drone, monowheel and phoenix GLBs come
  from, so we could mirror them if they're cleared. We left the Mixamo files out because of Adobe's terms.
- **threejs-vfx:** nothing to fix. The LICENSE names only Achref; we credit Majid alongside, since the README says
  he built the 100-ability expansion. Tell Achref (on HandCast's issue) as well as Majid.
- **three-pathfinding:** nothing to fix. Tell him about the skill built on it.
- **three-gpu-pathtracer:** ask whether the sobol code's Shadertoy source (Andrew Helmer, WtGyDm) carries a licence. If Helmer or Garrett confirms it's permissive, drop the CC BY-NC-SA label on that one part.
- **majidmanzarpour (one issue on threejs-game-skills, mentioning threejs-vfx too):** nothing to fix. Say we assembled
  the director's two cited references into the skills that cite them, so each installs on its own.
- **rubiks-cube:** nothing to fix.
- **THREE.Terrain:** `src/weightedBoxBlurGaussian.js` is "lightly modified" from Ivan Kutskir's MIT code but doesn't
  carry his copyright line. It's worth telling them, kindly. We credit Kutskir in `author`, and in `noise.js` we credit
  the public-domain noise authors (Gustavson, Eastman, Gentle).

## Queued (checked, not mirrored yet)

| Upstream | Holder | Licence | Why it's worth it | What's left to check | Status |
|---|---|---|---|---|---|
| [facebookincubator/Meta-open-sound](https://github.com/facebookincubator/Meta-open-sound) | Meta | Instruments CC0-1.0; Oculus Audio Pack CC BY 4.0 | Footsteps, doors, ambience and horror foley for Heartland | 130 MB of WAV. Needs a selective adapter (OGG, a chosen subset) like `ingestion/polyhaven`, not a whole mirror. The CC BY pack needs its credit line on every part | not needed (credit carried) |
| [mankidev/antialgorithm](https://github.com/mankidev/antialgorithm) | mankidev | MIT | Creative-direction skill | Nine days old; re-check before mirroring | to notify |
| [elcronos/whiteout-onefile](https://github.com/elcronos/whiteout-onefile) | Camilo Pestana | MIT | Single-file procedural horror game and its skill, close to Heartland's direction | Four days old; scan the 1.15 MB file for embedded third-party audio or art | to notify |
| [AThevon/genjutsu](https://github.com/AThevon/genjutsu) | Adrien Thevon | MIT | Motion and creative-coding skills | It bundles another repo's dataset (ui-ux-pro-max). Mirror only its own modules | to notify |

## Not taking

- **zalo's other repos:** libsm64-three and shipwright-64 (Nintendo IP); OccipitalOrdinance (Cortex Command art,
  unlicensed Shadertoy sim); TetSim, polyanya-ts, onlinecards, SwordBrawl, MassivePlatformer and others with no
  licence; MathUtilities, libfive-unity, Dexter (Unity/C#, outside the three.js scope); PyWebMem (AGPL).

- **Legerdo/threejs-vfx:** a squashed re-upload of majidmanzarpour/threejs-vfx (only a Pages workflow and lockfile
  differ). We mirror the original instead.
- **op7418/guizang-game-skill:** AGPL-3.0 would bind the games built with it.
- **Repos with no licence:** for example the chongdashu three.js games. All rights reserved.
- **New-account "CC0" asset dumps with no upstream evidence:** for example Touhid-HZ/shooter-asset-library,
  Vuena/free-game-assets-mega-starter-cc0, Ariescar/gobkit-free-assets. This follows the CC0-SOURCES.md rule.
- **hellokaton/game-copycat:** its purpose is cloning existing games.
- **Games and media hosted on opengame.io:** creators keep all rights. Its terms (13 Nov 2026, §4a) say publishing
  a game "does not by itself give everyone permission to reuse its code or assets". Their developer tools are a
  different matter: they're Apache-2.0 and mirrored above.
- **3dassets-dev/3dassets:** a bridge to a hosted catalogue. If wanted, write a source adapter like Grab3D's.

## The FYI message (adapt per author)

> Hi! FYI: we've mirrored <repo> into the Internet Slop Warehouse, an open catalogue of game parts and agent skills on
> Fangorn: <link>. The files are unchanged, pinned to commit <sha>, credited to you, with your LICENSE carried on every
> part and a link back here. It isn't sold or used for payouts. If you'd rather it weren't there, say so and we'll
> take it down.
