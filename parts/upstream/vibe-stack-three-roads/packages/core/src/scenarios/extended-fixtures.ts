import type { Junction, Lane, LaneWidth, RoadNetwork } from '../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../authoring/network-builder.ts'
import { buildCircularRoundabout } from '../authoring/roundabout-builder.ts'
import { makeArcSegment, makeLineSegment } from '../geometry/reference-line.ts'
import { compileRoadNetwork } from '../compiler/compile-road-network.ts'
import { applyLaneMarkingProfile } from './scenario-markings.ts'
import { buildLaneDropDocument, buildLeftTurnPocketDocument } from './canonical-authoring-scenarios.ts'
import { smoothstepWidths } from './nasty-fixtures.ts'
import type { RoadScenario } from './german-road-scenarios.ts'
import { circularPolygon } from './roundabouts/shared-roundabout.ts'

/**
 * Second wave of checked catalogue cases: everything road-network carries beyond plain
 * driving lanes — walkways, tram, roundabouts, islands, parking stalls in all three
 * orientations, zebra/junction crossings, mergers, stop-line stacks and lane arrows.
 */
export const extendedFixtureScenarios: RoadScenario[] = [
  scenario('de-t001-asymmetric-lane-layout', 'T001 asymmetric lane layout', 'arterial-road', ['t001', 'asymmetric', 'parking', 'sidewalk'], buildT001AsymmetricLayout),
  scenario('de-t003-tiny-radius-bend', 'T003 tiny radius residential bend', 'living-street', ['t003', 'arc', 'sidewalk'], buildT003TinyRadiusBend),
  scenario('de-t012-lane-drop-merge-arrows', 'T012 3-to-2 lane drop with merge arrows', 'arterial-road', ['t012', 'merge', 'arrows'], buildT012LaneDrop),
  scenario('de-t013-left-turn-pocket', 'T013 left-turn pocket in median', 'arterial-road', ['t013', 'median', 'turn-pocket', 'remap'], buildT013LeftTurnPocket),
  scenario('de-t018-parking-variants', 'T018 parking bays parallel/quer/angled', 'arterial-road', ['t018', 'parking', 'stalls'], buildT018ParkingVariants),
  scenario('de-t019-center-tram', 'T019 tram lanes embedded in center', 'arterial-road', ['t019', 'tram'], buildT019CenterTram),
  scenario('de-t033-bus-stop-bay', 'T033 bus stop bay', 'arterial-road', ['t033', 'bus', 'bay', 'remap'], buildT033BusBay),
  scenario('de-t035-school-zebra', 'T035 school zone zebra with curb extensions', 'arterial-road', ['t035', 'zebra', 'curb-extension'], buildT035SchoolZebra),
  scenario('de-t037-contraflow-bike', 'T037 one-way street with contraflow bike lane', 'active-mobility', ['t037', 'one-way', 'contraflow'], buildT037ContraflowBike),
  scenario('de-t045-y-junction', 'T045 Y-junction rural split', 'junction', ['t045', 'fork'], buildT045YJunction),
  scenario('de-t061-single-lane-roundabout', 'T061 single-lane Roundabout with splitter islands', 'junction', ['t061', 'roundabout', 'island', 'zebra'], buildT061SingleLaneRoundabout),
  scenario('de-t086-two-plus-one', 'T086 Federal Road 2+1 overtaking alternation', 'federal-road', ['t086', '2plus1', 'taper', 'hatched-area'], buildT086TwoPlusOne),
  scenario('de-t095-tram-stop-island', 'T095 tram stop island in center road', 'arterial-road', ['t095', 'tram', 'platform', 'zebra'], buildT095TramStopIsland),
  scenario('de-t098-zebra-on-curve', 'T098 zebra crossing on curved road', 'active-mobility', ['t098', 'zebra', 'arc'], buildT098ZebraOnCurve),
  scenario('de-t099-multiple-stop-lines', 'T099 stacked stop lines (car, bike box, tram)', 'arterial-road', ['t099', 'stop-lines', 'bike-box'], buildT099MultipleStopLines),
  scenario('de-t100-lane-arrows', 'T100 lane arrows through complex junction approach', 'junction', ['t100', 'arrows', 'bus'], buildT100LaneArrows),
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

function straightRoad(id: string, lanes: Lane[], length: number, extras: { objects?: Parameters<typeof addRoad>[1]['objects']; markings?: Parameters<typeof addRoad>[1]['markings']; laneSections?: Parameters<typeof addRoad>[1]['laneSections'] } = {}): RoadNetwork {
  let network = createRoadNetwork({ id, name: id })
  network = addRoad(network, {
    id: 'road-0',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, length)] },
    laneSections: extras.laneSections ?? [{ id: 'section-0', s: 0, lanes }],
    objects: extras.objects,
    markings: extras.markings,
  })
  return network
}

