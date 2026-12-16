import type { ElevationRecord, GeometrySegment, Lane, LaneWidth, Pose2, RoadNetwork, SpiralSegment, SuperelevationRecord } from '../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../authoring/network-builder.ts'
import { evaluateReferenceLine, makeArcSegment, makeLineSegment, referenceLineLength } from '../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from './scenario-markings.ts'
import { smoothstepWidths } from './nasty-fixtures.ts'
import type { RoadScenario } from './german-road-scenarios.ts'

export const geometryFixtureScenarios: RoadScenario[] = [
  scenario('de-t002-long-s-curve-rural-road', 'T002 long S-curve Rural Road', 'country-lane', ['t002', 's-curve', 'spiral', 'superelevation'], buildT002LongSCurve),
  scenario('de-t004-compound-curve-width-change', 'T004 compound curve with lane-width change', 'country-lane', ['t004', 'compound-curve', 'width-polynomial'], buildT004CompoundCurveWidthChange),
  scenario('de-t005-reverse-curve-center-island', 'T005 reverse curve with center island', 'country-lane', ['t005', 'reverse-curve', 'center-island', 'hatched-area'], buildT005ReverseCurveCenterIsland),
  scenario('de-t006-short-link-between-junctions', 'T006 very short road segment between two junctions', 'junction', ['t006', 'short-link', 'two-junctions'], buildT006ShortLinkBetweenJunctions),
  scenario('de-t007-cleaned-zero-length-artifact', 'T007 cleaned zero-length edit artifact', 'arterial-road', ['t007', 'edit-cleanup', 'zero-length'], buildT007CleanedZeroLengthArtifact),
  scenario('de-t008-nearly-parallel-roads', 'T008 nearly parallel roads 0.5m apart', 'arterial-road', ['t008', 'parallel', 'no-snap'], buildT008NearlyParallelRoads),
  scenario('de-t009-grade-separated-overlap', 'T009 overlapping reference lines at different z-levels', 'arterial-road', ['t009', 'grade-separated', 'underpass'], buildT009GradeSeparatedOverlap),
  scenario('de-t010-bridge-ramp-vertical-crest', 'T010 bridge ramp with vertical crest', 'ramp', ['t010', 'elevation', 'crest'], buildT010BridgeRampVerticalCrest),
  scenario('de-t021-lane-section-boundary-inside-curve', 'T021 lane section boundary inside curve', 'country-lane', ['t021', 'lane-section', 'curve', 'lane-add'], buildT021LaneSectionBoundaryInsideCurve),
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

function buildT002LongSCurve(): RoadNetwork {
  const geometry = buildContinuousReference([
    { kind: 'line', length: 30 },
    { kind: 'spiral', length: 42, curvatureStart: 0, curvatureEnd: 1 / 150 },
    { kind: 'arc', length: 44, curvature: 1 / 150 },
    { kind: 'spiral', length: 42, curvatureStart: 1 / 150, curvatureEnd: 0 },
    { kind: 'line', length: 28 },
    { kind: 'spiral', length: 46, curvatureStart: 0, curvatureEnd: -1 / 135 },
    { kind: 'arc', length: 48, curvature: -1 / 135 },
    { kind: 'spiral', length: 46, curvatureStart: -1 / 135, curvatureEnd: 0 },
    { kind: 'line', length: 36 },
  ])

  return oneRoadNetwork('de-t002-long-s-curve-rural-road', geometry, ruralLanes(3.25), {
    superelevation: [
      ...smoothBankTransition(0, 0, 0),
      ...smoothBankTransition(30, 0, -0.045, 42),
      ...constantBank(72, -0.045),
      ...smoothBankTransition(116, -0.045, 0, 42),
      ...constantBank(158, 0),
      ...smoothBankTransition(186, 0, 0.05, 46),
      ...constantBank(232, 0.05),
      ...smoothBankTransition(280, 0.05, 0, 46),
      ...constantBank(326, 0),
    ],
  })
}

function buildT004CompoundCurveWidthChange(): RoadNetwork {
  const geometry = buildContinuousReference([
    { kind: 'line', length: 24 },
    { kind: 'arc', length: 62, curvature: 1 / 115 },
    { kind: 'arc', length: 52, curvature: 1 / 70 },
    { kind: 'line', length: 36 },
  ])
  const roadLength = referenceLineLength({ geometry })
  const lanes = ruralLanesWithWidth(smoothLaneWidth(3.25, 3.5, roadLength))

  return oneRoadNetwork('de-t004-compound-curve-width-change', geometry, lanes, {
    markings: [
      { id: 'compound-width-change-arrow', kind: 'arrow', arrow: 'straight', sStart: 125, sEnd: 129, tOffset: -1.75 },
    ],
  })
}

function buildT005ReverseCurveCenterIsland(): RoadNetwork {
  const geometry = buildContinuousReference([
    { kind: 'line', length: 22 },
    { kind: 'spiral', length: 28, curvatureStart: 0, curvatureEnd: -1 / 80 },
    { kind: 'arc', length: 42, curvature: -1 / 80 },
    { kind: 'spiral', length: 28, curvatureStart: -1 / 80, curvatureEnd: 0 },
    { kind: 'spiral', length: 28, curvatureStart: 0, curvatureEnd: 1 / 90 },
    { kind: 'arc', length: 42, curvature: 1 / 90 },
    { kind: 'spiral', length: 28, curvatureStart: 1 / 90, curvatureEnd: 0 },
    { kind: 'line', length: 22 },
  ])

  return oneRoadNetwork('de-t005-reverse-curve-center-island', geometry, ruralLanes(3.1), {
    objects: [
      { id: 'raised-center-island', kind: 'island', s: 104, t: 0, length: 18, width: 1.7, height: 0.12 },
    ],
    markings: [
      { id: 'painted-median-before-island', kind: 'hatched-area', sStart: 72, sEnd: 96, tOffset: 0, tStart: -0.9, tEnd: 0.9 },
      { id: 'painted-median-after-island', kind: 'hatched-area', sStart: 112, sEnd: 136, tOffset: 0, tStart: -0.9, tEnd: 0.9 },
    ],
  })
}

function buildT006ShortLinkBetweenJunctions(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t006-short-link-between-junctions', name: 'T006 very short road segment between two junctions' })
  network = addRoad(network, {
    id: 'west-arm',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, 30)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: simpleTwoWayLanes(3) }],
  })
  network = addRoad(network, {
    id: 'short-link',
    referenceLine: { geometry: [makeLineSegment(0, 30, 0, 0, 8)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: simpleTwoWayLanes(3) }],
  })
  network = addRoad(network, {
    id: 'east-arm',
    referenceLine: { geometry: [makeLineSegment(0, 38, 0, 0, 30)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: simpleTwoWayLanes(3) }],
  })
  network = createJunction(network, {
    id: 'west-terminal',
    kind: 'direct',
    connections: [
      { id: 'west-to-link-eastbound', incomingRoadId: 'west-arm', connectingRoadId: 'short-link', contactPoint: 'start', incomingS: 30, connectingS: 0, laneLinks: [{ from: -1, to: -1 }] },
      { id: 'link-to-west-westbound', incomingRoadId: 'short-link', connectingRoadId: 'west-arm', contactPoint: 'end', incomingS: 0, connectingS: 30, laneLinks: [{ from: 1, to: 1 }] },
    ],
  })
  network = createJunction(network, {
    id: 'east-terminal',
    kind: 'direct',
    connections: [
      { id: 'link-to-east-eastbound', incomingRoadId: 'short-link', connectingRoadId: 'east-arm', contactPoint: 'start', incomingS: 8, connectingS: 0, laneLinks: [{ from: -1, to: -1 }] },
      { id: 'east-to-link-westbound', incomingRoadId: 'east-arm', connectingRoadId: 'short-link', contactPoint: 'end', incomingS: 0, connectingS: 8, laneLinks: [{ from: 1, to: 1 }] },
    ],
  })
  return network
}

