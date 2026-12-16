import type { Lane, LaneWidth, RoadNetwork } from '../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../authoring/network-builder.ts'
import { makeArcSegment, makeLineSegment } from '../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from './scenario-markings.ts'
import type { RoadScenario } from './german-road-scenarios.ts'

/**
 * The ten fixtures called out in ROAD-DRIVE-SYSTEM.md as the ones that expose the deepest
 * bugs first: lane insertion, arbitrary junction geometry, lane-link remapping, islands,
 * elevation, spiral roundabout topology, Motorway add/drop, weaving, separated bike
 * connectors, and sidewalk/bike-lane height behaviour.
 */
export const nastyFixtureScenarios: RoadScenario[] = [
  scenario('de-t014-right-turn-slip-lane-before-junction', 'T014 right-turn slip lane before junction', 'junction', ['t014', 'slip-lane', 'lane-split'], () =>
    buildSlipLaneCorner('de-t014-right-turn-slip-lane-before-junction', { pedestrianIsland: false })),
  scenario('de-t041-skewed-four-arm-junction', 'T041 skewed four-arm junction', 'junction', ['t041', 'skewed', 'four-arm'], buildT041SkewedFourArm),
  scenario('de-t047-asymmetric-lane-counts', 'T047 asymmetric lane counts at junction', 'junction', ['t047', 'lane-matching', 'merge'], buildT047AsymmetricLaneCounts),
  scenario('de-t048-slip-lane-pedestrian-island', 'T048 right-turn slip lane with pedestrian island', 'junction', ['t048', 'slip-lane', 'island', 'zebra'], () =>
    buildSlipLaneCorner('de-t048-slip-lane-pedestrian-island', { pedestrianIsland: true })),
  scenario('de-t058-junction-on-slope', 'T058 junction on slope', 'junction', ['t058', 'elevation', 'z-continuity'], buildT058JunctionOnSlope),
  scenario('de-t063-turbo-roundabout', 'T063 turbo roundabout', 'junction', ['t063', 'roundabout', 'turbo', 'spiral'], buildT063TurboRoundabout),
  scenario('de-t072-motorway-lane-add-drop', 'T072 Motorway 2x3 lane add/drop', 'motorway', ['t072', 'lane-add', 'lane-drop', 'taper'], buildT072MotorwayAddDrop),
  scenario('de-t077-weaving-section', 'T077 weaving section', 'ramp', ['t077', 'weaving', 'merge', 'diverge'], buildT077WeavingSection),
  scenario('de-t091-protected-cycle-corner', 'T091 protected cycle track around junction corner', 'active-mobility', ['t091', 'cycle', 'connector', 'island'], buildT091ProtectedCycleCorner),
  scenario('de-t096-sidewalk-level-bike-path', 'T096 sidewalk-level bike path', 'active-mobility', ['t096', 'level', 'height', 'curb'], buildT096SidewalkLevelBikePath),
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

/** Width records easing 0 -> target (direction 'up') or target -> 0 ('down') over rampLength. */
export function smoothstepWidths(target: number, rampLength: number, direction: 'up' | 'down', plateauLength = 0): LaneWidth[] {
  const c = (3 * target) / (rampLength * rampLength)
  const d = (-2 * target) / (rampLength * rampLength * rampLength)
  if (direction === 'up') {
    return [
      { sOffset: 0, a: 0, b: 0, c, d },
      { sOffset: rampLength, a: target, b: 0, c: 0, d: 0 },
    ]
  }
  const down: LaneWidth[] = plateauLength > 0 ? [{ sOffset: 0, a: target, b: 0, c: 0, d: 0 }] : []
  down.push({ sOffset: plateauLength, a: target, b: 0, c: -c, d: -d })
  down.push({ sOffset: plateauLength + rampLength, a: 0, b: 0, c: 0, d: 0 })
  return down
}

// ---------------------------------------------------------------------------
// T014 / T048 — right-turn slip lane peeling off before the junction; T048 adds
// the triangular pedestrian island plus zebra + refuge crossings on top.
// ---------------------------------------------------------------------------

const SLIP = {
  laneWidth: 3.25,
  mainLength: 160,
  junctionX: 80,
  exitTaperStart: 40,
  exitTaperLength: 16,
  slipDepartS: 64,
  sideRefX: 80,
  sideStartY: -6.5,
  sideLength: 60,
  slipRadius: 16,
}

function buildSlipLaneCorner(id: string, options: { pedestrianIsland: boolean }): RoadNetwork {
  const { laneWidth } = SLIP
  const slipLength = (SLIP.slipRadius * Math.PI) / 2
  const slipEndY = -laneWidth - SLIP.slipRadius
  const sideJoinS = SLIP.sideStartY - slipEndY // ref heading south: s grows as y falls

  let network = createRoadNetwork({ id, name: id })
  network = addRoad(network, {
    id: 'main-road',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, SLIP.mainLength)] },
    laneSections: [
      {
        id: 'main-approach',
        s: 0,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(1, 'driving', laneWidth),
          createLane(-1, 'driving', laneWidth),
        ], { center: 'broken', edges: true }),
      },
      {
        id: 'main-slip-split',
        s: SLIP.exitTaperStart,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(1, 'driving', laneWidth),
          createLane(-1, 'driving', laneWidth),
          { ...createLane(-2, 'exit', laneWidth), widths: smoothstepWidths(laneWidth, SLIP.exitTaperLength, 'up') },
        ], { center: 'broken', dividers: true, edges: true }),
      },
      {
        id: 'main-through',
        s: SLIP.slipDepartS,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(1, 'driving', laneWidth),
          createLane(-1, 'driving', laneWidth),
        ], { center: 'broken', edges: true }),
      },
    ],
    // Gore between the departing slip lane (arc radius 16 around (64, -19.25)) and the
    // through carriageway edge at y=-3.25; all points sit outside the slip reference arc.
    objects: options.pedestrianIsland
      ? [{
          id: 'slip-triangle-island',
          kind: 'island' as const,
          s: 73,
          t: -5.5,
          height: 0.12,
          polygon: [
            { x: 69.5, y: -3.7 },
            { x: 76.3, y: -3.7 },
            { x: 76.3, y: -8.5 },
            { x: 73, y: -5.6 },
            { x: 71, y: -4.5 },
          ],
        }]
      : undefined,
    markings: options.pedestrianIsland
      ? undefined
      : [{
          id: 'slip-gore-hatched-area',
          kind: 'hatched-area' as const,
          sStart: 70,
          sEnd: 76,
          tOffset: -3.85,
          tStart: -4.3,
          tEnd: -3.4,
        }],
  })
  network = addRoad(network, {
    id: 'side-road',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, SLIP.sideRefX, SLIP.sideStartY, -Math.PI / 2, SLIP.sideLength)] },
    laneSections: [{
      id: 'side-section',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(1, 'driving', 3),
        createLane(-1, 'driving', 3),
      ], { center: 'broken', edges: true }),
    }],
    markings: options.pedestrianIsland
      ? [{
          id: 'side-zebra',
          kind: 'zebra' as const,
          sStart: sideJoinS + 6,
          sEnd: sideJoinS + 9,
          tOffset: 0,
          tStart: -3,
          tEnd: 3,
        }]
      : undefined,
  })
  network = addRoad(network, {
    id: 'slip-connector',
    kind: 'connector',
    junctionId: 'junction-0',
    referenceLine: {
      geometry: [makeArcSegment(0, SLIP.slipDepartS, -laneWidth, 0, slipLength, -1 / SLIP.slipRadius)],
    },
    laneSections: [{
      id: 'slip-section',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(-1, 'exit', laneWidth),
      ], { edges: true }),
    }],
    markings: options.pedestrianIsland
      ? [{
          id: 'slip-zebra',
          kind: 'zebra' as const,
          sStart: slipLength * 0.55,
          sEnd: slipLength * 0.55 + 3,
          tOffset: -laneWidth / 2,
          tStart: -laneWidth,
          tEnd: 0,
        }]
      : undefined,
  })
  return createJunction(network, {
    id: 'junction-0',
    kind: 'common',
    connections: [
      {
        id: 'slip-from-main',
        incomingRoadId: 'main-road',
        connectingRoadId: 'slip-connector',
        incomingS: SLIP.slipDepartS,
        connectingS: 0,
        contactPoint: 'start',
        laneLinks: [{ from: -2, to: -1 }],
      },
      {
        id: 'slip-to-side',
        incomingRoadId: 'slip-connector',
        connectingRoadId: 'side-road',
        incomingS: slipLength,
        connectingS: sideJoinS,
        incomingContactPoint: 'end',
        contactPoint: 'start',
        laneLinks: [{ from: -1, to: -1 }],
      },
      {
        id: 'side-to-main',
        incomingRoadId: 'side-road',
        connectingRoadId: 'main-road',
        incomingS: 0,
        connectingS: SLIP.junctionX,
        incomingContactPoint: 'start',
        contactPoint: 'start',
        laneLinks: [{ from: 1, to: -1 }],
      },
    ],
    conflictZones: [{
      id: 'slip-yield-conflict',
      roadIds: ['slip-connector', 'side-road'],
      polygon: [
        { x: 75, y: -16 },
        { x: 83.5, y: -16 },
        { x: 83.5, y: -24 },
        { x: 75, y: -24 },
      ],
      priorityRoadId: 'side-road',
    }],
  })
}