function buildT001AsymmetricLayout(): RoadNetwork {
  return straightRoad('de-t001-asymmetric-lane-layout', applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(2, 'sidewalk', 2),
    createLane(-1, 'driving', 3.25),
    createLane(-2, 'parking', 2),
    createLane(-3, 'biking', 1.8),
    createLane(-4, 'sidewalk', 2.5),
  ], { center: 'broken', dividers: true, edges: true }), 110)
}

function buildT003TinyRadiusBend(): RoadNetwork {
  const radius = 12
  const arcLength = (radius * Math.PI) / 2
  let network = createRoadNetwork({ id: 'de-t003-tiny-radius-bend', name: 'T003 tiny radius residential bend' })
  network = addRoad(network, {
    id: 'road-0',
    referenceLine: {
      geometry: [
        makeLineSegment(0, 0, 0, 0, 20),
        makeArcSegment(20, 20, 0, 0, arcLength, 1 / radius),
        makeLineSegment(20 + arcLength, 32, 12, Math.PI / 2, 20),
      ],
    },
    laneSections: [{
      id: 'section-0',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(1, 'driving', 2.75),
        createLane(2, 'sidewalk', 2),
        createLane(-1, 'driving', 2.75),
        createLane(-2, 'sidewalk', 2),
      ], { edges: true }),
    }],
  })
  return network
}

function buildT012LaneDrop(): RoadNetwork {
  const document = buildLaneDropDocument()
  document.id = 'de-t012-lane-drop-merge-arrows'
  document.name = 'T012 3-to-2 lane drop with merge arrows'
  const result = compileRoadNetwork(document)
  if (!result.ok || !result.network) throw new Error(result.diagnostics.map((diagnostic) => diagnostic.message).join('; '))
  return result.network
}

function buildT013LeftTurnPocket(): RoadNetwork {
  const document = buildLeftTurnPocketDocument()
  document.id = 'de-t013-left-turn-pocket'
  document.name = 'T013 left-turn pocket in median'
  const result = compileRoadNetwork(document)
  if (!result.ok || !result.network) throw new Error(result.diagnostics.map((diagnostic) => diagnostic.message).join('; '))
  return result.network
}

function buildT018ParkingVariants(): RoadNetwork {
  return straightRoad('de-t018-parking-variants', applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(2, 'parking', 4.6),
    createLane(3, 'sidewalk', 2),
    createLane(-1, 'driving', 3.25),
    createLane(-2, 'parking', 2.1),
    createLane(-3, 'sidewalk', 2),
  ], { center: 'broken', dividers: true, edges: false }), 120, {
    objects: [
      {
        id: 'parallel-bays',
        kind: 'parking-space',
        s: 8,
        t: -4.3,
        length: 5.5,
        width: 2,
        orientation: 'parallel',
        repeat: { count: 10, spacing: 6 },
      },
      {
        id: 'perpendicular-bays',
        kind: 'parking-space',
        s: 8,
        t: 5.55,
        length: 4.5,
        width: 2.3,
        orientation: 'perpendicular',
        repeat: { count: 14, spacing: 2.4 },
      },
      {
        id: 'angled-bays',
        kind: 'parking-space',
        s: 62,
        t: 5.55,
        length: 4.8,
        width: 2.3,
        orientation: 'angled',
        angle: Math.PI / 4,
        repeat: { count: 14, spacing: 2.3 / Math.cos(Math.PI / 4) },
      },
    ],
  })
}

const CENTER_TRAM_LANES = (): Lane[] => applyLaneMarkingProfile([
  createLane(0, 'center'),
  createLane(1, 'tram', 3),
  createLane(2, 'driving', 3.25),
  createLane(3, 'sidewalk', 2.2),
  createLane(-1, 'tram', 3),
  createLane(-2, 'driving', 3.25),
  createLane(-3, 'sidewalk', 2.2),
], { dividers: true, edges: false })