function buildT007CleanedZeroLengthArtifact(): RoadNetwork {
  return oneRoadNetwork(
    'de-t007-cleaned-zero-length-artifact',
    [makeLineSegment(0, 0, 0, 0, 24)],
    applyLaneMarkingProfile([
      createLane(0, 'center'),
      createLane(1, 'driving', 3),
      createLane(-1, 'driving', 3),
    ], { center: 'broken', edges: true }),
    {
      objects: [
        { id: 'cleanup-marker', kind: 'traffic-sign', s: 12, t: 3.6 },
      ],
    },
  )
}

function buildT008NearlyParallelRoads(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t008-nearly-parallel-roads', name: 'T008 nearly parallel roads 0.5m apart' })
  network = addRoad(network, {
    id: 'main-street',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, 90)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: simpleTwoWayLanes(2.8) }],
  })
  network = addRoad(network, {
    id: 'service-road',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0.5, 0, 90)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: applyLaneMarkingProfile([
      createLane(0, 'center'),
      createLane(-1, 'restricted', 1.2),
    ], { edges: true }) }],
    objects: [
      { id: 'service-bollards', kind: 'bollard', s: 8, t: 0.8, repeat: { count: 12, spacing: 6 } },
    ],
  })
  return network
}

function buildT009GradeSeparatedOverlap(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t009-grade-separated-overlap', name: 'T009 overlapping reference lines at different z-levels' })
  network = addRoad(network, {
    id: 'underpass',
    referenceLine: { geometry: [makeLineSegment(0, -60, 0, 0, 120)] },
    elevation: constantElevation(0, -5.5),
    laneSections: [{ id: 'section-0', s: 0, lanes: ruralLanes(3.25) }],
  })
  network = addRoad(network, {
    id: 'arterial-bridge',
    referenceLine: { geometry: [makeLineSegment(0, 0, -45, Math.PI / 2, 90)] },
    elevation: constantElevation(0, 0),
    laneSections: [{ id: 'section-0', s: 0, lanes: ruralLanes(3.5) }],
    objects: [
      { id: 'bridge-rail-left', kind: 'guard-rail', s: 4, t: 4.25, length: 82, width: 0.3 },
      { id: 'bridge-rail-right', kind: 'guard-rail', s: 4, t: -4.25, length: 82, width: 0.3 },
    ],
  })
  return network
}

