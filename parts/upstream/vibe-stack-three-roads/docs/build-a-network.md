# Build a Road Network

This guide is for application developers who want to create a road network rather
than edit the library itself. Start with one road, then add templates, junction
intent, and finally the higher-level builders for roundabouts and interchanges.

## The authoring model

Author a `RoadAuthoringDocument`, then compile it. The compiler produces a
`RoadNetwork`, physical topology, and diagnostics. Do not edit the compiled
network in place: change the source document and compile again.

```text
templates + road strokes + junction intent
                  |
                  v
          compileRoadNetwork(document)
                  |
                  v
network + physical topology + diagnostics
```

Use stable, meaningful IDs for templates, roads, lane roles, and junctions.
Those IDs are how template spans, maneuvers, diagnostics, and editor state refer
to one another.

## 1. Create, compile, and inspect one road

Install the packages:

```sh
npm install @three-roads/core @three-roads/mesher
```

The following complete Node.js example creates a road from a built-in preset,
compiles it, and writes an SVG inspection artifact. SVG is the fastest way to
check topology before wiring the result into a 3D renderer.

```ts
import { writeFile } from 'node:fs/promises'
import {
  addRoadStroke,
  addRoadTemplate,
  compileRoadNetwork,
  createRoadAuthoringDocument,
  germanRoadPreset,
  makeLineSegment,
  renderRoadNetworkSvg,
} from '@three-roads/core'

const preset = germanRoadPreset('de-urban-two-way')

let document = createRoadAuthoringDocument({
  id: 'my-first-network',
  name: 'My first network',
})
document = addRoadTemplate(document, preset.template)
document = addRoadStroke(document, {
  id: 'main-street',
  geometry: [makeLineSegment(0, 0, 0, 0, 100)],
  templateSpans: [{ templateId: preset.template.id, s: 0 }],
})

const compilation = compileRoadNetwork(document)
if (!compilation.ok || !compilation.network || !compilation.physicalTopology) {
  console.error(compilation.diagnostics)
  throw new Error('Road network did not compile')
}

await writeFile(
  'my-first-network.svg',
  renderRoadNetworkSvg(compilation.network, {
    physicalTopology: compilation.physicalTopology,
    preset: 'engineering',
  }),
)
```

For 3D output, pass `compilation.network` and
`compilation.physicalTopology` to `buildRoadSurfaceModel` and
`meshRoadSurfaceChunks` from `@three-roads/mesher`.

## 2. Add a four-arm junction

A junction is explicit source intent, not an inferred overlap of road polygons.
Create the approach strokes first, then attach a junction builder. The simple
four-arm builder generates every non-U-turn movement and uses lane roles to map
traffic through the junction.

```ts
import {
  addJunctionIntent,
  createSingleLaneFourArmJunctionIntent,
} from '@three-roads/core'

document = addJunctionIntent(
  document,
  createSingleLaneFourArmJunctionIntent({
    id: 'main-crossing',
    name: 'Main Street crossing',
    approaches: [
      { key: 'west', roadId: 'west-approach', contactPoint: 'end', inboundLaneRole: 'forward', outboundLaneRole: 'reverse' },
      { key: 'east', roadId: 'east-approach', contactPoint: 'start', inboundLaneRole: 'reverse', outboundLaneRole: 'forward' },
      { key: 'south', roadId: 'south-approach', contactPoint: 'end', inboundLaneRole: 'forward', outboundLaneRole: 'reverse' },
      { key: 'north', roadId: 'north-approach', contactPoint: 'start', inboundLaneRole: 'reverse', outboundLaneRole: 'forward' },
    ],
    // Set this when one road has priority. Omit it for equal-priority control.
    priorityRoadIds: ['west-approach', 'east-approach'],
  }),
)
```

The approach lane roles must exist in the assigned templates. For a complete,
runnable version—including a purpose-built residential template and four road
strokes—use the [canonical four-arm junction source](../packages/core/src/scenarios/canonical/t026-residential-street-document.ts).

## 3. Prefer builders for complex topology