function buildT019CenterTram(): RoadNetwork {
  return straightRoad('de-t019-center-tram', CENTER_TRAM_LANES(), 140)
}

function buildT033BusBay(): RoadNetwork {
  const base: Lane[] = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(2, 'sidewalk', 2.2),
    createLane(-1, 'driving', 3.25),
    createLane(-2, 'sidewalk', 2.2),
  ], { center: 'broken', edges: false })
  const bay: Lane[] = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(2, 'sidewalk', 2.2),
    createLane(-1, 'driving', 3.25),
    {
      ...createLane(-2, 'stop', 3),
      widths: [
        ...smoothstepWidths(3, 15, 'up'),
        ...smoothstepWidths(3, 15, 'down').map((width: LaneWidth) => ({ ...width, sOffset: width.sOffset + 45 })),
      ],
    },
    createLane(-3, 'sidewalk', 2.2),
  ], { center: 'broken', edges: false })
  return straightRoad('de-t033-bus-stop-bay', base, 140, {
    laneSections: [
      { id: 'before-bay', s: 0, lanes: base },
      { id: 'bay', s: 40, lanes: bay },
      { id: 'after-bay', s: 100, lanes: base },
    ],
    markings: [
      { id: 'bay-boundary', kind: 'solid', sStart: 55, sEnd: 85, tOffset: -3.25, width: 0.12 },
    ],
  })
}

function buildT035SchoolZebra(): RoadNetwork {
  const bulge = (base: number, peak: number): LaneWidth[] => {
    const delta = peak - base
    const ramp = 8
    const c = (3 * delta) / (ramp * ramp)
    const d = (-2 * delta) / (ramp * ramp * ramp)
    return [
      { sOffset: 0, a: base, b: 0, c: 0, d: 0 },
      { sOffset: 40, a: base, b: 0, c, d },
      { sOffset: 48, a: peak, b: 0, c: 0, d: 0 },
      { sOffset: 52, a: peak, b: 0, c: -c, d: -d },
      { sOffset: 60, a: base, b: 0, c: 0, d: 0 },
    ]
  }
  return straightRoad('de-t035-school-zebra', applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3),
    { ...createLane(2, 'sidewalk', 2.2), widths: bulge(2.2, 3.4) },
    createLane(-1, 'driving', 3),
    { ...createLane(-2, 'sidewalk', 2.2), widths: bulge(2.2, 3.4) },
  ], { edges: true }), 100, {
    markings: [
      { id: 'school-zebra', kind: 'zebra', sStart: 47, sEnd: 51, tOffset: 0, tStart: -3, tEnd: 3 },
      { id: 'zebra-wait-north', kind: 'yield-line', sStart: 45.5, sEnd: 45.5, tOffset: -1.5, tStart: -3, tEnd: 0 },
      { id: 'zebra-wait-south', kind: 'yield-line', sStart: 52.5, sEnd: 52.5, tOffset: 1.5, tStart: 0, tEnd: 3 },
    ],
  })
}

function buildT037ContraflowBike(): RoadNetwork {
  return straightRoad('de-t037-contraflow-bike', applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'biking', 1.6), direction: 'standard' },
    createLane(2, 'sidewalk', 2),
    { ...createLane(-1, 'driving', 3), direction: 'standard' },
    createLane(-2, 'parking', 2),
    createLane(-3, 'sidewalk', 2),
  ], { center: 'broken', dividers: true, edges: false }), 100)
}

