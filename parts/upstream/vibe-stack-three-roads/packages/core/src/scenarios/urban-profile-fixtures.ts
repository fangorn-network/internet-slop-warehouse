import type { Lane, RoadNetwork } from '../model.ts'
import type { RoadAuthoringDocument } from '../authoring-document/document.ts'
import { addRoad, createLane, createRoadNetwork } from '../authoring/network-builder.ts'
import { makeLineSegment } from '../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from './scenario-markings.ts'
import { smoothstepWidths } from './nasty-fixtures.ts'
import { compileRoadNetwork } from '../compiler/compile-road-network.ts'
import { buildBusLaneDocument, buildParkingToBikeDocument, buildProtectedBikeDocument, buildUrbanWideningDocument } from './canonical-authoring-scenarios.ts'
import type { RoadScenario } from './german-road-scenarios.ts'

export const urbanProfileFixtureScenarios: RoadScenario[] = [
  scenario('de-t011-urban-widening-two-to-three', 'T011 2-to-3 lane urban widening', 'arterial-road', ['t011', 'lane-add', 'urban-widening'], buildT011UrbanWidening),
  scenario('de-t015-bus-lane-begins-mid-block', 'T015 bus lane begins mid-block', 'arterial-road', ['t015', 'bus-lane', 'access-transition'], buildT015BusLaneBegins),
  scenario('de-t016-bike-lane-after-parking', 'T016 bike lane appears after parking bay', 'active-mobility', ['t016', 'bike-lane', 'parking-transition'], buildT016BikeAfterParking),
  scenario('de-t017-protected-bike-lane-buffer', 'T017 protected bike lane with buffer', 'active-mobility', ['t017', 'protected-bike-lane', 'buffer'], buildT017ProtectedBikeLane),
  scenario('de-t020-acceleration-lane-tapers-to-zero', 'T020 lane width tapers to zero', 'ramp', ['t020', 'lane-drop', 'zero-width-taper'], buildT020AccelerationLaneTaper),
  scenario('de-t022-sidewalk-width-varies-around-trees', 'T022 sidewalk width varies around trees', 'active-mobility', ['t022', 'sidewalk-width', 'trees'], buildT022SidewalkAroundTrees),
  scenario('de-t023-median-narrows-into-left-turn-lane', 'T023 median narrows into left-turn lane', 'arterial-road', ['t023', 'median', 'turn-lane', 'remap'], buildT023MedianNarrowsIntoTurnLane),
  scenario('de-t025-reversible-center-lane', 'T025 reversible center lane', 'arterial-road', ['t025', 'reversible-lane', 'direction-metadata'], buildT025ReversibleCenterLane),
]

function scenario(
  id: string,
  name: string,
  category: RoadScenario['category'],
  tags: string[],
  build: () => RoadNetwork,
): RoadScenario {
  return { id, name, country: 'DE', category, tags, build }
}

function buildT011UrbanWidening(): RoadNetwork {
  const document = buildUrbanWideningDocument()
  document.id = 'de-t011-urban-widening-two-to-three'
  document.name = 'T011 2-to-3 lane urban widening'
  return compileDocument(document)
}

function compileDocument(document: RoadNetworkDocument): RoadNetwork {
  const result = compileRoadNetwork(document)
  if (!result.ok || !result.network) throw new Error(result.diagnostics.map((diagnostic) => diagnostic.message).join('; '))
  return result.network
}

type RoadNetworkDocument = RoadAuthoringDocument

function buildT015BusLaneBegins(): RoadNetwork {
  const document = buildBusLaneDocument()
  document.id = 'de-t015-bus-lane-begins-mid-block'
  document.name = 'T015 bus lane begins mid-block'
  return compileDocument(document)
}

function buildT016BikeAfterParking(): RoadNetwork {
  const document = buildParkingToBikeDocument()
  document.id = 'de-t016-bike-lane-after-parking'
  document.name = 'T016 bike lane appears after parking bay'
  return compileDocument(document)
}

function buildT017ProtectedBikeLane(): RoadNetwork {
  const document = buildProtectedBikeDocument()
  document.id = 'de-t017-protected-bike-lane-buffer'
  document.name = 'T017 protected bike lane with buffer'
  return compileDocument(document)
}

function buildT020AccelerationLaneTaper(): RoadNetwork {
  const lanes = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', 3.5),
    { ...createLane(-2, 'entry', 3.5), widths: smoothstepWidths(3.5, 42, 'down', 54) },
    createLane(-3, 'shoulder', 2.5),
  ], { dividers: true, edges: true })

  return straightUrbanRoad('de-t020-acceleration-lane-tapers-to-zero', [
    { id: 'section-0', s: 0, lanes },
  ], {
    markings: [
      { id: 'merge-arrow-early', kind: 'arrow', arrow: 'merge-left', sStart: 66, sEnd: 70, tOffset: -5.2 },
      { id: 'merge-arrow-late', kind: 'arrow', arrow: 'merge-left', sStart: 86, sEnd: 90, tOffset: -4.7 },
    ],
  })
}