// ---------------------------------------------------------------------------
// T041 — skewed four-arm junction: arms at non-orthogonal azimuths stop at the
// junction border; every movement is an explicit junction connection.
// ---------------------------------------------------------------------------

export const T041_ARM_AZIMUTHS_DEG = [15, 80, 200, 275]
const T041_CORE_RADIUS = 11
const T041_ARM_LENGTH = 70

function buildT041SkewedFourArm(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t041-skewed-four-arm-junction', name: 'T041 skewed four-arm junction' })
  const armIds = T041_ARM_AZIMUTHS_DEG.map((_, index) => `arm-${index}`)
  T041_ARM_AZIMUTHS_DEG.forEach((azimuthDeg, index) => {
    const azimuth = (azimuthDeg * Math.PI) / 180
    const startDistance = T041_CORE_RADIUS + T041_ARM_LENGTH
    // Reference line points inward: s grows toward the junction, incoming traffic on -1.
    network = addRoad(network, {
      id: armIds[index],
      junctionId: 'junction-0',
      referenceLine: {
        geometry: [makeLineSegment(
          0,
          Math.cos(azimuth) * startDistance,
          Math.sin(azimuth) * startDistance,
          azimuth + Math.PI,
          T041_ARM_LENGTH,
        )],
      },
      laneSections: [{
        id: `arm-${index}-section`,
        s: 0,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(1, 'driving', 3.15),
          createLane(-1, 'driving', 3.15),
        ], { center: 'broken', edges: true }),
      }],
    })
  })
  const connections = armIds.flatMap((fromArm, fromIndex) =>
    armIds
      .map((toArm, toIndex) => ({ toArm, toIndex }))
      .filter(({ toIndex }) => toIndex !== fromIndex)
      .map(({ toArm, toIndex }) => ({
        id: `${fromArm}-to-${toArm}`,
        incomingRoadId: fromArm,
        connectingRoadId: toArm,
        incomingS: T041_ARM_LENGTH,
        connectingS: T041_ARM_LENGTH,
        incomingContactPoint: 'end' as const,
        contactPoint: 'end' as const,
        laneLinks: [{ from: -1, to: 1 }],
      })),
  )
  const corePolygon = Array.from({ length: 8 }, (_, index) => {
    const angle = (index / 8) * Math.PI * 2
    return { x: Math.cos(angle) * T041_CORE_RADIUS, y: Math.sin(angle) * T041_CORE_RADIUS }
  })
  return createJunction(network, {
    id: 'junction-0',
    kind: 'common',
    connections,
    conflictZones: [{
      id: 'skewed-junction-core',
      roadIds: armIds,
      polygon: corePolygon,
    }],
  })
}