function buildT045YJunction(): RoadNetwork {
  const branchAngle = 0.35
  let network = createRoadNetwork({ id: 'de-t045-y-junction', name: 'T045 Y-junction rural split' })
  const twoWay = (width: number): Lane[] => applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', width),
    createLane(-1, 'driving', width),
  ], { center: 'broken', edges: true })
  network = addRoad(network, {
    id: 'stem',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, 80)] },
    laneSections: [{ id: 'stem-section', s: 0, lanes: twoWay(3.5) }],
  })
  network = addRoad(network, {
    id: 'branch-north',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, 86, 2.2, branchAngle, 70)] },
    laneSections: [{ id: 'branch-north-section', s: 0, lanes: twoWay(3.25) }],
  })
  network = addRoad(network, {
    id: 'branch-south',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, 86, -2.2, -branchAngle, 70)] },
    laneSections: [{ id: 'branch-south-section', s: 0, lanes: twoWay(3.25) }],
  })
  const link = (id: string, incoming: string, connecting: string, links: Array<{ from: number; to: number }>, incomingS: number, connectingS: number): Junction['connections'][number] => ({
    id,
    incomingRoadId: incoming,
    connectingRoadId: connecting,
    incomingS,
    connectingS,
    incomingContactPoint: incomingS === 0 ? 'start' : 'end',
    contactPoint: connectingS === 0 ? 'start' : 'end',
    laneLinks: links,
  })
  return createJunction(network, {
    id: 'junction-0',
    kind: 'common',
    connections: [
      link('stem-to-north', 'stem', 'branch-north', [{ from: -1, to: -1 }], 80, 0),
      link('stem-to-south', 'stem', 'branch-south', [{ from: -1, to: -1 }], 80, 0),
      link('north-to-stem', 'branch-north', 'stem', [{ from: 1, to: 1 }], 0, 80),
      link('south-to-stem', 'branch-south', 'stem', [{ from: 1, to: 1 }], 0, 80),
    ],
    conflictZones: [{
      id: 'fork-zone',
      roadIds: ['stem', 'branch-north', 'branch-south'],
      polygon: [
        { x: 79, y: -4 },
        { x: 88, y: -5.5 },
        { x: 88, y: 5.5 },
        { x: 79, y: 4 },
      ],
    }],
  })
}

function buildT061SingleLaneRoundabout(): RoadNetwork {
  const innerRadius = 9
  const laneWidth = 5.5
  const armLength = 28
  const armNames = ['e', 'n', 'w', 's']
  const armLanes = () => applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(-1, 'driving', 3.25),
  ], { edges: true })
  return buildCircularRoundabout(
    createRoadNetwork({ id: 'de-t061-single-lane-roundabout', name: 'T061 single-lane Roundabout' }),
    {
      id: 'junction-0',
      center: { x: 0, y: 0 },
      innerRadius,
      circulationLanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(-1, 'driving', laneWidth),
      ], { edges: true }),
      ringObjects: [{
        id: 'central-island',
        kind: 'island',
        s: 0,
        t: 0,
        height: 0.14,
        polygon: circularPolygon(0, 0, 8.2, 48),
      }],
      arms: armNames.map((name, index) => ({
        id: `arm-${name}`,
        outwardHeading: index * Math.PI / 2,
        length: armLength,
        portalRadius: 23,
        lanes: armLanes(),
        entryLaneLinks: [{ from: -1, to: -1 }],
        exitLaneLinks: [{ from: -1, to: 1 }],
        objects: [{
          id: `splitter-${name}`,
          kind: 'island',
          s: armLength - 6,
          t: 0,
          length: 9,
          width: 1.4,
          height: 0.1,
        }],
        markings: [{
          id: `zebra-${name}`,
          kind: 'zebra',
          sStart: armLength - 14,
          sEnd: armLength - 11,
          tOffset: 0,
          tStart: -3.25,
          tEnd: 3.25,
        }],
      })),
    },
  ).network
}

function buildT086TwoPlusOne(): RoadNetwork {
  const taper = 25
  const southDouble: Lane[] = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.5),
    createLane(-1, 'driving', 3.5),
    createLane(-2, 'driving', 3.25),
  ], { center: 'solid', dividers: true, edges: true })
  const transition: Lane[] = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.5),
    createLane(-1, 'driving', 3.5),
    { ...createLane(-2, 'driving', 3.25), widths: smoothstepWidths(3.25, taper, 'down') },
  ], { center: 'solid', dividers: true, edges: true })
  // The fresh passing lane opens between the centreline and the through lane, so the
  // opposing through lane is renumbered +1 -> +2 across the boundary.
  const northDouble: Lane[] = applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'driving', 3.25), widths: smoothstepWidths(3.25, taper, 'up') },
    createLane(2, 'driving', 3.5),
    createLane(-1, 'driving', 3.5),
  ], { center: 'solid', dividers: true, edges: true })
  return straightRoad('de-t086-two-plus-one', southDouble, 320, {
    laneSections: [
      { id: 'south-double', s: 0, lanes: southDouble },
      { id: 'transition', s: 130, lanes: transition },
      { id: 'north-double', s: 155, lanes: northDouble },
    ],
    markings: [
      { id: 'handover-hatched-area', kind: 'hatched-area', sStart: 132, sEnd: 152, tOffset: -1.2, tStart: -2.4, tEnd: 0 },
      { id: 'south-merge-arrow', kind: 'arrow', arrow: 'merge-left', sStart: 120, sEnd: 124, tOffset: -5.2 },
    ],
  })
}

