import type { Lane, RoadNetwork } from '../../model.ts'
import { createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { buildCircularRoundabout } from '../../authoring/roundabout-builder.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import { circularPolygon, createRoadScenario, standardRoundaboutArmLanes } from './shared-roundabout.ts'

export const t068PrivateDrivewayRoundaboutScenario = createRoadScenario(
  'de-t068-roundabout-private-driveway-arm',
  'T068 roundabout with private driveway arm',
  'junction',
  ['t068', 'roundabout', 'private-driveway', 'restricted'],
  buildT068PrivateDrivewayRoundabout,
)

function buildT068PrivateDrivewayRoundabout(): RoadNetwork {
  const innerRadius = 8.5
  const laneWidth = 4.9
  const publicArmLength = 32
  const privateArmLength = 18
  const armNames = ['e', 'n', 'w', 'private']
  const armLengths = [publicArmLength, publicArmLength, publicArmLength, privateArmLength]
  const armEndDistances = [22, 22, 22, 14]
  return buildCircularRoundabout(
    createRoadNetwork({ id: 'de-t068-roundabout-private-driveway-arm', name: 'T068 roundabout with private driveway arm' }),
    {
    id: 'junction-0',
    center: { x: 0, y: 0 },
    innerRadius,
    circulationLanes: circulatingLanes(laneWidth),
    ringObjects: [{
      id: 'central-island',
      kind: 'island',
      s: 0,
      t: 0,
      height: 0.12,
      polygon: circularPolygon(0, 0, 7.7, 48),
    }],
    arms: armNames.map((name, index) => {
      const isPrivate = name === 'private'
      const armLength = armLengths[index]
      return {
        id: `arm-${name}`,
        name: isPrivate ? 'private driveway arm' : undefined,
        outwardHeading: index * Math.PI / 2,
        length: armLength,
        portalRadius: armEndDistances[index],
        lanes: isPrivate ? privateDrivewayLanes() : standardRoundaboutArmLanes(),
        entryLaneLinks: [{ from: -1, to: -1 }],
        exitLaneLinks: [{ from: -1, to: 1 }],
        objects: isPrivate ? [{
          id: 'dropped-curb-apron',
          kind: 'custom' as const,
          s: armLength - 2.5,
          t: 0,
          height: 0.02,
          polygon: [{ x: -2.6, y: -15.8 }, { x: 2.6, y: -15.8 }, { x: 3.3, y: -12.6 }, { x: -3.3, y: -12.6 }],
        }] : undefined,
        markings: isPrivate ? [{
          id: 'private-yield',
          kind: 'yield-line' as const,
          sStart: armLength - 3.8,
          sEnd: armLength - 3.3,
          tOffset: -1.2,
          tStart: -2.4,
          tEnd: 0,
          width: 0.3,
        }] : [{
          id: `zebra-${name}`,
          kind: 'zebra' as const,
          sStart: armLength - 13,
          sEnd: armLength - 10,
          tOffset: 0,
          tStart: -3.25,
          tEnd: 3.25,
        }],
      }
    }),
    conflictZones: [{
      id: 'private-driveway-yield-zone',
      roadIds: ['arm-private', 'quadrant-3'],
      polygon: [{ x: -3.5, y: -15.5 }, { x: 3.5, y: -15.5 }, { x: 5.5, y: -9 }, { x: -5.5, y: -9 }],
      priorityRoadId: 'quadrant-3',
    }],
    },
  ).network
}

function circulatingLanes(width: number): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', width),
  ], { edges: true })
}

function privateDrivewayLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'restricted', 2.35), access: ['car', 'emergency'] },
    { ...createLane(-1, 'restricted', 2.35), access: ['car', 'emergency'] },
  ], { center: 'none', edges: true })
}