// ---------------------------------------------------------------------------
// T047 — three incoming lanes meet two outgoing lanes; outermost lane merges.
// ---------------------------------------------------------------------------

function buildT047AsymmetricLaneCounts(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t047-asymmetric-lane-counts', name: 'T047 asymmetric lane counts at junction' })
  network = addRoad(network, {
    id: 'approach',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, 100)] },
    laneSections: [{
      id: 'approach-section',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(-1, 'driving', 3.25),
        createLane(-2, 'driving', 3.25),
        createLane(-3, 'driving', 3.25),
      ], { dividers: true, edges: true }),
    }],
    markings: [
      { id: 'merge-arrow-1', kind: 'arrow', arrow: 'merge-left', sStart: 70, sEnd: 74, tOffset: -8.125 },
      { id: 'merge-arrow-2', kind: 'arrow', arrow: 'merge-left', sStart: 88, sEnd: 92, tOffset: -8.125 },
      { id: 'straight-arrow-1', kind: 'arrow', arrow: 'straight', sStart: 88, sEnd: 92, tOffset: -1.625 },
      { id: 'straight-arrow-2', kind: 'arrow', arrow: 'straight', sStart: 88, sEnd: 92, tOffset: -4.875 },
    ],
  })
  network = addRoad(network, {
    id: 'departure',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, 114, 0, 0, 100)] },
    laneSections: [{
      id: 'departure-section',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(-1, 'driving', 3.5),
        createLane(-2, 'driving', 3.5),
      ], { dividers: true, edges: true }),
    }],
  })
  return createJunction(network, {
    id: 'junction-0',
    kind: 'common',
    connections: [{
      id: 'approach-to-departure',
      incomingRoadId: 'approach',
      connectingRoadId: 'departure',
      incomingS: 100,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [
        { from: -1, to: -1 },
        { from: -2, to: -2 },
        { from: -3, to: -2 },
      ],
    }],
    conflictZones: [{
      id: 'merge-zone',
      roadIds: ['approach', 'departure'],
      polygon: [
        { x: 100, y: -4.8 },
        { x: 114, y: -4.8 },
        { x: 114, y: -7.2 },
        { x: 100, y: -10 },
      ],
      priorityRoadId: 'approach',
    }],
  })
}