function buildT095TramStopIsland(): RoadNetwork {
  return straightRoad('de-t095-tram-stop-island', CENTER_TRAM_LANES(), 140, {
    objects: [
      { id: 'platform-north', kind: 'platform', s: 60, t: 3.1, length: 28, width: 2, height: 0.25 },
      { id: 'platform-south', kind: 'platform', s: 80, t: -3.1, length: 28, width: 2, height: 0.25 },
    ],
    markings: [
      { id: 'platform-north-crossing', kind: 'zebra', sStart: 76, sEnd: 79, tOffset: 4.7, tStart: 4.1, tEnd: 7.45 },
      { id: 'platform-south-crossing', kind: 'zebra', sStart: 61, sEnd: 64, tOffset: -4.7, tStart: -7.45, tEnd: -4.1 },
    ],
  })
}

function buildT098ZebraOnCurve(): RoadNetwork {
  const radius = 60
  let network = createRoadNetwork({ id: 'de-t098-zebra-on-curve', name: 'T098 zebra crossing on curved road' })
  network = addRoad(network, {
    id: 'road-0',
    referenceLine: { geometry: [makeArcSegment(0, 0, 0, 0, 80, 1 / radius)] },
    laneSections: [{
      id: 'section-0',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(1, 'driving', 3.25),
        createLane(2, 'sidewalk', 2),
        createLane(-1, 'driving', 3.25),
        createLane(-2, 'sidewalk', 2),
      ], { center: 'broken', edges: true }),
    }],
    markings: [
      { id: 'curve-zebra', kind: 'zebra', sStart: 40, sEnd: 44, tOffset: 0, tStart: -3.25, tEnd: 3.25 },
    ],
  })
  return network
}

function buildT099MultipleStopLines(): RoadNetwork {
  return straightRoad('de-t099-multiple-stop-lines', applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'tram', 3),
    createLane(2, 'driving', 3.25),
    createLane(-1, 'tram', 3),
    createLane(-2, 'driving', 3.25),
    createLane(-3, 'biking', 1.8),
    createLane(-4, 'sidewalk', 2.2),
  ], { dividers: true, edges: false }), 110, {
    markings: [
      { id: 'car-stop-line', kind: 'stop-line', sStart: 86, sEnd: 86.5, tOffset: -4.5, tStart: -6.25, tEnd: -3 },
      { id: 'bike-advanced-stop-line', kind: 'stop-line', sStart: 91, sEnd: 91.5, tOffset: -7, tStart: -8.05, tEnd: -6.25, width: 0.3 },
      { id: 'bike-box-side', kind: 'crossing', sStart: 86.5, sEnd: 91, tOffset: -7.15, tStart: -8.05, tEnd: -6.25 },
      { id: 'tram-signal-line', kind: 'yield-line', sStart: 82, sEnd: 82.5, tOffset: -1.5, tStart: -3, tEnd: 0 },
    ],
  })
}

function buildT100LaneArrows(): RoadNetwork {
  return straightRoad('de-t100-lane-arrows', applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', 3.25),
    createLane(-2, 'driving', 3.25),
    { ...createLane(-3, 'bus', 3.25), access: ['bus', 'bicycle'] },
  ], { dividers: true, edges: true }), 120, {
    markings: [
      { id: 'arrow-straight-left-a', kind: 'arrow', arrow: 'straight-left', sStart: 90, sEnd: 94, tOffset: -1.625 },
      { id: 'arrow-straight-left-b', kind: 'arrow', arrow: 'straight-left', sStart: 106, sEnd: 110, tOffset: -1.625 },
      { id: 'arrow-straight-a', kind: 'arrow', arrow: 'straight', sStart: 90, sEnd: 94, tOffset: -4.875 },
      { id: 'arrow-straight-b', kind: 'arrow', arrow: 'straight', sStart: 106, sEnd: 110, tOffset: -4.875 },
      { id: 'arrow-right-bus', kind: 'arrow', arrow: 'right', sStart: 90, sEnd: 94, tOffset: -8.125 },
      { id: 'stop-line-all', kind: 'stop-line', sStart: 114, sEnd: 114.5, tOffset: -4.875, tStart: -9.75, tEnd: 0 },
    ],
  })
}
