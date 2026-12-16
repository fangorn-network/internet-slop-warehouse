import type { Lane, RoadNetwork } from '../../model.ts'
import { createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { buildCircularRoundabout } from '../../authoring/roundabout-builder.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import { circularPolygon, createRoadScenario, standardRoundaboutArmLanes } from './shared-roundabout.ts'

export const t069DividedRoadRoundaboutScenario = createRoadScenario(
  'de-t069-roundabout-divided-road',
  'T069 roundabout on divided road',
  'junction',
  ['t069', 'roundabout', 'divided-road', 'median', 'carriageway-merge'],
  buildT069DividedRoadRoundabout,
)

function buildT069DividedRoadRoundabout(): RoadNetwork {
  const innerRadius = 9
  const laneWidth = 5.1
  const portalRadius = 24
  const northSouthArmLength = 36
  const dividedArmLength = 44
  const carriagewayOffset = 2.2
  return buildCircularRoundabout(
    createRoadNetwork({ id: 'de-t069-roundabout-divided-road', name: 'T069 roundabout on divided road' }),
    {
    id: 'junction-0',
    center: { x: 0, y: 0 },
    innerRadius,
    circulationLanes: circulatingLanes(laneWidth),
    ringObjects: [{ id: 'central-island', kind: 'island', s: 0, t: 0, height: 0.14, polygon: circularPolygon(0, 0, 8.2, 48) }],
    arms: [
      sharedArm('arm-n', Math.PI / 2, northSouthArmLength, portalRadius, 'n'),
      sharedArm('arm-s', Math.PI * 1.5, northSouthArmLength, portalRadius, 's'),
    ],
    splitArms: [
      {
        id: 'east-outbound',
        outwardHeading: 0,
        entryRoad: {
          id: 'east-inbound',
          name: 'east inbound carriageway',
          length: dividedArmLength,
          portalRadius,
          lateralOffset: carriagewayOffset,
          lanes: dividedCarriagewayLanes(),
          objects: [medianIsland('east', portalRadius, dividedArmLength)],
          markings: [inboundYield('east', dividedArmLength)],
        },
        exitRoad: {
          id: 'east-outbound',
          name: 'east outbound carriageway',
          length: dividedArmLength,
          portalRadius,
          lateralOffset: -carriagewayOffset,
          lanes: dividedCarriagewayLanes(),
        },
        entryLaneLinks: [{ from: -1, to: -1 }],
        exitLaneLinks: [{ from: -1, to: -1 }],
      },
      {
        id: 'west-outbound',
        outwardHeading: Math.PI,
        entryRoad: {
          id: 'west-inbound',
          name: 'west inbound carriageway',
          length: dividedArmLength,
          portalRadius,
          lateralOffset: carriagewayOffset,
          lanes: dividedCarriagewayLanes(),
          objects: [medianIsland('west', portalRadius, dividedArmLength)],
          markings: [inboundYield('west', dividedArmLength)],
        },
        exitRoad: {
          id: 'west-outbound',
          name: 'west outbound carriageway',
          length: dividedArmLength,
          portalRadius,
          lateralOffset: -carriagewayOffset,
          lanes: dividedCarriagewayLanes(),
        },
        entryLaneLinks: [{ from: -1, to: -1 }],
        exitLaneLinks: [{ from: -1, to: -1 }],
      },
    ],
    conflictZones: [
      {
        id: 'east-divided-merge-zone',
        roadIds: ['east-inbound', 'east-outbound', 'quadrant-0', 'quadrant-3'],
        polygon: [{ x: 9.5, y: -5.8 }, { x: 20, y: -5.8 }, { x: 22, y: 5.8 }, { x: 9.5, y: 5.8 }],
        priorityRoadId: 'quadrant-3',
      },
      {
        id: 'west-divided-merge-zone',
        roadIds: ['west-inbound', 'west-outbound', 'quadrant-1', 'quadrant-2'],
        polygon: [{ x: -20, y: -5.8 }, { x: -9.5, y: -5.8 }, { x: -9.5, y: 5.8 }, { x: -22, y: 5.8 }],
        priorityRoadId: 'quadrant-1',
      },
    ],
    },
  ).network
}

function sharedArm(id: string, outwardHeading: number, length: number, portalRadius: number, name: string) {
  return {
    id,
    outwardHeading,
    length,
    portalRadius,
    lanes: standardRoundaboutArmLanes(),
    entryLaneLinks: [{ from: -1, to: -1 }],
    exitLaneLinks: [{ from: -1, to: 1 }],
    markings: [{ id: `zebra-${name}`, kind: 'zebra' as const, sStart: length - 15, sEnd: length - 12, tOffset: 0, tStart: -3.25, tEnd: 3.25 }],
  }
}

function inboundYield(side: string, length: number) {
  return { id: `${side}-inbound-yield`, kind: 'yield-line' as const, sStart: length - 4, sEnd: length - 3.5, tOffset: -1.7, tStart: -3.4, tEnd: 0, width: 0.3 }
}

function medianIsland(side: 'east' | 'west', portalRadius: number, length: number) {
  const sign = side === 'east' ? 1 : -1
  return {
    id: `${side}-median-island`,
    kind: 'island' as const,
    s: 0,
    t: 0,
    height: 0.1,
    polygon: [
      { x: sign * portalRadius, y: -1.1 },
      { x: sign * (portalRadius + length), y: -1.55 },
      { x: sign * (portalRadius + length), y: 1.55 },
      { x: sign * portalRadius, y: 1.1 },
    ],
  }
}

function circulatingLanes(width: number): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', width),
  ], { edges: true })
}

function dividedCarriagewayLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    {
      ...createLane(-1, 'driving', 3.4),
      markings: [{ id: 'lane--1-median-solid', kind: 'solid', boundary: 'inner', width: 0.14 }],
    },
  ], { edges: true })
}