function buildT010BridgeRampVerticalCrest(): RoadNetwork {
  const geometry = buildContinuousReference([
    { kind: 'line', length: 160 },
  ])

  return oneRoadNetwork('de-t010-bridge-ramp-vertical-crest', geometry, ruralLanes(3.25), {
    elevation: [
      ...smoothElevationTransition(0, 0, 6, 50),
      ...constantElevation(50, 6),
      ...smoothElevationTransition(90, 6, 0, 50),
      ...constantElevation(140, 0),
    ],
    markings: [
      { id: 'crest-warning-arrow', kind: 'arrow', arrow: 'straight', sStart: 72, sEnd: 76, tOffset: -1.7 },
    ],
  })
}

function buildT021LaneSectionBoundaryInsideCurve(): RoadNetwork {
  const geometry = buildContinuousReference([
    { kind: 'line', length: 22 },
    { kind: 'arc', length: 108, curvature: 1 / 95 },
    { kind: 'line', length: 38 },
  ])
  const firstSection = ruralLanes(3.25)
  const widenedSection = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(-1, 'driving', 3.25),
    { ...createLane(-2, 'driving', 3.25), widths: smoothstepWidths(3.25, 32, 'up') },
  ], { center: 'broken', dividers: true, edges: true })

  let network = createRoadNetwork({ id: 'de-t021-lane-section-boundary-inside-curve', name: 'T021 lane section boundary inside curve' })
  network = addRoad(network, {
    id: 'road-0',
    referenceLine: { geometry },
    laneSections: [
      { id: 'one-lane-per-direction', s: 0, lanes: firstSection },
      { id: 'added-lane-inside-curve', s: 72, lanes: widenedSection },
    ],
    markings: [
      { id: 'lane-add-merge-arrow', kind: 'arrow', arrow: 'straight-right', sStart: 112, sEnd: 116, tOffset: -5 },
    ],
  })
  return network
}