// ---------------------------------------------------------------------------
// T058 — T-junction on a slope: the main road climbs at 3%, the side road falls
// away at 4%; both meet at identical z at the junction contact point.
// ---------------------------------------------------------------------------

export const T058 = {
  mainBaseZ: 100,
  mainGrade: 0.03,
  sideGrade: -0.04,
  junctionS: 60,
}

function buildT058JunctionOnSlope(): RoadNetwork {
  const junctionZ = T058.mainBaseZ + T058.mainGrade * T058.junctionS
  let network = createRoadNetwork({ id: 'de-t058-junction-on-slope', name: 'T058 junction on slope' })
  network = addRoad(network, {
    id: 'main-road',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, 120)] },
    elevation: [{ s: 0, a: T058.mainBaseZ, b: T058.mainGrade, c: 0, d: 0 }],
    laneSections: [{
      id: 'main-section',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(1, 'driving', 3.25),
        createLane(-1, 'driving', 3.25),
      ], { center: 'broken', edges: true }),
    }],
  })
  network = addRoad(network, {
    id: 'side-road',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, T058.junctionS, -6.5, -Math.PI / 2, 50)] },
    elevation: [{ s: 0, a: junctionZ, b: T058.sideGrade, c: 0, d: 0 }],
    laneSections: [{
      id: 'side-section',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(1, 'driving', 3),
        createLane(-1, 'driving', 3),
      ], { center: 'broken', edges: true }),
    }],
  })
  return createJunction(network, {
    id: 'junction-0',
    kind: 'common',
    connections: [{
      id: 'side-to-main',
      incomingRoadId: 'side-road',
      connectingRoadId: 'main-road',
      incomingS: 0,
      connectingS: T058.junctionS,
      incomingContactPoint: 'start',
      contactPoint: 'start',
      laneLinks: [{ from: 1, to: 1 }, { from: -1, to: -1 }],
    }],
    conflictZones: [{
      id: 'slope-conflict',
      roadIds: ['main-road', 'side-road'],
      polygon: [
        { x: 54, y: -3.5 },
        { x: 66, y: -3.5 },
        { x: 66, y: 3.5 },
        { x: 54, y: 3.5 },
      ],
      priorityRoadId: 'main-road',
    }],
  })
}

// ---------------------------------------------------------------------------
// T063 — turbo roundabout: four circulating quadrants; at N and S the inner lane
// spirals onto the outer lane and the outer lane is forced off onto the exit arm.
// ---------------------------------------------------------------------------

export const TURBO = {
  center: { x: 0, y: 0 },
  refRadius: 13,
  laneWidth: 4,
  armInnerDistance: 23,
  armLength: 32,
}