Use a public builder when the topology has coupled geometry or many coordinated
maneuvers. Canonical scenarios are compiled through the public
`compileCanonicalAuthoringScenario` entry point and provide complete source to
copy when an application needs a customized version.

| Goal | Start with | Full source |
| --- | --- | --- |
| Single-lane roundabout with splitter islands | `createLaneMappedRoundabout()` | [T061 roundabout](../packages/core/src/scenarios/canonical/t061-single-lane-roundabout-document.ts) |
| Turbo or multi-lane roundabout | `createBasicTurboRoundabout()` or `createLaneMappedRoundabout()` | [turbo roundabout](../packages/core/src/scenarios/canonical/turbo-roundabout-document.ts) |
| Priority T or four-arm junction | `createSingleLanePriorityTJunctionIntent()` or `createSingleLaneFourArmJunctionIntent()` | [junction scenarios](../packages/core/src/scenarios/canonical-scenario-groups/junctions.ts) |
| Diamond interchange | `createOneWayRampIntersectionIntent()` and `createDirectRampTerminalIntent()` | [T073 diamond interchange](../packages/core/src/scenarios/canonical/diamond-interchange-document.ts) |
| Lane addition, ramps, or motorway weaving | `createLaneAddRampTerminalIntent()` | [T072 lane add/drop](../packages/core/src/scenarios/canonical/motorway-add-drop-document.ts) |
| Tram, cycle, bus, or pedestrian facilities | a dedicated canonical document | [canonical scenario exports](../packages/core/src/scenarios/canonical-authoring-scenarios.ts) |

For example, this gives an application a complete, compilable roundabout without
reimplementing its throat, island, and connector logic:

```ts
import {
  compileCanonicalAuthoringScenario,
  renderRoadNetworkSvg,
} from '@three-roads/core'

const compilation = compileCanonicalAuthoringScenario(
  'canonical-t061-single-lane-roundabout',
)
if (!compilation.ok || !compilation.network) {
  throw new Error(JSON.stringify(compilation.diagnostics, null, 2))
}

const svg = renderRoadNetworkSvg(compilation.network, {
  physicalTopology: compilation.physicalTopology,
  preset: 'engineering',
})
```

Copy a canonical source into your application when you need to change its
geometry or policy. Keep its ordering: add templates, add strokes, add junction
or structure intent, then add markings, objects, and regulations.

## 4. Change cross-sections along a road

Templates describe a reusable cross-section; `templateSpans` apply templates to
station ranges on a road. Use a span with a transition length to add a lane,
open a shoulder, or move between urban and rural profiles. The compiler checks
the resulting transition against each template's design limits.

The [motorway emergency-bay example](../packages/core/src/scenarios/canonical/t071-motorway-baseline-document.ts)
shows this pattern with a normal carriageway, a widened-bay template, two taper
transitions, vertical profile, barriers, and signs.

## 5. Diagnose before meshing

Treat diagnostics as part of authoring, not as a final validation step.

1. Compile after each material change.
2. If `compilation.ok` is false, inspect `compilation.diagnostics` and fix the
   source IDs, contacts, lane roles, geometry, or design limits it identifies.
3. Render an SVG with `preset: 'engineering'` and
   `physicalTopology: compilation.physicalTopology` to inspect lanes, connector
   roads, conflict zones, and surface ownership.
4. Only then build surface meshes or commit the document to editor state.

During repository development, run the gallery for visual comparisons:

```sh
bun install
bun run dev:svg
```

The gallery's source cases and the canonical scenario tests are useful visual
regression references, but applications should persist their own authoring
documents rather than compiled networks.

## Choosing the right primitive

- Use a **road stroke** for an authored alignment.
- Use a **template** and **template spans** for cross-section and lane changes.
- Use a **direct endpoint link** only for one continuous non-junction road.
- Use a **junction intent** for turns, crossing control, and shared pavement.
- Use a **roundabout or interchange builder** for coupled, multi-road geometry.
- Use **grade-separation, roadside-feature, marking, object, and regulation
  intents** for the corresponding source-level behavior.

For the complete data-flow rationale and advanced constraints, see the
[architecture reference](./architecture.md). It explains the system in depth;
this guide is the recommended starting point for building a network.