function buildT022SidewalkAroundTrees(): RoadNetwork {
  const lanes = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3),
    { ...createLane(2, 'sidewalk', 2.2), widths: sidewalkTreeWidths() },
    createLane(-1, 'driving', 3),
    createLane(-2, 'sidewalk', 2.2),
  ], { center: 'broken', dividers: true, edges: false })

  return straightUrbanRoad('de-t022-sidewalk-width-varies-around-trees', [
    { id: 'section-0', s: 0, lanes },
  ], {
    objects: [
      { id: 'tree-planter-1', kind: 'custom', s: 42, t: 4.25, length: 1.4, width: 0.9 },
      { id: 'tree-planter-2', kind: 'custom', s: 50, t: 4.25, length: 1.4, width: 0.9 },
      { id: 'tree-planter-3', kind: 'custom', s: 58, t: 4.25, length: 1.4, width: 0.9 },
    ],
  })
}

function buildT023MedianNarrowsIntoTurnLane(): RoadNetwork {
  const before = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'median', 3),
    createLane(2, 'driving', 3.25),
    createLane(-1, 'driving', 3.25),
  ], { dividers: true, edges: true })
  const after = applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'median', 3), widths: smoothWidthChange(3, 0.6, 36) },
    createLane(2, 'driving', 3.25),
    { ...createLane(-1, 'driving', 3), widths: smoothstepWidths(3, 36, 'up') },
    createLane(-2, 'driving', 3.25),
  ], { dividers: true, edges: true })

  return straightUrbanRoad('de-t023-median-narrows-into-left-turn-lane', [
    { id: 'raised-median', s: 0, lanes: before },
    { id: 'painted-turn-lane', s: 58, lanes: after },
  ], {
    markings: [
      { id: 'left-turn-arrow', kind: 'arrow', arrow: 'left', sStart: 104, sEnd: 108, tOffset: -1.45 },
      { id: 'median-nose-hatched-area', kind: 'hatched-area', sStart: 60, sEnd: 82, tOffset: 1.2, tStart: 0.4, tEnd: 2.6 },
    ],
  })
}

function buildT025ReversibleCenterLane(): RoadNetwork {
  const lanes = applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'driving', 3.1), direction: 'both' },
    createLane(2, 'driving', 3.25),
    createLane(3, 'sidewalk', 2.2),
    createLane(-1, 'driving', 3.25),
    createLane(-2, 'sidewalk', 2.2),
  ], { center: 'solid', dividers: true, edges: false })

  return straightUrbanRoad('de-t025-reversible-center-lane', [
    { id: 'section-0', s: 0, lanes },
  ], {
    markings: [
      { id: 'reversible-arrow-east', kind: 'arrow', arrow: 'straight', sStart: 34, sEnd: 38, tOffset: 1.55 },
      { id: 'reversible-arrow-west', kind: 'arrow', arrow: 'straight', sStart: 88, sEnd: 92, tOffset: 1.55 },
    ],
    objects: [
      { id: 'reversible-lane-signal-start', kind: 'traffic-sign', s: 20, t: 3.8 },
      { id: 'reversible-lane-signal-end', kind: 'traffic-sign', s: 110, t: 3.8 },
    ],
  })
}

function straightUrbanRoad(
  id: string,
  laneSections: Array<{ id: string; s: number; lanes: Lane[] }>,
  extras: Pick<Parameters<typeof addRoad>[1], 'markings' | 'objects'> = {},
): RoadNetwork {
  let network = createRoadNetwork({ id, name: id })
  network = addRoad(network, {
    id: 'road-0',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, 130)] },
    laneSections,
    ...extras,
  })
  return network
}

function smoothWidthChange(start: number, end: number, length: number) {
  const delta = end - start
  return [{ sOffset: 0, a: start, b: 0, c: (3 * delta) / (length * length), d: (-2 * delta) / (length * length * length) }]
}

function sidewalkTreeWidths() {
  return [
    { sOffset: 0, a: 2.2, b: 0, c: 0, d: 0 },
    ...smoothWidthChange(2.2, 1.35, 12).map((width) => ({ ...width, sOffset: width.sOffset + 34 })),
    { sOffset: 46, a: 1.35, b: 0, c: 0, d: 0 },
    ...smoothWidthChange(1.35, 2.2, 12).map((width) => ({ ...width, sOffset: width.sOffset + 64 })),
    { sOffset: 76, a: 2.2, b: 0, c: 0, d: 0 },
  ]
}