function buildT063TurboRoundabout(): RoadNetwork {
  const { refRadius, laneWidth, armInnerDistance, armLength } = TURBO
  const quadrantLength = (refRadius * Math.PI) / 2
  let network = createRoadNetwork({ id: 'de-t063-turbo-roundabout', name: 'T063 turbo roundabout' })

  // Quadrant k spans azimuth k*90deg..(k+1)*90deg counter-clockwise, reference on the
  // inner edge, both circulating lanes on the negative (outward) side.
  for (let k = 0; k < 4; k++) {
    const startAngle = (k * Math.PI) / 2
    network = addRoad(network, {
      id: `quadrant-${k}`,
      kind: 'connector',
      junctionId: 'junction-0',
      referenceLine: {
        geometry: [makeArcSegment(
          0,
          Math.cos(startAngle) * refRadius,
          Math.sin(startAngle) * refRadius,
          startAngle + Math.PI / 2,
          quadrantLength,
          1 / refRadius,
        )],
      },
      laneSections: [{
        id: `quadrant-${k}-section`,
        s: 0,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(-1, 'driving', laneWidth),
          createLane(-2, 'driving', laneWidth),
        ], { dividers: true, edges: true }),
      }],
    })
  }

  // Arms at E(0), N(1), W(2), S(3); reference lines point inward toward the ring.
  const armNames = ['e', 'n', 'w', 's']
  for (let k = 0; k < 4; k++) {
    const azimuth = (k * Math.PI) / 2
    const startDistance = armInnerDistance + armLength
    network = addRoad(network, {
      id: `arm-${armNames[k]}`,
      junctionId: 'junction-0',
      referenceLine: {
        geometry: [makeLineSegment(
          0,
          Math.cos(azimuth) * startDistance,
          Math.sin(azimuth) * startDistance,
          azimuth + Math.PI,
          armLength,
        )],
      },
      laneSections: [{
        id: `arm-${armNames[k]}-section`,
        s: 0,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(1, 'driving', 3.5),
          createLane(-1, 'driving', 3.5),
        ], { edges: true }),
      }],
    })
  }

  // Circulating transitions. Quadrant k ends at azimuth (k+1)*90 where arm (k+1)%4 sits.
  // N (arm 1, boundary q0->q1) and S (arm 3, boundary q2->q3) are the turbo spirals:
  // the inner lane shifts outward and the outer lane must take the exit.
  const spiralBoundaries = new Set([0, 2])
  const connections: NonNullable<Parameters<typeof createJunction>[1]['connections']> = []
  for (let k = 0; k < 4; k++) {
    const next = (k + 1) % 4
    connections.push({
      id: `quadrant-${k}-to-${next}`,
      incomingRoadId: `quadrant-${k}`,
      connectingRoadId: `quadrant-${next}`,
      incomingS: quadrantLength,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: spiralBoundaries.has(k)
        ? [{ from: -1, to: -2 }]
        : [{ from: -1, to: -1 }, { from: -2, to: -2 }],
    })
    const exitArm = armNames[next]
    connections.push({
      id: `quadrant-${k}-exit-${exitArm}`,
      incomingRoadId: `quadrant-${k}`,
      connectingRoadId: `arm-${exitArm}`,
      incomingS: quadrantLength,
      connectingS: armLength,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -2, to: 1 }],
    })
    const entryArm = armNames[k]
    connections.push({
      id: `arm-${entryArm}-entry-quadrant-${k}`,
      incomingRoadId: `arm-${entryArm}`,
      connectingRoadId: `quadrant-${k}`,
      incomingS: armLength,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      // At the spiral arms the fresh inner lane is fed by the entry; elsewhere
      // entering traffic yields into the outer circulating lane.
      laneLinks: spiralBoundaries.has((k + 3) % 4) ? [{ from: -1, to: -1 }] : [{ from: -1, to: -2 }],
    })
  }

  return createJunction(network, {
    id: 'junction-0',
    kind: 'common',
    name: 'turbo roundabout',
    connections,
    conflictZones: armNames.map((name, k) => {
      const azimuth = (k * Math.PI) / 2
      return {
        id: `entry-conflict-${name}`,
        roadIds: [`arm-${name}`, `quadrant-${k}`],
        polygon: ([[-0.2, 12.5], [0.2, 12.5], [0.2, 22], [-0.2, 22]] as const).map(([deltaAngle, radius]) => ({
          x: Math.cos(azimuth + deltaAngle) * radius,
          y: Math.sin(azimuth + deltaAngle) * radius,
        })),
        priorityRoadId: `quadrant-${k}`,
      }
    }),
  })
}

// ---------------------------------------------------------------------------
// T072 — Motorway carriageway 2 -> 3 -> 2: third lane gained from an on-ramp,
// dropped at an off-ramp; hard shoulder renumbers around it.
// ---------------------------------------------------------------------------

export const T072 = {
  laneWidth: 3.75,
  addStart: 150,
  taper: 60,
  dropStart: 390,
  dropEnd: 450,
  length: 600,
}