type ReferencePart =
  | { kind: 'line'; length: number }
  | { kind: 'arc'; length: number; curvature: number }
  | { kind: 'spiral'; length: number; curvatureStart: number; curvatureEnd: number }

function buildContinuousReference(parts: ReferencePart[]): GeometrySegment[] {
  const geometry: GeometrySegment[] = []
  for (const part of parts) {
    const s = referenceLineLength({ geometry })
    const pose = endPose(geometry)
    if (part.kind === 'line') {
      geometry.push(makeLineSegment(s, pose.x, pose.y, pose.heading, part.length))
    } else if (part.kind === 'arc') {
      geometry.push(makeArcSegment(s, pose.x, pose.y, pose.heading, part.length, part.curvature))
    } else {
      geometry.push(makeSpiralSegment(s, pose, part.length, part.curvatureStart, part.curvatureEnd))
    }
  }
  return geometry
}

function endPose(geometry: GeometrySegment[]): Pose2 {
  if (geometry.length === 0) return { x: 0, y: 0, heading: 0, curvature: 0 }
  return evaluateReferenceLine({ geometry }, referenceLineLength({ geometry }))
}

function makeSpiralSegment(
  s: number,
  pose: Pose2,
  length: number,
  curvatureStart: number,
  curvatureEnd: number,
): SpiralSegment {
  return {
    kind: 'spiral',
    s,
    x: pose.x,
    y: pose.y,
    heading: pose.heading,
    length,
    curvatureStart,
    curvatureEnd,
  }
}

function oneRoadNetwork(
  id: string,
  geometry: GeometrySegment[],
  lanes: Lane[],
  extras: Pick<Parameters<typeof addRoad>[1], 'elevation' | 'markings' | 'objects' | 'superelevation'> = {},
): RoadNetwork {
  let network = createRoadNetwork({ id, name: id })
  network = addRoad(network, {
    id: 'road-0',
    referenceLine: { geometry },
    laneSections: [{ id: 'section-0', s: 0, lanes }],
    ...extras,
  })
  return network
}

function ruralLanes(width: number): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', width),
    createLane(2, 'shoulder', 0.75),
    createLane(-1, 'driving', width),
    createLane(-2, 'shoulder', 0.75),
  ], { center: 'broken', dividers: true, edges: true })
}

function ruralLanesWithWidth(widths: LaneWidth[]): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'driving', 3.25), widths },
    createLane(2, 'shoulder', 0.75),
    { ...createLane(-1, 'driving', 3.25), widths },
    createLane(-2, 'shoulder', 0.75),
  ], { center: 'broken', dividers: true, edges: true })
}

function simpleTwoWayLanes(width: number): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', width),
    createLane(-1, 'driving', width),
  ], { center: 'broken', edges: true })
}

function smoothLaneWidth(start: number, end: number, length: number): LaneWidth[] {
  const delta = end - start
  return [{ sOffset: 0, a: start, b: 0, c: (3 * delta) / (length * length), d: (-2 * delta) / (length * length * length) }]
}

function smoothBankTransition(s: number, start: number, end = start, length = 1): SuperelevationRecord[] {
  const delta = end - start
  return [{ s, a: start, b: 0, c: (3 * delta) / (length * length), d: (-2 * delta) / (length * length * length) }]
}

function constantBank(s: number, bank: number): SuperelevationRecord[] {
  return [{ s, a: bank, b: 0, c: 0, d: 0 }]
}

function smoothElevationTransition(s: number, start: number, end: number, length: number): ElevationRecord[] {
  const delta = end - start
  return [{ s, a: start, b: 0, c: (3 * delta) / (length * length), d: (-2 * delta) / (length * length * length) }]
}

function constantElevation(s: number, z: number): ElevationRecord[] {
  return [{ s, a: z, b: 0, c: 0, d: 0 }]
}