function buildT072MotorwayAddDrop(): RoadNetwork {
  const { laneWidth, addStart, taper, dropStart, dropEnd, length } = T072
  const addedWidth = 3.5
  let network = createRoadNetwork({ id: 'de-t072-motorway-lane-add-drop', name: 'T072 Motorway 2x3 lane add/drop' })
  network = addRoad(network, {
    id: 'mainline',
    junctionId: undefined,
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, length)] },
    laneSections: [
      {
        id: 'two-lane-entry',
        s: 0,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(-1, 'driving', laneWidth),
          createLane(-2, 'driving', laneWidth),
          createLane(-3, 'shoulder', 2.5),
        ], { dividers: true, edges: true }),
      },
      {
        id: 'three-lane',
        s: addStart,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(-1, 'driving', laneWidth),
          createLane(-2, 'driving', laneWidth),
          { ...createLane(-3, 'driving', addedWidth), widths: smoothstepWidths(addedWidth, taper, 'up') },
          createLane(-4, 'shoulder', 2.5),
        ], { dividers: true, edges: true }),
      },
      {
        id: 'drop-taper',
        s: dropStart,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(-1, 'driving', laneWidth),
          createLane(-2, 'driving', laneWidth),
          { ...createLane(-3, 'driving', addedWidth), widths: smoothstepWidths(addedWidth, dropEnd - dropStart, 'down') },
          createLane(-4, 'shoulder', 2.5),
        ], { dividers: true, edges: true }),
      },
      {
        id: 'two-lane-exit',
        s: dropEnd,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(-1, 'driving', laneWidth),
          createLane(-2, 'driving', laneWidth),
          createLane(-3, 'shoulder', 2.5),
        ], { dividers: true, edges: true }),
      },
    ],
    markings: [
      { id: 'drop-merge-arrow', kind: 'arrow', arrow: 'merge-left', sStart: dropStart + 10, sEnd: dropStart + 14, tOffset: -9.2 },
    ],
  })
  network = addRoad(network, {
    id: 'on-ramp',
    kind: 'connector',
    junctionId: 'junction-on',
    referenceLine: { geometry: [makeLineSegment(0, 90, -27, Math.atan2(17.5, 60), Math.hypot(60, 17.5))] },
    laneSections: [{
      id: 'on-ramp-section',
      s: 0,
      lanes: applyLaneMarkingProfile([createLane(0, 'center'), createLane(-1, 'on-ramp', addedWidth)], { edges: true }),
    }],
  })
  network = addRoad(network, {
    id: 'off-ramp',
    kind: 'connector',
    junctionId: 'junction-off',
    referenceLine: { geometry: [makeLineSegment(0, dropStart, -9.5, -Math.atan2(18, 62), Math.hypot(62, 18))] },
    laneSections: [{
      id: 'off-ramp-section',
      s: 0,
      lanes: applyLaneMarkingProfile([createLane(0, 'center'), createLane(-1, 'off-ramp', addedWidth)], { edges: true }),
    }],
  })
  network = createJunction(network, {
    id: 'junction-on',
    kind: 'direct',
    connections: [{
      id: 'ramp-merge',
      incomingRoadId: 'on-ramp',
      connectingRoadId: 'mainline',
      incomingS: Math.hypot(60, 17.5),
      connectingS: addStart,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -3 }],
    }],
  })
  return createJunction(network, {
    id: 'junction-off',
    kind: 'direct',
    connections: [{
      id: 'ramp-diverge',
      incomingRoadId: 'mainline',
      connectingRoadId: 'off-ramp',
      incomingS: dropStart,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -3, to: -1 }],
    }],
  })
}

// ---------------------------------------------------------------------------
// T077 — weaving section: on-ramp and off-ramp share one auxiliary lane.
// ---------------------------------------------------------------------------

export const T077 = {
  laneWidth: 3.75,
  auxWidth: 3.5,
  auxStart: 100,
  taper: 40,
  auxPlateauEnd: 260,
  auxEnd: 300,
  length: 400,
}

function buildT077WeavingSection(): RoadNetwork {
  const { laneWidth, auxWidth, auxStart, taper, auxPlateauEnd, auxEnd, length } = T077
  let network = createRoadNetwork({ id: 'de-t077-weaving-section', name: 'T077 weaving section' })
  network = addRoad(network, {
    id: 'mainline',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, length)] },
    laneSections: [
      {
        id: 'pre-weave',
        s: 0,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(-1, 'driving', laneWidth),
          createLane(-2, 'driving', laneWidth),
          createLane(-3, 'shoulder', 2.5),
        ], { dividers: true, edges: true }),
      },
      {
        id: 'weave',
        s: auxStart,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(-1, 'driving', laneWidth),
          createLane(-2, 'driving', laneWidth),
          {
            ...createLane(-3, 'driving', auxWidth),
            widths: [
              ...smoothstepWidths(auxWidth, taper, 'up'),
              ...smoothstepWidths(auxWidth, auxEnd - auxPlateauEnd, 'down').map((width) => ({
                ...width,
                sOffset: width.sOffset + (auxPlateauEnd - auxStart),
              })),
            ],
          },
          createLane(-4, 'shoulder', 2.5),
        ], { dividers: true, edges: true }),
      },
      {
        id: 'post-weave',
        s: auxEnd,
        lanes: applyLaneMarkingProfile([
          createLane(0, 'center'),
          createLane(-1, 'driving', laneWidth),
          createLane(-2, 'driving', laneWidth),
          createLane(-3, 'shoulder', 2.5),
        ], { dividers: true, edges: true }),
      },
    ],
  })
  network = addRoad(network, {
    id: 'ramp-in',
    kind: 'connector',
    junctionId: 'junction-on',
    referenceLine: { geometry: [makeLineSegment(0, 42, -26, Math.atan2(16.6, 58), Math.hypot(58, 16.6))] },
    laneSections: [{
      id: 'ramp-in-section',
      s: 0,
      lanes: applyLaneMarkingProfile([createLane(0, 'center'), createLane(-1, 'on-ramp', auxWidth)], { edges: true }),
    }],
  })
  network = addRoad(network, {
    id: 'ramp-out',
    kind: 'connector',
    junctionId: 'junction-off',
    referenceLine: { geometry: [makeLineSegment(0, auxPlateauEnd, -9.4, -Math.atan2(17, 60), Math.hypot(60, 17))] },
    laneSections: [{
      id: 'ramp-out-section',
      s: 0,
      lanes: applyLaneMarkingProfile([createLane(0, 'center'), createLane(-1, 'off-ramp', auxWidth)], { edges: true }),
    }],
  })
  network = createJunction(network, {
    id: 'junction-on',
    kind: 'direct',
    connections: [{
      id: 'weave-merge',
      incomingRoadId: 'ramp-in',
      connectingRoadId: 'mainline',
      incomingS: Math.hypot(58, 16.6),
      connectingS: auxStart,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -3 }],
    }],
  })
  return createJunction(network, {
    id: 'junction-off',
    kind: 'direct',
    connections: [{
      id: 'weave-diverge',
      incomingRoadId: 'mainline',
      connectingRoadId: 'ramp-out',
      incomingS: auxPlateauEnd,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -3, to: -1 }],
    }],
  })
}

// ---------------------------------------------------------------------------
// T091 — protected cycle track: the bike connector bends around the corner on
// its own radius, separated from the car connector by a protection island.
// ---------------------------------------------------------------------------

export const T091 = {
  junctionX: 70,
  // Car connector: quarter arc from the main-road centreline (60, 0) to the side-road
  // centreline (70, -10); lanes hang on the inside of the arc (radii 6.75..10).
  carConnectorStartS: 60,
  carRadius: 10,
  // Bike connector: its own arc from the bike lane's inner edge (56.25, -3.25) to the
  // side road's bike lane inner edge at x=67; occupies radii 8.75..10.75 around
  // (56.25, -14), leaving a ~1 m protection strip outside the car lane.
  bikeConnectorStartS: 56.25,
  bikeRadius: 10.75,
  mainDrivingWidth: 3.25,
  bikeWidth: 2,
}

function buildT091ProtectedCycleCorner(): RoadNetwork {
  const { junctionX, carConnectorStartS, carRadius, bikeConnectorStartS, bikeRadius, mainDrivingWidth, bikeWidth } = T091
  const mainBikeInnerT = -mainDrivingWidth // -3.25
  const sideRefY = -7
  const sideDrivingWidth = 3
  const carConnLength = (carRadius * Math.PI) / 2
  const bikeConnLength = (bikeRadius * Math.PI) / 2

  let network = createRoadNetwork({ id: 'de-t091-protected-cycle-corner', name: 'T091 protected cycle track around junction corner' })
  const crossSection = (drivingWidth: number): Lane[] => applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', drivingWidth),
    createLane(-1, 'driving', drivingWidth),
    createLane(-2, 'biking', bikeWidth),
    createLane(-3, 'sidewalk', 2.5),
  ], { center: 'broken', dividers: true, edges: true })

  network = addRoad(network, {
    id: 'main-road',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, 120)] },
    laneSections: [{ id: 'main-section', s: 0, lanes: crossSection(mainDrivingWidth) }],
    // Protection island in the crescent between the car lane's outer edge (radius 6.75
    // around (60,-10)) and the bike track (radius 10.75 around (56.25,-14)).
    objects: [{
      id: 'corner-protection-island',
      kind: 'island',
      s: 64,
      t: -5.5,
      height: 0.1,
      polygon: [
        { x: 63.1, y: -4.63 },
        { x: 64.53, y: -5.47 },
        { x: 65.37, y: -6.9 },
        { x: 63.96, y: -6.04 },
      ],
    }],
  })
  network = addRoad(network, {
    id: 'side-road',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, junctionX, sideRefY, -Math.PI / 2, 50)] },
    laneSections: [{ id: 'side-section', s: 0, lanes: crossSection(sideDrivingWidth) }],
  })
  // Car right-turn connector: reference line on the lane's inner edge so the connector
  // lane lines up with main lane -1 at the start and side lane -1 at the end; the lane
  // width eases from the main profile to the side profile.
  network = addRoad(network, {
    id: 'car-connector',
    kind: 'connector',
    junctionId: 'junction-0',
    referenceLine: {
      geometry: [makeArcSegment(0, carConnectorStartS, 0, 0, carConnLength, -1 / carRadius)],
    },
    laneSections: [{
      id: 'car-connector-section',
      s: 0,
      lanes: [
        createLane(0, 'center'),
        {
          ...createLane(-1, 'driving', mainDrivingWidth),
          widths: [{ sOffset: 0, a: mainDrivingWidth, b: (sideDrivingWidth - mainDrivingWidth) / carConnLength, c: 0, d: 0 }],
        },
      ],
    }],
  })
  // Protected bike connector: separate arc entirely outside the car lane.
  network = addRoad(network, {
    id: 'bike-connector',
    kind: 'connector',
    junctionId: 'junction-0',
    referenceLine: {
      geometry: [makeArcSegment(0, bikeConnectorStartS, mainBikeInnerT, 0, bikeConnLength, -1 / bikeRadius)],
    },
    laneSections: [{
      id: 'bike-connector-section',
      s: 0,
      lanes: [createLane(0, 'center'), createLane(-1, 'biking', bikeWidth)],
    }],
    markings: [{
      id: 'bike-crossing',
      kind: 'crossing',
      sStart: bikeConnLength * 0.4,
      sEnd: bikeConnLength * 0.4 + bikeWidth,
      tOffset: -bikeWidth / 2,
      tStart: -bikeWidth,
      tEnd: 0,
    }],
  })

  const carEndY = 0 - carRadius
  const carSideJoinS = sideRefY - carEndY // 3
  const bikeEndY = mainBikeInnerT - bikeRadius
  const bikeSideJoinS = sideRefY - bikeEndY // 7
  return createJunction(network, {
    id: 'junction-0',
    kind: 'common',
    connections: [
      {
        id: 'main-to-car-connector',
        incomingRoadId: 'main-road',
        connectingRoadId: 'car-connector',
        incomingS: carConnectorStartS,
        connectingS: 0,
        contactPoint: 'start',
        laneLinks: [{ from: -1, to: -1 }],
      },
      {
        id: 'car-connector-to-side',
        incomingRoadId: 'car-connector',
        connectingRoadId: 'side-road',
        incomingS: carConnLength,
        connectingS: carSideJoinS,
        incomingContactPoint: 'end',
        contactPoint: 'start',
        laneLinks: [{ from: -1, to: -1 }],
      },
      {
        id: 'main-bike-to-bike-connector',
        incomingRoadId: 'main-road',
        connectingRoadId: 'bike-connector',
        incomingS: bikeConnectorStartS,
        connectingS: 0,
        contactPoint: 'start',
        laneLinks: [{ from: -2, to: -1 }],
      },
      {
        id: 'bike-connector-to-side',
        incomingRoadId: 'bike-connector',
        connectingRoadId: 'side-road',
        incomingS: bikeConnLength,
        connectingS: bikeSideJoinS,
        incomingContactPoint: 'end',
        contactPoint: 'start',
        laneLinks: [{ from: -1, to: -2 }],
      },
      {
        id: 'side-to-main',
        incomingRoadId: 'side-road',
        connectingRoadId: 'main-road',
        incomingS: 0,
        connectingS: junctionX,
        incomingContactPoint: 'start',
        contactPoint: 'start',
        laneLinks: [{ from: 1, to: -1 }],
      },
    ],
    conflictZones: [{
      id: 'corner-conflict',
      roadIds: ['car-connector', 'side-road'],
      polygon: [
        { x: 64, y: -9 },
        { x: 72, y: -9 },
        { x: 72, y: -14 },
        { x: 64, y: -14 },
      ],
      priorityRoadId: 'side-road',
    }],
  })
}

// ---------------------------------------------------------------------------
// T096 — sidewalk-level bike path behind a curb; level lanes ride 12 cm above
// the carriageway, reached through a border lane that ramps the height.
// ---------------------------------------------------------------------------

export const T096 = {
  curbHeight: 0.12,
  curbWidth: 0.25,
}

function buildT096SidewalkLevelBikePath(): RoadNetwork {
  const { curbHeight, curbWidth } = T096
  let network = createRoadNetwork({ id: 'de-t096-sidewalk-level-bike-path', name: 'T096 sidewalk-level bike path' })
  network = addRoad(network, {
    id: 'road-0',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, 90)] },
    laneSections: [{
      id: 'section-0',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(1, 'driving', 3.25),
        { ...createLane(2, 'border', curbWidth), heights: [{ sOffset: 0, inner: 0, outer: curbHeight }] },
        { ...createLane(3, 'sidewalk', 2.2), level: true, heights: [{ sOffset: 0, inner: curbHeight, outer: curbHeight }] },
        createLane(-1, 'driving', 3.25),
        { ...createLane(-2, 'border', curbWidth), heights: [{ sOffset: 0, inner: 0, outer: curbHeight }] },
        { ...createLane(-3, 'biking', 2), level: true, heights: [{ sOffset: 0, inner: curbHeight, outer: curbHeight }] },
        { ...createLane(-4, 'sidewalk', 2.2), level: true, heights: [{ sOffset: 0, inner: curbHeight, outer: curbHeight }] },
      ], { center: 'broken', dividers: true, edges: false }),
    }],
  })
  return network
}
